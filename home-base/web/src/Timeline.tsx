import { type MouseEvent, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { barkTime, type Clip, dayOf, exactTimeOfDay, plural, timeOfDay, wholeDay } from "./api";

const HOUR = 3_600_000;
const SPAN = 6 * HOUR;      // how much time is on the screen at once
const EDGE = 36;            // room at both ends, in pixels
const ROOM = 36;            // each mark has at least this many pixels to itself
const PANEL_SIDES = 64;     // the panel's margins and padding, in pixels
const DOT = 24;             // width of one bark in the panel
const TALLEST = 5;          // how many dots a pile may have before it spreads
const STEPS = [5, 10, 15, 20, 30, 60].map((minutes) => minutes * 60_000);

const hourName = new Intl.DateTimeFormat(undefined, { hour: "numeric" });
const dateName = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });

/** Where the line should start to show a moment: on the hour, up to an hour or two before it, within its own day. */
function startFor(ms: number): number {
  const day = wholeDay(dayOf(ms));
  return Math.min(Math.max(new Date(ms - HOUR).setMinutes(0, 0, 0), day.from), day.to - SPAN);
}

/** Where each dot sits in the panel, so that none cover each other. A tall pile spreads a little to the sides. */
function arrange(places: number[], width: number, spread = 0): { x: number; level: number }[] {
  const ends: number[] = [];          // where the last dot on each level ends
  const dots = places.map((place) => {
    const fits = (end: number) => end <= place + spread && end + DOT <= width;
    let level = ends.findIndex(fits);
    if (level < 0) level = ends.length;
    const x = Math.max(place, ends[level] ?? 0);
    ends[level] = x + DOT;
    return { x: x + DOT / 2, level };
  });
  return ends.length > TALLEST && spread < 2 * DOT ? arrange(places, width, spread + DOT / 2) : dots;
}

interface Props {
  clips: Clip[];                      // every bark that is waiting, oldest first
  current: Clip;
  together: Clip[];                   // other barks that will get the same label
  aim: { at: number } | null;         // a moment to move to
  onChoose: (clip: Clip) => void;
  onDay: (day: string) => void;       // the day in the middle of the screen
}

