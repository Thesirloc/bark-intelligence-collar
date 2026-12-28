import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { barkTime, call, type Clip, dayOf, type Draft, exactTimeOfDay, plural, type Status, wholeDay } from "./api";
import { useDescribe } from "./causes";
import { ClipFacts } from "./ClipFacts";
import { ComingSoon } from "./ComingSoon";
import { LabelForm } from "./LabelForm";
import { Player } from "./Player";
import { Timeline } from "./Timeline";

const NEAR = 120_000;       // barks this close can share a label

const longDay = (day: string) => new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T12:00`));

const Arrow = ({ back = false }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>;

export function ToLabel({ status, onChange, onError }: { status: Status | null; onChange: () => void; onError: (e: unknown) => void }) {
  const describe = useDescribe();
  const [clips, setClips] = useState<Clip[] | null>(null);        // every clip waiting, oldest first
  const [day, setDay] = useState("");                             // the day on the screen
  const [aim, setAim] = useState<{ at: number } | null>(null);
  const [chosen, setChosen] = useState("");                       // stays put when new clips arrive
  const [shareLabel, setShareLabel] = useState(false);
  const [saved, setSaved] = useState<{ ids: number[]; first: Clip; count: number; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const article = useRef<HTMLElement>(null);

  const load = useCallback(() => call<Clip[]>("/to-label").then(setClips, onError), [onError]);
  useEffect(() => { void load(); }, [load, status?.clips, status?.to_label, status?.need_emotion]);

  const days = useMemo(() => [...new Set(clips?.map((clip) => dayOf(barkTime(clip))))], [clips]);
  const today = dayOf(Date.now());
  const lastDay = [today, days.at(-1) ?? ""].sort().at(-1)!;
  const shownDay = day || days.at(-1) || today;
  const onDay = (d: string) => (clip: Clip) => dayOf(barkTime(clip)) === d;
  const at = clips ? clips.findIndex((clip) => clip.id === chosen) : -1;
  const current = clips?.[at] ?? clips?.find(onDay(shownDay)) ?? clips?.at(-1);
  // Close barks can share a label, but only with barks that are waiting for the same thing
  const near = current ? clips!.filter((clip) => clip !== current && Math.abs(barkTime(clip) - barkTime(current)) <= NEAR && clip.label?.cause === current.label?.cause) : [];
  useEffect(() => { setChosen(current?.id ?? ""); setShareLabel(false); }, [current?.id]);

  // After saving, the next bark starts at the top of the screen
  useEffect(() => {
    if (saved && article.current && article.current.getBoundingClientRect().top < 0) article.current.scrollIntoView();
  }, [saved]);

  function goTo(to: string | undefined) {
    if (!to || to < days[0] || to > lastDay) return;
    const first = clips!.find(onDay(to));
    if (first) setChosen(first.id);
    setDay(to);
    setAim({ at: first ? barkTime(first) : wholeDay(to).from });
  }

  async function save(draft: Draft) {
    if (saving || !current) return;
    setSaving(true);
    const done = shareLabel ? [current, ...near] : [current];
    try {
      const { ids } = await call<{ ids: number[] }>("/labels", { clip_ids: done.map((clip) => clip.id), ...draft });
      const left = clips!.filter((clip) => !done.includes(clip));
      setSaved({ ids, first: current, count: done.length, draft });
      setChosen((left.find((clip) => barkTime(clip) > barkTime(current)) ?? left.at(-1))?.id ?? "");
      setClips(left);
      onChange();
    } catch (e) { onError(e); } finally { setSaving(false); }
  }

  async function undo() {
    if (!saved) return;
    try {
      await call("/labels/undo", { ids: saved.ids });
      await load();
      setChosen(saved.first.id);
      setSaved(null);
      onChange();
    } catch (e) { onError(e); }
  }

  if (!clips) return null;
  const fresh = clips.filter((clip) => !clip.label).length;
  const old = clips.length - fresh;
  const earlier = days.filter((d) => d < shownDay).at(-1);
  const later = days.find((d) => d > shownDay);
  const waiting = clips.filter(onDay(shownDay)).length;
  const place = current ? clips.indexOf(current) : -1;

  return (
    <main>
      <div className="top">
        <div>
          <h1>{clips.length ? `${plural(clips.length, "bark")} to label` : "Nothing to label"}</h1>
          {old > 0 && <p className="soft">{fresh ? `${fresh} new, and ${old} that only need` : `${old === 1 ? "It only needs" : "They only need"}`} an emotion</p>}
        </div>
        {clips.length > 0 && (
          <div className="arrows day-picker">
            <button className="quiet" disabled={!earlier} onClick={() => goTo(earlier)} aria-label="Earlier day with barks"><Arrow back /></button>
            <input type="date" aria-label="Day" value={shownDay} min={days[0]} max={lastDay} onChange={(e) => goTo(e.target.value)} />
            <button className="quiet" disabled={!later} onClick={() => goTo(later)} aria-label="Later day with barks"><Arrow /></button>
          </div>
        )}
      </div>

      {!!status?.on_the_way && <p className="coming" role="status">{status.on_the_way === 1 ? "A bark was just heard. Its clip is" : `${status.on_the_way} barks were just heard. Their clips are`} on the way.</p>}

      {clips.length === 0 && <p className="empty">{status?.clips ? "Every clip has a label. " : "No clips have arrived yet. Start listening in the Bark Collar app. "}New ones show up here by themselves.</p>}

      {current && (
        <section className="day-box">
          <h2>{longDay(shownDay)} <span className="soft">{waiting ? `${waiting} waiting` : "Nothing waiting"}</span></h2>
          <Timeline clips={clips} current={current} together={shareLabel ? near : []} aim={aim} onChoose={(clip) => setChosen(clip.id)} onDay={setDay} />
          {old > 0 && <p className="key"><i className="new" /> New <i className="hollow" /> Only needs an emotion</p>}
        </section>
      )}

      {current && (
        <article key={current.id} ref={article}>
          <div className="bark-title">
            <h2>Bark at {exactTimeOfDay(barkTime(current))} <span className="soft">{longDay(dayOf(barkTime(current)))}</span></h2>
            <div className="arrows">
              <button className="quiet" disabled={place === 0} onClick={() => setChosen(clips[place - 1].id)} aria-label="Previous bark" title="Previous bark"><Arrow back /></button>
              <button className="quiet" disabled={place === clips.length - 1} onClick={() => setChosen(clips[place + 1].id)} aria-label="Next bark" title="Next bark"><Arrow /></button>
            </div>
          </div>
          <Player clip={current} shortcut />
          <div className="about">
            <ClipFacts clip={current} />
            <ComingSoon />
          </div>
          {current.label && <p className="coming">You already chose a cause for this bark. Add how the dog sounded, then save.</p>}
          <LabelForm label={current.label} onSave={save} onError={onError} saveText={saving ? "Saving" : "Save and go to next"} shortcuts>
            {near.length > 0 && (
              <label className="share">
                <input type="checkbox" checked={shareLabel} onChange={(e) => setShareLabel(e.target.checked)} />
                <span>Use the same label for the {near.length === 1 ? "other bark" : `${near.length} other barks`} within 2 minutes</span>
              </label>
            )}
          </LabelForm>
        </article>
      )}

      {saved && (
        <div className="toast" role="status">
          <span>{saved.count > 1 ? `${saved.count} barks saved` : "Saved"}: {describe(saved.draft)}</span>
          <button onClick={undo}>Undo</button>
        </div>
      )}
    </main>
  );
}
