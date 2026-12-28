import type {DocumentData,DocumentReference} from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import {db} from '../config/firebase.js';
import {awaitsRecording,recordingState,type RecordingState} from '../engines/recordingState.js';
import {readEvidence} from './evidenceReader.js';
import {matchPlayWindow} from './eventTiming.js';
import {currentUploadState} from './recordingIngress.js';

type Game={id:string;ref:DocumentReference;data():DocumentData|undefined};
/** The state of the recordings of one open Battle, for every list that shows it. Without anything to tell, the field is
 * missing. Null says that it could not be read, so that no page calls such a Battle ready to play. */
export async function readRecordingStates(matchRef:DocumentReference,match:DocumentData,opensAtMs:number|null=null,
  known?:readonly Game[]):Promise<{recordings?:RecordingState[]|null}>{
  if(!awaitsRecording(match)||opensAtMs!==null&&opensAtMs>Date.now())return {};
  try{
    const [games,upload]=await Promise.all([known??matchRef.collection('games').get().then(rows=>rows.docs as Game[]),currentUploadState(db,matchRef.id)]);
    const states=(await Promise.all(games.map(async row=>{
      const game=row.data()??{},active=game.activeReplayStatisticsId;
      const evidence=typeof active==='string'&&!game.canonicalResult?await readEvidence(row.ref,active):null;
      const source=evidence?.source?.matchId===matchRef.id&&evidence.source.gameId===row.id?evidence.source:null;
      return recordingState(match,row.id,game,upload,source,evidence?.binding?.reason??null);
    }))).filter(state=>state!==null).sort((a,b)=>a.gameNumber-b.gameNumber||a.gameId.localeCompare(b.gameId));
    return states.length?{recordings:states}:{};
  }catch(error){
    logger.error('The state of a recording could not be read',{matchId:matchRef.id,name:error instanceof Error?error.name:typeof error});
    return {recordings:null};
  }
}

/** By Battle, with the second part of the Event page: its first part never waits for the recordings of its Battles. */
export async function readEventRecordingStates(matches:readonly FirebaseFirestore.QueryDocumentSnapshot[],event:DocumentData|undefined){
  const rows=await Promise.all(matches.filter(row=>awaitsRecording(row.data())).map(async row=>
    [row.id,(await readRecordingStates(row.ref,row.data(),matchPlayWindow(row.data(),event).opensAt?.toMillis()??null)).recordings] as const));
  return Object.fromEntries(rows.filter(([,recordings])=>recordings!==undefined));
}
