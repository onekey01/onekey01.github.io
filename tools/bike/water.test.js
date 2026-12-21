// 물 시험 (2026-12-14 강릉): 호수·바다 모양이 실제 자리에 깔리는지, 수면이 평평한지, 물 위·물가(shore m 안)에 나무·덤불이 하나도 없는지, 끝없는 바다판이 없어졌는지
// 사용: node water.test.js [코스=gangneung]
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8823);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m,x='')=>{console.log(c?'맞음':'틀림',m,x);if(!c)bad++;};const id=process.argv[2]||'gangneung';
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.setViewport({width:800,height:500});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.evaluateOnNewDocument((id)=>{window.__unlockAll=1;localStorage.setItem('bike2.cfg',JSON.stringify({quality:'high',courseId:id,avatarDone:true,bodyAsked:true,realWeather:false,introOff:true}));localStorage.setItem('bike2.profile',JSON.stringify({xp:100,best:{},done:{},xpFix:1,items:{}}));},id);
await pg.goto('http://localhost:8823/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:180000});await sleep(1500);
const r=await pg.evaluate(()=>{const W=window.__wet,P=__bike.world.path,xz=(lo,la)=>{const [x,z]=P.proj.fwd(lo,la);return [x*P.scale,z*P.scale];};
 const pts={lake:[128.904,37.796],lake2:[128.9005,37.7935],sea:[128.93,37.795],land:[128.892,37.800],beach_land:[128.9133,37.7996]};const o={};for(const k in pts){const [x,z]=xz(...pts[k]);o[k]={water:W.at(x,z),dist:+W.dist(x,z).toFixed(1)};}
 let trees=0,wet=0,big=0;__bike.scene.traverse(m=>{if(m.isInstancedMesh&&m.geometry.attributes.aKind){const M=new __bike.THREE.Matrix4();for(let i=0;i<m.count;i++){m.getMatrixAt(i,M);trees++;if(W.wet(M.elements[12],M.elements[14]))wet++;}}
  if(m.isMesh&&m.geometry.type==='PlaneGeometry'&&m.userData.flow&&m.geometry.parameters.width>5000)big++;});
 const flat=[];__bike.scene.traverse(m=>{if(m.isMesh&&m.userData.flow&&m.geometry.type==='ShapeGeometry'){m.updateMatrixWorld();const a=m.geometry.attributes.position,v=new __bike.THREE.Vector3();let lo=1e9,hi=-1e9;for(let i=0;i<a.count;i+=7){v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);lo=Math.min(lo,v.y);hi=Math.max(hi,v.y);}flat.push(+(hi-lo).toFixed(3));}});
 return {o,trees,wet,big,flat,cut:W.cut,shore:W.shore,lakes:W.lakes};});
console.log(JSON.stringify(r));
if(id==='gangneung'){ /* 자리 점검은 강릉 좌표 */
ok(r.lakes.length>=2,'호수·바다 모양이 들어감',JSON.stringify(r.lakes));
ok(r.o.lake.water&&r.o.lake2.water,'경포호 가운데는 물');ok(r.o.sea.water,'동해는 물');ok(!r.o.land.water&&!r.o.beach_land.water,'호수 서쪽 땅·호수와 바다 사이 땅은 물 아님',JSON.stringify(r.o));
ok(r.big===0,'끝없는 바다판 없음(바다는 해안선 모양대로)');}
ok(r.trees>500&&r.wet===0,`물 위·물가 ${r.shore} m 안 나무·덤불 0그루(전체 ${r.trees})`,'물가 '+r.wet);
ok(r.flat.length>=1&&r.flat.every(f=>f<0.01),'수면은 경사 없이 평평',JSON.stringify(r.flat));
console.log(bad?'틀린 것 있음':'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
