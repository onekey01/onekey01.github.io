// 심박 구간 시험 (2026-12-13 무무 님 「심박수에 따른 zone 구간을 실시간으로 표시… 인증샷에도」, 여유심박 방식): 달리는 화면 심박 칸의 구간 표시와 끝 화면·인증샷의 평균·최대·구간 막대
// (원래: 인증샷 시험 2026-12-08): 라이딩 끝 화면에 사진+지도+기록 카드(1080×1350)가 뜨고, 달리는 중 사진을 찍어 두었고, 내려받기 이름이 날짜로 되는지
const p=require('/home/claude/t/node_modules/puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root='/home/claude/onekey01.github.io';const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8812);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.setViewport({width:1280,height:800});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
let bad=0;const ok=(c,m,x='')=>{console.log(c?'맞음':'틀림',m,x);if(!c)bad++;};
await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1;window.__day={f:1,warm:0};localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'namsan',test:true,avatarDone:true,bodyAsked:true,nick:'무무',birthYear:1988,hrRest:60,look:{model:'m1',shirt:0x7a9c55,shorts:0x334455,rolled:true}}));});
await pg.goto('http://localhost:8812/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await sleep(1500);
await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(1500);await pg.evaluate(()=>{const b=document.getElementById('dFwd');if(b&&b.offsetParent)b.click();});await sleep(2000);
// 1) 실시간 표시: 심박 100(쉬는 중)·140(Z2)·170(Z5)
const live=[];for(const hr of [100,140,170]){await pg.evaluate((hr)=>{__bike.HR.value=hr;__bike.HR.at=performance.now();__bike.ride.v=5;},hr);await sleep(700);live.push(await pg.evaluate(()=>({u:document.getElementById('vHrU').textContent,c:document.getElementById('vHr').style.color})));if(hr===140)await pg.screenshot({path:'/tmp/hz_hud.png'});}
// 1988년생(38세) → 최대 182, 안정시 60: 경계 121·133·145·158·170
ok(/휴식/.test(live[0].u),'심박 100 = Z1 아래(휴식)',JSON.stringify(live[0]));ok(/Z2/.test(live[1].u)&&live[1].c,'심박 140 = Z2 체중 조절, 색 표시',JSON.stringify(live[1]));ok(/Z5/.test(live[2].u),'심박 170 = Z5 최대',JSON.stringify(live[2]));

// 2) 인증샷: 구간 시간 넣고 끝냄
await pg.evaluate(()=>{__bike.HR.value=0;const r=__bike.ride;r.d=900;r.moving=1800;r.climb=120;r.kj=300;r.hrSum=128*1800;r.hrN=1800;r.hrMax=163;r.zoneT=[60,240,1000,400,100,0];});await sleep(800);
await pg.evaluate(()=>__bike.endRide());await sleep(1500);
const src=await pg.evaluate(()=>document.getElementById('sumCard').src);fs.writeFileSync('/tmp/card_hz.png',Buffer.from(src.split(',')[1],'base64'));
const rows=await pg.evaluate(()=>document.getElementById('sumRows').textContent);ok(/평균 · 최대 심박128 · 163 bpm/.test(rows),'끝 화면에 평균 · 최대 심박',rows.slice(0,200));
const pe=errs.filter(e=>!/Failed to load|net::|ERR_|403/.test(e));ok(!pe.length,'오류 없음',pe.join(' | '));
console.log(bad?'틀린 것 있음':'모두 맞음');await b.close();srv.close();process.exit(bad?1:0);})();
