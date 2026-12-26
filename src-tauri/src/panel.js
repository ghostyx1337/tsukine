// A "Plugins" button in the site's top bar that opens Tsukine's own plugin page.
if (window.top !== window || location.hostname !== "music.youtube.com") return;
const button = document.createElement("button");
button.textContent = "Plugins";
button.style.cssText = "font:500 14px Roboto,sans-serif;color:#fff;background:#ffffff1a;border:0;border-radius:18px;padding:8px 16px;cursor:pointer;margin-right:12px";
let count = 0;
button.onclick = () => { document.title = ["tskp", "open", ++count, Date.now()].join("|"); };
setInterval(() => {
  if (!button.isConnected) document.querySelector("ytmusic-nav-bar #right-content")?.prepend(button);
}, 1000);
