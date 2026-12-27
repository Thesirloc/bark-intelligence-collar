import { useState } from "react";

export interface Point { name: string; count: number; detail?: string }

const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
/** A round top for the axis, with at most four gaps below it. */
function axis(max: number) {
  const step = steps.find((s) => max / s <= 4) ?? Math.ceil(max / 4);
  return { step, top: Math.max(step, Math.ceil(max / step) * step) };
}

function Numbers({ points, heading }: { points: Point[]; heading: string }) {
  return (
    <details className="numbers">
      <summary>Show the numbers</summary>
      <table>
        <thead><tr><th scope="col">{heading}</th><th scope="col">Clips</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p.name}><th scope="row">{p.name}</th><td>{p.count}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

/** Sideways bars, for things with names. */
export function Bars({ points, heading }: { points: Point[]; heading: string }) {
  const top = Math.max(...points.map((p) => p.count), 1);
  return (
    <>
      <div className="bars">
        {points.map((p) => (
          <div key={p.name} className="bar" tabIndex={0} aria-label={`${p.name}: ${p.count}${p.detail ? `, ${p.detail}` : ""}`}>
            <span>{p.name}</span>
            <div><i style={{ width: `calc((100% - 3rem) * ${p.count / top})` }} /><b>{p.count}</b></div>
            {p.detail && <em className="tip">{p.detail}</em>}
          </div>
        ))}
      </div>
      <Numbers points={points} heading={heading} />
    </>
  );
}

/** Upright columns, for time. Shows a name under every nth column. */
export function Columns({ points, heading, every }: { points: Point[]; heading: string; every: number }) {
  const [over, setOver] = useState<number | null>(null);
  const { step, top } = axis(Math.max(...points.map((p) => p.count), 1));
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  return (
    <>
      <div className="columns" onPointerLeave={() => setOver(null)}>
        {ticks.map((t) => <span key={t} className="tick" style={{ bottom: `calc(1.75rem + (100% - 3.25rem) * ${t / top})` }}><small>{t}</small></span>)}
        <div className="plot">
          {points.map((p, i) => (
            <div key={p.name} className="column" tabIndex={0} aria-label={`${p.name}: ${p.count}`} onPointerEnter={() => setOver(i)} onFocus={() => setOver(i)} onBlur={() => setOver(null)}>
              <i style={{ height: `${(p.count / top) * 100}%` }} />
              {i % every === 0 && <small>{p.name}</small>}
              {over === i && <em className={`tip ${i > points.length / 2 ? "left" : ""}`}><b>{p.count}</b> {p.detail ?? p.name}</em>}
            </div>
          ))}
        </div>
      </div>
      <Numbers points={points} heading={heading} />
    </>
  );
}
