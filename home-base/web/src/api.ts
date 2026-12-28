export interface Cause { key: string; name: string }

export const EMOTIONS = {
  alert: "Alert",
  aggressive: "Aggressive",
  fearful: "Fearful",
  distressed: "Distressed",
  excited: "Excited",
  frustrated: "Frustrated",
  lonely: "Lonely",
  playful: "Playful",
  happy: "Happy",
  cant_tell: "Can't tell",
} as const;
export type Emotion = keyof typeof EMOTIONS;
export const EMOTION_KEYS = Object.keys(EMOTIONS) as Emotion[];

/** What a person chooses. "Not a bark" has no emotions. */
export interface Draft { cause: string; extras: string[]; emotions: Emotion[]; note: string }
export interface Label extends Draft { labelled_by: string; labelled_at: number }
export interface Clip {
  id: string;
  started_at: number;
  duration_ms: number;
  place: "home" | "away";
  lat: number | null;
  lon: number | null;
  accuracy_m: number | null;
  motion: string;
  score: number;
  barks: { t_ms: number; score: number }[];
  hints: { t_ms: number; name: string; score: number }[];
  label: Label | null;
}
export interface Status { clips: number; to_label: number; need_emotion: number; own_causes: number; on_the_way: number }
export interface Report {
  clips: number;
  labelled: number;
  causes: { cause: string; count: number; also: number }[];
  emotions: { emotion: Emotion; count: number }[];
  with_emotion: number;
  hours: number[];
  days: { day: string; count: number }[];
}

export class ApiError extends Error {
  constructor(readonly code: number, message: string) { super(message); }
}

export async function call<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, body === undefined ? undefined : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "The home base is not answering. Check that it is running and that you are on home Wi-Fi.");
  }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, answer.error ?? "Something went wrong");
  return answer;
}

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const exactTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" });
const date = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });

export function dayName(ms: number): string {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : date.format(ms);
}
const two = (n: number) => String(n).padStart(2, "0");
/** "2026-12-28", as the date picker writes it */
export const dayOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
export function wholeDay(day: string) {
  const from = new Date(`${day}T00:00`), to = new Date(from);
  to.setDate(to.getDate() + 1);
  return { from: from.getTime(), to: to.getTime() };
}
export const timeOfDay = (ms: number) => time.format(ms);
export const exactTimeOfDay = (ms: number) => exactTime.format(ms);
export const barkTime = (clip: Clip) => clip.started_at + clip.barks[0].t_ms;
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const listWords = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** "Knock, 3 s before the bark" */
export function hintTexts(clip: Clip): string[] {
  return clip.hints.map((hint) => {
    const seconds = Math.round((hint.t_ms - clip.barks[0].t_ms) / 1000);
    return seconds === 0 ? `${hint.name}, during the bark` : `${hint.name}, ${Math.abs(seconds)} s ${seconds < 0 ? "before" : "after"} the bark`;
  });
}
