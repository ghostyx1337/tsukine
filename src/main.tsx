import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import logo from "./assets/logo.png";
import icon from "./assets/icon.png";
import { listen } from "@tauri-apps/api/event";
import Lyrics from "./Lyrics";
import Mini from "./Mini";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./style.css";

// The child webviews draw above this page, so none is opened until the splash is done.
function Splash({ onDone }: { onDone: () => void }) {
  return (
    <div className="splash" onClick={onDone}>
      <div>
        <img className="gray" src={logo} alt="" />
        <img className="color" src={logo} alt="Loading Tsukine" onAnimationEnd={onDone} />
      </div>
    </div>
  );
}

function Discord() {
  const [s, setS] = useState({ enabled: false, client_id: "", button: true, show_paused: false });
  const [status, setStatus] = useState("");
  useEffect(() => {
    invoke<typeof s>("get_discord").then(setS);
    const timer = setInterval(() => invoke<string>("discord_status").then(setStatus), 2000);
    return () => clearInterval(timer);
  }, []);
  const change = (patch: Partial<typeof s>) => {
    const next = { ...s, ...patch };
    setS(next);
    invoke("set_discord", { settings: next }).catch(e => setStatus(String(e)));
  };
  const box = (key: "enabled" | "button" | "show_paused", name: string) =>
    <label><input type="checkbox" checked={s[key]} onChange={e => change({ [key]: e.target.checked })} /> {name}</label>;
  return <>
    <h2>Discord Rich Presence</h2>
    {box("enabled", "Show what I’m listening to")}
    {box("button", "Add a “Listen on YouTube Music” button")}
    {box("show_paused", "Keep the status while paused")}
    <label>Application ID (optional if built in) <input value={s.client_id} onChange={e => change({ client_id: e.target.value.trim() })} /></label>
    <p role="status">{status}</p>
  </>;
}

function Plugins() {
  const [on, setOn] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [plugins, setPlugins] = useState<[string, string][]>([]);
  useEffect(() => { invoke<[string, string][]>("plugin_list").then(setPlugins); }, []);
  useEffect(() => { invoke<string[]>("get_plugins").then(setOn, e => setStatus(String(e))); }, []);
  const toggle = (id: string) => {
    const next = on.includes(id) ? on.filter(x => x !== id) : [...on, id];
    invoke("set_plugins", { enabled: next })
      .then(() => { setOn(next); setStatus("Restart to apply."); }, e => setStatus(String(e)));
  };
  return <>
    <h2>Plugins</h2>
    {plugins.map(([id, name]) => <label key={id}><input type="checkbox" checked={on.includes(id)} onChange={() => toggle(id)} /> {name}</label>)}
    <button onClick={() => invoke("restart")}>Restart Tsukine</button> <span role="status">{status}</span>
  </>;
}

function CustomCss() {
  const [css, setCss] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => { invoke<string>("get_css").then(setCss, e => setStatus(String(e))); }, []);
  const save = () => invoke("set_css", { css }).then(() => setStatus("Saved. Restart to apply."), e => setStatus(String(e)));
  return <>
    <h2>Custom CSS</h2>
    <textarea rows={8} spellCheck={false} aria-label="Custom CSS" value={css} onChange={e => setCss(e.target.value)} />
    <p><button onClick={save}>Save</button> <span role="status">{status}</span></p>
  </>;
}

