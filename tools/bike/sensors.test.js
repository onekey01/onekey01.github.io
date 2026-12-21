// 센서 연결 화면 점검 (2026-11-29, 센서가 오기 전 준비): 가짜 센서로 「앱 길」과 「웹 길」을 둘 다 돌려 본다
//  - 앱 길: 설치한 앱 안에서 쓰는 BluetoothLe 부품을 흉내 (window.Capacitor.Plugins.BluetoothLe)
//  - 웹 길: 크롬의 navigator.bluetooth 를 흉내
// 사용: node tools/bike/sensors.test.js   (사진: /home/claude/t/sensor_*.png)
// 한계: 진짜 센서·진짜 태블릿의 블루투스 동작(검색 목록, 권한 창, 거리)은 여기서 확인되지 않는다
const p=require('/home/claude/t/node_modules/puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const root=path.resolve(__dirname,'../..');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json'};
const srv=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});r.end(d);});}).listen(8787);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m)=>{console.log(c?'맞음':'틀림!',m);if(!c)bad++;};
const CFG={quality:'high',courseId:'coast',avatarDone:true,bodyAsked:true,test:false,look:{model:'m1',shirt:0x7a9c55,shorts:0x334455,rolled:true}};
const SVC={cad:'00001816-0000-1000-8000-00805f9b34fb',cadCh:'00002a5b-0000-1000-8000-00805f9b34fb',hr:'0000180d-0000-1000-8000-00805f9b34fb',hrCh:'00002a37-0000-1000-8000-00805f9b34fb'};
// 가짜 기기: AA:01 케이던스 센서 / BB:02 심박계 / CC:03 관계없는 기기(이어폰)
const seed=(cfg)=>{if(!localStorage.getItem('bike2.cfg'))localStorage.setItem('bike2.cfg',JSON.stringify(cfg));};
const appMock=(S)=>{const st=window.__ble={calls:[],ls:{},next:null,cancel:false,off:false,has:{'AA:01':[S.cad],'BB:02':[S.hr],'CC:03':[]}};
 const P={initialize:async(o)=>{st.calls.push(['initialize',o]);},isEnabled:async()=>({value:true}),requestEnable:async()=>{},
  requestDevice:async(o)=>{st.calls.push(['requestDevice',o]);if(st.cancel)throw new Error('requestDevice cancelled.');return st.next;},
  addListener:async(k,cb)=>{st.ls[k]=cb;return{remove:async()=>{delete st.ls[k];}};},
  connect:async(o)=>{st.calls.push(['connect',o.deviceId]);if(st.off)throw new Error('Connection timeout.');},
  startNotifications:async(o)=>{if(!st.has[o.deviceId].includes(o.service))throw new Error('Service not found.');st.calls.push(['start',o.deviceId]);},
  read:async()=>({value:'57'}),disconnect:async(o)=>{st.calls.push(['disconnect',o.deviceId]);}};
 window.Capacitor={isNativePlatform:()=>true,Plugins:{BluetoothLe:P}};};
const webMock=(S)=>{const st=window.__web={calls:[],next:null,devs:{}};
 const mk=(id,name,svcs)=>{const ls={},chs={};const dev={id,name,addEventListener:(t,cb)=>{ls[t]=cb;},drop:()=>ls.gattserverdisconnected&&ls.gattserverdisconnected(),emit:(dv)=>Object.values(chs).forEach(c=>c.cb&&c.cb({target:{value:dv}})),
   gatt:{connect:async()=>({getPrimaryService:async(u)=>{if(u==='0000180f-0000-1000-8000-00805f9b34fb')return{getCharacteristic:async()=>({readValue:async()=>new DataView(Uint8Array.from([64]).buffer)})};if(!svcs.includes(u))throw new Error('no service');
     return{getCharacteristic:async(c)=>(chs[c]={addEventListener:(t,cb)=>{chs[c].cb=cb;},removeEventListener:()=>{},startNotifications:async()=>{}})};}}),disconnect:()=>{}}};st.devs[id]=dev;return dev;};
 mk('w-cad','가짜 케이던스',[S.cad]);mk('w-hr','가짜 심박계',[S.hr]);
 Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:async(o)=>{st.calls.push(o);if(!st.next){const e=new Error('cancel');e.name='NotFoundError';throw e;}return st.devs[st.next];}}});};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const open=async(mock)=>{const pg=await b.newPage();await pg.evaluateOnNewDocument(()=>{window.__unlockAll=1});await pg.setViewport({width:1280,height:800});pg.errs=[];pg.on('pageerror',e=>pg.errs.push(e.message));
 await pg.evaluateOnNewDocument(seed,CFG);if(mock)await pg.evaluateOnNewDocument(mock,SVC);
 pg.load=async()=>{await pg.goto('http://localhost:8787/'+(process.env.APP||'bike')+'/');await pg.waitForFunction(()=>!document.getElementById('loading'),{timeout:120000});await pg.waitForFunction(()=>!!__bike.rider.avatar,{timeout:60000});await sleep(1200);};
 await pg.load();return pg;};
