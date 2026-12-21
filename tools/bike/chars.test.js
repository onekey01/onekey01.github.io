// 캐릭터 고정·추가 (2026-12-08 무무 님: 처음 만든 캐릭터 고정, Lv10·Lv20 에 하나씩 추가 — 최대 3, 산 물건은 같이 씀)
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8800);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x)=>{if(!c)bad++;console.log(c?'맞음':'틀림',m,x!==undefined?JSON.stringify(x):'');};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const errs=[];
const open=async(cfg,xp)=>{const pg=await b.newPage();await pg.setViewport({width:1280,height:800});pg.on('pageerror',e=>errs.push(e.message));
 await pg.evaluateOnNewDocument((cfg,xp)=>{if(!sessionStorage.getItem('s')){sessionStorage.setItem('s',1);localStorage.clear();localStorage.setItem('bike2.cfg',JSON.stringify(cfg));localStorage.setItem('bike2.profile',JSON.stringify({xp,best:{},done:{},xpFix:1}));}},cfg,xp);
 await pg.goto('http://localhost:8800/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await sleep(1200);return pg;};
const slots=(pg)=>pg.evaluate(()=>[...document.querySelectorAll('#chList .chslot')].map(e=>e.innerText.replace(/\n/g,' / ')));
// ① 전부터 쓰던 계정(레벨 3): 지금 모습이 1번 캐릭터로 고정, 2·3번은 잠김, 고치는 길 없음
let pg=await open({quality:'low',courseId:'coast',avatarDone:true,bodyAsked:true,nick:'무무',look:{model:'m1',hair:0x222222,shirt:0x7a9c55,shorts:0x334455,rolled:true}},80);
await pg.click('#btnAvatarHome');await sleep(600);let s=await slots(pg);
ok(s.length===3&&/무무/.test(s[0])&&/지금 타는 중/.test(s[0])&&/레벨 10/.test(s[1])&&/레벨 20/.test(s[2]),'레벨 3: 1번 캐릭터(무무, 타는 중) + 2번 Lv10·3번 Lv20 잠김',s);
ok(await pg.evaluate(()=>!document.getElementById('mAvatar').classList.contains('show')&&!document.querySelector('#chList .add')),'캐릭터 모습을 고치는 창은 열리지 않음');
await pg.close();
// ② 레벨 10: 새 캐릭터 만들기 → 확인 → 2번으로 바로 탐, 1번으로 돌아가기
pg=await open({quality:'low',courseId:'coast',avatarDone:true,bodyAsked:true,nick:'무무',look:{model:'m1',hair:0x222222,shirt:0x7a9c55,shorts:0x334455,rolled:true}},1305);
await pg.click('#btnAvatarHome');await sleep(600);s=await slots(pg);ok(/새 캐릭터 만들기/.test(s[1])&&/레벨 20/.test(s[2]),'레벨 10: 2번 칸에 「새 캐릭터 만들기」',s);
await pg.click('#chList .add');await sleep(1200);
ok(await pg.evaluate(()=>document.getElementById('mAvatar').classList.contains('show')&&/새 캐릭터/.test(document.getElementById('avTitle').textContent)&&document.getElementById('avCancel').style.display!=='none'),'만들기 창이 「새 캐릭터 만들기」로 열림(취소 가능)');
await pg.type('#avNick','둘째');await pg.click('#avSave');await sleep(500);
ok(await pg.evaluate(()=>document.getElementById('mOk').classList.contains('show')&&/바꿀 수 없어요/.test(document.getElementById('okText').textContent)),'저장 전에 「나중에 바꿀 수 없어요」 확인');
await pg.click('#okNo');await sleep(400);ok(await pg.evaluate(()=>document.getElementById('mAvatar').classList.contains('show')&&!(__bike.cfg.chars||[])[1]),'「다시 볼게요」면 만들기 창으로 돌아가고 아직 안 만들어짐');
await pg.click('#avSave');await sleep(400);await pg.click('#okYes');await sleep(1200);
let c=await pg.evaluate(()=>({n:__bike.cfg.chars.length,cur:__bike.cfg.char,nick:__bike.cfg.nick,first:__bike.cfg.chars[0].nick,shirt0:__bike.cfg.chars[0].look.shirt}));
ok(c.n===2&&c.cur===1&&c.nick==='둘째'&&c.first==='무무'&&c.shirt0===0x7a9c55,'2번 캐릭터 「둘째」가 생기고 지금 그 캐릭터로 탐(1번은 그대로)',c);
await pg.click('#btnAvatarHome');await sleep(600);await pg.evaluate(()=>document.querySelector('#chList .chslot[data-i="0"]').click());await sleep(800);
c=await pg.evaluate(()=>({cur:__bike.cfg.char,nick:__bike.cfg.nick,shirt:__bike.cfg.look.shirt}));ok(c.cur===0&&c.nick==='무무'&&c.shirt===0x7a9c55,'1번을 누르면 「무무」로 돌아감(입은 옷도 그대로)',c);
s=await slots(pg);ok(/잠김|레벨 20/.test(s[2]),'3번 칸은 아직 레벨 20 잠김',s);
await pg.close();
// ③ 첫 로그인: 건너뛰기 없이 만들고 확인
pg=await open({quality:'low',courseId:'coast',bodyAsked:true},0);
await pg.evaluate(()=>__bike.openAvatar(true));await sleep(1200);
ok(await pg.evaluate(()=>document.getElementById('avCancel').style.display==='none'&&/내 캐릭터 만들기/.test(document.getElementById('avTitle').textContent)),'첫 캐릭터 만들기에는 건너뛰기(취소)가 없음');
await pg.type('#avNick','처음');await pg.click('#avSave');await sleep(400);await pg.click('#okYes');await sleep(1000);
c=await pg.evaluate(()=>({done:__bike.cfg.avatarDone,n:(__bike.cfg.chars||[]).length,nick:__bike.cfg.chars?.[0]?.nick}));ok(c.done&&c.n===1&&c.nick==='처음','첫 캐릭터 「처음」이 1번으로 고정',c);
console.log(bad?'틀린 것 '+bad:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
