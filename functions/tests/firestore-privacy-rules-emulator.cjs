// Direct client access matrix for the deployed Firestore rules (client SDK against the emulator).
// Private Council, Chronicle invitation/judgment/review and private player state are server-only:
// no client read or write for unauthenticated, unlinked, ordinary, author, recipient, unrelated,
// inactive or administrator users. Preserved: a member's own player documents, live draft reads by
// draft participants, and the pre-existing administrator Event reads.
const assert=require('node:assert/strict');
const web=require('node:module').createRequire(require.resolve('../../web/package.json'));
const f=web('firebase/firestore');
const {initializeApp}=web('firebase/app');
const projectId='demo-aof-privacy-rules';
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
assert.equal(process.env.GCLOUD_PROJECT,projectId);

const PERSONAS=['anonymous','unlinked','author','recipient','unrelated','inactive','admin'];
// path -> personas allowed to read (everyone else denied); writes are denied for everyone.
const MATRIX={
  // Stored profiles: a copy of private, partly veiled answers, never readable even by their own player.
  'finishedProfiles/author':[],
  // Stored pages: read only through the server, which checks membership and ownership each time.
  'pages/player_author':[],
  'pages/player_author/private/author':[],
  'pages/player_author/veiled/part':[],
  'pages/battle_m1/parts/G1':[],
  'pages/season_s1':[],
  'finishedProfiles/admin':[],
  // One kept social answer per recording names every player's deeds, before any veil or approval.
  'gameEvidence/g1/social/0':[],
  // Council: seals, named speech, Event audience and disclosure records.
  'privateCouncil/seal-e1-author':[],
  'privateCouncil/speech-e1-author-grievance':[],
  'privateCouncil/audience-e1':[],
  'privateCouncil/disclosure-e1':[],
  'privateCouncil/access-reader':[],
  'runtimePolicies/linkedHistoryV1':[],
  'runtimePolicies/relationshipLeagueV1':[],
  'players/author/chronicleRareControls/v1/socialV1InvitationSlots/linked-question':[],
  'players/author/chronicleRareControls/v1/socialV1InvitationSlots/linked-question/judgments/v1':[],
  // Chronicle invitations, binding judgments and rare-moment reviews.
  'matches/m1/socialV1InvitationSlots/slot-recipient':[],
  'matches/m1/socialV1InvitationSlots/slot-recipient/judgments/v1':[],
  'matches/m1/chronicleRareReviewedMoments/incident-1':[],
  'matches/m1':[],
  // Private player state: the owner only. The Chronicle offer ledger is callable-only, even for
  // its owner and for an administrator reading their own ledger.
  'players/author/private/earnedIdentity':['author'],
  'players/author/chronicleRareControls/v1':[],
  'players/admin/chronicleRareControls/v1':[],
  'players/recipient':['recipient'],
  'players/admin':['admin'],
  // Server-only implementation and approval records.
  'authLinks/author':[],
  'chronicleInscriptions/author':[],
  'battleReckonings/r1':[],
  'runtimePolicies/chroniclePrivateSkillV1':[],
  'privatePilotApprovals/p1':[],
  'seasons/s1':[],
  // Retired collection names (no code reads or writes them): the catch-all still denies clients.
  'stories/st1':[],
  'titleDefinitions/t1':[],
  'scoringProfiles/sp1':[],
  // Preserved: live draft for its participants; pre-existing administrator Event reads.
  'matches/m1/civilizationDrafts/g1':['author','recipient'],
  'events/e1':['admin'],
  'events/e1/matchPlans/p1':['admin'],
  'events/e1/matchPlans/current':[],
  'events/e1/matchPlans/old':[],
  'events/e1/matchPlans/unknown':[],
  'events/e1/matchPlans/current/private/seed':[],
  'events/e1/participants/author':['admin'],
  'adminAudit/draw':[],
  'events/e1/warmupChallenges/w1':[],
};
const LISTS={
  'events/e1/matchPlans':[],
  'finishedProfiles':[],
  'pages':[],
  'pages/player_author/private':[],
  'gameEvidence/g1/social':[],
  'privateCouncil':[],
  'matches/m1/socialV1InvitationSlots':[],
  'matches/m1/socialV1InvitationSlots/slot-recipient/judgments':[],
  'matches/m1/chronicleRareReviewedMoments':[],
  'players/author/private':['author'],
  'players/author/chronicleRareControls':[],
  'players/author/chronicleRareControls/v1/socialV1InvitationSlots':[],
  'players/author/chronicleRareControls/v1/socialV1InvitationSlots/linked-question/judgments':[],
  'players/admin/chronicleRareControls':[],
};
const GROUPS=['matchPlans','finishedProfiles','social','judgments','socialV1InvitationSlots','chronicleRareReviewedMoments','private','chronicleRareControls'];

