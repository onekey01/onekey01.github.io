// 상점 화면 점검 — 2026-12-08 다시 씀: 펫샵·아이템샵·인벤토리·펫 (무무 님 「상점을 팻샵과 아이템샵으로 분리」, 「상의, 하의 장갑, 신발, 헬멧, 고글 … 색상은 랜덤, 경험치로 색상 커스텀」)
// ① 전에 산 색 물건은 경험치로 돌아오고 자전거 헬멧은 그대로 씀 ② 펫에서 Lv3 선물 ③ 펫샵에서 둘째 동물은 300 ④ 아이템샵: 파는 것만, 입어 보기 → 사기 → 무작위 색으로 바로 입음
// ⑤ 인벤토리: 가진 것만, 갈아입기, 색표에서 골라 50 에 색 바꾸기 ⑥ 다시 켜도 그대로
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8785);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x)=>{console.log(c?'맞음':'틀림!',m,x!==undefined?JSON.stringify(x):'');if(!c)bad++;};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.setViewport({width:1280,height:800});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{window.__recTest=true;if(!localStorage.getItem('bike2.cfg')){localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'coast',avatarDone:true,bodyAsked:true,bike:'red',look:{model:'m1',shirt:0x7a9c55,shorts:0x334455,rolled:true,helmet:'road',helmetColor:0xd8343a}}));localStorage.setItem('bike2.profile',JSON.stringify({xp:1100,best:{},done:{},xpFix:1,items:{'shirt:d64545':50,'helmet:road':200,'hcolor:d8343a':50,'bike:red':50}}));}});
const load=async()=>{await pg.goto('http://localhost:8785/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.waitForFunction(()=>!!__bike.rider.avatar,{timeout:60000});await sleep(1200);};
await load();
const W=()=>pg.evaluate(()=>+document.getElementById('shWallet').textContent.replace(/\D/g,''));
const tap=async(id)=>{await pg.click(`.sitem[data-id="${id}"]`);await sleep(600);};const open=async(btn)=>{await pg.click('#'+btn);await sleep(1000);};const close=async()=>{await pg.click('#shClose');await sleep(600);};
const look=()=>pg.evaluate(()=>({gear:__bike.cfg.look.gear,colors:__bike.cfg.look.colors||{},helmet:__bike.rider.avatar.helmets.road.visible,shirtNow:__bike.rider.avatar.outfit.shirt[0].color.getHex()}));
// ① 돌려받기: 1100 - 자전거 헬멧 200 = 900 (색 물건 150 은 돌아옴), 자전거 헬멧은 그대로 씀
await open('btnInv');ok(await W()===900,'전에 산 색 물건(티셔츠·헬멧 색·자전거 색) 값은 돌아오고 자전거 헬멧 값만 남음: 900',await W());
let L=await look();ok(L.helmet,'전에 쓰던 자전거 헬멧을 그대로 씀');
ok(await pg.evaluate(()=>[...document.querySelectorAll('#shBody h3')].map(h=>h.textContent.split(' ')[1]).join(',')==='헬멧,고글,상의,장갑,하의,신발,자전거'),'인벤토리 칸 순서: 헬멧·고글·상의·장갑·하의·신발·자전거',await pg.evaluate(()=>[...document.querySelectorAll('#shBody h3')].map(h=>h.textContent)));
await close();
// ② 펫: Lv3 선물
ok(await pg.evaluate(()=>document.getElementById('btnPets').classList.contains('gift')),'펫 단추에 선물 표시');
await open('btnPets');await tap('buy:cat-Korean');ok(/선물로 받기/.test(await pg.evaluate(()=>document.getElementById('shBuy').textContent)),'펫에서 고양이를 누르면 「선물로 받기」');
await pg.click('#shBuy');await sleep(600);await pg.type('#shPetName','무무');await sleep(400);
ok(await W()===900&&await pg.evaluate(()=>__bike.cfg.pet==='cat-Korean'&&__bike.cfg.petNames['cat-Korean']==='무무'),'선물이라 경험치 그대로, 고양이 「무무」와 함께');await close();
// ③ 펫샵: 둘째는 300
await open('btnPetShop');ok(await pg.evaluate(()=>!document.querySelector('.sitem[data-id="pet:cat-Korean"]')),'펫샵에는 데려올 품종만(내 동물 없음)');
await tap('buy:dog-Corgi');ok(/300 경험치로 데려오기/.test(await pg.evaluate(()=>document.getElementById('shBuy').textContent)),'펫샵 강아지는 300');await close();
// ④ 아이템샵
await open('btnItemShop');
ok(await pg.evaluate(()=>!document.querySelector('.sitem[data-id="top:tee"]')&&!!document.querySelector('.sitem[data-id="top:jersey"]')&&!document.querySelector('.sitem[data-id="bike:bamboo"]')),'아이템샵에는 파는 것만(반팔 티·대나무 자전거 같은 기본은 없음)');
await tap('top:jersey');ok(await pg.evaluate(()=>document.getElementById('shBuy').textContent==='150 경험치로 사기'&&!document.getElementById('shBuy').disabled),'사이클 저지를 누르면 입어 보기 + 「150 경험치로 사기」');
await pg.click('#shBuy');await sleep(700);L=await look();
ok(await W()===750&&L.gear.top==='jersey'&&L.colors['top:jersey']!==undefined&&L.shirtNow===L.colors['top:jersey'],'사면 750 남고 바로 입음, 색은 무작위로 정해짐',L);
const jc=L.colors['top:jersey'];await tap('helmet:road');ok(/인벤토리/.test(await pg.evaluate(()=>document.getElementById('toast')?.textContent||'')),'가진 자전거 헬멧을 누르면 「인벤토리에서 입어요」');await close();
// ⑤ 인벤토리: 갈아입기 · 색 바꾸기
await open('btnInv');await tap('top:tee');L=await look();ok(L.gear.top==='tee'&&L.shirtNow===0x7a9c55,'인벤토리에서 반팔 티로 갈아입음(처음 받은 색)');
const n=await pg.evaluate(()=>document.querySelectorAll('.pal[data-gid="top:tee"] .sw').length);ok(n===16,'입은 반팔 티 아래 색표 16색이 나옴: '+n);
await pg.click('.pal[data-gid="top:tee"] .sw[data-paint="'+0x2f6fe0+'"]');await sleep(500);
ok(await pg.evaluate(()=>/50 경험치로 색 바꾸기/.test(document.getElementById('shBuy').textContent)&&__bike.cfg.look.colors?.['top:tee']===undefined),'색을 고르면 미리 보기 + 「50 경험치로 색 바꾸기」(아직 안 바뀜)');
await pg.click('#shBuy');await sleep(700);L=await look();
ok(await W()===700&&L.colors['top:tee']===0x2f6fe0&&L.shirtNow===0x2f6fe0,'50 을 내면 반팔 티가 파랑으로, 700 남음',L);
await close();
// ⑥ 다시 켜도 그대로
await load();const re=await pg.evaluate(()=>({w:document.getElementById('mNext').textContent,top:__bike.cfg.look.gear.top,tee:__bike.cfg.look.colors['top:tee'],jer:__bike.cfg.look.colors['top:jersey']}));
ok(/700/.test(re.w)&&re.top==='tee'&&re.tee===0x2f6fe0&&re.jer===jc,'다시 켜도 남은 경험치 700, 입은 것·색이 그대로',re);
console.log(bad?'실패 '+bad:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
