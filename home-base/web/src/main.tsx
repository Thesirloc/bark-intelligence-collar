import "@fontsource-variable/atkinson-hyperlegible-next";
import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { AllClips } from "./AllClips";
import { ApiError, call, type Status } from "./api";
import { CausesProvider } from "./causes";
import { ReportPage } from "./ReportPage";
import { SignIn } from "./SignIn";
import "./style.css";
import { ToLabel } from "./ToLabel";

const PAGES = { label: "To label", clips: "All clips", charts: "Charts" };
type Page = keyof typeof PAGES;
const pageFromAddress = (): Page => { const p = location.hash.slice(1); return p in PAGES ? (p as Page) : "label"; };

function App() {
  const [name, setName] = useState<string | null | undefined>(undefined);     // undefined until we know
  const [page, setPage] = useState(pageFromAddress);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");

  const onError = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.code === 401) setName(null);
    else setError((e as Error).message);
  }, []);
  const refresh = useCallback(() => {
    call<Status>("/status").then((s) => {
      setError("");
      setStatus((old) => (old && JSON.stringify(old) === JSON.stringify(s) ? old : s));
    }, onError);
  }, [onError]);

  useEffect(() => { call<{ name: string }>("/me").then((me) => setName(me.name), onError); }, [onError]);
  useEffect(() => {
    if (!name) return;
    refresh();
    const timer = setInterval(() => document.hidden || refresh(), 3000);
    return () => clearInterval(timer);
  }, [name, refresh]);
  useEffect(() => {
    const move = () => { setPage(pageFromAddress()); scrollTo(0, 0); };
    addEventListener("hashchange", move);
    return () => removeEventListener("hashchange", move);
  }, []);

  if (name === null) return <SignIn onDone={setName} />;
  if (name === undefined) return error ? <main><p className="error">{error}</p></main> : null;

  const waiting = (status?.to_label ?? 0) + (status?.need_emotion ?? 0);
  return (
    <CausesProvider ownCauses={status?.own_causes} onError={onError}>
      <nav aria-label="Pages">
        <img src="/icon.svg" alt="Bark Collar" width="32" height="32" />
        {(Object.keys(PAGES) as Page[]).map((p) => (
          <a key={p} href={`#${p}`} aria-current={page === p ? "page" : undefined}>
            {PAGES[p]}{p === "label" && waiting > 0 && <span className="count" aria-label={`${waiting} barks`}>{waiting}</span>}
          </a>
        ))}
        <button className="who" onClick={() => call("/sign-out", {}).then(() => setName(null), onError)}>{name}<span>Sign out</span></button>
      </nav>
      {error && <p className="error banner" role="alert">{error}</p>}
      {page === "label" && <ToLabel status={status} onChange={refresh} onError={onError} />}
      {page === "clips" && <AllClips status={status} onChange={refresh} onError={onError} />}
      {page === "charts" && <ReportPage status={status} onError={onError} />}
    </CausesProvider>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
