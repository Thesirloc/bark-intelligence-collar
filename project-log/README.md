# Project log

How the project was planned, designed and changed along the way.

| Folder | What it holds |
|---|---|
| [`diagrams`](diagrams) | The architecture pictures, and the small scripts that draw them |
| [`plans`](plans) | Plans for work that is not built yet |
| [`screens`](screens) | The collar app, and the labelling page from the first version to the current one |

## Architecture

Solid teal boxes are in the prototype. Dashed amber boxes are for later.

![The full architecture, with the prototype and the future scope](diagrams/architecture.png)

## What happened when

| Date | Work |
|---|---|
| 27 Dec 2026 | Read the research and compared detectors: YAMNet, CED-tiny, CED-mini, TabPFN and EmbeddingGemma 2 |
| 27 Dec 2026 | Chose CED-tiny with our own small trained layer, and designed the system |
| 27 Dec 2026 | Built the Android app and the home base, and connected them |
| 28 Dec 2026 | Left the phone listening overnight, and used those clips to improve the labelling page |
| 28 Dec 2026 | Added emotions, the owner's own causes, and a timeline to pick barks from |
| 28 Dec 2026 | Drew the full architecture, and planned bark types and emotion learning |
| 28 Dec 2026 | Measured battery life and the detector, and found that TV and people set it off at home |
| 28 Dec 2026 | Retrained the detector on those sounds and on many voices, in app 1.3 |

## What broke, and what we changed

| What broke | Why | What we changed |
|---|---|---|
| The detector missed quiet barks, and 5.8% of other sounds that start suddenly set it off | It had learned only from full-volume clips that were already playing | Trained it again with quiet clips and clips that start in a silent room. Two of the last three checks must now agree. False alarms fell to 2% |
| At home, 70 of 118 clips were TV or people, not barks | The desk test had no speech or TV | Retrained the layer on those clips and on many voices. Home false alarms fell from 43 to 8 of 70 in a held-out test |
| App 1.0 crashed when the phone froze for more than about 10 s | The sound it wanted had already left the 30 s buffer | App 1.1 skips to the newest sound. It passed freezes of 3, 12 and 45 s |
| Clips showed a GPS position that was hours old as if it were new | The app sent its last known position, however old it was | App 1.2 and the home base only accept a position from the last 30 s. Older ones are cleared from saved clips |
| `npm install` failed on the Windows laptop | Node was too old, and npm tried to compile the database package | Asked for Node 22.14 or newer, and installed with `--ignore-scripts` |
| "Join barks close together" on the page was confusing | It hid single barks inside groups | Replaced it with a timeline where each bark can be opened on its own |

The full story is in the [failure log](../test-report/failure-log.md).

## The collar app

Real screenshots from the Galaxy S10+ on 28 December 2026. The pairing code is covered. They show the first detector, with its cut-off of 0.81.
App 1.3 looks the same, with a cut-off of 0.88.

| Screen | What it shows |
|---|---|
| [1. Listening](screens/app/1-listening.png) | 2:36 am, battery at 84%. Connected to the home base, with no clips yet |
| [2. A bark is heard](screens/app/2-bark-heard.png) | 2:38 am. The score is 0.86, over the cut-off, and the first clip is sent |
| [3. The laptop is off](screens/app/3-laptop-off.png) | 9:12 am, battery at 66%. 24 clips found, 21 sent, and 3 waiting safely on the phone |
| [4. Settings](screens/app/4-settings.png) | 1:15 pm. All 34 clips are sent. The cut-off can be changed here |

## The home base on the laptop

[The terminal](screens/home-base/terminal.png) on 27 December 2026, from 10:16 to 10:26 pm. Each "Bark heard" line is an alert sent at once, and
each "Clip saved" line is the recording that follows within about a minute. The PIN and pairing code are covered.

## How the labelling page changed

Screen 1 uses made-up clips. The others show real bark times from the first night, with stand-in sound.

| Version | What changed |
|---|---|
| [1. First version](screens/1-first-version.png) | One tap saves a cause. Close barks are joined into one item |
| [2. Whole day](screens/2-whole-day-timeline.png) | A line from 12 am to 11:59 pm, clip details, emotions, new causes, and "Coming soon" for CCTV |
| [3. Six hours](screens/3-six-hour-timeline.png) | One line to drag left and right, six hours at a time |
| [4. Inside a circle](screens/4-barks-inside-a-circle.png) | A numbered circle opens to show each bark |
| [5. On a phone](screens/5-on-a-phone.png) | The same page at phone size |
| [6. Charts](screens/6-charts.png) | The Report page is now called Charts |
