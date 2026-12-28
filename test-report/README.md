# Test report

| Test | State |
|---|---|
| Battery drain over at least 4 hours | Done, below |
| Precision and recall on held-out audio | To do |
| False alarms: door slam, vacuum, cough, child shouting, TV | To do |
| GPS accuracy on a known route | To do |

## Battery

**The phone would listen for about 35 hours on a full charge.**

![Battery level over 6 h 37 min of listening](battery/battery.png)

| Measured | Result |
|---|---|
| Phone | Samsung Galaxy S10+ (SM-G975F), not worn |
| Time | 28 December 2026, 2:35 am to 9:12 am: 6 h 37 min without a break or a charger |
| Battery level | 85% to 66%, or 2.9% an hour |
| Charge used | 748 mAh, or 113 mA on average |
| Battery temperature | 26 to 33 °C |
| Bark checks | One every 0.5 s. None were skipped |
| Work done | 24 clips recorded, 21 sent over Wi-Fi |

**How it was measured.** The app writes the battery level, charge, temperature and its own state to a file every minute. The raw file is
[`battery/battery.csv`](battery/battery.csv), with 410 readings. [`battery/chart.py`](battery/chart.py) picks the longest run without a charger,
prints these numbers and draws the chart.

**Limits**

- 35 hours is worked out from a 19% drop. The phone was not run until empty.
- The screen was off and nobody used the phone, but other apps may have run in the background. So this is the drain of the whole phone, not of
  our app alone.
- GPS found a position only in the first minute, most likely because the phone was indoors. A day outdoors may use more.
