const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 const memory=new Map(),timers=new Map();let timerId=0,offline=true,failSharing=false,cloud=null,writes=0,epoch=1,release,hold;
 const ref={};const c={Date,Math,Promise,JSON,Object,Number,currentUser:{uid:'me'},loadedOwnerUid:'me',accountStateLoaded:true,isApplyingCloud:false,
  readRawStorage:key=>memory.get(key),writeRawStorage:(key,value)=>{memory.set(key,value);return true},removeRawStorage:key=>memory.delete(key),
  setTimeout:(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),
  window:{addEventListener(){}},navigator:{onLine:true},authEpochNow:()=>epoch,authEpochStale:(e,uid)=>e!==epoch||uid!==c.currentUser.uid,
  cloudRequestsAllowed:()=>true,cloudDeadline:fn=>typeof fn==='function'?fn():fn,
  fbDb:{collection:()=>({doc:()=>ref}),runTransaction:async callback=>{
   if(offline)throw Object.assign(Error('Unavailable'),{code:'unavailable'});
   return callback({get:async()=>{if(hold){await hold;hold=null}return {exists:!!cloud,data:()=>cloud}},set:(r,data)=>{writes++;cloud=data}});
  }},
  _records:[{date:'2026-10-17',secs:600}],getCloudState:()=>({records:c._records.map(row=>({...row})),studyCredits:{}}),
  mergeCloudStateForUpload:(remote,local)=>local,accountDocumentState:doc=>doc.state,syncLiveAccountRecords(){},
  firebase:{firestore:{FieldValue:{serverTimestamp:()=>null}}},
  writePublicProfile:async()=>{if(failSharing)throw Object.assign(Error('Permission'),{code:'permission-denied'})},getPublicProfilePayload:()=>({}),
  startTaskStateSync(){},setAccountStatus(){},clearAccountToastMemory(){},publishStudyProgress(){},reportError(){},describeSyncError:()=>'',
  scheduleCloudSync(){},loadCloudState:async()=>{},
 };
 vm.createContext(c);vm.runInContext(slice('// Only acknowledged snapshots clear','function cloudDeadline('),c);
 vm.runInContext(slice('async function pushCloudState(options={}){','/* Plain language for the handful'),c);
 assert.equal(await c.pushCloudState(),false);assert.ok(c.cloudPendingToken('me'),'Failure keeps a durable pending marker');assert.equal(writes,0);
 const retry=[...timers.values()].at(-1);assert.equal(retry.ms,15000);
 offline=false;await retry.fn();assert.equal(writes,1);assert.equal(cloud.studyRecords[0].secs,600);assert.equal(c.cloudPendingToken('me'),'','An idle session retries and clears only confirmed data');
 const first=c.markCloudPending('me');c.markCloudPending('me');c.acknowledgeCloudSnapshot('me',first);assert.ok(c.cloudPendingToken('me'),'An older acknowledgement cannot clear newer changes');
 failSharing=true;c._records[0].secs=650;assert.equal(await c.pushCloudState(),true,'A public-profile failure does not report a failed private save');assert.equal(cloud.studyRecords[0].secs,650);assert.equal(c.cloudPendingToken('me'),'');
 failSharing=false;hold=new Promise(resolve=>release=resolve);const pending=c.pushCloudState();await Promise.resolve();await Promise.resolve();
 const before=writes;epoch++;c.currentUser={uid:'other'};release();assert.equal(await pending,false);assert.equal(writes,before,'An old account write cannot finish under a different login');assert.ok(c.cloudPendingToken('me'));assert.equal(c.cloudPendingToken('other'),'');
 console.log(file+': durable pending marker, idle retry, acknowledgement race, independent private save and account isolation passed.');
}})().catch(error=>{console.error(error);process.exitCode=1});
