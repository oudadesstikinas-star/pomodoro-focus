const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let now=Date.parse('2026-10-17T03:00:00Z'),transactions=0;
 class Clock extends Date{static now(){return now}}
 let remote={userId:'me',username:'Alex',visibility:'friends',showStats:true,showStreak:true,dailyGraph:[]};
 const c={Date:Clock,Math,Number,String,JSON,Object,Array,Map,Set,Promise,privacyShowStats:true,privacyShowStreak:true,
  currentUser:{uid:'me'},authEpochNow:()=>1,authEpochStale:()=>false,cloudDeadline:promise=>typeof promise==='function'?promise():promise,
  isValidDateKey:key=>/^\d{4}-\d{2}-\d{2}$/.test(key||''),getToday:()=> '2026-10-17',
  getStartOfWeek:d=>{d.setDate(d.getDate()-(d.getDay()+6)%7);return d},
  formatDateKey:d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,
  fbDb:{collection:()=>({doc:()=>({})}),runTransaction:async callback=>{transactions++;return callback({get:async()=>({exists:true,data:()=>remote}),set:(ref,data)=>remote=JSON.parse(JSON.stringify(data))})}},
 };
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);vm.runInContext(slice('function normalizeStudyPresence(','let _profilePublishedForUid='),c);
 const live={running:true,sessionId:'A',atMs:now,untilMs:now+300000,offsetMinutes:0};
 const payload=(secs,anchor=live)=>({userId:'me',username:'Old name',visibility:'public',showStats:true,showStreak:true,currentStreak:1,dailyGraph:[{date:'2026-10-17',secs,live:anchor}]});
 await c.writePublicProfile('me',payload(60),{progressOnly:true});
 for(let secs=61;secs<80;secs++)await c.writePublicProfile('me',payload(secs,{...live,atMs:now+(secs-60)*1000}),{progressOnly:true});
 assert.equal(transactions,1,'Unchanged visible minutes reuse one public anchor instead of repeated writes');
 assert.equal(remote.username,'Alex');assert.equal(remote.visibility,'friends','Studying cannot overwrite profile settings');
 assert.equal(c.effectivePublicDailyGraph(remote.dailyGraph,now+19000)[0].secs,79,'Both graphs and story badges can advance from that anchor');
 now+=20000;await c.writePublicProfile('me',payload(80,{...live,running:false,atMs:now,untilMs:now}),{progressOnly:true});
 assert.equal(transactions,2);assert.equal(c.effectivePublicDailyGraph(remote.dailyGraph,now+100000)[0].secs,80,'Pause updates the anchor immediately');
 remote={...remote,showStats:false,dailyGraph:[],totalStudyTime:0};
 await c.writePublicProfile('me',payload(200),{progressOnly:true});assert.equal(remote.showStats,false);assert.equal(remote.dailyGraph.length,0,'A stale studying client cannot undo revoked sharing');
 console.log(file+': live anchors, write deduplication, prompt pause updates and authoritative sharing privacy passed.');
}
})().catch(error=>{console.error(error);process.exitCode=1});
