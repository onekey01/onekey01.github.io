// 시험 모드 주행은 기록·경험치·최고 기록에 남지 않아야 함 (2026-12-02 무무 님: 「시험모드에서는 기록이 남지 않도록」)
// 사용: node tools/bike/notest.test.js
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8784);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m)=>{console.log(c?'맞음':'틀림!',m);if(!c)bad++;};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{localStorage.setItem('bike2.history',JSON.stringify([{id:1,start:1,course:'시험',sec:60,km:1,xp:5,test:true},{id:2,start:2,course:'진짜',sec:60,km:1,xp:5}]));localStorage.setItem('bike2.profile',JSON.stringify({xp:500,best:{},done:{},items:{},shopV:1}));localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'velodrome',tab:'가상',test:true,testMode:'steady',avatarDone:true,bodyAsked:true}))});
await pg.goto('http://localhost:8784/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
await pg.evaluate(()=>__bike.setPage('course'));await pg.click('#btnRide');await sleep(1500);
await pg.evaluate(()=>{const r=__bike.ride;r.moving=600;r.kj=250;r.d=__bike.world.path.length*2-30;r.v=9;}); // 10분·250 kcal 달린 셈 + 곧 바퀴 완주
await pg.waitForFunction(()=>__bike.ride.laps>=2,{timeout:120000,polling:300});
const hud=await pg.evaluate(()=>document.getElementById('hXp').textContent);ok(/\+0 /.test(hud),`달리는 중 화면 경험치: ${hud} (기대 +0)`);
await pg.evaluate(()=>{document.getElementById('pSave').onclick();});await sleep(600);
const r=await pg.evaluate(()=>({h:JSON.parse(localStorage.getItem('bike2.history')||'[]').length,only:(JSON.parse(localStorage.getItem('bike2.history')||'[]')[0]||{}).course,p:JSON.parse(localStorage.getItem('bike2.profile')||'{}'),note:document.getElementById('sumNote').textContent,xp:__bike.prof.xp,best:Object.keys(__bike.prof.best||{}).length,done:Object.keys(__bike.prof.done||{}).length}));
ok(r.h===1&&r.only==='진짜',`기록 목록 ${r.h}건·남은 것 「${r.only}」 (기대: 예전 시험 기록은 지워지고 진짜 1건만)`);ok(r.xp===5&&r.p.xpFix===1,`경험치 ${r.xp} (기대 5: 시험으로 부풀려진 500 → 진짜 기록 1건의 5 만 남고, 이번 시험 주행으로는 안 늘어남)`);ok(r.best===0&&r.done===0,`최고 기록 ${r.best}건·첫 완주 표시 ${r.done}건 (기대 0·0)`);ok(/남기지 않았/.test(r.note),`끝 화면 안내: ${r.note}`);
console.log(bad?`틀림 ${bad}건`:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
