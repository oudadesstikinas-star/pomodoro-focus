// Local-only UI checks. Fixture records never touch Firebase or a real account.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process');
if(!process.argv[2]){
 for(const target of ['desktop','mobile','android']){
  const result=spawnSync(process.execPath,[__filename,target],{stdio:'inherit',windowsHide:true});
  if(result.status!==0)process.exit(result.status||1);
 }
 process.exit(0);
}
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/recording-chart-fix');
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const requested=decodeURIComponent(req.url.split('?')[0]);
 const file=path.resolve(root,'.'+(requested==='/'?'/index.html':requested));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(err?'Missing':data);});
});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let chrome,ws,seq=0;const pending=new Map(),errors=[],checks=[];
function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('Browser command timed out: '+method));},15000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});ws.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function shot(name){await delay(180);const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));}
async function click(selector){
 const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error('Missing control');el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
 await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
 await delay(60);
}
async function dimensions(width,height,mobile=true){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});await delay(200);}
async function load(file){
 await send('Page.navigate',{url:'http://127.0.0.1:8777/'+file});
 await delay(100);
 let ready=false;for(let i=0;i<100;i++){if(await evaluate("document.readyState==='complete'&&typeof endSession==='function'&&typeof setAppSection==='function'&&typeof renderXpCard==='function'")){ready=true;break;}await delay(100);}
 assert.ok(ready,'Application initialized');await delay(350);
 await evaluate(`fbDb=null;fbAuth=null;currentUser={uid:'profile-local-preview',displayName:'Alex Morgan'};accountStateLoaded=true;profileDataState='ready';endSession();
 document.getElementById('nameInput').value='Alex Morgan';currentBio='Building a little more focus every day. Reading, learning, and making time for what matters.';
 _records=Array.from({length:12},(_,i)=>({date:getDateKeyDaysAgo(i),secs:[4500,7200,0,3600,6300,5400,900,2700,5400,0,1800,4500][i],breakSecs:i%3===0?900:600,sessions:i===2||i===9?0:3}));
 _todos=[{id:1,text:'Read chapter',done:true,doneAt:getToday(),date:getDateKeyDaysAgo(9)},{id:2,text:'Review notes',done:true,doneAt:getDateKeyDaysAgo(3),date:getDateKeyDaysAgo(3)},{id:3,text:'Plan next session',done:false,date:getToday()}];
 xpFlags={nightOwl:false,earlyBird:true};setBg('/wallpapers/enrico-bet--Pg63JThyCg-unsplash.jpg',null);updateAuthUI();updateAccountProfilePreview();updateStats();setAppSection('profile');setFsSection('overview');document.getElementById('app').scrollTop=0;`);
 await delay(250);
}
(async()=>{
 await new Promise(resolve=>server.listen(8777,'127.0.0.1',resolve));
 console.log('Starting isolated '+process.argv[2]+' browser check');
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-extensions','--disable-background-networking','--disable-popup-blocking','--no-first-run','--no-default-browser-check','--remote-debugging-port=9348','--remote-allow-origins=*','--user-data-dir='+path.join(out,'browser-state-'+Date.now()),'about:blank'],{windowsHide:true,stdio:['ignore','ignore',fs.openSync(path.join(out,process.argv[2]+'-chrome.log'),'w')]});
 let pages;for(let i=0;i<100;i++){try{pages=await fetch('http://127.0.0.1:9348/json/list',{signal:AbortSignal.timeout(1000)}).then(r=>r.json());break;}catch{if(chrome.exitCode!==null)break;await delay(100);}}
 assert.ok(pages,'Chrome started (exit '+chrome.exitCode+')');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 // Keep a service-worker update from reloading this isolated screenshot session.
 await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});"});
 await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*','*sw.js']});

 const cases={desktop:['index.html',1280,1000,false],mobile:['index.html',375,900,true],android:['app/src/main/assets/index.html',375,900,true]};
 for(const [file,width,height,mobile] of [cases[process.argv[2]]]){
  await dimensions(width,height,mobile);await load(file);
  await evaluate("closeSignInPrompt();document.getElementById('onboarding').classList.remove('open');if(!isProfileSectioned()&&!streakPanelOpen)toggleStreakPanel();setFsSection('trends');_records=Array.from({length:100},(_,i)=>({date:getDateKeyDaysAgo(i),secs:(i%6+1)*750,breakSecs:0,sessions:1}));updateStats();");
  let weekly;
  for(const range of ['week','month','year','all']){
   await evaluate(`setTrendRange('${range}');document.getElementById('fs-trend').scrollIntoView({block:'center'});`);
   const geometry=await evaluate("(()=>{const s=document.querySelector('#fs-trend svg'),b=document.querySelector('#fs-trend .fs-trend-box'),r=s.getBoundingClientRect(),br=b.getBoundingClientRect();return{width:r.width,height:r.height,boxHeight:br.height,scrollWidth:b.scrollWidth,clientWidth:b.clientWidth};})()");
   assert.ok(geometry.width>200&&geometry.height>100);
   if(!weekly)weekly=geometry;
   assert.ok(Math.abs(geometry.height-weekly.height)<1,range+' matches weekly height');
   assert.ok(Math.abs(geometry.width/geometry.height-340/190)<0.02,range+' retains aspect ratio');
   assert.ok(geometry.scrollWidth<=geometry.clientWidth+1,range+' does not force horizontal overflow');
   checks.push({file,width,profile:'own',range,...geometry});await shot((file.startsWith('app/')?'android':mobile?'mobile':'desktop')+'-own-'+range);
  }
  await evaluate("searchPanelOpen=true;renderSearchPanel();currentSearchProfile={userId:'sample-friend',username:'Study Friend',publicId:'studyfriend',showStats:true,showStreak:true,currentStreak:4,dailyGraph:_records.map(r=>({date:r.date,secs:r.secs})),profileImage:DEFAULT_PROFILE_IMAGE};currentSearchRelation={type:'friends'};renderUserSearchResult(currentSearchProfile,currentSearchRelation);");
  weekly=null;
  for(const range of ['week','month','year','all']){
   await evaluate(`setFriendTrendRange('${range}');document.getElementById('fu-trend').scrollIntoView({block:'center'});`);
   const geometry=await evaluate("(()=>{const s=document.querySelector('#fu-trend svg'),b=document.querySelector('#fu-trend .fs-trend-box'),r=s.getBoundingClientRect();return{width:r.width,height:r.height,scrollWidth:b.scrollWidth,clientWidth:b.clientWidth};})()");
   assert.ok(geometry.width>100&&geometry.height>50);
   if(!weekly)weekly=geometry;
   assert.ok(Math.abs(geometry.height-weekly.height)<1,'Friend '+range+' matches weekly height');
   assert.ok(Math.abs(geometry.width/geometry.height-340/190)<0.02);
   assert.ok(geometry.scrollWidth<=geometry.clientWidth+1);
   checks.push({file,width,profile:'friend',range,...geometry});await shot((file.startsWith('app/')?'android':mobile?'mobile':'desktop')+'-friend-'+range);
  }
 }
 if(process.argv[2]==='desktop'){
  // Use real recording/UI functions while the shared-session service has
  // not delivered its initial snapshot. No live account service is used.
  await evaluate("closeUserCard();closeSectionDropdowns();endSession();_records=[];_todos=[{id:7,text:'Recording check',date:getToday(),durationMin:60,spentSecs:0,active:true,done:false}];document.getElementById('workMin').value='60';mode='work';setRemaining(3600);_liveReady=false;_liveRevision=0;_liveSequence=0;_liveAction=null;window.qaRef=()=>({collection:()=>({doc:qaRef})});fbDb={collection:()=>({doc:qaRef}),runTransaction:()=>new Promise(()=>{})};startTimer();_session.legStartWall-=600000;timerTick();");
  await evaluate('_heavyUiAt=0;timerTick();');
  const recording=await evaluate("({secs:getRecordSecsByDate(getToday()),task:_todos[0].spentSecs,header:document.getElementById('profile-bar-time').textContent,remaining})");
  assert.equal(recording.secs,600);assert.equal(recording.task,600);assert.match(recording.header,/10m/);assert.equal(recording.remaining,3000);
  checks.push({delayedCloudRecording:recording});await shot('desktop-delayed-cloud-ten-minutes');
  await evaluate('fbDb=null;endSession();');
 }
 assert.equal(errors.length,0,'No unhandled application exceptions: '+errors.join('\n'));
 fs.writeFileSync(path.join(out,process.argv[2]+'-verification.json'),JSON.stringify({fixture:'Local test account; external account services blocked',checks,errors},null,2));
 console.log('Passed '+process.argv[2]+': own and friend Week/Month/Year/All Time have equal heights, a 340:190 ratio and no horizontal overflow.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 if(ws?.readyState===1){try{await send('Browser.close');}catch{}}
 ws?.terminate();server.closeAllConnections();server.close();
 if(chrome&&chrome.exitCode===null)spawnSync('taskkill',['/PID',String(chrome.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
 chrome?.unref();
});
