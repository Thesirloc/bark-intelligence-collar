import fs from "node:fs";
import path from "node:path";
import { MOTION, SOUND } from "./config.js";
import { db } from "./db.js";

export class BadRequest extends Error {}

export const CAUSES = ["doorbell", "person", "another_dog", "play", "left_alone", "not_a_bark", "not_sure"] as const;
export type Cause = (typeof CAUSES)[number];

export interface Clip {
  id: string;
  started_at: number;
  duration_ms: number;
  place: string;
  lat: number | null;
  lon: number | null;
  accuracy_m: number | null;
  motion: string;
  score: number;
  barks: { t_ms: number; score: number; motion: string }[];
  hints: { t_ms: number; name: string; score: number }[];
  label: { cause: Cause; extras: Cause[]; note: string; labelled_by: string; labelled_at: number } | null;
}

export const soundFile = (id: string) => path.join(SOUND, `${id}.wav`);
export const motionFile = (id: string) => path.join(MOTION, `${id}.json`);

const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isId = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x);

/** The phone's clock plus the difference it measured gives the time on this laptop. */
function laptopTime(phoneTime: unknown, offset: unknown): number {
  const time = Date.parse(String(phoneTime));
  if (Number.isNaN(time)) throw new BadRequest("a time is missing or wrong");
  return time + (isNumber(offset) ? offset : 0);
}

export function saveAlert(alert: any): void {
  if (!isId(alert?.clip_id) || !isNumber(alert.score)) throw new BadRequest("the alert is incomplete");
  db.prepare("INSERT OR IGNORE INTO alerts VALUES (?, ?, ?, ?, ?)")
    .run(alert.clip_id, String(alert.device_id), laptopTime(alert.barked_at, alert.clock_offset_ms), alert.score, Date.parse(alert.received_at) || Date.now());
}

/** Saves the files first and the database row last, so a row always has its files. Returns false if it was here already. */
export function saveClip(details: any, sound: Buffer): boolean {
  if (!isId(details?.clip_id) || !isNumber(details.duration_ms)) throw new BadRequest("the clip details are incomplete");
  const barks = Array.isArray(details.barks) ? details.barks : [];
  if (!barks.length || !barks.every((b: any) => isNumber(b?.t_ms) && isNumber(b.score))) throw new BadRequest("the clip has no bark");
  const expected = 44 + details.duration_ms * 32;       // 16,000 samples a second, 2 bytes each
  if (sound.toString("latin1", 0, 4) !== "RIFF" || Math.abs(sound.length - expected) > 64) throw new BadRequest("the sound is incomplete");

  const id = details.clip_id;
  if (db.prepare("SELECT 1 FROM clips WHERE id = ?").get(id)) return false;
  const startedAt = laptopTime(details.started_at, details.clock_offset_ms);

  // The GPS fix closest in time to the first bark
  const fixes = (Array.isArray(details.gps) ? details.gps : []).filter((g: any) => isNumber(g?.lat) && isNumber(g.lon) && isNumber(g.t_ms));
  const away = (g: any) => Math.abs(g.t_ms - barks[0].t_ms);
  const fix = fixes.sort((a: any, b: any) => away(a) - away(b))[0];

  fs.writeFileSync(soundFile(id), sound);
  fs.writeFileSync(motionFile(id), JSON.stringify({ gyro: details.gyro, accel: details.accel, gps: details.gps }));
  db.prepare(`INSERT INTO clips VALUES
      (@id, @device_id, @started_at, @duration_ms, @place, @lat, @lon, @accuracy_m, @motion, @score, @barks, @hints, @received_at)`)
    .run({
      id,
      device_id: String(details.device_id),
      started_at: startedAt,
      duration_ms: details.duration_ms,
      place: details.place === "home" ? "home" : "away",
      lat: fix?.lat ?? null,
      lon: fix?.lon ?? null,
      accuracy_m: isNumber(fix?.accuracy_m) ? fix.accuracy_m : null,
      motion: String(barks[0].motion ?? "unknown"),
      score: Math.max(...barks.map((b: any) => b.score)),
      barks: JSON.stringify(barks),
      hints: JSON.stringify(Array.isArray(details.sound_hints) ? details.sound_hints : []),
      received_at: Date.now(),
    });
  return true;
}

const SELECT = `SELECT c.*, l.cause, l.extras, l.note, l.labelled_by, l.labelled_at
  FROM clips c LEFT JOIN newest_labels l ON l.clip_id = c.id`;

