const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const section=(a,b)=>{const start=html.indexOf(a);assert.ok(start>=0,a);const end=html.indexOf(b,start);assert.ok(end>start,b);return html.slice(start,end);};
let now=1700000000000;
class Clock extends Date{static now(){return now;}}
const storage=new Map();let completions=0,credits=0,listener;
function setup(){
 const node={style:{},classList:{toggle(){},remove(){},add(){}},removeAttribute(){}};
 const c={Date:Clock,Math,JSON,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  readRawStorage:k=>storage.get(k)||null,writeRawStorage:(k,v)=>storage.set(k,v),
  window:{},document:{body:node,getElementById:()=>node},mode:'work',running:false,sessionPaused:false,remaining:1500,interval:null,
  currentUser:{uid:'qa'},fbDb:null,_todos:[],strictMode:'off',strictLockIn:false,strictSessionActive:false,strictNativeStatus:null,strictBlockedApps:[],_strictSessionEnding:false,
  stopAlarmLoop(){},publishStudyProgress(){},syncMiniWindow(){},cycleCount:0,
  taskStateUnsubscribe:null,setInterval:()=>1,clearInterval(){},setTimeout:f=>f(),
  setRemaining:n=>{c.remaining=n;},getDuration:()=>1500,renderControls(){},startClockDialLoop(){},stopClockDialLoop(){},refreshStrictStatus(){},
  strictIsLocked:()=>false,strictBridge:()=>null,strictOnSessionStart(){},strictOnSessionEnd(){},updateFocusFlame(){},renderActiveTaskPanel(){},renderTodos(){},
  setMode:m=>{c.mode=m;},applySessionTime:n=>{credits+=n;},persistRecords(){},persistTodos(){},onComplete:()=>{completions++;},timerTick(){},
  reportError:(name,e)=>{if(e)throw Error(name+': '+e.message);},startTaskStateSync(){},stopTaskStateSync(){},authEpochNow:()=>1,authEpochStale:()=>false,
 };
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);vm.runInContext(section('function normalizeStudyCredits(','function getCollStateObject('),c);
 vm.runInContext(section("const SESSION_KEY=",'/** The one place session seconds'),c);
 vm.runInContext(section("const LIVE_SUB=",'let taskStateUnsubscribe='),c);
 vm.runInContext(section('function stopLiveSessionSync(){','function startTimer(){'),c);
 return {c,run:s=>vm.runInContext(s,c)};
}
let t=setup();t.run("sessionBegin('work',1500,null);liveMarkOwned()");const id=t.run('_session.sessionId');
now+=65000;t=setup();assert.equal(t.run('restoreActiveSession()'),true);
assert.equal(t.c.running,true);assert.equal(t.c.remaining,1435);assert.equal(t.run('_session.sessionId'),id);assert.equal(credits,65);
now+=10000;t.run('sessionPause()');assert.equal(t.run('sessionRemaining()'),1425);
now+=120000;t=setup();t.run('restoreActiveSession()');
assert.equal(t.c.running,false);assert.equal(t.c.sessionPaused,true);assert.equal(t.c.remaining,1425,'Paused reload must preserve remaining time');
now+=1000;t.run('sessionResumeLeg()');assert.equal(t.run('_session.sessionId'),id);
now+=10000;assert.equal(t.run('sessionRemaining()'),1415);

// Reject old pause/resume and null snapshots before altering leadership or UI.
const state=t.run('JSON.parse(JSON.stringify(_session))');
t.c.oldData={session:{...state,status:'paused',legStartWall:0,stateChangedAtWall:state.stateChangedAtWall-1000},actionAtWall:state.stateChangedAtWall-1000,leaderId:'old-tab',writerId:'old-tab'};
t.run('liveClaimLeadership();liveApplyRemote(oldData)');assert.equal(t.run('_session.status'),'running');assert.equal(t.run('liveIsLeader()'),true);
t.c.oldData={session:null,updatedAtWall:state.createdAtWall-1000,leaderId:'old-tab'};t.run('liveApplyRemote(oldData)');assert.equal(t.run('_session.sessionId'),id);
t.c.oldData={session:null,actionAtWall:now+1000,stoppedSessionId:'different-session'};t.run('liveApplyRemote(oldData)');assert.equal(t.run('_session.sessionId'),id);

