// 효과음 크기가 상황대로 움직이는지 (2026-12-07 무무 님: 「빗소리, 바람소리, 자전거 라쳇소리, 타이어 … 상황에 따른 적절한 강도로」)
// 소리 자체는 기계가 들어 볼 수 없으므로, 소리 크기를 정하는 값(window.__sfx.levels)이 상황에 맞게 바뀌는지만 봄:
//   서 있을 때 전부 0 → 페달 밟으며 달리면 타이어 > 0·라쳇 0 → 빠르면 타이어·바람이 더 큼 → 페달 멈추고 굴러가면 라쳇 > 0(딸깍 수가 속도에 비례) → 비 오는 날은 비·젖은 길 > 0, 맑은 날은 0 → 멈추면 전부 0 (설정의 켜기/끄기는 2026-12-07 없앰 — 늘 켜짐)
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':f.endsWith('.ogg')?'audio/ogg':'application/octet-stream'});r.end(d);});}).listen(8789);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
let bad=0;const ok=(c,m)=>{if(!c)bad++;console.log((c?'맞음 ':'틀림 ')+m);};
for(const wx of ['rain','clear']){const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.evaluateOnNewDocument((wx)=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'min',courseId:'namsan',test:true,avatarDone:true,bodyAsked:true,realWeather:true}));window.__wx={kind:wx,wind:1,windFrom:0,precip:wx==='rain'?2:0,temp:8,cloud:50};},wx);
  await pg.goto('http://localhost:8789/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
  await pg.mouse.click(320,200);await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(1500);await pg.mouse.click(320,200);await sleep(2500);
  const lv=async(v,cad,ms=1800)=>{await pg.evaluate((v,cad)=>{clearInterval(window.__pin);__bike.cfg.test=cad>0;window.__pin=setInterval(()=>{__bike.ride.v=v},15);},v,cad);await sleep(ms);return pg.evaluate(()=>window.__sfx?{...window.__sfx.levels,state:window.__sfx.state}:null);};
  const a=await lv(0,80);if(!a){ok(false,`[${wx}] 소리 장치가 켜지지 않음`);await pg.close();continue;}
  const slow=await lv(3,80),fast=await lv(10,80),c0=fast.clicks,coast=await lv(6,0,2000),c1=coast.clicks,coastFast=await lv(11,0,2000),c2=coastFast.clicks;
  console.log(`[${wx}]`,JSON.stringify({서있음:a,느림:slow,빠름:fast,굴러감:coast,빨리굴러감:coastFast}));
  ok(a.state==='running',`[${wx}] 소리 장치가 돌아감 (${a.state})`);
  ok(a.tire<0.02&&a.ratchet<0.01,`[${wx}] 서 있을 때 타이어·라쳇 소리 없음`);
  ok(slow.tire>0.005&&fast.tire>slow.tire*2,`[${wx}] 타이어 소리가 속도 따라 커짐 (${slow.tire} → ${fast.tire})`);
  ok(fast.wind>slow.wind&&fast.wind>0.05,`[${wx}] 빨리 달리면 바람 소리가 커짐 (${slow.wind} → ${fast.wind})`);
  ok(fast.ratchet<0.01&&c0===0,`[${wx}] 페달을 밟는 동안은 라쳇 소리 없음`);
  ok(coast.ratchet>0.1&&c1-c0>40,`[${wx}] 페달을 멈추고 굴러가면 라쳇 소리 (딸깍 ${c1-c0}번/2초)`);
  ok(c2-c1>(c1-c0)*1.2,`[${wx}] 빨리 굴러갈수록 라쳇이 촘촘함 (속도 1.8배 — 느린 시험 환경은 장면이 띄엄띄엄이라 딸깍이 빠지므로 1.2배 넘으면 맞음 · ${c1-c0} → ${c2-c1}번/2초)`);
  ok(wx==='rain'?fast.rain>0.2&&fast.wet>0.02:fast.rain<0.01&&fast.wet<0.01,`[${wx}] ${wx==='rain'?'비 오는 날 빗소리·젖은 길 소리 있음':'맑은 날 빗소리 없음'} (비 ${fast.rain}, 젖은 길 ${fast.wet})`);
  const paused=await pg.evaluate(async()=>{document.getElementById('btnEnd').click();await new Promise(r=>setTimeout(r,1200));return window.__sfx.levels;});ok(paused.master<0.05,`[${wx}] 그만하기를 누르면(멈춤) 전체 소리 0 (${paused.master})`);
  if(errs.length){bad++;console.log('errors',errs);}await pg.close();}
