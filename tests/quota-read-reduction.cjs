const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start,a);return html.slice(start,end);};
 let now=1792220000000;class Clock extends Date{static now(){return now}}
 const c={Date:Clock,Math,JSON,Number,String,Object,Array,Map,Set,Promise,window:{addEventListener(){}},document:{visibilityState:'visible',addEventListener(){}},navigator:{onLine:true},setInterval(){},
  getToday:()=> '2026-10-17',formatDateKey:()=> '2026-10-12',getStartOfWeek:d=>d,isValidDateKey:k=>/^\d{4}-\d{2}-\d{2}$/.test(k),
  privacyShowStats:true,privacyShowStreak:true,currentUser:{uid:'me'},accountStateLoaded:true,authEpochNow:()=>1,authEpochStale:()=>false,cloudRequestsAllowed:()=>true,cloudDeadline:fn=>typeof fn==='function'?fn():fn};
 vm.createContext(c);vm.runInContext(slice('// App activity is separate from focus time','function normalizeStudyPresence('),c);
 vm.runInContext(slice('function normalizeStudyPresence(','let _profilePublishedForUid='),c);

 // A running day's growing minutes are extrapolated by friends, so they are
 // published at most every five minutes; state changes publish immediately.
 let writes=0,remote=null;
 c.fbDb={collection:()=>({doc:()=>({})}),runTransaction:async fn=>fn({get:async()=>({exists:!!remote,data:()=>remote}),set:(ref,data)=>{writes++;remote=data;}})};
 const live={running:true,sessionId:'S',atMs:now,untilMs:now+1500000,offsetMinutes:0};
 const profile=(secs,extra={})=>({showStats:true,currentStreak:1,dailyGraph:[{date:'2026-10-17',secs,live:{...live,...extra}}]});
 await c.writePublicProfile('me',profile(600),{progressOnly:true});assert.equal(writes,1);
 for(let minute=1;minute<5;minute++){now+=60000;await c.writePublicProfile('me',profile(600+minute*60),{progressOnly:true});}
 assert.equal(writes,1,'Four minutes of a running session cause no extra profile writes');
 now+=61000;await c.writePublicProfile('me',profile(905),{progressOnly:true});assert.equal(writes,2,'A five-minute correction is published');
 now+=1000;await c.writePublicProfile('me',profile(906,{running:false,untilMs:now}),{progressOnly:true});assert.equal(writes,3,'Pausing publishes at once');
 now+=1000;await c.writePublicProfile('me',profile(1200,{running:false,untilMs:now-1000}),{progressOnly:true});assert.equal(writes,4,'An idle total change publishes at once');
 now+=1000;await c.writePublicProfile('me',profile(1200,{untilMs:now+600000}),{progressOnly:true});assert.equal(writes,5,'Starting publishes at once');
 now+=60000;await c.writePublicProfile('me',profile(1260,{untilMs:now-60000+600000}),{progressOnly:true,force:true});assert.equal(writes,6,'Forced publishes are never throttled');

 // Presence: one heartbeat per five minutes; show/hide only on a real change.
 let beats=0;c.publishStudyProgress=()=>{beats++;};
 vm.runInContext('_activityLastPublished=Date.now();_activityLastOnline=true;_activityClosing=false;',c);
 now+=60000;c.activityPresenceBeat();assert.equal(beats,0,'No heartbeat after one minute');
 c.activityPresenceBeat(true);assert.equal(beats,0,'Becoming visible while already online does not write');
 c.document.visibilityState='hidden';c.activityPresenceBeat(true);assert.equal(beats,1,'Hiding publishes offline at once');
 c.document.visibilityState='visible';vm.runInContext('_activityLastPublished=Date.now();_activityLastOnline=true;',c);
 now+=300000;c.activityPresenceBeat();assert.equal(beats,2,'The five-minute heartbeat publishes');

 // Stopping the task pauses the Pomodoro; only the timer's Stop resets it.
 const t={running:true,_session:{sessionId:'S'},todosDirty:false,paused:0,ended:0,strictIsLocked:()=>false,ensureTodoAccess:()=>true,
  renderTodos(){},renderActiveTaskPanel(){},persistTodos(){},startTodoFocus(){}};
 const task={id:7,active:true};t.materializeTodo=()=>task;
 t.pauseTimer=()=>{t.paused++;t.running=false;};t.endSession=()=>{t.ended++;t._session=null;};
 vm.createContext(t);vm.runInContext(slice('function toggleTodoFocus(','function startTodoFocus('),t);
 t.toggleTodoFocus(7);
 assert.equal(t.paused,1,'Stopping a running task pauses the timer');assert.equal(t.ended,0,'Stopping a task does not reset the Pomodoro');
 assert.ok(t._session,'The paused session and its remaining time are kept');assert.equal(task.active,false);
 task.active=true;t.toggleTodoFocus(7);assert.equal(t.paused,1,'A paused timer is left paused');assert.equal(t.ended,0);
 assert.match(slice('function limitSessionToActiveTask(','function syncNativeTimer('),/_session\.taskId=getActiveTodo\(\)\?\.id\|\|null/,'Continue rebinds the session to the active task');

 // Inbox: the listener carries cheers; the poll only refreshes friend activity.
 assert.match(html,/const INBOX_POLL_MS=600000;/);
 const polling=slice('function startInboxPolling(','function inboxMarkup(');
 assert.doesNotMatch(polling,/(^|[^\w])loadInbox\(\)/,'Starting the inbox does not re-query cheers the listener already reads');
 assert.match(polling,/refreshFriendActivityFeed\(\)/);
 const i={_inboxLive:true,_inboxFeed:[],loaded:0,feeds:0,rebuilt:0,fbDb:{},currentUser:{uid:'me'},cloudRequestsAllowed:()=>true,Promise};
 i.loadInbox=async()=>{i.loaded++;};i.loadFriendActivity=async()=>{i.feeds++;return [];};i.rebuildInbox=()=>{i.rebuilt++;};
 vm.createContext(i);vm.runInContext(slice('async function refreshFriendActivityFeed(','function inboxSeenMs('),i);
 vm.runInContext('_inboxLive=true',i);await i.refreshFriendActivityFeed();assert.deepEqual([i.loaded,i.feeds],[0,1],'A live listener means only activity is fetched');
 vm.runInContext('_inboxLive=false',i);await i.refreshFriendActivityFeed();assert.equal(i.loaded,1,'A refused listener falls back to the full poll');

 // Hidden tabs release friend listeners but keep the circles they show.
 const strip=slice('const _friendStudyProfiles=new Map()','function friendStudySeconds(');
 const s={Map,clearTimeout(){},document:{visibilityState:'hidden'}};vm.createContext(s);
 vm.runInContext(strip+';_friendStudyListeners.set("a",{unsubscribe(){globalThis.released=(globalThis.released||0)+1;}});_friendStudyProfiles.set("a",{});',s);
 vm.runInContext('pauseFriendStudyListeners()',s);
 assert.equal(s.released,1);assert.equal(vm.runInContext('_friendStudyListeners.size',s),0);assert.equal(vm.runInContext('_friendStudyProfiles.size',s),1);

 // Tick-driven account uploads run every five minutes.
 assert.match(html,/if\(Date\.now\(\)-lastTickCloudSyncAt>300000\)\{/);
 console.log(file+': throttled progress/presence writes, task stop pause, listener-only inbox and hidden-tab listener release passed.');
}
})().catch(error=>{console.error(error);process.exitCode=1;});
