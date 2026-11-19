const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const WebSocket=require(require.resolve('ws',{paths:[process.env.APPDATA+'/npm/node_modules/firebase-tools']}));
const root=process.cwd(),out=path.join(root,'build/stopwatch-browser');fs.mkdirSync(out,{recursive:true});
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
async function load(mobile=false,{fresh=false}={}){
 await send('Emulation.setDeviceMetricsOverride',{width:mobile?412:1280,height:mobile?915:800,deviceScaleFactor:1,mobile});
 await send('Page.navigate',{url:'http://127.0.0.1:8767/index.html'});
 for(let i=0;i<60;i++){if(await evaluate("typeof startTimer==='function'&&typeof toggleStopwatchMode==='function'"))break;await delay(100);}
 await delay(700);
 if(fresh)await evaluate("try{localStorage.removeItem('pomodoro-stopwatch-mode')}catch(e){}");
 await evaluate("fbDb=null;currentUser={uid:'local-qa',displayName:'Preview'};accountStateLoaded=true;document.getElementById('workMin').value='25';document.getElementById('shortMin').value='5';document.getElementById('longMin').value='15';strictMode='off';continuousAlarm=false;");
}
const text=sel=>evaluate(`document.querySelector(${JSON.stringify(sel)}).textContent`);
(async()=>{
 await new Promise(resolve=>server.listen(8767,'127.0.0.1',resolve));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=9335','--remote-allow-origins=*','--user-data-dir='+path.join(root,'build/stopwatch-browser-profile'),'about:blank'],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<50;i++){try{pages=await fetch('http://127.0.0.1:9335/json/list').then(r=>r.json());break;}catch{await delay(100);}}
 assert.ok(pages,'Chrome started');ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 ws.on('message',raw=>{const msg=JSON.parse(raw);if(msg.id){const p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text+': '+msg.params.exceptionDetails.exception?.description);});
 await new Promise(resolve=>ws.once('open',resolve));await send('Page.enable');await send('Runtime.enable');
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*gstatic.com/firebasejs/*','*googleapis.com/*','*vendor/firebase*']});

 await load(false,{fresh:true});await load(false);
 await evaluate("endSession();_todos=[];renderTodos();");
 assert.equal(await evaluate("document.getElementById('stopwatchBtn').previousElementSibling.id"),'breatheBtn','The button sits next to the breathing button');
 assert.equal(await text('#display'),'25:00');
 await evaluate("document.getElementById('stopwatchBtn').click()");
 assert.equal(await evaluate('stopwatchMode'),true);assert.equal(await text('#display'),'00:00');assert.equal(await text('#mode-label'),'Stopwatch');
 assert.equal(await evaluate("document.getElementById('stopwatchBtn').getAttribute('aria-pressed')"),'true');
 await evaluate("document.querySelector('.mode-tabs .tab[data-mode=short]').click();setMode('short');");
 assert.equal(await evaluate('mode'),'work','Breaks cannot be selected in stopwatch mode');
 await shot('desktop-idle');

 // Count up for 65 minutes with an active task whose estimate is one minute.
 await evaluate("_todos=[{id:901,text:'Long read',date:getToday(),active:true,done:false,spentSecs:0,durationMin:1}];renderTodos();");
 const before=await evaluate('_records.reduce((sum,row)=>sum+(Number(row.secs)||0),0)');
 await evaluate("startTimer();");
 assert.equal(await evaluate('_session.stopwatch===true&&_session.plannedSecs'),23*3600);
 await evaluate("_session.legStartWall=Date.now()-3900000;sessionWrite();timerTick();");
 assert.match(await text('#display'),/^1:05:0\d$/,'The stopwatch shows hours');
 assert.equal(await evaluate('running'),true,'It keeps running past the task estimate');
 const credited=await evaluate('_records.reduce((sum,row)=>sum+(Number(row.secs)||0),0)')-before;
 assert.ok(credited>=3899&&credited<=3902,'65 minutes are saved as study time: '+credited);
 assert.ok(await evaluate("_todos[0].spentSecs")>=3899,'Task time is credited too');
 assert.match(await evaluate('document.title'),/^1:05:0\d - Stopwatch/);
 await evaluate("document.getElementById('stopwatchBtn').click()");
 assert.equal(await evaluate('stopwatchMode'),true,'Switching is refused while a session runs');
 await shot('desktop-running');

 // Reload keeps counting; Pause then Stop keeps the recorded time and resets to zero.
 const id=await evaluate('_session.sessionId');
 await load(false);
 assert.equal(await evaluate('_session?.sessionId'),id);assert.equal(await evaluate('_session.stopwatch'),true);
 await evaluate('if(!running)resumeTimer();timerTick();');
 assert.match(await text('#display'),/^1:05:\d\d$/,'Reload resumes the count');
 await evaluate('pauseTimer();');
 const paused=await text('#display');await delay(1300);assert.equal(await text('#display'),paused,'Pause freezes the count');
 const saved=await evaluate('_records.reduce((sum,row)=>sum+(Number(row.secs)||0),0)');
 await evaluate('endSession();');
 assert.equal(await text('#display'),'00:00');assert.equal(await evaluate('_records.reduce((sum,row)=>sum+(Number(row.secs)||0),0)'),saved,'Stop keeps the recorded hours');

 // Phone width: controls still fit on one row without overflow.
 await load(true);
 const row=await evaluate("(()=>{const r=document.querySelector('.controls');const b=document.getElementById('stopwatchBtn').getBoundingClientRect();return {overflow:r.scrollWidth>r.clientWidth+1,visible:b.width>0,right:b.right,width:innerWidth};})()");
 assert.ok(row.visible&&!row.overflow&&row.right<=row.width,'Controls fit at phone width: '+JSON.stringify(row));
 await shot('phone-idle');

 // Switching back restores the Pomodoro countdown.
 await load(false);await evaluate("document.getElementById('stopwatchBtn').click()");
 assert.equal(await evaluate('stopwatchMode'),false);assert.equal(await text('#display'),'25:00');assert.equal(await text('#mode-label'),'Focus mode');
 assert.deepEqual(errors,[],'No uncaught page errors');
 console.log('Passed website stopwatch: toggle, no breaks, hour display, records/task credit, no task pause, reload, pause/stop, phone fit, switch back. Screenshots: '+out);
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{try{await send('Browser.close')}catch{}ws?.close();chrome?.kill();server.close();});
