const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const clone=value=>JSON.parse(JSON.stringify(value));
let now=1700000000000;
class Clock extends Date{static now(){return now;}}
class Server{
 constructor(){this.doc=null;this.version=0;this.clients=[];this.completionWrites=0;}
 async transaction(client,callback){
  if(client.offline)throw Error('offline');
  if(client.delay){const delay=client.delay;client.delay=null;await delay;}
  for(let retry=0;retry<10;retry++){
   let readVersion,written;
   const tx={get:async()=>{readVersion=this.version;const data=clone(this.doc);await Promise.resolve();return {exists:!!data,data:()=>data};},set:(ref,value)=>{written=clone(value);}};
   const result=await callback(tx);await Promise.resolve();
   if(readVersion!==this.version)continue;
   if(written){this.doc={...this.doc,...written};this.version++;if(result.completed)this.completionWrites++;}
   return result;
  }
  throw Error('contention');
 }
 deliver(client,data=this.doc){if(data){client.c.packet=clone(data);client.run('liveApplyRemote(packet)');}}
}
function client(server,file){
 const html=fs.readFileSync(file,'utf8'),section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 const memory=new Map(),native={schedule:[],cancel:0,silence:0},node={classList:{add(){},remove(){},toggle(){}},style:{}};
 const errors=[];
 const c={Date:Clock,Math,JSON,Promise,window:{},document:{body:node,getElementById:()=>node},
  localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},readRawStorage:k=>memory.get(k),writeRawStorage:(k,v)=>memory.set(k,v),
  currentUser:{uid:'same-user'},fbDb:null,mode:'work',running:false,sessionPaused:false,remaining:1500,interval:null,cycleCount:0,
  strictMode:'off',strictLockIn:false,strictSessionActive:false,strictBlockedApps:[],strictNativeStatus:null,_strictSessionEnding:false,
  _todos:[],setInterval:()=>1,clearInterval(){},setTimeout:fn=>fn(),
  reportError:(name,error)=>errors.push({name,error:error?.message}),cloudDeadline:promise=>typeof promise==='function'?promise():promise,setRemaining:s=>{c.remaining=s;},getDuration:()=>1500,
  setMode:m=>{c.mode=m;},renderControls(){},startClockDialLoop(){},stopClockDialLoop(){},stopAlarmLoop(){},publishStudyProgress(){},syncMiniWindow(){},
  strictBridge:()=>null,strictIsLocked:()=>false,strictOnSessionStart(){},strictOnSessionEnd(){},renderTodos(){},renderActiveTaskPanel(){},updateFocusFlame(){},
  sameTodoId:(a,b)=>String(a)===String(b),authEpochNow:()=>1,authEpochStale:()=>false,refreshStrictStatus(){},
  applySessionTime(){},persistRecords(){},persistTodos(){},onComplete(){},timerTick(){},cacheNativeAlarm:()=>Promise.resolve(),continuousAlarm:false,autoStart:false,
 };
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);vm.runInContext(section('function normalizeStudyCredits(','function getCollStateObject('),c);
 vm.runInContext(section('const SESSION_KEY=','/** The one place session seconds'),c);
 vm.runInContext(section('const LIVE_SUB=','let taskStateUnsubscribe='),c);
 vm.runInContext(section('function limitSessionToActiveTask(){','function syncNativeFocusState(){'),c);
 const cl={c,errors,native,run:s=>vm.runInContext(s,c),offline:false,delay:null};
 c.fbDb={runTransaction:callback=>server.transaction(cl,callback)};c.liveDocRef=()=>({});
 cl.run('_liveReady=true');server.clients.push(cl);
 if(file.startsWith('app/'))c.window.AndroidFocus={ready:()=>true,finishTimer(){},cancelTimer(){native.cancel++;},stopAlarm(){native.silence++;},schedule(...args){native.schedule.push(args);return true;}};
 return cl;
}
const start=async(c,duration=120)=>{c.run(`sessionBegin('work',${duration},null);running=true;liveClaimLeadership()`);return c.c.liveSessionPush({force:true});};
const pause=async c=>{c.run('sessionPause();running=false;sessionPaused=true;liveClaimLeadership()');return c.c.liveSessionPush({force:true});};
(async()=>{
 const server=new Server(),web=client(server,'index.html'),phone=client(server,'app/src/main/assets/index.html');
 let result=await start(web);assert.equal(result.accepted,true);server.deliver(phone);
 const id=web.run('_session.sessionId');assert.equal(phone.run('_session.sessionId'),id);assert.equal(phone.c.running,true);
 assert.equal(phone.native.schedule.length,0,'Mirroring phone must not schedule a second native alarm');assert.ok(phone.native.cancel>0);
 assert.equal(web.run('liveIsLeader()'),true);assert.equal(phone.run('liveIsLeader()'),false);

 // A heartbeat sent before Pause arrives at the server after Pause.
 let release;web.delay=new Promise(r=>release=r);const beat=web.c.liveSessionPush({beat:true});await Promise.resolve();
 now+=10000;result=await pause(phone);assert.equal(result.accepted,true);const revision=server.doc.syncState.revision;
 release();await beat;assert.equal(server.doc.syncState.revision,revision);assert.equal(server.doc.syncState.session.status,'paused');
 assert.equal(web.run('_session.status'),'paused');assert.equal(web.c.running,false);
 server.deliver(phone);

 // Rapid Continue then Pause stays paused while the preceding echo arrives.
 let continueRelease;phone.delay=new Promise(r=>continueRelease=r);
 phone.run('sessionResumeLeg();running=true');const continuing=phone.c.liveSessionPush({force:true});await Promise.resolve();
 const pausing=pause(phone);assert.equal(phone.run('_session.status'),'paused');continueRelease();
 await continuing;assert.equal(phone.run('_session.status'),'paused','Predecessor acknowledgement cannot roll back a newer local action');await pausing;
 assert.equal(server.doc.syncState.session.status,'paused');server.deliver(web);

 // Both clients act from the same revision: exactly one command wins.
 phone.run('sessionResumeLeg();running=true');web.run('sessionResumeLeg();running=true');
 const contested=await Promise.all([phone.c.liveSessionPush({force:true}),web.c.liveSessionPush({force:true})]);
 assert.equal(contested.filter(x=>x.accepted).length,1,'Transactions choose one control action under contention');
 server.deliver(web);server.deliver(phone);assert.equal(web.run('_session.status'),phone.run('_session.status'));

 // An offline Continue must not resurrect a session stopped elsewhere.
 server.deliver(phone);phone.offline=true;phone.run('sessionPause();sessionResumeLeg();running=true');await phone.c.liveSessionPush({force:true});
 web.run('sessionClear();running=false');await web.c.liveSessionPush({force:true});
 phone.offline=false;result=await phone.c.liveSessionPush({force:true});assert.equal(result.accepted,false);assert.equal(phone.run('_session'),null);assert.equal(server.doc.syncState.session,null);

 // Delayed snapshots and old-version top-level writes cannot override syncState.
 const stopped=clone(server.doc);await start(web);const newer=clone(server.doc);server.deliver(phone);
 server.deliver(phone,stopped);assert.equal(phone.run('_session.sessionId'),newer.syncState.session.sessionId);
 server.deliver(phone,{...newer,session:null,leaderId:'obsolete-app',updatedAtWall:now+999999});assert.equal(phone.run('_session.sessionId'),newer.syncState.session.sessionId);

 // Action ordering is by server revision, even if action timestamps disagree.
 phone.run('sessionPause();running=false;_sessionActionAt-=3600000;_session.stateChangedAtWall=_sessionActionAt');
 result=await phone.c.liveSessionPush({force:true});assert.equal(result.accepted,true);server.deliver(web);assert.equal(web.run('_session.status'),'paused');

 // Takeover after background heartbeat expiry is atomic too.
 phone.run('sessionResumeLeg();running=true');await phone.c.liveSessionPush({force:true});server.deliver(web);
 now+=web.run('LIVE_LEADER_STALE_MS')+1000;
 const owners=await Promise.all([web.c.liveSessionPush({beat:true,takeover:true}),phone.c.liveSessionPush({beat:true,takeover:true})]);
 assert.equal(owners.filter(x=>x.accepted).length,1,'Only one client may win an expired ownership lease');server.deliver(web);server.deliver(phone);
 assert.equal(Number(web.run('liveIsLeader()'))+Number(phone.run('liveIsLeader()')),1);

 // Two simultaneous completion attempts make one completion record.
 const owner=web.run('liveIsLeader()')?web:phone;now+=120000;
 const completionPayload=owner.c.liveSessionPayload();
 const complete=await Promise.all([web.c.liveSessionPush({complete:true,force:true}),phone.c.liveSessionPush({complete:true,force:true})]);
 assert.equal(complete.filter(x=>x.completed).length,1);assert.equal(server.completionWrites,1);
 server.deliver(web);server.deliver(phone);assert.equal(web.c.remaining,0);assert.equal(phone.c.remaining,0);
 assert.equal(web.c.running,false);assert.equal(phone.c.running,false);
 assert.equal(server.doc.syncState.completion.completedBy,owner.run('LIVE_TAB_ID'));
 const retry=owner.c.liveChooseWrite(server.doc.syncState,completionPayload,{complete:true},'retry',now);
 assert.equal(retry.completed,true);assert.equal(retry.write,false,'A lost acknowledgement must not produce another completion');
 assert.equal(web.errors.length,0);assert.deepEqual(phone.errors,[{name:'live.push',error:'offline'}]);
 console.log('Passed website + APK client sync: delayed heartbeat, rapid commands, contested controls, offline reconnect, stale snapshots, legacy writes, revision ordering, atomic takeover, one completion and no follower native alarm.');
})().catch(e=>{console.error(e);process.exitCode=1;});
