# Test report

| Test | State |
|---|---|
| Battery drain over at least 4 hours | Done, below |
| Precision and recall on held-out audio | Done, below |
| False alarms from recorded everyday sounds | Done, below |
| False alarms in the home, and the retrained detector | Done, below |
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
- ESC-50 has no speech, TV, door slam or child shouting. Speech and TV are tested in the next section. Door slam and child shouting are not
  measured.
- These figures are for the first detector, in app 1.0 to 1.2.

## Home use, and the retrained detector

**At home the first detector was much worse than the desk test suggested. Retraining removed four in five of those false alarms.**

The app recorded 118 clips over one evening, one night and the next day. Two other sound models and a search for repeated recordings showed that
only 40 clips clearly held a bark. **70 were false alarms,** mostly people talking and TV, and 8 were unclear.

App 1.3 has a layer retrained on those clips, and on open recordings of 40 English speakers and 200 Hindi pieces.

| Tested on recordings it had not learned from | First detector | Retrained, app 1.3 |
|---|---|---|
| Home false alarms that still set it off | 43 of 70 | **8 of 70** |
| The same sounds made loud, as if close to the phone | 43 of 70 | **22 of 70** |
| New English speakers who set it off | 11 of 400 | **3 of 400** |
| New Hindi speakers who set it off | 2 of 200 | 2 of 200 |
| Other desk sounds that set it off | 78 of 3,920 | **59 of 3,920** |
| Home clips with a bark, still caught | 37 of 40 | 34 of 40 |
| Desk barks caught | 430 of 440 | 427 of 440 |

**What I learned**

- **It was the TV and the room, not speech itself.** Clear speech set off the first detector only 3% of the time.
- **Learning only from my home made it worse for new people.** In that version, 53 of 400 pieces of English speech set it off. Adding many other
  voices fixed it.

**How it was tested**

- The home clips were split into five stretches of time, the desk recordings into five groups, and the English speakers into five groups. Each part
  was scored by a layer that had not met it. For this test, no layer had met any Hindi.
- Scores for every recording: [`home_clip_scores.csv`](../model-tests/results/home_clip_scores.csv) and
  [`speech_scores.csv`](../model-tests/results/speech_scores.csv). The script is [`10_retrain_home.py`](../model-tests/10_retrain_home.py).

**Limits**

- The home clips are only sounds that the first detector picked. The new one may be set off by sounds that are not in this list.
- Replayed through the test, the first detector is set off by 43 of its 70 false alarms, not all 70, because the 0.5 s checks fall at slightly
  different moments.
- Software sorted the home clips into barks and false alarms. A person has not listened to all of them.
- Many home barks are replays of the same recordings, so "34 of 40" says little about new dogs.
- The cut-off, 0.88, was chosen after seeing these results, so they may be slightly flattering.
- Loud TV close to the phone is still the weak spot.
- App 1.3 has not been measured live at home yet.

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

- The test used the first detector. The retrained one does the same amount of work, so the drain should be the same, but that is not measured.
- 35 hours is worked out from a 19% drop. The phone was not run until empty.
- The screen was off and nobody used the phone, but other apps may have run in the background. So this is the drain of the whole phone, not of
  our app alone.
- GPS found a position only in the first minute, most likely because the phone was indoors. A day outdoors may use more.
