const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const section=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start,a);return html.slice(start,end);};
 let now=Date.parse('2026-10-17T03:00:00Z'),recorded=0,task=0,listener,remote=null,heldGet,deadlineReject;
 class Clock extends Date{static now(){return now;}}
 const memory=new Map(),errors=[],node={classList:{add(){},remove(){},toggle(){}},style:{}};
 let hang=false;
 const ref={onSnapshot(options,next){listener=next;return()=>{};}};
 const c={Date:Clock,Math,Number,JSON,Promise,Map,Set,String,Array,
  window:{},document:{body:node,getElementById:()=>node},
  localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
  readRawStorage:k=>memory.get(k),writeRawStorage:(k,v)=>memory.set(k,v),
  currentUser:{uid:'me'},mode:'work',running:true,sessionPaused:false,remaining:3600,interval:1,cycleCount:0,
  strictMode:'off',strictLockIn:false,strictSessionActive:false,strictBlockedApps:[],_strictSessionEnding:false,
  _todos:[],authEpochNow:()=>1,authEpochStale:()=>false,
  reportError:(name,error)=>errors.push({name,message:error?.message}),
  setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},
  cloudDeadline:operation=>{if(typeof operation==='function')operation=operation();return hang?new Promise((resolve,reject)=>{deadlineReject=reject;operation.then(resolve,reject);}):operation},
  setRemaining:s=>c.remaining=s,getDuration:()=>3600,renderControls(){},syncMiniWindow(){},
  startClockDialLoop(){},stopClockDialLoop(){},strictBridge:()=>null,strictIsLocked:()=>false,
  strictOnSessionStart(){},strictOnSessionEnd(){},stopAlarmLoop(){},updateFocusFlame(){},renderActiveTaskPanel(){},renderTodos(){},
  persistRecords(){},persistTodos(){},updateStats(){},renderRecords(){},getActiveTodo:()=>({id:1,durationMin:120,spentSecs:task}),
  getTodoTargetSecs:()=>7200,applySessionTime:n=>{recorded+=n;task+=n;},publishStudyProgress(){},
  _heavyUiAt:0,HEAVY_UI_EVERY_MS:5000,lastRecordPersistAt:0,_signedOutSessionHalted:false,
  fbAuth:null,authRestoreHintActive:false,continuousAlarm:false,autoStart:false,
  sameTodoId:(a,b)=>String(a)===String(b),startTaskStateSync(){},stopTaskStateSync(){},
 };
 c.fbDb={runTransaction:async callback=>callback({
  get:async()=>{if(hang)await new Promise(resolve=>heldGet=resolve);return{exists:!!remote,data:()=>remote};},
  set:(unused,value)=>{remote=JSON.parse(JSON.stringify(value));}
 })};
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);vm.runInContext(section('function normalizeStudyCredits(','function getCollStateObject('),c);const run=code=>vm.runInContext(code,c);
 run(section('const SESSION_KEY=','/** The one place session seconds'));
 run(section('const LIVE_SUB=','function syncLiveAccountRecords('));
 run(section('function stopLiveSessionSync(){','function startTimer(){'));
 run(section('function timerTick(){','/** The single exit'));
 c.liveDocRef=()=>ref;
 run("sessionBegin('work',3600,1)");
 now+=600000;c.timerTick();
 assert.equal(recorded,600,'Ten minutes are recorded before the first server snapshot');
 assert.equal(task,600,'The task advances with the recorded study time');assert.equal(c.remaining,3000);
 run('_liveReady=true');hang=true;const first=c.liveSessionPush({force:true});await flush();
 now+=5000;c.timerTick();assert.equal(recorded,605,'Recording continues during a hung transaction');
 deadlineReject(new Error('deadline-exceeded'));await first;hang=false;
 const retry=await c.liveSessionPush({force:true});assert.equal(retry.accepted,true,'A timeout releases the queue for retry');
 const acceptedAction=remote.syncState.actionId;
 heldGet();await flush();assert.equal(remote.syncState.actionId,acceptedAction,'A timed out callback cannot overwrite the retry');
 now+=5000;c.timerTick();assert.equal(recorded,610,'Acknowledgement does not lose or duplicate provisional time');
 // A different screen mirrors the same session and cannot claim its seconds.
 c.packet={...remote.syncState,writerId:'other',leaderId:'other',sequence:remote.syncState.sequence+1};
 run('_localStartedSessionId="";liveApplyRemote(packet)');
 now+=60000;c.timerTick();assert.equal(recorded,610,'A follower never duplicates recorded time');
 // A server document removed since the last visit must reset the old revision.
 remote=null;run("sessionBegin('work',3600,1);_liveRevision=9;startLiveSessionSync()");
 listener({exists:false,metadata:{fromCache:false,hasPendingWrites:false}});await flush();
 assert.equal(remote.syncState.revision,1,'An empty server accepts a session after stale local revisions');
 assert.equal(run('liveIsLeader()'),true);

 // A mirroring account must receive daily records as well as tasks. Exercise
 // the actual record persistence guard so the fix survives a reload.
 let accountListener,persisted=0,snapshots=0,published=0;
 const r={Date,Math,Number,String,JSON,Array,Map,Set,setTimeout:()=>1,clearTimeout(){},dailyGoalSecs:7200,
  currentUser:{uid:'me'},accountStateLoaded:true,_records:[{date:'2026-10-17',secs:0}],_todos:[],
  isApplyingCloud:false,recordsDirty:false,authEpochNow:()=>1,authEpochStale:()=>false,
  fbDb:{collection:()=>({doc:()=>({onSnapshot:callback=>{accountListener=callback;return()=>{};}})})},
  setSectionTimestamp(){},getSectionTimestamp:()=>0,
  persistRecords(){assert.equal(r.recordsDirty,true);persisted++;r.recordsDirty=false;},
  persistStateSnapshot(){snapshots++;},updateStats(){},renderRecords(){},publishStudyProgress(){published++;},
  reportError(){},pad:n=>String(n).padStart(2,'0')};
 r.cloudRequestsAllowed=()=>true;Object.assign(r,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(r);
 vm.runInContext(section('function normalizeGoalEntry(','function getCollStateObject('),r);
 vm.runInContext(section('function mergeRecordsForCloud(','function mergeCloudStateForUpload('),r);
 vm.runInContext(section('function syncLiveAccountRecords(','function stopLiveSessionSync(){'),r);
 r.startOwnSharingSync=()=>{};r.startTaskStateSync();accountListener({exists:true,data:()=>({state:{records:[{date:'2026-10-17',secs:4500}]}})});
 assert.equal(r._records[0].secs,4500);assert.equal(persisted,1);assert.equal(snapshots,1);assert.equal(published,1);
 accountListener({exists:true,data:()=>({state:{records:[{date:'2026-10-17',secs:0}]}})});
 assert.equal(r._records[0].secs,4500,'A late account snapshot cannot remove earned minutes');
 assert.equal(r.isApplyingCloud,false);assert.equal(persisted,1);

 // Execute public publishing against a transaction store: an older screen
 // uploads zero after another screen has published more than an hour.
 let publicDoc=null;
 const p={Date,Math,Number,Map,Array,String,JSON,privacyShowStats:true,currentUser:{uid:'me'},
  authEpochNow:()=>1,authEpochStale:()=>false,getToday:()=> '2026-10-17',
  formatDateKey:date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`,
  getStartOfWeek:date=>{date.setDate(date.getDate()-(date.getDay()+6)%7);return date;},
  isValidDateKey:key=>/^\d{4}-\d{2}-\d{2}$/.test(key||''),
  fbDb:{collection:()=>({doc:()=>({})}),runTransaction:async callback=>callback({get:async()=>({exists:!!publicDoc,data:()=>publicDoc}),set:(r,value)=>publicDoc={...publicDoc,...value}})}
 };
 p.cloudRequestsAllowed=()=>true;p.cloudDeadline=operation=>typeof operation==='function'?operation():operation;Object.assign(p,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(p);vm.runInContext(section('function normalizeStudyPresence(','function mergePublicStudyStats('),p);vm.runInContext(section('function mergePublicStudyStats(','let _profilePublishedForUid='),p);
 await p.writePublicProfile('me',{showStats:true,dailyGraph:[{date:'2026-10-17',secs:4500}],totalStudyTime:4500});
 await p.writePublicProfile('me',{showStats:true,dailyGraph:[{date:'2026-10-17',secs:0}],totalStudyTime:0});
 assert.equal(publicDoc.totalStudyTime,4500);assert.equal(publicDoc.dailyGraph[0].secs,4500,'A stale publisher cannot zero a friend\'s time');
 assert.equal(publicDoc.weeklyStudyTime,4500);assert.equal(publicDoc.monthlyStudyTime,4500);
 p.privacyShowStats=false;await p.writePublicProfile('me',{dailyGraph:[{date:'2026-10-17',secs:5000}]});
 assert.equal(publicDoc.showStats,false);assert.equal(publicDoc.dailyGraph.length,0,'Revoked sharing clears public time');

 const chart={Math,Array,escapeHtml:String,formatTime:s=>s+'s'};Object.assign(chart,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(chart);
 vm.runInContext(section('function fsSmoothPath(','function fsCardsMarkup('),chart);
 for(const length of [7,12,28,31,60]){
  const markup=chart.fsTrendMarkup(Array.from({length},(_,i)=>({secs:i+1,label:'Day '+i,full:'Day '+i})), 'qa');
  assert.match(markup,/width="340" height="190" viewBox="0 0 340 190"/,'Every range shares the weekly proportions');
  assert.doesNotMatch(markup,/min-width:[1-9]/,'No range forces a wider SVG');
 }
 console.log(file+': ten-minute delayed sync, task recording, hung transaction recovery, late callback, follower protection, empty server recovery, stale public totals/privacy and stable chart geometry passed.');
}
})().catch(error=>{console.error(error);process.exitCode=1;});
