#!/bin/sh
# Compare both editable timelines with fresh poses from the runtime.
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d "${TMPDIR:-/tmp}/tidal-keys.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
trap 'exit 1' HUP INT TERM

verify_animation() {
  node artwork/rig/animation.mjs "$out/$2.json" "$2"
  blender --background --factory-startup -noaudio "artwork/rig/$1.blend" \
    --python-exit-code 1 --python scripts/check-animation.py -- "$out/$2.json"
}
verify_animation Tidal-Lock pose
verify_animation Shift shift
