const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const section=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start,a);return html.slice(start,end);};
 for(const script of html.matchAll(/^<script\b[^>]*>([\s\S]*?)<\/script>/gmi))if(script[1].trim())new vm.Script(script[1]);
 let task={id:1,durationMin:30,spentSecs:0},touched=0;
 const timer={_session:{plannedSecs:3600,focusDurationSecs:3600},mode:'work',getActiveTodo:()=>task,sessionTouchAction(){touched++;},sessionWrite(){}};
 Object.assign(timer,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(timer);vm.runInContext(section('function limitSessionToActiveTask(){','function syncNativeTimer(){'),timer);
 for(const planned of [300,1800,3600,7200]){
  timer._session={plannedSecs:planned,focusDurationSecs:planned};timer.limitSessionToActiveTask();
  assert.equal(timer._session.plannedSecs,planned,'30-minute task permits any Pomodoro duration');
 }
 task={id:2,durationMin:5,spentSecs:299};timer.limitSessionToActiveTask();assert.equal(timer._session.plannedSecs,7200,'Switching to a nearly finished task preserves the timer');
 timer._session={plannedSecs:300,focusDurationSecs:3600,taskGoalTargetSecs:300};timer.limitSessionToActiveTask();assert.equal(timer._session.plannedSecs,3600,'Resume repairs a legacy task cap');assert.equal(timer._session.taskGoalTargetSecs,undefined);
 task=null;timer.limitSessionToActiveTask();assert.equal(timer._session.taskId,null);assert.ok(touched);

 // Two clients share only profiles/{uid}; no private users/live-session reads.
 let epoch=1,seconds=10,statsRenders=0,commentsRenders=0,unsubscribed=0,profileReads=0;
 let listener,listenerError,holdWrite=null,writes=[];
 const headline={outerHTML:''},draft={value:'Keep this unfinished comment'};
 const viewer={setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},refreshLiveFriendProfile(){},currentUser:{uid:'viewer'},currentSearchProfile:{userId:'student'},_pcWallOpen:true,
  authEpochNow:()=>epoch,authEpochStale:(e,uid)=>e!==epoch||uid!==viewer.currentUser?.uid,
  normalizeProfileData:(raw,id)=>({...raw,userId:id}),buildFriendSecs:g=>g,renderFriendStats(){statsRenders++;},renderProfileComments(){commentsRenders++;},pcHeadline:()=>'<div>Live focus time</div>',
  document:{querySelector:()=>headline,getElementById:()=>draft},reportError(){},setUserSearchStatus(){},renderMissingAccountCard(){viewer.stopFriendProfileSync();},clearUserSearchResult(){viewer.currentSearchProfile=null;viewer.stopFriendProfileSync();}};
 const profile=()=>({username:'Student',showStats:true,showStreak:true,currentStreak:2,allowComments:true,dailyGraph:[{date:'2026-10-16',secs:seconds}],totalStudyTime:seconds,weeklyStudyTime:seconds,monthlyStudyTime:seconds,weeklyAverageSecs:seconds,updatedAt:seconds});
 const db={collection(name){assert.equal(name,'profiles','Live progress must use the existing public profile');return {doc(id){return {
  onSnapshot(next,error){profileReads++;listener=next;listenerError=error;return()=>{unsubscribed++;};},
  async set(data,options){assert.equal(id,'student');assert.equal(options.merge,true);writes.push(data);if(holdWrite)await holdWrite;listener?.({exists:true,data:()=>({...profile(),...data})});}
 };}};}};
 viewer.fbDb=db;viewer.cloudRequestsAllowed=()=>true;viewer.cloudRetryDelay=ms=>ms;Object.assign(viewer,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(viewer);vm.runInContext(section('let _friendProfileUnsub=','async function fetchPublicProfileById('),viewer);
 viewer.startFriendProfileSync('student');viewer.startFriendProfileSync('student');assert.equal(profileReads,1,'Rerenders reuse the listener');
 const publisher={fbDb:db,currentUser:{uid:'student'},accountStateLoaded:true,isApplyingCloud:false,privacyShowStats:true,privacyShowStreak:true,loadedOwnerUid:'student',getPublicProfilePayload:profile,
  cloudDeadline:promise=>typeof promise==='function'?promise():promise,authEpochNow:()=>epoch,authEpochStale:(e,uid)=>e!==epoch||uid!==publisher.currentUser?.uid,reportError:(label,e)=>{throw e;}};
 publisher.cloudRequestsAllowed=()=>true;publisher.cloudRetryDelay=ms=>ms;Object.assign(publisher,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(publisher);vm.runInContext(section('function mergePublicStudyStats(','let _profilePublishedForUid='),publisher);vm.runInContext(section('let _studyProgressWrite=','function getInitials('),publisher);
 publisher.publishStudyProgress();await flush();assert.equal(viewer.currentSearchProfile.dailyGraph[0].secs,10);
 seconds=11;publisher.publishStudyProgress();await flush();assert.equal(writes.length,1,'Identical displayed minutes do not cause redundant writes');
 seconds=60;publisher.publishStudyProgress();await flush();assert.equal(viewer.currentSearchProfile.dailyGraph[0].secs,60,'The new displayed minute reaches friends without refresh');assert.equal(statsRenders,2);assert.equal(commentsRenders,0);assert.equal(draft.value,'Keep this unfinished comment');
 publisher.privacyShowStats=false;publisher.publishStudyProgress();await flush();assert.equal(writes.length,2,'Hidden statistics are never published by the live updater');publisher.privacyShowStats=true;
 publisher.publishStudyProgress();publisher.privacyShowStats=false;await flush();assert.equal(writes.length,2,'Revoking sharing before dispatch cancels the pending upload');publisher.privacyShowStats=true;
 let release;holdWrite=new Promise(resolve=>{release=resolve;});seconds=120;publisher.publishStudyProgress();await flush();
 seconds=180;publisher.publishStudyProgress();seconds=240;publisher.publishStudyProgress();assert.equal(writes.length,3,'Slow/offline writes do not build a per-tick queue');
 holdWrite=null;release();await flush();assert.equal(writes.length,4);assert.equal(writes[3].totalStudyTime,240,'Latest progress follows an in-flight write');
 const oldListener=listener;viewer.currentSearchProfile={userId:'other'};viewer.startFriendProfileSync('other');
 oldListener({exists:true,data:profile});assert.equal(viewer.currentSearchProfile.userId,'other','Late snapshot cannot replace another profile');assert.equal(unsubscribed,1);
 listener({exists:true,data:()=>({...profile(),showStats:false,showStreak:false,dailyGraph:[]})});assert.equal(viewer._friendSecs.length,0,'Privacy changes clear visible statistics');
 viewer.stopFriendProfileSync();assert.equal(unsubscribed,2);const renders=statsRenders;listener({exists:true,data:profile});assert.equal(statsRenders,renders,'Closed profile ignores late snapshots');
 publisher.currentUser={uid:'new-account'};publisher.publishStudyProgress();await flush();assert.equal(writes.length,4,'Account switches cannot upload the previous account progress');

 // Reopening a friend's profile never reads or displays the sent-message wall.
 let commentReads=0,pcRenders=0;
 const social={currentUser:{uid:'sender'},fbDb:{collection(){commentReads++;throw Error('Must not query a friend wall');}},document:{getElementById:()=>null},renderProfileComments(){pcRenders++;},
  escapeHtml:s=>String(s),jsAttr:s=>String(s),formatTime:String,friendSecsByDate:()=>0,getToday:()=> '2026-10-16'};
 Object.assign(social,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(social);
 vm.runInContext(section('const PC_MAX=','const PC_REACTIONS='),social);
 vm.runInContext(section('const PC_REACTIONS=','let _pcSentTimer='),social);
 vm.runInContext(section('async function openProfileComments(','/** A permission error'),social);
 await social.openProfileComments('student',{username:'Student'});assert.equal(commentReads,0);
 vm.runInContext("_pcItems=[{id:'old',kind:'text',text:'Old sent comment',authorId:'sender'}]",social);
 assert.doesNotMatch(social.pcMarkup(),/Old sent comment|pc-list|pc-count|No comments yet|Loading comments/);
 assert.match(social.pcMarkup(),/Leave a comment|sendProfileReaction/);
 await social.openProfileComments('student',{username:'Student'});assert.equal(commentReads,0,'Reopening cannot restore accumulated sent messages');
 console.log(file+': independent timer, live publishing/listening, privacy, slow writes, account/profile switching and transient sender UI passed.');
}
})().catch(error=>{console.error(error);process.exitCode=1;});
