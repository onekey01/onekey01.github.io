#!/bin/bash
# 미리보기 올리기: 만들기 → 코스가 열리는지·길 면 시험 → 통과할 때만 올림 (2026-12-27: 시험이 실패했는데도 올려 테스트 화면이 멈춘 일의 재발 방지)
# 사용: bash tools/bike/push-pre.sh "설명" 코스 [코스…]
set -e
cd "$(dirname "$0")/../.."; MSG="$1"; shift
bash tools/bike/deploy-pre.sh | grep -E "빌드|멈춤"
export NODE_PATH=${NODE_PATH:-/home/claude/t/node_modules}
for c in "$@"; do R=$(cd tools/bike && APP=bike-pre timeout 240 node roadface.test.js "$c" 2>&1 | grep -aE "맞음|틀림|rror" || true); echo "[$c] $(echo "$R" | tail -1)"; echo "$R" | grep -q "모두 맞음" || { echo "$R"; echo "멈춤: $c 시험 실패 — 올리지 않음"; exit 1; }; done
git add -A bike/src bike-pre tools/bike && git commit -qm "$MSG (미리보기)" && git push -q && echo "올림 $(grep -o 'app.js?b=[a-z0-9]*' bike-pre/index.html | head -1)"