const bt=(pg)=>pg.evaluate(()=>({s:{...__bike.BT.sensor},h:{...__bike.BT.hr},cad:document.getElementById('dgCad').textContent,hr:document.getElementById('dgHr').textContent,chipS:document.getElementById('txtSensor').textContent,chipH:document.getElementById('txtHr').textContent,
  tip:document.getElementById('dgTip').textContent,toast:document.getElementById('toast').textContent,saved:JSON.parse(localStorage.getItem('bike2.bt')||'{}'),shown:document.getElementById('mSensor').classList.contains('show'),mode:document.querySelector('#dgSensor [data-f="mode"]').textContent,batt:document.querySelector('#dgSensor [data-f="batt"]').textContent}));

/* 시험 환경은 화면 그리기가 느려(초당 몇 장) 한 번 읽는 데 몇 초가 걸리기도 한다 → 신호는 계속 흘려보내고, 상태는 「될 때까지 기다림」으로 확인한다 */
const until=(pg,fn)=>pg.waitForFunction(fn,{timeout:30000}).then(()=>true,()=>false);
const appSpin=(pg,rpm)=>pg.evaluate((k,rpm)=>{const hx=(v)=>[v&255,(v>>8)&255].map(x=>x.toString(16).padStart(2,'0')).join('');clearInterval(window.__sp);window.__r??=10;window.__t??=0;if(!rpm)return;
  window.__sp=setInterval(()=>{__r=(__r+1)%65536;__t=(__t+Math.round(61440/rpm))%65536;__ble.ls[k]&&__ble.ls[k]({value:'02'+hx(__r)+hx(__t)});},150);},`notification|AA:01|${SVC.cad}|${SVC.cadCh}`,rpm);
const appBeat=(pg,bpm)=>pg.evaluate((k,bpm)=>{clearInterval(window.__hb);if(!bpm)return;window.__hb=setInterval(()=>{__ble.ls[k]&&__ble.ls[k]({value:'00 '+bpm.toString(16).padStart(2,'0')});},400);},`notification|BB:02|${SVC.hr}|${SVC.hrCh}`,bpm);
const showsNum=(pg,id,v,tol=1)=>pg.waitForFunction((id,v,tol)=>Math.abs(+document.getElementById(id).textContent-v)<=tol,{timeout:30000},id,v,tol).then(()=>true,()=>false);

