// 코스 사진 찍기 (2026-12-14 새로 만듦 — 옛 dshot.js 가 작업 공간과 함께 사라져 저장소에 둠)
// node shot.js <코스> <꼬리표> <거리m,…> [CAMS]  CAMS 예: 'chase,top,side'  → /tmp/shot_<꼬리표>_<거리>_<cam>.jpg  + 콘솔에 window.__wet
// 환경: SEASON=spring|summer|autumn|winter, PRE='자바스크립트'(찍기 전에 실행)
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8821);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const [id,tag,ds,camsArg]=process.argv.slice(2);const dists=(ds||'100').split(',').map(Number),cams=(camsArg||'chase,top').split(',');
const CAM={sky:{ang:180,dist:400,hgt:2600,at:[0,0,0]},chase:{ang:180,dist:7.5,hgt:2.4,at:[0,1.2,14]},bankL:{ang:-60,dist:20,hgt:9,at:[0,1,0]},bankR:{ang:60,dist:20,hgt:9,at:[0,1,0]},lowR:{ang:62,dist:7,hgt:1.1,at:[0,0.2,0]},lowL:{ang:-62,dist:7,hgt:1.3,at:[0,0.4,0]},rev:{ang:0,dist:7.5,hgt:2.4,at:[0,1.2,-14]},top:{ang:200,dist:160,hgt:260,at:[0,0,0]},high:{ang:150,dist:60,hgt:35,at:[0,0,40]},left:{ang:90,dist:30,hgt:6,at:[0,1,0]},right:{ang:-90,dist:30,hgt:6,at:[0,1,0]},leftHi:{ang:90,dist:70,hgt:30,at:[0,18,0]}};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.setViewport({width:960,height:600});
pg.on('pageerror',e=>console.log('ERR',e.message));
await pg.evaluateOnNewDocument((id,season)=>{window.__unlockAll=1;window.__day={f:1,warm:0};if(season)window.__season=season;localStorage.setItem('bike2.cfg',JSON.stringify({quality:'high',courseId:id,avatarDone:true,bodyAsked:true,realWeather:false,introOff:true}));localStorage.setItem('bike2.profile',JSON.stringify({xp:100,best:{},done:{},xpFix:1,items:{}}));},id,process.env.SEASON||'');
await pg.goto('http://localhost:8821/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:180000});
await pg.evaluate(()=>{__bike.setPage('course');document.getElementById('btnRide').click();});await sleep(4000);
await pg.addStyleTag({content:'#ui,.modal,#hud,#homeBar{display:none!important}'});
if(process.env.PRE)console.log('PRE',await pg.evaluate(process.env.PRE));
console.log('WET',JSON.stringify(await pg.evaluate(()=>window.__wet&&{cut:__wet.cut,shore:__wet.shore,lakes:__wet.lakes})));
for(const d of dists){await pg.evaluate((d)=>{__bike.ride.d=d;__bike.ride.v=0;},d);await sleep(1500);
 /* 세밀 지형(라이더 둘레 2.4 m 그물)이 이 자리로 다 옮겨질 때까지 기다림 — 덜 그려진 채 찍으면 먼 거친 지형(약 13 m)이 찍혀 물가가 네모나고 소품이 묻히거나 떠 보였음(2026-12-24) */
 const ok=await pg.evaluate(async()=>{const W=__bike.world,sc=__bike.scene;let pm=null;sc.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.geometry?.attributes?.position?.count===201*201)pm=o});if(!pm)return '세밀지형 없음';const A=pm.geometry.attributes.position.array,t0=Date.now();
  while(Date.now()-t0<60000){const P=W.path.at(__bike.ride.d),q=P.p||P.pos||P;const dx=Math.hypot((A[0]+A[A.length-3])/2-q.x,(A[2]+A[A.length-1])/2-q.z);if(pm.visible&&dx<52)return 'ok';for(let k=0;k<20;k++)W.followSun(q);await new Promise(r=>setTimeout(r,0));}return '시간초과';});if(ok!=='ok')console.log('세밀 지형:',d,ok);await sleep(800);
 for(const c of cams){await pg.evaluate((c)=>{window.__shotCam={...c,cr:null};},CAM[c]);await sleep(1800);await pg.screenshot({path:`/tmp/shot_${tag}_${d}_${c}.jpg`,type:'jpeg',quality:80});}}
await b.close();srv.close();})();
