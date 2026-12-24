// 코스가 레벨로 열리는지 (2026-12-08 무무 님: 「일정 레벨이 도달할 때마다 단계적으로 코스가 열리도록」 → 2레벨마다 한 코스, 잠긴 코스는 🔒 「레벨 N에 열려요」, 출발·시험 주행 못 함)
// 2026-12-08 12:16 수정: 가상 코스는 Lv1 전부, 실측 11곳은 전부 잠금(Lv2·3·4 다음 2레벨마다), 잠금 안내는 달리기 단추 아래 줄(#rideLock)
// ① 처음(경험치 0): 가상 코스 전부 열림, 실측(남산 Lv2·올림픽 Lv10) 잠김, 잠긴 코스는 출발 안 됨(시험 모드는 모두 열림), 가상 코스는 출발됨
// ② ?lv=6: 춘천 열림, 제주 애월(Lv8) 잠김 ③ 레벨 10 팝업에 「올림픽공원」
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8793);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x)=>{if(!c)bad++;console.log(c?'맞음':'틀림',m,x!==undefined?JSON.stringify(x):'');};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const errs=[];
const open=async(q)=>{const pg=await b.newPage();await pg.setViewport({width:1200,height:760});pg.on('pageerror',e=>errs.push(e.message));
 await pg.evaluateOnNewDocument(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded',1);localStorage.clear();localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'namsan',avatarDone:true,bodyAsked:true,realWeather:false,tab:'수도권'}));localStorage.setItem('bike2.profile',JSON.stringify({xp:0,best:{},done:{},xpFix:1}));}});
 await pg.goto('http://localhost:8793/'+(process.env.APP||'bike')+'/'+q);await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.evaluate(()=>__bike.setPage('course'));await sleep(1500);return pg;};
const cards=(pg,tab)=>pg.evaluate(async(tab)=>{document.querySelector(`[data-tab="${tab}"]`).click();await new Promise(r=>setTimeout(r,300));return [...document.querySelectorAll('#courses .course')].map(e=>[e.querySelector('.cname').textContent.trim(),e.classList.contains('locked'),e.title])},tab);
let pg=await open('');let v=await cards(pg,'가상');ok(v.length>=4&&v.every(x=>!x[1]),'경험치 0: 가상 코스 전부 열림',v.map(x=>x[0]+(x[1]?'🔒':'')));
let c=await cards(pg,'수도권');const nam=c.find(x=>/남산/.test(x[0])),oly=c.find(x=>/올림픽/.test(x[0])),han=c.find(x=>/한강/.test(x[0]));
ok(nam&&nam[1]&&/레벨 2/.test(nam[2]),'경험치 0: 남산 잠김(레벨 2 — 12-09 올림픽과 맞바꿈)',nam);ok(oly&&oly[1]&&/레벨 10/.test(oly[2]),'경험치 0: 올림픽공원도 잠김(레벨 10)',oly);ok(han&&han[1],'경험치 0: 한강도 잠김',han);
const k=await cards(pg,'강원');ok(k.every(x=>x[1]),'경험치 0: 강원(춘천·강릉 등) 전부 잠김',k.map(x=>x[0]+(x[1]?'🔒':'')));
ok(await pg.evaluate(()=>document.getElementById('btnRide').classList.contains('locked')&&/레벨 2에 열려요/.test(document.getElementById('rideLock').textContent)&&getComputedStyle(document.getElementById('rideLock')).display!=='none'),'남산을 고른 채: 달리기 단추 잠김 + 단추 아래 「레벨 10에 열려요」',await pg.evaluate(()=>document.getElementById('rideLock').textContent));
await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(1500);
ok(await pg.evaluate(()=>document.body.dataset.screen!=='ride'),'잠긴 남산은 출발해도 달리기가 시작되지 않음');
// 2026-12-24 무무 님: 「테스트 모드에선 레벨 관계 없이 모든 코스를 달릴 수 있도록」 — 시험판(bike-pre)에서만 시험 모드를 켜면 전부 열리고, 끄면 다시 잠기고, 기록·경험치는 그대로
if((process.env.APP||'bike')!=='bike-pre'){/* 실제 사이트: 시험 모드에서도 레벨 규칙 그대로(2026-12-24 무무 님 「시험판에서만」) */await pg.click('#btnTest');await sleep(500);const k2=await cards(pg,'수도권');ok(k2.every(x=>x[1]),'실제 사이트: 시험 모드를 켜도 잠긴 코스는 그대로 잠김');await pg.click('#btnTest');await sleep(300);}else{
await pg.click('#btnTest');await sleep(500);
{const all=[];for(const t of await pg.evaluate(()=>[...document.querySelectorAll('[data-tab]')].map(e=>e.dataset.tab)))all.push(...await cards(pg,t));ok(all.length>=15&&all.every(x=>!x[1]),'시험 모드: 모든 권역의 코스가 열림',all.length+'곳, 잠김 '+all.filter(x=>x[1]).length);
await cards(pg,'수도권');const t=await pg.evaluate(()=>[document.getElementById('rideLock').textContent,document.getElementById('btnRide').classList.contains('locked'),document.querySelector('#courses .course.sel .cbest')?.textContent]);ok(/기록·경험치는 남지 않아요/.test(t[0])&&!t[1]&&/시험/.test(t[2]),'시험 모드: 안내와 「🧪 시험」 표시',t);if(process.env.SHOT)await pg.screenshot({path:process.env.SHOT});}
await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(1500);await pg.evaluate(()=>{if(document.getElementById('mDir').classList.contains('show'))document.getElementById('dFwd').click()});await sleep(3000);
ok(await pg.evaluate(()=>document.body.dataset.screen==='ride'&&__bike.ride.test===true),'시험 모드: 레벨 1에서 남산 출발됨');
await pg.evaluate(()=>{document.getElementById('btnTest2').click();const r=__bike.ride;r.moving=600;r.kj=250});await sleep(1500);
ok(await pg.evaluate(()=>!__bike.cfg.test&&__bike.ride.test===true),'달리다 시험 모드를 꺼도 그 주행은 시험 주행');
await pg.evaluate(()=>__bike.endRide());await sleep(1500);
{const r=await pg.evaluate(()=>[__bike.prof.xp,Object.keys(__bike.prof.done||{}).length,JSON.parse(localStorage.getItem('bike2.history')||'[]').length]);ok(r.every(x=>x===0),'경험치·완주·기록이 늘지 않음',r);}
}
await pg.reload();await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.evaluate(()=>__bike.setPage('course'));await sleep(1500);
c=await cards(pg,'수도권');ok(c.every(x=>x[1]),'시험 모드를 끄면 다시 잠김',c.map(x=>x[0]+(x[1]?'🔒':'')));
await pg.evaluate(()=>{document.querySelector('[data-tab="가상"]').click()});await sleep(300);
await pg.evaluate(()=>{const e=[...document.querySelectorAll('#courses .course')].find(e=>/바닷가|해안|coast/i.test(e.textContent))||document.querySelector('#courses .course');e.click()});await sleep(12000);
ok(await pg.evaluate(()=>document.getElementById('rideLock').textContent===''&&!document.getElementById('btnRide').classList.contains('locked')),'가상 코스를 고르면 잠금 안내가 사라짐');
await pg.evaluate(()=>{__bike.cfg.test=true;document.getElementById('btnRide').click()});await sleep(2500);
await pg.evaluate(()=>{if(document.getElementById('mDir').classList.contains('show'))document.getElementById('dFwd').click()});await sleep(3000);
ok(await pg.evaluate(()=>document.body.dataset.screen==='ride'),'가상 코스는 Lv1에서 출발됨',await pg.evaluate(()=>[document.body.dataset.screen,__bike.course.id]));
await pg.close();
pg=await open('?lv=6');c=await cards(pg,'강원');const ch=c.find(x=>/춘천/.test(x[0]));ok(ch&&!ch[1],'?lv=6: 춘천 열림',ch);
const j=await cards(pg,'제주');const ae=j.find(x=>!/동쪽/.test(x[0]));ok(ae&&ae[1]&&/레벨 8/.test(ae[2]),'?lv=6: 제주 애월 잠김(레벨 8)',ae);
const pop=await pg.evaluate(()=>{__bike.levelPop?.(10);return document.getElementById('lvUnlock').textContent});ok(/올림픽/.test(pop),'레벨 10 팝업에 올림픽공원이 열렸다고 나옴',pop);
console.log(bad?'틀린 것 '+bad:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
