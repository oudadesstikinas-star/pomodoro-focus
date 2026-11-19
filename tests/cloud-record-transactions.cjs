const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let state={records:[{date:'2026-10-17',secs:1000}],studyCredits:{}},revision=0,blindWrites=0;
 const ref={get:async()=>({exists:true,data:()=>({state})}),set:async()=>{blindWrites++;throw Error('Blind overwrite is forbidden')}};
 const db={collection:()=>({doc:()=>ref}),runTransaction:async callback=>{
  for(let attempt=0;attempt<10;attempt++){
   let at,written;const value=await callback({get:async()=>{at=revision;const saved=JSON.parse(JSON.stringify(state));await Promise.resolve();return {exists:true,data:()=>({state:saved})}},set:(r,data)=>written=data});
   if(at!==revision)continue;
   if(written){state=JSON.parse(JSON.stringify(written.state));revision++}return value;
  }throw Error('Transaction did not converge');
 }};
 const make=(id,seconds)=>{
  const local={records:[{date:'2026-10-17',secs:1000+seconds}],studyCredits:{[id]:{mode:'work',days:{'2026-10-17':seconds},updatedAtMs:1}}};
  const c={Date,Math,Number,String,JSON,Array,Map,Set,Object,Promise,fbDb:db,currentUser:{uid:'me'},loadedOwnerUid:'me',accountStateLoaded:true,isApplyingCloud:false,dailyGoalSecs:7200,
   authEpochNow:()=>1,authEpochStale:()=>false,getCloudState:()=>local,cloudDeadline:operation=>typeof operation==='function'?operation():operation,
   normalizeStateMeta:value=>value||{},mergeTodoTombstones(){},_todoTombstones:{},normalizeTodoCollection:value=>value||[],mergeTodoCollections:value=>value,
   isMeaningfulSectionValue:()=>false,writePublicProfile:async()=>{},getPublicProfilePayload:()=>({}),
   syncLiveAccountRecords(){},startTaskStateSync(){},setAccountStatus(){},clearAccountToastMemory(){},reportError:(name,e)=>{throw e},
   firebase:{firestore:{FieldValue:{serverTimestamp:()=>1}}},_records:local.records,
  };Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);
  vm.runInContext(slice('function normalizeGoalEntry(','function getCollStateObject('),c);
  vm.runInContext(slice('function mergeRecordsForCloud(','function friendRequestDocId('),c);
  vm.runInContext(slice('async function pushCloudState(','/* Plain language for the handful'),c);
  return c;
 };
 const a=make('A',100),b=make('B',200);await Promise.all([a.pushCloudState(),b.pushCloudState()]);
 assert.equal(state.records[0].secs,1300,'Overlapping account uploads retain both distinct session contributions');
 await Promise.all([b.pushCloudState(),a.pushCloudState()]);assert.equal(state.records[0].secs,1300,'Queued retries are idempotent');assert.equal(blindWrites,0);
 console.log(file+': actual account-upload transactions preserve concurrent earned time without blind overwrites.');
}
})().catch(error=>{console.error(error);process.exitCode=1});
