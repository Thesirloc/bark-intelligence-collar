import { useCallback, useEffect, useState } from "react";
import { barkTime, call, type Cause, CAUSE_KEYS, CAUSES, type Clip, dayName, plural, type Status, timeOfDay } from "./api";
import { ClipFacts } from "./ClipFacts";
import { type Draft, LabelForm } from "./LabelForm";
import { Player } from "./Player";

const JOIN = "join-barks";
const readJoin = () => { try { return localStorage.getItem(JOIN) !== "0"; } catch { return true; } };

interface Saved { ids: number[]; clips: Clip[]; draft: Draft }

export function ToLabel({ status, onChange, onError }: { status: Status | null; onChange: () => void; onError: (e: unknown) => void }) {
  const [join, setJoin] = useState(readJoin);
  const [items, setItems] = useState<Clip[][] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);    // stays put when new clips arrive
  const [heard, setHeard] = useState(0);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [editing, setEditing] = useState<Saved | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => call<Clip[][]>(`/to-label?join=${join ? 1 : 0}`).then(setItems, onError), [join, onError]);
  useEffect(() => { void load(); }, [load, status?.clips, status?.to_label]);

  const at = Math.max(0, items?.findIndex((clips) => clips.some((c) => c.id === current)) ?? 0);
  const item = items?.[at];
  const itemId = item?.[0].id ?? null;
  useEffect(() => { setCurrent(itemId); setHeard(0); }, [itemId]);

  async function save(clips: Clip[], draft: Draft) {
    if (saving) return;
    setSaving(true);
    try {
      const { ids } = await call<{ ids: number[] }>("/labels", { clip_ids: clips.map((c) => c.id), ...draft });
      setSaved({ ids, clips, draft });
      setEditing(null);
      const left = items!.map((i) => i.filter((c) => !clips.some((done) => done.id === c.id))).filter((i) => i.length);
      setCurrent((items![at + 1] ?? items![at - 1])?.[0].id ?? null);
      setItems(left);
      onChange();
    } catch (e) { onError(e); } finally { setSaving(false); }
  }
  const tap = (cause: Cause) => item && save(item, { cause, extras: [], note: "" });

  async function undo() {
    if (!saved) return;
    try {
      await call("/labels/undo", { ids: saved.ids });
      setCurrent(saved.clips[0].id);
      setSaved(null);
      await load();
      onChange();
    } catch (e) { onError(e); }
  }

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (editing || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).matches("input:not([type=range], [type=checkbox]), textarea, select")) return;
      const cause = CAUSE_KEYS[Number(e.key) - 1];
      if (cause) void tap(cause);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  });

  if (!items) return null;

  if (editing) {
    return (
      <main className="narrow">
        <h1>Add to this label</h1>
        <p className="facts">{dayName(barkTime(editing.clips[0]))} at {timeOfDay(barkTime(editing.clips[0]))}</p>
        <Player clip={editing.clips[0]} />
        <LabelForm label={editing.draft} onSave={(draft) => save(editing.clips, draft)} onCancel={() => setEditing(null)} />
      </main>
    );
  }

  const clip = item?.[Math.min(heard, item.length - 1)];
  return (
    <main className="narrow">
      <div className="top">
        <h1>{items.length ? `${items.flat().length} to label` : "Nothing to label"}</h1>
        <label className="switch">
          <input type="checkbox" checked={join} onChange={(e) => { setJoin(e.target.checked); try { localStorage.setItem(JOIN, e.target.checked ? "1" : "0"); } catch { /* private window */ } }} />
          <span>Join barks close together{join && items.length < items.flat().length && ` (${plural(items.length, "group")})`}</span>
        </label>
      </div>

      {!!status?.on_the_way && <p className="coming" role="status">{status.on_the_way === 1 ? "A bark was just heard. Its clip is" : `${status.on_the_way} barks were just heard. Their clips are`} on the way.</p>}

      {item && clip ? (
        <article>
          <h2>{dayName(barkTime(item[0]))}, {timeOfDay(barkTime(item[0]))}{item.length > 1 && ` to ${timeOfDay(barkTime(item.at(-1)!))}`}</h2>
          {item.length > 1 && (
            <div className="parts" role="group" aria-label="Clips in this item">
              <span className="soft">{plural(item.length, "clip")}, labelled together:</span>
              {item.map((c, i) => <button key={c.id} aria-pressed={c === clip} onClick={() => setHeard(i)}>{timeOfDay(barkTime(c))}</button>)}
            </div>
          )}
          <Player clip={clip} shortcut />
          <ClipFacts clip={clip} />
          <h3>What caused it?</h3>
          <div className="causes">
            {CAUSE_KEYS.map((c, i) => <button key={c} className={c} disabled={saving} onClick={() => tap(c)}><kbd>{i + 1}</kbd>{CAUSES[c]}</button>)}
          </div>
          {items.length > 1 && (
            <div className="row between">
              <button className="quiet" disabled={at === 0} onClick={() => setCurrent(items[at - 1][0].id)}>Newer</button>
              <button className="quiet" disabled={at === items.length - 1} onClick={() => setCurrent(items[at + 1][0].id)}>Skip for now</button>
            </div>
          )}
        </article>
      ) : (
        <p className="empty">{status?.clips ? "Every clip has a label. " : "No clips have arrived yet. Start listening in the Bark Collar app. "}New ones show up here by themselves.</p>
      )}

      {saved && (
        <div className="toast" role="status">
          <span>Saved as {CAUSES[saved.draft.cause].toLowerCase()}</span>
          <button onClick={() => { setEditing(saved); setSaved(null); }}>Add more</button>
          <button onClick={undo}>Undo</button>
        </div>
      )}
    </main>
  );
}
