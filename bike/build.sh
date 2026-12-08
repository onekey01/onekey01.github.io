#!/bin/sh
# 앱 묶기. 실패하면 바로 멈추고 알림 (2026-11-26: 빌드가 깨진 채 시험이 옛 app.js로 돌아간 일 재발 방지)
cd "$(dirname "$0")" && NODE_PATH=/home/claude/t/node_modules /home/claude/t/node_modules/.bin/esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=app.js --log-level=warning || { echo '빌드 실패 — 시험·올리기 중단'; exit 1; }
# 판 표시(2026-12-05): 기기가 옛 파일을 붙잡고 있는지 알 수 있게 설정 창 제목 옆에 「판 월-일 시:분」, app.js 주소에는 내용 지문을 붙여 새 판이면 꼭 새로 받게 함(주소 숫자를 손으로 늘리지 않아도 됨)
H=$(md5sum app.js | cut -c1-8); T=$(TZ=Asia/Seoul date '+%m-%d %H:%M')
sed -i -E "s|app\.js\?b=[0-9a-f]+|app.js?b=$H|; s|(<small id=\"buildTag\"[^>]*>)[^<]*|\\1판 $T|" index.html
node ../tools/names-check.mjs || { echo '이름 점검 실패 — 빌드 중단'; exit 1; }
node ../app/make-manifest.mjs || { echo '업데이트 목록 실패'; exit 1; }
echo '빌드 성공'
