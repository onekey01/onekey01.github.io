#!/bin/bash
# 미리보기(bike-pre)만 바꿈. 실제 사이트(bike/)의 빌드 결과는 무무 님이 「올려」라고 할 때만 바뀜.
# (2026-12-20 재발 방지: 빌드가 bike/app.js·index.html·app-update.json 을 고친 채로 올라간 일이 있었음)
set -e
# 공개하면 안 되는 자료 이름이 소스 설명글에 있으면 멈춤(2026-12-24 — 규칙을 어긴 채 올라간 적 있음). 낱말은 코드값으로 적음
BAD=$(printf '\xeb\xa1\x9c\xeb\x93\x9c\xeb\xb7\xb0|\xec\xbf\xa0\xed\x82\xa4\xeb\x89\xb4\xec\x8a\xa4|\x79\x6f\x75\x74\x75\x62\x65')
if LC_ALL=C grep -rnE "$BAD" "$(git rev-parse --show-toplevel)/bike/src" "$(git rev-parse --show-toplevel)/tools/bike" --include=*.js --include=*.md --include=*.py --include=*.txt; then echo '멈춤: 공개 금지 낱말이 있음'; exit 1; fi
cd "$(dirname "$0")/../.."
bash bike/build.sh
rm -rf bike-pre && cp -a bike bike-pre && rm -f bike-pre/sw.js bike-pre/src/petkey.js
# 미리보기에만 쓰는 자료(아직 실제 앱에 안 올린 것): tools/bike/pre-osmb/*.json → bike-pre/osmb/
cp tools/bike/pre-osmb/*.json bike-pre/osmb/ 2>/dev/null || true
# 시험 주소는 https://tongdol.kr/bike-pre/ 하나로 통일(2026-12-24 무무 님) — 뒤에 ?r= 을 안 붙여도 최신판이 열리게, 새 판이 있으면 한 번 다시 엶
python3 - <<'PY'
import re
p='bike-pre/index.html'; s=open(p,encoding='utf8').read(); b=re.search(r'app\.js\?b=(\w+)',s).group(1)
s=s.replace('<script src="app.js?b='+b, open('tools/bike/pre-fresh.html',encoding='utf8').read().replace('@B@',b)+'<script src="app.js?b='+b,1)
open(p,'w',encoding='utf8').write(s)
PY
# 실제 사이트 쪽은 소스(bike/src)만 빼고 모두 올라간 그대로 되돌림 — 자료 파일(osmb 등)도 실제 앱 자동 업데이트 대상이라 (2026-12-20 재발 방지 2)
git checkout HEAD -- $(git ls-files bike | grep -v '^bike/src/')
git status --short bike | grep -v ' bike/src/' || true
echo "미리보기만 준비됨 — git add bike/src bike-pre tools/bike 후 올리기"
