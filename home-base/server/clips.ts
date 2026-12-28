import fs from "node:fs";
import path from "node:path";
import { MOTION, SOUND } from "./config.js";
import { db } from "./db.js";

export class BadRequest extends Error {}

const BUILT_IN = {
  doorbell: "Doorbell",
  person: "Person",
  another_dog: "Another dog",
  play: "Playing",
  left_alone: "Left alone",
};
const NO_CAUSE = { not_a_bark: "Not a bark", not_sure: "Not sure" };

export const EMOTIONS = ["alert", "aggressive", "fearful", "distressed", "excited", "frustrated", "lonely", "playful", "happy", "cant_tell"];

export interface Cause { key: string; name: string }

/** Built-in causes, then the owner's own, then "not a bark" and "not sure". */
export function causes(): Cause[] {
  const list = (names: Record<string, string>) => Object.entries(names).map(([key, name]) => ({ key, name }));
  return [...list(BUILT_IN), ...db.prepare("SELECT key, name FROM own_causes ORDER BY added_at").all() as Cause[], ...list(NO_CAUSE)];
}

export function addCause(body: any, by: string): Cause {
  const name = String(body?.name ?? "").trim().replace(/\s+/g, " ");
  if (!name || name.length > 30) throw new BadRequest("Give the new cause a name of up to 30 letters");
  const all = causes();
  const same = all.find((cause) => cause.name.toLowerCase() === name.toLowerCase());
  if (same) return same;
  // The key goes into the download, so make it readable: "Garbage truck" becomes garbage_truck
  const plain = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "cause";
  let key = plain;
  for (let n = 2; key === "none" || all.some((cause) => cause.key === key); n++) key = `${plain}_${n}`;
  db.prepare("INSERT INTO own_causes VALUES (?, ?, ?, ?)").run(key, name, by, Date.now());
  return { key, name };
}

export interface Label { cause: string; extras: string[]; emotions: string[]; note: string; labelled_by: string; labelled_at: number }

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
  label: Label | null;
}

export const soundFile = (id: string) => path.join(SOUND, `${id}.wav`);
export const motionFile = (id: string) => path.join(MOTION, `${id}.json`);

const OLDEST_FIX_MS = 30_000;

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
/** The GPS fix closest in time to a bark. One from over 30 s before the clip may be from somewhere else, so it does not count. */
function closestFix(gps: unknown, barkMs: number): any {
  const away = (g: any) => Math.abs(g.t_ms - barkMs);
  return (Array.isArray(gps) ? gps : [])
    .filter((g: any) => isNumber(g?.lat) && isNumber(g.lon) && isNumber(g.t_ms) && g.t_ms >= -OLDEST_FIX_MS)
    .sort((a: any, b: any) => away(a) - away(b))[0];
}

/** App 1.1 and older sent the last GPS position however old it was. Clears those once. The motion files still hold them. */
export function clearOldPositions() {
  if (Number(db.pragma("user_version", { simple: true })) >= 1) return;
  const clear = db.prepare("UPDATE clips SET lat = NULL, lon = NULL, accuracy_m = NULL WHERE id = ?");
  let cleared = 0;
  db.transaction(() => {
    for (const { id, barks } of db.prepare("SELECT id, barks FROM clips WHERE lat IS NOT NULL").all() as { id: string; barks: string }[]) {
      if (!fs.existsSync(motionFile(id))) continue;
      const { gps } = JSON.parse(fs.readFileSync(motionFile(id), "utf8"));
      if (!closestFix(gps, JSON.parse(barks)[0].t_ms)) cleared += clear.run(id).changes;
    }
    db.pragma("user_version = 1");
  })();
  if (cleared) console.log(`Removed an out-of-date GPS position from ${cleared} ${cleared === 1 ? "clip" : "clips"}.`);
}

