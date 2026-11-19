'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {cheerPayload}=require('../cheer-payload');

function fixture({blocked=false,allowComments=true,responses}={}){
  let handler,options,transactionDeletes=0;
  const sends=[];
  const devices=[{id:'phone',ref:{path:'users/recipient/devices/phone'},data:()=>({platform:'android',token:'test-private-token-1234567890'})}];
  const db={
    doc:path=>({path}),
    getAll:async()=>[
      {exists:true,data:()=>({allowComments})},
      {exists:true,data:()=>({username:'Trusted Alex'})},
      {exists:blocked},{exists:false}
    ],
    collection:name=>{assert.equal(name,'users');return {doc:uid=>{
      assert.equal(uid,'recipient');return {collection:sub=>{
        assert.equal(sub,'devices');return {limit:()=>({get:async()=>({docs:devices})})};
      }};
    }};},
    runTransaction:async callback=>callback({get:async()=>({exists:true,data:devices[0].data}),delete:()=>transactionDeletes++})
  };
  const context={exports:{},console,Date,Number,String,Promise,Error,
    require:name=>({
      'firebase-admin/app':{initializeApp(){}},
      'firebase-admin/firestore':{getFirestore:()=>db},
      'firebase-admin/messaging':{getMessaging:()=>({sendEachForMulticast:async message=>{
        sends.push(message);return {responses:responses||[{success:true}]};
      }})},
      'firebase-functions/v2/firestore':{onDocumentWritten:(config,fn)=>{options=config;handler=fn;return fn;}},
      './cheer-payload':{cheerPayload}
    })[name]
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../index.js'),'utf8'),context);
  const send=async({before=null,stamp=Date.now()}={})=>handler({params:{commentId:'repeat-reaction'},data:{
    before:{exists:!!before,data:()=>before},after:{exists:true,data:()=>({ownerId:'recipient',authorId:'sender',
      kind:'reaction',text:'Keep it up!',authorName:'Untrusted name',createdAtMs:stamp})}
  }});
  return {send,sends,get options(){return options},get transactionDeletes(){return transactionDeletes}};
}
test('real trigger sends private data-only push on create and repeat, ignoring identical echoes',async()=>{
  const f=fixture(),stamp=Date.now();await f.send({stamp});
  assert.equal(f.sends.length,1);assert.equal(f.sends[0].data.title,'Trusted Alex cheered you on');
  assert.equal(f.sends[0].notification,undefined);assert.equal(f.sends[0].android.priority,'high');
  assert.equal(f.options.region,'asia-northeast3');
  await f.send({before:{createdAtMs:stamp},stamp});assert.equal(f.sends.length,1);
  await f.send({before:{createdAtMs:stamp},stamp:stamp+1});assert.equal(f.sends.length,2);
  assert.notEqual(f.sends[0].data.eventKey,f.sends[1].data.eventKey);
});
test('blocks and disabled comments suppress delivery',async()=>{
  for(const options of [{blocked:true},{allowComments:false}]){
    const f=fixture(options);await f.send();assert.equal(f.sends.length,0);
  }
});
test('invalid tokens are removed and transient delivery failures are retried',async()=>{
  const invalid=fixture({responses:[{success:false,error:{code:'messaging/registration-token-not-registered'}}]});
  await invalid.send();assert.equal(invalid.transactionDeletes,1);
  const retry=fixture({responses:[{success:false,error:{code:'messaging/server-unavailable'}}]});
  await assert.rejects(()=>retry.send(),/Transient cheer delivery failure/);
});
