import { useState } from "react";
import { call } from "./api";

export function SignIn({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  return (
    <main className="sign-in">
      <img src="/icon.svg" alt="" width="56" height="56" />
      <h1>Bark Collar</h1>
      <p>Listen to each bark and say what caused it.</p>
      <form onSubmit={(e) => { e.preventDefault(); call<{ name: string }>("/sign-in", { name, pin }).then((r) => onDone(r.name), (x) => { setError(x.message); setPin(""); }); }}>
        <label>Your name <input value={name} maxLength={40} autoComplete="given-name" required onChange={(e) => setName(e.target.value)} /></label>
        <label>PIN <input value={pin} inputMode="numeric" autoComplete="off" required onChange={(e) => setPin(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="main">Open</button>
      </form>
      <p className="soft">The PIN is shown on the laptop, where the home base was started. You only enter it once on each device.</p>
    </main>
  );
}
