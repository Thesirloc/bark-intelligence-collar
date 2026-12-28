"""Draws battery.png from battery.csv, and prints the numbers used in the report. Needs matplotlib."""
import csv
from datetime import datetime, timedelta, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.dates as dates
import matplotlib.pyplot as plt

HERE = Path(__file__).parent
IST = timezone(timedelta(hours=5, minutes=30))
rows = list(csv.DictReader(open(HERE / "battery.csv")))
for r in rows:
    r["at"] = datetime.fromisoformat(r["time"].replace("Z", "+00:00")).astimezone(IST)

# The longest stretch with no gap over 2 minutes and no charger
runs = [[]]
for r in rows:
    if runs[-1] and (r["at"] - runs[-1][-1]["at"] > timedelta(minutes=2) or r["charging"] == "true"):
        runs.append([])
    if r["charging"] == "false":
        runs[-1].append(r)
run = max(runs, key=len)
a, b = run[0], run[-1]
hours = (b["at"] - a["at"]).total_seconds() / 3600
drop, used = int(a["percent"]) - int(b["percent"]), int(a["charge_mah"]) - int(b["charge_mah"])
print(f"{a['at']:%d %b %H:%M} to {b['at']:%H:%M}, {hours:.2f} h, {len(run)} readings")
print(f"{a['percent']}% to {b['percent']}%, {drop / hours:.2f}% an hour, {used} mAh, {used / hours:.0f} mA on average, full to empty about {100 * hours / drop:.0f} h")
print(f"battery {min(float(r['temperature_c']) for r in run)} to {max(float(r['temperature_c']) for r in run)} °C, checks skipped {b['skipped_checks']}, clips {b['clips_found']}")

INK, SOFT, LINE, TEAL = "#17282a", "#53686b", "#d5dfe0", "#1d5c63"
plt.rcParams.update({"font.family": "sans-serif", "font.size": 12, "text.color": INK})
fig, ax = plt.subplots(figsize=(10, 4.6), dpi=160)
ax.plot([r["at"] for r in run], [int(r["percent"]) for r in run], color=TEAL, lw=2.4, solid_capstyle="round")
for r, x, y, side in ((a, 0, 12, "left"), (b, 0, -24, "right")):
    ax.plot(r["at"], int(r["percent"]), "o", ms=8, color=TEAL, mec="white", mew=2, clip_on=False, zorder=3)
    ax.annotate(f"{r['percent']}% at {r['at']:%I:%M %p}".replace(" 0", " ").replace("AM", "am"), (r["at"], int(r["percent"])), (x, y), textcoords="offset points", ha=side, weight="bold")
ax.set_ylim(0, 100); ax.set_yticks(range(0, 101, 25), [f"{v}%" for v in range(0, 101, 25)])
ax.xaxis.set_major_locator(dates.HourLocator(tz=IST)); ax.xaxis.set_major_formatter(lambda v, _: dates.num2date(v, IST).strftime("%I %p").lstrip("0").lower())
ax.grid(axis="y", color=LINE); ax.set_axisbelow(True); ax.tick_params(length=0, colors=SOFT)
for s in ax.spines.values(): s.set_visible(False)
fig.text(0.012, 0.95, f"The battery fell {drop}% in {int(hours)} h {round(hours % 1 * 60)} min of listening", size=16, weight="bold")
fig.text(0.012, 0.895, "Samsung Galaxy S10+, logged by the app every minute, 28 December 2026", size=11.5, color=SOFT)
fig.subplots_adjust(left=0.055, right=0.985, top=0.84, bottom=0.08)
fig.savefig(HERE / "battery.png")
