# Plan: a model that learns emotions

**Status: future scope.** The prototype only collects the labels. It does not guess emotions.

The parts are in the "Learning emotions" area of the [architecture picture](../diagrams/architecture.png).

## Step 1: learn from the owner's labels

- The owner's labels are the right answers, so ordinary training comes first.
- One bark can have several emotions, so the model gives each emotion its own score.
- It learns from the bark's sound, the motion before it, the place, the time of day, sounds heard nearby and the cause. Home sound, the
  camera and vitals join later.

## Step 2: improve with reinforcement learning

- For each new bark the model suggests an emotion. The owner agrees (+1), corrects it (-1) or skips it (0).
- A contextual bandit, a simple kind of reinforcement learning, uses those rewards to learn three things: which emotion to suggest, which
  barks to ask about, and when to alert the owner.
- A correction also becomes a new label for step 1.

**Why not start with reinforcement learning?** A label says what the right answer is. A reward only says whether a guess was right, so
learning from rewards alone needs far more examples.

## Safety

- A new model is tested on days it has never seen, and replaces the old one only if it does better.
- Every version is kept, so we can go back.
- Everything runs on the home laptop, so recordings stay at home.

Emotions are what a person hears in the bark, not proof of what the dog felt. The model can only learn to agree with people.
