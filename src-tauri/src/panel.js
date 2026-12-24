// The plugin page inside YouTube Music. `list` and `on` come from Tsukine.
// Built with DOM calls because the site forbids innerHTML.
if (window.top !== window || location.hostname !== "music.youtube.com") return;
const enabled = new Set(JSON.parse(sessionStorage.tskPlugins || "null") || on);
let count = 0;
const send = (...parts) => { document.title = ["tskp", ...parts, ++count, Date.now()].join("\u001f"); };
const make = (tag, css, text) => {
  const el = document.createElement(tag);
  el.style.cssText = css;
  if (text) el.textContent = text;
  return el;
};
const pill = "font:500 14px Roboto,sans-serif;color:#fff;background:#ffffff1a;border:0;border-radius:18px;padding:8px 16px;cursor:pointer;margin-right:12px";
const page = make("div", "position:fixed;inset:64px 0 72px 0;z-index:100000;overflow:auto;background:#0e0714;color:#fff;font-family:Roboto,sans-serif;padding:32px;display:none");
const inner = make("div", "max-width:720px;margin:auto");
const toggle = () => { page.style.display = page.style.display === "none" ? "block" : "none"; };
const close = make("button", pill + ";float:right", "Close"), restart = make("button", pill, "Restart to apply");
close.onclick = toggle;
restart.onclick = () => send("restart");
inner.append(close, make("h1", "font-size:28px;margin:0 0 20px", "Plugins"));
for (const [id, name] of list) {
  const row = make("label", "display:flex;justify-content:space-between;padding:14px 4px;border-bottom:1px solid #ffffff1a;font-size:15px;cursor:pointer", name);
  const box = make("input", "width:18px;height:18px;accent-color:#ee8fc0");
  box.type = "checkbox";
  box.checked = enabled.has(id);
  box.onchange = () => {
    box.checked ? enabled.add(id) : enabled.delete(id);
    sessionStorage.tskPlugins = JSON.stringify([...enabled]);
    send(id, box.checked ? 1 : 0);
  };
  row.append(box);
  inner.append(row);
}
inner.append(make("p", "color:#aaa"), restart);
page.append(inner);
window.tskPlugins = toggle;
const button = make("button", pill, "Plugins");
button.onclick = toggle;
setInterval(() => {
  if (!page.isConnected && document.body) document.body.append(page);
  if (!button.isConnected) document.querySelector("ytmusic-nav-bar #right-content")?.prepend(button);
}, 2000);
