// 경험치 규칙 점검 (2026-11-28 무무 님 결정: 칼로리 10 kcal = 1 경험치, 첫 완주 보너스 +30만 유지, 노브·거리·바퀴 보너스 없음)
// 사용: node tools/bike/xp.test.js
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8783);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m)=>{console.log(c?'맞음':'틀림!',m);if(!c)bad++;};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{window.__recTest=true;localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'velodrome',tab:'가상',test:true,testMode:'manual',avatarDone:true,bodyAsked:true}))});
await pg.goto('http://localhost:8783/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
await pg.evaluate(()=>__bike.setPage('course'));await pg.click('#btnRide');
await pg.evaluate(()=>{const r=document.getElementById('simRange');r.value=90;r.dispatchEvent(new Event('input'))});await sleep(8000);
const a=await pg.evaluate(()=>({kcal:__bike.ride.kj,min:__bike.ride.moving/60,xp:__bike.ride.xp,est:__bike.ride.kcalEst,unit:document.getElementById('vCalU').textContent,hud:document.getElementById('hXp').textContent,laps:__bike.ride.laps}));
const rate=a.kcal/a.min;ok(Math.abs(rate-6.48)<0.5,`심박 없이 90 rpm → 분당 ${rate.toFixed(2)} kcal (기대 6.48 = 90 × 1.2 W × 60 ÷ 1000)`);
ok(a.est&&/추정/.test(a.unit),`심박이 없으면 「추정」 표시: ${a.unit}`);
ok(a.hud===`+${Math.floor(a.kcal/10)+a.xp} 경험치`||Math.abs(parseInt(a.hud.slice(1))-(Math.floor(a.kcal/10)+a.xp))<=1,`화면 경험치 ${a.hud} = 칼로리 ${a.kcal.toFixed(1)} ÷ 10 + 덤 ${a.xp}`);
// 첫 완주 보너스: 한 바퀴 끝 5 m 앞으로 옮겨 완주시킴 → +30 한 번만
const x0=await pg.evaluate(()=>__bike.ride.xp);
await pg.evaluate(()=>{const L=__bike.world.path.length;__bike.ride.d=(__bike.ride.laps+1)*L-5});await sleep(15000);
const x1=await pg.evaluate(()=>__bike.ride.xp);ok(x1-x0===30,`첫 완주 보너스 +${x1-x0} (기대 +30)`);
await pg.evaluate(()=>{const L=__bike.world.path.length;__bike.ride.d=(__bike.ride.laps+1)*L-5});await sleep(15000);
const x2=await pg.evaluate(()=>__bike.ride.xp);ok(x2===x1,`두 번째 완주부터는 덤 없음 (덤 합계 ${x2})`);
console.log(bad?'실패 '+bad:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