// Never combine a banked duration from one leg with the anchor of another.
t.run('_session.accumulatedSecs=100;_session.creditedSecs=100;_session.legStartWall=Date.now()');
t.c.remote={session:{...state,accumulatedSecs:0,creditedSecs:100,legStartWall:now-100000},leaderId:'other',writerId:'other'};
t.run('liveApplySession(remote)');assert.equal(t.run('sessionElapsed()'),100,'Banked time and leg anchor must remain paired');

now+=1000;t.c.remote={session:{...state,status:'paused',accumulatedSecs:100,creditedSecs:100,legStartWall:0,stateChangedAtWall:now},actionAtWall:now,leaderId:'other',writerId:'other'};
t.run('liveApplyRemote(remote)');assert.equal(t.c.running,false);assert.equal(t.c.sessionPaused,true);assert.equal(t.c.remaining,1400);
now+=1000;t.c.remote={session:null,actionAtWall:now,stoppedSessionId:id,writerId:'other'};t.run('liveApplyRemote(remote)');assert.equal(t.run('_session'),null);
t=setup();t.run('restoreActiveSession()');t.c.remote={session:state,updatedAtWall:now+15000,writerId:'old-client'};
t.run('liveApplyRemote(remote)');assert.equal(t.run('_session'),null,'Stopped sessions cannot resurrect after reload');

// A fresh server snapshot must still be observed after ignoring the cache.
now+=1000;t.run("sessionBegin('work',1500,null);liveMarkOwned()");
t.c.fbDb={};t.c.liveDocRef=()=>({onSnapshot(options,callback){assert.equal(options.includeMetadataChanges,true);listener=callback;return ()=>{};},set:()=>Promise.resolve()});
t.run('startLiveSessionSync()');
listener({exists:true,metadata:{fromCache:true},data:()=>({session:null,updatedAtWall:now+1000})});
assert.ok(t.run('_session'));assert.equal(t.run('_liveReady'),false);
now+=1000;listener({exists:true,metadata:{fromCache:false},data:()=>({session:null,actionAtWall:now,stoppedSessionId:t.run('_session.sessionId'),writerId:'other'})});
assert.equal(t.run('_session'),null);assert.equal(t.run('_liveReady'),true);

// An expired cached copy must not ring before a newer server pause arrives.
storage.clear();now+=1000;t=setup();t.run("sessionBegin('work',60,null);liveMarkOwned()");
const cached=t.run('JSON.parse(JSON.stringify(_session))');now+=61000;t=setup();t.c.window.firebase={};
t.run('restoreActiveSession()');assert.ok(t.run('_session'));assert.equal(completions,0);assert.equal(t.run('liveIsLeader()'),false);
t.c.remote={session:{...cached,status:'paused',accumulatedSecs:10,creditedSecs:10,legStartWall:0,stateChangedAtWall:cached.createdAtWall+10000},actionAtWall:cached.createdAtWall+10000,writerId:'other',leaderId:'other',leaderBeatAt:now};
t.run('liveApplyRemote(remote)');assert.equal(t.c.sessionPaused,true);assert.equal(t.c.remaining,50);assert.equal(completions,0);

// Every stop path banks the running leg, including the task-list stop.
storage.clear();now+=1000;t=setup();t.run("sessionBegin('work',1500,null);liveMarkOwned();running=true");now+=10000;
t.c.announceNewCheers=()=>{};
vm.runInContext(section('function stopTimer(','function resetTimer(){'),t.c);
t.c.stopTimer();assert.equal(t.run('_session.status'),'paused');assert.equal(t.c.sessionPaused,true);assert.equal(t.c.remaining,1490);
now+=120000;t=setup();t.run('restoreActiveSession()');assert.equal(t.c.running,false);assert.equal(t.c.remaining,1490,'A stopped leg cannot keep counting in storage');

