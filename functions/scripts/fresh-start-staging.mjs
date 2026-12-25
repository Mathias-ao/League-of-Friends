#!/usr/bin/env node
/**
 * Empties the league on EU staging for a new start: Events, results, points, Gold, ratings and honours go. Accounts,
 * roles, approvals, invitations, the administration log and every file in Storage stay. Not a production tool.
 *
 *   node scripts/fresh-start-staging.mjs --project age-of-friends-staging-eu --list <new file>
 *   node scripts/fresh-start-staging.mjs --project age-of-friends-staging-eu --list <that file> --approved <fingerprint> --export <gs://…>
 *
 * The first form only reads. It prints what would go, stay or be reset, and saves the exact list. The second form deletes
 * exactly that list, after the owner approved its fingerprint. After an interruption, run the second form again.
 * How to use it: docs/OPERATIONS.md, "Fresh start of EU staging".
 */
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {isDeepStrictEqual,parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {applicationDefault,initializeApp} from 'firebase-admin/app';
import {FieldValue,getFirestore,Timestamp} from 'firebase-admin/firestore';

export const STAGING='age-of-friends-staging-eu';
const VERSION='AOF_STAGING_FRESH_START_1';
const names=text=>new Set(text.trim().split(/\s+/));

/** Every collection the league has. One that is in none of these lists stops the real run. */
export const KEEP=names(`authLinks steamProfiles steamAuthStates emperorFavors emperorFavorBatches emperorFavorAttempts
  privatePilotApprovals runtimePolicies adminAudit`);
export const RESET=names('players leagueState');
/** Deleted in this order: a stored page first, because every deletion after it would mark it. Without its Season and Event,
 * no trigger or schedule works on a Battle that is still there. */
export const DELETE=names(`pages seasons events goldLedger leaguePointLedger warRoomPointLedger processingJobs warRoomContracts warRoomPairLocks
  battleReckonings matches challenges rivalries relationships leagueRecords activity idempotencyKeys privateCouncil chronicleInscriptions
  recordingGameClaims gameEvidence declarationEvidence honourFacts brokenRecords finishedProfiles grandOpenings matchIndexCoverage
  achievementDefinitions replayAnalysisProfiles powerRatingProfiles`);
/** Below a player, or below anything that is deleted. */
export const PART=names(`participants scoringSlots matchPlans warmupSelections warmupGuests warmupByes warmupChallenges ordinaryWarmupReservations
  managementRequests standings warRoomStandings statistics replayRecords trophies economy entries held games civilizationDrafts actions revisions
  resultHistory resultSubmissions resultDisputes occurrence occurrenceRevisions occurrenceAttestations socialV1InvitationSlots judgments responses
  chronicleRareReviewedMoments recordingIngress recordingUpload replaySources replayStatistics nativeReplayValidations nativeReplayValidationJobs
  nativeReplayPublications evidenceEnrichments evidenceEnrichmentControl evidenceEnrichmentSelections evidenceEnrichmentAudit selections history audit
  social imports achievements ratingHistory opponentStats teammateStats private chronicleRareControls`);

const PLAYER_KEPT=names(`steamName leagueAlias steamPersonaName steamIdentityVersion steamNameHistory steamProfileVerifiedAt steamId64 steamNameNormalized
  discordName avatarUrl membershipStatus role joinedAt requestedAt createdAt updatedAt admission`);
/** As requestMembership.ts creates a player. */
export const NEW_PLAYER={currentPowerRating:null,powerRatingGames:0,powerRatingAlgorithmVersion:null,provisionalRating:true,goldBalance:0};
const PLAYER_DROPPED=names('goldReserved powerRatingProfileId powerRatingProfileVersion powerRatingUpdatedAt');
const LEAGUE_FIELDS=names('activeSeasonId lastClosedSeasonId featuredEventId currentEmperorPlayerId warRoom personalityRevelation powerRatingProjection powerRatingProfileId updatedAt');
/** The schedule, the triggers and a visitor may write these again during and after the run. They say nothing about a Game,
 * or are a copy that every deletion corrects (`pages`). */
const REWRITTEN=path=>path==='leagueState/singleton'||path==='leagueState/records'||path.startsWith('pages/');

const LEAGUE='leagueState/singleton';
const newLeague=data=>({activeSeasonId:null,featuredEventId:null,currentEmperorPlayerId:data.currentEmperorPlayerId??null});
const isNewLeague=({updatedAt,...data})=>isDeepStrictEqual(data,newLeague(data));
const isNewPlayer=data=>Object.entries(NEW_PLAYER).every(([key,value])=>Object.hasOwn(data,key)&&data[key]===value)&&
  ![...PLAYER_DROPPED].some(key=>Object.hasOwn(data,key));
const time=stamp=>stamp.seconds+'.'+String(stamp.nanoseconds).padStart(9,'0');
const stop=message=>{throw Error(message);};
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function assertStaging(db){
  const project=db.projectId;
  if(process.env.FIRESTORE_EMULATOR_HOST?!/^demo-/.test(project):project!==STAGING)stop('This works only on '+STAGING+'.');
  return project;
}

/** Reads everything and writes nothing. `kinds` counts by collection, so no player, name or address is in it. */
export async function readLeague(db){
  assertStaging(db);
  const kinds=new Map(),items=[],unknown=new Map(),problems=[];
  const count=(kind,action)=>{const row=kinds.get(kind)??{delete:0,reset:0,keep:0};row[action]++;kinds.set(kind,row);};
  const strange=(kind,docs=0)=>unknown.set(kind,(unknown.get(kind)??0)+docs);
  const links=await db.collection('authLinks').get();
  const linked=new Set(links.docs.map(link=>link.data().playerId));
  const admins=new Set();let league=null;
  async function walk(collection,kind,parent){
    const refs=await collection.listDocuments();
    for(let at=0;at<refs.length;at+=100){
      const page=refs.slice(at,at+100),whole=RESET.has(kind);
      // A document that only holds subcollections does not exist itself, but its content does.
      const docs=await db.getAll(...page,whole?{}:{fieldMask:['updatedAt']});
      const below=await Promise.all(page.map(ref=>ref.listCollections()));
      for(const [i,doc] of docs.entries()){
        let action=parent;
        if(kind==='players'){
          const data=doc.data();
          action=!linked.has(doc.id)?'delete':data&&isNewPlayer(data)?'keep':'reset';
          if(action!=='delete'&&data){
            for(const key of Object.keys(data))if(!PLAYER_KEPT.has(key)&&!PLAYER_DROPPED.has(key)&&!(key in NEW_PLAYER))strange('players (field '+key+')',1);
            if(data.role==='ADMIN'&&data.membershipStatus==='ACTIVE')admins.add(doc.id);
          }
        }else if(kind==='leagueState'){
          action='delete';
          if(doc.ref.path===LEAGUE&&doc.exists){
            league=doc.data();action=isNewLeague(league)?'keep':'reset';
            for(const key of Object.keys(league))if(!LEAGUE_FIELDS.has(key))strange('leagueState (field '+key+')',1);
          }
        }
        if(doc.exists){
          if(action)count(kind,action);else strange(kind,1);
          if(action==='delete'||action==='reset')items.push({path:doc.ref.path,action,updated:time(doc.updateTime)});
        }
      }
      await Promise.all(below.flat().map(sub=>{
        const known=(parent==='delete'||RESET.has(kind))&&PART.has(sub.id);
        if(!known)strange(kind+'/*/'+sub.id);
        return walk(sub,kind+'/*/'+sub.id,known?'delete':null);
      }));
    }
  }
  for(const collection of await db.listCollections()){
    const {id}=collection,action=KEEP.has(id)?'keep':DELETE.has(id)?'delete':null;
    if(!action&&!RESET.has(id))strange(id);
    await walk(collection,id,action);
  }
  if(!admins.size)problems.push('No active administrator with a sign-in link would be left.');
  // Nobody else can open the new Season.
  if(league?.currentEmperorPlayerId&&!admins.has(league.currentEmperorPlayerId))problems.push('The reigning Emperor is not an active administrator with a sign-in link.');
  items.sort((a,b)=>a.path<b.path?-1:1);
  return {items,kinds:[...kinds].sort(([a],[b])=>a<b?-1:1),unknown:[...unknown].sort(),problems};
}

export const makeList=(db,{items},now=Date.now())=>{
  const list={version:VERSION,project:assertStaging(db),createdAt:new Date(now).toISOString(),items};
  return {...list,fingerprint:sha(list)};
};
const checkedList=(db,{fingerprint,...list},approved)=>{
  if(list.version!==VERSION||list.project!==assertStaging(db)||!Array.isArray(list.items)||sha(list)!==fingerprint)stop('The list is damaged or belongs elsewhere.');
  if(approved!==fingerprint)stop('The approved fingerprint is not the one of this list.');
  return list;
};
const refuse=({unknown,problems})=>{
  if(unknown.length||problems.length)
    stop('Nothing was changed by this step. '+[...problems,...unknown.map(([kind])=>'Unknown: '+kind)].join(' '));
};
const byKind=items=>[...new Set(items.map(item=>item.path.split('/').filter((_,i)=>i%2===0).join('/*/')))].sort().join(', ');

/** A complete export of the whole database that finished, and that began after the list was made. */
export function exportProblem(operations,uri,listedAt){
  const found=operations.find(({metadata})=>metadata?.['@type']?.endsWith('ExportDocumentsMetadata')&&
    metadata.outputUriPrefix?.replace(/\/$/,'')===uri.replace(/\/$/,''));
  if(!found)return 'No Firestore export to this address was found.';
  const {metadata}=found;
  if(!found.done||found.error||metadata.operationState!=='SUCCESSFUL')return 'The export has not finished successfully.';
  if(metadata.collectionIds?.length||metadata.namespaceIds?.some(Boolean))return 'The export does not cover the whole database.';
  if(!(Date.parse(metadata.snapshotTime??metadata.startTime)>Date.parse(listedAt)))return 'The export is older than the list.';
  return null;
}

/** Deletes and resets exactly what the approved list names. `operations` gives the exports of the database. */
export async function freshStart(db,file,{approved,exportUri,operations}){
  const list=checkedList(db,file,approved);
  const marker=db.doc('adminAudit/FRESH_START_'+approved),started=(await marker.get()).data();
  if(started?.after?.state==='COMPLETED')return 'ALREADY_DONE';
  const now=await readLeague(db);
  refuse(now);
  const listed=new Map(list.items.map(item=>[item.path,item]));
  if(!started){
    if(!isDeepStrictEqual(now.items,list.items)){
      const current=new Map(now.items.map(item=>[item.path,item]));
      stop('The data has changed since the list was made. Nothing was changed. Make a new list. Changed: '+byKind(
        [...new Set([...listed.keys(),...current.keys()])].filter(path=>!isDeepStrictEqual(listed.get(path),current.get(path))).map(path=>({path}))));
    }
    const problem=exportProblem(await operations(),exportUri,list.createdAt);
    if(problem)stop(problem+' Nothing was changed.');
    await marker.create({actorUid:'fresh-start-staging.mjs',actorPlayerId:null,action:'STAGING_FRESH_START',targetType:'LEAGUE',targetId:approved,
      reason:'Owner-approved list '+approved,before:{exportUri,documents:list.items.length},after:{state:'STARTED'},createdAt:Timestamp.now()});
  }
  const extra=now.items.filter(item=>!listed.has(item.path)&&!REWRITTEN(item.path));
  if(extra.length)stop('New data appeared since the start and is not on the approved list. It was left alone: '+byKind(extra)+'. Make a new list.');
  const order=[...DELETE],rank=({path})=>{const at=order.indexOf(path.split('/')[0]);return [at<0?order.length:at,path.split('/').length];};
  const going=now.items.filter(item=>item.action==='delete'&&listed.get(item.path)?.action==='delete')
    .sort((a,b)=>rank(a)[0]-rank(b)[0]||rank(a)[1]-rank(b)[1]);
  for(let at=0;at<going.length;at+=300){
    const batch=db.batch();
    // The time comes from the approved list, so a document written since then is never deleted.
    for(const {path} of going.slice(at,at+300)){
      const [seconds,nanos]=listed.get(path).updated.split('.').map(Number);
      batch.delete(db.doc(path),REWRITTEN(path)?{}:{lastUpdateTime:new Timestamp(seconds,nanos)});
    }
    try{await batch.commit();}
    catch(error){
      if(![5,9].includes(error.code))throw error;
      stop('Something on the list was written during the run and was left alone, near: '+byKind(going.slice(at,at+300))+'. Make a new list.');
    }
  }
  for(const {path,action} of list.items)if(action==='reset')await db.runTransaction(async tx=>{
    const ref=db.doc(path),data=(await tx.get(ref)).data();
    if(!data)return;
    if(path===LEAGUE){if(!isNewLeague(data))tx.set(ref,{...newLeague(data),updatedAt:Timestamp.now()});}
    else if(!isNewPlayer(data))tx.update(ref,{...NEW_PLAYER,
      ...Object.fromEntries([...PLAYER_DROPPED].filter(key=>key in data).map(key=>[key,FieldValue.delete()]))});
  });
  const left=await readLeague(db);
  refuse(left);
  const rest=left.items.filter(item=>!REWRITTEN(item.path));
  if(rest.length)stop('Not finished: something was written during the run: '+byKind(rest)+'. Make a new list.');
  await marker.update({after:{state:'COMPLETED',completedAt:Timestamp.now()}});
  return 'DONE';
}

export const NEXT_STEPS=`The league is empty. Do these steps in this order:
 1. Wait ten minutes, then make a new list. At most leagueState and pages may be on it. If anything else is, stop and report it.
 2. Resume the five-minute schedule (scheduleEventWarmups). Uploads stay paused.
 3. On the website, the Emperor creates and opens the new Season and confirms its Event Gold.
 4. Settings file:
    - AOF_EU_PROGRESSION_EXCLUDED_SOURCES: remove it, so that every recording counts.
    - AOF_EVENT_AUTOMATIC_VERDICT_SEASON: the ID of the new Season.
    - AOF_EVENT_GOLD_SEASON: remove it. Opening the Season approved its Gold.
    - Both Gold fingerprints and all other settings stay.
    - Uploads: the normal setting again.
 5. Deploy all Functions with this file, then run verify-release-settings.mjs. It must pass.
 6. After the first official Battle with an upload, check that it counts: the recording is READY, the result is accepted, points, Gold and
    Power Rating moved, honourFacts holds the Game within ten minutes, and the players' own profiles count one Battle.
The original recordings are all still in Storage. Uploading one again stores its own copy for the new Battle and reads it afresh.`;

async function exportsOf(project,credential){
  const {access_token:token}=await credential.getAccessToken(),found=[];
  for(let page='';;){
    const response=await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/operations?pageSize=100&pageToken=${encodeURIComponent(page)}`,
      {headers:{authorization:'Bearer '+token}});
    if(!response.ok)stop('The exports could not be read ('+response.status+').');
    const body=await response.json();
    found.push(...body.operations??[]);
    if(!(page=body.nextPageToken))return found;
  }
}

async function main(args){
  const {values:{project,list:file,approved,export:exportUri}}=parseArgs({args,options:{project:{type:'string'},list:{type:'string'},approved:{type:'string'},export:{type:'string'}}});
  if(project!==STAGING)stop('Name the project: --project '+STAGING+'. No other project is accepted.');
  if(process.env.FIRESTORE_EMULATOR_HOST)stop('FIRESTORE_EMULATOR_HOST is set. Unset it to reach '+STAGING+'.');
  if(!file||!!approved!==!!exportUri)stop('Give --list <file>, and for the real run also --approved <fingerprint> and --export <gs://…>.');
  if(!approved&&existsSync(file))stop('That file exists already. Name a new one.');
  const credential=applicationDefault(),db=getFirestore(initializeApp({projectId:STAGING,credential}));
  if(approved){
    console.log(await freshStart(db,JSON.parse(readFileSync(file,'utf8')),{approved,exportUri,operations:()=>exportsOf(STAGING,credential)}));
    return console.log(NEXT_STEPS);
  }
  const league=await readLeague(db),list=makeList(db,league);
  console.log('delete  reset   keep  collection');
  for(const [kind,row] of league.kinds)console.log([row.delete,row.reset,row.keep].map(n=>String(n||'-').padStart(6)).join(' ')+'  '+kind);
  for(const [kind,docs] of league.unknown)console.log('UNKNOWN '+kind+(docs?' ('+docs+')':''));
  for(const problem of league.problems)console.log('PROBLEM '+problem);
  writeFileSync(file,JSON.stringify(list),{flag:'wx',mode:0o600});
  console.log(`Nothing was changed. ${list.items.length} documents to delete or reset. Exact list: ${file} (keep it private).`);
  console.log(league.unknown.length||league.problems.length?'The real run would refuse this.':'Fingerprint for the owner to approve: '+list.fingerprint);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2)).catch(error=>{console.error('STOPPED: '+error.message);process.exitCode=1;});