export function saveClip(details: any, sound: Buffer): boolean {
  if (!isId(details?.clip_id) || !isNumber(details.duration_ms)) throw new BadRequest("the clip details are incomplete");
  const barks = Array.isArray(details.barks) ? details.barks : [];
  if (!barks.length || !barks.every((b: any) => isNumber(b?.t_ms) && isNumber(b.score))) throw new BadRequest("the clip has no bark");
  const expected = 44 + details.duration_ms * 32;       // 16,000 samples a second, 2 bytes each
  if (sound.toString("latin1", 0, 4) !== "RIFF" || Math.abs(sound.length - expected) > 64) throw new BadRequest("the sound is incomplete");

  const id = details.clip_id;
  if (db.prepare("SELECT 1 FROM clips WHERE id = ?").get(id)) return false;
  const startedAt = laptopTime(details.started_at, details.clock_offset_ms);

  const fix = closestFix(details.gps, barks[0].t_ms);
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

const SELECT = `SELECT c.*, l.cause, l.extras, l.emotions, l.note, l.labelled_by, l.labelled_at
  FROM clips c LEFT JOIN newest_labels l ON l.clip_id = c.id`;

function toClip(row: any): Clip {
  const { cause, extras, emotions, note, labelled_by, labelled_at, device_id, received_at, ...clip } = row;
  return {
    ...clip,
    barks: JSON.parse(clip.barks),
    hints: JSON.parse(clip.hints),
    label: cause ? { cause, extras: JSON.parse(extras), emotions: JSON.parse(emotions), note, labelled_by, labelled_at } : null,
  };
}

export const allClips = (): Clip[] => db.prepare(`${SELECT} ORDER BY c.started_at`).all().map(toClip);

/** Labels from before emotions were added have none. "Not a bark" never needs one. */
const NEEDS_EMOTION = "(l.cause IS NOT NULL AND l.cause != 'not_a_bark' AND l.emotions = '[]')";

/** Clips with no label, or with no emotion yet, oldest first. */
export const clipsToLabel = (): Clip[] =>
  db.prepare(`${SELECT} WHERE l.cause IS NULL OR ${NEEDS_EMOTION} ORDER BY c.started_at`).all().map(toClip);

const PAGE = 50;

/** Filters by cause and emotion ("" for all, "none" for not set yet) and by time, newest first. */
export function findClips(cause: string, emotion: string, from: number, to: number, offset: number) {
  const where = `WHERE c.started_at BETWEEN @from AND @to
    AND (@cause = '' OR l.cause = @cause OR (@cause = 'none' AND l.cause IS NULL))
    AND (@emotion = '' OR instr(l.emotions, '"' || @emotion || '"') OR (@emotion = 'none' AND ${NEEDS_EMOTION}))`;
  const values = { cause, emotion, from, to };
  const total = db.prepare(`SELECT COUNT(*) FROM clips c LEFT JOIN newest_labels l ON l.clip_id = c.id ${where}`).pluck().get(values) as number;
  const clips = db.prepare(`${SELECT} ${where} ORDER BY c.started_at DESC LIMIT ${PAGE} OFFSET @offset`).all({ ...values, offset }).map(toClip);
  return { total, clips };
}

export const labelHistory = (clipId: string): (Label & { id: number })[] =>
  db.prepare("SELECT id, cause, extras, emotions, note, labelled_by, labelled_at FROM labels WHERE clip_id = ? ORDER BY id DESC").all(clipId)
    .map((row: any) => ({ ...row, extras: JSON.parse(row.extras), emotions: JSON.parse(row.emotions) }));

export function saveLabel(body: any, by: string): number[] {
  const { clip_ids: ids, cause, extras = [], emotions = [], note = "" } = body ?? {};
  const known = new Set(causes().map((c) => c.key));
  if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every(isId)) throw new BadRequest("No clips were chosen");
  if (!known.has(cause) || !Array.isArray(extras) || !extras.every((x) => known.has(x) && !(x in NO_CAUSE))) throw new BadRequest("That cause is not on the list");
  if (!Array.isArray(emotions) || !emotions.every((x) => EMOTIONS.includes(x))) throw new BadRequest("That emotion is not on the list");
  if (cause !== "not_a_bark" && !emotions.length) throw new BadRequest("Choose at least one emotion, or \"Can't tell\"");
  if (emotions.includes("cant_tell") && emotions.length > 1) throw new BadRequest("\"Can't tell\" cannot go with another emotion");
  if (typeof note !== "string" || note.length > 500) throw new BadRequest("The note is longer than 500 letters");
  const clip = db.prepare("SELECT 1 FROM clips WHERE id = ?");
  if (!ids.every((id) => clip.get(id))) throw new BadRequest("One of those clips is not here");

  const others = cause in NO_CAUSE ? [] : [...new Set(extras)].filter((extra) => extra !== cause);
  const felt = cause === "not_a_bark" ? [] : EMOTIONS.filter((emotion) => emotions.includes(emotion));
  const insert = db.prepare("INSERT INTO labels (clip_id, cause, extras, emotions, note, labelled_by, labelled_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
  return db.transaction(() => ids.map((id) =>
    Number(insert.run(id, cause, JSON.stringify(others), JSON.stringify(felt), note.trim(), by, Date.now()).lastInsertRowid)))();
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
    need_emotion: one(`SELECT COUNT(*) FROM newest_labels l WHERE ${NEEDS_EMOTION}`),
    own_causes: one("SELECT COUNT(*) FROM own_causes"),
    // Barks heard in the last 5 minutes whose clip has not arrived yet
    on_the_way: one("SELECT COUNT(*) FROM alerts WHERE received_at > ? AND clip_id NOT IN (SELECT id FROM clips)", Date.now() - 300_000),
  };
}
