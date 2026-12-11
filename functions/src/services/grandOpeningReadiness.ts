/** Readiness for the shared opening (design 12 §3): canonical Event settlement, current source coverage,
 * the disclosure authority and safe challenge capability. It reports counts and blockers only; it never
 * reads or reveals any Retainer's progression, and nothing here opens anything. */
import {Timestamp} from 'firebase-admin/firestore';
import {DISCLOSURE_APPROVAL_PATH,disclosureApproved} from '../domain/disclosureApproval.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {namesAuthority,type LiveAuthority} from './disclosureAuthorities.js';

export const REQUIRED_SETTLED_EVENTS=2;
const [approvalCollection,approvalId]=DISCLOSURE_APPROVAL_PATH.split('/');
export type OpeningBlocker='OFFICIAL_EVENT_II_NOT_SETTLED'|'NO_CURRENT_SOURCE_COVERAGE'|
  'DISCLOSURE_AUTHORITY_UNAVAILABLE'|'CHALLENGE_CAPABILITY_UNAVAILABLE';
export interface OpeningReadiness {
  revision:string;blockers:OpeningBlocker[];
  coverage:{settledEvents:number;battles:number;games:number;gamesWithCurrentSource:number};
}

const human=(match:any)=>match.status==='COMPLETED'&&match.opponentKind!=='AI';
const main=(match:any)=>match.scoringSnapshot?.rules?.act!=='WARMUP';

export async function readOpeningReadiness(input:{db:any;projectId:string;challengesAvailable:boolean;
  read:(target:any)=>Promise<any>;authorities:Array<LiveAuthority|null>;now?:number}):Promise<OpeningReadiness>{
  const {db,read}=input;
  const season=(await read(db.collection('leagueState').doc('singleton'))).data()?.activeSeasonId;
  // Only the active Season's concluded Events are official; earlier or test Seasons never count.
  const events=(await read(db.collection('events').where('status','==','COMPLETED'))).docs
    .filter((event:any)=>typeof season==='string'&&event.data().seasonId===season&&event.data().finalisedAt instanceof Timestamp);
  const settled:Array<[string,number]>=[],battles:Array<[string,unknown]>=[],games:Array<[string,string,string|null]>=[];
  for(const event of [...events].sort((a:any,b:any)=>a.id.localeCompare(b.id))){
    const all=(await read(db.collection('matches').where('eventId','==',event.id))).docs;
    // A reopened result dispute unsettles the whole Event.
    if(all.some((match:any)=>match.data().activeResultDisputeId))continue;
    const matches=all.filter((match:any)=>human(match.data()));
    // An Event with no settled human Main Battle is not an official Event for this gate.
    if(!matches.some((match:any)=>main(match.data())))continue;
    settled.push([event.id,Number(event.data().finalisationRevision??0)]);
    for(const match of matches){
      battles.push([match.id,match.data().resultRevision??null]);
      for(const game of (await read(db.collection('matches').doc(match.id).collection('games'))).docs){
        const sourceId=game.data().activeReplayStatisticsId;
        const source=typeof sourceId==='string'&&sourceId?
          (await read(db.collection('matches').doc(match.id).collection('games').doc(game.id).collection('replaySources').doc(sourceId))).data():null;
        games.push([match.id,game.id,source?.state==='READY'?sourceId:null]);
      }
    }
  }
  const approval=(await read(db.collection(approvalCollection).doc(approvalId))).data();
  // The approval must name every authority as it stands now, or the opening would reveal nothing.
  const disclosure=disclosureApproved(approval,input.projectId,input.now)&&
    input.authorities.length>0&&input.authorities.every(live=>namesAuthority(approval,live));
  const gamesWithCurrentSource=games.filter(game=>game[2]!==null).length;
  const blockers:OpeningBlocker[]=[];
  if(settled.length<REQUIRED_SETTLED_EVENTS)blockers.push('OFFICIAL_EVENT_II_NOT_SETTLED');
  if(!gamesWithCurrentSource)blockers.push('NO_CURRENT_SOURCE_COVERAGE');
  if(!disclosure)blockers.push('DISCLOSURE_AUTHORITY_UNAVAILABLE');
  if(!input.challengesAvailable)blockers.push('CHALLENGE_CAPABILITY_UNAVAILABLE');
  return {revision:bindingDigest([settled,battles,games,disclosure?[approval.decisionRef,input.authorities.map(live=>live!.names)]:null,input.challengesAvailable]),blockers,
    coverage:{settledEvents:settled.length,battles:battles.length,games:games.length,gamesWithCurrentSource}};
}
