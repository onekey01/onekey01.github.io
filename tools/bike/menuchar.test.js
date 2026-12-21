// 홈 화면 캐릭터 자리 점검 (2026-11-28): 쉼터 광장에 선 캐릭터가 메뉴(위 단추·프로필·아래 단추 줄·라이딩 가기)에 가려지지 않고, 너무 작지도 않은지 화면 크기별로 확인
// 사용: node tools/bike/menuchar.test.js   (화면 사진: /home/claude/t/mc_<크기>.png)
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8779);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sizes=[[800,500],[915,412],[1024,600],[1280,800],[1366,1024],[1472,920],[1920,1200],[2000,1200]];
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:1280,height:800});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'coast',avatarDone:true,bodyAsked:true}))});
await pg.goto('http://localhost:8779/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.waitForFunction(()=>!!__bike.rider.avatar,{timeout:60000});
let bad=0;
for(const [w,h] of sizes){await pg.setViewport({width:w,height:h});await sleep(1500);
 const r=await pg.evaluate(()=>{const a=__bike.rider.avatar,cam=__bike.camera,W=innerWidth,H=innerHeight;cam.updateMatrixWorld();
  const pr=(v)=>{const q=v.clone().project(cam);return [(q.x+1)/2*W,(1-q.y)/2*H]};
  const foot=a.box.getWorldPosition(a.box.position.clone()),head=a.B.J_Bip_C_Head.getWorldPosition(a.box.position.clone());const top=head.clone();top.y+=0.22;foot.y-=0.02;
  const [fx,fy]=pr(foot),[tx,ty]=pr(top),ph=fy-ty,hw=ph*0.17,box={l:Math.min(fx,tx)-hw,r:Math.max(fx,tx)+hw,t:ty,b:fy};
  const hit=[];for(const sel of ['#brand button','#brand h1','#me','#homeBar button','#go button']){for(const e of document.querySelectorAll(sel)){const R=e.getBoundingClientRect();if(!R.width||R.right<0||R.left>W)continue;
   if(R.left<box.r&&R.right>box.l&&R.top<box.b-ph*0.02&&R.bottom>box.t+ph*0.02){hit.push(sel);break;}}}
  return {box:Object.values(box).map(Math.round),frac:+(ph/H).toFixed(3),hit}});
 const small=r.frac<0.36;if(r.hit.length||small)bad++;
 await pg.screenshot({path:`/home/claude/t/mc_${w}x${h}.png`});
 console.log(`${w}x${h}`,r.hit.length?'가려짐: '+r.hit.join(', '):small?'너무 작음':'통과',`캐릭터 높이 = 화면의 ${(r.frac*100).toFixed(0)}%`,'상자',r.box.join(','));}
console.log(bad?'실패 '+bad:'모두 통과','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
