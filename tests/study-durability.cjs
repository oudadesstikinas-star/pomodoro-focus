const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let now=Date.parse('2026-10-17T12:00:00Z');class Clock extends Date{static now(){return now}}
 const memory=new Map();const c={Date:Clock,Math,Number,String,JSON,Array,Map,Set,Object,dailyGoalSecs:7200,
  currentUser:{uid:'me'},loadedOwnerUid:'me',_records:[],_todos:[],_studyCredits:{},_session:null,
  localStorage:{getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)},
  writeRawStorage:(key,value)=>{memory.set(key,value);return true},readRawStorage:key=>memory.get(key)||null,removeRawStorage:key=>memory.delete(key),
  liveIsLeader:()=>true,reportError:(name,error)=>{throw error||Error(name)},mergeTodoCollections:(a,b)=>b,normalizeTodoCollection:x=>x,
  formatDateKey:d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,
  getToday:()=> '2026-10-17',getStartOfWeek:d=>{d.setDate(d.getDate()-(d.getDay()+6)%7);return d;},
 };Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);
 vm.runInContext(slice('function normalizeGoalEntry(','function getCollStateObject('),c);
 vm.runInContext(slice('function mergeRecordsForCloud(','function mergeCloudStateForUpload('),c);
 const day='2026-10-17',row=secs=>[{date:day,secs}],credits=(id,secs)=>({[id]:{mode:'work',days:{[day]:secs},updatedAtMs:now}});
 let saved=row(1000),savedCredits={};
 const merge=(local,localCredits)=>{saved=c.mergeStudyRecordCounters(local,saved,localCredits,savedCredits);savedCredits=c.mergeStudyCredits(savedCredits,localCredits);};
 merge(row(1100),credits('session-A',100));assert.equal(saved[0].secs,1100);
 merge(row(1200),credits('session-B',200));assert.equal(saved[0].secs,1300,'Distinct sessions from stale devices both contribute');
 merge(row(1200),credits('session-B',200));assert.equal(saved[0].secs,1300,'Retry does not count a session twice');
 merge(row(1100),credits('session-A',100));assert.equal(saved[0].secs,1300,'A delayed old upload cannot reduce time');
 merge(row(1150),credits('session-A',150));assert.equal(saved[0].secs,1350,'Only the additional progress of an existing session is added');
 const mirrored=c.accountDocumentState({state:{records:row(0)},studyRecords:saved,studyCredits:savedCredits});
 assert.equal(mirrored.records[0].secs,1350,'A stale older client cannot wipe the separately committed record mirror');
 assert.equal(mirrored.studyCredits['session-A'].days[day],150);
 c._records=saved;c._studyCredits=savedCredits;c._todos=[{id:1,spentSecs:150,active:true}];
 c._session={sessionId:'session-A',mode:'work',creditedSecs:150,status:'running',updatedAtWall:now};
 assert.equal(c.persistStudyCheckpoint(),true);const checkpoint=JSON.parse(memory.get('pomodoro-study-checkpoint:me'));
 c._records=row(1000);c._studyCredits={};c._todos=[];c._session=null;c.SESSION_KEY='session';
 c.restoreStudyCheckpointToMemory('me',{restoreSession:true});assert.equal(c._records[0].secs,1350);assert.equal(c._todos[0].spentSecs,150);
 assert.equal(JSON.parse(memory.get('session')).creditedSecs,150,'Crash recovery restores the matching timer and earned time together');
 c._records=row(0);c._studyCredits={};c.currentUser={uid:'other'};c.restoreStudyCheckpointToMemory('other',{restoreSession:true});assert.equal(c._records[0].secs,0,'Another account cannot recover private records');
 // A long-sleeping tab accounts to the two actual calendar days.
 c.currentUser={uid:'me'};const end=new Date(2026,9,18,0,0,10).getTime();
 c._session={sessionId:'midnight',mode:'work',legStartWall:end-20000,accumulatedSecs:0,creditedSecs:20};c._studyCredits={};
 const pieces=c.recordSessionCredit(20,'work');assert.equal(pieces.length,2);assert.equal(pieces[0].date,'2026-10-17');assert.equal(pieces[0].secs,10);assert.equal(pieces[1].date,'2026-10-18');assert.equal(pieces[1].secs,10);
 c._studyCredits={A:{mode:'work',days:{[day]:707},creditedSecs:707}};
 c._session={sessionId:'A',mode:'work',legStartWall:now-710000,accumulatedSecs:0,creditedSecs:710,recordCreditsByDate:{[day]:695}};
 assert.equal(c.recordSessionCredit(15,'work').reduce((n,part)=>n+part.secs,0),3,'A newer account credit watermark prevents a stale live-session heartbeat from banking the same time twice');
 assert.equal(c._studyCredits.A.days[day],710);assert.equal(c.recordSessionCredit(15,'work').length,0,'Replayed credit is idempotent locally as well as in the cloud');
 vm.runInContext(slice('function normalizeStudyPresence(','function mergePublicStudyStats('),c);
 const live={running:true,sessionId:'A',atMs:now,untilMs:now+60000,offsetMinutes:0};
 const raw=[{date:day,secs:100,live}];assert.equal(c.effectivePublicDailyGraph(raw,now+35000)[0].secs,135,'Friends see advancing time without another cloud write');
 assert.equal(c.effectivePublicDailyGraph(raw,now+120000)[0].secs,160,'Public display stops at the chosen checkpoint/deadline');assert.equal(raw[0].secs,100,'Live display never changes saved history');
 assert.equal(c.effectivePublicDailyGraph([{...raw[0],live:{...live,running:false}}],now+35000)[0].secs,100,'Pause removes extrapolation immediately');
 console.log(file+': distinct/offline session merge, retry idempotency, crash checkpoint, account isolation, midnight split and live public display passed.');
}
