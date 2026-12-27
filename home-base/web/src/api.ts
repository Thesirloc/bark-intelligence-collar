export const CAUSES = {
  doorbell: "Doorbell",
  person: "Person",
  another_dog: "Another dog",
  play: "Playing",
  left_alone: "Left alone",
  not_a_bark: "Not a bark",
  not_sure: "Not sure",
} as const;
export type Cause = keyof typeof CAUSES;
export const CAUSE_KEYS = Object.keys(CAUSES) as Cause[];

export interface Label { cause: Cause; extras: Cause[]; note: string; labelled_by: string; labelled_at: number }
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
export interface Status { clips: number; to_label: number; on_the_way: number }
export interface Report {
  clips: number;
  labelled: number;
  causes: { cause: Cause; count: number; also: number }[];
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
const date = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });

export function dayName(ms: number): string {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : date.format(ms);
}
export const timeOfDay = (ms: number) => time.format(ms);
export const barkTime = (clip: Clip) => clip.started_at + clip.barks[0].t_ms;
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Knock 3 s before the bark" */
export function hintTexts(clip: Clip): string[] {
  return clip.hints.map((hint) => {
    const seconds = Math.round((hint.t_ms - clip.barks[0].t_ms) / 1000);
    const when = seconds === 0 ? "at the same time" : `${Math.abs(seconds)} s ${seconds < 0 ? "before" : "after"}`;
    return `${hint.name} ${when}`;
  });
}
