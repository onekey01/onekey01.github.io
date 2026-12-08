#!/bin/sh
# 산 애완동물 모델(원본은 저장소 밖 /home/claude/petsrc, PC 는 Documents\mumuride\petsrc)을 앱용 암호화 묶음으로 만듦 → bike/pets/p/*.bin
# 고양이: 품종마다 몸(cat_<품종>) + 15종이 함께 쓰는 동작(cat_anim). 강아지: 품종마다 뼈대가 달라 몸+동작을 한 묶음(dog_<품종>)에.
set -e; S=/home/claude/petsrc; R=$(cd "$(dirname "$0")/../.." && pwd); C=/home/claude/t/fbxconv/run.js; export NODE_PATH=/home/claude/t/node_modules; mkdir -p $S/glb; rm -f $R/bike/pets/p/*.bin
for n in Abyssian Black BlackWhite Blue Bobtail British Cream Maine Persian Red RedWhite Siamese Simple Sphynx White; do
  TEX=$S/cats/Texture/PolyArt_Cats_color.png node $C $S/cats/Lowpoly_Cat_$n.fbx $S/glb/cat_$n.glb '{"tex":1}' >/dev/null; node $R/tools/bike/petpack.mjs $S/glb/cat_$n.glb cat_$n; done
node $C $S/cats/Lowpoly_Cat_Animations_IP.fbx $S/glb/cat_anim.glb '{"keep":"\\|(Idle_1|Sitting_Idle|Walk_F|Trot_F|Run_F)$","noMesh":1}' >/dev/null; node $R/tools/bike/petpack.mjs $S/glb/cat_anim.glb cat_anim
for n in Akita Corgi Doberman Husky JR_Terrier Retriever Shepherd; do
  TEX=$S/dogs/texture/PolyArt_Dogs_color.png node $C $S/dogs/$n/Lowpoly_${n}_IP.fbx $S/glb/dog_$n.glb '{"tex":1,"keep":"\\|(idle_1|Walk_F|Trot_F|Run_F)$"}' >/dev/null; node $R/tools/bike/petpack.mjs $S/glb/dog_$n.glb dog_$n; done
ls -la $R/bike/pets/p | awk '{s+=$5} END {print "묶음 합계", s, "바이트"}'
