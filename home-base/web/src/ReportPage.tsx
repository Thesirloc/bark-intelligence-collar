import { useEffect, useState } from "react";
import { call, EMOTIONS, plural, type Report, type Status } from "./api";
import { useCauses } from "./causes";
import { Bars, Columns } from "./Charts";

const hourName = (h: number) => new Intl.DateTimeFormat(undefined, { hour: "numeric" }).format(new Date(2026, 0, 1, h));
const dayText = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, options).format(new Date(`${day}T12:00`));

export function ReportPage({ status, onError }: { status: Status | null; onError: (e: unknown) => void }) {
  const causes = useCauses();
  const [report, setReport] = useState<Report | null>(null);
  useEffect(() => { call<Report>("/report").then(setReport, onError); }, [status?.clips, status?.to_label, status?.need_emotion, status?.own_causes, onError]);
  if (!report) return null;

  const wrong = report.causes.find((c) => c.cause === "not_a_bark")!.count;
  const sure = report.labelled - report.causes.find((c) => c.cause === "not_sure")!.count;
  return (
    <main>
      <h1>Charts</h1>
      <section className="download">
        <div>
          <h2>{report.labelled} of {plural(report.clips, "clip")} labelled</h2>
          <p className="soft">The ZIP has every labelled clip: a spreadsheet, the sound and the motion data.</p>
        </div>
        {report.labelled > 0 ? <a className="main" href="/api/download" download>Download ZIP</a> : <button className="main" disabled>Download ZIP</button>}
      </section>

      {report.clips === 0 ? <p className="empty">Charts appear here once the first clip arrives.</p> : (
        <>
          <section>
            <h2>What caused the barks</h2>
            <p className="soft">Labelled clips, by main cause</p>
            <Bars heading="Cause" points={report.causes.map((c) => ({ name: causes.name(c.cause), count: c.count, detail: c.also ? `Also an extra cause in ${c.also} more` : undefined }))} />
            {sure > 0 && <p className="finding">{wrong} of {plural(sure, "clip")} ({Math.round((wrong / sure) * 100)}%) turned out not to be a bark. Clips marked “not sure” are not counted.</p>}
          </section>
          <section>
            <h2>How the dog sounded</h2>
            <p className="soft">Clips with an emotion. One clip can have several</p>
            {report.with_emotion ? <Bars heading="Emotion" points={report.emotions.map((e) => ({ name: EMOTIONS[e.emotion], count: e.count }))} />
              : <p className="empty">This fills in once you add emotions on the To label page.</p>}
          </section>
          <section>
            <h2>Time of day</h2>
            <p className="soft">All clips except those marked “not a bark”</p>
            <Columns heading="Hour" every={6} points={report.hours.map((count, h) => ({ name: hourName(h), count, detail: `${hourName(h)} to ${hourName((h + 1) % 24)}` }))} />
          </section>
          <section>
            <h2>Last 14 days</h2>
            <p className="soft">All clips except those marked “not a bark”</p>
            <Columns heading="Day" every={3} points={report.days.map(({ day, count }) => ({ name: dayText(day, { day: "numeric", month: "short" }), count, detail: dayText(day, { weekday: "short", day: "numeric", month: "short" }) }))} />
          </section>
        </>
      )}
    </main>
  );
}
