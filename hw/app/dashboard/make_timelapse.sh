#!/usr/bin/env bash
# Run ON THE RENTED BOX before `echo teardown > ~/hw/PHASE` (README ขั้นที่ 4 ข้อ 5):
#   bash ~/hw/make_timelapse.sh [timelapse_dir]      default: ~/evidence/evidence/live/timelapse
# Builds train.mp4 and eval.mp4 (1 frame per second) with the README ffmpeg command, then checks
# the caps: mp4 <= 10 MB (fallback -crf 32, then width 960), <= 180 s, both mp4 <= 20 MB,
# each frame <= 150 KB, all frames <= 30 MB. The mp4 is encoded in ~/hw/.timelapse_tmp and moved
# into place when finished, so the recorder never hashes a half-written file.
set -euo pipefail
DIR="${1:-$HOME/evidence/evidence/live/timelapse}"
MP4_LIMIT=$((10 * 1024 * 1024))
FRAME_LIMIT=150000
TMP="${TIMELAPSE_TMP:-$HOME/hw/.timelapse_tmp}"

command -v ffmpeg >/dev/null || { echo "ffmpeg not found: apt-get update && apt-get install -y ffmpeg"; exit 1; }
cd "$DIR"
[ -d frames ] || { echo "no frames/ directory in $DIR"; exit 1; }
mkdir -p "$TMP"

big=0; frames_bytes=0
for f in frames/*.jpg; do
  [ -e "$f" ] || continue
  s=$(stat -c %s "$f"); frames_bytes=$((frames_bytes + s))
  if [ "$s" -gt "$FRAME_LIMIT" ]; then echo "WARNING $f is $s bytes (> 150 KB)"; big=$((big + 1)); fi
done
echo "frames: $(ls frames/*.jpg 2>/dev/null | wc -l) files · $((frames_bytes / 1024)) KB total (cap 30 MB) · over 150 KB: $big"
[ "$frames_bytes" -gt $((30 * 1000 * 1000)) ] && echo "WARNING frames total is over 30 MB"

encode() {  # $1 phase  $2 crf  $3 width
  local p=$1 crf=$2 width=$3 n last
  n=$(ls frames/${p}_*.jpg | wc -l)
  last=$(ls frames/${p}_*.jpg | sed -E 's/.*_0*([0-9]+)\.jpg$/\1/' | sort -n | tail -1)
  if [ -f "frames/${p}_0001.jpg" ] && [ "$n" -eq "$last" ]; then
    ffmpeg -y -v error -framerate 1 -i "frames/${p}_%04d.jpg" -vf "scale=${width}:-2" -c:v libx264 -crf "$crf" -preset slow -pix_fmt yuv420p "$TMP/${p}.mp4"
  else
    echo "$p: numbering has gaps ($n files, last number $last): encoding the frames in name order"
    rm -rf "$TMP/seq_$p" && mkdir -p "$TMP/seq_$p"
    local i=0 f
    for f in $(ls frames/${p}_*.jpg | sort); do
      i=$((i + 1))
      ln "$f" "$TMP/seq_$p/$(printf '%04d' "$i").jpg" 2>/dev/null || cp "$f" "$TMP/seq_$p/$(printf '%04d' "$i").jpg"
    done
    ffmpeg -y -v error -framerate 1 -i "$TMP/seq_$p/%04d.jpg" -vf "scale=${width}:-2" -c:v libx264 -crf "$crf" -preset slow -pix_fmt yuv420p "$TMP/${p}.mp4"
    rm -rf "$TMP/seq_$p"
  fi
}

total=0
for p in train eval; do
  if ! ls frames/${p}_*.jpg >/dev/null 2>&1; then echo "$p: no frames, skipped"; continue; fi
  n=$(ls frames/${p}_*.jpg | wc -l)
  [ "$n" -gt 180 ] && echo "WARNING $p: $n frames = $n s at 1 fps (README cap: 3 min)"
  encode "$p" 28 1280
  size=$(stat -c %s "$TMP/${p}.mp4")
  if [ "$size" -gt "$MP4_LIMIT" ]; then echo "$p.mp4 $size bytes > 10 MB: retry -crf 32"; encode "$p" 32 1280; size=$(stat -c %s "$TMP/${p}.mp4"); fi
  if [ "$size" -gt "$MP4_LIMIT" ]; then echo "$p.mp4 $size bytes > 10 MB: retry width 960"; encode "$p" 32 960; size=$(stat -c %s "$TMP/${p}.mp4"); fi
  mv -f "$TMP/${p}.mp4" "$DIR/${p}.mp4"
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$DIR/${p}.mp4" 2>/dev/null || echo "?")
  wh=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height -of csv=p=0 "$DIR/${p}.mp4" 2>/dev/null || echo "?")
  echo "$p.mp4: $n frames · ${dur} s · ${wh} · $((size / 1024)) KB"
  [ "$size" -gt "$MP4_LIMIT" ] && echo "WARNING $p.mp4 is still over 10 MB"
  total=$((total + size))
done
echo "mp4 total: $((total / 1024)) KB (cap 20 MB)"
[ "$total" -gt $((20 * 1024 * 1024)) ] && echo "WARNING mp4 total is over 20 MB"
rmdir "$TMP" 2>/dev/null || true
echo "done: the recorder will hash and push the mp4 files with the next heartbeat"
