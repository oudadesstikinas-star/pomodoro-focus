const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('app/src/main/assets/index.html', 'utf8');
const section = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
const elements = new Map();
for (const id of ['task-picker-bar', 'task-picker-text', 'task-picker-remaining']) {
  elements.set(id, {textContent:'', hidden:false, classList:{toggle(){}}});
}
let todo = {id:1, text:'Read chapter', durationMin:30, spentSecs:65};
const calls = [];
const context = {
  document:{getElementById:id=>elements.get(id)},
  getActiveTodo:()=>todo, getTodoTargetSecs:t=>t.durationMin*60,
  window:{AndroidFocus:{schedule(...args){calls.push(args);return true;}}},
  cacheNativeAlarm:async()=>{}, continuousAlarm:false, autoStart:false,
  _session:{sessionId:'session-1',status:'running',plannedSecs:1500},
  mode:'work', sessionRemaining:()=>90, sessionElapsed:()=>60, sessionWrite(){},
  Date:{now:()=>100000},
  _liveRevision:0,_liveReady:false,liveSyncReady:()=>false,sessionTouchAction(){},
};
Object.assign(context,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(context);
vm.runInContext(section('function sessionTaskCheckpoint(){','function pauseAtTaskCheckpoint(){'), context);
vm.runInContext(section('function renderActiveTaskPanel(){','function openTaskPicker(){'), context);
context.renderActiveTaskPanel();
assert.equal(elements.get('task-picker-remaining').textContent,'28:55 left');
assert.equal(elements.get('task-picker-text').textContent,'Read chapter');
todo.spentSecs=2000;context.renderActiveTaskPanel();
assert.equal(elements.get('task-picker-remaining').textContent,'00:00 left');
todo.durationMin=0;context.renderActiveTaskPanel();
assert.equal(elements.get('task-picker-remaining').hidden,true);
todo=null;context.renderActiveTaskPanel();
assert.equal(elements.get('task-picker-text').textContent,'Choose a task');
assert.equal(context.formatTaskCountdown(3661),'1:01:01');
assert.equal(context.formatTaskCountdown(-5),'00:00');
context.syncNativeTimer();
assert.deepEqual(calls[0],['session-1',190000,'Focus done!',false]);
context.mode='short';context.syncNativeTimer();
assert.equal(calls[1][2],'Break over!');
assert.equal(calls[1][3],true,'Break rings continuously when auto-start is off');
todo={durationMin:5,spentSecs:120};context.mode='work';
context.limitSessionToActiveTask();
assert.equal(context._session.plannedSecs,1500,'Task estimates do not shorten the session or background deadline');
context._session.status='paused';context.syncNativeTimer();
assert.equal(calls.length,2,'Paused sessions do not schedule alarms');

let completions=0, reminderCancels=0;
context._todos=[];
context.todosDirty=false;
context.getToday=()=> '2026-10-08';
context.renderTodos=()=>{};
context.completePhase=()=>{completions++;};
context.strictReminderBridge=()=>({cancel(){reminderCancels++;}});
vm.runInContext(section('function incrementActiveTodoProgress(', '// The round button'),context);
todo={id:1,durationMin:1,spentSecs:59,active:true};
context.incrementActiveTodoProgress(1);
assert.equal(todo.spentSecs,60);
assert.equal(todo.done,undefined,'Time goals do not check off tasks automatically');
assert.equal(todo.active,true,'Keep task identity for the Continue / Break decision');
assert.equal(reminderCancels,0);
assert.equal(completions,0,'Progress must not independently complete a phase a second time');
context.incrementActiveTodoProgress(90);
assert.equal(todo.spentSecs,150,'Task progress continues beyond its estimate');
todo={id:2,durationMin:0,spentSecs:10,active:true};
context.incrementActiveTodoProgress(5);
assert.equal(todo.spentSecs,15,'Untimed tasks still track focus time');
for(const filename of ['index.html','app/src/main/assets/index.html']) {
  for(const match of fs.readFileSync(filename,'utf8').matchAll(/^<script\b[^>]*>([\s\S]*?)<\/script>/gmi)) {
    if(match[1].trim())new vm.Script(match[1]);
  }
}
console.log('Passed task countdown, deadline, pause, untimed progress, completion ownership and script syntax checks.');