function toClip(row: any): Clip {
  const { cause, extras, note, labelled_by, labelled_at, device_id, received_at, ...clip } = row;
  return {
    ...clip,
    barks: JSON.parse(clip.barks),
    hints: JSON.parse(clip.hints),
    label: cause ? { cause, extras: JSON.parse(extras), note, labelled_by, labelled_at } : null,
  };
}

export const allClips = (): Clip[] => db.prepare(`${SELECT} ORDER BY c.started_at`).all().map(toClip);

/** Clips with no label, newest first. Barks less than 2 minutes apart can be joined into one item. */
export function clipsToLabel(join: boolean): Clip[][] {
  const items: Clip[][] = [];
  let lastEnd = -Infinity;
  for (const clip of allClips()) {
    if (join && clip.started_at - lastEnd < 120_000) items.at(-1)!.push(clip);
    else items.push([clip]);
    lastEnd = Math.max(lastEnd, clip.started_at + clip.duration_ms);
  }
  return items.map((item) => item.filter((clip) => !clip.label)).filter((item) => item.length).reverse();
}

const PAGE = 50;

/** Filters by cause ("" for all, "none" for unlabelled) and by time, newest first. */
export function findClips(cause: string, from: number, to: number, offset: number) {
  const where = `WHERE c.started_at BETWEEN @from AND @to
    AND (@cause = '' OR l.cause = @cause OR (@cause = 'none' AND l.cause IS NULL))`;
  const values = { cause, from, to };
  const total = db.prepare(`SELECT COUNT(*) FROM clips c LEFT JOIN newest_labels l ON l.clip_id = c.id ${where}`).pluck().get(values) as number;
  const clips = db.prepare(`${SELECT} ${where} ORDER BY c.started_at DESC LIMIT ${PAGE} OFFSET @offset`).all({ ...values, offset }).map(toClip);
  return { total, clips };
}

export const labelHistory = (clipId: string) =>
  db.prepare("SELECT id, cause, extras, note, labelled_by, labelled_at FROM labels WHERE clip_id = ? ORDER BY id DESC").all(clipId)
    .map((row: any) => ({ ...row, extras: JSON.parse(row.extras) }));

export function saveLabel(body: any, by: string): number[] {
  const { clip_ids: ids, cause, extras = [], note = "" } = body ?? {};
  const isCause = (x: unknown): x is Cause => CAUSES.includes(x as Cause);
  if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every(isId)) throw new BadRequest("no clips were chosen");
  if (!isCause(cause) || !Array.isArray(extras) || !extras.every(isCause)) throw new BadRequest("that cause is not on the list");
  if (typeof note !== "string" || note.length > 500) throw new BadRequest("the note is longer than 500 letters");
  const known = db.prepare("SELECT 1 FROM clips WHERE id = ?");
  if (!ids.every((id) => known.get(id))) throw new BadRequest("one of those clips is not here");
  const others = JSON.stringify([...new Set(extras)].filter((extra) => extra !== cause));
  const insert = db.prepare("INSERT INTO labels (clip_id, cause, extras, note, labelled_by, labelled_at) VALUES (?, ?, ?, ?, ?, ?)");
  return db.transaction(() => ids.map((id) => Number(insert.run(id, cause, others, note.trim(), by, Date.now()).lastInsertRowid)))();
}

/** Undo only reaches back 10 minutes and only your own labels, so the history stays trustworthy. */
export function undoLabels(ids: unknown, by: string): void {
  if (!Array.isArray(ids) || !ids.every(Number.isInteger)) throw new BadRequest("nothing to undo");
  const remove = db.prepare("DELETE FROM labels WHERE id = ? AND labelled_by = ? AND labelled_at > ?");
  db.transaction(() => ids.forEach((id) => remove.run(id, by, Date.now() - 600_000)))();
}

export function status() {
  const one = (sql: string, ...values: unknown[]) => db.prepare(sql).pluck().get(...values) as number;
  return {
    clips: one("SELECT COUNT(*) FROM clips"),
    to_label: one("SELECT COUNT(*) FROM clips WHERE id NOT IN (SELECT clip_id FROM labels)"),
    // Barks heard in the last 5 minutes whose clip has not arrived yet
    on_the_way: one("SELECT COUNT(*) FROM alerts WHERE received_at > ? AND clip_id NOT IN (SELECT id FROM clips)", Date.now() - 300_000),
  };
}
