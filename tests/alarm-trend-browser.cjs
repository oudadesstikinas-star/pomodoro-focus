const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/change-screenshots');fs.mkdirSync(out,{recursive:true});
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
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function shot(name){await delay(220);const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));}
async function touch(type,x,y){await send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1,radiusX:2,radiusY:2}]});}
async function load(url,mobile){
 await send('Emulation.setDeviceMetricsOverride',{width:mobile?412:1280,height:mobile?915:1100,deviceScaleFactor:1,mobile});
 await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
 await send('Emulation.setUserAgentOverride',{userAgent:mobile?(url.includes('/app/')?'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36':'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'):'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36'});
 await send('Page.navigate',{url});
 for(let i=0;i<60;i++){if(await evaluate("document.readyState==='complete'&&typeof startTimer==='function'&&typeof renderTodos==='function'"))break;await delay(100);}
 await delay(700);
 await evaluate("fbDb=null;fbAuth=null;currentUser={uid:'local-qa',displayName:'Preview'};loadedOwnerUid=currentUser.uid;accountStateLoaded=true;profileDataState='ready';setBg('/wallpapers/giammarco-boscaro-xLhKkk2tKkA-unsplash.jpg',null);document.getElementById('workMin').value='25';document.getElementById('shortMin').value='5';document.getElementById('longMin').value='15';continuousAlarm=true;strictMode='off';");
}
(async()=>{
 await new Promise(resolve=>server.listen(8766,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-popup-blocking','--no-first-run','--no-default-browser-check','--remote-debugging-port=9334','--remote-allow-origins=*','--user-data-dir='+path.join(root,'build/alarm-trend-browser-profile-'+Date.now()),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<50;i++){try{pages=await fetch('http://127.0.0.1:9334/json/list').then(r=>r.json());break;}catch{await delay(100);}}
 assert.ok(pages,'Chrome started');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');
 // Keep app-update navigation from interrupting the isolated timer/audio fixture.
 await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});"});
 await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*','*sw.js']});


 const checks={};
 async function trustedClick(selector){
  const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
 }
 async function crop(name,selector){
  const rect=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:Math.max(0,r.x-6),y:Math.max(0,r.y-6),width:r.width+12,height:Math.min(r.height+12,${selector==='.search-body'?320:1100}),scale:1};})()`);
  const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,clip:rect});
  fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(image.data,'base64'));
 }
 await load('http://127.0.0.1:8766/index.html',false);
 await evaluate("endSession();_records=Array.from({length:7},(_,i)=>({date:getDateKeyDaysAgo(i),secs:[10860,6960,14520,10980,18900,6300,3600][i],breakSecs:0}));updateStats();if(!document.getElementById('streak-wrap').classList.contains('open'))toggleStreakPanel();setFsSection('trends');");
 const chart=await evaluate("(()=>{const el=document.querySelector('#fs-trend .fs-trend-svg'),r=el.getBoundingClientRect();return {width:r.width,height:r.height,labels:el.querySelectorAll('text').length};})()");
 assert.ok(chart.width>300&&chart.height>150,'Website trend has full chart dimensions');checks.websiteChart=chart;
 await delay(350);await evaluate("document.getElementById('fs-trend').scrollIntoView({block:'end'});");await crop('website-trend-fixed','.fs-pane[data-pane=trends]');
 // Both graphs inside the website Friends panel share the corrected layout.
 await evaluate("searchPanelOpen=true;renderSearchPanel();currentSearchProfile={userId:'preview-friend',username:'Ahmed',publicId:'amnay2020',bio:'i am an engineer',showStats:true,showStreak:true,currentStreak:44,dailyGraph:_records.map(r=>({date:r.date,secs:r.secs})),profileImage:DEFAULT_PROFILE_IMAGE};currentSearchRelation={type:'none'};renderUserSearchResult(currentSearchProfile,currentSearchRelation);renderFriendsPanelTabs();");
 const buttons=await evaluate("Array.from(document.querySelectorAll('.user-card .uc-icon-btn,.user-card .uc-top-action .user-friend-btn')).map(el=>({text:el.textContent.trim(),width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height}))");
 assert.ok(buttons.filter(b=>b.text!=='Add Friend').every(b=>b.width===22&&b.height===22));checks.friendButtons=buttons;
 await crop('friend-buttons-smaller','.search-body');
 await evaluate("document.getElementById('fu-trend').scrollIntoView({block:'center'});");
 const friendChart=await evaluate("(()=>{const r=document.querySelector('#fu-trend .fs-trend-svg').getBoundingClientRect();return {width:r.width,height:r.height};})()");
 assert.ok(friendChart.width>200&&friendChart.height>100,'Friend trend stays full size');checks.friendChart=friendChart;
 await crop('friend-trend-fixed','.fu-stats .fs-section:last-child');
 await evaluate("closeUserCard();searchPanelOpen=false;renderSearchPanel();if(document.getElementById('streak-wrap').classList.contains('open'))toggleStreakPanel();endSession();_todos=[];continuousAlarm=false;recallCfg.enabled=false;prewarmAlarm();");
 await delay(250);
 // Do not bypass autoplay: a trusted Start click arms audio, a natural tick finishes it.
 await evaluate("document.getElementById('session-done').classList.remove('open');document.getElementById('onboarding').classList.remove('open');closeSignInPrompt();");await trustedClick('#startBtn');
 await evaluate("_session.plannedSecs=2;_session.focusDurationSecs=2;_session.legStartWall=Date.now();sessionWrite();");
 for(let i=0;i<60&&await evaluate('running');i++)await delay(100);await delay(150);
 const audio=await evaluate("({running,paused:_alarmAudioEl?.paused,position:_alarmAudioEl?.currentTime,duration:_alarmAudioEl?.duration,remaining,src:_alarmAudioEl?.src,volume:_alarmAudioEl?.volume})");
 assert.equal(audio.running,false);assert.equal(audio.remaining,0);assert.equal(audio.paused,false,'Completion alarm actually plays after a real Start gesture');assert.ok(audio.position>0,'Audio playback advances');checks.websiteAlarm=audio;
 await shot('website-alarm-playing');
 await evaluate("stopAlarmLoop();endSession();_todos=[{id:77,text:'Read chapter 10',date:getToday(),durationMin:30,spentSecs:1798,active:true,done:false}];renderTodos();continuousAlarm=true;setRemaining(3600);startTimer();");
 assert.equal(await evaluate('_session.plannedSecs'),3600,'Task estimates do not limit a 60-minute Pomodoro');
 await evaluate('_session.legStartWall=Date.now()-4000;timerTick();');
  assert.equal(await evaluate('running'),false,'Reaching the task estimate pauses the timer');
  assert.equal(await evaluate('_todos[0].spentSecs'),1800);assert.equal(await evaluate('_todos[0].done'),false);
  const taskSession=await evaluate('_session.sessionId');assert.equal(await evaluate('remaining'),3598);
  assert.equal(await evaluate('_alarmAudioEl.paused'),false,'The task goal alarm plays');
  await crop('task-goal-pause','.session-done-card');await trustedClick('.session-done-skip');
  assert.equal(await evaluate('_session.sessionId'),taskSession);assert.equal(await evaluate('remaining'),3598,'Continue retains the remaining focus time');
 await evaluate('_session.legStartWall=Date.now()-3600000;timerTick();');
 for(let i=0;i<45&&await evaluate('running');i++)await delay(100);
 assert.equal(await evaluate('running'),false,'The chosen focus duration completes normally');
 assert.equal(await evaluate("document.getElementById('session-done').classList.contains('open')"),true);
 assert.equal(await evaluate('completedFocusContext.taskId'),77);
 await crop('independent-timer-complete','.session-done-card');
 await trustedClick('.session-done-skip');
 assert.equal(await evaluate('running'),true);assert.equal(await evaluate('_session.plannedSecs'),3600,'Continue preserves the chosen duration');
 await evaluate('_session.legStartWall=Date.now()-3600000;timerTick();');
 for(let i=0;i<45&&await evaluate('running');i++)await delay(100);
 await delay(400);await trustedClick('.session-done-btn');assert.equal(await evaluate('mode'),'short');assert.equal(await evaluate('running'),true);checks.independentTaskTimer=true;
 // A clock rollback does not freeze even if the last heartbeat has expired.
 await evaluate("endSession();_todos=[];fbDb={runTransaction:()=>Promise.reject(Error('simulated unavailable')),collection:()=>({doc:()=>({collection:()=>({doc:()=>({})})})})};_liveReady=true;_liveLeaderId=LIVE_TAB_ID;_liveLeaderBeatAt=Date.now()-60000;_liveRevision=1;sessionBegin('work',60,null);running=true;_session.legStartWall=Date.now()+600000;timerTick();");
 assert.equal(await evaluate('liveIsLeader()'),true);const recovered=await evaluate('_session.legStartWall');assert.ok(recovered<=Date.now()+1500);
 await delay(1100);await evaluate('timerTick()');assert.ok(await evaluate('remaining')<60);checks.clockRecovery=true;
 await evaluate('fbDb=null;endSession();');
 for(const mobile of [false,true]){
  await load('http://127.0.0.1:8766/'+(mobile?'app/src/main/assets/index.html':'index.html'),mobile);
  await evaluate("endSession();_todos=[];continuousAlarm=false;recallCfg.enabled=false;window.nativeCalls=[];window.AndroidFocus={ready:()=>true,schedule:()=>true,finishTimer:()=>nativeCalls.push('finish'),cancelTimer:()=>nativeCalls.push('cancel'),stopAlarm:()=>nativeCalls.push('silence')};startTimer();nativeCalls.length=0;_session.accumulatedSecs=_session.plannedSecs;_session.legStartWall=Date.now();finishActiveSession();");
  const calls=await evaluate('nativeCalls');assert.ok(calls.includes('finish'));assert.ok(!calls.includes('cancel'),'Completion must not invalidate native playback');assert.ok(!calls.includes('silence'));checks[mobile?'androidAlarmLifecycle':'websiteNativeBridgeLifecycle']=calls;
  await evaluate('delete window.AndroidFocus;stopAlarmLoop();endSession();');
 }
 assert.deepEqual(errors,[],'No uncaught page errors');
 fs.writeFileSync(path.join(out,'alarm-trend-verification.json'),JSON.stringify({passed:true,checks,errors,usesSampleRecords:true,physicalAndroidDeviceTested:false,liveFirebaseTested:false},null,2));
 console.log(JSON.stringify({passed:true,checks},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}ws?.close();chrome?.kill();server.close();});
