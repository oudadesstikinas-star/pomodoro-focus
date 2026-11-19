const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('app/src/main/assets/index.html', 'utf8');
const start = html.indexOf('function handleNativeGoogleError(');
const end = html.indexOf('function handleNativeGoogleRestoreError(', start);
assert(start >= 0 && end > start, 'Native error handler is present');

function error(code, diagnostics = '', signedIn = false) {
  const calls = [];
  const status = {textContent:'', classList:{toggle(){}}};
  const context = {
    authRestoreHintActive: false,
    pendingAutoStart: false,
    document: {getElementById(id){
      return id === 'signin-status' ? status : {classList:{add(){},remove(){}}};
    }},
    currentUser: signedIn ? { uid: 'existing-session' } : null,
    fbAuth: null,
    nativeSignInWatchdogTimer: null,
    clearTimeout() {},
    authLogAdd() {},
    setSignInStatus: (...args) => calls.push(['status', ...args]),
    setAccountStatus: (...args) => calls.push(['account', ...args]),
    openSignInPrompt: (...args) => calls.push(['prompt', ...args]),
    reportError: (...args) => calls.push(['report', ...args]),
    showToast: (...args) => calls.push(['toast', ...args]),
  };
  Object.assign(context,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(context);
  const modalStart = html.indexOf('function setSignInStatus(');
  const modalEnd = html.indexOf('function startSignInFromModal(', modalStart);
  vm.runInContext(html.slice(modalStart, modalEnd), context);
  const setStatus = context.setSignInStatus;
  context.setSignInStatus = (...args) => {calls.push(['status', ...args]);setStatus(...args);};
  const openPrompt = context.openSignInPrompt;
  context.openSignInPrompt = (...args) => {calls.push(['prompt', ...args]);openPrompt(...args);};
  vm.runInContext(html.slice(start, end), context);
  context.handleNativeGoogleError(code, diagnostics);
  calls.visibleStatus = status.textContent;
  return calls;
}

const misconfigured = error('google-sign-in-status-10', 'package=com.pomodorofocus.timer; SHA-1=test');
assert.match(misconfigured[0][1], /OAuth configuration/);
assert.match(misconfigured[0][1], /SHA-1=test/);
assert.equal(misconfigured[0][2], true);
assert(misconfigured.some(call => call[0] === 'prompt'));
assert.match(misconfigured.visibleStatus, /OAuth configuration/, 'Opening the real modal must preserve the error');
assert.match(error('google-id-token-missing')[0][1], /OAuth configuration/);

for (const code of ['TYPE_USER_CANCELED', 'android.credentials.GetCredentialException.TYPE_USER_CANCELED', 'google-sign-in-status-12501']) {
  const canceled = error(code);
  assert.match(canceled[0][1], /was canceled/);
  assert(!canceled.some(call => call[0] === 'prompt' || call[0] === 'report'));
}

const reauth = error('TYPE_USER_CANCELED', 'Android detail=[16] Account reauth failed.');
assert.match(reauth[0][1], /compare the APK package and signing SHA-1/);
assert.equal(reauth[0][2], true);
assert.match(error('google-sign-in-status-7')[0][1], /connection/);
assert.match(error('NoCredentialException')[1][1], /Add an account/);
assert.equal(error('google-sign-in-status-10', '', true).length, 0);

// Parse every packaged inline script to catch a syntax error before distributing.
let scripts = 0;
for (const match of html.matchAll(/^<script\b[^>]*>([\s\S]*?)<\/script>/gmi)) {
  scripts++;
  if (match[1].trim()) new vm.Script(match[1]);
}
assert.equal(scripts, 5, 'All five actual script elements were checked');
console.log('Passed Android OAuth, cancellation, reauth, network, account, session, and script syntax checks.');
