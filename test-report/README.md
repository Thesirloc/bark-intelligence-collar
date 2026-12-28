# Test report

| Test | State |
|---|---|
| Battery drain over at least 4 hours | Done, below |
| Precision and recall on held-out audio | Done, below |
| False alarms from recorded everyday sounds | Done, below |
| False alarms in the home | Speech and TV can set it off, see the limits below. Figures come with the retrained version |
| GPS accuracy on a known route | Not measured in this version |

## Bark detector

**It caught 430 of 440 barks (97.7%), and 80 of 3,920 other sounds (2.0%) set it off.**

| Barks it had never heard | Caught | Recall |
|---|---|---|
| Clean | 40 of 40 | 100% |
| Medium noise (bark 10 dB louder) | 199 of 200 | 99.5% |
| Noise as loud as the bark | 191 of 200 | 95.5% |
| **All** | **430 of 440** | **97.7%** |

**Precision was 84.3%:** 430 of its 510 alarms were barks. This depends on the mix of sounds. The test has nine other sounds for every bark,
so a quieter home would give a higher figure and a noisier one a lower figure.

| Everyday sound | False alarms |
|---|---|
| Knock on a door | 0 of 80 |
| Creaking door | 0 of 80 |
| Vacuum cleaner | 1 of 80 |
| Clapping | 1 of 80 |
| Crying baby | 2 of 80 |
| Coughing | 3 of 80 |
| **Laughing, the worst** | **12 of 80** |

After laughing, pigs and hens (10 of 80 each) and a hand saw (8 of 80) set it off most.

**How it was measured**

- The recordings are from ESC-50: 40 dog clips and 1,960 clips of 49 other sounds. Each dog clip was also mixed with vacuum, rain, washing machine,
  engine and wind noise.
- Each sound starts suddenly in a quiet recording, at a random volume, as it would near the phone.
- It uses the app's own rule: a check every 0.5 s, and a bark is when 2 of the last 3 checks pass the cut-off.
- **Held out:** each fifth of the recordings was scored by a detector trained on the other four, with a cut-off chosen on the other four.
- The score of every recording is in [`app_clip_scores.csv`](../model-tests/results/app_clip_scores.csv). To repeat the test, run
  [`9_test_report.py`](../model-tests/9_test_report.py).

**Limits**

- There are only 40 different dog clips. The noisy ones are the same barks with noise added.
- It ran on a computer, not through a phone microphone.
- **ESC-50 has no speech, TV, door slam or child shouting.** At home, speech and TV also set the detector off, so its false alarm rate there is
  higher than 2%. A version retrained on those recordings comes next.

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
