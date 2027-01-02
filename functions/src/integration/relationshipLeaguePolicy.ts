import type {Firestore,Transaction} from 'firebase-admin/firestore';
import type {AuthenticatedPlayer} from '../auth/authorization.js';
import {collections} from '../domain/collections.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {CONFIRMED_BY_GENUINE_RECORDING as confirmed,type RecordingMethod} from '../engines/recordingEvidence.js';

const policyPath='runtimePolicies/relationshipLeagueV1';
const switches=['chronicle','reconciliation','grievances','strictBetrayal','q12'] as const;
type Switch=typeof switches[number];
type Actor=Pick<AuthenticatedPlayer,'playerId'|'authUid'>;
type Input={db:Firestore;tx:Transaction;env:NodeJS.ProcessEnv;actor:Actor;
  incident:{kind:'BATTLE'|'EVENT';id:string}};
const validId=(id:unknown):id is string=>typeof id==='string'&&id.trim()===id&&id.length>0&&
  id.length<=200&&!id.includes('/')&&id!=='.'&&id!=='..';
const exact=(value:unknown,keys:readonly string[])=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));

// An approval enables only the named purposes. No preview grants, per-player
// exceptions, evidence overrides, expiry or implicit opt-in to future switches.
function approved(env:NodeJS.ProcessEnv,p:FirebaseFirestore.DocumentData|undefined,revision:string){
  const project=env.GCLOUD_PROJECT??env.GOOGLE_CLOUD_PROJECT;
  if(!project||[env.GCLOUD_PROJECT,env.GOOGLE_CLOUD_PROJECT].some(id=>id!==undefined&&id!==project)||
    env.FUNCTION_REGION!=='europe-west1'||env.FUNCTIONS_EMULATOR==='true'||env.FIRESTORE_EMULATOR_HOST||
    env.FIREBASE_AUTH_EMULATOR_HOST||env.FIREBASE_STORAGE_EMULATOR_HOST||env.STORAGE_EMULATOR_HOST||
    !p||!exact(p,['version','projectId','region','status','ownerApproved','decisionRef','switches'])||
    p.version!=='RELATIONSHIP_LEAGUE_1'||p.projectId!==project||p.region!==env.FUNCTION_REGION||
    p.status!=='APPROVED'||p.ownerApproved!==true||typeof p.decisionRef!=='string'||
    !p.decisionRef.trim()||/pending|placeholder|todo/i.test(p.decisionRef)||
    !exact(p.switches,switches)||switches.some(k=>typeof p.switches[k]!=='boolean')||
    bindingDigest(p)!==revision)return null;
  return p.switches as Record<Switch,boolean>;
}

async function entered({db,tx}:Input,seasonId:string,{playerId,authUid}:Actor){
  if(!validId(playerId)||!validId(authUid))return false;
  const [account,player,entry]=await tx.getAll(db.doc(collections.authLinks+'/'+authUid),
    db.doc(collections.players+'/'+playerId),db.doc(collections.seasons+'/'+seasonId+'/participants/'+playerId));
  const e=entry.data();
  return account.data()?.playerId===playerId&&player.data()?.membershipStatus==='ACTIVE'&&
    e?.status==='ENTERED'&&e.playerId===playerId&&e.seasonId===seasonId;
}

// The server supplies the incident and peer from the bound source, never the
// request. Read its Season in this transaction even during a break or rollover.
// Qualification, disclosure and the incident's own deadline remain separate.
export async function relationshipLeagueAccess(input:Input,peer?:Actor){
  const {db,tx,env,actor,incident}=input;
  const revision=env.AOF_RELATIONSHIP_LEAGUE_SHA256;
  if(!revision||!/^([a-f0-9]{64})$/.test(revision))return null;
  const settings=approved(env,(await tx.get(db.doc(policyPath))).data(),revision);
  if(!settings||!switches.some(k=>settings[k]))return null;
  const collection=incident?.kind==='BATTLE'?collections.matches:incident?.kind==='EVENT'?collections.events:null;
  if(!collection||!validId(incident.id))return null;
  const source=await tx.get(db.doc(collection+'/'+incident.id));
  const seasonId=source.data()?.seasonId;
  if(!validId(seasonId))return null;
  const season=await tx.get(db.doc(collections.seasons+'/'+seasonId));
  const status=season.data()?.status;
  if((status!=='ACTIVE'&&status!=='COMPLETED')||!await entered(input,seasonId,actor))return null;
  const pair=settings.q12&&peer&&peer.playerId!==actor.playerId&&peer.authUid!==actor.authUid&&
    await entered(input,seasonId,peer);
  // A switch never certifies a recording method. Return only concrete routes
  // with their server-private reason, so one missing method cannot gate siblings.
  function route(enabled:boolean,...methods:RecordingMethod[]){
    if(!enabled)return {enabled:false,reason:'SWITCH_OFF'} as const;
    const missing=methods.filter(m=>!confirmed[m]);
    return missing.length?{enabled:false,reason:'METHOD_NOT_CONFIRMED',missing} as const:
      {enabled:true} as const;
  }
  const q12=(...methods:RecordingMethod[])=>settings.q12&&!pair?
    {enabled:false,reason:'PAIR_INELIGIBLE'} as const:route(settings.q12,...methods);
  return {revision,seasonId,playerId:actor.playerId,authUid:actor.authUid,
    peer:pair?{playerId:peer.playerId,authUid:peer.authUid}:null,
    chronicle:route(settings.chronicle),
    reconciliation:route(settings.reconciliation),
    grievances:{
      directedPressure:route(settings.grievances),
      seriousAttack:route(settings.grievances,'attacks'),
      acceptedElimination:route(settings.grievances),
      brokenAlliance:route(settings.grievances,'alliances'),
      rupture:route(settings.grievances,'alliances','attacksWithUnlockedTeams')
    },
    strictBetrayal:route(settings.strictBetrayal,'alliances','attacksWithUnlockedTeams','kingAttacks','tributes'),
    q12:{streak:q12('ages'),assist:q12('attacks'),rupture:q12('alliances','attacksWithUnlockedTeams')}
  };
}
