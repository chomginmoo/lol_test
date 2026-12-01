#!/bin/bash
# 116차: 가렌·다리우스 원작 이펙트 시연 영상 - 스킬마다 [원작 위키 영상 | 이 게임 녹화]를 나란히 이어 붙인다.
# 사용법: THREE_DIR=<three package> VID=<위키 영상 폴더(Garen_QVideo.ogv 등)> OUT=<출력 폴더> bash tools/vfx_demo/make_demo.sh [garen|darius ...]
# 녹화는 *_vfx_capture.js(가상 시간 33ms 간격 = 30fps)를 스킬마다 따로 실행한다(가상 시간을 되돌릴 수 없어서).
set -e
cd "$(dirname "$0")/../.."
OUT=${OUT:-vfx_demo_out}; mkdir -p "$OUT"
FONT=${FONT:-/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc}
CAM=${CAM:-0.8}
export ORIGIN=${ORIGIN:--450,950}  # 덤불 없는 길 위(LoL 단위)
# 챔피언 스킬 원작시작 원작길이(초) 녹화프레임
SPEC="garen Q 5.3 2.5 75
garen W 5.35 3.5 108
garen E 0.4 3.2 96
garen R 4.25 2.5 78
darius Q 0.8 2.2 66
darius W 1.8 2.6 78
darius E 2.3 1.8 60
darius R 4.6 2.4 80"
champs=${*:-garen darius}
for champ in $champs; do
  Cap=$(echo ${champ:0:1} | tr a-z A-Z)${champ:1}
  parts=()
  while read -r c s st len fr; do
    [ "$c" = "$champ" ] || continue
    rec="$OUT/rec_${champ}_$s"; rm -rf "$rec"
    Q_DIST=1200 FRAMES=$fr CAM=$CAM timeout 900 node tools/e2e_glb/${champ}_vfx_capture.js "$rec" $s > /dev/null < /dev/null
    lab="drawtext=fontfile=$FONT:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6:x=10:y=10:text"
    ffmpeg -nostdin -loglevel error -y -ss $st -t $len -i "$VID/${Cap}_${s}Video.ogv" -an -vf "fps=30,scale=640:360,$lab='원작 $s'" -c:v libx264 -pix_fmt yuv420p "$OUT/o_${champ}_$s.mp4"
    ffmpeg -nostdin -loglevel error -y -framerate 30 -i "$rec/${s}_%02d.png" -vf "crop=480:270:80:45,scale=640:360,$lab='이 게임 $s'" -c:v libx264 -pix_fmt yuv420p "$OUT/m_${champ}_$s.mp4"
    # 길이를 맞춘다(짧은 쪽은 마지막 프레임을 늘인다) → 나란히
    ffmpeg -nostdin -loglevel error -y -i "$OUT/o_${champ}_$s.mp4" -i "$OUT/m_${champ}_$s.mp4" -filter_complex "[0]tpad=stop_mode=clone:stop_duration=4[a];[1]tpad=stop_mode=clone:stop_duration=4[b];[a][b]hstack,trim=duration=$(python3 -c "print(max($len, $fr/30)+0.4)"),setpts=PTS-STARTPTS" -c:v libx264 -pix_fmt yuv420p "$OUT/s_${champ}_$s.mp4"
    parts+=("$OUT/s_${champ}_$s.mp4")
  done <<< "$SPEC"
  : > "$OUT/list_$champ.txt"; for p in "${parts[@]}"; do echo "file '$(realpath "$p")'" >> "$OUT/list_$champ.txt"; done
  ffmpeg -nostdin -loglevel error -y -f concat -safe 0 -i "$OUT/list_$champ.txt" -c copy "$OUT/${champ}_demo.mp4"
  echo "$OUT/${champ}_demo.mp4"
done
