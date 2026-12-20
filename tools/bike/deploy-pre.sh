#!/bin/bash
# 미리보기(bike-pre)만 바꿈. 실제 사이트(bike/)의 빌드 결과는 무무 님이 「올려」라고 할 때만 바뀜.
# (2026-12-20 재발 방지: 빌드가 bike/app.js·index.html·app-update.json 을 고친 채로 올라간 일이 있었음)
set -e
cd "$(dirname "$0")/../.."
bash bike/build.sh
rm -rf bike-pre && cp -a bike bike-pre && rm -f bike-pre/sw.js bike-pre/src/petkey.js
git checkout HEAD -- bike/app.js bike/index.html bike/app-update.json
git status --short bike/app.js bike/index.html bike/app-update.json
echo "미리보기만 준비됨 — git add bike/src bike-pre tools/bike 후 올리기"
