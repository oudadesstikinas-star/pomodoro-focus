const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let now=1700000000000,completed=0,credited=0,starts=0,sounds=0;class Clock extends Date{static now(){return now}}
 const memory=new Map(),native=[],timers=[],node={classList:{add(){},remove(){},toggle(){}},style:{}};
 const c={Date:Clock,Math,JSON,Promise,Map,Set,Object,window:{AndroidFocus:{finishTimer:id=>native.push(['finish',id]),cancelTimer:()=>native.push(['cancel'])}},
  document:{body:node,getElementById:()=>node},localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
  readRawStorage:k=>memory.get(k)||null,writeRawStorage:(k,v)=>{memory.set(k,v);return true},
  currentUser:{uid:'me'},fbDb:null,mode:'work',running:true,sessionPaused:false,remaining:1,interval:1,_todos:[],
  _strictSessionEnding:false,strictMode:'off',strictLockIn:false,strictSessionActive:false,strictBlockedApps:[],cycleCount:0,
  completedFocusContext:null,_autoNextRequest:null,_lastCompletedSessionId:'',_lastNativeAlarmEndedSessionId:'',_completionAlarmPrimedId:'',
  setInterval:()=>1,clearInterval(){},setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length},clearTimeout(){},
  authEpochNow:()=>1,authEpochStale:()=>false,reportError:(name,error)=>{if(error)throw error},
  strictIsLocked:()=>false,strictBridge:()=>null,strictOnSessionEnd(){},renderTodos(){},renderControls(){},syncMiniWindow(){},stopClockDialLoop(){},
  setMode:m=>c.mode=m,getDuration:()=>60,setRemaining:n=>c.remaining=n,applySessionTime:n=>credited+=n,
  persistRecords(){},persistTodos(){},publishStudyProgress(){},updateStats(){},renderRecords(){},renderActiveTaskPanel(){},getActiveTodo:()=>null,
  announceNewCheers(){},stopAlarmLoop(){},sessionTouchAction(){},sameTodoId:(a,b)=>a===b,
  onComplete(){completed++;c.queueNextPhase('short','Short break')},
  getSelectedAlarm:()=>({dur:3}),triggerAlarmOnce:()=>({dur:3}),playAlarmDefinition:()=>sounds++,
  showSessionCompletePrompt(){},showAlarmBanner(){},beginAlarmLoop(){},autoStart:false,continuousAlarm:false,
  startNextPhase(){starts++;c.pendingNext=null;c.running=true},pendingNext:null,
 };
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);const run=code=>vm.runInContext(code,c);
 run(slice('function normalizeStudyCredits(','function getCollStateObject('));
 run(slice('const SESSION_KEY=','/** The one place session seconds'));
 run(slice('const LIVE_SUB=','let taskStateUnsubscribe='));
 run(slice('function primeSessionCompletionAlarm(){','function resyncTimerFromClock(){'));
 run(slice('function advanceAutomaticallyAfterAlarm(','// ---- TIMER ----'));
 run("sessionBegin('work',2,null)");now+=2000;
 const done=run('JSON.parse(JSON.stringify(_session))');
 c.packet={session:null,completion:{session:done,completedBy:run('LIVE_TAB_ID'),nextMode:'short'}};
 run('_liveApplying=true;liveApplySession(packet);_liveApplying=false');
 assert.equal(completed,1,'A successful cloud completion must run completion effects on the owner');
 assert.equal(credited,2);assert.equal(c.running,false);assert.equal(c.pendingNext,'short');
 assert.ok(native.some(call=>call[0]==='finish'));assert.ok(!native.some(call=>call[0]==='cancel'),'Cloud acknowledgement cannot cancel the owner bell');
 run('_liveApplying=true;liveApplySession(packet);_liveApplying=false');assert.equal(completed,1,'The echoed completion cannot ring or count again');
 run("sessionBegin('short',60,null);running=true;liveApplySession(packet)");assert.equal(c.running,true,'An old completion cannot stop a newly started phase');
 // With no cloud response, the local owner still finishes and records once.
 c.fbDb={runTransaction(){}};c.liveSyncReady=()=>true;c.liveIsLeader=()=>true;c.liveSessionPush=async()=>null;
 run("sessionBegin('work',1,null);running=true");now+=1000;c.finishActiveSession();await flush();
 assert.equal(completed,2);assert.equal(credited,3);assert.equal(c.running,false);
 // Auto-start waits for real native playback, and ignores old callbacks.
 c.autoStart=true;c._lastCompletedSessionId='native-A';c.queueNextPhase('work','Focus');
 c.window.handleNativeAlarmEnded('old');assert.equal(starts,0);
 c.window.handleNativeAlarmEnded('native-A');assert.equal(starts,1);c.window.handleNativeAlarmEnded('native-A');assert.equal(starts,1);
 delete c.window.AndroidFocus;c.running=false;c.queueNextPhase('short','Short break');
 const scheduled=timers.at(-1);assert.ok(scheduled.ms>=3000,'The website lets the selected tone play before auto-starting');scheduled.fn();assert.equal(starts,2);
 c.running=false;c.autoStart=false;const count=timers.length;c.queueNextPhase('short','Short break');assert.equal(timers.length,count,'Manual choice remains paused');
 c.autoStart=true;c.continuousAlarm=true;c.queueNextPhase('work','Focus');assert.equal(timers.length,count,'Ring-until-stopped does not auto-advance');
 // An early deadline ring is not restarted when its cloud acknowledgement arrives.
 c.continuousAlarm=false;run("sessionBegin('work',1,null);_completionAlarmPrimedId='';");c.primeSessionCompletionAlarm();
 c._lastCompletedSessionId=run('_session.sessionId');run(slice('function triggerAlarmOnce(){','function stopAlarmLoop(){'));
 c.triggerAlarmOnce();assert.equal(sounds,1);c.triggerAlarmOnce();assert.equal(sounds,2,'Continuous alarm repetitions still ring after the first acknowledgement');
 console.log(file+': owner completion, one credit/bell, no canceled native ring, stale completion rejection, offline fallback and both next-phase preferences passed.');
}
})().catch(error=>{console.error(error);process.exitCode=1});
