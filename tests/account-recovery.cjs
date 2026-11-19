const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const flush=async()=>{for(let n=0;n<20;n++)await Promise.resolve();};
(async()=>{
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let epoch=1,fail=false,pending=false,duplicate=false,friendReads=0,authOut=0,localSaves=0,deletes=[],toast='';
 const memory=new Map(),never=new Promise(()=>{}),nodes=new Map();
 for(const id of ['friends-tabs','friends-quick-list','friend-request-list'])nodes.set(id,{innerHTML:'',hidden:false});
 const doc={id:'me__friend',data:()=>({requesterId:'me',recipientId:'friend',status:'accepted',recipientUsername:'Study buddy'})};
 const reverse={id:'friend__me',data:()=>({requesterId:'friend',recipientId:'me',status:'accepted',requesterUsername:'Study buddy'})};
 const query=field=>({get:async()=>{friendReads++;if(pending)return never;if(fail)throw Object.assign(Error('offline'),{code:'unavailable'});return {forEach:fn=>{if(field==='requesterId')fn(doc);else if(duplicate)fn(reverse)}};}});
 const db={collection:()=>({where:field=>query(field),doc:id=>({id,get:async()=>({exists:id==='me__friend',id}),delete:async()=>{if(fail)throw Error('permission-denied');deletes.push(id);}})})};
 const c={console,Promise,JSON,Math,Date,fbDb:db,currentUser:{uid:'me'},friendRequestsState:{incoming:[],outgoing:[],friends:[]},
  document:{getElementById:id=>nodes.get(id)},localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)},
  setTimeout:(fn,ms)=>setTimeout(fn,Math.min(ms,10)),clearTimeout,
  authEpochNow:()=>epoch,authEpochStale:(e,uid)=>e!==epoch||c.currentUser?.uid!==uid,
  renderFriendsPanelTabs(){},renderFriendsQuickList(){},renderFriendRequestsUI(){},renderFriendRequests(){},renderSearchPanel(){},
  syncFriendStudyStrip(){},stopFriendStudyStrip(){},reportError(){},setUserSearchStatus(){},refreshCurrentSearchRelation:async()=>{},
  fetchPublicProfileById:async()=>({username:'Study buddy',showStats:true,dailyGraph:[]}),escapeHtml:String,jsAttr:String,avatarMarkup:()=>'',DEFAULT_PROFILE_IMAGE:'',
  getRequestAvatarMarkup:()=>'',getRequestDisplayName:()=>'',confirm:()=>true,showToast:t=>toast=t,
  clearNativeCheerAccount(){},authLogAdd(){},lastNativeRestoreAttempt:0,signOutRequested:false,authRestoreHintActive:true,forgetHadSession(){},running:false,_strictSessionEnding:false,
  stopTimer(){},persistRecords(){localSaves++;},persistStateSnapshot(){localSaves++;},flushSessionState:()=>never,
  syncTimer:null,nativeRestoreTimer:null,window:{},useNativeAndroidAuth:()=>false,fbAuth:{signOut:async()=>{authOut++;}},
 };
 Object.assign(c,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(c,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(c);
 c.setInterval=()=>0;c.navigator={onLine:true};c.accountStateLoaded=false;c.document.addEventListener=()=>{};c.window.addEventListener=()=>{};
 vm.runInContext(section('function cloudDeadline(','let _profilePublishedForUid='),c);
 vm.runInContext(section("let friendsPanelTab='friends';",'/* The bell should know'),c);
 vm.runInContext(section('async function loadFriendRequests(){','async function getFriendRelationship('),c);
 vm.runInContext(section('async function removeFriendship(','async function unfriendUser('),c);
 vm.runInContext(section('const _socialBusy=','/** Plain language'),c);
 vm.runInContext(section('let _signOutForced=','/* --------------------------------------------------------------------'),c);
 await c.loadFriendRequests();assert.equal(c.friendRequestsState.friends.length,1);assert.equal(friendReads,2);
 assert.equal(JSON.parse(memory.get('pomodoro-friends:me')).friends[0].friendStudyProfile,undefined,'Friend cache must not restore revoked statistics');
 fail=true;await c.loadFriendRequests();assert.equal(c.friendRequestsState.friends.length,1,'Offline refresh retains this account’s confirmed friends');
 assert.match(nodes.get('friends-quick-list').innerHTML,/Retry sync/);assert.match(nodes.get('friends-quick-list').innerHTML,/Study buddy/);
 c.friendRequestsState={incoming:[],outgoing:[],friends:[]};vm.runInContext("_friendsOwnerUid=''",c);c.restoreFriendsCache('me');
 assert.equal(c.friendRequestsState.friends[0].friendId,'friend','Reload restores membership from the correct owner cache');
 pending=true;await c.loadFriendRequests();assert.equal(c.friendRequestsState.friends.length,1,'An unanswered SDK query times out without erasing friends');
 let readResolve;c.fbDb={collection:()=>({where:()=>({get:()=>new Promise(resolve=>{readResolve=resolve})})})};
 const inFlight=c.loadFriendRequests();c.currentUser={uid:'other'};epoch++;c.restoreFriendsCache('other');
 readResolve?.({forEach:fn=>fn(doc)});await inFlight;assert.equal(c.friendRequestsState.friends.length,0,'Late responses cannot leak another owner’s friends');
 c.currentUser={uid:'me'};epoch++;c.fbDb=db;c.restoreFriendsCache('me');pending=false;
 await assert.rejects(c.removeFriendship('friend'),/permission/);assert.equal(deletes.length,0,'Refused deletion must not claim success or discard membership');
 fail=false;await c.removeFriendship('friend');assert.deepEqual(deletes,['me__friend'],'Only the actual friendship document is deleted');assert.equal(c.friendRequestsState.friends.length,0);
 duplicate=true;await c.loadFriendRequests();assert.equal(c.friendRequestsState.friends.length,1,'Crossed accepted requests render one friend');
 await c.removeFriendship('friend');assert.deepEqual(new Set(deletes.slice(1)),new Set(['friend__me','me__friend']),'Both crossed links are removed so the friend cannot reappear');
 await c.withSocialLock('test',async()=>{await assert.rejects(c.cloudDeadline(never),/timed out/)});assert.equal(c.socialBusy('test'),false,'Timed-out SDK calls release the button lock');
 await c.signOutGoogle();await flush();assert.equal(authOut,1,'An unanswered cloud save cannot prevent SDK sign-out');assert.ok(localSaves>=2,'The owner’s local work is saved before sign-out');
 console.log(file+': account cache isolation, failed/stalled refresh, late response, honest deletion, lock recovery and offline sign-out passed.');
}
})().catch(error=>{console.error(error);process.exitCode=1;});
