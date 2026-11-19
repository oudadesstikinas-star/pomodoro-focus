const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let now=1792220000000;class Clock extends Date{static now(){return now}}
 const c={Date:Clock,Math,JSON,Number,String,Object,Array,Map,Set,window:{addEventListener(){}},document:{visibilityState:'visible',addEventListener(){}},navigator:{onLine:true},setInterval(){},
  getToday:()=> '2026-10-17',formatDateKey:()=> '2026-10-12',getStartOfWeek:d=>d,isValidDateKey:k=>/^\d{4}-\d{2}-\d{2}$/.test(k),
  privacyShowStats:true,privacyShowStreak:true,currentUser:{uid:'me'},authEpochNow:()=>1,authEpochStale:()=>false,cloudRequestsAllowed:()=>true,cloudDeadline:fn=>typeof fn==='function'?fn():fn};
 vm.createContext(c);vm.runInContext(slice('// App activity is separate from focus time','function normalizeStudyPresence('),c);
 vm.runInContext(slice('function normalizeStudyPresence(','let _profilePublishedForUid='),c);
 let graph=[{date:'2026-10-17',secs:100,presence:{clients:{phone:{atMs:now,online:true}}}}];
 assert.equal(c.friendIsOnline({dailyGraph:graph}),true);now+=360000;assert.equal(c.friendIsOnline({dailyGraph:graph}),true,'One delayed heartbeat does not flicker the dot');now=graph[0].presence.clients.phone.atMs+720001;assert.equal(c.friendIsOnline({dailyGraph:graph}),false,'An abandoned app expires');
 const old={clients:{phone:{atMs:now-1000,online:true},web:{atMs:now-2000,online:true}}};
 const hidden={clients:{phone:{atMs:now,online:false}}};
 const merged=c.mergeActivityPresence(old,hidden);assert.equal(merged.clients.phone.online,false);assert.equal(merged.clients.web.online,true);
 assert.equal(c.mergeActivityPresence(merged,old).clients.phone.online,false,'An older heartbeat cannot resurrect a hidden client');
 assert.equal(c.friendIsOnline({dailyGraph:[{presence:merged}]}),true,'Another active device keeps the account online');
 c.document.visibilityState='hidden';assert.equal(Object.values(c.publicActivityPresence().clients)[0].online,false);
 c.document.visibilityState='visible';c.navigator.onLine=false;assert.equal(Object.values(c.publicActivityPresence().clients)[0].online,false);
 // A mirroring device may send activity, but cannot combine a newer private
 // total with an older running anchor and double the friend's displayed time.
 let remote={showStats:true,currentStreak:1,dailyGraph:[{date:'2026-10-17',secs:100,live:{running:true,sessionId:'S',atMs:now-10000,untilMs:now+60000,offsetMinutes:0}}]};
 c._session={sessionId:'S'};c.running=true;c.liveIsLeader=()=>false;
 c.fbDb={collection:()=>({doc:()=>({})}),runTransaction:async fn=>fn({get:async()=>({exists:true,data:()=>remote}),set:(ref,data)=>remote=data})};
 const promise=c.writePublicProfile('me',{showStats:true,currentStreak:1,dailyGraph:[{date:'2026-10-17',secs:110,presence:c.publicActivityPresence()}]},{progressOnly:true});
 promise.then(()=>{assert.equal(remote.dailyGraph[0].secs,100,'A follower only patches presence');assert.equal(c.effectivePublicDailyGraph(remote.dailyGraph,now)[0].secs,110);}).catch(error=>{console.error(error);process.exitCode=1});
 assert.match(html,/\.friend-study-online\{[^}]*left:14\.645%;top:14\.645%/);
 console.log(file+': activity expiry, multiple devices, stale heartbeats and upper-left dot placement passed.');
}