// Reload after the deadline completes once, without replaying on the next boot.
storage.clear();t=setup();t.run("sessionBegin('work',60,null);liveMarkOwned()");now+=61000;t=setup();t.run('restoreActiveSession()');
assert.equal(t.c.remaining,0);assert.equal(completions,1);t=setup();t.run('restoreActiveSession()');assert.equal(completions,1);

// Broken saved legs restore as an explicit pause that can be resumed.
storage.clear();t=setup();t.run("sessionBegin('work',60,null);liveMarkOwned();_session.legStartWall=0;sessionWrite()");
t=setup();t.run('restoreActiveSession()');assert.equal(t.c.running,false);assert.equal(t.c.sessionPaused,true);
t.run('sessionResumeLeg()');now+=1000;assert.equal(t.run('sessionRemaining()'),59);
// A backwards clock is re-anchored while retaining earned seconds.
t.run('_session.accumulatedSecs=10;_session.creditedSecs=10;_session.legStartWall=Date.now()+600000');
t.run('sessionCredit()');now+=2000;assert.equal(t.run('sessionRemaining()'),48);

// Calling Start on an already running session must preserve its time anchor.
t.c.resyncTimerFromClock=()=>{};t.run("sessionBegin('work',1500,null);running=true");const leg=t.run('_session.legStartWall');now+=10000;
vm.runInContext(section('function startTimer(){','/* One tick.'),t.c);t.c.startTimer();assert.equal(t.run('_session.legStartWall'),leg);

(async()=>{
 let resolveRender,resolveResume,plays=0,closed=0;
 const a={dur:1,fn(){plays++;}};
 Object.assign(t.c,{audioCtx:null,alarmLoopTimer:null,alarmRevealTimer:null,activeNotification:null,alarmAwaitingStop:null,_alarmAudioEl:null,
  clearTimeout(){},getCtx:()=>({state:'suspended',resume:()=>new Promise(r=>resolveResume=r)}),getAlarmAudioEl:()=>({play(){plays++;return Promise.resolve();}}),
  renderAlarmWav:()=>new Promise(r=>resolveRender=r),});
 vm.runInContext(section('let _alarmPlaybackGeneration=','/** Render the chosen alarm'),t.c);
 vm.runInContext(section('function stopAlarmLoop(){','function beginAlarmLoop('),t.c);
 t.c.playAlarmDefinition(a);t.c.stopAlarmLoop();resolveRender('alarm.wav');await new Promise(r=>setImmediate(r));assert.equal(plays,0,'Dismissed pending WAV must not play');
 t.c.playAlarmLive(a);t.c.stopAlarmLoop();resolveResume();await new Promise(r=>setImmediate(r));assert.equal(plays,0,'Dismissed pending AudioContext resume must not ring');
 t.c.audioCtx={close(){closed++;return Promise.resolve();}};t.c.stopAlarmLoop();assert.equal(closed,1);
 let notificationOptions;
 function Notice(title,options){notificationOptions=options;}Notice.permission='granted';
 Object.assign(t.c,{HAS_NATIVE_ANDROID_NOTIFICATIONS:false,Notification:Notice,notifEnabled:true,continuousAlarm:false,notificationTargetUrl:()=>'/'});
 t.c.window.Notification=Notice;
 vm.runInContext(section('function sendNotif(title,body){','function handleNativeNotificationPermission('),t.c);
 t.c.sendNotif('Focus done!','Finished');assert.equal(notificationOptions.silent,true,'Completion notice cannot add a notification-channel ring');
 console.log('Passed website running/paused reload, stale sync rejection, paired timing, fresh server sync, stop persistence, one completion, repeated Start and cancelled pending audio.');
})().catch(e=>{console.error(e);process.exitCode=1;});
