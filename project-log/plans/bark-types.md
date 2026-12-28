# Plan: bark types and a confusion matrix

**Status: planned, not built.** This is the optional stretch goal in the brief. It starts only after the core test report is finished.

![From a labelled bark to a confusion matrix](../diagrams/bark-types.png)

## The four types

The label comes from what was happening, not from how the bark sounds. Otherwise the test only checks whether the model agrees with our ears.

| Type | What was happening |
|---|---|
| Alert | Doorbell, stranger, or a noise outside |
| Play | In a game with a person or a dog |
| Frustration | Can't reach or do something: behind a gate, on a leash, shut in |
| Attention-seeking | Facing a person and asking for food, a ball or to go out |

## Steps

| Step | Time |
|---|---|
| 1. Add two questions to the label form: "What type of bark was it?" (pick one, or "Can't tell") and "Which dog or recording is this?" | 15 min |
| 2. Collect 30 barks for each type, from at least 5 dogs or recordings each | 60 to 90 min |
| 3. Label them | 30 to 40 min |
| 4. Train a small layer on CED-tiny's 527 sound scores, test it, and write up the matrix | 15 min |
| 5. If time allows, show the type live in the app and on the Charts page | 35 min |

## Keeping the test fair

- **Whole dogs and recordings are held back.** If one dog's barks were in both training and testing, the model could simply know the dog.
- **One sound file is one recording,** however often it is played.
- **The model's guess stays hidden** until the person has answered, so it cannot influence the label.
- **"Can't tell" barks are left out.** A type with fewer than 20 barks is reported as "too few to judge".

## What to expect

Guessing gets 25%. Published results are modest:

| Study | Result |
|---|---|
| [Molnár and others, 2008](https://phys.org/news119700231.html) | 43% right across six situations. Play was the hardest |
| [Hantke and others, 2018](https://d-nb.info/124848410X/34) | 33% on average across seven situations, where guessing gets 14%. People got 24% |
| [Abzaliev and others, 2024](https://arxiv.org/html/2404.18739v1) | 62% across four groups of dog sounds, where always picking the most common gets 56% |

With 30 barks for each type, each score could be off by about 18 points either way. So we report the counts as well as the percentages.

## Where the barks can come from

- **Real dogs** near the phone, with the situation written down.
- **Play:** [30 recorded play sessions with 17 dogs](https://zenodo.org/records/18972388), under CC BY 4.0.
- **Alert, frustration, attention-seeking:** single recordings from sites such as [Freesound](https://freesound.org), with the link and licence kept.

We found no open set of recordings labelled as frustration or attention-seeking, so those two need the most searching.
