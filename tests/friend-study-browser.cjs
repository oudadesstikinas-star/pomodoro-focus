const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/friend-study-toolbar');fs.mkdirSync(out,{recursive:true});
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
 await new Promise(resolve=>server.listen(8771,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-popup-blocking','--no-first-run','--no-default-browser-check','--remote-debugging-port=9339','--remote-allow-origins=*','--user-data-dir='+path.join(out,'browser-state'),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<50;i++){try{pages=await fetch('http://127.0.0.1:9339/json/list').then(r=>r.json());break;}catch{await delay(100);}}
 assert.ok(pages,'Chrome started');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});"});
 await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*','*sw.js']});
 const checks=[];
 await load('http://127.0.0.1:8771/index.html',false);
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:950,deviceScaleFactor:1,mobile:false});await delay(250);
 await evaluate("closeSignInPrompt();document.getElementById('onboarding').classList.remove('open');window.qaFriendListeners=new Map();window.qaUnsubscribed=0;friendRequestsState={incoming:[],outgoing:[],friends:Array.from({length:15},(_,i)=>({friendId:'friend-'+String(i).padStart(2,'0'),friendUsername:'Student '+i,friendStudyProfile:{username:'Student '+i,profileImage:DEFAULT_PROFILE_IMAGE,showStats:i!==14,dailyGraph:[{date:getToday(),secs:i*751}]}}))};fbDb={collection:name=>{if(name!=='profiles')throw Error('Unexpected collection '+name);return {doc:id=>({onSnapshot:(next,error)=>{qaFriendListeners.set(id,{next,error});return()=>{qaUnsubscribed++;qaFriendListeners.delete(id);};}})}}};applyFriendStudyPreference(true);syncSocialPlacement();");
 await delay(200);
 const geometryCode="(()=>{const host=document.getElementById('friend-study-strip'),hr=host.getBoundingClientRect(),bell=document.getElementById('inbox-wrap').getBoundingClientRect(),prefs=document.getElementById('prefs-wrap').getBoundingClientRect();return {width:innerWidth,hidden:host.hidden,host:{left:hr.left,right:hr.right,width:hr.width},bell:{width:bell.width,center:bell.top+bell.height/2},prefsRight:prefs.right,scrollWidth:document.documentElement.scrollWidth,items:[...host.children].map(b=>{const r=b.getBoundingClientRect();return {id:b.dataset.friendId,label:b.innerText,left:r.left,right:r.right,width:r.width,center:r.top+r.height/2};})}})()";
 for(const width of [1440,1280,1000,820]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:false});await delay(250);
  const geometry=await evaluate(geometryCode);
  assert.ok(geometry.items.length>0,'Friends fill the available desktop toolbar space at '+width);
  assert.equal(geometry.items[0].id,'friend-13','Highest public study total comes first');
  assert.ok(!geometry.items.some(item=>item.id==='friend-14'),'Hidden study statistics are excluded');
  for(const item of geometry.items){
   assert.ok(item.left>=geometry.host.left-1&&item.right<=geometry.host.right+1,'Only complete circles are rendered');
   assert.ok(Math.abs(item.width-geometry.bell.width)<1,'Friend circle matches adjacent toolbar button size');
   assert.ok(Math.abs(item.center-geometry.bell.center)<1,'Friend circles align vertically with the toolbar');
   assert.match(item.label,/^(\d+h )?\d+m$/,'Only the time badge is visible');
  }
  assert.ok(geometry.prefsRight<=width&&geometry.scrollWidth<=width,'Toolbar controls stay inside the viewport');
  assert.ok(geometry.host.right-geometry.items.at(-1).right<geometry.items[0].width+8,'All available circle slots are used');
  checks.push(geometry);await shot('toolbar-'+width);
 }
 // Toolbar circles open only the compact cheer composer, using real clicks/Enter.
 async function click(selector){
  const point=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
 }
 await evaluate("window.qaCheerWrites=[];window.qaSlowWrite=false;window.qaWriteRelease=null;window.qaProfileCollection=fbDb.collection;ensureProfilePublished=async()=>true;fbDb.collection=name=>name==='profileComments'?{doc:id=>({id:id||'quick-comment',set:async row=>{qaCheerWrites.push(row);if(qaSlowWrite)await new Promise(resolve=>{qaWriteRelease=resolve;});}})}:qaProfileCollection(name);");
 const toolbarBefore=await evaluate("document.querySelector('.profile-note-row').getBoundingClientRect().toJSON()");
 await click('.friend-study-item');await delay(80);
 assert.equal(await evaluate("document.getElementById('friend-cheer-popover').matches(':popover-open')"),true,'Circle opens its anchored popup');
 assert.equal(await evaluate("document.querySelectorAll('#friend-cheer-popover .friend-cheer-reaction').length"),3,'Exactly three suggestions');
 assert.equal(await evaluate("document.querySelector('#friend-cheer-popover input').placeholder"),'Leave a comment...');
 assert.equal(await evaluate("document.querySelectorAll('#friend-cheer-popover textarea,#friend-cheer-popover .pc-list,#friend-cheer-popover #fu-stats-host').length"),0,'One-line field without the full profile or comment wall');
 assert.equal(await evaluate("document.body.classList.contains('profile-sheet-open')"),false);
 assert.match(await evaluate("document.getElementById('friend-cheer-heading').textContent"),/Cheer Student 13 on: 2h 42m today/);
 assert.deepEqual(await evaluate("document.querySelector('.profile-note-row').getBoundingClientRect().toJSON()"),toolbarBefore,'Popup does not shift the toolbar');
 const popupGeometry=await evaluate("(()=>{const r=document.getElementById('friend-cheer-popover').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,width:innerWidth};})()");
 assert.ok(popupGeometry.left>=0&&popupGeometry.right<=popupGeometry.width&&popupGeometry.height<180,'Compact popup fits the scaled desktop viewport');
 await shot('compact-cheer-popup');
 await click('.friend-cheer-reaction');await delay(100);
 assert.equal(await evaluate('qaCheerWrites.length'),1);assert.equal(await evaluate('qaCheerWrites[0].ownerId'),'friend-13');assert.equal(await evaluate('qaCheerWrites[0].kind'),'reaction');
 await click('.friend-cheer-input');await send('Input.insertText',{text:'공부 화이팅!'});
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await delay(100);
 assert.equal(await evaluate('qaCheerWrites.length'),2);assert.equal(await evaluate('qaCheerWrites[1].text'),'공부 화이팅!');assert.equal(await evaluate("document.querySelector('.friend-cheer-input').value"),'');
 assert.match(await evaluate("document.querySelector('.friend-cheer-status').textContent"),/Comment sent/);
 await evaluate("document.querySelector('.friend-cheer-input').value='Keep this draft';qaFriendListeners.get('friend-13').next({exists:true,data:()=>({userId:'friend-13',username:'Student 13',profileImage:DEFAULT_PROFILE_IMAGE,showStats:true,dailyGraph:[{date:getToday(),secs:13000}]})});");
 assert.match(await evaluate("document.getElementById('friend-cheer-heading').textContent"),/3h 36m today/);assert.equal(await evaluate("document.querySelector('.friend-cheer-input').value"),'Keep this draft','Live totals preserve the draft');
 await evaluate('qaSlowWrite=true;sendFriendCheer();sendFriendCheer();');await delay(80);
 assert.equal(await evaluate('qaCheerWrites.length'),3,'One pending write per popup');
 await click('.friend-study-item[data-friend-id="friend-12"]');await delay(70);
 assert.match(await evaluate("document.getElementById('friend-cheer-heading').textContent"),/Cheer Student 12 on/);
 await evaluate("document.querySelector('.friend-cheer-input').value='Another draft';qaSlowWrite=false;qaWriteRelease();");await delay(80);
 assert.equal(await evaluate("document.querySelector('.friend-cheer-input').value"),'Another draft','A late send cannot clear the next friend draft');assert.equal(await evaluate("document.querySelector('.friend-cheer-status').textContent"),'');
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 assert.equal(await evaluate('_friendCheerState'),null,'Escape closes the popup');
 await click('.friend-study-item');await click('.friend-study-item');assert.equal(await evaluate('_friendCheerState'),null,'The same circle toggles the popup closed');
 await click('.friend-study-item');await click('#task-picker-bar');assert.equal(await evaluate('_friendCheerState'),null,'Clicking outside dismisses the popup');await evaluate('closeSectionDropdowns();');
 checks.push({popupGeometry,popup:true});
 // A lower-ranked friend overtakes the current leader without refreshing.
 await evaluate("qaFriendListeners.get('friend-00').next({exists:true,data:()=>({userId:'friend-00',username:'Leader now',profileImage:DEFAULT_PROFILE_IMAGE,showStats:true,dailyGraph:[{date:getToday(),secs:50000}]})});");
 assert.equal(await evaluate("document.querySelector('.friend-study-item').dataset.friendId"),'friend-00');
 await evaluate("qaFriendListeners.get('friend-00').error({code:'permission-denied'});syncFriendStudyStrip();");
 assert.notEqual(await evaluate("document.querySelector('.friend-study-item').dataset.friendId"),'friend-00','Revoked profile access stays hidden after a resize/sync');
 assert.equal(await evaluate("_friendStudyProfiles.has('friend-00')"),false);
 await evaluate("friendRequestsState.friends=friendRequestsState.friends.filter(f=>f.friendId!=='friend-13');syncFriendStudyStrip();");
 assert.equal(await evaluate("qaFriendListeners.has('friend-13')"),false,'Removing a friend unsubscribes their profile');
 // Show the actual Pomodoro setting and exercise its native checkbox action.
 await send('Emulation.setDeviceMetricsOverride',{width:1280,height:950,deviceScaleFactor:1,mobile:false});await delay(150);
 await evaluate("togglePrefs();openPrefsCategory('pomodoro');document.getElementById('friendStudyToggle').scrollIntoView({block:'center'});");await shot('pomodoro-setting');
 await evaluate("fbDb=null;document.getElementById('friendStudyToggle').click();");await delay(120);
 assert.equal(await evaluate('showFriendStudy'),false);assert.equal(await evaluate("document.getElementById('friend-study-strip').hidden"),true);
 assert.equal(await evaluate('_friendStudyListeners.size'),0,'Disabling the row unsubscribes all friend profiles');
 assert.equal(await evaluate("JSON.parse(localStorage.getItem(KEYS.PREFS)).showFriendStudy"),false,'Preference is saved');
 await evaluate("closeSectionDropdowns();showFriendStudy=true;await loadAll();");
 assert.equal(await evaluate('showFriendStudy'),false,'Saved disabled preference is restored');assert.equal(await evaluate("document.getElementById('friendStudyToggle').checked"),false);
 await evaluate("document.getElementById('friendStudyToggle').click();");assert.equal(await evaluate('showFriendStudy'),true);
 // No desktop row or subscriptions consume the phone layout.
 await send('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:1,mobile:true});await delay(250);
 assert.equal(await evaluate("document.getElementById('friend-study-strip').hidden"),true);assert.equal(await evaluate('_friendStudyListeners.size'),0);
 assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
 // Today resets independently of a friend's last snapshot.
 await evaluate("_friendStudyProfiles.set('date-check',{showStats:true,dailyGraph:[{date:getDateKeyDaysAgo(1),secs:40000}]});");
 assert.equal(await evaluate("friendStudySeconds(_friendStudyProfiles.get('date-check'))"),0);
 await evaluate('stopFriendStudyStrip();');
 assert.deepEqual(errors,[],'No uncaught page errors');fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({passed:true,checks,errors},null,2));
 console.log('Passed toolbar layout/ranking/privacy/toggle plus compact anchored popup, three suggestions, one-line Enter submission, local cheer/comment writes, live header/draft preservation, duplicate and stale-send guards, Escape/outside/toggle dismissal. Screenshots: '+out);
})().catch(async error=>{console.error(error);try{console.log(await evaluate("({classes:document.body.className,host:document.getElementById('friend-study-strip').outerHTML,width:document.getElementById('friend-study-strip').clientWidth})"));await shot('failure');}catch{}process.exitCode=1;}).finally(async()=>{if(ws?.readyState===1){try{await send('Browser.close')}catch{}}ws?.close();chrome?.kill();server.closeAllConnections();server.close();});
