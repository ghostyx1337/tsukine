//! Google sign-in (system browser, PKCE) and read-only YouTube Data API calls.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD as B64, Engine};
use reqwest::Url;
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{fs, io::{Read, Write}, net::TcpListener, path::Path, time::{Duration, Instant}};

const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";

#[derive(Serialize)]
pub struct Item { id: String, title: String, sub: String, thumb: String, playlist: bool }

// The refresh token lives in Windows Credential Manager, never in a file.
fn vault() -> Result<keyring::Entry, String> {
    keyring::Entry::new("app.tsukine.music", "google").map_err(|e| e.to_string())
}
fn random() -> Result<String, String> {
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(B64.encode(b))
}
async fn json(req: reqwest::RequestBuilder) -> Result<Value, String> {
    let res = req.send().await.map_err(|e| e.without_url().to_string())?;
    let ok = res.status().is_success();
    let body: Value = res.json().await.map_err(|e| e.without_url().to_string())?;
    if ok { return Ok(body) }
    let msg = body["error"]["message"].as_str().or(body["error_description"].as_str()).or(body["error"].as_str());
    Err(format!("Google: {}", msg.unwrap_or("request failed")))
}
/// (client id, client secret) as saved by the user.
fn client(config: &Path) -> Result<(String, String), String> {
    let s = fs::read_to_string(config.join("google.json")).map_err(|_| "Enter your Google client ID first")?;
    serde_json::from_str(&s).map_err(|e| e.to_string())
}

fn wait_for_code(listener: TcpListener, state: String) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let end = Instant::now() + Duration::from_secs(180);
    while Instant::now() < end {
        let Ok((mut s, _)) = listener.accept() else { std::thread::sleep(Duration::from_millis(100)); continue };
        let _ = s.set_nonblocking(false);
        let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
        let mut buf = [0u8; 4096];
        let n = s.read(&mut buf).unwrap_or(0);
        let req = String::from_utf8_lossy(&buf[..n]);
        let path = req.split_whitespace().nth(1).unwrap_or("/");
        let Ok(url) = Url::parse(&format!("http://127.0.0.1{path}")) else { continue };
        let get = |k: &str| url.query_pairs().find(|p| p.0 == k).map(|p| p.1.into_owned());
        if get("state").as_deref() != Some(state.as_str()) { continue }
        let _ = s.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nDone. You can return to Tsukine.");
        return get("code").ok_or_else(|| "Sign-in was cancelled".into());
    }
    Err("Sign-in timed out".into())
}

pub async fn sign_in(config: &Path, id: String, secret: String) -> Result<(), String> {
    fs::create_dir_all(config).map_err(|e| e.to_string())?;
    let saved = serde_json::to_string(&(&id, &secret)).map_err(|e| e.to_string())?;
    fs::write(config.join("google.json"), saved).map_err(|e| e.to_string())?;
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let redirect = format!("http://127.0.0.1:{}", listener.local_addr().map_err(|e| e.to_string())?.port());
    let (state, verifier) = (random()?, random()?);
    let challenge = B64.encode(Sha256::digest(verifier.as_bytes()));
    let url = Url::parse_with_params("https://accounts.google.com/o/oauth2/v2/auth", [
        ("client_id", id.as_str()), ("redirect_uri", &redirect), ("response_type", "code"),
        ("scope", "https://www.googleapis.com/auth/youtube.readonly"), ("state", &state),
        ("code_challenge", &challenge), ("code_challenge_method", "S256"),
        ("access_type", "offline"), ("prompt", "consent"),
    ]).map_err(|e| e.to_string())?;
    open::that(url.as_str()).map_err(|e| e.to_string())?;
    let code = tauri::async_runtime::spawn_blocking(move || wait_for_code(listener, state)).await.map_err(|e| e.to_string())??;
    let body = json(reqwest::Client::new().post(TOKEN_URL).form(&[
        ("client_id", id.as_str()), ("client_secret", &secret), ("code", &code),
        ("code_verifier", &verifier), ("redirect_uri", &redirect), ("grant_type", "authorization_code"),
    ])).await?;
    let token = body["refresh_token"].as_str().ok_or("Google sent no refresh token")?;
    vault()?.set_password(token).map_err(|e| e.to_string())
}

pub fn sign_out() -> Result<(), String> {
    vault()?.delete_credential().map_err(|e| e.to_string())
}

pub async fn list(config: &Path, kind: &str, arg: &str) -> Result<Vec<Item>, String> {
    let (id, secret) = client(config)?;
    let refresh = vault()?.get_password().map_err(|_| "Not signed in")?;
    let http = reqwest::Client::new();
    let token = json(http.post(TOKEN_URL).form(&[
        ("client_id", id.as_str()), ("client_secret", &secret), ("refresh_token", &refresh), ("grant_type", "refresh_token"),
    ])).await?;
    let token = token["access_token"].as_str().ok_or("No access token")?;
    let (path, mut query): (&str, Vec<(&str, &str)>) = match kind {
        "playlists" => ("playlists", vec![("mine", "true")]),
        "liked" => ("videos", vec![("myRating", "like")]),
        "playlist" => ("playlistItems", vec![("playlistId", arg)]),
        "search" => ("search", vec![("q", arg), ("type", "video"), ("videoCategoryId", "10"), ("videoEmbeddable", "true")]),
        _ => return Err("Unknown request".into()),
    };
    query.extend([("part", "snippet"), ("maxResults", "50")]);
    let url = Url::parse_with_params(&format!("https://www.googleapis.com/youtube/v3/{path}"), &query).map_err(|e| e.to_string())?;
    let body = json(http.get(url).bearer_auth(token)).await?;
    let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
    Ok(body["items"].as_array().into_iter().flatten().map(|i| {
        let s = &i["snippet"];
        let id = s["resourceId"]["videoId"].as_str().or(i["id"]["videoId"].as_str()).or(i["id"].as_str());
        let owner = s["videoOwnerChannelTitle"].as_str().or(s["channelTitle"].as_str());
        Item { id: id.unwrap_or_default().into(), title: text(&s["title"]), sub: owner.unwrap_or_default().into(),
               thumb: text(&s["thumbnails"]["default"]["url"]), playlist: kind == "playlists" }
    }).collect())
}
