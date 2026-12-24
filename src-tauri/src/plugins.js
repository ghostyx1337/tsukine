// Runs inside YouTube Music. `on` holds the ids enabled in Settings.
if (window.top !== window || location.hostname !== "music.youtube.com") return;
if (on.includes("theme")) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`html, body, ytmusic-app, #guide-wrapper.ytmusic-app, #mini-guide-background { background: #0e0714 !important }
    #nav-bar-background, #player-bar-background, ytmusic-player-bar { background: #190d22 !important }
    #progress-bar { --paper-slider-active-color: #ee8fc0; --paper-slider-knob-color: #ee8fc0 }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}
if (css) {
  const custom = new CSSStyleSheet();
  custom.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, custom];
}
let skipped = "";
let rate = 1;
if (on.includes("speed")) addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, [contenteditable]") || !["[", "]"].includes(e.key)) return;
  rate = Math.min(2, Math.max(0.5, rate + (e.key === "]" ? 0.25 : -0.25)));
});
setInterval(() => {
  const video = document.querySelector("video");
  if (video && on.includes("speed") && video.playbackRate !== rate) video.playbackRate = rate;
  if (on.includes("stillthere")) document.querySelector("ytmusic-you-there-renderer button")?.click();
  if (on.includes("disliked")) {
    const song = navigator.mediaSession.metadata?.title ?? "";
    const disliked = document.querySelector('ytmusic-player-bar ytmusic-like-button-renderer[like-status="DISLIKE"]');
    if (disliked && song !== skipped) {
      skipped = song;
      document.querySelector("ytmusic-player-bar .next-button")?.click();
    }
  }
}, 1000);
