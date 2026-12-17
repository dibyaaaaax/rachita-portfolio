#!/usr/bin/env bash
# Encode one hero loop into the files the site expects, ready to upload to R2.
#
#   bash scripts/encode-loop.sh <source-video> <folder-name> [out-dir]
#
# Writes <out-dir>/<folder-name>/ with:
#   loop-1080.webm  AV1 in WebM, no audio   (desktop, browsers that play AV1)
#   loop-1080.mp4   H.264, faststart, no audio (Safari and older browsers)
#   loop-720.webm / loop-720.mp4            (phones and slow connections)
#   poster.jpg / poster.webp                 (first frame, shown while loading)
#
# Upload that folder to the R2 bucket, then put <folder-name> in src/config/site.ts
# (later: in the project's "media folder" field in Sanity).
set -euo pipefail

SRC="${1:?source video}"
NAME="${2:?folder name}"
OUT="${3:-public/media}/$NAME"
SECONDS_MAX="${LOOP_SECONDS:-12}"
START="${LOOP_START:-0}"  # where the loop starts in the source, e.g. 00:01:12
mkdir -p "$OUT"

common=(-hide_banner -loglevel error -y -ss "$START" -i "$SRC" -t "$SECONDS_MAX" -an -r 25)

for h in 1080 720; do
  scale="scale=-2:${h}:flags=lanczos,format=yuv420p"
  # AV1 (SVT-AV1). Raise crf for smaller files, lower it for more detail.
  ffmpeg "${common[@]}" -vf "$scale" -c:v libsvtav1 -preset 6 -crf 38 -g 50 \
    "$OUT/loop-$h.webm"
  # H.264 with the index at the front so playback starts before the download ends.
  ffmpeg "${common[@]}" -vf "$scale" -c:v libx264 -preset slow -crf 26 -profile:v high \
    -pix_fmt yuv420p -movflags +faststart \
    "$OUT/loop-$h.mp4"
done

ffmpeg -hide_banner -loglevel error -y -ss "$START" -i "$SRC" -frames:v 1 -vf "scale=1920:-2:flags=lanczos" -q:v 3 "$OUT/poster.jpg"
ffmpeg -hide_banner -loglevel error -y -i "$OUT/poster.jpg" -c:v libwebp -quality 78 "$OUT/poster.webp"

ls -lh "$OUT"
