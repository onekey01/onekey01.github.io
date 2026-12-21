// 상점에서 캐릭터를 끌어 돌려도 상점이 닫히지 않고(화면 멈춤 없음), 바깥을 그냥 누르면 상점이 제대로 닫혀 홈 화면이 돌아옴
// (2026-12-08 무무 님 「상점 이용 중 케릭터를 돌려보면 그대로 멈춰서 조작이 되지 않는 문제」)
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8798);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x)=>{if(!c)bad++;console.log(c?'맞음':'틀림',m,x!==undefined?JSON.stringify(x):'');};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.setViewport({width:1280,height:800});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'coast',avatarDone:true,bodyAsked:true,realWeather:false}));localStorage.setItem('bike2.profile',JSON.stringify({xp:500,best:{},done:{},xpFix:1}));});
await pg.goto('http://localhost:8798/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
const open=()=>pg.evaluate(()=>document.getElementById('mShop').classList.contains('show')),av=()=>pg.evaluate(()=>document.body.classList.contains('av'));
await pg.click('#btnItemShop');await sleep(1200);ok(await open(),'상점 열림');
await pg.mouse.move(300,400);await pg.mouse.down();for(let i=0;i<10;i++){await pg.mouse.move(300+i*20,400);await sleep(30);}await pg.mouse.up();await sleep(600);
ok(await open()&&await av(),'캐릭터를 끌어 돌린 뒤에도 상점이 열려 있음');
await pg.mouse.click(300,400);await sleep(800);
ok(!(await open())&&!(await av())&&await pg.evaluate(()=>getComputedStyle(document.getElementById('homeBar')).display!=='none'),'바깥을 그냥 누르면 상점이 닫히고 홈 단추가 다시 보임');
console.log(bad?'틀린 것 '+bad:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
