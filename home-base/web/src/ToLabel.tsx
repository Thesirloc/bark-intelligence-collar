import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { barkTime, call, type Clip, dayName, type Draft, exactTimeOfDay, plural, type Status } from "./api";
import { useDescribe } from "./causes";
import { ClipFacts } from "./ClipFacts";
import { ComingSoon } from "./ComingSoon";
import { LabelForm } from "./LabelForm";
import { Player } from "./Player";
import { Timeline } from "./Timeline";

const NEAR = 120_000;       // barks this close can share a label

const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const longDay = (day: string) => new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T12:00`));
function wholeDay(day: string) {
  const from = new Date(`${day}T00:00`), to = new Date(from);
  to.setDate(to.getDate() + 1);
  return { from: from.getTime(), to: to.getTime() };
}

export function ToLabel({ status, onChange, onError }: { status: Status | null; onChange: () => void; onError: (e: unknown) => void }) {
  const describe = useDescribe();
  const [clips, setClips] = useState<Clip[] | null>(null);        // every clip waiting, oldest first
  const [day, setDay] = useState("");
  const [chosen, setChosen] = useState("");                       // stays put when new clips arrive
  const [shareLabel, setShareLabel] = useState(false);
  const [saved, setSaved] = useState<{ ids: number[]; first: Clip; count: number; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const article = useRef<HTMLElement>(null);

  const load = useCallback(() => call<Clip[]>("/to-label").then(setClips, onError), [onError]);
  useEffect(() => { void load(); }, [load, status?.clips, status?.to_label, status?.need_emotion]);

  const days = useMemo(() => [...new Set(clips?.map((clip) => dayOf(barkTime(clip))))], [clips]);
  const shownDay = day || days.at(-1) || dayOf(Date.now());
  const today = useMemo(() => clips?.filter((clip) => dayOf(barkTime(clip)) === shownDay) ?? [], [clips, shownDay]);
  const current = today.find((clip) => clip.id === chosen) ?? today[0];
  // Close barks can share a label, but only with barks that are waiting for the same thing
  const near = current ? today.filter((clip) => clip !== current && Math.abs(barkTime(clip) - barkTime(current)) <= NEAR && clip.label?.cause === current.label?.cause) : [];
  useEffect(() => { setChosen(current?.id ?? ""); setShareLabel(false); }, [current?.id]);

  // After saving, the next bark starts at the top of the screen
  useEffect(() => {
    if (saved && article.current && article.current.getBoundingClientRect().top < 0) article.current.scrollIntoView();
  }, [saved]);

  const goTo = (to: string | undefined) => { if (to) { setDay(to); setChosen(""); } };

  async function save(draft: Draft) {
    if (saving || !current) return;
    setSaving(true);
    const done = shareLabel ? [current, ...near] : [current];
    try {
      const { ids } = await call<{ ids: number[] }>("/labels", { clip_ids: done.map((clip) => clip.id), ...draft });
      const left = today.filter((clip) => !done.includes(clip));
      setSaved({ ids, first: current, count: done.length, draft });
      setDay(shownDay);
      setChosen((left.find((clip) => barkTime(clip) > barkTime(current)) ?? left.at(-1))?.id ?? "");
      setClips(clips!.filter((clip) => !done.includes(clip)));
      onChange();
    } catch (e) { onError(e); } finally { setSaving(false); }
  }

  async function undo() {
    if (!saved) return;
    try {
      await call("/labels/undo", { ids: saved.ids });
      await load();
      setDay(dayOf(barkTime(saved.first)));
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

  return (
    <main>
      <div className="top">
        <div>
          <h1>{clips.length ? `${plural(clips.length, "bark")} to label` : "Nothing to label"}</h1>
          {old > 0 && <p className="soft">{fresh ? `${fresh} new, and ${old} that only need` : `${old === 1 ? "It only needs" : "They only need"}`} an emotion</p>}
        </div>
        {clips.length > 0 && (
          <div className="day-picker">
            <button className="quiet" disabled={!earlier} onClick={() => goTo(earlier)} aria-label="Earlier day with barks"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
            <input type="date" aria-label="Day" value={shownDay} max={dayOf(Date.now())} onChange={(e) => goTo(e.target.value)} />
            <button className="quiet" disabled={!later} onClick={() => goTo(later)} aria-label="Later day with barks"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
          </div>
        )}
      </div>

      {!!status?.on_the_way && <p className="coming" role="status">{status.on_the_way === 1 ? "A bark was just heard. Its clip is" : `${status.on_the_way} barks were just heard. Their clips are`} on the way.</p>}

      {clips.length === 0 && <p className="empty">{status?.clips ? "Every clip has a label. " : "No clips have arrived yet. Start listening in the Bark Collar app. "}New ones show up here by themselves.</p>}

      {clips.length > 0 && (
        <section className="day-box">
          <h2>{longDay(shownDay)} <span className="soft">{today.length ? `${today.length} waiting` : "Nothing waiting"}</span></h2>
          {current ? <Timeline clips={today} day={wholeDay(shownDay)} current={current} together={shareLabel ? near : []} onChoose={(clip) => setChosen(clip.id)} /> : (
            <div className="row">{[earlier, later].map((d) => d && <button key={d} className="quiet" onClick={() => goTo(d)}>Go to {longDay(d)}</button>)}</div>
          )}
          {today.some((clip) => clip.label) && <p className="key"><i className="new" /> New <i className="hollow" /> Only needs an emotion</p>}
        </section>
      )}

      {current && (
        <article key={current.id} ref={article}>
          <h2>Bark at {exactTimeOfDay(barkTime(current))}</h2>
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
