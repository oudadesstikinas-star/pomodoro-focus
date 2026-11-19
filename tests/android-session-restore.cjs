const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
const restore=html.slice(html.indexOf('function restoreNativeGoogleSignIn('),html.indexOf("window.addEventListener('visibilitychange'",html.indexOf('function restoreNativeGoogleSignIn(')));
const signIn=html.slice(html.indexOf('function signInGoogle(){'),html.indexOf('function handleNativeGoogleProgress('));
function setup(){
  const calls={restore:0,interactive:0,closed:0};
  const timers=[];
  const context={
    currentUser:null,fbAuth:{currentUser:null},firebaseAuthStateResolved:false,
    signOutRequested:false,lastNativeRestoreAttempt:0,authRestoreHintActive:false,
    nativeRestoreTimer:null,nativeSignInWatchdogTimer:null,
    hadPreviousSession:()=>true,useNativeAndroidAuth:()=>true,
    window:{AndroidAuth:{restoreGoogleSignIn(){calls.restore++;},startGoogleSignIn(){calls.interactive++;}}},
    document:{getElementById:()=>({textContent:''})},
    setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){},
    updateAuthUI(){},setSignInStatus(){},closeSignInPrompt(){calls.closed++;},Date:{now:()=>10000},
  };
  Object.assign(context,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(context);vm.runInContext(restore+signIn,context);
  return {context,calls,timers};
}
let app=setup();
app.context.scheduleNativeGoogleRestore();
assert.equal(app.timers.length,0,'No native restoration before the first Firebase auth result');
assert.equal(app.context.restoreNativeGoogleSignIn(true),false,'Force cannot bypass unresolved Firebase state');
app.context.signInGoogle();
assert.equal(app.calls.interactive,0,'An early Sign in tap must wait for the saved Firebase session check');

app=setup();app.context.firebaseAuthStateResolved=true;
app.context.fbAuth.currentUser={uid:'persisted-session'};
app.context.scheduleNativeGoogleRestore();
app.context.restoreNativeGoogleSignIn(true);
app.context.signInGoogle();
assert.equal(app.calls.restore,0,'Firebase persisted session blocks restoration even before app observer updates');
assert.equal(app.calls.interactive,0,'Existing Firebase session blocks interactive account selection');

app=setup();app.context.firebaseAuthStateResolved=true;
app.context.currentUser={uid:'observed-session'};
app.context.scheduleNativeGoogleRestore();app.context.signInGoogle();
assert.equal(app.calls.restore+app.calls.interactive,0);

app=setup();app.context.firebaseAuthStateResolved=true;
app.context.scheduleNativeGoogleRestore();
app.context.fbAuth.currentUser={uid:'restored-after-scheduling'};
app.timers[0]();
assert.equal(app.calls.restore,0,'A session restored after scheduling still prevents native restoration');

app=setup();app.context.firebaseAuthStateResolved=true;
app.context.scheduleNativeGoogleRestore();app.timers[0]();
assert.equal(app.calls.restore,1,'A confirmed signed-out session may attempt silent restoration');
assert.equal(app.calls.interactive,0);
app.context.signInGoogle();
assert.equal(app.calls.interactive,1,'Explicit sign-in remains available while signed out');

app=setup();app.context.firebaseAuthStateResolved=true;app.context.signOutRequested=true;
app.context.scheduleNativeGoogleRestore();
assert.equal(app.calls.restore,0,'Explicit sign-out never automatically signs back in');
console.log('Passed startup/resume session gates, restored-session race, signed-out restoration, and explicit sign-in/sign-out checks.');
