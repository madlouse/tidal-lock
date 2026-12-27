#!/usr/bin/env bash
# Build outside the working tree. Copy reviewed GLBs into src/kit explicitly.
set -euo pipefail
tool_dir="$(cd "$(dirname "$0")" && pwd)"
out="${1:-$(mktemp -d)}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
SCULTA="${SCULTA:-sculta}"
GLTFPACK="${GLTFPACK:-gltfpack}"
BLENDER="${BLENDER:-blender}"
echo "Building in $out"
"$SCULTA" eval --no-fs --strict --unit mm --out "$out/sight.obj" "$tool_dir/sight.sculta"
node "$tool_dir/animation.mjs" "$out/pose.json"
for name in rig field far; do
  options=()
  normal_bits=8
  source_args=()
  case "$name" in
    rig)   tier=full;  rays=12; normal_bits=9; source_args=(--motion "$out/pose.json") ;;
    field) tier=light; rays=6; options=(-si 0.43 -sp -se 0.006) ;;
    far)   tier=far;   rays=4; options=(-si 0.23 -sp -se 0.017) ;;
  esac
  "$BLENDER" -b --factory-startup -noaudio --python-exit-code 1 \
    --python "$tool_dir/build.py" -- --operator "${source_args[@]}" --quality "$tier" --samples "$rays" \
    --sight "$out/sight.obj" --output "$out/$name.raw.glb" 2>&1 | tee "$out/$name.build.log"
  "$GLTFPACK" -i "$out/$name.raw.glb" -o "$out/$name.glb" -cc -ce ext -kn -km \
    -kv -vp 16 -vn "$normal_bits" -vtf "${options[@]}" -v 2>&1 | tee "$out/$name.pack.log"
done
sha256sum "$out"/{rig,field,far}.glb