/* 천둥번개 (2026-12-07 무무 님: 「날씨가 뇌우이거나 번개가 있을 때에만 날씨에 자동으로 적용」, 「소리도 나지 않아」, 「가상 케이던스가 들어가지 않는 문제」)
   실제 날씨가 뇌우(기호 heavyrainandthunder)일 때: 단추 없이 저절로 번개가 치고, 천둥이 실제 소리로 나감(소리 장치 출력의 최댓값을 잼), 그동안 시험 모드 페달은 계속 돎.
   맑은 날·비만 오는 날에는 30초 동안 한 번도 치지 않음. 「⚡ 번개」 단추는 없음 */
for(const [sym,want] of [['heavyrainandthunder',true],['heavyrain',false]]){const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.evaluateOnNewDocument((sym)=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'min',courseId:'namsan',test:true,testMode:'steady',avatarDone:true,bodyAsked:true,realWeather:true}));window.__wx={kind:'rain',symbol:sym,wind:2,windFrom:0,precip:3,temp:18,cloud:100};},sym);
  await pg.goto('http://localhost:8789/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
  await pg.mouse.click(320,200);await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(1500);await pg.mouse.click(320,200);await sleep(1500);
  const r=await pg.evaluate(async()=>{await new Promise(r=>setTimeout(r,2500));const B=__bike,sl=ms=>new Promise(r=>setTimeout(r,ms));let base=0;for(let i=0;i<10;i++){base=Math.max(base,window.__sfx.peak());await sl(50);}
    /* 이 시험 환경은 장면이 초당 몇 장뿐이고 한 장면의 시간을 0.1초로 묶어, 실제 30초가 앱 안에서는 몇 초밖에 안 감 → 「칠 때인가」(thunderOn)는 앱이 정한 값을 그대로 보고,
       기다리는 시간만 앞당김(번개가 늘 쓰는 update 를 20초 지난 것으로 한 번 부름 — 치는 길·소리 길은 실제와 같음) */
    const on=B.thunderOn();if(on)B.thunder.update(20,B.camera,true);
    const t0=performance.now();let hit=null,peak=0,cad=[],btn=!!document.getElementById('btnBolt');
    while(performance.now()-t0<(on?8000:3000)){await sl(40);if(!hit&&B.thunder&&B.thunder.count>0)hit=performance.now();if(hit)peak=Math.max(peak,window.__sfx.peak());cad.push(+document.getElementById('vCad')?.textContent||-1);}
    return {on,count:B.thunder?B.thunder.count:-1,base:+base.toFixed(3),peak:+peak.toFixed(3),last:B.thunder&&B.thunder.last,cad:[Math.min(...cad),Math.max(...cad)],btn,v:+(B.ride.v*3.6).toFixed(1)};});
  console.log(`[${sym}]`,JSON.stringify(r));
  if(want){ok(r.on&&r.count>0,`[뇌우] 날씨가 뇌우라 칠 때로 봄, 번개가 침 (${r.count}번)`);ok(r.peak>Math.max(0.35,r.base*3),`[뇌우] 천둥이 실제 소리로 나감 (평소 최대 ${r.base} → 천둥 ${r.peak})`);}
  else ok(!r.on&&r.count===0,`[비만 옴] 칠 때가 아님, 번개 없음 (${r.count}번)`);
  ok(r.cad[0]>60,`[${sym}] 그동안 시험 모드 페달이 계속 돎 (회전수 ${r.cad[0]}~${r.cad[1]})`);ok(!r.btn,`[${sym}] 「⚡ 번개」 단추가 없음`);
  if(errs.length){bad++;console.log('errors',errs);}await pg.close();}
console.log(bad?`틀림 ${bad}건`:'모두 맞음');await b.close();srv.close();process.exit(bad?1:0);})();
