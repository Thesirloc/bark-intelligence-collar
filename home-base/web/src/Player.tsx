import { useEffect, useRef, useState } from "react";
import type { Clip } from "./api";

const BARS = 120;

/** The loudest point in each slice of a 16-bit WAV, from 0 to 1. */
function readShape(file: ArrayBuffer): number[] {
  const samples = new Int16Array(file, 44, Math.floor((file.byteLength - 44) / 2));
  const slice = samples.length / BARS;
  const peaks = Array.from({ length: BARS }, (_, i) => {
    let peak = 0;
    for (let s = Math.floor(i * slice); s < (i + 1) * slice && s < samples.length; s += 4) peak = Math.max(peak, Math.abs(samples[s]));
    return peak;
  });
  const loudest = Math.max(...peaks, 1);
  return peaks.map((peak) => peak / loudest);
}

/** Plays one clip. Each round tag on the strip marks a bark. */
export function Player({ clip, shortcut = false }: { clip: Clip; shortcut?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [sound, setSound] = useState<{ url: string; shape: number[] } | null>(null);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const length = clip.duration_ms / 1000;

  useEffect(() => {
    let url = "";
    let left = false;
    setSound(null); setError(""); setPlaying(false); setNow(0);
    fetch(`/api/clips/${clip.id}/sound`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((file) => {
        if (left) return;
        url = URL.createObjectURL(new Blob([file], { type: "audio/wav" }));
        setSound({ url, shape: readShape(file) });
      })
      .catch(() => !left && setError("The sound could not be loaded."));
    return () => { left = true; if (url) URL.revokeObjectURL(url); };
  }, [clip.id]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => { setNow(audio.current?.currentTime ?? 0); frame = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const toggle = () => { const a = audio.current; if (a) a.paused ? void a.play() : a.pause(); };

  useEffect(() => {
    if (!shortcut) return;
    const press = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target as HTMLElement).closest("button, input, textarea, select, a")) return;
      e.preventDefault();
      toggle();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [shortcut]);

  const clock = (s: number) => `0:${String(Math.floor(s)).padStart(2, "0")}`;

  return (
    <div className="player">
      <button className="play-button" onClick={toggle} disabled={!sound} aria-label={playing ? "Pause" : "Play"}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 4.8v14.4L19.5 12z" />}
        </svg>
      </button>
      <div className="strip">
        {error ? <p className="soft">{error}</p> : (
          <svg viewBox={`0 0 ${BARS * 4} 64`} preserveAspectRatio="none" aria-hidden="true">
            {(sound?.shape ?? []).map((peak, i) => (
              <rect key={i} x={i * 4 + 0.75} width="2.5" y={32 - Math.max(1, peak * 30)} height={Math.max(2, peak * 60)}
                className={(i / BARS) * length < now ? "heard" : undefined} />
            ))}
          </svg>
        )}
        {clip.barks.map((bark, i) => <i key={i} className="tag" style={{ left: `${(bark.t_ms / clip.duration_ms) * 100}%` }} />)}
        <input type="range" min="0" max={length} step="0.1" value={now} aria-label="Position in the clip" aria-valuetext={`${Math.round(now)} seconds`}
          onChange={(e) => { const t = Number(e.target.value); setNow(t); if (audio.current) audio.current.currentTime = t; }} />
      </div>
      <span className="clock">{clock(now)} / {clock(length)}</span>
      <audio ref={audio} src={sound?.url} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setNow(0); }} />
    </div>
  );
}
