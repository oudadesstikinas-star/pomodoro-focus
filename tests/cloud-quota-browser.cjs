// Actual web/APK HTML with isolated fake accounts. No Firebase traffic or real messages.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/cloud-quota-browser');fs.mkdirSync(out,{recursive:true});
const port=8790,debug=9360,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end()}
 fs.readFile(file,(error,data)=>{res.writeHead(error?404:200,{'Content-Type':file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':'application/octet-stream','Cache-Control':'no-store'});res.end(error?'Missing':data)});
});
let chrome,ws,sequence=0;const pending=new Map(),errors=[];
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{
 const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(Error('Timed out: '+method))},20000);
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
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});window.__qaNow=Date.now();const RealDate=Date;window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[window.__qaNow]))}static now(){return window.__qaNow}};"+native},sessionId);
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
  const page=await makePage(file,file.startsWith('app/'));
  await evaluate(page.sessionId,dbFixture+"localStorage.removeItem(CLOUD_QUOTA_KEY);_records=[{date:getToday(),secs:500,breakSecs:0}];_studyCredits={};_todos=[];document.getElementById('workMin').value='60';setRemaining(3600);startTimer();writeRawStorage(ACTIVE_UID_KEY,currentUser.uid);__qaNow+=20000;timerTick();fbDb=qaDB;_liveReady=true;_liveLeaderId=LIVE_TAB_ID;window.qaCalls=0;window.qaDisabled=0;window.qaEnabled=0;window.qaTransaction=qaDB.runTransaction;qaDB.disableNetwork=async()=>qaDisabled++;qaDB.enableNetwork=async()=>qaEnabled++;qaDB.runTransaction=async()=>{qaCalls++;throw Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'})};");
  await evaluate(page.sessionId,'pushCloudState()');await delay(50);
  assert.equal(await evaluate(page.sessionId,'cloudRequestsAllowed()'),false);
  assert.equal(await evaluate(page.sessionId,'qaDisabled'),1);
  const initial=await evaluate(page.sessionId,'qaCalls');
  await evaluate(page.sessionId,'Promise.all(Array.from({length:50},()=>pushCloudState()).concat([liveSessionPush({beat:true})]))');
  assert.equal(await evaluate(page.sessionId,'qaCalls'),initial,'Quota blocks further network attempts');
  await evaluate(page.sessionId,'__qaNow+=40000;timerTick();pauseTimer();');
  assert.equal(await evaluate(page.sessionId,'getRecordSecsByDate(getToday())'),560,'Study credit continues during the outage');
  assert.equal(await evaluate(page.sessionId,'remaining'),3540);
  assert.equal(await evaluate(page.sessionId,"readStudyCheckpoint(currentUser.uid).records.find(row=>row.date===getToday()).secs"),560);
  await screenshot(page.sessionId,file.startsWith('app/')?'android-quota-paused':'website-quota-paused');
  await evaluate(page.sessionId,"qaDB.runTransaction=qaTransaction;const originalCollection=qaDB.collection;const emptyQuery={where(){return this},limit(){return this},get:async()=>({forEach(){}}),onSnapshot(callback){queueMicrotask(()=>callback({forEach(){}}));return()=>{}}};qaDB.collection=name=>({...originalCollection(name),where:()=>emptyQuery});__qaNow=cloudQuotaState().until+500;cloudResumeAfterQuota();");
  for(let i=0;i<60;i++){if(await evaluate(page.sessionId,"qaDocs.get('users/qa-student')?.studyRecords?.[0]?.secs===560"))break;await delay(50)}
  assert.equal(await evaluate(page.sessionId,'qaEnabled'),1);
  assert.equal(await evaluate(page.sessionId,"qaDocs.get('users/qa-student').studyRecords[0].secs"),560,'Deferred records are uploaded once service recovers');
  assert.equal(await evaluate(page.sessionId,'remaining'),3540,'Recovery leaves the countdown unchanged');
  await send('Page.reload',{},page.sessionId);for(let ready=0;ready<100;ready++){if(await evaluate(page.sessionId,"document.readyState==='complete'&&typeof _session!=='undefined'&&!!_session"))break;await delay(50)}
  assert.equal(await evaluate(page.sessionId,'getRecordSecsByDate(getToday())'),560,'The quota-period records survive reload');
  assert.equal(await evaluate(page.sessionId,'remaining'),3540);
  results.push({file,quotaBlocksRequests:true,localSecs:560,recoveredSecs:560,remaining:3540});
  await send('Target.closeTarget',{targetId:page.targetId});
 }
 assert.deepEqual(errors,[],'No unhandled browser exceptions');
 fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,results,errors},null,2));
 console.log('Passed website and APK HTML in Chrome: quota pause, bounded requests, uninterrupted local records, deferred upload, unchanged countdown and reload durability.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}for(const task of pending.values())task.reject(Error('Browser closed'));pending.clear();ws?.close();chrome?.kill();server.close()});
