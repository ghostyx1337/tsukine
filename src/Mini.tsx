import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

type Track = { title: string; artist: string; art: string; playing: boolean };

export default function Mini({ onExit }: { onExit: () => void }) {
  const [track, setTrack] = useState<Track | null>(null);
  useEffect(() => {
    const read = () => invoke<Track | null>("now_playing").then(setTrack);
    read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, []);
  const control = (action: string) => invoke("control", { action });

  return <div className="mini" data-tauri-drag-region>
    {track?.art && <img src={track.art} alt="" />}
    <div>
      <strong>{track?.title ?? "Nothing playing"}</strong>
      <small>{track?.artist}</small>
      <p>
        <button onClick={() => control("prev")}>Prev</button>
        <button onClick={() => control("play")}>{track?.playing ? "Pause" : "Play"}</button>
        <button onClick={() => control("next")}>Next</button>
        <button onClick={onExit}>Expand</button>
      </p>
    </div>
  </div>;
}
