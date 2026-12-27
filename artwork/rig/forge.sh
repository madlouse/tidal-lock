#!/usr/bin/env bash
# Produce a clean candidate, leaving reviewed assets in the project untouched.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:-$(mktemp -d)}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
BLENDER="${BLENDER:-blender}"
GLTFPACK="${GLTFPACK:-gltfpack}"
echo "Building in $out"
node "$here/animation.mjs" "$out/shift.json" shift
for name in arms armsField armsFar; do
  options=()
  normal_bits=8
  source_args=()
  case "$name" in
    arms)       tier=full;  rays=9; normal_bits=9; source_args=(--motion "$out/shift.json") ;;
    armsField)  tier=light; rays=6; options=(-si 0.58 -sp -se 0.0022) ;;
    armsFar)    tier=far;   rays=4; options=(-si 0.25 -sp -se 0.016) ;;
  esac
  timeout 180 "$BLENDER" -b --factory-startup -noaudio --python-exit-code 1 \
    --python "$here/forge.py" -- "${source_args[@]}" --quality "$tier" --samples "$rays" \
    --output "$out/$name.raw.glb" marksman compact uniforms 2>&1 | tee "$out/$name.build.log"
  "$GLTFPACK" -i "$out/$name.raw.glb" -o "$out/$name.glb" -cc -ce ext -kn -km \
    -kv -vp 16 -vn "$normal_bits" -vtf "${options[@]}" -v 2>&1 | tee "$out/$name.pack.log"
done
sha256sum "$out"/{arms,armsField,armsFar}.glb
