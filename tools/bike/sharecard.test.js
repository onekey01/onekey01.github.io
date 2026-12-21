// 인증샷 시험 (2026-12-08): 라이딩 끝 화면에 사진+지도+기록 카드(1080×1350)가 뜨고, 달리는 중 사진을 찍어 두었고, 내려받기 이름이 날짜로 되는지
const p=require('/home/claude/t/node_modules/puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root='/home/claude/onekey01.github.io';const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8812);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const course=process.argv[2]||'namsan',D=+(process.argv[3]||900),VIEW=process.argv[4]||'chase'; /* VIEW=fp: 바이커 시선으로 달리다 끝낼 때(몸·펫이 사진에 다 나와야 함) */const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.setViewport({width:1280,height:800});const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='warning'||m.type()==='error')errs.push(m.text().slice(0,200))});
await pg.evaluateOnNewDocument((c,VIEW0)=>{window.__unlockAll=1;window.__day={f:1,warm:0};localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:c,test:true,view:VIEW0,avatarDone:true,bodyAsked:true,nick:'무무',look:{model:'m1',shirt:0x7a9c55,shorts:0x334455,rolled:true},pet:'cat-Korean',petLooks:{'cat-Korean':{type:'calico',base:14258237,pat:2236448,eye:4885208}}}));localStorage.setItem('bike2.profile',JSON.stringify({xp:5000,best:{},done:{},xpFix:1,items:{'pet:cat-Korean':300}}));},course,VIEW);
await pg.goto('http://localhost:8812/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await sleep(1500);
await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(1500);await pg.evaluate(()=>{const b=document.getElementById('dFwd');if(b&&b.offsetParent)b.click();});await sleep(2500);
await pg.waitForFunction(()=>{let n=0;__bike.pet?.obj.group.traverse(m=>{if(m.isMesh)n++});return n>0},{timeout:90000}); /* 펫 모델이 뜬 뒤에 사진 (늦게 떠 사진에서 빠졌음) */
await pg.evaluate((D)=>{const r=__bike.ride;r.d=D;r.moving=260;r.v=7;r.climb=84;r.kj=96;},D);await sleep(2500);
const shot=await pg.evaluate(()=>!!__bike.ride.photo);
const flash=await pg.evaluate(()=>{const B=__bike,r=B.renderer,cv=r.domElement,grab=()=>{const c=document.createElement('canvas');c.width=160;c.height=100;const x=c.getContext('2d');x.drawImage(cv,0,0,160,100);return x.getImageData(0,0,160,100).data;};
 const draw=()=>B.post?B.post.render():r.render(B.scene,B.camera);draw();const a=grab();B.takePhoto();const b=grab();let d=0;for(let i=0;i<a.length;i+=4)d+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);return d/(a.length/4)/3;});

const petIn=await pg.evaluate(()=>{const g=__bike.pet.obj.group,c=__bike.camera;let v=null;const oc=c.updateProjectionMatrix.bind(c);c.updateProjectionMatrix=function(){oc();if(!v){c.updateMatrixWorld();v=g.position.clone().project(c);}};__bike.ride.shotN=1;__bike.takePhoto();c.updateProjectionMatrix=oc;return v&&Math.abs(v.x)<0.8&&Math.abs(v.y)<0.9&&v.z<1&&g.visible;});
const st=VIEW==='fp'&&await pg.evaluate(()=>({fp:__bike.rider.avatar.fp,arms:(__bike.rider.avatar.fpArms||[]).length}));
await pg.evaluate(()=>__bike.endRide());await sleep(1500);
await pg.screenshot({path:'/tmp/card_modal.png'});
const src=await pg.evaluate(()=>document.getElementById('sumCard').src);fs.writeFileSync(`/tmp/card_${VIEW}.png`,Buffer.from(src.split(',')[1],'base64'));
let bad=0;const ok=(c,m,x='')=>{console.log(c?'맞음':'틀림',m,x);if(!c)bad++;};
ok(shot,'달리는 중에 사진을 찍어 둠');ok(flash<6,'사진 찍은 직후 화면이 평소 장면 그대로(사진 장면이 번쩍 보이지 않음 — 지지직.mp4)',`화소 차이 ${flash.toFixed(1)}`);ok(petIn,'펫이 사진 화면 안에 들어옴');
if(VIEW==='fp')ok(st.fp&&st.arms>0,'사진 찍은 뒤 바이커 시선으로 돌아옴(팔만 보임)',JSON.stringify(st));

const info=await pg.evaluate(()=>new Promise(r=>{const im=document.getElementById('sumCard');const f=()=>r({w:im.naturalWidth,h:im.naturalHeight,fn:im.dataset.fn,show:document.getElementById('mSummary').classList.contains('show')});im.complete?f():im.onload=f;}));
ok(info.show&&info.w===1080&&info.h===1350,'끝 화면에 인증샷 카드 1080×1350',JSON.stringify(info));
ok(/^무무라이딩_\d{8}_\d{4}\.png$/.test(info.fn),'내려받기 이름 = 무무라이딩_날짜_시각.png',info.fn);
const pe=errs.filter(e=>!/Failed to load|net::|ERR_|403/.test(e));ok(!pe.length,'오류 없음',pe.join(' | '));
console.log(bad?'틀린 것 있음':'모두 맞음');await b.close();srv.close();process.exit(bad?1:0);})();