/** One line of time that is dragged left and right, six hours at a time. A numbered mark opens a panel with its barks. */
export function Timeline({ clips, current, together, aim, onChoose, onDay }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [start, setStart] = useState(() => startFor(barkTime(current)));     // the time at the left edge
  const from = wholeDay(dayOf(barkTime(clips[0]))).from;
  const to = wholeDay(dayOf(Math.max(barkTime(clips.at(-1)!), Date.now()))).to;
  const scale = Math.max(width - 2 * EDGE, 1) / SPAN;                        // pixels for each millisecond
  const place = (ms: number) => EDGE + (ms - from) * scale;
  const outside = (clip: Clip) => { const x = (barkTime(clip) - start) * scale + EDGE; return x < 0 ? -1 : x > width ? 1 : 0; };

  const moving = useRef<number | null>(null);        // where the line is going by itself
  function moveTo(ms: number, smooth: boolean) {
    moving.current = ms;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.current!.scrollTo({ left: (ms - from) * scale, behavior: smooth && !calm && Math.abs(ms - start) < 2 * SPAN ? "smooth" : "instant" });
  }

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  // The same time stays on the screen when the window changes size or the first day is finished
  useLayoutEffect(() => { box.current!.scrollLeft = (start - from) * scale; }, [width, from]);
  useEffect(() => { if (width && outside(current)) moveTo(startFor(barkTime(current)), true); }, [current.id]);
  useEffect(() => { if (width && aim) moveTo(startFor(aim.at), false); }, [aim]);
  const middle = dayOf(start + SPAN / 2);
  useEffect(() => onDay(middle), [middle, onDay]);

  // Fingers and touchpads scroll the line by themselves. A mouse needs help
  const drag = useRef({ on: false, moved: false, x: 0, left: 0 });
  const [dragging, setDragging] = useState(false);
  const press = (e: PointerEvent) => {
    moving.current = null;
    drag.current = { on: e.pointerType === "mouse" && e.button === 0, moved: false, x: e.clientX, left: box.current!.scrollLeft };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d.on) return;
    if (!(e.buttons & 1)) return release();
    if (!d.moved && Math.abs(e.clientX - d.x) < 5) return;
    if (!d.moved) { d.moved = true; setDragging(true); box.current!.setPointerCapture(e.pointerId); }
    box.current!.scrollLeft = d.left - (e.clientX - d.x);
  };
  const release = () => { drag.current.on = false; setDragging(false); };
  const click = (e: MouseEvent) => { if (drag.current.moved && e.detail) e.stopPropagation(); };      // the end of a drag is not a choice

  // Barks that would touch share a numbered mark. The steps are fixed, so marks stay put as barks are labelled
  const step = STEPS.find((ms) => ms * scale >= ROOM) ?? HOUR;
  const groups = new Map<number, Clip[]>();
  for (const clip of clips) {
    const at = Math.floor((barkTime(clip) - from) / step);
    groups.set(at, [...(groups.get(at) ?? []), clip]);
  }

  // The panel for one numbered mark. It closes when the line is dragged, or when the chosen bark is somewhere else
  const [panel, setPanel] = useState<{ from: number; start: number } | null>(null);
  const currentFrom = from + Math.floor((barkTime(current) - from) / step) * step;
  const inside = panel?.from === currentFrom ? groups.get((currentFrom - from) / step)! : [];
  const open = inside.length > 1;
  useEffect(() => { if (panel && panel.from !== currentFrom) setPanel(null); }, [currentFrom]);
  const room = width - PANEL_SIDES;
  const dots = arrange(inside.map((clip) => ((barkTime(clip) - currentFrom) / step) * (room - DOT)), room);

  function scrolled() {
    if (!width) return;
    const now = from + box.current!.scrollLeft / scale;
    setStart(now);
    if (moving.current === null) {
      if (panel && Math.abs(now - panel.start) * scale > 10) setPanel(null);
    } else if (Math.abs(now - moving.current) * scale < 2) {
      moving.current = null;
      setPanel((p) => p && { ...p, start: now });
    }
  }
  function jump(clip: Clip) {
    setPanel(null);
    moveTo(startFor(barkTime(clip)), true);
  }
  function choose(group: Clip[], groupFrom: number) {
    if (!group.includes(current)) onChoose(group[0]);
    setPanel(group.length < 2 || (open && groupFrom === currentFrom) ? null : { from: groupFrom, start });
  }
  const marks = [...groups].map(([at, group]) => {
    const size = group.length > 1 ? 28 + Math.min(group.length, 20) * 0.3 : 22;
    const left = place(from + at * step), right = left + step * scale;
    const x = group.reduce((sum, clip) => sum + place(barkTime(clip)), 0) / group.length;
    return { group, size, from: from + at * step, x: Math.min(Math.max(x, left + size / 2), right - size / 2) };
  }).filter(({ x }) => Math.abs(x - place(start + SPAN / 2)) < 1.5 * width);

  const hours: number[] = [];
  for (let ms = Math.max(from, start - SPAN); ms <= Math.min(to, start + 2 * SPAN); ms += HOUR) hours.push(new Date(ms).setMinutes(0, 0, 0));

  const before = clips.filter((clip) => outside(clip) < 0), after = clips.filter((clip) => outside(clip) > 0);

  return (
    <div className="timeline">
      <div className={`reel${dragging ? " dragging" : ""}`} ref={box} tabIndex={0} role="group" aria-label="Barks by time. Scroll left and right for other times"
        onScroll={scrolled} onWheel={() => { moving.current = null; }}
        onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onClickCapture={click}>
        <div className="track" style={{ width: 2 * EDGE + (to - from) * scale }}>
          {hours.map((ms) => {
            const midnight = new Date(ms).getHours() === 0;
            return <span key={ms} className={midnight ? "hour midnight" : "hour"} style={{ left: place(ms) }}>{hourName.format(ms)}{midnight && ms < to && <b>{dateName.format(ms)}</b>}</span>;
          })}
          {width > 0 && marks.map(({ group, size, x, from: groupFrom }) => {
            const first = barkTime(group[0]), last = barkTime(group.at(-1)!), chosen = group.includes(current);
            const name = group.length > 1 ? `${group.length} barks, ${timeOfDay(first)} to ${timeOfDay(last)}` : `Bark at ${exactTimeOfDay(first)}`;
            return (
              <button key={groupFrom} className={`mark${chosen ? " chosen" : ""}${group.every((clip) => clip.label) ? " only-emotion" : ""}`}
                style={{ left: x, width: size, height: size }} aria-pressed={chosen} aria-expanded={group.length > 1 ? open && chosen : undefined} aria-label={name} title={name} onClick={() => choose(group, groupFrom)}>
                {group.length > 1 && group.length}
              </button>
            );
          })}
        </div>
      </div>
      {open && (
        <div className="panel" role="group" aria-label="Barks in the chosen mark">
          <i className="pointer" style={{ left: marks.find((mark) => mark.from === currentFrom)!.x - place(start) + EDGE }} />
          <div className="row between">
            <p><strong>{plural(inside.length, "bark")}</strong> <span className="soft">Choose one to label</span></p>
            <button className="link" onClick={() => setPanel(null)}>Close</button>
          </div>
          <div className="dots" style={{ height: (Math.max(...dots.map((dot) => dot.level)) + 1) * DOT + 6 }}>
            {inside.map((clip, i) => (
              <button key={clip.id} className={`mark${clip === current ? " chosen" : ""}${together.includes(clip) ? " together" : ""}${clip.label ? " only-emotion" : ""}`}
                style={{ left: dots[i].x, bottom: dots[i].level * DOT + 3 }} aria-pressed={clip === current} onClick={() => onChoose(clip)}
                aria-label={`Bark at ${exactTimeOfDay(barkTime(clip))}${clip.label ? ", needs an emotion" : ""}`} title={exactTimeOfDay(barkTime(clip))} />
            ))}
          </div>
          <p className="ends soft"><span>{timeOfDay(currentFrom)}</span><span>{timeOfDay(currentFrom + step)}</span></p>
        </div>
      )}
      <div className="beyond">
        {before.length > 0 && <button className="link" onClick={() => jump(before.at(-1)!)}>{before.length} earlier</button>}
        <span className="soft">Drag to see other times</span>
        {after.length > 0 && <button className="link" onClick={() => jump(after[0])}>{after.length} later</button>}
      </div>
    </div>
  );
}
