// 애완동물 발이 길바닥에 붙어 있는지 (2026-12-07 무무 님: 「발바닥과 지면이 맞지 않아 도로 속으로 잠수 했다가 올라왔다가」)
// 남산에서 가장 가파른 오르막 둘·내리막 둘·평지 하나를 골라, 뒤에서 보기·바이커 시선 × 느림·빠름으로 달리며 2초 동안
// 가장 낮은 발끝 뼈의 높이 − 그 자리 길 높이를 잼. 통과: 땅속으로 4 cm 넘게 안 들어가고, 가장 낮은 발이 평균 6 cm 넘게 뜨지 않음.
// 「전」 = 고치기 전 방식(자전거 자리 높이를 그대로 씀)이었다면 났을 차이 — 같은 자리에서 함께 셈.
const p=require('puppeteer-core'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..');const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d);});}).listen(8786);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:800,height:500});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
const pets=(process.argv[2]||'cat-Korean,dog-Retriever').split(',');
await pg.evaluateOnNewDocument(()=>{localStorage.setItem('bike2.cfg',JSON.stringify({quality:'low',courseId:'namsan',test:true,avatarDone:true,bodyAsked:true,realWeather:false}));});
await pg.goto('http://localhost:8786/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.evaluate(()=>document.getElementById('btnRide').click());await sleep(2000);
const spots=await pg.evaluate(()=>{const P=__bike.world.path,V=__bike.THREE.Vector3,a=new V(),c=new V(),L=[];for(let d=60;d<P.length-60;d+=15){P.at(d,a);P.at(d+6,c);L.push([d,(c.y-a.y)/6]);}L.sort((x,y)=>x[1]-y[1]);const flat=L.slice().sort((x,y)=>Math.abs(x[1])-Math.abs(y[1]))[0];return [L[L.length-1],L[L.length-8],L[0],L[7],flat].map(x=>[x[0],+(x[1]*100).toFixed(1)]);});
let bad=0;
for(const id of pets){await pg.evaluate((id)=>{__bike.cfg.pet=id;__bike.applyPet(id)},id);await sleep(6000);
 for(const view of ['chase','fp'])for(const v of [2.5,7])for(const [d,gr] of spots){
  await pg.evaluate((view,v,d)=>{__bike.cfg.view=view;__bike.ride.d=d;clearInterval(window.__pin);window.__pin=setInterval(()=>{__bike.ride.v=v},20);__bike.ride.v=v},view,v,d);await sleep(500);
  const S=[];for(let i=0;i<20;i++){S.push(await pg.evaluate(()=>{const T=__bike.THREE,P=__bike.world.path,g=__bike.pet.obj.group,q=new T.Vector3(),w=new T.Vector3();let low=null;g.traverse(o=>{if(o.isBone&&/claw|foot/i.test(o.name)){o.getWorldPosition(w);if(!low||w.y<low.y)low=w.clone();}});if(!low)return null;
    let best=1e9,gy=0;for(let s=__bike.ride.d-3;s<__bike.ride.d+6;s+=0.05){P.at(s,q);const e=(q.x-low.x)**2+(q.z-low.z)**2;if(e<best){best=e;gy=q.y+0.12;}}
    return [low.y-gy,(__bike.rider.root.position.y-g.position.y),__bike.pet.obj.gait];}));await sleep(100);}
  const ok=S.filter(Boolean);if(!ok.length){console.log('발 뼈를 못 찾음',id);bad++;continue;}
  const gap=ok.map(x=>x[0]),mn=Math.min(...gap),av=gap.reduce((a,c)=>a+c,0)/gap.length,was=Math.max(...ok.map(x=>Math.abs(x[1])));const pass=mn>=-0.04&&av<=0.06;if(!pass)bad++;
  console.log(`${pass?'맞음':'틀림'} ${id} ${view==='fp'?'바이커 시선':'뒤에서 보기'} ${(v*3.6).toFixed(0)}km/h ${d}m(기울기 ${gr}%): 가장 낮은 발 ${(mn*100).toFixed(1)}~${(Math.max(...gap)*100).toFixed(1)} cm, 평균 ${(av*100).toFixed(1)} / 전 방식이었다면 ${(was*100).toFixed(0)} cm 어긋남`);}}
console.log(bad?`틀림 ${bad}건`:'모두 맞음','errors',errs);await b.close();srv.close();process.exit(bad?1:0);})();
