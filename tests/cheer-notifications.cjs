const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 const memory=new Map(),notifications=[],writes=[],owners=[],policies=[];let toastCount=0,epoch=1;
 const c={Date,Math,JSON,Set,Map,String,Object,currentUser:{uid:'me'},
  window:{AndroidNotifications:{configureCheers:uid=>owners.push(uid),setCheerFocusState:(uid,until)=>policies.push({uid,until}),sendCheerNotification:(title,body,id)=>notifications.push({title,body,id})}},
  HAS_NATIVE_ANDROID_NOTIFICATIONS:true,running:true,sessionPaused:false,mode:'work',remaining:1500,
  _session:{mode:'work',legStartWall:Date.now(),plannedSecs:1500,accumulatedSecs:100},
  localStorage:{getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value)},
  readRawStorage:key=>memory.get(key)||null,writeRawStorage:(key,value)=>{memory.set(key,value);return true},
  readJson:(key,fallback)=>JSON.parse(memory.get(key)||JSON.stringify(fallback)),writeJson:(key,value)=>memory.set(key,JSON.stringify(value)),
  authEpochNow:()=>epoch,authEpochStale:(e,uid)=>e!==epoch||c.currentUser?.uid!==uid,cloudDeadline:operation=>typeof operation==='function'?operation():operation,
  fbDb:{collection(name){
   assert.equal(name,'users');return {doc(uid){
    assert.equal(uid,'me');return {collection(sub){
     assert.equal(sub,'devices');return {doc:id=>({set:async data=>writes.push({uid,id,data}),delete:async()=>writes.push({deleted:id})})};
    }};
   }};
  }},
  firebase:{firestore:{FieldValue:{serverTimestamp:()=>1}}},reportError:(name,e)=>{throw e},
  showToast(){toastCount++},setAppSection(){},isSectionedMobileLayout:()=>true,openInboxPanel(){},
  _inboxItems:[],inboxSeenMs:()=>0,
 };
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);
 vm.runInContext(slice('let _nativeInboxPending=','/* Social alerts wait only'),c);
 vm.runInContext(slice('function cheerFocusActive(){','const INBOX_POLL_MS='),c);
 const now=Date.now();c._inboxItems=[{id:'reaction',kind0:'cheer',authorId:'friend',authorName:'Alex',createdAtMs:now,text:'Keep it up!'}];
 c.announceNewCheers();assert.equal(notifications.length,0,'A running focus session holds phone notifications and toasts');assert.equal(toastCount,0);
 assert.equal(policies.at(-1).until,c._session.legStartWall+1400000,'Native mute uses the durable session deadline');
 c.running=false;c.sessionPaused=true;c.announceNewCheers();assert.equal(notifications.length,1,'Pausing focus releases the held cheer');assert.equal(toastCount,1);assert.equal(policies.at(-1).until,0);
 c.announceNewCheers();assert.equal(notifications.length,1,'The same snapshot does not announce twice');
 c._inboxItems[0].createdAtMs=now+1;c.announceNewCheers();assert.equal(notifications.length,2,'A repeated cheer is a new send even though its reaction document ID is unchanged');
 for(const phase of ['short','long']){
  c.running=true;c.sessionPaused=false;c.mode=phase;c._session={mode:phase};c._inboxItems[0].createdAtMs++;
  const before=notifications.length;c.announceNewCheers();assert.equal(notifications.length,before+1,phase+' break allows notifications');assert.equal(policies.at(-1).until,0);
 }
 c.running=false;c.mode='work';c._session=null;c._inboxItems[0].createdAtMs++;
 let before=notifications.length;c.announceNewCheers();assert.equal(notifications.length,before+1,'Idle focus mode allows notifications');
 c.running=true;c._session={mode:'work'};c._inboxItems[0].createdAtMs++;
 before=notifications.length;c.announceNewCheers();assert.equal(notifications.length,before,'Resumed focus holds the new cheer');
 c.running=false;c._session=null;c.announceNewCheers();assert.equal(notifications.length,before+1,'Finishing focus delivers the held cheer once');c.announceNewCheers();assert.equal(notifications.length,before+1);
 // The web notification route must follow the same policy as the Android bridge.
 c.HAS_NATIVE_ANDROID_NOTIFICATIONS=false;c.window.Notification=function(title,options){notifications.push({title,...options})};c.Notification=c.window.Notification;c.Notification.permission='granted';c.navigator={};c.notificationTargetUrl=()=>'?inbox=1';
 for(const phase of ['work','short','long']){
  c.running=true;c.mode=phase;c._session={mode:phase};c._inboxItems[0].createdAtMs++;
  before=notifications.length;c.announceNewCheers();assert.equal(notifications.length,before+(phase==='work'?0:1),'Browser notification policy for '+phase);
 }
 const dot={};c.document={getElementById:()=>dot};c.inboxUnread=()=>1;
 vm.runInContext(slice('function syncInboxDot(){','async function loadInbox(){'),c);
 for(const phase of ['work','short','long']){
  c.mode=phase;c._session={mode:phase};c.running=true;c.syncInboxDot();assert.equal(dot.hidden,phase==='work','Unread indicator policy for '+phase);
 }
 let workerReady;const workerNotifications=[];
 c.navigator.serviceWorker={ready:new Promise(resolve=>workerReady=resolve)};
 c.running=false;c._session=null;c._inboxItems[0].createdAtMs++;before=notifications.length;
 c.announceNewCheers();c.running=true;c.mode='work';c._session={mode:'work'};
 workerReady({showNotification:(title,options)=>workerNotifications.push({title,...options})});await flush();
 assert.equal(workerNotifications.length,0,'A slow service worker cannot interrupt a newly started focus timer');
 c.running=false;c.announceNewCheers();await flush();assert.equal(workerNotifications.length,1,'A cheer deferred by worker startup is delivered after focus');
 await c.window.handleNativePushToken({ownerId:'other',installationId:'12345678-1234-1234-1234-123456789012',token:'X'.repeat(100)});assert.equal(writes.length,0);
 await c.window.handleNativePushToken({ownerId:'me',installationId:'12345678-1234-1234-1234-123456789012',token:'X'.repeat(100)});
 assert.equal(writes.length,1);assert.equal(writes[0].data.platform,'android','FCM tokens are saved only below the signed-in user’s private document');
 c.clearNativeCheerAccount('me');await flush();assert.equal(owners.at(-1),'');assert.equal(writes[1].deleted,writes[0].id);
 console.log(file+': focus suppression, paused/idle/short/long delivery on web and Android, held cheers, deduplication, private registration and sign-out cleanup passed.');
}
const service=fs.readFileSync('app/src/main/java/com/example/myapplication/CheerMessagingService.java','utf8');
assert.match(service,/extends FirebaseMessagingService/);assert.match(service,/onMessageReceived/);
const activity=fs.readFileSync('app/src/main/java/com/example/myapplication/MainActivity.java','utf8');
assert.match(activity,/onNewIntent[\s\S]*deliverNotificationIntent/);assert.match(activity,/handleNativeOpenInbox/);
console.log('Android receiver and cold/warm notification-open routing are connected.');
})().catch(error=>{console.error(error);process.exitCode=1});
