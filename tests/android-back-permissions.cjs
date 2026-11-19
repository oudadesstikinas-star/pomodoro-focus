const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
const start=html.indexOf('window.handleAndroidBack=function(){');
const back=html.slice(start,html.indexOf('/* ------------------------------------------------------------------',start));
function setup(){
  const elements=new Map(), calls=[];
  function element(id){
    if(!elements.has(id)){
      const classes=new Set();
      elements.set(id,{dataset:{},hidden:true,innerHTML:'',classList:{contains:c=>classes.has(c),add:c=>classes.add(c),remove:c=>classes.delete(c)}});
    }
    return elements.get(id);
  }
  const context={window:{},document:{getElementById:element,body:element('body')},
    appSectionBackStack:[],currentAppSection:'timer',strictMode:'off',strictSessionActive:false,running:false,
    streakPanelOpen:false,musicLaunchOpen:false,searchPanelOpen:false,inboxOpen:false,recallOpen:false,
    isSectionedMobileLayout:()=>true,reportError(){throw Error('Back failed');},
    openAppSection(section,options){calls.push(['section',section]);context.currentAppSection=section;assert.equal(options.fromBack,true);},
    closeSectionDropdowns(){calls.push(['closePanels']);},
    closePrefsCategory(){delete element('prefs-wrap').dataset.cat;calls.push(['category']);},
    togglePrefs(){element('prefs-dropdown').classList.remove('open');calls.push(['settings']);},
  };
  for(const [fn,id] of [['closeWheelPicker','wheel-picker'],['closeRepeatPicker','repeat-picker'],['closeTaskPriorityMenu','task-priority-menu'],
    ['closeUserCardMenu','uc-menu-wrap'],['closeReportDialog','report-modal'],['closeDeleteAccount','delete-account-modal'],
    ['closeQuizModal','quiz-modal'],['closeStrictApps','strict-apps-modal'],['closeStrictModal','strict-modal'],
    ['closeProfileEditor','profile-modal'],['closeSignInPrompt','signin-modal'],['closeTaskPicker','task-picker'],
    ['closeTaskDetail','task-detail'],['closeSessionDone','session-done']]){
    context[fn]=()=>{element(id).classList.remove('open');calls.push([fn]);};
  }
  context.window.closeBreathe=()=>element('breathe-modal').classList.remove('open');
  Object.assign(context,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(context);vm.runInContext(back,context);
  return {context,element,calls,press:()=>context.window.handleAndroidBack()};
}
let app=setup();
for(const id of ['wheel-picker','repeat-picker','task-detail'])app.element(id).classList.add('open');
assert.equal(app.press(),true);assert.equal(app.calls[0][0],'closeWheelPicker');
assert(app.element('task-detail').classList.contains('open'),'Task page stays open behind picker');
app.press();assert.equal(app.calls[1][0],'closeRepeatPicker');
app.press();assert.equal(app.calls[2][0],'closeTaskDetail');
app=setup();app.element('prefs-dropdown').classList.add('open');app.element('prefs-wrap').dataset.cat='focus';
app.element('strict-modal').classList.add('open');app.element('strict-apps-modal').classList.add('open');
app.press();assert.equal(app.calls[0][0],'closeStrictApps');
app.press();assert.equal(app.calls[1][0],'closeStrictModal');
app.press();assert.equal(app.calls[2][0],'category');assert(app.element('prefs-dropdown').classList.contains('open'));
app.press();assert.equal(app.calls[3][0],'settings');
app=setup();app.context.currentAppSection='profile';app.context.appSectionBackStack.push('timer','todo');
app.press();assert.equal(app.context.currentAppSection,'todo');
app.press();assert.equal(app.context.currentAppSection,'timer');
assert.equal(app.press(),false,'Only the root screen yields Back to Android');
for(const id of ['profile-modal','quiz-modal','delete-account-modal','signin-modal','session-done']){
  app=setup();app.element(id).classList.add('open');assert.equal(app.press(),true);assert(!app.element(id).classList.contains('open'));
}
assert(!html.includes('id="native-strict-permissions"'));
assert(!html.includes('id="native-background-permissions"'));
assert(!html.includes('renderNativePermissions'));
console.log('Passed nested task/settings Back, tab history, root Back and removal of permission panels.');
