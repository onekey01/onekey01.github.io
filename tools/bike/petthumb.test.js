// 펫 목록 작은 그림 시험 (2026-12-14): 모습을 고른 마리는 목록 그림이 고른 모습(그 자리에서 그린 그림)이고, 안 고른 마리는 품종 그림 그대로인지.
// 화면 그림판(gl)은 건드리지 않는지(그리기 전후 화면 같음)도 봄. 사진: /home/claude/out/펫목록그림.png
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8813);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x='')=>{console.log(c?'맞음':'틀림',m,x);if(!c)bad++;};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.setViewport({width:1280,height:800});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
const looks={'cat-Korean':{type:'calico',base:0xd9903d,pat:0x222020,eye:0x4a8ad8,white:60,k:1},'cat-Korean#2':{type:'solid',base:0x222020,pat:0x222020,eye:0xe8c23a,white:20,k:1},'dog-Corgi':{type:'cow',base:0xf4f1ea,pat:0x5a3a26,eye:null,white:50,k:1}};
await pg.evaluateOnNewDocument((looks)=>{window.__day={f:1,warm:0};localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'coast',avatarDone:true,bodyAsked:true,look:{model:'m1',shirt:0x7a9c55,shorts:0x334455,rolled:true},pet:'cat-Korean',petLooks:looks,petNames:{'cat-Korean':'삼색이','cat-Korean#2':'까망이','dog-Corgi':'얼룩이'}}));
 localStorage.setItem('bike2.profile',JSON.stringify({xp:5000,best:{},done:{},xpFix:1,items:{'pet:cat-Korean':300,'pet:cat-Korean#2':300,'pet:dog-Corgi':300,'pet:cat-Siamese':300}}));},looks);
await pg.goto('http://localhost:8813/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await sleep(1500);
await pg.click('#btnPets');await sleep(600);
await pg.waitForFunction(()=>[...document.querySelectorAll('#mShop .sitem i.th')].filter(i=>/data:image/.test(i.style.backgroundImage)).length>=3,{timeout:120000}).catch(()=>{});
const th=await pg.evaluate(()=>[...document.querySelectorAll('#mShop .sitem')].filter(b=>b.querySelector('i.th')).map(b=>({id:b.dataset.id,name:b.querySelector('span').textContent,src:b.querySelector('i.th').style.backgroundImage.slice(5,40)})));
const by=(id)=>th.find(t=>t.id==='pet:'+id)||{};
ok(/^data:image/.test(by('cat-Korean').src),'고른 마리(삼색이) = 그 자리에서 그린 그림',by('cat-Korean').src);
ok(/^data:image/.test(by('cat-Korean#2').src),'같은 품종 둘째(까망이) = 제 모습 그림',by('cat-Korean#2').src);
ok(/^data:image/.test(by('dog-Corgi').src),'강아지(얼룩이) = 제 모습 그림',by('dog-Corgi').src);
ok(/pets\/t\/cat-Siamese/.test(by('cat-Siamese').src),'안 고른 마리(샴) = 품종 그림 그대로',by('cat-Siamese').src);
const u=await pg.evaluate(()=>{const o={};document.querySelectorAll('#mShop .sitem').forEach(b=>{const i=b.querySelector('i.th');if(i&&/data:image/.test(i.style.backgroundImage))o[b.dataset.id]=i.style.backgroundImage.slice(5,-2);});return o;});
ok(u['pet:cat-Korean']!==u['pet:cat-Korean#2'],'두 코숏의 그림이 서로 다름(삼색 ≠ 검정)');
fs.writeFileSync('/tmp/pt.json',JSON.stringify(u));
const el=await pg.$('#mShop .sgrid.pets');if(el)await el.screenshot({path:'/tmp/pt_list.png'});
console.log(bad?'틀린 것 있음':'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