/* ================= 앱 길 ================= */
let pg=await open(appMock);
let s=await bt(pg),calls=await pg.evaluate(()=>__ble.calls.map(c=>c[0]));
ok(s.chipS==='센서 없음'&&!calls.length,'[앱] 처음 켜면 「센서 없음」 — 연결을 누르기 전에는 블루투스를 건드리지 않음(권한 창이 불쑥 뜨지 않음)');
await pg.click('#status .chip');await sleep(600);s=await bt(pg);ok(s.shown&&/「연결」/.test(s.tip),'[앱] 왼쪽 아래 센서 표시를 누르면 센서 점검 화면이 열리고 안내가 보임');
await pg.screenshot({path:'/home/claude/t/sensor_1empty.png'});
// 케이던스 센서 연결
await pg.evaluate(()=>{__ble.next={deviceId:'AA:01',name:'가짜 케이던스'};});await pg.click('#dgSensor [data-act="connect"]');
let on=await until(pg,()=>__bike.BT.sensor.state==='on');const tip0=await until(pg,()=>/페달을 몇 바퀴/.test(document.getElementById('dgTip').textContent));
s=await bt(pg);const rq=await pg.evaluate(()=>__ble.calls.find(c=>c[0]==='requestDevice')[1]);
ok(on&&s.s.name==='가짜 케이던스'&&rq.services[0]===SVC.cad&&s.saved.sensor?.id==='AA:01','[앱] 케이던스 센서를 고르면 연결됨 · 케이던스 신호를 내는 기기만 목록에 나오게 요청 · 다음을 위해 기억');
ok(tip0,'[앱] 연결 직후 신호가 아직 없으면 「페달을 돌리면 숫자가 나와요」 안내');
// 90 회/분 신호를 계속 보냄
await appSpin(pg,90);let num=await showsNum(pg,'dgCad',90);s=await bt(pg);
ok(num&&s.mode==='페달 회전'&&s.batt==='87%'&&s.s.n>=3,`[앱] 90 회/분 신호 → 화면 ${s.cad} 회/분 · 신호 종류 「페달 회전」 · 배터리 87% · 받은 신호 ${s.s.n}개`);
// 심박계 연결
await pg.evaluate(()=>{__ble.next={deviceId:'BB:02',name:'가짜 심박계'};});await pg.click('#dgHrCard [data-act="connect"]');on=await until(pg,()=>__bike.BT.hr.state==='on');
await appBeat(pg,72);num=await showsNum(pg,'dgHr',72,0);s=await bt(pg);
ok(on&&num&&s.chipH==='가짜 심박계 연결됨','[앱] 심박계 연결 → 72 회/분 표시');
await pg.screenshot({path:'/home/claude/t/sensor_2on.png'});
// 끊김 → 스스로 다시 연결
const waiting=await pg.evaluate(()=>{__ble.ls['disconnected|AA:01']();return new Promise(r=>setTimeout(()=>r(__bike.BT.sensor.state+'/'+document.getElementById('txtSensor').textContent),150));});
on=await until(pg,()=>__bike.BT.sensor.state==='on');s=await bt(pg);
ok(/^wait\/끊김/.test(waiting)&&on&&s.s.drops===1,'[앱] 센서가 끊기면 「끊김 — 다시 연결 중」 → 스스로 다시 연결(끊긴 횟수 1)');
await appSpin(pg,60);num=await showsNum(pg,'dgCad',60,2);ok(num,'[앱] 다시 연결된 뒤에도 숫자가 들어옴 (60 회/분)');
// 고르는 창에서 취소
await pg.evaluate(()=>{__ble.cancel=true;});await pg.click('#dgHrCard [data-act="connect"]');await sleep(800);s=await bt(pg);
ok(s.h.state==='on'&&!/실패/.test(s.toast),'[앱] 고르는 창에서 취소하면 아무 일도 없음(연결 유지, 오류 알림 없음)');
// 「목록에 없어요」로 엉뚱한 기기를 고름
await pg.evaluate(()=>{__ble.cancel=false;__ble.next={deviceId:'CC:03',name:'이어폰'};});await pg.click('#dgHrCard [data-act="wide"]');
const why=await until(pg,()=>/심박 신호를 보내지 않아요/.test(document.getElementById('toast').textContent));s=await bt(pg);
const wide=await pg.evaluate(()=>__ble.calls.filter(c=>c[0]==='requestDevice').pop()[1]);
ok(!wide.services&&wide.optionalServices.includes(SVC.hr)&&why&&s.h.state==='','[앱] 「목록에 없어요」는 모든 기기를 보여 주고, 심박 신호가 없는 기기를 고르면 이유를 알려 줌');
// 문제 기록
await pg.evaluate(()=>{document.querySelector('#mSensor details').open=true;});
const logged=await until(pg,()=>{const t=document.getElementById('dgLog').textContent;return /앱 블루투스/.test(t)&&/케이던스 센서 연결됨: 가짜 케이던스/.test(t)&&/끊김/.test(t)&&/심박계 연결 실패/.test(t);});
ok(logged,'[앱] 문제 기록에 연결 방식·연결·끊김·실패가 시간과 함께 남음');
await pg.screenshot({path:'/home/claude/t/sensor_3log.png'});
// 주행: 센서 신호로 실제로 달려지는지
await appSpin(pg,85);await pg.evaluate(()=>{document.getElementById('mSensor').classList.remove('show');__bike.setPage('course');});await sleep(500);await pg.click('#btnRide');
const moved=await until(pg,()=>document.body.dataset.screen==='ride'&&__bike.ride.v>1&&__bike.ride.d>1);
s=await pg.evaluate(()=>({v:__bike.ride.v,cad:document.getElementById('vCad')?.textContent}));
ok(moved,`[앱] 주행 화면에서 센서 신호(85 회/분)만으로 달려짐 (속도 ${(s.v*3.6).toFixed(1)} km/h, 화면 회전수 ${s.cad})`);
await pg.screenshot({path:'/home/claude/t/sensor_4ride.png'});
ok(!pg.errs.length,'[앱] 화면 오류 없음 '+pg.errs.slice(0,2).join(' | '));
// 앱을 다시 켬 → 고르는 창 없이 자동 연결
await pg.load();on=await until(pg,()=>__bike.BT.sensor.state==='on');
s=await bt(pg);calls=await pg.evaluate(()=>__ble.calls);
ok(on&&s.s.name==='가짜 케이던스'&&!calls.some(c=>c[0]==='requestDevice')&&calls.some(c=>c[0]==='connect'&&c[1]==='AA:01'),'[앱] 다시 켜면 지난번 센서에 고르는 창 없이 자동 연결');
// 센서가 꺼져 있을 때 다시 켬
await pg.evaluateOnNewDocument(()=>{if(window.__ble)window.__ble.off=true;});await pg.load();const offMsg=await until(pg,()=>/꺼져 있음/.test(document.getElementById('txtSensor').textContent));s=await bt(pg);
ok(offMsg&&s.s.state===''&&!pg.errs.length,`[앱] 센서가 꺼진 채 앱을 켜면 조용히 「${s.chipS}」 표시(오류·멈춤 없음)`);
// 잊기
await pg.click('#status .chip');await sleep(400);await pg.click('#dgSensor [data-act="forget"]');await sleep(600);s=await bt(pg);
ok(!s.saved.sensor&&s.chipS==='센서 없음','[앱] 「잊기」를 누르면 기억한 센서를 지움');
await pg.close();

