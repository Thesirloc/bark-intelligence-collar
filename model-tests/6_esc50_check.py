"""Check ESC-50's own warning: can the frequency range alone tell dog clips from the rest?"""
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
from sklearn.metrics import roc_auc_score

from common import ESC50, load_meta


def top_frequency(x, rate):
    """Highest 250 Hz band within 70 dB of the loudest band."""
    power = np.abs(np.fft.rfft(x)) ** 2
    freq = np.fft.rfftfreq(len(x), 1 / rate)
    bands = np.array([power[(freq >= a) & (freq < a + 250)].mean() for a in range(0, rate // 2 - 250, 250)]) + 1e-20
    return np.flatnonzero(10 * np.log10(bands / bands.max()) > -70).max() * 250


meta = load_meta()
dog = np.array([m["category"] == "dog" for m in meta])
original, used = [], []
for m in meta:
    rate, x = wavfile.read(ESC50 / "audio" / m["filename"])
    x = x.astype(np.float32) / 32768
    original.append(top_frequency(x, rate))
    used.append(top_frequency(resample_poly(x, 160, 441), 16000))
print("0.5 means the frequency range gives nothing away, 1.0 means it gives the answer away")
for name, value in (("Original 44.1 kHz audio", original), ("16 kHz audio, as tested", used)):
    auc = roc_auc_score(dog, value)
    print(f"{name}: {max(auc, 1 - auc):.2f}")
