"""CED-tiny + TabPFN v2, next to the simple layer trained on the same number of examples."""
import os

os.environ["TABPFN_DISABLE_TELEMETRY"] = "1"
os.environ["TABPFN_ALLOW_CPU_LARGE_DATASET"] = "true"

import numpy as np
from sklearn.decomposition import PCA
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from tabpfn import TabPFNClassifier

from common import SCORES, TABPFN, build_clips, clip_info, cross_validate, save_results, show, to_logit, trained_layer

EXAMPLES = 1000                 # TabPFN re-reads its training examples each time, so keep the set small


def tabpfn():
    return make_pipeline(StandardScaler(), PCA(60, random_state=0),
                         TabPFNClassifier(model_path=str(TABPFN), device="cpu", n_estimators=2))


clips = build_clips()
dog, fold, level, _, _ = clip_info(clips)
data = np.load(SCORES)
x, loud = to_logit(data["ced_tiny"]), data["loud"]
scores = {"CED-tiny + trained layer (1,000 examples)": cross_validate(x, loud, dog, fold, trained_layer, EXAMPLES),
          "CED-tiny + TabPFN v2 (1,000 examples)": cross_validate(x, loud, dog, fold, tabpfn, EXAMPLES)}
save_results("tabpfn", [show(n, s, dog, level) for n, s in scores.items()], clips, scores)
