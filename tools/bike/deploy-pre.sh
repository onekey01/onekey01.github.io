#!/bin/bash
# 미리보기(bike-pre)만 바꿈. 실제 사이트(bike/)의 빌드 결과는 무무 님이 「올려」라고 할 때만 바뀜.
# (2026-12-20 재발 방지: 빌드가 bike/app.js·index.html·app-update.json 을 고친 채로 올라간 일이 있었음)
set -e
cd "$(dirname "$0")/../.."
bash bike/build.sh
rm -rf bike-pre && cp -a bike bike-pre && rm -f bike-pre/sw.js bike-pre/src/petkey.js
# 미리보기에만 쓰는 자료(아직 실제 앱에 안 올린 것): tools/bike/pre-osmb/*.json → bike-pre/osmb/
cp tools/bike/pre-osmb/*.json bike-pre/osmb/ 2>/dev/null || true
# 실제 사이트 쪽은 소스(bike/src)만 빼고 모두 올라간 그대로 되돌림 — 자료 파일(osmb 등)도 실제 앱 자동 업데이트 대상이라 (2026-12-20 재발 방지 2)
git checkout HEAD -- $(git ls-files bike | grep -v '^bike/src/')
git status --short bike | grep -v ' bike/src/' || true
echo "미리보기만 준비됨 — git add bike/src bike-pre tools/bike 후 올리기"
