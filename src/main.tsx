import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import logo from "./assets/logo.png";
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

function App() {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(String(e));

  useEffect(() => { if (!loading) invoke("show_player", { visible: !settings }).then(() => setError(""), fail); }, [loading, settings]);
  if (loading) return <Splash onDone={() => setLoading(false)} />;
  const nav = (action: string) => invoke("navigate", { action }).catch(fail);

  return (
    <div className="app">
      <header>
        <img className="logo" src={logo} alt="Tsukine" />
        <button disabled={settings} onClick={() => nav("back")}>Back</button>
        <button disabled={settings} onClick={() => nav("forward")}>Forward</button>
        <button disabled={settings} onClick={() => nav("reload")}>Reload</button>
        <span className="spacer" />
        <button onClick={() => setSettings(!settings)}>{settings ? "Back to music" : "Settings"}</button>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        {settings && <><Plugins /><Discord /></>}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
