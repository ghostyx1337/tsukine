import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import logo from "./assets/logo.png";
import Lyrics from "./Lyrics";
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

const plugins = [
  ["theme", "Sakura theme"],
  ["speed", "Playback speed with the [ and ] keys"],
  ["stillthere", "Dismiss “Are you still there?”"],
  ["disliked", "Skip disliked songs"],
];

function Plugins() {
  const [on, setOn] = useState<string[]>([]);
  const [status, setStatus] = useState("");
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
  pin: "M8 3h8l-1 7 3 4H6l3-4zM12 14v7", min: "M5 12h14", max: "M6 6h12v12H6z", close: "M6 6l12 12M18 6L6 18",
};
function Btn({ icon, label, ...props }: { icon: keyof typeof icons; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button title={label} aria-label={label} {...props}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d={icons[icon]} /></svg>
  </button>;
}

function App() {
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<"music" | "lyrics" | "settings">("music");
  const [pinned, setPinned] = useState(false);
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(String(e));
  const win = getCurrentWindow();

  useEffect(() => { if (!loading) invoke("show_player", { visible: page === "music" }).then(() => setError(""), fail); }, [loading, page]);
  if (loading) return <Splash onDone={() => setLoading(false)} />;
  const nav = (action: string) => invoke("navigate", { action }).catch(fail);
  const tab = (id: typeof page, label: string) =>
    <Btn icon={id} label={label} className={page === id ? "active" : ""} onClick={() => setPage(id)} />;

  return (
    <div className="app">
      <nav className="titlebar">
        <img className="logo" src={logo} alt="" />
        <strong data-tauri-drag-region>Tsukine</strong>
        <Btn icon="back" label="Back" disabled={page !== "music"} onClick={() => nav("back")} />
        <Btn icon="forward" label="Forward" disabled={page !== "music"} onClick={() => nav("forward")} />
        <Btn icon="reload" label="Reload" disabled={page !== "music"} onClick={() => nav("reload")} />
        <span className="drag" data-tauri-drag-region />
        {tab("music", "Music")}{tab("lyrics", "Lyrics")}{tab("settings", "Settings")}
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
          <section><Plugins /></section><section><Discord /></section><section><CustomCss /></section>
        </div>}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
