const {test}=require('node:test'),assert=require('node:assert/strict');
const {cheerPayload}=require('../cheer-payload');
test('notification identity is trusted and all FCM values are strings',()=>{
 const now=Date.now(),comment={ownerId:'recipient',authorId:'sender',kind:'reaction',text:'Keep it up!',emoji:'🔥',createdAtMs:now,authorName:'Fake name'};
 const payload=cheerPayload('sender__recipient__fire',comment,{username:'Alex'},now);
 assert.equal(payload.title,'Alex cheered you on');assert.equal(payload.ownerId,'recipient');
 assert.equal(payload.eventKey,'sender__recipient__fire:'+now);
 assert.ok(Object.values(payload).every(value=>typeof value==='string'));
 assert.equal(cheerPayload('id',{...comment,ownerId:'sender'},{},now),null);
 assert.equal(cheerPayload('id',{...comment,createdAtMs:now-86400001},{},now),null);
 assert.equal(cheerPayload('id',{...comment,kind:'unknown'},{},now),null);
});
