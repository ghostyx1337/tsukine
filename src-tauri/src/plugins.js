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
if (on.includes("volume")) {
  // Cube the slider value so quiet levels can be set finely.
  const volume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "volume");
  Object.defineProperty(HTMLMediaElement.prototype, "volume", {
    get() { return Math.cbrt(volume.get.call(this)); },
    set(value) { volume.set.call(this, value ** 3); },
  });
}
if (["compressor", "bass", "vocal", "treble"].some(id => on.includes(id))) {
  const boost = (type, frequency) => new BiquadFilterNode(context, { type, frequency, gain: 5 });
  let context;
  const wired = new WeakSet();
  document.addEventListener("play", e => {
    const media = e.target;
    context ??= new AudioContext();
    // Only reroute once the context runs, otherwise the song would go silent.
    context.resume().then(() => {
      if (wired.has(media)) return;
      wired.add(media);
      let node = context.createMediaElementSource(media);
      if (on.includes("bass")) node = node.connect(new BiquadFilterNode(context, { type: "lowshelf", frequency: 150, gain: 6 }));
      if (on.includes("vocal")) node = node.connect(boost("peaking", 2000));
      if (on.includes("treble")) node = node.connect(boost("highshelf", 6000));
      if (on.includes("compressor")) node = node.connect(new DynamicsCompressorNode(context));
      node.connect(context.destination);
    });
  }, true);
}
if (on.includes("noautoplay")) document.addEventListener("play", e => {
  // Nobody has clicked or typed yet, so the site started this by itself.
  if (!navigator.userActivation.hasBeenActive && performance.now() < 15000) e.target.pause();
}, true);
if (on.includes("pip")) addEventListener("keydown", e => {
  const video = document.querySelector("video");
  if (e.key !== "\\" || !video || e.target.matches("input, textarea, [contenteditable]")) return;
  video.disablePictureInPicture = false;
  if (document.pictureInPictureElement) document.exitPictureInPicture();
  else video.requestPictureInPicture();
});
if (on.includes("lowfx")) {
  const calm = new CSSStyleSheet();
  calm.replaceSync("*, *::before, *::after { animation: none !important; transition: none !important; backdrop-filter: none !important }");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, calm];
}
let skipped = "";
let rate = 1;
if (on.includes("speed")) addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, [contenteditable]") || !["[", "]"].includes(e.key)) return;
  rate = Math.min(2, Math.max(0.5, rate + (e.key === "]" ? 0.25 : -0.25)));
});
if (["speed", "stillthere", "disliked"].some(id => on.includes(id))) setInterval(() => {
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
