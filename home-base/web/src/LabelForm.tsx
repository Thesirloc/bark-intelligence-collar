import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Draft, type Emotion, EMOTION_KEYS, EMOTIONS } from "./api";
import { useCauses } from "./causes";

interface Props {
  label: Draft | null;
  onSave: (draft: Draft) => void;
  onError: (e: unknown) => void;
  saveText: string;
  shortcuts?: boolean;
  children?: ReactNode;       // sits next to the save button
}

/** Cause, emotions and note. Used for a new label and for changing one. */
export function LabelForm({ label, onSave, onError, saveText, shortcuts = false, children }: Props) {
  const causes = useCauses();
  const form = useRef<HTMLFormElement>(null);
  const [cause, setCause] = useState(label?.cause ?? "");
  const [extras, setExtras] = useState(label?.extras ?? []);
  const [emotions, setEmotions] = useState<Emotion[]>(label?.emotions ?? []);
  const [note, setNote] = useState(label?.note ?? "");
  const [showExtras, setShowExtras] = useState(!!label?.extras.length);
  const [newCause, setNewCause] = useState<string | null>(null);      // the text being typed, or null when closed
  const [problem, setProblem] = useState("");

  const noExtras = cause === "not_a_bark" || cause === "not_sure";
  const noEmotions = cause === "not_a_bark";
  useEffect(() => setProblem(""), [cause, emotions]);

  function save() {
    if (!cause) return setProblem("Choose what caused it first.");
    if (!noEmotions && !emotions.length) return setProblem("Choose at least one emotion, or \"Can't tell\".");
    onSave({ cause, extras: noExtras ? [] : extras.filter((extra) => extra !== cause), emotions: noEmotions ? [] : emotions, note });
  }

  const toggleEmotion = (emotion: Emotion) => setEmotions((old) =>
    old.includes(emotion) ? old.filter((e) => e !== emotion)
      : emotion === "cant_tell" ? ["cant_tell"] : [...old.filter((e) => e !== "cant_tell"), emotion]);

  async function addCause() {
    if (!newCause?.trim()) return setNewCause(null);
    try {
      setCause((await causes.add(newCause)).key);
      setNewCause(null);
    } catch (e) { onError(e); }
  }

  useEffect(() => {
    if (!shortcuts) return;
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).matches("input:not([type=range], [type=checkbox], [type=radio]), textarea, select")) return;
      const chosen = /^[1-9]$/.test(e.key) && causes.list[Number(e.key) - 1];
      if (chosen) setCause(chosen.key);
      if (e.key === "Enter" && !(e.target as HTMLElement).closest("button, a, form")) form.current?.requestSubmit();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [shortcuts, causes.list]);

  return (
    <form ref={form} className="label-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <fieldset>
        <legend>What caused it?</legend>
        <div className="chips">
          {causes.list.map(({ key, name }, i) => (
            <label key={key}>
              <input type="radio" name="cause" checked={cause === key} onChange={() => setCause(key)} />
              <span>{shortcuts && i < 9 && <kbd>{i + 1}</kbd>}{name}</span>
            </label>
          ))}
          {newCause === null ? <button type="button" className="add" onClick={() => setNewCause("")}>+ Add new cause</button> : (
            <span className="new-cause">
              <input autoFocus aria-label="Name of the new cause" placeholder="Thunder" maxLength={30} value={newCause} onChange={(e) => setNewCause(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addCause(); } if (e.key === "Escape") setNewCause(null); }} />
              <button type="button" className="main" onClick={addCause}>Add</button>
              <button type="button" className="quiet" onClick={() => setNewCause(null)}>Cancel</button>
            </span>
          )}
        </div>
        {cause && !noExtras && !showExtras && <button type="button" className="link" onClick={() => setShowExtras(true)}>Something else was going on too</button>}
      </fieldset>

      {cause && !noExtras && showExtras && (
        <fieldset>
          <legend>What else was going on? <span className="soft">Optional</span></legend>
          <div className="chips">
            {causes.list.filter(({ key }) => key !== cause && key !== "not_a_bark" && key !== "not_sure").map(({ key, name }) => (
              <label key={key}>
                <input type="checkbox" checked={extras.includes(key)} onChange={(e) => setExtras(e.target.checked ? [...extras, key] : extras.filter((x) => x !== key))} />
                <span>{name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {!noEmotions && (
        <fieldset>
          <legend>How did the dog sound? <span className="soft">Choose all that fit</span></legend>
          <div className="chips">
            {EMOTION_KEYS.map((key) => (
              <label key={key}><input type="checkbox" checked={emotions.includes(key)} onChange={() => toggleEmotion(key)} /><span>{EMOTIONS[key]}</span></label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="note">Note <span className="soft">Optional</span>
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Delivery at the gate" />
      </label>

      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="save-row"><button className="main">{saveText}</button>{children}</div>
    </form>
  );
}
