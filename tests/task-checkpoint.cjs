const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let now=1700000000000,nativeFired=0,nativeCancelled=0,prompts=0;const schedules=[],memory=new Map();
 class Clock extends Date{static now(){return now}}
 let task={id:7,durationMin:30,spentSecs:1500,active:true};
 const c={Date:Clock,Math,JSON,window:{AndroidFocus:{finishTimer(){nativeFired++},schedule(...args){schedules.push(args);return true},cancelTimer(){nativeCancelled++}}},
  localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
  currentUser:{uid:'me'},fbDb:null,mode:'work',_strictSessionEnding:false,_liveRevision:0,_liveReady:false,
  _liveActionId:'running-action',_liveAction:null,_liveApplying:false,_sessionActionAt:0,_sessionStoppedId:'',_liveSequence:0,
  getActiveTodo:()=>task,getTodoTargetSecs:t=>t.durationMin*60,sessionTouchAction(){},liveSessionPush(){},cacheNativeAlarm:async()=>{},syncNativeAuthority(){},
  liveSyncReady:()=>false,liveIsLeader:()=>true,continuousAlarm:false,autoStart:true,reportError:(name,e)=>{if(e)throw e},
  stopTimer(preserve){assert.equal(preserve,true,'The native task ring must survive pausing');c.running=false;c.sessionPaused=true;},
  showSessionCompletePrompt(){prompts++},running:true,sessionPaused:false,
 };
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);
 vm.runInContext(section('function sessionElapsed(','/** True once for a given session'),c);
 vm.runInContext(section('function syncNativeTimer(){','function syncNativeAuthority(){'),c);
 c._session={mode:'work',sessionId:'same-session',plannedSecs:3000,focusDurationSecs:3000,taskId:7,status:'running',legStartWall:now,accumulatedSecs:0,creditedSecs:0};
 c.sessionWrite=()=>memory.set('session',JSON.stringify(c._session));
 c.syncNativeTimer();assert.equal(schedules[0][1],now+300000);assert.equal(schedules[0][2],'Task goal reached');assert.equal(schedules[0][3],true);
 now+=900000;let delta=c.sessionCredit();task.spentSecs+=delta;assert.equal(delta,300,'Suspended time is credited only up to the goal');
 assert.equal(c.pauseAtTaskCheckpoint(),true);assert.equal(task.spentSecs,1800);assert.equal(c.sessionRemaining(),2700);assert.equal(c._session.plannedSecs,3000);
 assert.equal(c._session.taskGoalBaseActionId,'running-action');assert.equal(nativeFired,1);assert.equal(nativeCancelled,0);assert.equal(prompts,1);
 c._session=JSON.parse(memory.get('session'));now+=1800000;assert.equal(c.sessionRemaining(),2700,'A restored checkpoint remains paused with its original countdown');
 task.continuePastTarget=true;c._session.taskGoalPaused=false;c._session.status='running';c._session.legStartWall=now;
 now+=12000;delta=c.sessionCredit();task.spentSecs+=delta;assert.equal(delta,12);assert.equal(task.spentSecs,1812);assert.equal(c.sessionRemaining(),2688);assert.equal(c._session.sessionId,'same-session');
 c.syncNativeTimer();assert.equal(schedules[1][1],now+2688000,'Continue schedules the original focus remainder');
 task={id:8,durationMin:90,spentSecs:0};c._session={...c._session,taskId:8,creditedSecs:0,accumulatedSecs:0,legStartWall:now,taskCheckpointAt:0,taskCheckpointTarget:0};
 now+=3000000;delta=c.sessionCredit();task.spentSecs+=delta;assert.equal(delta,3000);assert.equal(c.pauseAtTaskCheckpoint(),false,'A longer task cannot replace the chosen focus completion');
 console.log(file+': delayed catch-up, exact task credit, persisted pause, native alarm preservation and same-session continuation passed.');
}
