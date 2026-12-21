// 코너 감속 (2026-12-07 무무 님: 「내리막 코너에서 실제 불가능한 속도… 코너각에 따라서 안전 속도 이하로 자동 감속」)
// 남산 정상에서 출발점 바로 앞까지 내려오며(시험 모드 「꾸준히 85」) 굽이마다 속도를 잼.
// 통과: ① 반지름 30 m 아래 굽이에서 속도가 안전 속도(기울기 25°, 비 20°)를 10% 넘게 넘지 않음 ② 곧은 내리막에서는 시속 45 km 넘게도 나감(쓸데없이 묶지 않음)
//       ③ 속도가 한 장면에 시속 3 km 넘게 뚝 떨어지지 않음(미리 부드럽게) ④ 비 오는 날 같은 굽이 안전 속도가 더 낮음
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8792);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',protocolTimeout:600000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});let bad=0;const ok=(c,m)=>{if(!c)bad++;console.log((c?'맞음 ':'틀림 ')+m);};
const caps={};
for(const wx of ['clear','rain']){const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:480,height:300});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.evaluateOnNewDocument((wx)=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'min',courseId:'namsan',test:true,testMode:'steady',avatarDone:true,bodyAsked:true,realWeather:true}));window.__wx={kind:wx,wind:0,windFrom:0,precip:wx==='rain'?2:0,temp:10,cloud:50};},wx);
  await pg.goto('http://localhost:8792/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(2500);
  /* 장면 그리기를 기다리지 않고 물리만 빠르게 돌림: 1/30초씩 정상(fwd+20)부터 출발점 30 m 앞까지 내려옴. 화면 시각과 상관없이 같은 결과 */
  const r=await pg.evaluate(()=>{const B=__bike,P=B.world.path,V=B.THREE.Vector3,a=new V(),b=new V(),c=new V();
    const rad=(d)=>{P.at(d-8,a);P.at(d,b);P.at(d+8,c);const ux=b.x-a.x,uz=b.z-a.z,wx=c.x-b.x,wz=c.z-b.z,cr=Math.abs(ux*wz-uz*wx);return cr<1e-6?1e6:Math.hypot(ux,uz)*Math.hypot(wx,wz)*Math.hypot(c.x-a.x,c.z-a.z)/(2*cr);};
    B.ride.d=P.fwd+20;B.ride.v=8;const out=[];let jump=0;const lean=Math.tan((B.cfg.realWeather!==false&&window.__wx.kind==='rain'?20:25)*Math.PI/180);
    for(let i=0;i<30*400&&B.ride.d<P.length-30;i++){const v0=B.ride.v;B.__step(1/30);jump=Math.max(jump,(v0-B.ride.v)*3.6);if(i%3===0){const R=rad(B.ride.d);out.push([+B.ride.d.toFixed(1),+(B.ride.v*3.6).toFixed(1),Math.round(R),+(Math.sqrt(9.81*Math.min(R,1e4)*lean)*3.6).toFixed(1)]);}}
    return {out,jump:+jump.toFixed(2),cap17:+(B.cornerCap(1016)*3.6).toFixed(1)};});
  const tight=r.out.filter(x=>x[2]<30),over=tight.filter(x=>x[1]>x[3]*1.1),fast=Math.max(...r.out.filter(x=>x[2]>150).map(x=>x[1]));
  console.log(`[${wx}] 내려온 거리 ${(r.out.at(-1)[0]-r.out[0][0]).toFixed(0)} m, 좁은 굽이 표본 ${tight.length}, 가장 빠름 ${Math.max(...r.out.map(x=>x[1]))} km/h`);
  for(const x of tight.filter((x,i,A)=>i===0||Math.abs(x[0]-A[i-1][0])>8).filter(x=>x[2]<20).slice(0,12))console.log(`   ${x[0]} m: 반지름 ${x[2]} m → 시속 ${x[1]} km (안전 ${x[3]})`);
  ok(tight.length>5&&over.length===0,`[${wx}] 반지름 30 m 아래 굽이에서 안전 속도를 10% 넘게 넘지 않음 (넘은 표본 ${over.length}${over[0]?' 예: '+JSON.stringify(over[0]):''})`);
  if(wx==='clear')ok(fast>45,`[${wx}] 곧은 내리막에서는 빨리 달릴 수 있음 (가장 빠름 ${fast} km/h)`);
  ok(r.jump<3,`[${wx}] 한 장면(1/30초)에 시속 ${r.jump} km 까지만 줄어듦 — 뚝 떨어지지 않음`);
  fs.writeFileSync(`/tmp/corner_${wx}.json`,JSON.stringify(r.out));caps[wx]=r.cap17;if(errs.length){bad++;console.log(errs);}await pg.close();}
ok(caps.rain<caps.clear,`비 오는 날이 더 느리게 돎 (1,016 m 굽이 지금 낼 수 있는 속도: 맑음 ${caps.clear} / 비 ${caps.rain} km/h)`);
console.log(bad?`틀림 ${bad}건`:'모두 맞음');await b.close();srv.close();process.exit(bad?1:0);})();
