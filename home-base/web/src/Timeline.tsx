import { useEffect, useRef, useState } from "react";
import { barkTime, type Clip, exactTimeOfDay, plural, timeOfDay } from "./api";

const MARK = 24;            // width of one bark on the line, in pixels
const STACK = 5;            // barks that would overlap are stacked up to this high
const SHORTEST = 4 * 60_000;

interface Range { from: number; to: number }

/** Barks that would touch on the day line become one numbered mark. */
function group(clips: Clip[], day: Range, width: number): Clip[][] {
  const space = (MARK + 14) * ((day.to - day.from) / width);
  const groups: Clip[][] = [];
  for (const clip of clips) {
    const last = groups.at(-1);
    if (last && barkTime(clip) - barkTime(last[0]) < space) last.push(clip);
    else groups.push([clip]);
  }
  return groups;
}

/** The stretch of time to show for some barks, with a little room on both sides. */
function rangeOf(clips: Clip[]): Range {
  const first = barkTime(clips[0]), last = barkTime(clips.at(-1)!);
  const room = Math.max((last - first) * 0.06, (SHORTEST - (last - first)) / 2, 20_000);
  return { from: first - room, to: last + room };
}

/** How high each bark sits, so that none cover each other. */
function heights(clips: Clip[], range: Range, width: number): number[] {
  const ends: number[] = [];      // where the last bark on each level ends
  return clips.map((clip) => {
    const x = ((barkTime(clip) - range.from) / (range.to - range.from)) * width;
    let level = ends.findIndex((end) => x >= end);
    if (level < 0) level = ends.length;
    ends[level] = x + MARK;
    return level;
  });
}

/** Splits barks at their longest gap until each part has room to show every bark on its own. */
function split(clips: Clip[], width: number): Clip[][] {
  if (clips.length < 2 || Math.max(...heights(clips, rangeOf(clips), width)) < STACK) return [clips];
  let at = 1;
  for (let i = 1; i < clips.length; i++) if (barkTime(clips[i]) - barkTime(clips[i - 1]) > barkTime(clips[at]) - barkTime(clips[at - 1])) at = i;
  return [...split(clips.slice(0, at), width), ...split(clips.slice(at), width)];
}

interface Props { clips: Clip[]; day: Range; current: Clip; together: Clip[]; onChoose: (clip: Clip) => void }

/** A line for the whole day, and below it a closer look at the part around the chosen bark. */
export function Timeline({ clips, day, current, together, onChoose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const groups = width ? group(clips, day, width) : [];
  const around = groups.find((g) => g.includes(current)) ?? [current];
  const parts = width ? split(around, width) : [around];
  const at = parts.findIndex((part) => part.includes(current));
  const part = parts[at];
  const near = rangeOf(part);
  const levels = width ? heights(part, near, width) : [];
  const place = (ms: number, range: Range) => `${((ms - range.from) / (range.to - range.from)) * 100}%`;
  const onlyEmotion = (some: Clip[]) => (some.every((clip) => clip.label) ? " only-emotion" : "");
  const left = parts.slice(0, at).flat(), right = parts.slice(at + 1).flat();
  // Each group sits at the middle of its barks, moved right if it would touch the one before
  let end = -Infinity;
  const marks = groups.map((g) => {
    const size = g.length > 1 ? MARK + 6 + Math.min(g.length, 20) * 0.4 : MARK - 2;
    const middle = (barkTime(g[0]) + barkTime(g.at(-1)!)) / 2;
    const x = Math.max(((middle - day.from) / (day.to - day.from)) * width, end + size / 2 + 2);
    end = x + size / 2;
    return { g, size, x: Math.min(x, width) };
  });

  return (
    <div className="timeline" ref={box}>
      <div className="line day" role="group" aria-label="The whole day">
        {marks.map(({ g, size, x }) => (
          <button key={g[0].id} className={`mark${g === around ? " chosen" : ""}${onlyEmotion(g)}`} style={{ left: x, width: size, height: size }}
            aria-pressed={g === around} onClick={() => g !== around && onChoose(g[0])}
            aria-label={g.length > 1 ? `${g.length} barks from ${timeOfDay(barkTime(g[0]))} to ${timeOfDay(barkTime(g.at(-1)!))}` : `Bark at ${timeOfDay(barkTime(g[0]))}`}
            title={g.length > 1 ? `${g.length} barks, ${timeOfDay(barkTime(g[0]))} to ${timeOfDay(barkTime(g.at(-1)!))}` : timeOfDay(barkTime(g[0]))}>
            {g.length > 1 && g.length}
          </button>
        ))}
      </div>
      <div className="scale">{["12 am", "6 am", "12 pm", "6 pm", "11:59 pm"].map((name, i) => <span key={name} style={{ left: `${i * 25}%` }}>{name}</span>)}</div>

      {around.length > 1 && (
        <div className="closer">
          <p>
            <strong>{timeOfDay(barkTime(part[0]))}{part.length > 1 && ` to ${timeOfDay(barkTime(part.at(-1)!))}`}</strong>
            <span className="soft">{plural(part.length, "bark")}{part.length > 1 && ". Choose one to label it"}</span>
          </p>
          <div className="line" role="group" aria-label="Closer look" style={{ height: `${(Math.max(0, ...levels) + 1) * MARK + 12}px` }}>
            {part.map((clip, i) => (
              <button key={clip.id} className={`mark${clip === current ? " chosen" : ""}${together.includes(clip) ? " together" : ""}${onlyEmotion([clip])}`}
                style={{ left: place(barkTime(clip), near), bottom: levels[i] * MARK }} aria-pressed={clip === current} onClick={() => onChoose(clip)}
                aria-label={`Bark at ${exactTimeOfDay(barkTime(clip))}${clip.label ? ", needs an emotion" : ""}`} title={exactTimeOfDay(barkTime(clip))} />
            ))}
          </div>
          {(left.length > 0 || right.length > 0) && (
            <div className="row between">
              {left.length > 0 ? <button className="link" onClick={() => onChoose(left.at(-1)!)}>{left.length} earlier</button> : <span />}
              {right.length > 0 && <button className="link" onClick={() => onChoose(right[0])}>{right.length} later</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
