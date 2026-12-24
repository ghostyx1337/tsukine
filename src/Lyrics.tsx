import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

type Track = { title: string; artist: string; art: string; position: number };
type Line = { at: number; text: string };

export default function Lyrics() {
  const [track, setTrack] = useState<Track | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState("Play a song to see its lyrics.");
  const current = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const read = () => invoke<Track | null>("now_playing").then(setTrack);
    read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!track) return;
    const abort = new AbortController();
    setLines([]);
    setStatus("Searching for lyrics…");
    const query = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
    fetch(`https://lrclib.net/api/search?${query}`, { signal: abort.signal })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then((found: { syncedLyrics?: string; plainLyrics?: string }[]) => {
        const synced = found.find(f => f.syncedLyrics)?.syncedLyrics;
        const plain = found.find(f => f.plainLyrics)?.plainLyrics;
        setLines(synced
          ? synced.split("\n").flatMap(l => {
              const m = l.match(/^\[(\d+):([\d.]+)\](.*)/);
              return m ? [{ at: +m[1] * 60 + +m[2], text: m[3].trim() || "♪" }] : [];
            })
          : (plain?.split("\n") ?? []).map(text => ({ at: Infinity, text })));
        setStatus(synced || plain ? "" : "No lyrics found for this song.");
      })
      .catch(() => { if (!abort.signal.aborted) setStatus("Couldn’t reach the lyrics service."); });
    return () => abort.abort();
  }, [track?.title, track?.artist]);

  const active = track ? lines.reduce((found, l, i) => l.at <= track.position ? i : found, -1) : -1;
  useEffect(() => { current.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [active]);

  return <div className="lyrics">
    {track && <header>
      {track.art && <img src={track.art} alt="" />}
      <div><h2>{track.title}</h2><p>{track.artist}</p></div>
    </header>}
    <p role="status">{status}</p>
    {lines.map((l, i) => <p key={i} className={i === active ? "now" : ""} ref={i === active ? current : undefined}>{l.text}</p>)}
  </div>;
}
