"""Build the single-channel harbour radio bank from the selected edits.

Each pair is one watch report, then a different officer replying. Audio
treatment is baked once. Channel opening and closing clicks are mixed live.
"""
from pathlib import Path
import sys

import numpy as np
from scipy import signal
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
TARGET = HERE.parent.parent / 'src' / 'watches.bin'
# Centiseconds. Keep these eight lengths as the table of contents.
INDEX = bytes([82, 132, 103, 109, 116, 65, 135, 65])


def transmit(x, reply, rng):
    def eq(y, edge, kind, order=2):
        sos = signal.butter(order, edge, fs=24000, btype=kind, output='sos')
        return signal.sosfilt(sos, y)

    # Two slightly different microphones. The responding post sounds
    # further down a narrow channel. Keep the Mandarin sibilants intact.
    x = eq(x, 365 if reply else 275, 'highpass')
    x += (.64 if reply else .45) * eq(x, [1460, 2740], 'bandpass')
    # Early reflections off the control-room glass, then the limiter.
    x[159:] += x[:-159] * .098
    x[310:] -= x[:-310] * .066
    x = np.tanh(x * (.46 / np.sqrt(np.mean(x*x))))
    x += eq(rng.normal(0, .010, len(x)), 1250, 'highpass')
    x = eq(x, 3420 if reply else 3930, 'lowpass', 6)
    x = eq(x, 285, 'highpass')
    x = signal.resample_poly(x, 1, 2)
    x *= (.165 if reply else .187) / np.sqrt(np.mean(x*x))
    x[:100] *= np.linspace(0, 1, 100)
    x[-200:] *= np.linspace(1, 0, 200)
    assert np.max(abs(x)) < .98
    # Sign + 7-bit logarithmic magnitude, 12 kHz mono.
    return np.uint8(128 + np.round(np.sign(x) * np.log1p(255 * abs(x))
                                   * (127 / np.log(256)))).tobytes()


def bake():
    sr, samples = wavfile.read(HERE / 'watches.wav')
    assert sr == 24000 and samples.dtype == np.int16
    assert samples.shape == (sum(INDEX) * 240,)
    rng = np.random.default_rng(7342)
    offset = 0
    out = bytearray(INDEX)
    for i, duration in enumerate(INDEX):
        end = offset + duration * 240
        out += transmit(samples[offset:end] / 32768., i % 2, rng)
        offset = end
    assert len(out) == 8 + sum(INDEX) * 120
    return out


if __name__ == '__main__':
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else TARGET
    path.write_bytes(bake())
    print(path.name, path.stat().st_size)
