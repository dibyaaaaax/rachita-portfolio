#!/usr/bin/env bash
# Generate abstract placeholder loops so the site runs before real footage exists.
# Each one is a slow colour field with film grain and a vignette.
set -euo pipefail
cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"

make () { # name type c0 c1 c2 speed
  ffmpeg -hide_banner -loglevel error -y -f lavfi \
    -i "gradients=s=1920x1080:r=25:d=10:type=$2:c0=$3:c1=$4:c2=$5:nb_colors=3:speed=$6:seed=7" \
    -vf "noise=alls=10:allf=t,vignette=PI/4.2,format=yuv420p" \
    -c:v libx264 -crf 14 -preset veryfast "$TMP/$1.mp4"
  LOOP_SECONDS=10 bash scripts/encode-loop.sh "$TMP/$1.mp4" "$1" public/media
}

make placeholder-dusk    radial   0x2a0f0a 0xb4441e 0xf0b27a 0.012
make placeholder-monsoon linear   0x061618 0x1f5b5c 0x8fb8a8 0.015
make placeholder-studio  circular 0x0b0b10 0x3c2f5e 0xd9a3b8 0.010
make placeholder-coast   spiral   0x0a1424 0x2b5d8a 0xe8d6b0 0.008
rm -rf "$TMP"
