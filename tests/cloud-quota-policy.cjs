const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let now=1792220000000,requests=0,disabled=0,enabled=0,uploads=0,restarts=0;
 const memory=new Map(),timers=new Map();let seq=0;
 class Clock extends Date{static now(){return now}}
 const make=()=>{
  const c={Date:Clock,Number,JSON,Math,Promise,Error,String,Array,Object,Map,Set,
   readRawStorage:key=>memory.get(key),writeRawStorage:(key,value)=>{memory.set(key,value);return true},
   setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),
   navigator:{onLine:true},window:{addEventListener(){}},currentUser:{uid:'me'},accountStateLoaded:true,currentSearchProfile:null,
   fbDb:{disableNetwork:async()=>disabled++,enableNetwork:async()=>enabled++},setAccountStatus(){},
   pushCloudState:async()=>{uploads++;return true},loadCloudState:async()=>{},startLiveSessionSync:()=>restarts++,
   syncFriendStudyStrip(){},startInboxPolling(){},startFriendProfileSync(){},
  };Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);vm.runInContext(slice('// Shared across tabs and reloads:','// Public totals must also'),c);return c;
 };
 const c=make();
 await assert.rejects(()=>c.cloudDeadline(()=>{requests++;return Promise.reject(Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'}))}));
 assert.equal(requests,1);assert.equal(disabled,1);assert.equal(c.cloudRequestsAllowed(),false);
 for(let i=0;i<100;i++)await assert.rejects(()=>c.cloudDeadline(()=>{requests++;return Promise.resolve()}),error=>error.cloudDeferred===true);
 assert.equal(requests,1,'No new Firestore requests during the quota pause');
 const until=c.cloudQuotaState().until;assert.equal(until-now,300000);
 await c.cloudObserveFailure(Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'}));
 assert.equal(c.cloudQuotaState().until,until,'Already in-flight failures do not keep postponing recovery');
 const reloaded=make();reloaded.cloudApplyQuotaPause();assert.equal(reloaded.cloudRequestsAllowed(),false,'Reload preserves the project-wide cooldown');
 assert.equal(reloaded.cloudRetryDelay(3000),300300);
 now=until+500;await c.cloudResumeAfterQuota();assert.equal(enabled,1);assert.equal(uploads,1);assert.equal(restarts,1);
 assert.equal(c.cloudRequestsAllowed(),true);
 await c.cloudDeadline(()=>Promise.reject(Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'}))).catch(()=>{});
 assert.equal(c.cloudQuotaState().until-now,600000,'A repeated quota refusal increases backoff');
 // SDK failures that arrive after our UI timeout still trip the quota guard.
 memory.clear();const late=make();let rejectOperation;
 const operation=late.cloudDeadline(()=>new Promise((_,reject)=>rejectOperation=reject));
 const timeout=[...timers.values()].at(-1);timeout.fn();await assert.rejects(()=>operation,/timed out/);
 rejectOperation(Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'}));await flush();
 assert.equal(late.cloudRequestsAllowed(),false);
 // Calls arriving together share one upload and one merged follow-up.
 let transactions=0,release;
 const p={Promise,Number,currentUser:{uid:'me'},authEpochNow:()=>1,authEpochStale:()=>false,
  cloudRequestsAllowed:()=>true,scheduleCloudSync(){},pushCloudStateOnce:async()=>{
   transactions++;if(transactions===1)await new Promise(resolve=>release=resolve);return true;
  }};
 Object.assign(p,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(p);vm.runInContext(slice('async function pushCloudState(options={}){','async function pushCloudStateOnce('),p);
 const first=p.pushCloudState();await flush();const burst=Array.from({length:100},()=>p.pushCloudState());
 assert.equal(transactions,1);release();await Promise.all([first,...burst]);assert.equal(transactions,2);
 // Automatic local checkpoint saves do not become full cloud uploads.
 let scheduled=0,localWrites=0;const row={date:'2026-10-17',secs:0,breakSecs:0};
 const r={Date:Clock,Math,Number,JSON,running:true,recordsDirty:false,todosDirty:false,_records:[row],_todos:[],lastTickCloudSyncAt:now,
  dailyGoalSecs:0,getToday:()=>row.date,getOrCreateRecordByDate:()=>row,touchRecordRow:x=>x,scheduleCloudSync:()=>scheduled++,
  sortRecordsDesc:x=>x,normalizeRecordRow:x=>x,normalizeTodoCollection:x=>x,
  store:{set:(key,value,opts={})=>{localWrites++;if(!opts.skipCloud)scheduled++}},KEYS:{REC:'records',TODO:'todos'}};
 Object.assign(r,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(r);vm.runInContext(slice('function incrementDailyRecord(','function startGoalProgress('),r);
 vm.runInContext(slice('function persistRecords(){','function addRecord('),r);
 vm.runInContext(slice('function persistTodos(', '/* ====================================================================\n   Focus XP'),r);
 for(let i=1;i<=180;i++){now+=1000;r.incrementDailyRecord(1);if(i%10===0){r.persistRecords();r.todosDirty=true;r.persistTodos({progressOnly:true})}}
 assert.equal(row.secs,180);assert.equal(localWrites,36);assert.ok(scheduled<=3,'Three minutes of recording schedules at most three background uploads');
 const beforeStop=scheduled;r.running=false;r.recordsDirty=true;r.persistRecords();assert.ok(scheduled>beforeStop,'A stopped session still publishes its final save');
 // Confirmed saved ownership is usable while a quota outage prevents cloud reads.
 const owner={_session:{sessionId:'owned'},_sessionRestoredMirror:false,cloudRequestsAllowed:()=>false,liveOwnsSession:()=>true};
 Object.assign(owner,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(owner);vm.runInContext(slice('function liveIsLeader(){','/* Which session this device banked'),owner);
 assert.equal(owner.liveIsLeader(),true,'The existing local owner keeps recording through a quota outage');
 console.log(file+': quota pause/reload/backoff/recovery, late failures, burst coalescing, local durability and offline ownership passed.');
}
})().catch(error=>{console.error(error);process.exitCode=1});