/* ================= 웹 길 ================= */
pg=await open(webMock);
await pg.evaluate(()=>{__web.next='w-cad';});await pg.click('#btnSensor');on=await until(pg,()=>__bike.BT.sensor.state==='on');
s=await bt(pg);let f=await pg.evaluate(()=>__web.calls[0]);
ok(on&&s.chipS==='가짜 케이던스 연결됨'&&f.filters[0].services[0]===SVC.cad&&f.optionalServices.length===1,'[웹] 홈의 「센서 연결」 단추로 연결됨 (크롬 브라우저 방식)');
await pg.click('#status .chip');await sleep(700);
await pg.evaluate(()=>{const mk=(r,t)=>new DataView(Uint8Array.from([2,r&255,r>>8,t&255,t>>8]).buffer);let r=5,t=0;window.__sp=setInterval(()=>{r=(r+1)%65536;t=(t+768)%65536;__web.devs['w-cad'].emit(mk(r,t));},150);});
num=await showsNum(pg,'dgCad',80);s=await bt(pg);
ok(num&&s.batt==='64%','[웹] 80 회/분 신호 → 점검 화면 '+s.cad+' 회/분, 배터리 64%');
await pg.evaluate(()=>{__web.next='w-hr';});await pg.click('#dgHrCard [data-act="connect"]');await until(pg,()=>__bike.BT.hr.state==='on');
await pg.evaluate(()=>{window.__hb=setInterval(()=>__web.devs['w-hr'].emit(new DataView(Uint8Array.from([0,65]).buffer)),400);});num=await showsNum(pg,'dgHr',65,0);ok(num,'[웹] 심박계 연결 → 65 회/분');
await pg.evaluate(()=>{__web.devs['w-cad'].drop();});await sleep(400);on=await until(pg,()=>__bike.BT.sensor.state==='on'&&__bike.BT.sensor.drops===1);ok(on,'[웹] 끊기면 스스로 다시 연결');
await pg.evaluate(()=>{__web.next=null;});await pg.click('#dgSensor [data-act="connect"]');await sleep(700);s=await bt(pg);ok(s.s.state==='on'&&!/실패/.test(s.toast),'[웹] 고르는 창에서 취소하면 그대로');
ok(!pg.errs.length,'[웹] 화면 오류 없음 '+pg.errs.slice(0,2).join(' | '));await pg.close();

/* ================= 블루투스가 없는 브라우저 ================= */
pg=await open(()=>{Object.defineProperty(navigator,'bluetooth',{configurable:true,value:undefined});});
s=await bt(pg);await pg.click('#btnSensor');await sleep(400);const t2=await pg.evaluate(()=>document.getElementById('toast').textContent);
ok(s.chipS==='블루투스 미지원 브라우저'&&/지원하지 않아요/.test(t2)&&!pg.errs.length,'[미지원] 블루투스가 없는 브라우저에서는 안내만 하고 멈추지 않음');
await b.close();srv.close();console.log(bad?`실패 ${bad}건`:'모두 통과');process.exit(bad?1:0);})().catch(e=>{console.error(e);process.exit(1);});
