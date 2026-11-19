const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');let saves=0,refreshes=0;
 const ctx={_currentBg:{type:'image'},bgFit:'stretch',bgPosX:50,bgPosY:50,bgZoom:100,
  clampPct:(v,a,b)=>Math.max(a,Math.min(b,Math.round(v))),refreshBgImageLayout(){refreshes++;},savePrefs(){saves++;},scheduleCloudSync(){},
  onBgPosInput(axis,value){ctx[axis==='x'?'bgPosX':'bgPosY']=value;},onBgZoomInput(value){ctx.bgZoom=value;}};
 Object.assign(ctx,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(ctx,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(ctx);vm.runInContext(html.slice(html.indexOf('function bindBgCropPreview('),html.indexOf('function setBgFit(')),ctx);
 const handlers={},el={clientWidth:200,clientHeight:200,addEventListener:(n,fn)=>handlers[n]=fn,setPointerCapture(){},hasPointerCapture:()=>false};
 ctx.bindBgCropPreview(el);ctx.bindBgCropPreview(el);
 handlers.pointerdown({pointerId:1,clientX:100,clientY:100});assert.equal(ctx.bgFit,'stretch','Dragging must preserve selected fit');
 handlers.pointermove({pointerId:1,clientX:150,clientY:80});assert.equal(ctx.bgPosX,25);assert.equal(ctx.bgPosY,60);
 assert.equal(saves,0,'Do not write preferences during every drag frame');handlers.pointerup({pointerId:1});assert.equal(saves,1);
 handlers.pointerdown({pointerId:1,clientX:0,clientY:0});handlers.pointerdown({pointerId:2,clientX:100,clientY:0});
 handlers.pointermove({pointerId:2,clientX:200,clientY:0});assert.equal(ctx.bgZoom,200);
 handlers.pointercancel({pointerId:1});handlers.pointerup({pointerId:2});
 handlers.wheel({deltaY:-10000,preventDefault(){}});assert.equal(ctx.bgZoom,300);
 handlers.keydown({key:'-',preventDefault(){}});assert.equal(ctx.bgZoom,290);
 assert(html.includes('class="bg-preview-timer"'));assert(!html.includes('id="bg-posx-input"'));assert(!html.includes('id="bg-zoom-input"'));
}
console.log('Passed crop dragging, pinch zoom, limits, keyboard controls, gesture persistence, timer preview and removal of positioning sliders.');
