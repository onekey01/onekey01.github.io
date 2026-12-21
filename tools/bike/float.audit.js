// 떠 있는 물체 전수 점검 (2026-12-04 무무 님: 「공중에 떠있는, 바닥의 레벨과 맞지 않는 물체들이 있는지 전수조사」)
// 화면의 모든 물체(코스 묶음 안)의 「바닥 높이」와 그 자리 「땅 높이」(세밀 지형 = groundAt + 잔굴곡)를 비교.
//  · 여러 개 찍어내는 물체(나무·기둥·차…): 낱개마다 맨 아래 높이  · 그 밖(띠·벽·건물…): 1.5 m 칸마다 가장 낮은 꼭짓점
// 사용: node tools/bike/float.audit.js <코스> [허용 m=0.3]   → 물체 종류별 「뜬 곳 수 / 전체, 가장 많이 뜬 높이, 어디(코스 거리 m)」
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8788);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const id=process.argv[2]||'namsan',TOL=+(process.argv[3]||0.3);
const b=await p.launch({executablePath:'/usr/bin/google-chrome',protocolTimeout:600000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});
await pg.evaluateOnNewDocument((id)=>{window.__day={f:1,warm:0};window.__season='winter';localStorage.setItem('bike2.cfg',JSON.stringify({quality:'high',courseId:id,test:true,avatarDone:true,bodyAsked:true,realWeather:false}))},id);
await pg.goto('http://localhost:8788/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
await pg.evaluate(()=>{__bike.setPage('course');document.getElementById('btnRide').click();});await sleep(2500); /* 2026-12-14: 12-08 홈·코스 화면 분리 뒤로 코스 화면을 먼저 열지 않으면 달리기가 안 눌려 물체 0개로 거짓 통과했음 */
const r=await pg.evaluate((TOL)=>{const w=__bike.world,P=w.path,T=__bike.THREE,out={},v=new T.Vector3(),m4=new T.Matrix4(),HALF=3.2;
 const SKIP=/^#(5a4230|dedbd2|d7dde3|d23b3b|e8e8e8|6f6a60)\//, SKIP2=/PlaneGeometry\/꼭짓점(32319|40401)$|^rwall(Bank)?#|^water_/; /* 2026-12-14: 수면(water_lake·water_sea)은 물 바닥 위에 떠 있는 것이 맞음 */ /* 2026-12-08: 옹벽을 꼭짓점 수(2856)로 가렸더니 12-07 마구리를 더하자 수가 바뀌어 거짓 「뜸 1.9 m」로 잡힘 → 이름으로 가림. 규칙: 점검 제외는 꼭짓점 수가 아니라 이름으로 */ // 일부러 떠 있는 부분: 울타리 가로대 · 가로등 머리 · 타워 · 성곽 갓돌(6f6a60, 벽 위에 얹힘) / 지형 조각 자체 · 옹벽(윗면이 높은 게 정상)
 const groups=new Map();
 const rec=(label,x,y,z)=>{const n=P.nearest(x,z);if(n.dist>70)return;const gap=y-Math.max(w.surfAt(x,z),n.dist<HALF+6.5?P.y[n.i]+0.2:-1e9),o=out[label]||(out[label]={n:0,fl:0,max:0,at:[],bur:0});o.n++;if(gap>TOL){o.fl++;if(gap>o.max){o.max=gap;}if(o.at.length<400)o.at.push(Math.round(n.i*P.step/50)*50);}if(gap<-1.2)o.bur++;};
 w.group.updateMatrixWorld(true);
 w.group.traverse(o=>{if(!o.isMesh||!o.visible)return;let vis=true;for(let q=o;q&&q!==w.group.parent;q=q.parent)if(!q.visible)vis=false;if(!vis)return;
  const mat=Array.isArray(o.material)?o.material[0]:o.material,g=o.geometry,pos=g.attributes.position;if(!pos)return;
  if(mat.transparent&&mat.blending===T.AdditiveBlending)return; // 불빛
  let top=o;while(top.parent&&top.parent!==w.group)top=top.parent; // 코스 묶음 바로 아래의 덩어리(버스·표지판·건물처럼 여러 조각으로 된 것은 한 물체로 봄)
  const label=(o.name||'')+'#'+(mat.color?mat.color.getHexString():'')+(mat.map?'+무늬':'')+'/'+g.type+(o.isInstancedMesh?'×'+o.count:'')+'/꼭짓점'+pos.count;
  if(SKIP.test(label)||SKIP2.test(label)||/^signal#/.test(label))return; /* 신호등: 팔·신호 상자는 공중이 정상(기둥은 길 면 아래 0.5 m 까지 박음) */
  if(o.isInstancedMesh&&top===o){g.computeBoundingBox();const bb=g.boundingBox;for(let i=0;i<o.count;i++){o.getMatrixAt(i,m4);m4.premultiply(o.matrixWorld);v.set((bb.min.x+bb.max.x)/2,bb.min.y,(bb.min.z+bb.max.z)/2).applyMatrix4(m4);rec(label,v.x,v.y,v.z);}return;}
  if(top!==o){ // 덩어리: 전체에서 가장 낮은 점 하나
   const G=groups.get(top)||(groups.set(top,{y:1e9,x:0,z:0,label:'덩어리:'+label}),groups.get(top));
   if(o.isInstancedMesh){g.computeBoundingBox();const bb=g.boundingBox;for(let i=0;i<o.count;i++){o.getMatrixAt(i,m4);m4.premultiply(o.matrixWorld);v.set((bb.min.x+bb.max.x)/2,bb.min.y,(bb.min.z+bb.max.z)/2).applyMatrix4(m4);if(v.y<G.y){G.y=v.y;G.x=v.x;G.z=v.z;G.label='덩어리:'+label;}}}
   else for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);if(v.y<G.y){G.y=v.y;G.x=v.x;G.z=v.z;G.label='덩어리:'+label;}}
   return;}
  const cells=new Map();for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);const k=Math.floor(v.x/1.5)+','+Math.floor(v.z/1.5),c=cells.get(k);if(!c||v.y<c[1])cells.set(k,[v.x,v.y,v.z]);}
  if(cells.size>60000)return; // 지형 자체
  for(const c of cells.values())rec(label,c[0],c[1],c[2]);});
 for(const G of groups.values())rec(G.label,G.x,G.y,G.z);
 return out;},TOL);
const rows=Object.entries(r).filter(([k,o])=>o.fl>0).sort((a,b)=>b[1].fl/b[1].n-a[1].fl/a[1].n);
console.log(`[${id}] 물체 종류 ${Object.keys(r).length}개 중 뜬 곳이 있는 종류 ${rows.length}개 (허용 ${TOL} m, 코스 70 m 안)`);
for(const [k,o] of rows){const cnt={};for(const d of o.at)cnt[d]=(cnt[d]||0)+1;const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([d,c])=>d+'m×'+c).join(' ');console.log(`  ${(o.fl+'/'+o.n).padEnd(11)} 최대 ${o.max.toFixed(2)} m  ${k.slice(0,70).padEnd(70)} ${top}`);}
fs.writeFileSync('/tmp/float_'+id+'.json',JSON.stringify(r));await b.close();srv.close();})();
