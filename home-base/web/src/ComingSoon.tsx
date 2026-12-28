import { useState } from "react";

const ITEMS = [
  { name: "CCTV snapshot", icon: "M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" },
  { name: "Video footage", icon: "M3 6h12v12H3zM15 10.5l6-3.5v10l-6-3.5z" },
];

/** Holds the place for the home's cameras. They come before the label, to help the owner remember what happened. */
export function ComingSoon() {
  const [asked, setAsked] = useState(false);
  return (
    <section className="coming-soon" aria-label="See what happened">
      <h3>See what happened</h3>
      <div>
        {ITEMS.map(({ name, icon }) => (
          <button key={name} onClick={() => setAsked(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
            <span>{name}</span><small>Coming soon</small>
          </button>
        ))}
      </div>
      <p className="soft" role="status">{asked ? "Not available yet. A later version will connect to your home cameras and show the same 20 seconds here." : ""}</p>
    </section>
  );
}
