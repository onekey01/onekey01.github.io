#!/bin/bash
# 쓰는 법: ./look.sh '[[카메라x,z,높이, 볼곳x,z,높이],…]' 결과.jpg [코스] — 아무 자리에서나 보기
cd "$(dirname "$0")"; sed "s#VIEWS#$1#" look.js.txt > /tmp/look.js
PRE=/tmp/look.js APP=bike-pre timeout 280 node lap.js "${3:-gangneung}" zz 10 200 201 2>&1 | grep -a "^IMG\|ERR" | sed 's/^IMGdata:image\/jpeg;base64,//' | base64 -d > "$2"; ls -la "$2"
