#!/usr/bin/env bash
# Encode one film for a project page: the whole video, with its sound.
# (Short muted background loops, used as covers, are made by encode-loop.sh.)
#
#   bash scripts/encode-film.sh <source-video> <folder-name> [out-dir]
#
# Writes <out-dir>/<folder-name>/ with:
#   film-1080.mp4            H.264 + AAC, faststart (plays in every browser)
#   film-720.mp4             (phones and slow connections)
#   poster.jpg / poster.webp (first frame, shown while loading)
#
# The length and frame rate are the source's own. Smaller sources are never scaled up.
set -euo pipefail

SRC="${1:?source video}"
NAME="${2:?folder name}"
OUT="${3:-public/media}/$NAME"
mkdir -p "$OUT"

# One pass decodes the source once for both sizes. "0:a:0?" takes the first sound track, or none if
# the video was shot without sound. maxrate keeps busy scenes light enough to stream.
common=(-map_metadata -1 -c:v libx264 -preset medium -profile:v high -pix_fmt yuv420p -c:a aac -b:a 192k -ac 2 -ar 48000 -movflags +faststart)
ffmpeg -hide_banner -loglevel error -y -i "$SRC" \
  -filter_complex "[0:v:0]split=2[a][b];[a]scale=-2:'trunc(min(1080,ih)/2)*2':flags=lanczos,format=yuv420p[v1080];[b]scale=-2:'trunc(min(720,ih)/2)*2':flags=lanczos,format=yuv420p[v720]" \
  -map "[v1080]" -map "0:a:0?" "${common[@]}" -crf 21 -maxrate 10M -bufsize 20M "$OUT/film-1080.mp4" \
  -map "[v720]" -map "0:a:0?" "${common[@]}" -crf 23 -maxrate 4M -bufsize 8M "$OUT/film-720.mp4"

ffmpeg -hide_banner -loglevel error -y -i "$OUT/film-1080.mp4" -frames:v 1 -q:v 3 "$OUT/poster.jpg"
ffmpeg -hide_banner -loglevel error -y -i "$OUT/poster.jpg" -c:v libwebp -quality 78 "$OUT/poster.webp"

ls -lh "$OUT"