const icons = {
  back: "M15 5l-7 7 7 7", forward: "M9 5l7 7-7 7", reload: "M20 12a8 8 0 1 1-3-6.2M18 2v5h-5",
  music: "M9 18V5l11-2v12M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0M20 15a3 2 0 1 1-6 0 3 2 0 0 1 6 0",
  lyrics: "M4 6h16M4 12h11M4 18h14", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  mini: "M3 5h18v14H3zM12 12h7v5h-7z",
  pin: "M8 3h8l-1 7 3 4H6l3-4zM12 14v7", min: "M5 12h14", max: "M6 6h12v12H6z", close: "M6 6l12 12M18 6L6 18",
};
function Btn({ icon, label, ...props }: { icon: keyof typeof icons; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button title={label} aria-label={label} {...props}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d={icons[icon]} /></svg>
  </button>;
}

// Sends a listen to ListenBrainz once half the song (or 4 minutes) has played.
function useScrobbler() {
  useEffect(() => {
    let key = "", started = 0, sent = false;
    const timer = setInterval(async () => {
      const token = localStorage.getItem("listenbrainz");
      if (!token) return;
      const t = await invoke<{ title: string; artist: string; playing: boolean; position: number; duration: number } | null>("now_playing");
      if (!t?.playing) return;
      if (t.title + t.artist !== key) { key = t.title + t.artist; started = Math.floor(Date.now() / 1000); sent = false; }
      if (sent || t.duration <= 30 || t.position < Math.min(240, t.duration / 2)) return;
      sent = true;
      fetch("https://api.listenbrainz.org/1/submit-listens", {
        method: "POST",
        headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ listen_type: "single", payload: [{ listened_at: started, track_metadata: { artist_name: t.artist, track_name: t.title } }] }),
      }).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, []);
}

function Scrobbling() {
  const [token, setToken] = useState(() => localStorage.getItem("listenbrainz") ?? "");
  return <>
    <h2>Scrobbling (ListenBrainz)</h2>
    <label>User token <input type="password" value={token} onChange={e => { setToken(e.target.value); localStorage.setItem("listenbrainz", e.target.value.trim()); }} /></label>
    <p>Optional. Leave empty to keep it off.</p>
  </>;
}

function App() {
  useScrobbler();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<"music" | "lyrics" | "settings">("music");
  const [pinned, setPinned] = useState(false);
  const [mini, setMini] = useState(false);
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(String(e));
  const win = getCurrentWindow();

  useEffect(() => { invoke("show_player", { visible: !loading && page === "music" && !mini }).then(() => setError(""), fail); }, [loading, page, mini]);
  const toggleMini = (on: boolean) => invoke("set_mini", { mini: on }).then(() => { setMini(on); setPinned(false); }, fail);
  useEffect(() => {
    const off = listen<string>("menu", e => {
      const id = e.payload;
      if (id === "music" || id === "lyrics" || id === "settings") setPage(id);
      if (id === "mini") toggleMini(true);
      if (id === "pin") win.isAlwaysOnTop().then(on => win.setAlwaysOnTop(!on).then(() => setPinned(!on), fail));
    });
    return () => { off.then(stop => stop()); };
  }, []);
  if (loading) return <Splash onDone={() => setLoading(false)} />;
  if (mini) return <Mini onExit={() => toggleMini(false)} />;
  const nav = (action: string) => invoke("navigate", { action }).catch(fail);
  const tab = (id: typeof page, label: string) =>
    <Btn icon={id} label={label} className={page === id ? "active" : ""} onClick={() => setPage(id)} />;

  return (
    <div className="app">
      <nav className="titlebar">
        <img className="logo" src={icon} alt="" />
        <Btn icon="back" label="Back" disabled={page !== "music"} onClick={() => nav("back")} />
        <Btn icon="forward" label="Forward" disabled={page !== "music"} onClick={() => nav("forward")} />
        <Btn icon="reload" label="Reload" disabled={page !== "music"} onClick={() => nav("reload")} />
        {["Playback", "View", "Go", "Plugins", "Options"].map(name =>
          <button key={name} className="menu" onClick={() => invoke("open_menu", { name: name.toLowerCase() }).catch(fail)}>{name}</button>)}
        <span className="drag" data-tauri-drag-region />
        {tab("music", "Music")}{tab("lyrics", "Lyrics")}{tab("settings", "Settings")}
        <Btn icon="mini" label="Mini player" onClick={() => toggleMini(true)} />
        <Btn icon="pin" label="Always on top" className={pinned ? "active" : ""}
          onClick={() => win.setAlwaysOnTop(!pinned).then(() => setPinned(!pinned), fail)} />
        <i />
        <Btn icon="min" label="Minimize" onClick={() => win.minimize()} />
        <Btn icon="max" label="Maximize" onClick={() => win.toggleMaximize()} />
        <Btn icon="close" label="Close to tray" className="close" onClick={() => win.close()} />
      </nav>
      <main>
        {error && <p role="alert">{error}</p>}
        {page === "lyrics" && <Lyrics />}
        {page === "settings" && <div className="cards">
          <section><Plugins /></section><section><Discord /></section><section><Scrobbling /></section><section><CustomCss /></section>
        </div>}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
