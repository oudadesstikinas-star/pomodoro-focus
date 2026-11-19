const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let elapsed=0,starts=0,closed=0;
 const task={id:7,text:'Read',spentSecs:3000,durationMin:50,done:true,doneAt:'today',active:false};
 const ctx={running:false,sessionPaused:false,remaining:0,pendingNext:'short',mode:'work',_session:null,
  completedFocusContext:{taskId:7,elapsedSecs:3000,durationSecs:1500},_todos:[task],todosDirty:false,
  document:{getElementById:()=>({classList:{remove(){}},textContent:'',style:{}})},
  stopAlarmLoop(){},sameTodoId:(a,b)=>String(a)===String(b),persistTodos(){},renderTodos(){},reportError(e){throw Error(e)},
  sessionClear(){ctx._session=null},setMode(m){ctx.mode=m},getDuration:()=>1800,setRemaining(s){ctx.remaining=s},
  startTimer(){elapsed=0;starts++;ctx.running=true;ctx._session={plannedSecs:1500};},sessionWrite(){},sessionRemaining:()=>1500,
  sessionElapsed:()=>elapsed,liveSessionPush(){},syncMiniWindow(){},getActiveTodo:()=>task,getTodoTargetSecs:t=>t.durationMin*60,
  getToday:()=> 'today',strictReminderBridge:()=>null,startNextPhase(){ctx.mode=ctx.pendingNext;ctx.pendingNext=null;ctx.running=true},
  pauseTimer(){ctx.running=false;ctx.sessionPaused=true},resumeTimer(){ctx.running=true;ctx.sessionPaused=false},endSession(){ctx.running=false;ctx.sessionPaused=false;ctx._session=null},
 };
 Object.assign(ctx,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(ctx,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(ctx);
 vm.runInContext(slice('function keepGoingNow(){','function showSessionCompletePrompt('),ctx);
 vm.runInContext(slice('function timerDisplaySeconds(){','function miniModeText(){'),ctx);
 vm.runInContext(slice('function incrementActiveTodoProgress(','// The round button'),ctx);
 assert.equal(ctx.timerDisplaySeconds(),0,'Completion shows zero instead of accumulated task time');
 ctx.keepGoingNow();assert.equal(task.spentSecs,3000);assert.equal(task.done,false);assert.equal(task.active,true);
 assert.equal(ctx.timerDisplaySeconds(),1500,'Keep going starts a new countdown with the original duration');
 elapsed=12;ctx.remaining=1488;ctx.incrementActiveTodoProgress(12);assert.equal(task.spentSecs,3012);assert.equal(ctx.timerDisplaySeconds(),1488);
 assert.equal(ctx._session.continuedFocus,undefined,'Fresh sessions do not display accumulated elapsed time');
 assert.equal(task.done,false,'Overtime must not immediately complete and deactivate the task again');
 ctx.keepGoingNow();assert.equal(starts,1,'Repeated action must not start a second session');
 ctx.running=false;ctx.pendingNext='short';ctx.takeABreak();assert.equal(ctx.mode,'short');assert.equal(ctx.running,true);
 const nodes=new Map(['mini-main','mini-stop','mini-time','mini-mode','mini-bar-fill'].map(id=>[id,{style:{},textContent:'',listeners:{},addEventListener(e,fn){this.listeners[e]=fn}}]));
 const doc={title:'',head:{appendChild(){}},body:{innerHTML:''},createElement:()=>({}),getElementById:id=>nodes.get(id)};
 const win={document:doc,closed:false,addEventListener(){}};
 Object.assign(ctx,{MINI_STYLE:'',MINI_BODY:'',miniCanvas:null,miniWin:win,applyMiniBackground(){},miniProgress:()=>1,miniModeText:()=> 'Focus',closeMiniWindow(){closed++}});
 vm.runInContext(slice('function paintMiniDocument(win){','/** Restate the mini'),ctx);
 vm.runInContext(slice('function syncMiniWindow(){','function startMiniSync(){'),ctx);
 ctx.paintMiniDocument(win);ctx.running=false;ctx.pendingNext='short';ctx.remaining=0;ctx.sessionPaused=false;ctx.syncMiniWindow();
 assert.equal(nodes.get('mini-main').textContent,'Take a break');assert.equal(nodes.get('mini-stop').textContent,'Keep going');
 nodes.get('mini-main').listeners.click();assert.equal(ctx.running,true);assert.equal(closed,0);
 ctx.running=false;ctx.pendingNext='short';ctx.completedFocusContext={taskId:7,elapsedSecs:3012,durationSecs:1500};ctx.remaining=0;
 nodes.get('mini-stop').listeners.click();assert.equal(ctx.running,true);assert.equal(closed,0);assert.equal(ctx.timerDisplaySeconds(),1500);
 assert.equal(nodes.get('mini-main').textContent,'Pause');assert.equal(nodes.get('mini-stop').style.display,'none');
 nodes.get('mini-main').listeners.click();assert.equal(ctx.sessionPaused,true);
 assert.equal(nodes.get('mini-main').textContent,'Continue');assert.equal(nodes.get('mini-stop').textContent,'Stop');assert.equal(nodes.get('mini-stop').style.display,'');
 nodes.get('mini-main').listeners.click();assert.equal(ctx.running,true);assert.equal(nodes.get('mini-stop').style.display,'none');
 nodes.get('mini-main').listeners.click();nodes.get('mini-stop').listeners.click();assert.equal(ctx.running,false);assert.equal(ctx._session,null);assert.equal(closed,0);
 task.spentSecs=600;task.durationMin=30;ctx.completedFocusContext={taskId:7,durationSecs:600};ctx.keepGoingNow();
 assert.equal(task.continuePastTarget,false,'A short Pomodoro completion must not dismiss a task goal that has not been reached');
}
console.log('Passed zero at completion, fresh countdown, preserved task progress, repeated-action guard, break handoff and both mini completion buttons.');
