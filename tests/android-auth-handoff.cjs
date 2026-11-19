const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('app/src/main/assets/index.html','utf8');
const modal = html.slice(html.indexOf('function setSignInStatus('),html.indexOf('function startSignInFromModal('));
const handoff = html.slice(html.indexOf('function handleNativeGoogleProgress('),html.indexOf('function handleNativeGoogleError('));

function setup({storageFailure=false,tokenFailure=false,hangStorage=false,hangSignIn=false}={}){
  const timers = new Map();
  const status = {textContent:'',classList:{toggle(){}}};
  let modalOpen=true,nextTimer=0;
  const persistence=[];
  const fbAuth={
    currentUser:null,
    setPersistence(type){
      persistence.push(type);
      if(hangStorage)return new Promise(()=>{});
      return storageFailure&&type==='local'
        ?Promise.reject({code:'auth/web-storage-unsupported'})
        :Promise.resolve();
    },
    signInWithCredential(){
      if(hangSignIn)return new Promise(()=>{});
      if(tokenFailure)return Promise.reject({code:'auth/invalid-credential'});
      fbAuth.currentUser={uid:'verified-user'};
      return Promise.resolve({user:fbAuth.currentUser});
    }
  };
  const firebase={auth:{GoogleAuthProvider:{credential:token=>({token})},Auth:{Persistence:{LOCAL:'local',NONE:'none'}}}};
  const ctx={
    window:{firebase},firebase,fbAuth,currentUser:null,
    nativeSignInWatchdogTimer:null,authRestoreHintActive:false,pendingAutoStart:false,
    document:{getElementById(id){return id==='signin-status'?status:{classList:{add(){modalOpen=true;},remove(){modalOpen=false;}}};}},
    setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{fn,delay});return id;},
    clearTimeout(id){timers.delete(id);},
    showToast(){},setAccountStatus(){},describeAuthError:()=>'',
  };
  Object.assign(ctx,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(ctx,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(ctx);
  vm.runInContext(modal+handoff,ctx);
  return {ctx,status,timers,persistence,isOpen:()=>modalOpen};
}

(async()=>{
  let app=setup();
  await app.ctx.handleNativeGoogleSignIn('test-token');
  assert(!app.isOpen(),'Successful Firebase handoff closes the sign-in dialog');
  assert.equal(app.timers.size,0,'Success clears the watchdog and deadlines');

  app=setup({storageFailure:true});
  await app.ctx.handleNativeGoogleSignIn('test-token');
  assert.deepEqual(app.persistence,['local','none']);
  assert(!app.isOpen(),'Storage rejection falls back to memory and still signs in');

  app=setup({tokenFailure:true});
  await app.ctx.handleNativeGoogleSignIn('test-token');
  assert(app.isOpen());
  assert.match(app.status.textContent,/auth\/invalid-credential/,'Firebase error survives opening the real dialog');

  for(const phase of ['Storage','SignIn']){
    app=setup({['hang'+phase]:true});
    const result=app.ctx.handleNativeGoogleSignIn('test-token');
    for(let i=0;i<12;i++)await Promise.resolve();
    const deadline=[...app.timers.values()].find(timer=>timer.delay===30000);
    assert(deadline,'A deadline remains active while '+phase+' hangs');
    deadline.fn();
    await result;
    assert(app.isOpen());
    assert.match(app.status.textContent,/timeout/);
    assert.equal(app.timers.size,0);
  }

  app=setup();
  await app.ctx.handleNativeGoogleSignIn('');
  assert.match(app.status.textContent,/no sign-in token/);

  // Initial session storage may never settle. The auth observer must still
  // be registered so a successful native token can update the actual app.
  let observers=0;
  const auth={setPersistence:()=>new Promise(()=>{}),onAuthStateChanged(){observers++;}};
  const authFactory=()=>auth;
  authFactory.Auth={Persistence:{LOCAL:'local'}};
  const initContext={
    _firebaseInitDone:false,window:{firebase:true},
    firebase:{apps:[],initializeApp:()=>({}),auth:authFactory,firestore:()=>({})},
    FIREBASE_CONFIG:{},currentUser:null,
    requestPersistentStorage(){},hadPreviousSession:()=>false,
    IS_ANDROID_WEBVIEW:true,useNativeAndroidAuth:()=>true,scheduleNativeGoogleRestore(){},
  };
  initContext.cloudApplyQuotaPause=()=>{};Object.assign(initContext,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(initContext);
  const initStart=html.indexOf('function initFirebase(){');
  const initEnd=html.indexOf('// ---- AUDIO ENGINE ----',initStart);
  vm.runInContext(html.slice(initStart,initEnd),initContext);
  initContext.initFirebase();
  assert.equal(observers,1,'Auth observation starts even when initial storage setup hangs');
  initContext.initFirebase();
  assert.equal(observers,1,'Firebase initialization remains idempotent');
  console.log('Passed actual dialog + Firebase handoff: success, storage fallback, token failure, storage/sign-in timeouts, and empty token.');
})().catch(error=>{console.error(error);process.exitCode=1;});
