"""Check the editable Blender file against a fresh sample from the game."""
import json
from math import isfinite
from pathlib import Path
import sys

import bpy
from mathutils import Matrix


def verify(path):
    samples = json.loads(Path(path).read_text())
    scene = bpy.context.scene
    assert scene.frame_start == 1 and scene.frame_end == 193
    assert scene.render.fps == 24
    assert len(scene.objects) == 46 and len(bpy.data.actions) == 44
    assert set(samples) in ({'operator', 'guard'}, {'raider', 'marksman'})
    assert all(len(frames) == 193 for frames in samples.values())
    to_game = Matrix(((1,0,0,0), (0,0,1,0), (0,-1,0,0), (0,0,0,1)))
    peak = (0.0, '', 0)
    count = 0
    for frame in range(1, 194):
        scene.frame_set(frame)
        for name, sequence in samples.items():
            pose = sequence[frame-1]
            assert len(pose) == 22
            for part, expected in pose.items():
                obj = scene.objects[name + '.' + part]
                assert obj.parent.name == name.title() and obj.animation_data.action
                local = to_game @ obj.matrix_local @ to_game.transposed()
                delta = max(abs(local[i % 4][i // 4] - value) for i, value in enumerate(expected))
                assert isfinite(delta)
                peak = max(peak, (delta, obj.name, frame))
                count += 1
    print('Checked', count, 'transforms, maximum element error', peak)
    assert peak[0] < .00001, peak


verify(sys.argv[sys.argv.index('--') + 1])
