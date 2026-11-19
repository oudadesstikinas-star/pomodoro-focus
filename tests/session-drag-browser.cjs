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
 await send('Emulation.setDeviceMetricsOverride',{width:mobile?412:1000,height:mobile?915:760,deviceScaleFactor:1,mobile});
 await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
 await send('Emulation.setUserAgentOverride',{userAgent:mobile?(url.includes('/app/')?'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36':'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'):'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36'});
 await send('Page.navigate',{url});
 for(let i=0;i<60;i++){if(await evaluate("typeof startTimer==='function'&&typeof renderTodos==='function'"))break;await delay(100);}
 await delay(700);
 await evaluate("fbDb=null;currentUser={uid:'local-qa',displayName:'Preview'};accountStateLoaded=true;setBg('/wallpapers/giammarco-boscaro-xLhKkk2tKkA-unsplash.jpg',null);document.getElementById('workMin').value='25';document.getElementById('shortMin').value='5';document.getElementById('longMin').value='15';continuousAlarm=true;strictMode='off';");
}
(async()=>{
 await new Promise(resolve=>server.listen(8765,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-popup-blocking','--no-first-run','--no-default-browser-check','--remote-debugging-port=9333','--remote-allow-origins=*','--user-data-dir='+path.join(root,'build/session-lifecycle-browser-profile'),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<50;i++){try{pages=await fetch('http://127.0.0.1:9333/json/list').then(r=>r.json());break;}catch{await delay(100);}}
 assert.ok(pages,'Chrome started');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*']});
 for(const file of ['index.html','app/src/main/assets/index.html']){
  const mobile=file.startsWith('app/');await load('http://127.0.0.1:8765/'+file,mobile);
  if(!mobile){
   await evaluate("endSession();_todos=[];startTimer();_session.legStartWall=Date.now()-65000;sessionWrite();");
   const savedId=await evaluate('_session.sessionId');
   await load('http://127.0.0.1:8765/'+file,false);
   assert.equal(await evaluate('_session?.sessionId'),savedId,'Website reload preserves the running session');
   assert.equal(await evaluate('running'),true);
   const reopenedRemaining=await evaluate('remaining');assert.ok(reopenedRemaining<=1435&&reopenedRemaining>1428,'Reopened countdown accounts for elapsed time');
   await evaluate('startTimer()');assert.ok(await evaluate('remaining')<=reopenedRemaining,'Repeated Start cannot reset the countdown');
   await shot('website-session-reopened');
   await evaluate('pauseTimer()');const pausedRemaining=await evaluate('remaining');
   await load('http://127.0.0.1:8765/'+file,false);
   assert.deepEqual(await evaluate('[running,sessionPaused,remaining,_session?.sessionId]'),[false,true,pausedRemaining,savedId],'Paused reload preserves time and identity');
   await evaluate('applyCloudState({meta:{},timerSettings:getCurrentTimerSettings()})');
   assert.equal(await evaluate('remaining'),pausedRemaining,'Loading account settings cannot reset a paused countdown');
   await evaluate('resumeTimer()');assert.equal(await evaluate('_session.sessionId'),savedId);
   await evaluate("liveApplyRemote({session:null,updatedAtWall:_session.createdAtWall-1000,writerId:'old-tab'});");
   assert.equal(await evaluate('running&&_session.sessionId'),savedId,'Stale cloud stop cannot cancel the resumed session');
   await evaluate("_todos=[{id:777,text:'Stop from task list',date:getToday(),active:true,done:false,spentSecs:0,durationMin:30}];_session.taskId=777;");
   const taskStopRemaining=await evaluate('remaining');
   await evaluate('toggleTodoFocus(777);');
   assert.equal(await evaluate('!running&&sessionPaused&&_session?.sessionId'),savedId,'Task-list Stop pauses the Pomodoro instead of resetting it');
   assert.ok(Math.abs(await evaluate('remaining')-taskStopRemaining)<=1,'Task-list Stop keeps the remaining time');
   assert.equal(await evaluate('_todos.find(t=>t.id===777).active'),false,'Task-list Stop deactivates the task');
   await load('http://127.0.0.1:8765/'+file,false);
   assert.equal(await evaluate('!running&&_session?.sessionId'),savedId,'Reopening keeps the paused session without restarting it');
  }
  await evaluate("sessionClear();_todos=[];startTimer();_session.accumulatedSecs=_session.plannedSecs;_session.legStartWall=Date.now();finishActiveSession();renderControls();setRemaining(0);");
  assert.equal(await evaluate("document.getElementById('display').textContent"),'00:00');
  if(!mobile){
   await evaluate("miniWin=window.open('about:blank','qa-mini','width=555,height=342');paintMiniDocument(miniWin);syncMiniWindow();");
   // Capture the actual mini document on its own target.
   const all=await fetch('http://127.0.0.1:9333/json/list').then(r=>r.json());const mini=all.find(p=>p.id!==pages.find(p=>p.type==='page').id&&p.type==='page');
   if(mini){
    const main=ws;const miniWs=new WebSocket(mini.webSocketDebuggerUrl);ws=miniWs;
    miniWs.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}});
    await new Promise(resolve=>miniWs.once('open',resolve));
    const evaluateMain=async expression=>{ws=main;try{return await evaluate(expression);}finally{ws=miniWs;}};
    await send('Emulation.setDeviceMetricsOverride',{width:555,height:342,deviceScaleFactor:1,mobile:false});await shot('timer-complete');
    await evaluate('window.opener.keepGoingNow();window.opener.syncMiniWindow()');
    const visibleButtons="Array.from(document.querySelectorAll('.mini-row button')).filter(button=>getComputedStyle(button).display!=='none').map(button=>button.textContent)";
    assert.deepEqual(await evaluate(visibleButtons),['Pause']);await shot('mini-running');
    await evaluate("document.getElementById('mini-main').click()");
    assert.deepEqual(await evaluate(visibleButtons),['Continue','Stop']);
    assert.equal(await evaluateMain('running'),false);
    const pausedTime=await evaluate("document.getElementById('mini-time').textContent");
    await delay(1100);await evaluate('window.opener.syncMiniWindow()');
    assert.equal(await evaluate("document.getElementById('mini-time').textContent"),pausedTime,'Paused countdown remains frozen');
    await shot('mini-paused');
    await evaluate("document.getElementById('mini-main').click()");
    assert.deepEqual(await evaluate(visibleButtons),['Pause']);
    assert.equal(await evaluateMain('running'),true);
    await evaluate("document.getElementById('mini-main').click();document.getElementById('mini-stop').click()");
    assert.equal(await evaluateMain('_session===null&&!running&&!sessionPaused'),true,'Stop ends the paused session');
    assert.deepEqual(await evaluate(visibleButtons),['Start']);
    await evaluateMain("pendingNext='short';setRemaining(0);");
    miniWs.close();ws=main;
   }
  }
  await evaluate("takeABreak()");assert.deepEqual(await evaluate("[mode,running,remaining]"),['short',true,300]);
  await evaluate("_session.accumulatedSecs=_session.plannedSecs;_session.legStartWall=Date.now();finishActiveSession();pendingNext='short';completedFocusContext={taskId:null,durationSecs:1500,elapsedSecs:6760};keepGoingNow();");
  assert.deepEqual(await evaluate("[mode,running,remaining,timerDisplaySeconds()]"),['work',true,1500,1500]);
  if(!mobile)await shot('fresh-focus-session');
  await evaluate("stopTimer();sessionClear();completedFocusContext=null;pendingNext=null;document.getElementById('toast').style.opacity='0';");
 }
 await load('http://127.0.0.1:8765/index.html',true);
 await evaluate("openAppSection('todo');_todos=['Read chapter 10','Submit Java assignment','Review lecture notes','Practice exercises','Plan tomorrow'].map((text,index)=>({id:10-index,sortId:10-index,text,date:getToday(),done:false,active:false,spentSecs:index===0?6720:0,durationMin:index===0?180:0,priority:'none'}));renderTodos();");
 const positions=await evaluate("Array.from(document.querySelectorAll('#todo-list .todo-item[data-todo-id]')).map(row=>{const r=row.querySelector('.todo-text').getBoundingClientRect();return {id:row.dataset.todoId,x:r.left+15,y:r.top+r.height/2}})");assert.equal(positions.length,5);
 const first=positions[1];await touch('touchStart',first.x,first.y);await delay(430);
 assert.equal(await evaluate("!!todoDragState?.active"),true,'A held touch activates dragging');
 const original=await evaluate("document.querySelector('.todo-dragging').getBoundingClientRect().top");
 await touch('touchMove',first.x+12,positions[3].y);await delay(150);
 const moved=await evaluate("document.querySelector('.todo-dragging').getBoundingClientRect().top");assert.ok(moved>original+50,'Held row follows finger');
 assert.equal(await evaluate("document.querySelector('.todo-dragging').parentElement===document.body"),true);
 await shot('todo-dragging');await touch('touchEnd');await delay(450);
 assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#todo-list .todo-item[data-todo-id]')).map(r=>r.dataset.todoId)"),['10','8','7','9','6']);
 assert.equal(await evaluate("document.getElementById('task-detail').classList.contains('open')"),false,'Drop does not open the task');
 assert.equal(await evaluate("document.querySelectorAll('.todo-drag-placeholder,.todo-dragging').length"),0);
 await shot('todo-reordered');
 // Scrolling before the hold threshold must keep its normal behavior.
 const normal=await evaluate("(()=>{const r=document.querySelector('#todo-list .todo-text').getBoundingClientRect();return {x:r.left+10,y:r.top+10}})()");
 await touch('touchStart',normal.x,normal.y);await touch('touchMove',normal.x,normal.y-25);await delay(400);assert.equal(await evaluate('todoDragState===null'),true);await touch('touchEnd');
 await evaluate("openAppSection('profile');searchPanelOpen=true;renderSearchPanel();currentSearchProfile={userId:'preview-friend',username:'Oudadess Ahmed',publicId:'ahmed',bio:'yo bro',currentStreak:2,dailyGraph:[],profileImage:DEFAULT_PROFILE_IMAGE};currentSearchRelation={type:'none'};renderUserSearchResult(currentSearchProfile,currentSearchRelation);renderFriendsPanelTabs();");
 const layout=await evaluate("(()=>{const bar=document.querySelector('.uc-back-bar').getBoundingClientRect(),head=document.querySelector('.user-card-head').getBoundingClientRect(),actions=document.querySelector('.uc-top').getBoundingClientRect();return {barBottom:bar.bottom,headBottom:head.bottom,actionsTop:actions.top,actionsBottom:actions.bottom,tabs:getComputedStyle(document.getElementById('friends-tabs')).display,nav:getComputedStyle(document.querySelector('.apk-nav')).display}})()");
 assert.ok(layout.actionsTop>=layout.headBottom,'Actions appear below the profile identity');assert.equal(layout.tabs,'none');assert.equal(layout.nav,'none');
 await shot('friend-profile');await evaluate("document.getElementById('search-body').scrollTop=10000");await shot('friend-profile-bottom');
 await evaluate("closeUserCard()");assert.notEqual(await evaluate("getComputedStyle(document.getElementById('friends-tabs')).display"),'none','Friends tabs return after closing the profile');
 fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,layout,errors},null,2));
 assert.deepEqual(errors,[],'No uncaught page errors');console.log('Passed real-browser running/paused reload and stale cloud guard; website/Android completion, break, fresh session and mini Pause/Continue/Stop; real touch reorder and scrolling; profile placement and tabs. Screenshots: '+out);
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}ws?.close();chrome?.kill();server.close();});
