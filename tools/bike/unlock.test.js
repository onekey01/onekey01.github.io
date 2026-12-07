// 코스가 레벨로 열리는지 (2026-12-08 무무 님: 「일정 레벨이 도달할 때마다 단계적으로 코스가 열리도록」 → 2레벨마다 한 코스, 잠긴 코스는 🔒 「레벨 N에 열려요」, 출발·시험 주행 못 함)
// ① 처음(경험치 0): 남산 칸이 잠김 + 출발 단추를 눌러도 달리기가 시작되지 않음, 올림픽공원은 달릴 수 있음
// ② ?lv=6: 남산이 열리고 북악(Lv8)은 잠김 ③ 레벨 6 팝업에 「남산」이 열렸다고 나옴
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8793);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x)=>{if(!c)bad++;console.log(c?'맞음':'틀림',m,x!==undefined?JSON.stringify(x):'');};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const errs=[];
const open=async(q)=>{const pg=await b.newPage();await pg.setViewport({width:1200,height:760});pg.on('pageerror',e=>errs.push(e.message));
 await pg.evaluateOnNewDocument(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded',1);localStorage.clear();localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'namsan',avatarDone:true,bodyAsked:true,realWeather:false,tab:'수도권'}));localStorage.setItem('bike2.profile',JSON.stringify({xp:0,best:{},done:{},xpFix:1}));}});
 await pg.goto('http://localhost:8793/bike/'+q);await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.evaluate(()=>__bike.setPage('course'));await sleep(1500);return pg;};
const cards=(pg)=>pg.evaluate(()=>[...document.querySelectorAll('#courses .course')].map(e=>[e.querySelector('.cname').textContent.trim(),e.classList.contains('locked'),e.querySelector('.cbest').textContent.trim()]));
let pg=await open('');let c=await cards(pg);const nam=c.find(x=>/남산/.test(x[0])),oly=c.find(x=>/올림픽/.test(x[0]));
ok(nam&&nam[1]&&/레벨 6/.test(nam[2]),'경험치 0: 남산 칸 잠김',nam);ok(oly&&!oly[1],'경험치 0: 올림픽공원 열림',oly);
ok(await pg.evaluate(()=>document.getElementById('btnRide').classList.contains('locked')),'남산을 고른 채로는 출발 단추가 잠김');
await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(1500);
ok(await pg.evaluate(()=>document.body.dataset.screen!=='ride'),'잠긴 남산은 출발해도 달리기가 시작되지 않음',await pg.evaluate(()=>document.body.dataset.screen));
await pg.evaluate(()=>{__bike.cfg.test=true;document.getElementById('btnRide').click()});await sleep(1500);
ok(await pg.evaluate(()=>document.body.dataset.screen!=='ride'),'시험 주행도 시작되지 않음');
await pg.evaluate(()=>{__bike.cfg.test=false;document.querySelector('[data-tab="수도권"]').click()});await sleep(300);
await pg.evaluate(()=>{const e=[...document.querySelectorAll('#courses .course')].find(e=>/한강/.test(e.textContent));e.click()});await sleep(12000);
await pg.evaluate(()=>{__bike.cfg.test=true;document.getElementById('btnRide').click()});await sleep(2500);
ok(await pg.evaluate(()=>document.body.dataset.screen==='ride'&&__bike.course.id==='hangang'),'처음부터 열린 한강은 출발됨',await pg.evaluate(()=>[document.body.dataset.screen,__bike.course.id]));
await pg.close();
pg=await open('?lv=6');c=await cards(pg);const n2=c.find(x=>/남산/.test(x[0])),bk=c.find(x=>/북악/.test(x[0]));
ok(n2&&!n2[1],'?lv=6: 남산 열림',n2);ok(bk&&bk[1]&&/레벨 8/.test(bk[2]),'?lv=6: 북악 잠김(레벨 8)',bk);
const pop=await pg.evaluate(()=>{__bike.levelPop?.(6);return document.getElementById('lvUnlock').textContent});ok(/남산/.test(pop),'레벨 6 팝업에 남산이 열렸다고 나옴',pop);
console.log(bad?'틀린 것 '+bad:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
