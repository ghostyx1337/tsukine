// Rounded frame drawn over the site: the shadow paints the corners in Tsukine's background colour.
addEventListener("DOMContentLoaded", () => {
  if (window.top !== window) return;
  const frame = document.createElement("div");
  frame.style.cssText = "position:fixed;inset:0;border:1px solid #372144;border-radius:14px;" +
    "box-shadow:0 0 0 24px #0e0714;pointer-events:none;z-index:2147483647";
  document.documentElement.appendChild(frame);
});

// Report the playing track through the title, so the site gets no access to Tsukine itself.
if (window.top === window && location.hostname === "music.youtube.com") {
  let lastKey = "", lastMark = 0;
  const report = () => {
    const media = navigator.mediaSession.metadata, video = document.querySelector("video");
    if (!media || !video) return;
    const data = {
      playing: !video.paused, title: media.title, artist: media.artist, album: media.album || "",
      art: media.artwork.at(-1)?.src || "", url: document.querySelector("a.ytp-title-link")?.href || "",
      duration: Math.floor(video.duration || 0),
    };
    const key = JSON.stringify(data);
    // While playing this is the song's start time, which only moves on a seek.
    const mark = data.playing ? Date.now() / 1000 - video.currentTime : video.currentTime;
    if (key === lastKey && Math.abs(mark - lastMark) < 3) return;
    lastKey = key;
    lastMark = mark;
    document.title = "tsk\u001f" + JSON.stringify({ ...data, position: Math.floor(video.currentTime) });
  };
  ["play", "pause", "seeked", "loadeddata"].forEach(name => document.addEventListener(name, report, true));
  setInterval(report, 5000);
}
