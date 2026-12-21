// 반환점을 도는 중 시선을 바꿔도 화면이 뒤집히거나 빙빙 돌지 않는지 (2026-12-07 무무 님: 「반환점 돌 때 시선 전환을 하니 하늘과 땅이 뒤집혀 빙빙 돌게」)
// 출발 → 한동안 바이커 시선으로 달림 → 반환점 한가운데서 뒤에서 보기로, 다시 바이커 시선으로. 바꾼 뒤 1.5초 동안
// 카메라의 「위」가 하늘을 향하는지(up.y), 한 프레임에 얼마나 도는지를 잼. 통과: up.y 0.5 이상, 수직으로 바닥을 보지 않음(-0.75 이상), 프레임당 30° 이하(바꾸는 프레임 하나는 뺌), 카메라가 라이더에서 9 m 넘게 떨어지지 않음. 시선은 실제 단추(btnView)를 눌러 바꿈 — 값만 바꾸면 단추가 하는 일(카메라 초기화)이 빠져 문제를 못 봄.
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8787);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'min',courseId:'namsan',test:true,avatarDone:true,bodyAsked:true,realWeather:false}));});
await pg.goto('http://localhost:8787/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(2500);
let bad=0;
// 세 가지 순서. 마지막 것이 무무 님이 겪은 것에 가장 가까움: 호 안에서 뒤에서 보기 → 바이커 시선(1초) → 다시 뒤에서 보기(카메라가 쓰던 값이 1초 낡음)
for(const seq of [['fp','chase'],['chase','fp'],['chase','fp','chase']]){
  const r=await pg.evaluate(async(seq)=>{const B=__bike,T=B.THREE,P=B.world.path,sl=ms=>new Promise(r=>setTimeout(r,ms));clearInterval(window.__pin);
    if(B.cfg.view!==seq[0])document.getElementById('btnView').click();B.ride.d=P.fwd-9;window.__pin=setInterval(()=>{B.ride.v=1.3},15);await sl(2500);   // 호에 막 들어선 곳까지 천천히
    const fw=new T.Vector3(),up=new T.Vector3(),q0=new T.Quaternion();let minUp=1,minFw=1,maxTurn=0,n=0,skip=0,far=0;
    const watch=(ms)=>new Promise(res=>{const t0=performance.now();const f=()=>{up.set(0,1,0).applyQuaternion(B.camera.quaternion);fw.set(0,0,-1).applyQuaternion(B.camera.quaternion);if(skip>0)skip--;else{minUp=Math.min(minUp,up.y);minFw=Math.min(minFw,fw.y);maxTurn=Math.max(maxTurn,B.camera.quaternion.angleTo(q0)*180/Math.PI);far=Math.max(far,B.camera.position.distanceTo(B.rider.root.position));}q0.copy(B.camera.quaternion);n++;performance.now()-t0<ms?requestAnimationFrame(f):res();};requestAnimationFrame(f);});
    for(const v of seq.slice(1)){document.getElementById('btnView').click();skip=1;q0.copy(B.camera.quaternion);await watch(1100);}
    clearInterval(window.__pin);return [+minUp.toFixed(2),+minFw.toFixed(2),+maxTurn.toFixed(1),n,+far.toFixed(1)];},seq);
  const ok=r[0]>=0.5&&r[1]>=-0.75&&r[2]<=30&&r[4]<=9;if(!ok)bad++;console.log(`${ok?'맞음':'틀림'} 반환점에서 ${seq.map(v=>v==='fp'?'바이커 시선':'뒤에서 보기').join(' → ')}: 위쪽이 하늘을 향한 정도 최소 ${r[0]} (1 = 똑바로), 가장 아래를 본 정도 ${r[1]} (-1 = 수직으로 바닥), 한 프레임에 가장 많이 돈 각 ${r[2]}° (${r[3]}프레임), 카메라가 라이더에서 가장 멀어진 거리 ${r[4]} m`);}
console.log(bad?`틀림 ${bad}건`:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
