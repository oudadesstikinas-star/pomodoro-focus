// Actual web/APK HTML with isolated fake accounts. No Firebase traffic or real messages.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/study-reliability-browser');fs.mkdirSync(out,{recursive:true});
const port=8782,debug=9352,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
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
 const publisher=await makePage('index.html'),viewer=await makePage('index.html');
 await evaluate(publisher.sessionId,dbFixture+`_records=[{date:getToday(),secs:1000,breakSecs:0}];_studyCredits={};_todos=[{id:1,text:'Read',date:getToday(),durationMin:30,spentSecs:0,active:true,done:false}];document.getElementById('workMin').value='60';setRemaining(3600);startTimer();writeRawStorage(ACTIVE_UID_KEY,currentUser.uid);fbDb=qaDB;_liveReady=true;_liveLeaderId=LIVE_TAB_ID;qaPut('profiles/qa-student',{userId:'qa-student',username:'Alex',visibility:'public',showStats:true,showStreak:true,allowComments:true,dailyGraph:[]});publishStudyProgress({force:true});`);
 await delay(200);const profile=await evaluate(publisher.sessionId,"qaDocs.get('profiles/qa-student')");assert.ok(profile.dailyGraph[0].live?.running);
 await evaluate(viewer.sessionId,dbFixture+`currentUser={uid:'qa-viewer',displayName:'Viewer'};loadedOwnerUid=currentUser.uid;accountStateLoaded=true;fbDb=qaDB;qaPut('profiles/qa-student',${JSON.stringify(profile)});friendRequestsState={incoming:[],outgoing:[],friends:[{friendId:'qa-student',friendUsername:'Alex'}]};updateAuthUI();syncFriendStudyStrip();searchPanelOpen=true;renderSearchPanel();currentSearchProfile=normalizeProfileData(qaDocs.get('profiles/qa-student'),'qa-student');currentSearchRelation={type:'friends'};renderUserSearchResult(currentSearchProfile,currentSearchRelation);startFriendProfileSync('qa-student');`);
 await delay(150);await evaluate(viewer.sessionId,`__qaNow=${profile.dailyGraph.find(day=>day.live?.running).live.atMs};document.getElementById('pc-input').value='Keep this draft';document.getElementById('pc-input').focus();window.qaStart=__qaNow;`);
 await evaluate(viewer.sessionId,'__qaNow+=65000;refreshLiveFriendProfile();renderFriendStudyStrip();');
 assert.equal(await evaluate(viewer.sessionId,'friendSecsByDate(getToday())'),1065,'Friend graph advances without another cloud snapshot');
 assert.equal(await evaluate(viewer.sessionId,"document.querySelector('.friend-study-time').textContent"),'17m','The top story advances from the same public time');
 assert.equal(await evaluate(viewer.sessionId,"document.getElementById('pc-input').value"),'Keep this draft');await screenshot(viewer.sessionId,'friend-live-records');
 await evaluate(publisher.sessionId,'__qaNow+=65000;timerTick();pauseTimer();');await delay(150);
 const stopped=await evaluate(publisher.sessionId,"qaDocs.get('profiles/qa-student')");assert.equal(stopped.dailyGraph.find(day=>day.date===profile.dailyGraph[0].date).live.running,false);
 await evaluate(viewer.sessionId,`qaPut('profiles/qa-student',${JSON.stringify(stopped)});`);await delay(100);
 await evaluate(viewer.sessionId,'__qaNow+=35000;refreshLiveFriendProfile();renderFriendStudyStrip();');assert.equal(await evaluate(viewer.sessionId,'friendSecsByDate(getToday())'),1065,'Pause freezes the graph and story together');
 await evaluate(publisher.sessionId,'pushCloudState()');assert.equal(await evaluate(publisher.sessionId,"qaDocs.get('users/qa-student').studyRecords[0].secs"),1065,'Real cloud-upload code commits the study history mirror');
 await send('Page.reload',{},publisher.sessionId);await delay(1000);
 assert.equal(await evaluate(publisher.sessionId,'_records.find(day=>day.date===getToday()).secs'),1065,'A reload restores recorded study time');
 assert.equal(await evaluate(publisher.sessionId,'_session.creditedSecs'),65);assert.equal(await evaluate(publisher.sessionId,'remaining'),3535,'Reload keeps the existing countdown');
 await send('Target.closeTarget',{targetId:publisher.targetId});await send('Target.closeTarget',{targetId:viewer.targetId});
 const phone=await makePage('app/src/main/assets/index.html',true);
 await evaluate(phone.sessionId,"inboxSeenMs();_inboxItems=[{id:'phone-cheer',kind0:'cheer',authorId:'friend',authorName:'Alex',createdAtMs:Date.now()+1,text:'Keep it up!'}];mode='work';running=true;announceNewCheers();");
 assert.equal(await evaluate(phone.sessionId,'__qaPhoneNotifications.length'),0,'Focus holds the phone cheer');
 await evaluate(phone.sessionId,"mode='short';announceNewCheers();window.handleNativeOpenInbox();");
 assert.equal(await evaluate(phone.sessionId,'__qaPhoneNotifications.length'),1,'A short break releases the held phone cheer');assert.equal(await evaluate(phone.sessionId,'inboxOpen'),true,'Notification taps open the app inbox');
 await screenshot(phone.sessionId,'phone-cheer-inbox');await send('Target.closeTarget',{targetId:phone.targetId});
 assert.deepEqual(errors,[],'No unhandled page errors');fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,checks:['two-client live graph and story','pause propagation','preserved draft','atomic cloud mirror','reload durability','unchanged countdown','focus holds notifications until break','notification opens inbox'],errors},null,2));
 console.log('Passed real HTML in Chrome: two-client live study graph/story, pause, draft, cloud mirror, reload, preserved countdown and Android notification/open-inbox bridge.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}for(const task of pending.values())task.reject(Error('Browser closed'));pending.clear();ws?.close();chrome?.kill();server.close()});
