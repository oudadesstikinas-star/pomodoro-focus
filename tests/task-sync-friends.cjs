const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 const ctx={normalizeTodoCollection:todos=>todos.filter(t=>t.id!==99).map(t=>({...t})),Date,Math,Number,JSON};ctx.clearTimeout=()=>{};ctx.setTimeout=()=>1;Object.assign(ctx,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(ctx,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(ctx);
 vm.runInContext(section('function mergeTodoCollections(', 'function normalizeTimerSettings('),ctx);
 const older={id:1,text:'Read',spentSecs:0,sortId:3,orderUpdatedAt:10};
 const newer={id:1,text:'Read',spentSecs:3600,sortId:1,orderUpdatedAt:20};
 for(const [a,b] of [[older,newer],[newer,older]]){
  const merged=ctx.mergeTodoCollections([a],[b])[0];assert.equal(merged.spentSecs,3600);assert.equal(merged.sortId,1);assert.equal(merged.orderUpdatedAt,20);
 }
 assert.equal(ctx.mergeTodoCollections([older],[{id:99,spentSecs:100}]).length,1,'Deleted tasks cannot return');
 let snapshot,unsubscribed=0,persisted=0,renders=0,healed=0;
 Object.assign(ctx,{fbDb:{collection:()=>({doc:()=>({onSnapshot:cb=>{snapshot=cb;return()=>unsubscribed++;}})})},currentUser:{uid:'me'},accountStateLoaded:true,scheduleCloudSync(){healed++;},authEpochNow:()=>1,authEpochStale:()=>false,mergeTodoTombstones(){},normalizeStateMeta:x=>x,getSectionTimestamp:()=>10,setSectionTimestamp(){},_todos:[older],isApplyingCloud:false,store:{set(){persisted++;}},KEYS:{TODO:'todo'},persistStateSnapshot(){},renderTodos(){renders++;},renderActiveTaskPanel(){},reportError(){}});
 ctx.syncLiveAccountRecords=()=>false;
 vm.runInContext(section('let taskStateUnsubscribe=null;', 'function stopLiveSessionSync(){'),ctx);
 ctx.startOwnSharingSync=()=>{};ctx.stopOwnSharingSync=()=>{};ctx.accountDocumentState=data=>data.state;ctx.startTaskStateSync();snapshot({exists:true,data:()=>({state:{todos:[newer],meta:{todos:20}}})});
 assert.equal(ctx._todos[0].spentSecs,3600);assert.equal(persisted,1);assert.equal(renders,1);assert.equal(ctx.isApplyingCloud,false);
 snapshot({exists:true,data:()=>({state:{todos:[older],meta:{todos:10}}})});assert.equal(ctx._todos[0].spentSecs,3600,'Late snapshot preserves earned time');assert.equal(healed,1,'A stale cloud write is repaired');
 ctx.stopTaskStateSync();assert.equal(unsubscribed,1);
 assert.ok(section('async function loadCloudState(){','async function resetAppToDefaults(').includes('startTaskStateSync();'),'Listener starts after account state loads');
 let saved=0,cloud=0;ctx._todos=[{id:1},{id:2},{id:3}];Object.assign(ctx,{materializeTodo:id=>ctx._todos.find(t=>String(t.id)===String(id)),persistTodos(){saved++;},scheduleCloudSync(){cloud++;},todosDirty:false});
 vm.runInContext(section('function saveDraggedTodoOrder(', 'function initTodoReordering('),ctx);ctx.saveDraggedTodoOrder(['3','1','2']);
 assert.equal(ctx._todos.find(t=>t.id===3).sortId,3);assert.equal(ctx._todos.find(t=>t.id===2).sortId,1);assert.equal(saved,1);assert.equal(cloud,1);
 // Real touch motion, reorder, drop cleanup and scroll cancellation are verified
 // with a rendering browser in session-drag-browser.cjs. DOM stubs cannot model
 // native pointer cancellation, fixed positioning or animation geometry.
 const elements=new Map(['friends-tabs','friends-quick-list','friend-request-list'].map(id=>[id,{innerHTML:'',hidden:false}]));
 Object.assign(ctx,{document:{getElementById:id=>elements.get(id)},currentUser:{uid:'me'},friendRequestsState:{friends:[{friendId:'f',friendUsername:'<A>',friendPublicId:'alice'}],incoming:[{id:'r',requesterUsername:'Bob'}],outgoing:[{id:'s',recipientUsername:'Carol'}]},escapeHtml:s=>String(s).replaceAll('<','&lt;').replaceAll('>','&gt;'),jsAttr:s=>s,avatarMarkup:()=>'<span>Avatar</span>',DEFAULT_PROFILE_IMAGE:'',getRequestAvatarMarkup:()=>'<span>Avatar</span>',getRequestDisplayName:(r,d)=>d==='incoming'?r.requesterUsername:r.recipientUsername});
 vm.runInContext(section("let friendsPanelTab='friends';",'/* The bell should know'),ctx);
 vm.runInContext(section('function renderFriendRequestsUI(){','async function fetchPublicProfileById('),ctx);
 ctx.setFriendsPanelTab('friends');assert.match(elements.get('friends-tabs').innerHTML,/Friends<span>1/);assert.match(elements.get('friends-quick-list').innerHTML,/&lt;A&gt;/);assert.equal(elements.get('friend-request-list').hidden,true);
 ctx.setFriendsPanelTab('incoming');assert.match(elements.get('friend-request-list').innerHTML,/Accept/);assert.doesNotMatch(elements.get('friend-request-list').innerHTML,/Carol/);
 ctx.setFriendsPanelTab('outgoing');assert.match(elements.get('friend-request-list').innerHTML,/Pending/);assert.match(elements.get('friend-request-list').innerHTML,/cancelFriendRequest/);
 vm.runInContext("friendsLoadState='loading';renderFriendRequestsUI();",ctx);assert.match(elements.get('friend-request-list').innerHTML,/Carol/,'Refreshing preserves existing requests');
 vm.runInContext("friendsLoadState='stale';renderFriendsQuickList();",ctx);assert.match(elements.get('friends-quick-list').innerHTML,/Retry sync/);assert.match(elements.get('friends-quick-list').innerHTML,/&lt;A&gt;/);
 vm.runInContext("friendRequestsState={incoming:[],outgoing:[],friends:[]};friendsLoadState='error';renderFriendsQuickList();",ctx);assert.match(elements.get('friends-quick-list').innerHTML,/Retry/);
}
for(const file of ['ReminderActivity.java','ReminderOverlay.java']){
 const java=fs.readFileSync('app/src/main/java/com/example/myapplication/'+file,'utf8');assert.doesNotMatch(java,/setTranslation[XY]/,'Dismiss control stays fixed');assert.match(java,/ACTION_DISMISS/);
}
console.log('Passed cross-device task progress, late snapshots, listener lifecycle, deletion filtering, synced ordering, Friends tabs/states/actions, and stationary native swipe checks.');
