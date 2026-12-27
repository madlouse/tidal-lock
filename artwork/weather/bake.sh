#!/usr/bin/env bash
# Rebuild in place or pass an output path for an isolated comparison.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
dest=${1:-"$here/../../src/bank.webp"}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
"${CXX:-g++}" -std=c++17 -O3 -ffp-contract=off -fno-math-errno -fopenmp \
  "$here/bank.cpp" -l:libwebp.so.7 -o "$work/bank"
OMP_NUM_THREADS=${OMP_NUM_THREADS:-4} "$work/bank" 4096 4 3 "$work/bank.webp"
cp "$work/bank.webp" "$dest"
sha256sum "$dest"
