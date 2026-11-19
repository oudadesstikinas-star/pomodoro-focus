'use strict';
function cheerPayload(commentId,comment,author,now=Date.now()){
  if(!comment||!['reaction','text'].includes(comment.kind)||!comment.ownerId||!comment.authorId||comment.ownerId===comment.authorId)return null;
  const stamp=Number(comment.createdAtMs);
  if(!Number.isFinite(stamp)||stamp<=0||stamp>now+60000||now-stamp>86400000)return null;
  const text=String(comment.text||'').trim().slice(0,300);if(!text)return null;
  // Display identity comes from the current author profile, not mutable event fields.
  const name=String(author?.username||'A friend').trim().slice(0,40);
  const emoji=String(comment.emoji||'').slice(0,12);
  return {type:'cheer',ownerId:String(comment.ownerId),eventKey:String(commentId)+':'+stamp,
    title:comment.kind==='reaction'?name+' cheered you on':name+' left a comment',
    body:(emoji?emoji+' ':'')+text,createdAtMs:String(stamp)};
}
module.exports={cheerPayload};
