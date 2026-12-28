"""Build the stills and slow motion in public/compare.html from two game captures.

Requires Pillow with WebP. Source files come from scripts/render-combat.mjs.
"""
import argparse
import json
from pathlib import Path

from PIL import Image

FRAMES = (41, 155, *range(179, 189))
# One fixed rectangle in both renders. Leave room for the leading boot in F179.
CROP = (905, 610, 905 + 704, 610 + 622)
FRAME_SIZE = (2560, 1440)


def report(folder, software):
    data = json.loads((folder / 'input.json').read_text(encoding='utf-8'))
    if (data['script'], data['fps'], len(data['report'])) != ('boarding', 30, 270):
        raise ValueError(f'Expected a complete 30 Hz boarding track in {folder}')
    expected = dict(width=1280, height=720, dpr=2, fine=True,
                    low=software, software=software,
                    rendered=[640, 360] if software else list(FRAME_SIZE))
    for key, value in expected.items():
        actual = data['capture'][key]
        if actual != value:
            raise ValueError(f'{folder}: {key} is {actual}, expected {value}')
    return data['report']


def verify(low, high):
    # The two quality settings may use different details, never different inputs.
    for index, (left, right) in enumerate(zip(low, high)):
        if left['n'] != index:
            raise ValueError(f'Frame out of sequence at {index}')
        for key in ('n', 't', 'x', 'z', 'hp', 'mag', 'weapon', 'ads', 'events', 'cam'):
            if left[key] != right[key]:
                raise ValueError(f'Frame {index} differs on {key}')
        if index in FRAMES:
            hp, mag = {41: (100, 35), 155: (85, 36)}.get(index, (80, 36))
            if (left['hp'], left['mag'], left['weapon']) != (hp, mag, 'smg'):
                raise ValueError(f'Update public/compare.html for frame {index}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('software', type=Path, help='CPU boarding directory')
    parser.add_argument('fine', type=Path, help='Full-detail boarding directory')
    parser.add_argument('destination', type=Path, nargs='?', default=Path('public/frames'))
    args = parser.parse_args()
    folders = (args.software, args.fine)
    verify(report(args.software, True), report(args.fine, False))
    encoded = {}
    for variant, folder in enumerate(folders):
        for index in FRAMES:
            source = folder / f'{index:05d}.png'
            with Image.open(source) as im:
                if im.format != 'PNG' or im.size != FRAME_SIZE:
                    raise ValueError(f'Expected 2560 × 1440 PNG in {source}')
                sample = im if index < 179 else im.crop(CROP)
                encoded[f'{index}-{variant}.webp'] = sample.convert('RGB')
    args.destination.mkdir(parents=True, exist_ok=True)
    for name, sample in encoded.items():
        sample.save(args.destination / name, format='WEBP', quality=93, method=5)
    print(f'270 matching states, {len(encoded)} images in {args.destination}')


if __name__ == '__main__':
    main()
