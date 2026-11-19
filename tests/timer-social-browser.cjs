const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/timer-social-update');fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const requested=decodeURIComponent(req.url.split('?')[0]);
 const file=path.resolve(root,'.'+(requested==='/'?'/index.html':requested));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(err?'Missing':data);});
});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let chrome,ws,seq=0;const pending=new Map(),errors=[];
function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('Browser command timed out: '+method));},15000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});ws.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){if(/\bawait\s/.test(expression))expression='(async()=>{'+expression+'})()';const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function shot(name){await delay(220);const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));}
async function touch(type,x,y){await send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1,radiusX:2,radiusY:2}]});}
async function load(url,mobile){
 await send('Emulation.setDeviceMetricsOverride',{width:mobile?412:1000,height:mobile?915:760,deviceScaleFactor:1,mobile});
 await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
 await send('Emulation.setUserAgentOverride',{userAgent:mobile?(url.includes('/app/')?'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36':'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'):'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36'});
 await send('Page.navigate',{url});
 for(let i=0;i<60;i++){if(await evaluate("typeof startTimer==='function'&&typeof renderTodos==='function'"))break;await delay(100);}
 await delay(700);
 await evaluate("fbDb=null;currentUser={uid:'local-qa',displayName:'Preview'};accountStateLoaded=true;setBg('/wallpapers/giammarco-boscaro-xLhKkk2tKkA-unsplash.jpg',null);document.getElementById('workMin').value='25';document.getElementById('shortMin').value='5';document.getElementById('longMin').value='15';continuousAlarm=true;strictMode='off';");
}
(async()=>{
 await new Promise(resolve=>server.listen(8770,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-popup-blocking','--no-first-run','--no-default-browser-check','--remote-debugging-port=9338','--remote-allow-origins=*','--user-data-dir='+path.join(out,'browser-state-'+Date.now()),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<50;i++){try{pages=await fetch('http://127.0.0.1:9338/json/list',{signal:AbortSignal.timeout(1000)}).then(r=>r.json());break;}catch{await delay(100);}}
 assert.ok(pages,'Chrome started');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});"});
 await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*','*sw.js']});
 const checks=[];
 for(const [file,mobile] of [['index.html',false],['index.html',true],['app/src/main/assets/index.html',true]]){
  await load('http://127.0.0.1:8770/'+file,mobile);
  await evaluate("closeSignInPrompt();document.getElementById('onboarding').classList.remove('open');endSession();_todos=[{id:1,text:'Read chapter',date:getToday(),durationMin:30,spentSecs:1799,active:true,done:false}];document.getElementById('workMin').value='60';setRemaining(3600);startTimer();");
  assert.equal(await evaluate('_session.plannedSecs'),3600,'A 30-minute task permits a 60-minute Pomodoro');
  const originalId=await evaluate('_session.sessionId');
  await evaluate('_session.legStartWall=Date.now()-4000;timerTick();');
  assert.equal(await evaluate('running'),false,'The task estimate pauses focus for a decision');
  assert.equal(await evaluate('_todos[0].spentSecs'),1800,'Background catch-up stops credit at the task goal');
  assert.equal(await evaluate('remaining'),3599,'The unused Pomodoro time is preserved');
  assert.equal(await evaluate("document.querySelector('#session-done').classList.contains('open')"),true);
  await shot((file.startsWith('app/')?'android':mobile?'mobile':'desktop')+'-task-goal');
  await evaluate('keepGoingNow();');
  assert.equal(await evaluate('_session.sessionId'),originalId,'Continue resumes the same session');
  assert.equal(await evaluate('remaining'),3599,'Continue does not restart the Pomodoro');
  await evaluate('_session.legStartWall=Date.now()-4000;timerTick();');
  assert.equal(await evaluate('running'),true);assert.ok(await evaluate('_todos[0].spentSecs')>=1804,'Continued time belongs to the same task');
  await evaluate('pauseTimer();');assert.equal(await evaluate('_session.status'),'paused');assert.ok(await evaluate('remaining')>3500);
  await evaluate('resumeTimer();');assert.equal(await evaluate('running'),true);assert.equal(await evaluate('_session.plannedSecs'),3600);
  await evaluate("endSession();if(isSectionedMobileLayout())openAppSection('profile');searchPanelOpen=true;renderSearchPanel();currentSearchProfile={userId:'friend-qa',username:'Ahmed',publicId:'ahmed',bio:'Studying together',currentStreak:3,dailyGraph:[{date:getToday(),secs:1800}],profileImage:DEFAULT_PROFILE_IMAGE};currentSearchRelation={type:'friends'};renderUserSearchResult(currentSearchProfile,currentSearchRelation);window.qaWrites=[];window.qaCommentReads=0;window.qaProfileNext=null;ensureProfilePublished=async()=>true;fbDb={collection:name=>({doc:id=>({id:id||'comment-qa',set:async data=>{qaWrites.push(data);},onSnapshot:next=>{qaProfileNext=next;return()=>{};}}),where:()=>{qaCommentReads++;throw Error('Unexpected friend wall read');}})};await openProfileComments('friend-qa',currentSearchProfile);_pcItems=[{id:'old',authorId:currentUser.uid,kind:'reaction',text:'Old cheer'},{id:'older',authorId:currentUser.uid,kind:'text',text:'Old sent comment'}];renderProfileComments();document.getElementById('pc-input').value='You got this!';document.getElementById('pc-input').focus();startFriendProfileSync('friend-qa');");
  await delay(180);await evaluate("document.getElementById('pc-input').focus();");
  const before=await evaluate("({input:document.getElementById('pc-input').value,count:document.querySelectorAll('.pc-list,.pc-item').length,comments:qaCommentReads,focused:document.activeElement===document.getElementById('pc-input')})");assert.equal(before.count,0);assert.equal(before.comments,0);assert.equal(before.focused,true,'Composer is focused before the snapshot');
  await evaluate("qaProfileNext({exists:true,data:()=>({...currentSearchProfile,dailyGraph:[{date:getToday(),secs:3661}]})});");
  assert.equal(await evaluate('friendSecsByDate(getToday())'),3661,'Snapshot updates the displayed study total');
  assert.equal(await evaluate("document.getElementById('pc-input').value"),'You got this!');assert.equal(await evaluate("document.activeElement===document.getElementById('pc-input')"),true,'Live stats preserve typing focus');
  const layoutBefore=await evaluate("['.pc-composer-foot','#pc-post','#fu-stats-host','.user-card'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON())");
  await evaluate('await postProfileComment();');
  assert.match(await evaluate("document.querySelector('.pc-sent').textContent"),/Comment sent/);assert.equal(await evaluate('qaWrites.length'),1);assert.equal(await evaluate("document.querySelector('.pc-sent').closest('#pc-feedback')!==null"),true);
  await evaluate('await sendProfileReaction("heart");');
  assert.equal(await evaluate("document.querySelectorAll('.pc-sent').length"),1,'Rapid actions replace the confirmation');assert.match(await evaluate("document.querySelector('.pc-sent').textContent"),/Cheers sent/);
  const geometry=await evaluate("(()=>{const t=document.querySelector('.pc-sent').getBoundingClientRect(),p=document.querySelector('#pc-post').getBoundingClientRect();return {toast:{top:t.top,left:t.left,right:t.right,bottom:t.bottom},button:{top:p.top,left:p.left,right:p.right,bottom:p.bottom},viewport:innerWidth}})()");
  assert.ok(geometry.toast.right<=geometry.button.left&&geometry.button.left-geometry.toast.right<=12,'Small confirmation sits immediately beside Post');
  assert.ok(Math.abs((geometry.toast.top+geometry.toast.bottom-geometry.button.top-geometry.button.bottom)/2)<1,'Confirmation is centered beside the button');
  assert.ok(geometry.toast.left>=0&&geometry.toast.right<=geometry.viewport,'Confirmation fits the screen');
  const layoutShown=await evaluate("['.pc-composer-foot','#pc-post','#fu-stats-host','.user-card'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON())");
  assert.deepEqual(layoutShown,layoutBefore,'Showing the confirmation does not move or resize content');
  const label=file.startsWith('app/')?'android':mobile?'mobile':'desktop';await shot(label+'-cheers-sent');
  await delay(1900);assert.equal(await evaluate("(()=>{const sent=document.querySelector('.pc-sent');return !sent||sent.classList.contains('leaving')})()"),true,'Confirmation is fading or already removed after a delayed browser response');await delay(700);assert.equal(await evaluate("document.querySelectorAll('.pc-sent').length"),0,'Confirmation is removed');
  const layoutAfter=await evaluate("['.pc-composer-foot','#pc-post','#fu-stats-host','.user-card'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON())");
  assert.deepEqual(layoutAfter,layoutBefore,'Removing the confirmation does not move or resize content');
  await evaluate("await openProfileComments('friend-qa',currentSearchProfile);");assert.equal(await evaluate("document.querySelectorAll('.pc-list,.pc-item').length"),0,'Reopening never restores the sent wall');assert.equal(await evaluate('qaCommentReads'),0);
  await shot(label+'-profile');checks.push({file,mobile,geometry,passed:true});
  await evaluate('stopFriendProfileSync();fbDb=null;');
 }
 assert.deepEqual(errors,[],'No uncaught page errors');fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,checks,errors},null,2));
 console.log('Passed Chrome desktop, mobile web and Android: independent timer, overtime, pause/resume, live profile total, preserved draft/focus, comment/cheer writes, confirmation beside Post with zero layout movement, replacement, soft fade and no sent-message wall. Screenshots: '+out);
})().catch(async error=>{console.error(error);try{console.log(await evaluate("({focus:document.activeElement?.outerHTML.slice(0,250),input:document.getElementById('pc-input')?.getBoundingClientRect().toJSON(),panel:document.querySelector('.search-panel')?.className,searchOpen:searchPanelOpen,body:document.body.className})"));await shot('failure');}catch{}process.exitCode=1;}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}ws?.close();chrome?.kill();server.close();});
