#!/bin/bash
# 쓰는 법: ./side.sh '{ds:[1500,1510],off:10}' 결과.jpg [코스]
cd "$(dirname "$0")"; python3 - "$1" <<'P'
import sys;open('/tmp/side.js','w').write(open('side.js.txt',encoding='utf8').read().replace('=SPEC;','='+sys.argv[1]+';'))
P
PRE=/tmp/side.js PORT=${PORT:-8831} APP=bike-pre timeout 280 node lap.js "${3:-gangneung}" zz 10 200 201 2>&1 | grep -a "^IMG\|ERR" | sed 's/^IMGdata:image\/jpeg;base64,//' | base64 -d > "$2"; ls -la "$2"
