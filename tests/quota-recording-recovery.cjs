const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const section=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start,a);return html.slice(start,end)};
 let now=Date.parse('2026-10-17T03:00:00Z'),allowed=true;
 class Clock extends Date{static now(){return now}}
 const memory=new Map(),tabMemory=new Map();
 const storage=map=>({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)});
 function boot(tab=tabMemory){
  const node={classList:{add(){},remove(){},toggle(){}},style:{}};
  const c={Date:Clock,Math,Number,String,JSON,Array,Map,Set,Object,Promise,
   localStorage:storage(memory),sessionStorage:storage(tab),readRawStorage:key=>memory.get(key)??null,
   writeRawStorage:(key,value)=>{memory.set(key,value);return true},removeRawStorage:key=>memory.delete(key),
   window:{firebase:{}},document:{body:node,getElementById:()=>node},navigator:{onLine:true},
   currentUser:{uid:'me'},loadedOwnerUid:'me',_records:[],_studyCredits:{},_todos:[],dailyGoalSecs:0,
   fbDb:{runTransaction:()=>new Promise(()=>{})},fbAuth:null,mode:'work',running:false,remaining:3600,interval:null,sessionPaused:false,
   strictMode:'off',strictLockIn:false,strictSessionActive:false,strictBlockedApps:[],strictNativeStatus:null,_strictSessionEnding:false,
   authEpochNow:()=>1,authEpochStale:()=>false,cloudRequestsAllowed:()=>allowed,cloudRetryDelay:n=>n,
   setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},cloudDeadline:p=>typeof p==='function'?p():p,
   reportError:(name,error)=>{if(error)throw error},setRemaining:n=>{c.remaining=n},getDuration:()=>3600,
   setMode:m=>{c.mode=m},renderControls(){},startClockDialLoop(){},stopClockDialLoop(){},refreshStrictStatus(){},
   strictIsLocked:()=>false,strictBridge:()=>null,strictOnSessionStart(){},strictOnSessionEnd(){},stopAlarmLoop(){},
   publishStudyProgress(){},updateStats(){},renderRecords(){},renderActiveTaskPanel(){},renderTodos(){},updateFocusFlame(){},syncMiniWindow(){},
   startTaskStateSync(){},stopTaskStateSync(){},persistRecords(){},persistTodos(){},markCloudPending:uid=>memory.set('pending:'+uid,'yes'),
   getActiveTodo:()=>c._todos.find(todo=>todo.active),getTodoTargetSecs:todo=>todo.durationMin*60,
   incrementDailyRecord:(focus,rest,date)=>{let row=c._records.find(row=>row.date===date);if(!row)c._records.push(row={date,secs:0,breakSecs:0});row.secs+=focus;row.breakSecs+=rest},
   incrementActiveTodoProgress:secs=>{const todo=c.getActiveTodo();if(todo)todo.spentSecs+=secs},noteFocusHour(){},
   mergeTodoCollections:(a,b)=>b,normalizeTodoCollection:x=>x,
   getToday:()=> '2026-10-17',formatDateKey:date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`,
   _heavyUiAt:0,HEAVY_UI_EVERY_MS:5000,lastRecordPersistAt:0,_signedOutSessionHalted:false,authRestoreHintActive:false,
  };
  vm.createContext(c);const run=code=>vm.runInContext(code,c);
  run(section('function normalizeGoalEntry(','function getCollStateObject('));
  run(section('function mergeRecordsForCloud(','function mergeCloudStateForUpload('));
  run(section('const SESSION_KEY=','/* ====================================================================\n   Live session sync'));
  run(section('const LIVE_SUB=','function syncLiveAccountRecords('));
  run(section('function stopLiveSessionSync(){','function startTimer(){'));
  run(section('function timerTick(){','/** The single exit'));
  c.liveDocRef=()=>({onSnapshot:()=>()=>{}});
  return {c,run};
 }
 let t=boot();t.c._todos=[{id:7,active:true,durationMin:120,spentSecs:0}];
 t.run("sessionBegin('work',3600,7);running=true");
 now+=60000;t.c.timerTick();assert.equal(t.c._records[0].secs,60);
 assert.equal(t.run('liveOwnsSession(_session.sessionId)'),true,'Start saves ownership before an unavailable cloud can acknowledge it');
 const startedId=t.run('_session.sessionId');
 // Simulate the previous release: its pending local command was saved, but
 // it never wrote either ownership marker because Firebase never acknowledged.
 memory.delete('pomodoro-live-owned');tabMemory.delete('pomodoro-live-owned');
 allowed=false;now+=120000;t=boot();
 t.run("restoreStudyCheckpointToMemory('me',{restoreSession:true});restoreActiveSession()");
 assert.equal(t.run('_session.sessionId'),startedId);assert.equal(t.run('liveIsLeader()'),true,'The owner can restore during a quota outage');
 assert.equal(t.c._records[0].secs,180,'Reload banks the elapsed time rather than freezing records');
 assert.equal(t.c._todos[0].spentSecs,180);
 now+=120000;t.c.timerTick();assert.equal(t.c._records[0].secs,300);assert.equal(t.c._todos[0].spentSecs,300);
 assert.equal(t.c.remaining,3300);assert.equal(JSON.parse(memory.get('pomodoro-study-checkpoint:me')).records[0].secs,300);
 // On a first quota failure there is no persisted cooldown during boot. The
 // restored owner is initially waiting for a snapshot which can never arrive.
 allowed=true;t=boot();t.run("restoreStudyCheckpointToMemory('me',{restoreSession:true});restoreActiveSession()");
 assert.equal(t.run('liveIsLeader()'),false,'Online restore waits for fresh server controls');
 allowed=false;now+=60000;t.c.timerTick();assert.equal(t.c._records[0].secs,360,'A new quota refusal unblocks the saved owner');
 // A successful session from before the outage must also keep its ownership
 // when the listener restarts on reconnect and the server is slow to respond.
 allowed=true;t.run('_liveReady=true;_liveLeaderId=LIVE_TAB_ID;_sessionRestoredMirror=false;_liveAction=null;_localStartedSessionId="";liveMarkOwned();startLiveSessionSync()');
 now+=60000;t.c.timerTick();assert.equal(t.c._records[0].secs,420,'Reconnect does not suspend confirmed local recording');
 // Explicitly continuing a restored pause is a new local control action.
 t.run('sessionPause();_sessionRestoredMirror=true;_liveReady=false;_liveLeaderId="";sessionResumeLeg()');
 now+=60000;t.c.timerTick();assert.equal(t.c._records[0].secs,480,'Continue records while its control transaction is pending');
 // Another tab mirroring the session must not acquire offline ownership from
 // the browser-wide localStorage marker written by the real owner.
 let follower=boot(new Map());follower.c.packet={session:JSON.parse(t.run('JSON.stringify(_session)')),leaderId:'another-tab',writerId:'another-tab',leaderBeatAt:now,actionAtWall:now};
 follower.run('liveApplyRemote(packet)');allowed=false;
 assert.equal(follower.run('liveIsLeader()'),false,'A follower does not inherit another tab\'s offline ownership');
 const before=follower.c._records.reduce((sum,row)=>sum+row.secs,0);now+=60000;follower.c.timerTick();
 assert.equal(follower.c._records.reduce((sum,row)=>sum+row.secs,0),before);
 console.log(file+': quota reload, pre-ack ownership, task/record persistence, reconnect, pending Continue and follower isolation passed.');
}
