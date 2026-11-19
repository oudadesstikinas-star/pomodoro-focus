const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8'),slice=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 let epoch=1,allow=true,writeCount=0,hold,release;const saved=[];
 const identities={me:{username:'Saved Sender',publicId:'saved-handle',profileImage:''},friend:{username:'Saved Friend',publicId:'friend-handle',allowComments:true}};
 const ref=(collection,id)=>({collection,id:id||'auto-comment'});
 const db={collection:collection=>({doc:id=>ref(collection,id)}),runTransaction:async callback=>callback({
  get:async r=>{if(hold){await hold;hold=null}return {exists:!!identities[r.id],data:()=>({...identities[r.id],...(r.id==='friend'?{allowComments:allow}:{})})}},
  set:(r,data)=>{assert.equal(data.authorName,identities[data.authorId].username);assert.equal(data.authorPublicId,identities[data.authorId].publicId);writeCount++;saved.push({id:r.id,...data})}
 })};
 const c={Date,Math,JSON,String,Error,Object,currentUser:{uid:'me'},fbDb:db,_pcOwnerId:'friend',_pcWallOpen:true,_pcItems:[],_pcState:'ready',_pcNote:'',PC_MAX:300,
  authEpochNow:()=>epoch,authEpochStale:(e,uid)=>e!==epoch||uid!==c.currentUser.uid,ensureProfilePublished:async()=>true,
  cloudRequestsAllowed:()=>true,cloudIsQuotaError:()=>false,cloudDeadline:fn=>fn(),reportError(){},getProfileUsername:()=> 'Stale Local Name',currentPublicId:'old-local-id',openSignInPrompt(){}};
 vm.createContext(c);vm.runInContext(slice('function socialWriteError(','async function postProfileComment(){'),c);
 assert.equal(await c.pcWrite({text:'Keep it up!',kind:'reaction',reactionId:'fire',emoji:'🔥'}),true);
 assert.equal(saved[0].authorName,'Saved Sender');assert.equal(saved[0].authorPublicId,'saved-handle');assert.equal(saved[0].id,'me__friend__fire');
 c.currentUser={uid:'friend'};c._pcOwnerId='me';assert.equal(await c.pcWrite({text:'You got this!',kind:'text'}),true,'Both send directions work with saved identities');
 c.currentUser={uid:'me'};c._pcOwnerId='friend';allow=false;assert.equal(await c.pcWrite({text:'No',kind:'text'}),false);assert.match(c._pcNote,/turned off/);assert.equal(writeCount,2);
 allow=true;delete identities.friend;assert.equal(await c.pcWrite({text:'No',kind:'text'}),false);assert.match(c._pcNote,/no longer available/);
 identities.friend={username:'Saved Friend',publicId:'friend'};hold=new Promise(resolve=>release=resolve);
 const pending=c.pcWrite({text:'Never switch owners',kind:'text'});await Promise.resolve();await Promise.resolve();epoch++;c.currentUser={uid:'friend'};release();assert.equal(await pending,false);assert.equal(writeCount,2,'Switching accounts cancels the old sender');
 console.log(file+': canonical sender identity, both directions, disabled/missing targets and account-switch cancellation passed.');
}})().catch(error=>{console.error(error);process.exitCode=1});
