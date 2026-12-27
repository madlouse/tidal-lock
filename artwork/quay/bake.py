"""Prepare shot, step and equipment transients plus a continuous waterfront loop."""
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
RATE = 48000


def read(name):
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i',
        HERE / (name+'.flac'), '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-'])
    return np.frombuffer(data, '<f4').reshape(-1, 2).astype(np.float64)


def band(data, edge, kind='highpass'):
    return signal.sosfilt(signal.butter(2, edge, kind, fs=RATE, output='sos'),
                          data, axis=0)


def reports():
    # Three isolated effects, start of the transient just inside the cut.
    # Preserve the source of each report in mono. Early reflections and
    # ejected cases are placed separately by the game.
    source = read('reports')
    atlas = bytearray()
    offset = 0
    for cs, left in ((84, .68), (41, .23), (221, .25)):
        end = offset + cs*480
        l, r = source[offset:end].T
        x = band(l*left + r*(1-left), 54)
        x = signal.resample_poly(x, 1, 2)
        x[:24] *= np.linspace(0, 1, 24)
        x[-2400:] *= np.linspace(1, 0, 2400)**2
        x /= np.max(abs(x))/.96
        atlas += np.uint8(128 + np.round(np.sign(x) * np.log1p(255 * abs(x))
                                        * (127 / np.log(256)))).tobytes()
        offset = end
    assert len(source) == offset
    # Four 360 ms contacts with different amounts of grit underfoot.
    # Preserve the scrape at the tail without flattening out the heel.
    for step in read('tread').reshape(4, -1, 2):
        x = signal.resample_poly(band(step.mean(1), 67), 1, 2)
        x = np.tanh(1.91*x/np.max(abs(x)))
        x[:80] *= np.linspace(0, 1, 80)
        x[-1200:] *= np.linspace(1, 0, 1200)**2
        atlas += np.uint8(128 + np.round(np.sign(x) * np.log1p(255 * abs(x))
                                        * (127 / np.log(256)))).tobytes()
    # Three different lengths of woven fabric and five distinct catch,
    # box and slide movements. Preserve fast metal attacks but tame
    # isolated peaks so cloth can remain audible at a lower level.
    source = read('handling')
    offset = 0
    for i, cs in enumerate((39, 22, 36, 19, 30, 22, 35, 41)):
        end = offset + cs*480
        x = band(source[offset:end].mean(1), 98 if i < 3 else 72)
        x = signal.resample_poly(x, 1, 2)
        rise = 330 if i < 3 else 72
        fall = 922 if i < 3 else 580
        x[:rise] *= np.linspace(0, 1, rise)
        x[-fall:] *= np.linspace(1, 0, fall)**2
        x = np.tanh((1.68 if i < 3 else 2.43)*x/np.max(abs(x)))
        atlas += np.uint8(128 + np.round(np.sign(x) * np.log1p(255 * abs(x))
                                        * (127 / np.log(256)))).tobytes()
        offset = end
    assert len(source) == offset
    return atlas


def tide():
    data = read('lap')
    assert len(data) == 24*RATE
    # Preserve close water movement across the stereo field without
    # leaving a hole in the centre for phone speakers.
    m = data.mean(1)
    s = (data[:, 0] - data[:, 1]) * .5
    mid = band(m, 62) + .19 * band(s, 195, 'lowpass')
    side = band(s, 270)*.46
    dock = np.stack([mid+side, mid-side], axis=1)
    # A 22 s loop. The splice is inside the cycle, well away from the
    # decoder's edges. One second of repeated material on each side
    # protects the join against MP3 priming differences.
    count = int(1.6*RATE)
    a = .5*np.pi*np.linspace(0, 1, count)[:, None]
    cycle = dock[int(.2*RATE):int(22.2*RATE)].copy()
    cycle[:count] = cycle[:count]*np.sin(a) + dock[int(22.2*RATE):int(23.8*RATE)]*np.cos(a)
    cycle *= .74/np.max(np.abs(cycle))
    return np.vstack([cycle[-RATE:], cycle, cycle[:RATE]])


if __name__ == '__main__':
    root = Path(sys.argv[1]) if len(sys.argv)>1 else HERE.parent.parent/'src'
    (root/'reports.bin').write_bytes(reports())
    wave = tide()
    print('rms, peak, correlation', np.sqrt((wave**2).mean()), np.max(abs(wave)), np.corrcoef(wave.T)[0,1])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2',
        '-ar', str(RATE), '-i', '-', '-map_metadata', '-1', '-ar', '32000', '-codec:a',
        'libmp3lame', '-b:a', '88k', root/'lap.mp3'], input=wave.astype('<f4').tobytes(), check=True)
