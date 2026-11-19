// Actual web/APK HTML with isolated fake accounts. No Firebase traffic or real messages.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/quota-recording-browser');fs.mkdirSync(out,{recursive:true});
const port=8794,debug=9364,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end()}
 fs.readFile(file,(error,data)=>{res.writeHead(error?404:200,{'Content-Type':file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':'application/octet-stream','Cache-Control':'no-store'});res.end(error?'Missing':data)});
});
let chrome,ws,sequence=0;const pending=new Map(),errors=[];
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{
 const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(Error('Timed out: '+method))},method==='Page.navigate'?45000:20000);
 pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value)},reject:error=>{clearTimeout(timer);reject(error)}});
 ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
})}
async function evaluate(sessionId,expression){const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value}
async function makePage(file,mobile=false){
 const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 await send('Page.enable',{},sessionId);await send('Runtime.enable',{},sessionId);await send('Network.enable',{},sessionId);
 await send('Emulation.setDeviceMetricsOverride',{width:mobile?390:1280,height:900,deviceScaleFactor:1,mobile},sessionId);
 await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*','*sw.js']},sessionId);
 await send('Network.setBypassServiceWorker',{bypass:true},sessionId);
 const native=mobile?"window.__qaPhoneNotifications=[];window.AndroidNotifications={requestPermission(){},syncPermissionState(){},configureCheers(){},sendCheerNotification:(title,body,id)=>__qaPhoneNotifications.push({title,body,id})};":'';
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});window.__qaNow=Number(localStorage.getItem('qa-clock'))||Date.now();const RealDate=Date;window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[window.__qaNow]))}static now(){return window.__qaNow}};"+native},sessionId);
 await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'+file},sessionId);
 for(let i=0;i<80;i++){if(await evaluate(sessionId,"document.readyState==='complete'&&typeof startTimer==='function'&&typeof renderTodos==='function'"))break;await delay(100)}
 await evaluate(sessionId,"fbDb=null;fbAuth=null;currentUser={uid:'qa-student',displayName:'Alex'};loadedOwnerUid=currentUser.uid;accountStateLoaded=true;closeSignInPrompt();document.getElementById('onboarding')?.classList.remove('open');endSession();ambientEffect='off';stopAmbientLoop();");
 return {sessionId,targetId};
}
async function screenshot(sessionId,name){const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sessionId);fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(result.data,'base64'))}
const dbFixture=`window.firebase={firestore:{FieldValue:{serverTimestamp:()=>null}}};window.qaDocs=new Map();window.qaListeners=new Map();
function qaRef(key){return {key,collection:name=>({doc:id=>qaRef(key+'/'+name+'/'+id)}),get:async()=>qaSnap(key),set:async data=>qaPut(key,data),delete:async()=>qaDocs.delete(key),onSnapshot(first,second){const callback=typeof first==='function'?first:second;const callbacks=qaListeners.get(key)||[];callbacks.push(callback);qaListeners.set(key,callbacks);queueMicrotask(()=>callback(qaSnap(key)));return()=>qaListeners.set(key,(qaListeners.get(key)||[]).filter(fn=>fn!==callback))}}}
function qaSnap(key){return {exists:qaDocs.has(key),id:key.split('/').at(-1),data:()=>qaDocs.get(key),metadata:{fromCache:false,hasPendingWrites:false}}}
function qaPut(key,data){qaDocs.set(key,{...(qaDocs.get(key)||{}),...structuredClone(data)});for(const next of qaListeners.get(key)||[])queueMicrotask(()=>next(qaSnap(key)))}
window.qaDB={collection:name=>({doc:id=>qaRef(name+'/'+id)}),runTransaction:async callback=>callback({get:async ref=>qaSnap(ref.key),set:(ref,data)=>qaPut(ref.key,data)})};`;
(async()=>{
 await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-port='+debug,'--remote-allow-origins=*','--user-data-dir='+path.join(out,'browser-'+Date.now()),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let info;for(let i=0;i<80;i++){try{info=await fetch('http://127.0.0.1:'+debug+'/json/version',{signal:AbortSignal.timeout(1000)}).then(r=>r.json());break}catch{await delay(100)}}assert.ok(info,'Chrome started');
 ws=new WebSocket(info.webSocketDebuggerUrl);ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const task=pending.get(msg.id);if(task){pending.delete(msg.id);msg.error?task.reject(Error(JSON.stringify(msg.error))):task.resolve(msg.result)}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text)});
 await new Promise(resolve=>ws.once('open',resolve));

 const results=[];
 for(const file of ['index.html','app/src/main/assets/index.html']){
  console.log('Checking '+file);
  const page=await makePage(file,file.startsWith('app/')),s=page.sessionId;
  // A restored Firebase login with every cloud request quota-blocked. Keep the
  // real boot, countdown, record writes and DOM; only replace the account API.
  const sdk=dbFixture+`firebase.apps=[{}];firebase.app=()=>({});
   firebase.auth=()=>({setPersistence:async()=>{},onAuthStateChanged(callback){queueMicrotask(()=>callback({uid:'qa-student',displayName:'Alex'}));},getRedirectResult:async()=>null});
   firebase.auth.Auth={Persistence:{LOCAL:'local'}};
   const stamp=firebase.firestore.FieldValue;
   firebase.firestore=()=>qaDB;firebase.firestore.FieldValue=stamp;
   qaDB.disableNetwork=async()=>{};qaDB.enableNetwork=async()=>{};`;
  await evaluate(s,dbFixture+`localStorage.removeItem(CLOUD_QUOTA_KEY);_records=[{date:getToday(),secs:60,breakSecs:0}];_studyCredits={};
   _todos=[{id:7,text:'Offline reading',date:getToday(),durationMin:120,spentSecs:0,active:true,done:false}];
   document.getElementById('workMin').value='60';setRemaining(3600);fbDb=qaDB;startLiveSessionSync();startTimer();`);
  for(let i=0;i<60;i++){if(await evaluate(s,'!_liveAction&&liveIsLeader()'))break;await delay(50)}
  assert.equal(await evaluate(s,'liveIsLeader()'),true);
  await evaluate(s,`__qaNow+=60000;timerTick();writeRawStorage(ACTIVE_UID_KEY,currentUser.uid);
   cloudObserveFailure(Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'}));
   localStorage.setItem('qa-clock',String(__qaNow+120000));`);
  assert.equal(await evaluate(s,'getRecordSecsByDate(getToday())'),120);
  await send('Page.addScriptToEvaluateOnNewDocument',{source:sdk},s);
  await send('Page.reload',{},s);
  for(let i=0;i<120;i++){
   if(await evaluate(s,"document.readyState==='complete'&&typeof _session!=='undefined'&&!!_session&&currentUser?.uid==='qa-student'"))break;
   await delay(50);
  }
  await evaluate(s,'_heavyUiAt=0;timerTick();updateStats();');
  const restored=await evaluate(s,"({secs:getRecordSecsByDate(getToday()),task:_todos[0].spentSecs,remaining,header:document.getElementById('profile-bar-time').textContent,owner:liveIsLeader(),allowed:cloudRequestsAllowed()})");
  assert.equal(restored.secs,240);assert.equal(restored.task,180);assert.equal(restored.remaining,3420);
  assert.match(restored.header,/4m studied today/);assert.equal(restored.owner,true);assert.equal(restored.allowed,false);
  await evaluate(s,'__qaNow+=60000;timerTick();');
  assert.equal(await evaluate(s,'getRecordSecsByDate(getToday())'),300);
  assert.equal(await evaluate(s,'_todos[0].spentSecs'),240);
  assert.equal(await evaluate(s,"readStudyCheckpoint('qa-student').records.find(row=>row.date===getToday()).secs"),300);
  await screenshot(s,file.startsWith('app/')?'android-quota-reload-recording':'website-quota-reload-recording');
  // Resume after quota expiry using an empty fake server. The account merge
  // must preserve the offline minutes and publicly share them for friends.
  await evaluate(s,`pauseTimer();const query={where(){return this},orderBy(){return this},limit(){return this},get:async()=>({forEach(){}}),onSnapshot(callback){queueMicrotask(()=>callback({forEach(){}}));return()=>{}}};
   const collection=qaDB.collection;qaDB.collection=name=>({...collection(name),where:()=>query});
   __qaNow=cloudQuotaState().until+500;cloudResumeAfterQuota();`);
  for(let i=0;i<120;i++){
   if(await evaluate(s,"qaDocs.get('users/qa-student')?.studyRecords?.find(row=>row.date===getToday())?.secs===300"))break;
   await delay(50);
  }
  assert.equal(await evaluate(s,"qaDocs.get('users/qa-student').studyRecords.find(row=>row.date===getToday()).secs"),300);
  await evaluate(s,`accountStateLoaded=true;loadedOwnerUid=currentUser.uid;privacyShowStats=true;publishStudyProgress({force:true});`);
  for(let i=0;i<60;i++){if(await evaluate(s,"!!qaDocs.get('profiles/qa-student')?.dailyGraph?.[0]?.presence"))break;await delay(50)}
  const profile=await evaluate(s,"qaDocs.get('profiles/qa-student')");
  const today=await evaluate(s,'getToday()');assert.equal(profile.dailyGraph.find(day=>day.date===today).secs,300);
  // Use the real story rendering and profile normalization for the online dot.
  if(!file.startsWith('app/')){
  await evaluate(s,'loadFriendRequests()');
  await evaluate(s,`closeProfileEditor();friendRequestsState={incoming:[],outgoing:[],friends:[{friendId:'qa-friend'}]};
   qaPut('profiles/qa-friend',{...qaDocs.get('profiles/qa-student'),userId:'qa-friend',username:'Study Friend'});syncFriendStudyStrip();`);
  await delay(100);
  assert.equal(await evaluate(s,"document.querySelector('.friend-study-time').textContent"),'5m');
  assert.equal(await evaluate(s,"document.querySelector('.friend-study-online').hidden"),false);
  await screenshot(s,file.startsWith('app/')?'android-recovered-online':'website-recovered-online');
  await evaluate(s,'__qaNow+=721000;renderFriendStudyStrip();');
  assert.equal(await evaluate(s,"document.querySelector('.friend-study-online').hidden"),true);
  }
  results.push({file,restored,localCheckpointSecs:300,cloudSecs:300,onlineDot:!file.startsWith('app/'),staleDotExpires:!file.startsWith('app/')});
  await send('Target.closeTarget',{targetId:page.targetId});
 }
 assert.deepEqual(errors,[],'No unhandled browser exceptions');
 fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,results,errors},null,2));
 console.log('Passed actual website and APK HTML: active quota reload, advancing header/tasks/records, durable checkpoints, recovered cloud/public saves, online dot and expiry.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}for(const task of pending.values())task.reject(Error('Browser closed'));pending.clear();ws?.close();chrome?.kill();server.close()});