(async()=>{
  const {db}=await import('../lib/config/firebase.js');
  const linked={author:'ACTIVE',recipient:'ACTIVE',unrelated:'ACTIVE',inactive:'INACTIVE',admin:'ACTIVE'};
  for(const [id,status] of Object.entries(linked)){
    await db.doc('players/'+id).set({role:id==='admin'?'ADMIN':'PLAYER',membershipStatus:status});
    await db.doc('authLinks/'+id).set({playerId:id});
  }
  // Player and auth-link documents above are real fixtures; never overwrite them.
  for(const path of Object.keys(MATRIX))if(!path.startsWith('authLinks/')&&(!path.startsWith('players/')||path.split('/').length>2))
    await db.doc(path).set(path.endsWith('civilizationDrafts/g1')?{participantIds:['author','recipient']}:{secret:path});
  await db.doc('leagueState/singleton').set({currentEmperorPlayerId:'author'});
  for(const [id,status] of Object.entries({p1:'APPROVED',current:'PROPOSED',old:'SUPERSEDED'}))
    await db.doc('events/e1/matchPlans/'+id).update({status});
  let checks=0;
  for(const uid of PERSONAS){
    const signedIn=uid!=='anonymous';
    const store=f.getFirestore(initializeApp({projectId},uid));
    f.connectFirestoreEmulator(store,'127.0.0.1',Number(process.env.FIRESTORE_EMULATOR_HOST.split(':')[1]),
      signedIn?{mockUserToken:{sub:uid}}:{});
    for(const [path,readers] of Object.entries(MATRIX)){
      const ref=f.doc(store,path),label=uid+' '+path;
      if(readers.includes(uid))assert.ok((await f.getDocFromServer(ref)).exists(),label+' read must remain allowed');
      else await assert.rejects(f.getDocFromServer(ref),{code:'permission-denied'},label+' read');
      await assert.rejects(f.setDoc(ref,{by:uid}),{code:'permission-denied'},label+' write');
      await assert.rejects(f.deleteDoc(ref),{code:'permission-denied'},label+' delete');
      checks+=3;
    }
    for(const [path,readers] of Object.entries(LISTS)){
      const q=f.collection(store,path),label=uid+' list '+path;
      if(readers.includes(uid))await f.getDocsFromServer(q);
      else await assert.rejects(f.getDocsFromServer(q),{code:'permission-denied'},label);
      checks++;
    }
    for(const group of GROUPS){
      await assert.rejects(f.getDocsFromServer(f.collectionGroup(store,group)),{code:'permission-denied'},uid+' group '+group);
      checks++;
    }
    const plans=f.collection(store,'events/e1/matchPlans');
    await assert.rejects(f.getDocsFromServer(f.query(plans,f.where('status','==','PROPOSED'))),{code:'permission-denied'});
    if(uid==='admin'){
      assert.equal((await f.getDocsFromServer(f.query(plans,f.where('status','==','APPROVED')))).size,1);
      await db.doc('players/admin').update({role:'PLAYER'});
      await assert.rejects(f.getDocFromServer(f.doc(store,'events/e1/matchPlans/p1')),{code:'permission-denied'});
      checks+=2;
    }
    checks++;
    await f.terminate(store);
  }
  // Nothing was changed by any client.
  assert.equal((await db.doc('privateCouncil/speech-e1-author-grievance').get()).data().secret,'privateCouncil/speech-e1-author-grievance');
  await db.terminate();
  console.log(JSON.stringify({status:'PASS',personas:PERSONAS.length,checks}));
})().catch(e=>{console.error(e);process.exit(1);});
