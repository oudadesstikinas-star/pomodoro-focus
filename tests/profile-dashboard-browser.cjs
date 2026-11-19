// Local-only UI checks. Fixture records never touch Firebase or a real account.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/profile-update');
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
 await send('Page.navigate',{url:'http://127.0.0.1:8769/'+file});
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
 await new Promise(resolve=>server.listen(8769,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-popup-blocking','--no-first-run','--no-default-browser-check','--remote-debugging-port=9339','--remote-allow-origins=*','--user-data-dir='+path.join(out,'browser-state'),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<60;i++){try{pages=await fetch('http://127.0.0.1:9339/json/list').then(r=>r.json());break;}catch{await delay(100);}}
 assert.ok(pages,'Chrome started (exit '+chrome.exitCode+')');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 // Keep a service-worker update from reloading this isolated screenshot session.
 await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"if('serviceWorker' in navigator)navigator.serviceWorker.register=()=>new Promise(()=>{});"});
 await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*','*sw.js']});
 await dimensions(375,900);await load('index.html');
 await shot('profile-mobile-overview');
 console.log('Captured first mobile screenshot: build/profile-update/profile-mobile-overview.png');
 const layout=await evaluate(`(()=>{const header=document.getElementById('profile-bar-wrap').getBoundingClientRect(),streak=document.getElementById('streak-body').getBoundingClientRect(),summary=document.getElementById('xp-card').getBoundingClientRect();return {headerBottom:header.bottom,streakTop:streak.top,streakBottom:streak.bottom,summaryTop:summary.top,cards:document.querySelectorAll('#fs-cards .fs-card').length,columns:getComputedStyle(document.getElementById('fs-cards')).gridTemplateColumns,overflow:document.getElementById('app').scrollWidth>innerWidth,weekly:getStatsWindows().now.secs,trend:getTrendBuckets().buckets.reduce((n,b)=>n+b.secs,0)};})()`);
 assert.equal(await evaluate("document.getElementById('fs-streak-board').getClientRects().length"),0,'Streak hidden on Overview');assert.equal(layout.cards,4);assert.equal(layout.columns.split(' ').length,2);assert.equal(layout.overflow,false);assert.equal(layout.weekly,layout.trend);checks.push({mobile375:layout});
 for(const width of [360,390,400]){
  await dimensions(width,850);await evaluate("setAppSection('profile');window.scrollTo({top:0,behavior:'instant'})");
  await evaluate("setFsSection('trends')");
  const continuous=await evaluate(`(()=>{
   const nodes=['profile-bar-wrap','xp-card'].map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect(),s=getComputedStyle(el);return {id,left:r.left,width:r.width,height:r.height,top:r.top,bottom:r.bottom,border:s.borderLeftWidth,radius:s.borderRadius,shadow:s.boxShadow,background:s.backgroundColor,transform:s.transform};});
   const dot=document.querySelector('#fs-streak-board .streak-day-dot').getBoundingClientRect();
   return {width:innerWidth,nodes,dot:{width:dot.width,height:dot.height},hero:!!document.querySelector('#fs-streak-board .streak-hero'),overflow:document.documentElement.scrollWidth>innerWidth,tabHeight:document.getElementById('fs-tab-overview').getBoundingClientRect().height,tabFont:getComputedStyle(document.getElementById('fs-tab-overview')).fontSize,nameFont:getComputedStyle(document.getElementById('left-profile-panel-name')).fontSize};
  })()`);
  for(const node of continuous.nodes){assert.equal(node.left,16,node.id+' has 16px page inset');assert.equal(node.width,width-32,node.id+' uses available width');assert.equal(node.border,'0px');assert.equal(node.radius,'0px');assert.equal(node.shadow,'none');assert.equal(node.background,'rgb(0, 0, 0)');assert.equal(node.transform,'none');}
  assert.ok(continuous.nodes[1].top-continuous.nodes[0].bottom<=1,'Summary follows header');
  assert.ok(continuous.hero);assert.deepEqual(continuous.dot,{width:20,height:20});assert.equal(continuous.overflow,false);assert.ok(continuous.tabHeight>=44);assert.ok(parseFloat(continuous.tabFont)>=13);assert.ok(parseFloat(continuous.nameFont)>=19);checks.push({continuous});await shot('profile-mobile-'+width);
  await evaluate("window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})");
  const clearance=await evaluate("document.getElementById('xp-card').getBoundingClientRect().bottom<document.querySelector('.apk-nav').getBoundingClientRect().top");assert.ok(clearance,'Bottom nav clearance at '+width);await shot('profile-mobile-'+width+'-bottom');
 }
 await dimensions(375,900);await evaluate("setFsSection('overview')");
 await evaluate("document.getElementById('fs-score').scrollIntoView({block:'center'})");await shot('profile-mobile-focus-score');
 await click('#fs-tab-trends');
 assert.equal(await evaluate("document.getElementById('fs-streak-board').parentElement.id"),'fs-pane-trends');
 assert.equal(await evaluate("document.querySelectorAll('#fs-trend .fs-trend-val').length"),await evaluate('getTrendBuckets().buckets.filter(b=>!b.future).length'),'Every elapsed day has a visible study duration');
 assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#xp-card .fs-pane')).filter(p=>!p.hidden).map(p=>p.dataset.pane)"),['trends']);
 const chart=await evaluate("(()=>{const r=document.querySelector('#fs-trend .fs-trend-svg').getBoundingClientRect();return {width:r.width,height:r.height,labels:document.querySelectorAll('#fs-trend text').length};})()");assert.ok(chart.width>250&&chart.height>140);checks.push({chart});
 await evaluate("document.getElementById('xp-card').scrollIntoView({block:'start'})");await shot('profile-mobile-trends');
 await click('#fs-trend .fs-cal-btn:first-child');assert.equal(await evaluate('trendOffset'),-1);assert.equal(await evaluate('getTrendBuckets().canNext'),true);
 await click('#fs-trend-tabs [data-range="month"]');assert.equal(await evaluate('trendOffset'),0);
 assert.equal(await evaluate("getTrendBuckets().buckets.reduce((s,b)=>s+b.secs,0)"),await evaluate("setStatsRange('month');getStatsWindows().now.secs"));
 await click('#fs-trend-tabs [data-range="year"]');assert.equal(await evaluate('getTrendBuckets().buckets.length'),12);
 await click('#fs-trend-tabs [data-range="all"]');assert.equal(await evaluate('getTrendBuckets().buckets.reduce((s,b)=>s+b.secs,0)'),await evaluate('getTotalFocusSecs()'));
 await click('#fs-tab-achievements');
 assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#xp-card .fs-pane')).filter(p=>!p.hidden).map(p=>p.dataset.pane)"),['achievements']);
 assert.equal(await evaluate("document.querySelectorAll('#xp-ach-grid .xp-ach').length"),5);assert.ok(await evaluate("document.querySelectorAll('#xp-ach-grid [role=progressbar]').length")>0);
 await evaluate("document.getElementById('xp-card').scrollIntoView({block:'start'})");await shot('profile-mobile-achievements');
 await click('#fs-tab-overview');
 const totals=[];for(const range of ['today','week','month','q','half']){await click('#fs-range-tabs [data-range="'+range+'"]');totals.push(await evaluate('getStatsWindows().now.secs'));}
 assert.ok(totals[0]<=totals[1]&&totals[1]<=totals[2]&&totals[2]<=totals[3]&&totals[3]<=totals[4]);checks.push({rangeTotals:totals});
 assert.ok(await evaluate("document.querySelector('.profile-bio-details').open"),'Bio defaults to open');
 await evaluate("document.getElementById('profile-toolbar').scrollIntoView({block:'start'})");
 const toolbar=await evaluate(`(()=>{const els=[document.getElementById('inbox-wrap'),document.getElementById('search-wrap'),document.querySelector('[aria-label="Profile settings"]'),document.querySelector('[aria-label="Edit profile"]')];return els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});})()`);
 assert.ok(toolbar.every(r=>r.width>=44&&r.height>=44),'Four accessible top actions');assert.ok(toolbar.every(r=>Math.abs(r.y-toolbar[0].y)<2),'Actions aligned horizontally');assert.ok(toolbar.every((r,i)=>!i||r.x>toolbar[i-1].x),'Notification, search, settings, edit order');checks.push({toolbar});
 await click('#search-wrap .search-toggle');assert.ok(await evaluate("(()=>{const r=document.getElementById('search-body').getBoundingClientRect();return r.height>100&&r.top>=0&&r.bottom<innerHeight&&r.left>=0&&r.right<=innerWidth;})()"),'Search panel inside viewport');await evaluate('toggleSearchPanel()');
 await click('[aria-label="Profile settings"]');assert.ok(await evaluate("document.getElementById('prefs-dropdown').classList.contains('open')"));assert.ok(await evaluate("document.getElementById('prefs-dropdown').getBoundingClientRect().height>150"),'Settings are visible, not just marked open');await shot('profile-mobile-settings');await evaluate('togglePrefs()');
 await click('[aria-label="Edit profile"]');assert.ok(await evaluate("document.getElementById('profile-modal').classList.contains('open')"));await evaluate('closeProfileEditor()');
 await evaluate("setFsSection('overview');setStatsRange('week');document.getElementById('fs-tab-overview').focus()");await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});assert.equal(await evaluate('fsSection'),'trends');
 // Tab switches and resize must never put the summary back into the streak card.
 await dimensions(320,780);await evaluate("setAppSection('profile');setFsSection('overview');setStatsRange('week');document.getElementById('app').scrollTop=0");await shot('profile-mobile-320');
 assert.equal(await evaluate("document.getElementById('app').scrollWidth>innerWidth"),false);
 await evaluate("document.getElementById('xp-card').scrollIntoView({block:'end'})");
 const navClear=await evaluate("(()=>{const app=document.getElementById('app');app.scrollTop=app.scrollHeight;window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});const card=document.getElementById('xp-card').getBoundingClientRect(),nav=document.querySelector('.apk-nav').getBoundingClientRect();return {cardBottom:card.bottom,navTop:nav.top,scrollHeight:app.scrollHeight,clientHeight:app.clientHeight};})()");assert.ok(navClear.cardBottom<navClear.navTop,'Last analytics content clears bottom nav');checks.push({navClear});
 await evaluate("_records=[];_todos=[];updateStats();setFsSection('overview');document.getElementById('app').scrollTop=0");assert.equal(await evaluate("document.getElementById('fs-overview-empty').hidden"),false);await shot('profile-mobile-empty');
 await evaluate("setFsSection('trends')");assert.match(await evaluate("document.getElementById('fs-trend').textContent"),/No focus/);
 await evaluate("profileDataState='error';renderProfileDataStatus()");assert.match(await evaluate("document.getElementById('profile-data-status').textContent"),/saved progress/);
 await dimensions(768,1100);await load('index.html');await evaluate("if(!isProfileSectioned()&&!streakPanelOpen)toggleStreakPanel();setFsSection('overview')");await shot('profile-tablet-overview');const tabletWidth=await evaluate("document.getElementById('xp-card').getBoundingClientRect().width");assert.ok(tabletWidth>250,'Scaled tablet summary width: '+tabletWidth);checks.push({tabletWidth});
 await dimensions(1280,1000,false);await load('index.html');await evaluate("if(!streakPanelOpen)toggleStreakPanel();setFsSection('trends');document.getElementById('streak-body').scrollTop=document.getElementById('streak-body').scrollHeight");await shot('profile-desktop-trends');
 await dimensions(375,900);await load('app/src/main/assets/index.html');assert.equal(await evaluate("document.getElementById('xp-card').parentElement.className"),'right-column');await shot('profile-android-overview');
 assert.equal(errors.length,0,'No unhandled application exceptions: '+errors.join('\n'));
 fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify({fixture:'Local test account; external account services blocked',checks,errors},null,2));
 console.log('Passed profile layout at 320/360/375/390/400px, top action alignment/search/settings/edit, default expanded bio, streak inside Trends, daily duration labels, keyboard tabs, date ranges, calendar totals, desktop/tablet and Android assets. Screenshots: build/profile-update.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(ws)ws.close();if(chrome)chrome.kill();server.close();});
