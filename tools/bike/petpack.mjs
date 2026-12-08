// 애완동물 모델 묶음 만들기 (2026-12-05). 산 모델(CGTrader Royalty Free)은 「사용자가 모델 파일을 꺼내 갈 수 없게」 해야 해서 glb 를 그대로 올리지 않고 암호화해 싣는다.
// 쓰는 법: node tools/bike/petpack.mjs <glb 파일> <나올 이름>   → bike/pets/p/<나올 이름>.bin
// 형식: [12바이트 IV][AES-256-GCM 암호문+꼬리표]. 열쇠는 bike/src/petkey.js (앱 안에 들어감 — 완전한 보호가 아니라 「그냥 내려받아 열 수는 없게」 하는 수준)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createCipheriv, randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
const keySrc = readFileSync(resolve(root, 'bike/src/petkey.js'), 'utf8'), hex = /'([0-9a-f]{64})'/.exec(keySrc)?.[1];
if (!hex) { console.error('열쇠를 못 찾음: bike/src/petkey.js'); process.exit(1); }
const [, , src, name] = process.argv; if (!src || !name) { console.error('쓰는 법: node tools/bike/petpack.mjs <glb> <이름>'); process.exit(1); }
const data = readFileSync(src), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', Buffer.from(hex, 'hex'), iv);
const out = Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
mkdirSync(resolve(root, 'bike/pets/p'), { recursive: true }); writeFileSync(resolve(root, `bike/pets/p/${name}.bin`), out);
console.log(`${name}.bin ${out.length} 바이트 (원본 ${data.length})`);
