import { ZipArchive } from "archiver";
import type { Response } from "express";
import { allClips, causes, type Clip, EMOTIONS, labelHistory, motionFile, soundFile } from "./clips.js";

const two = (n: number) => String(n).padStart(2, "0");
const localDay = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const localTime = (ms: number) => { const d = new Date(ms); return `${localDay(d)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };

/** Numbers for the charts. Clips marked "not a bark" are left out of the time charts. */
export function report() {
  const clips = allClips();
  const labelled = clips.filter((c) => c.label);
  const barks = clips.filter((c) => c.label?.cause !== "not_a_bark");
  const hours = Array<number>(24).fill(0);
  const perDay = new Map<string, number>();
  for (const clip of barks) {
    const at = new Date(clip.started_at);
    hours[at.getHours()]++;
    perDay.set(localDay(at), (perDay.get(localDay(at)) ?? 0) + 1);
  }
  const days = Array.from({ length: 14 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 13 + i);
    return { day: localDay(day), count: perDay.get(localDay(day)) ?? 0 };
  });
  return {
    clips: clips.length,
    labelled: labelled.length,
    causes: causes().map(({ key }) => ({
      cause: key,
      count: labelled.filter((c) => c.label!.cause === key).length,
      also: labelled.filter((c) => c.label!.extras.includes(key)).length,
    })),
    emotions: EMOTIONS.map((emotion) => ({ emotion, count: labelled.filter((c) => c.label!.emotions.includes(emotion)).length })),
    with_emotion: labelled.filter((c) => c.label!.emotions.length).length,
    hours,
    days,
  };
}

/** Quotes a value for CSV. A leading =, +, - or @ in typed text would run as a formula in Excel. */
function cell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
const csv = (rows: unknown[][]) => "\uFEFF" + rows.map((row) => row.map(cell).join(",") + "\r\n").join("");

/** 1 or 0 for each emotion, ready for training. Empty when nobody could say: "can't tell", "not a bark", or not asked yet. */
function emotionCells({ label }: Clip): (number | null)[] {
  const known = label!.emotions.length > 0 && !label!.emotions.includes("cant_tell");
  return FELT.map((emotion) => (known ? Number(label!.emotions.includes(emotion)) : null));
}
const FELT = EMOTIONS.filter((emotion) => emotion !== "cant_tell");

function clipsCsv(clips: Clip[]): string {
  const rows = clips.map((c) => [
    c.id, new Date(c.started_at).toISOString(), localTime(c.started_at), c.duration_ms / 1000, c.label!.cause, c.label!.extras.join(" "),
    c.label!.emotions.join(" "), ...emotionCells(c), c.label!.note, c.label!.labelled_by, new Date(c.label!.labelled_at).toISOString(),
    c.barks.length, c.barks.map((b) => b.t_ms / 1000).join(" "), c.score, c.motion, c.place, c.lat, c.lon, c.accuracy_m, c.hints.map((h) => `${h.name}@${h.t_ms / 1000}`).join(" "), `sound/${c.id}.wav`, `motion/${c.id}.json`,
  ]);
  return csv([[
    "clip_id", "started_at_utc", "started_at_local", "seconds", "cause", "extra_causes",
    "emotions", ...FELT.map((emotion) => `emotion_${emotion}`), "note", "labelled_by", "labelled_at_utc",
    "barks", "bark_seconds", "best_score", "motion", "place", "lat", "lon", "gps_accuracy_m", "sound_hints", "sound_file", "motion_file",
  ], ...rows]);
}

const about = () => `Labelled bark clips from the Bark Collar home base

clips.csv          one row for each labelled clip
label_history.csv  every label ever given, including ones changed later
sound/             20 s of sound around the bark, 16 kHz mono WAV
motion/            gyroscope, accelerometer and GPS for the same 20 s. t_ms counts from the start of the clip

bark_seconds and the numbers after @ in sound_hints also count from the start of the clip.

cause and extra_causes use these names:
${causes().map((c) => `  ${c.key} = ${c.name}`).join("\n")}

emotions is what the person labelling heard in the bark. It is their opinion, not proof of what the dog felt.
The emotion_ columns are 1 or 0. They are empty when the person could not tell, when it was not a bark, or when they were not asked.
`;

export function sendZip(res: Response): void {
  const clips = allClips().filter((c) => c.label);
  res.attachment(`bark-clips-${localDay(new Date())}.zip`);
  const zip = new ZipArchive({ zlib: { level: 5 } });
  zip.on("error", (error: Error) => { console.error("The download failed:", error.message); res.destroy(error); });
  zip.pipe(res);
  zip.append(about(), { name: "README.txt" });
  zip.append(clipsCsv(clips), { name: "clips.csv" });
  zip.append(csv([["clip_id", "cause", "extra_causes", "emotions", "note", "labelled_by", "labelled_at_utc"],
    ...clips.flatMap((c) => labelHistory(c.id).reverse().map((l) =>
      [c.id, l.cause, l.extras.join(" "), l.emotions.join(" "), l.note, l.labelled_by, new Date(l.labelled_at).toISOString()]))]), { name: "label_history.csv" });
  for (const { id } of clips) {
    zip.file(soundFile(id), { name: `sound/${id}.wav` });
    zip.file(motionFile(id), { name: `motion/${id}.json` });
  }
  void zip.finalize();
}
