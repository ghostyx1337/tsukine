import { invoke } from "@tauri-apps/api/core";
import { Backdrop, Btn, useNowPlaying } from "./shared";

export default function Mini({ onExit }: { onExit: () => void }) {
  const track = useNowPlaying(1000);
  const control = (action: string) => invoke("control", { action });
  return <div className="mini" data-tauri-drag-region>
    <Backdrop art={track?.art} />
    {track?.art && <img src={track.art} alt="" />}
    <div className="info">
      <strong>{track?.title ?? "Nothing playing"}</strong>
      <small>{track?.artist ?? "Expand to pick a song"}</small>
      <progress aria-label="Song progress" max={track?.duration || 1} value={Math.min(track?.position ?? 0, track?.duration ?? 0)} />
      <div className="controls">
        <Btn icon="prev" label="Previous" onClick={() => control("prev")} />
        <Btn icon={track?.playing ? "pause" : "play"} label={track?.playing ? "Pause" : "Play"} onClick={() => control("play")} />
        <Btn icon="next" label="Next" onClick={() => control("next")} />
        <Btn icon="expand" label="Back to full window" onClick={onExit} />
      </div>
    </div>
  </div>;
}
