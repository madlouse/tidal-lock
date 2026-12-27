#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/src/software"
"${ZIG:-zig}" cc -target wasm32-freestanding -std=c11 -ffast-math -O3 -flto -nostdlib \
  -ffreestanding -mbulk-memory -msimd128 -fno-stack-protector -fvisibility=hidden -Wall -Wextra -Werror \
  -Wl,--no-entry -Wl,--strip-all -Wl,--export-memory -Wl,--max-memory=134217728 -o "${1:-raster.wasm}" raster.c
