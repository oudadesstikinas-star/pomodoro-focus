'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {getMessaging}=require('firebase-admin/messaging');
const {onDocumentWritten}=require('firebase-functions/v2/firestore');
const {cheerPayload}=require('./cheer-payload');
initializeApp();

// Matches the existing Firestore database location. No client private keys,
// public device-token documents, topic subscriptions or polling service.
exports.notifyFriendCheer=onDocumentWritten({document:'profileComments/{commentId}',region:'asia-northeast3',
  retry:true,maxInstances:3,memory:'256MiB',timeoutSeconds:60},async event=>{
  if(!event.data?.after.exists)return;
  const comment=event.data.after.data(),before=event.data.before.exists?event.data.before.data():null;
  if(before&&Number(before.createdAtMs)>=Number(comment.createdAtMs))return;
  if(!comment.ownerId||!comment.authorId||comment.ownerId===comment.authorId)return;
  const db=getFirestore(),owner=String(comment.ownerId),author=String(comment.authorId);
  const [ownerProfile,authorProfile,blocked,reverseBlocked]=await db.getAll(
    db.doc('profiles/'+owner),db.doc('profiles/'+author),db.doc('blocks/'+owner+'__'+author),db.doc('blocks/'+author+'__'+owner));
  if(!ownerProfile.exists||!authorProfile.exists||ownerProfile.data().allowComments===false||blocked.exists||reverseBlocked.exists)return;
  const payload=cheerPayload(event.params.commentId,comment,authorProfile.data());if(!payload)return;
  const devices=await db.collection('users').doc(owner).collection('devices').limit(100).get();
  const targets=devices.docs.filter(doc=>doc.data().platform==='android'&&typeof doc.data().token==='string'&&doc.data().token.length>=20);
  if(!targets.length)return;
  const result=await getMessaging().sendEachForMulticast({tokens:targets.map(doc=>doc.data().token),data:payload,
    android:{priority:'high',ttl:86400000}});
  let transientFailure=false;
  await Promise.all(result.responses.map(async (response,index)=>{
    if(response.success)return;
    const code=response.error?.code||'';
    if(['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(code)){
      const device=targets[index],failedToken=device.data().token;
      await db.runTransaction(async tx=>{
        const current=await tx.get(device.ref);
        if(current.exists&&current.data().token===failedToken)tx.delete(device.ref);
      });
    }else if(/internal|unavailable|quota|rate|unknown/.test(code))transientFailure=true;
  }));
  // Native delivery deduplicates eventKey, including retries after partial success.
  if(transientFailure)throw new Error('Transient cheer delivery failure');
});
