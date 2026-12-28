import type { ReactNode } from "react";
import { barkTime, type Clip, exactTimeOfDay, hintTexts, listWords } from "./api";

const MOTION: Record<string, string> = { resting: "Resting", walking: "Walking", running: "Running", shaking: "Shaking" };

export function ClipFacts({ clip }: { clip: Clip }) {
  const hints = hintTexts(clip);
  const seconds = clip.barks.map((bark) => `${Math.round(bark.t_ms / 1000)} s`);
  const rows: [string, ReactNode][] = [
    ["Time", <>{exactTimeOfDay(barkTime(clip))}</>],
    ["Place", clip.place === "home" ? "Home" : "Away from home"],
    ["GPS location", clip.lat == null || clip.lon == null ? "No GPS signal" : (
      <>
        {clip.accuracy_m == null ? "Found" : `Within ${Math.round(clip.accuracy_m)} m${clip.accuracy_m > 100 ? ", so only rough" : ""}`}{" "}
        <a href={`https://www.openstreetmap.org/?mlat=${clip.lat}&mlon=${clip.lon}#map=18/${clip.lat}/${clip.lon}`} target="_blank" rel="noreferrer">Open map</a>
      </>
    )],
    ["Dog's movement", MOTION[clip.motion] ?? "Not known"],
    ["Barks in this clip", `${clip.barks.length}, at ${listWords(seconds)}`],
    ["Bark score", `${clip.score.toFixed(2)} out of 1`],
    ["Other sounds heard", hints.length ? <ul>{hints.map((hint) => <li key={hint}>{hint}</li>)}</ul> : "None recognised"],
  ];
  return (
    <section className="clip-details" aria-label="Clip details">
      <h3>Clip details</h3>
      <dl>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  );
}
