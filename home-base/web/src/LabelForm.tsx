import { useState } from "react";
import { type Cause, CAUSE_KEYS, CAUSES, type Label } from "./api";

export interface Draft { cause: Cause; extras: Cause[]; note: string }

/** The full form, for adding more causes or fixing a label. The quick buttons on the To label page skip it. */
export function LabelForm({ label, onSave, onCancel }: { label: Pick<Label, "cause" | "extras" | "note"> | null; onSave: (draft: Draft) => void; onCancel: () => void }) {
  const [cause, setCause] = useState<Cause | null>(label?.cause ?? null);
  const [extras, setExtras] = useState<Cause[]>(label?.extras ?? []);
  const [note, setNote] = useState(label?.note ?? "");
  // "Not a bark" and "not sure" cannot go with another cause
  const real = cause && cause !== "not_a_bark" && cause !== "not_sure";
  const others = CAUSE_KEYS.filter((c) => c !== cause && c !== "not_a_bark" && c !== "not_sure");

  return (
    <form className="label-form" onSubmit={(e) => { e.preventDefault(); if (cause) onSave({ cause, extras: real ? extras.filter((x) => x !== cause) : [], note }); }}>
      <fieldset>
        <legend>Main cause</legend>
        <div className="chips">
          {CAUSE_KEYS.map((c) => (
            <label key={c}><input type="radio" name="cause" checked={cause === c} onChange={() => setCause(c)} /><span>{CAUSES[c]}</span></label>
          ))}
        </div>
      </fieldset>
      {real && (
        <fieldset>
          <legend>Anything else going on? <span className="soft">Optional</span></legend>
          <div className="chips">
            {others.map((c) => (
              <label key={c}>
                <input type="checkbox" checked={extras.includes(c)} onChange={(e) => setExtras(e.target.checked ? [...extras, c] : extras.filter((x) => x !== c))} />
                <span>{CAUSES[c]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="note">Note <span className="soft">Optional</span>
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Delivery at the gate" />
      </label>
      <div className="row">
        <button className="main" disabled={!cause}>Save label</button>
        <button type="button" className="quiet" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
