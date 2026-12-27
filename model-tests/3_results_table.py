"""Print the main rows of the results table, then test noise types the layer never heard."""
import numpy as np

from common import (CED_DOG, CLEAN, NOISES, SCORES, YAMNET_DOG, build_clips, caught, clip_info, cross_validate,
                    save_results, show, to_logit, trained_layer, training_rows)

clips = build_clips()
dog, fold, level, noise, category = clip_info(clips)
data = np.load(SCORES)
loud = data["loud"]
x = to_logit(data["ced_tiny"])
print(f"{(dog & (level == CLEAN)).sum()} clean dog clips, {(dog & (level == 0)).sum()} mixes per noise level, "
      f"{(~dog).sum()} non-bark clips\n")

scores = {
    "YAMNet": data["yamnet"][:, :, YAMNET_DOG].max((1, 2)),
    "CED-tiny": data["ced_tiny"][:, :, CED_DOG].max((1, 2)),
    "CED-mini": data["ced_mini"][:, :, CED_DOG].max((1, 2)),
    "CED-tiny + trained layer": cross_validate(x, loud, dog, fold, trained_layer),
}
save_results("main", [show(n, s, dog, level) for n, s in scores.items()], clips, scores)

print("\nNoise types left out of training:")
hits = {20: [], 10: [], 5: [], 0: []}
for left_out in NOISES:
    score = np.zeros(len(clips))
    for f in range(1, 6):
        use = (fold != f) & (noise != left_out) & (category != left_out)
        model = trained_layer().fit(*training_rows(x, loud, dog, use))
        test = fold == f
        score[test] = model.predict_proba(x[test].reshape(-1, x.shape[2]))[:, 1].reshape(test.sum(), -1).max(1)
    cutoff = caught(score, dog, level)[1]
    for k in hits:
        hits[k] += list((score > cutoff)[dog & (level == k) & (noise == left_out)])
print("Medium noise", f"{np.mean(hits[10]):.1%}", "  Noise as loud as the bark", f"{np.mean(hits[0]):.1%}")
