// 페달 방향 점검: 시험모드로 달리면서 오른쪽 페달이 「위에 있을 때 앞으로」 움직이는지 잼 (앞 = 자전거 +z)
const p=require('puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root='/home/claude/onekey01.github.io';const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8778);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',protocolTimeout:600000,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});
await pg.evaluateOnNewDocument(()=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'coast',test:true,testMode:'steady',view:'chase',level:6}))});
await pg.goto('http://localhost:8778/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
await pg.evaluate(()=>__bike.setPage('course'));await pg.click('#btnRide');await sleep(1500);
const r=await pg.evaluate(()=>new Promise(res=>{const R=__bike.rider,out=[];let prev=null,n=0;const f=()=>{R.root.updateWorldMatrix(true,true);const ped=R.pedals[0];const w=ped.getWorldPosition(ped.position.clone());const l=R.root.worldToLocal(w);
 if(prev&&l.y>0.266+0.12)out.push(Math.sign(l.z-prev.z));prev=l;if(++n<400)requestAnimationFrame(f);else res(out);};requestAnimationFrame(f);}));
const fwd=r.filter(x=>x>0).length;console.log(`페달이 위에 있을 때: 앞으로 ${fwd}번 / 뒤로 ${r.length-fwd}번 →`,fwd>r.length*0.9&&r.length>5?'통과(앞으로 밟음)':'실패(거꾸로)');
await b.close();srv.close();process.exit(fwd>r.length*0.9&&r.length>5?0:1);})();
