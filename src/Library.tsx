import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

type Item = { id: string; title: string; sub: string; thumb: string; playlist: boolean };

export default function Library() {
  const [items, setItems] = useState<Item[]>([]);
  const [queue, setQueue] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");

  async function load(kind: string, arg = "") {
    setStatus("Loading…");
    try {
      const found = await invoke<Item[]>("google_list", { kind, arg });
      setItems(found);
      setStatus(found.length ? "" : "Nothing found.");
    } catch (e) { setStatus(String(e)); }
  }
  async function signIn() {
    setStatus("Finish signing in in your browser…");
    try {
      await invoke("google_sign_in", { id: id.trim(), secret: secret.trim() });
      await load("playlists");
    } catch (e) { setStatus(String(e)); }
  }
  const signOut = () => invoke("google_sign_out")
    .then(() => { setItems([]); setQueue([]); setStatus("Signed out."); }, e => setStatus(String(e)));
  const open = (item: Item, i: number) => item.playlist
    ? load("playlist", item.id)
    : setQueue(items.slice(i).map(x => x.id));

  return <>
    <div className="bar">
      <button onClick={() => load("playlists")}>Playlists</button>
      <button onClick={() => load("liked")}>Liked videos</button>
      <input placeholder="Search music" value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => e.key === "Enter" && query && load("search", query)} />
      <button onClick={signOut}>Sign out</button>
    </div>
    <details>
      <summary>Google sign-in</summary>
      <input placeholder="Client ID" value={id} onChange={e => setId(e.target.value)} />
      <input placeholder="Client secret" type="password" value={secret} onChange={e => setSecret(e.target.value)} />
      <button onClick={signIn}>Sign in with Google</button>
    </details>
    <p role="status">{status}</p>
    <ul className="tracks">
      {items.map((t, i) => <li key={t.id + i}>
        <button onClick={() => open(t, i)}>
          <img src={t.thumb} alt="" /><span>{t.title}<small>{t.sub}</small></span>
        </button>
      </li>)}
    </ul>
    {queue.length > 0 && <iframe className="player" title="YouTube player" allow="autoplay; encrypted-media"
      referrerPolicy="strict-origin-when-cross-origin"
      src={`https://www.youtube.com/embed/${queue[0]}?autoplay=1&playlist=${queue.slice(1).join(",")}`} />}
  </>;
}
