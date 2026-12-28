"""Precision, recall and false alarms for the test report, using the app's rule: 2 of the last 3 checks.

Run 8_app_layer.py first. Each fifth of the recordings is scored by a layer trained on the other four, and with a
cut-off chosen on the other four. So neither the layer nor the cut-off has met the recordings it is tested on.
Saves results/app_clip_scores.csv, with one row for each test recording.
"""
import csv
import importlib

import numpy as np

from common import CLEAN, DATA, FALSE_ALARMS, RESULTS, SCORES, build_clips, clip_info, to_logit, trained_layer, training_rows

two_of_three = importlib.import_module("8_app_layer").two_of_three
EVERYDAY = {"door_wood_knock": "Knock on a wooden door", "vacuum_cleaner": "Vacuum cleaner", "coughing": "Coughing", "crying_baby": "Crying baby",
            "laughing": "Laughing", "clapping": "Clapping", "door_wood_creaks": "Creaking door", "cat": "Cat"}

clips = build_clips()
dog, fold, level, _, category = clip_info(clips)
kept = np.where(~dog | np.isin(level, (CLEAN, 10, 0)))[0]
data, extra = np.load(SCORES), np.load(DATA / "app_scores.npz")
normal, quiet, arriving = to_logit(data["ced_tiny"]), to_logit(extra["quiet"]), to_logit(extra["arriving"])


def train(use):
    parts = [training_rows(x, data["loud"], dog, use) for x in (normal, quiet)]
    parts.append(training_rows(arriving, extra["loud"], dog[kept], use[kept]))
    return trained_layer().fit(np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts]))


checks = np.zeros(arriving.shape[:2])
for f in range(1, 6):
    test = fold[kept] == f
    checks[test] = train(fold != f).predict_proba(arriving[test].reshape(-1, 527))[:, 1].reshape(test.sum(), -1)
score, is_dog, part, loud, kind = two_of_three(checks), dog[kept], fold[kept], level[kept], category[kept]

cutoff = np.zeros(len(score))
for f in range(1, 6):
    others = np.sort(score[~is_dog & (part != f)])[::-1]
    cutoff[part == f] = others[int(FALSE_ALARMS * len(others))]
flagged = score > cutoff
print("Cut-offs:", sorted({round(float(c), 3) for c in cutoff}))

wrong, n_other = int(flagged[~is_dog].sum()), int((~is_dog).sum())
print(f"\nOther sounds: {wrong} of {n_other} set it off ({wrong / n_other:.1%})")
print(f"{'Barks':28s} {'caught':>10s} {'recall':>8s}")
for name, k in (("Clean", CLEAN), ("Medium noise, 10 dB", 10), ("Noise as loud as the bark", 0)):
    m = is_dog & (loud == k)
    print(f"{name:28s} {int(flagged[m].sum()):4d}/{int(m.sum()):4d} {flagged[m].mean():8.1%}")
hits, n_dog = int(flagged[is_dog].sum()), int(is_dog.sum())
print(f"{'All':28s} {hits:4d}/{n_dog:4d} {hits / n_dog:8.1%}")
print(f"Precision: {hits / (hits + wrong):.1%}  ({hits} right out of {hits + wrong} alarms)")
print("\nFalse alarms by sound:")
for c, name in EVERYDAY.items():
    m = kind == c
    print(f"  {name:26s} {int(flagged[m].sum()):3d} of {int(m.sum())}")
worst = sorted(((int(flagged[kind == c].sum()), int((kind == c).sum()), c) for c in set(kind[~is_dog])), reverse=True)[:6]
print("  worst:", ", ".join(f"{c} {n}/{t}" for n, t, c in worst))

with open(RESULTS / "app_clip_scores.csv", "w", newline="") as out:
    rows = csv.writer(out)
    rows.writerow(["recording", "sound", "is_bark", "noise", "fifth", "score", "cutoff", "called_a_bark"])
    for i, k in enumerate(kept):
        name = {CLEAN: "none", 10: "bark 10 dB louder", 0: "as loud as the bark"}.get(loud[i], str(loud[i]))
        rows.writerow([clips[k]["file"], kind[i], int(is_dog[i]), name, part[i], f"{score[i]:.4f}", f"{cutoff[i]:.4f}", int(flagged[i])])
