# Bark Intelligence Collar

A wearable that hears a dog bark and records the 20 seconds around it, with motion, GPS and time. A home base stores each clip, and the
owner labels what caused the bark.

For this prototype the wearable is an Android phone. The product would be a small unit that fits on a dog collar.

## How it fits together

1. The phone listens all the time and runs the bark detector itself.
2. When it hears a bark, it tells the home base at once, and saves 10 s of sound from before and after.
3. Every minute it sends its waiting clips to the home base over home Wi-Fi.
4. The owner opens a web page, plays each clip and taps what caused it.
5. The clips can be downloaded and used to train the detector again. App 1.3 has a detector retrained this way: see the
   [test report](test-report).

Solid teal boxes are in the prototype. Dashed amber boxes are for later.

![The full architecture, with the prototype and the future scope](project-log/diagrams/architecture.png)

## What is here

| Folder | What it is |
|---|---|
| [`bark-collar-app`](bark-collar-app) | Android app in Kotlin, with build and install instructions |
| [`home-base`](home-base) | Server and labelling page in Node.js and React, with setup instructions |
| [`model-tests`](model-tests) | How the detector was chosen and trained, with raw scores for every test clip |
| [`test-receiver`](test-receiver) | A tiny stand-in for the home base, used while building the app |
| [`docs`](docs) | Research note and design memo |
| [`dataset`](dataset) | Labelled barks from the prototype, and how they were labelled |
| [`video`](video) | The prototype detecting a bark, end to end |
| [`test-report`](test-report) | Measured results, with the raw data |
| [`project-log`](project-log) | Diagrams, plans, screens, and what broke along the way |

## Try it

1. Start the home base: see [`home-base/README.md`](home-base/README.md).
2. Build and install the app: see [`bark-collar-app/README.md`](bark-collar-app/README.md).
3. Enter the laptop address and pairing code in the app, press **Start listening**, and play a bark near the phone.

## Status

| Item | State |
|---|---|
| [Research note](docs/research-note.pdf) | Done |
| [Design memo](docs/design-memo.pdf) | Done |
| App code | Done |
| Base station code | Done |
| [Labelled dataset and labelling note](dataset) | 137 barks in 40 clips |
| [Test report](test-report) with raw measurements | Detector, home use and battery measured. GPS route not measured |
| [Failure log](test-report/failure-log.md) | Done |
| [Video of the prototype](video/demo.mp4) | Done |

## Bill of materials

Nothing was bought for this prototype. These are the prices paid earlier.

| Part | Model | Paid |
|---|---|---|
| Collar unit | Samsung Galaxy S10+ (SM-G975F) | ₹15,000 |
| Home base | Acer Aspire 7 (pre-owned) | ₹50,000 |

## Photos

| The collar unit, listening | The home base |
|---|---|
| ![The phone running the Bark Collar app](photos/collar-unit.jpg) | ![The laptop showing the labelling page](photos/home-base.jpg) |

## Left for later versions

Sound from inside the home, video from the home's CCTV, and vitals such as heart and breathing rate. They are left out because
of time and budget. How each one would fit in is in the [`home-base` README](home-base/README.md#planned-for-later-versions). There are also
plans for [bark types](project-log/plans/bark-types.md) and [a model that learns emotions](project-log/plans/learning-emotions.md).
