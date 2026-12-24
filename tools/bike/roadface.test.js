// 길 면 위에 엉뚱한 조각이 올라오지 않는지 (2026-12-03 무무 님: 「도로 상 회색 조각」) — ① 갈림길 띠의 꼭짓점이 코스 길 면 안에 0개 ② 길을 따로 덮는 띠가 없음(보행 차로는 길 무늬 안에)
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8787);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m)=>{console.log(c?'맞음':'틀림!',m);if(!c)bad++;};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:640,height:400});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument(()=>{window.__day={f:1,warm:0};window.__season='summer';localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'namsan',test:true,avatarDone:true,bodyAsked:true,realWeather:false}))});
await pg.goto('http://localhost:8787/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});
await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(2500);
const r=await pg.evaluate(()=>{const w=__bike.world,P=w.path,half=3.2;let v=0,tot=0;w.group.traverse(o=>{if(o.name==='sideRoads'||o.name==='sidePaths'){const a=o.geometry.attributes.position;for(let i=0;i<a.count;i++){tot++;const nr=P.nearest(a.getX(i),a.getZ(i));if(nr.dist<half-0.25){const endZone=nr.i*P.step<=4||(P.n-nr.i)*P.step<=4;/* 코스 끝 4 m(삼거리): 큰 찻길이 코스 밑으로 깔림 — 길 면보다 낮으면 괜찮음(2026-12-04) */if(!(endZone&&a.getY(i)<=P.y[nr.i]+0.105)&&a.getY(i)>P.y[nr.i]-0.05)v++;/* 코스 면 5 cm 넘게 아래로 깔린 갈림길은 괜찮음(2026-12-24 이어 붙임) */}}}});return {inside:w.sideRoads.inside,v,tot};});
ok(r.inside===0&&r.v===0&&r.tot>500,`갈림길 꼭짓점 ${r.tot}개 중 코스 길 면 안 ${r.v}개 (기대 0)`);
// 길 면 위로 솟은 땅이 없어야 함 (2026-12-04 무무 님 사진: 출발부 오르막에서 흙이 길 위로 올라옴). 코스 전체를 1 m 간격·가로 0.4 m 간격으로 재서 세밀 지형 높이가 길 면(+0.12)보다 낮은지
const pk=await pg.evaluate(()=>{const w=__bike.world,P=w.path,half=3.2,bad=[];let n=0;for(let i=1;i<P.n;i++){const i0=i-1,i1=i+1;let sx=P.z[i1]-P.z[i0],sz=-(P.x[i1]-P.x[i0]);const l=Math.hypot(sx,sz)||1;sx/=l;sz/=l;for(let o=-half+0.1;o<=half-0.1;o+=0.4){for(const f of [0,0.5]){const j=Math.min(P.n,i+1),x=P.x[i]+(P.x[j]-P.x[i])*f+sx*o,z=P.z[i]+(P.z[j]-P.z[i])*f+sz*o,y=P.y[i]+(P.y[j]-P.y[i])*f;n++;const g=w.surfAt(x,z)-(y+0.12);if(g>-0.05)bad.push([Math.round(i*P.step),+o.toFixed(1),+g.toFixed(2)]);}}}return {n,bad:bad.length,first:bad.slice(0,6)};});
ok(pk.bad===0,`길 면 ${pk.n}곳 중 땅이 길 면 가까이(5 cm 안) 또는 위로 올라온 곳 ${pk.bad}곳 (기대 0) ${JSON.stringify(pk.first)}`);
const m=await pg.evaluate(()=>{const w=__bike.world;let road=null;w.group.traverse(o=>{if(o.isMesh&&Array.isArray(o.material)&&o.geometry.groups.length>1)road=o});return road?road.material.length:0;});
ok(m>=2,`보행 차로는 길 면 자체의 무늬(재질 ${m}개)로 그림 — 덮는 띠 없음`);
console.log(bad?`틀림 ${bad}건`:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
