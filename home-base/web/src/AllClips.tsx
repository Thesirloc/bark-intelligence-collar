import { useCallback, useEffect, useState } from "react";
import { barkTime, call, type Clip, dayName, type Draft, EMOTION_KEYS, EMOTIONS, type Label, plural, type Status, timeOfDay } from "./api";
import { useCauses, useDescribe } from "./causes";
import { ClipFacts } from "./ClipFacts";
import { LabelForm } from "./LabelForm";
import { Player } from "./Player";

function Details({ clip, onSaved, onError }: { clip: Clip; onSaved: () => void; onError: (e: unknown) => void }) {
  const describe = useDescribe();
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<(Label & { id: number })[]>([]);
  useEffect(() => { call<(Label & { id: number })[]>(`/clips/${clip.id}/history`).then(setHistory, onError); }, [clip.id, clip.label?.labelled_at, onError]);

  async function save(draft: Draft) {
    try {
      await call("/labels", { clip_ids: [clip.id], ...draft });
      setEditing(false);
      onSaved();
    } catch (e) { onError(e); }
  }

  return (
    <div className="details">
      <Player clip={clip} />
      <ClipFacts clip={clip} />
      {editing ? <LabelForm label={clip.label} onSave={save} onError={onError} saveText="Save label"><button type="button" className="quiet" onClick={() => setEditing(false)}>Cancel</button></LabelForm>
        : <button className="quiet" onClick={() => setEditing(true)}>{clip.label ? "Change label" : "Add label"}</button>}
      {history.length > 0 && !editing && (
        <ul className="history">
          {history.map((l) => <li key={l.id}><strong>{describe(l)}</strong> by {l.labelled_by}, {dayName(l.labelled_at).toLowerCase()} at {timeOfDay(l.labelled_at)}{l.note && <q>{l.note}</q>}</li>)}
        </ul>
      )}
    </div>
  );
}

export function AllClips({ status, onChange, onError }: { status: Status | null; onChange: () => void; onError: (e: unknown) => void }) {
  const causes = useCauses();
  const describe = useDescribe();
  const [cause, setCause] = useState("");
  const [emotion, setEmotion] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [found, setFound] = useState<{ total: number; clips: Clip[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback((offset: number) =>
    call<{ total: number; clips: Clip[] }>(`/clips?${new URLSearchParams({ cause, emotion, from, to, offset: String(offset) })}`)
      .then((more) => setFound((old) => (offset && old ? { total: more.total, clips: [...old.clips, ...more.clips] } : more)), onError), [cause, emotion, from, to, onError]);
  useEffect(() => { void load(0); }, [load, status?.clips]);

  let day = "";
  return (
    <main>
      <h1>All clips</h1>
      <div className="filters">
        <label>Cause
          <select value={cause} onChange={(e) => setCause(e.target.value)}>
            <option value="">All</option>
            <option value="none">No label yet</option>
            {causes.list.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        <label>Emotion
          <select value={emotion} onChange={(e) => setEmotion(e.target.value)}>
            <option value="">All</option>
            <option value="none">Not chosen yet</option>
            {EMOTION_KEYS.map((key) => <option key={key} value={key}>{EMOTIONS[key]}</option>)}
          </select>
        </label>
        <label>From <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
        {found && <span className="soft">{plural(found.total, "clip")}</span>}
      </div>

      {found?.total === 0 && <p className="empty">{cause || emotion || from || to ? "No clips match. Try a wider date range, or another cause or emotion." : "No clips have arrived yet."}</p>}
      <ul className="clips">
        {found?.clips.map((clip) => {
          const name = dayName(barkTime(clip));
          const newDay = name !== day;
          day = name;
          return (
            <li key={clip.id}>
              {newDay && <h2>{name}</h2>}
              <button className="clip" aria-expanded={open === clip.id} onClick={() => setOpen(open === clip.id ? null : clip.id)}>
                <time>{timeOfDay(barkTime(clip))}</time>
                <span className={clip.label ? "" : "unlabelled"}>{clip.label ? describe(clip.label) : "No label yet"}</span>
                <span className="soft">{clip.place === "home" ? "Home" : "Away"}, {clip.motion}</span>
              </button>
              {open === clip.id && <Details clip={clip} onSaved={() => { void load(0); onChange(); }} onError={onError} />}
            </li>
          );
        })}
      </ul>
      {found && found.clips.length < found.total && <button className="quiet" onClick={() => load(found.clips.length)}>Show more</button>}
    </main>
  );
}
