// 뒤에서 보기 카메라 점검 (2026-11-29): 출발 직후·조금 달린 뒤 라이더가 화면 안에 보이는지 모든 코스 종류에서 확인
// 계기: 남산(왕복 코스) 출발 직후 카메라가 라이더 앞에 서서 라이더가 안 보였음 — 길 위치 함수가 출발점 뒤를 끝에서 되감아 준 탓
// 사용: node tools/bike/chase.test.js [코스id ...]   (기본: 왕복 코스 전부 + 순환 1개 + 실내 경기장 1개)
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8789);
let bad=0;const ok=(c,m)=>{console.log(c?'맞음':'틀림!',m);if(!c)bad++;};
const look=()=>{const B=__bike,c=B.camera,r=B.rider.root;const V=c.position.constructor;const p=new V();r.getWorldPosition(p);p.y+=1;const s=p.clone().project(c);
  const f=B.world.path.at(B.ride.d+5).sub(B.world.path.at(B.ride.d));f.y=0;f.normalize();const toR=p.clone().sub(c.position);toR.y=0;
  return {x:s.x,y:s.y,z:s.z,behind:toR.dot(f),d:B.ride.d};};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:1280,height:800});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:sessionStorage.getItem('want')||'coast',avatarDone:true,bodyAsked:true,test:true,view:'chase'}));}); /* 코스는 다시 불러올 때마다 sessionStorage 로 정함 */
await pg.goto('http://localhost:8789/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.waitForFunction(()=>!!__bike.rider.avatar,{timeout:60000});
let ids=process.argv.slice(2);
if(!ids.length){const all=await pg.evaluate(()=>__bike.COURSES.filter(c=>!c.hidden).map(c=>[c.id,c.kind]));ids=[...all.filter(c=>c[1]==='outback').map(c=>c[0]),(all.find(c=>c[1]==='loop')||[])[0],(all.find(c=>c[1]==='track'||/velo/.test(c[0]))||[])[0]].filter(Boolean);}
for(const id of ids){
  await pg.evaluate((id)=>sessionStorage.setItem('want',id),id);
  await pg.reload();await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.waitForFunction(()=>!!__bike.rider.avatar,{timeout:60000});
  const got=await pg.evaluate(()=>__bike.cfg.courseId);if(got!==id){ok(false,`${id}: 코스가 바뀌지 않음(${got})`);continue;}
  await pg.evaluate(()=>{__bike.setPage('course');document.getElementById('btnRide').click();});
  const ready=await pg.waitForFunction(()=>document.body.dataset.screen==='ride'&&__bike.world.path,{timeout:120000}).then(()=>true,()=>false);
  if(!ready){ok(false,`${id}: 주행 화면이 열리지 않음`);continue;}
  await new Promise(r=>setTimeout(r,2500));const a=await pg.evaluate(look);
  await pg.waitForFunction(()=>__bike.ride.d>25,{timeout:120000}).catch(()=>{});const c=await pg.evaluate(look);
  const inS=(s)=>Math.abs(s.x)<0.9&&Math.abs(s.y)<0.9&&s.z<1&&s.behind>1;
  ok(inS(a),`${id}(${await pg.evaluate(()=>__bike.course.kind)}): 출발 직후 라이더가 화면 안·카메라는 라이더 뒤 (화면 x ${a.x.toFixed(2)} y ${a.y.toFixed(2)}, 뒤 거리 ${a.behind.toFixed(1)} m)`);
  ok(inS(c),`${id}: ${c.d.toFixed(0)} m 달린 뒤에도 보임 (x ${c.x.toFixed(2)} y ${c.y.toFixed(2)}, 뒤 거리 ${c.behind.toFixed(1)} m)`);
  await pg.screenshot({path:`/home/claude/t/chase_${id}.png`});
}
ok(!errs.length,'화면 오류 없음 '+errs.slice(0,2).join(' | '));
await b.close();srv.close();console.log(bad?`실패 ${bad}건`:'모두 통과');process.exit(bad?1:0);})().catch(e=>{console.error(e);process.exit(1);});
