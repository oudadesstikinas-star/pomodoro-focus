const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const elements=[];let clock=0;
 function el(){return {dataset:{},children:[],listeners:{},scrollTop:0,isConnected:true,
  classList:{toggle(){}},appendChild(c){this.children.push(c);},
  addEventListener(n,fn){this.listeners[n]=fn;},querySelectorAll(){return this.children.filter(c=>c.className==='wheel-item');},
  scrollTo({top}){this.scrollTop=top;},setPointerCapture(){},hasPointerCapture(){return false;}};}
 const ctx={document:{createElement(){const e=el();elements.push(e);return e;}},wheelItemHeight:()=>52,
  _wheelCfg:{},requestAnimationFrame:()=>1,cancelAnimationFrame(){},performance:{now:()=>clock}};
 Object.assign(ctx,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(ctx,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(ctx);vm.runInContext(html.slice(html.indexOf('function wheelModulo'),html.indexOf('function openWheelPicker')),ctx);
 for(const n of [2,12,60,90]){
  const col=ctx.buildWheelColumn({values:Array.from({length:n},(_,v)=>({label:String(v)}))},0);
  const base=Math.floor(Number(col.dataset.cycles)/2)*n;
  col.scrollTop=(base-1)*52;assert.equal(ctx.wheelIndexOf(col),n-1,'Previous value wraps to last');
  col.scrollTop=(base+n)*52;assert.equal(ctx.wheelIndexOf(col),0,'Last wraps to first');
  col.scrollTop=52*.25;ctx.recenterWheel(col);assert.equal(ctx.wheelIndexOf(col),0);assert.equal(col.scrollTop%52,13,'Recenter preserves drag fraction');
  col.scrollTop=base*52;
  col.listeners.wheel({deltaY:100,preventDefault(){}});assert.equal(col.scrollTop,(base+2)*52,'Wheel advances two rows');
  const before=col.scrollTop;col.listeners.pointerdown({clientY:200,pointerId:1,target:{}});
  clock=16;col.listeners.pointermove({clientY:148});assert(Math.abs(col.scrollTop-before-58.24)<.001,'Swipe has controlled sensitivity');
  col.listeners.pointercancel();
  col.listeners.pointerdown({clientY:200,pointerId:1,target:{}});
  for(let step=1;step<=10;step++){clock+=16;col.listeners.pointermove({clientY:200-step*.5});}
  assert(col._dragged,'Slow accumulated drag must not revert to the tapped value');
  col.listeners.pointercancel();
 }
 const finite=ctx.buildWheelColumn({values:[{label:'AM'},{label:'PM'}],cyclic:false},2);
 assert.equal(finite.querySelectorAll().length,2,'AM/PM has only two rows');
 finite.scrollTop=52;assert.equal(ctx.wheelIndexOf(finite),1);ctx.recenterWheel(finite);assert.equal(finite.scrollTop,52);
 finite.scrollTop=104;assert.equal(ctx.wheelIndexOf(finite),1,'AM/PM clamps rather than wraps');
 const reminderCtx={_taskDetailId:7,_taskDraft:{},_todos:[{id:7,text:'Study',remindAt:'23:59',remindStyle:'alarm',due:''}],
  strictReminderBridge:()=>({schedule(...args){reminderCtx.scheduled=args;return true;}}),getToday:()=>new Date().toLocaleDateString('en-CA'),
  showSoftToast(){},Date};
 // Locale-independent date, exactly the same local calendar format used by the app.
 const now=new Date();reminderCtx.getToday=()=>`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 Object.assign(reminderCtx,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(reminderCtx);vm.runInContext(html.slice(html.indexOf('function formatReminderConfirmation('),html.indexOf('function renderTaskDuration(){')),reminderCtx);
 assert.equal(reminderCtx.formatReminderConfirmation(new Date(2026,9,8,14,43),new Date(2026,9,8,14,33)),'Alarm set for 10 minutes from now.');
 assert.equal(reminderCtx.formatReminderConfirmation(new Date(2026,9,10,14,43),new Date(2026,9,8,14,33)),'Alarm set for 2:43 PM on Saturday, October 10.');
 reminderCtx.scheduleTaskReminder();assert.equal(reminderCtx.scheduled[3],'fullscreen');
 assert.equal(new Date(reminderCtx.scheduled[2]).getDate(),now.getDate(),'Future time defaults to today');
 assert(!html.includes('renderNativePermissions'));
}
console.log('Passed cyclic minutes/hours/durations, two-choice AM/PM, recentering, controlled wheel/swipes and relative/calendar confirmation messages and full-screen reminder scheduling for both HTML assets.');
