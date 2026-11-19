// Actual web/APK HTML with isolated fake accounts. No Firebase traffic or real messages.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/social-sync-browser');fs.mkdirSync(out,{recursive:true});
const port=8792,debug=9362,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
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
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});window.__qaVisible=true;Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__qaVisible?'visible':'hidden'});window.__qaNow=Date.now();const RealDate=Date;window.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[window.__qaNow]))}static now(){return window.__qaNow}};"+native},sessionId);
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
 const publisher=await makePage('app/src/main/assets/index.html',true),viewer=await makePage('index.html');
 const identity={userId:'qa-student',username:'Saved Alex',publicId:'saved-alex',showStats:true,showStreak:true,allowComments:true,visibility:'public',dailyGraph:[]};
 await evaluate(publisher.sessionId,dbFixture+"_records=[{date:getToday(),secs:1000,breakSecs:0}];_studyCredits={};fbDb=qaDB;document.getElementById('nameInput').value='Unsaved Local Alex';currentPublicId='old-local-id';qaPut('profiles/qa-student',"+JSON.stringify(identity)+");publishStudyProgress({force:true});");
 await delay(120);const profile=await evaluate(publisher.sessionId,"qaDocs.get('profiles/qa-student')");assert.ok(profile.dailyGraph[0].presence);
 const sender={userId:'qa-viewer',username:'Saved Viewer',publicId:'saved-viewer',showStats:true,showStreak:true,allowComments:true,visibility:'public',dailyGraph:[]};
 await evaluate(viewer.sessionId,dbFixture+"currentUser={uid:'qa-viewer',displayName:'Viewer'};loadedOwnerUid=currentUser.uid;accountStateLoaded=true;fbDb=qaDB;qaPut('profiles/qa-student',"+JSON.stringify(profile)+");qaPut('profiles/qa-viewer',"+JSON.stringify(sender)+");document.getElementById('nameInput').value='Wrong Local Name';currentPublicId='stale-handle';friendRequestsState={incoming:[],outgoing:[],friends:[{friendId:'qa-student',friendUsername:'Alex'}]};updateAuthUI();syncFriendStudyStrip();const baseTransaction=qaDB.runTransaction;qaDB.runTransaction=callback=>baseTransaction(tx=>callback({...tx,set(ref,data){if(ref.key.startsWith('profileComments/')){const author=qaDocs.get('profiles/'+data.authorId);if(data.authorName!==author.username||data.authorPublicId!==(author.publicId||''))throw Object.assign(Error('Identity mismatch'),{code:'permission-denied'})}tx.set(ref,data)}}));");
 await delay(150);assert.equal(await evaluate(viewer.sessionId,"document.querySelector('.friend-study-online').hidden"),false,'The active app shows a green dot');
 const geometry=await evaluate(viewer.sessionId,"(()=>{const circle=document.querySelector('.friend-study-item').getBoundingClientRect(),dot=document.querySelector('.friend-study-online').getBoundingClientRect();return {x:(dot.x+dot.width/2-circle.x)/circle.width,y:(dot.y+dot.height/2-circle.y)/circle.height};})()");
 assert.ok(Math.abs(geometry.x-.14645)<.02&&Math.abs(geometry.y-.14645)<.02,'Dot sits 45 degrees toward upper left');
 await evaluate(viewer.sessionId,"document.querySelector('.friend-study-item').click();document.querySelector('.friend-cheer-reaction').click();");
 for(let i=0;i<60;i++){if(await evaluate(viewer.sessionId,"document.querySelector('.friend-cheer-status').textContent.includes('Cheers sent')"))break;await delay(50)}
 const forward=await evaluate(viewer.sessionId,"[...qaDocs.entries()].filter(([key])=>key.startsWith('profileComments/')).map(([,data])=>data)");
 assert.equal(forward.length,1);assert.equal(forward[0].authorName,'Saved Viewer');assert.equal(forward[0].authorPublicId,'saved-viewer');
 await screenshot(viewer.sessionId,'online-story-cheer-sent');
 await evaluate(publisher.sessionId,"qaPut('profiles/qa-viewer',"+JSON.stringify(sender)+");pcWrite({kind:'text',text:'You got this!'},{ownerId:'qa-viewer',wallOpen:true});");await delay(100);
 const reverse=await evaluate(publisher.sessionId,"[...qaDocs.entries()].filter(([key])=>key.startsWith('profileComments/')).map(([,data])=>data)");
 assert.equal(reverse.length,1);assert.equal(reverse[0].authorName,'Saved Alex');
 // No timer needs to be running for a failed save to retry.
 await evaluate(viewer.sessionId,"_records=[{date:getToday(),secs:600,breakSecs:0}];_studyCredits={};window.qaRetryCallbacks=[];const originalTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>{if(ms===15000)qaRetryCallbacks.push(fn);return originalTimeout(fn,ms,...args)};window.qaWorkingTransaction=qaDB.runTransaction;qaDB.runTransaction=async()=>{throw Object.assign(Error('Offline'),{code:'unavailable'})};pushCloudState();");await delay(100);
 assert.equal(await evaluate(viewer.sessionId,'!!cloudPendingToken(currentUser.uid)'),true);
 await evaluate(viewer.sessionId,'qaDB.runTransaction=qaWorkingTransaction;qaRetryCallbacks.at(-1)()');
 assert.equal(await evaluate(viewer.sessionId,"qaDocs.get('users/qa-viewer').studyRecords[0].secs"),600);
 assert.equal(await evaluate(viewer.sessionId,'cloudPendingToken(currentUser.uid)'),'');
 // Hidden apps stop reporting activity; lost connections expire without writes.
 await evaluate(publisher.sessionId,"__qaVisible=false;activityPresenceBeat(true);");await delay(120);
 const hidden=await evaluate(publisher.sessionId,"qaDocs.get('profiles/qa-student')");
 await evaluate(viewer.sessionId,"qaPut('profiles/qa-student',"+JSON.stringify(hidden)+");renderFriendStudyStrip();");await delay(60);
 assert.equal(await evaluate(viewer.sessionId,"document.querySelector('.friend-study-online').hidden"),true,'Hidden client clears the dot');
 await evaluate(viewer.sessionId,"qaPut('profiles/qa-student',"+JSON.stringify(profile)+");__qaNow="+profile.dailyGraph[0].presence.clients[Object.keys(profile.dailyGraph[0].presence.clients)[0]].atMs+"+721000;renderFriendStudyStrip();");await delay(60);
 assert.equal(await evaluate(viewer.sessionId,"document.querySelector('.friend-study-online').hidden"),true,'Expired activity clears the dot even after an unannounced disconnect');
 assert.deepEqual(errors,[],'No unhandled page errors');
 fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,checks:['canonical cheer in both directions','green dot upper-left','hide and expiry','persistent idle save retry'],geometry,errors},null,2));
 console.log('Passed website + APK HTML: cheers in both directions, canonical identities, green activity dot at 45 degrees, hide/expiry and idle save retry.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}for(const task of pending.values())task.reject(Error('Browser closed'));pending.clear();ws?.close();chrome?.kill();server.close()});
