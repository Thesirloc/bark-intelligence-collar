# Bark detector tests

These scripts produce the results table in the Stage 1 research note, and the collar-size result in the Stage 2 design memo.

## Run it on Windows

You need Python 3.11, 3.12 or 3.13 and about 2 GB of free disk space. Open a terminal in this folder:

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python 1_download.py
.venv\Scripts\python 2_score_clips.py
.venv\Scripts\python 3_results_table.py
```

The download is about 720 MB. Step 2 took 10 minutes using one processor core. It uses all but one of yours, so it may be faster.

## What each script does

| Script | What it gives | Time |
|---|---|---|
| `1_download.py` | Test recordings and models, saved in `data` | Depends on your internet |
| `2_score_clips.py` | Raw scores from YAMNet, CED-tiny and CED-mini | About 10 minutes |
| `3_results_table.py` | The YAMNet, CED-tiny, CED-mini and trained-layer rows, and the 97% and 91% for unheard noise | Under a minute |
| `4_tabpfn.py` | The TabPFN row | About 6 minutes |
| `5_embeddinggemma.py` | The EmbeddingGemma 2 row | About 25 minutes |
| `6_esc50_check.py` | The ESC-50 frequency check | Under a minute |
| `7_yamnet_layer.py` | YAMNet + trained layer, the collar-size option in Stage 2 | About 3 minutes |
| `8_app_layer.py` | The layer inside the phone app, also trained on quiet and suddenly starting sounds. It was the layer in app 1.0 to 1.2 | About 10 minutes |
| `9_test_report.py` | Precision, recall and false alarms for the test report. Run it after `8_app_layer.py` | Under a minute |
| `10_retrain_home.py` | Retrains the layer on home false alarms and speech, and compares it with the old one. Its layer is the one in app 1.3 | About 4 minutes, plus a 470 MB download |

Two scripts need extra installs:

```
.venv\Scripts\python -m pip install -r requirements-tabpfn.txt
.venv\Scripts\python 1_download.py --tabpfn
.venv\Scripts\python 4_tabpfn.py

.venv\Scripts\python -m pip install -r requirements-gemma.txt
.venv\Scripts\python 5_embeddinggemma.py
```

EmbeddingGemma 2 downloads another 1.5 GB the first time and needs about 4 GB of free memory.

## Expected results

| Barks caught | Clean | Medium noise | Noise as loud as the bark |
|---|---|---|---|
| YAMNet | 100.0% | 68.5% | 29.5% |
| CED-tiny | 100.0% | 84.5% | 43.0% |
| CED-mini | 100.0% | 94.0% | 57.0% |
| CED-tiny + trained layer | 100.0% | 98.5% | 95.0% |
| YAMNet + trained layer | 97.5% | 90.5% | 57.0% |
| CED-tiny + TabPFN v2 (1,000 examples) | 95.0% | 99.0% | 95.0% |
| CED-tiny + trained layer (1,000 examples) | 95.0% | 98.5% | 94.5% |
| EmbeddingGemma 2 + trained layer (smaller test) | 85.0% | 93.5% | 77.5% |
| CED-tiny + trained layer (smaller test) | 97.5% | 99.0% | 95.0% |

Small differences are normal with other library versions. The `results` folder has the original output, including the score of every clip. Running the scripts replaces those files.

## How the test works

1. **Recordings.** ESC-50 has 40 dog clips and 1,960 clips of other sounds, each 5 seconds long.
2. **Noise.** Each dog clip is mixed with vacuum, rain, washing machine, engine and wind noise. That gives 200 mixes at each noise level. Every other clip also gets one noisy version, so there are 3,920 non-bark clips.
3. **Noise levels.** "Medium" means the bark is 10 dB louder than the noise. "As loud as the bark" means 0 dB.
4. **Fair comparison.** Each method's cut-off is set so that it wrongly flags 2% of the non-bark clips.
5. **Trained layer.** This is logistic regression on CED-tiny's 527 sound scores. It trains on four fifths of the recordings and is tested on the rest, five times. Test recordings and test noise are never used in training.

The smaller test uses the same 40 dog clips but only 1,135 non-bark clips and one check per second, because EmbeddingGemma 2 is slow.

## Limits

- There are only 40 dog clips, so one clip is worth 2.5% in the "Clean" column.
- The cut-offs were set on the same non-bark clips used to count false alarms. A real device needs its cut-off set on separate audio.
- The noise was added by software. There is no speech, TV, music or real collar in the test.
- ESC-50 is licensed for non-commercial use.

## Sources

- ESC-50: https://github.com/karolpiczak/ESC-50
- CED: https://github.com/RicherMans/CED, run through https://github.com/k2-fsa/sherpa-onnx
- YAMNet: https://github.com/tensorflow/models/tree/master/research/audioset/yamnet
- TabPFN v2: https://huggingface.co/Prior-Labs/TabPFN-v2-clf
- EmbeddingGemma 2: https://huggingface.co/google/embeddinggemma-2
