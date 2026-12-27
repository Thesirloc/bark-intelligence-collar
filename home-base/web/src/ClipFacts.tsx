import { type Clip, hintTexts, plural } from "./api";

export function ClipFacts({ clip }: { clip: Clip }) {
  const hints = hintTexts(clip);
  return (
    <>
      <p className="facts">
        {clip.place === "home" ? "At home" : "Away from home"}, {clip.motion === "unknown" ? "movement unknown" : clip.motion}, {plural(clip.barks.length, "bark")}
        {clip.lat != null && clip.lon != null && (
          <> <a href={`https://www.openstreetmap.org/?mlat=${clip.lat}&mlon=${clip.lon}#map=18/${clip.lat}/${clip.lon}`} target="_blank" rel="noreferrer">
            See where{clip.accuracy_m != null && ` (within ${Math.round(clip.accuracy_m)} m)`}
          </a></>
        )}
      </p>
      {hints.length > 0 && <p className="hints"><strong>Also heard:</strong> {hints.join(", ")}</p>}
    </>
  );
}
