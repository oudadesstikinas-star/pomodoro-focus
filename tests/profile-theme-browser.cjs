const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/profile-theme-fix');fs.mkdirSync(out,{recursive:true});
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
 await new Promise(resolve=>server.listen(8772,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-popup-blocking','--no-first-run','--no-default-browser-check','--remote-debugging-port=9340','--remote-allow-origins=*','--user-data-dir='+path.join(out,'browser-state'),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<50;i++){try{pages=await fetch('http://127.0.0.1:9340/json/list').then(r=>r.json());break;}catch{await delay(100);}}
 assert.ok(pages,'Chrome started');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});"});
 await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*','*sw.js']});
 const checks=[];
 for(const [file,mobile] of [['index.html',false],['index.html',true],['app/src/main/assets/index.html',true]]){
  await load('http://127.0.0.1:8772/'+file,mobile);
  await evaluate("closeSignInPrompt();document.getElementById('onboarding').classList.remove('open');document.getElementById('nameInput').value='Alex';currentBio='A little focus each day.';updateAccountProfilePreview();_records=[{date:getToday(),secs:3600,breakSecs:300,sessions:2}];updateStats();");
  for(const theme of ['glass','bright','dark','neon','anime'])for(const background of [true,false]){
   await evaluate(`closeFriendCheer({restoreFocus:false});closeUserCard();setTheme('${theme}');document.getElementById('app').classList.toggle('has-bg',${background});`);
   if(background){
    await evaluate("quoteEnabled=true;currentTimerQuote='One focused minute at a time.';updateTimerQuoteUI();");
    const timerInk=await evaluate("['#display','#mode-label','#timer-quote'].map(s=>{const c=getComputedStyle(document.querySelector(s));return {color:c.color,fill:c.webkitTextFillColor};})");
    for(const ink of timerInk){assert.equal(ink.color,'rgb(255, 255, 255)',theme+' wallpaper timer text is white');assert.equal(ink.fill,'rgb(255, 255, 255)',theme+' timer glyph fill is white');}
    assert.equal(await evaluate("getComputedStyle(document.getElementById('timer-face')).getPropertyValue('--tf-ink').trim()"),'#fff','Alternate timer faces use white text');
    if(theme==='bright'){
     if(mobile)await evaluate("setAppSection('timer');");
     const label=file.startsWith('app/')?'android':mobile?'mobile':'desktop';await shot(label+'-white-timer');
    }
   }
   if(mobile)await evaluate("setAppSection('profile');");
   const toolbar=await evaluate("(()=>{const style=s=>{const el=document.querySelector(s);if(!el)return null;const c=getComputedStyle(el);return {background:c.backgroundImage,color:c.backgroundColor,border:c.borderTopColor,shadow:c.boxShadow};};return {task:style('.website-todo-launch'),note:style('#note-wrap'),music:style('#music-launch-wrap'),taskIcon:document.getElementById('website-todo-btn')?getComputedStyle(document.getElementById('website-todo-btn')).color:null,noteIcon:getComputedStyle(document.querySelector('.note-icon')).color,musicIcon:getComputedStyle(document.querySelector('.music-launch-icon')).color,todoBackground:getComputedStyle(document.getElementById('cp-todo')).background};})()");
   // On phones Note becomes a full page rather than a toolbar tile.
   if(!mobile){assert.deepEqual(toolbar.task,toolbar.music,theme+' task tile matches music');assert.deepEqual(toolbar.note,toolbar.music,theme+' paper tile matches music');assert.equal(toolbar.taskIcon,toolbar.musicIcon);assert.equal(toolbar.noteIcon,toolbar.musicIcon);}
   const own=await evaluate("['#left-profile-panel','#xp-card','#streak-body'].map(s=>{const c=getComputedStyle(document.querySelector(s));return {selector:s,background:c.backgroundColor,image:c.backgroundImage,blur:c.backdropFilter};})");
   for(const surface of own){assert.equal(surface.background,'rgb(0, 0, 0)',theme+' own profile is solid black');assert.equal(surface.image,'none');assert.equal(surface.blur,'none');}
   if(mobile){assert.equal(await evaluate("getComputedStyle(document.getElementById('inner')).backgroundColor"),'rgb(0, 0, 0)');assert.equal(await evaluate("getComputedStyle(document.getElementById('profile-bar-wrap')).backgroundColor"),'rgb(0, 0, 0)');}
   if(theme==='glass'&&background){
    if(!mobile)await evaluate("document.getElementById('profile-bar-wrap').classList.add('open');toggleStreakPanel();");
    const label=file.startsWith('app/')?'android':mobile?'mobile':'desktop';await shot(label+'-own-black');await evaluate('closeSectionDropdowns();');
   }
   await evaluate("searchPanelOpen=true;renderSearchPanel();currentSearchProfile={userId:'theme-friend',username:'Friend',publicId:'friend',profileImage:DEFAULT_PROFILE_IMAGE,bio:'Studying together',showStats:true,dailyGraph:[{date:getToday(),secs:7200}]};currentSearchRelation={type:'friends'};renderUserSearchResult(currentSearchProfile,currentSearchRelation);");
   const friend=await evaluate("(()=>{const card=document.querySelector('.user-card'),stats=card.querySelector('.fu-stats');return {card:getComputedStyle(card).backgroundColor,panel:getComputedStyle(document.getElementById('search-body')).backgroundColor,title:getComputedStyle(card.querySelector('.user-name')).color,commentTitle:getComputedStyle(card.querySelector('.pc-title')).color,statsInk:getComputedStyle(stats).getPropertyValue('--fs-ink').trim(),todoBackground:getComputedStyle(document.getElementById('cp-todo')).background};})()");
   assert.equal(friend.card,'rgb(0, 0, 0)');assert.equal(friend.panel,'rgb(0, 0, 0)');assert.equal(friend.title,'rgb(245, 247, 255)');assert.equal(friend.commentTitle,'rgb(245, 247, 255)');assert.equal(friend.statsInk,'#f5f7ff');assert.equal(friend.todoBackground,toolbar.todoBackground,'Task panel keeps its selected theme');
   if(theme==='glass'&&background){const label=file.startsWith('app/')?'android':mobile?'mobile':'desktop';await shot(label+'-friend-black');}
   if(!mobile){
    await evaluate("closeUserCard();friendRequestsState.friends=[{friendId:'theme-friend',friendStudyProfile:{username:'Friend',showStats:true,allowComments:true,dailyGraph:[{date:getToday(),secs:7200}]}}];applyFriendStudyPreference(true);renderFriendStudyStrip();openFriendCheer('theme-friend',document.querySelector('.friend-study-item'));");
    const popup=await evaluate("(()=>{const c=getComputedStyle(document.getElementById('friend-cheer-popover'));return {background:c.backgroundColor,image:c.backgroundImage,ink:c.color,blur:c.backdropFilter};})()");
    assert.equal(popup.background,'rgb(0, 0, 0)');assert.equal(popup.image,'none');assert.equal(popup.blur,'none');assert.equal(popup.ink,'rgb(245, 247, 255)');
    if(background&&(theme==='glass'||theme==='bright'))await shot(theme+'-black-popup');
   }
   checks.push({file,mobile,theme,background,passed:true});
  }
 }
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,checks,errors},null,2));
 console.log('Passed white wallpaper timer digits/label/quote and alternate-face ink, task/paper theme parity, black profiles/popup across five themes and desktop/mobile/Android assets. Screenshots: '+out);
})().catch(async error=>{console.error(error);try{await shot('failure');}catch{}process.exitCode=1;}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}ws?.close();chrome?.kill();server.closeAllConnections();server.close();});
