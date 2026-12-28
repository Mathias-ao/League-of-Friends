import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {leagueNames} from '../domain/playerName.js';
import {readRecordedNames} from '../services/evidenceReader.js';
import {competitionId} from '../services/competitionInput.js';
import {normalizeReplayName} from '../services/steamProfile.js';
import {iso} from './querySupport.js';

type Data=FirebaseFirestore.DocumentData;
/** The newest Battles of each starter that are looked through for earlier names. */
const BATTLES=40;
const playedAt=(match:Data)=>(match.completedAt??match.firstCompletedAt??match.playOpensAt??match.createdAt)?.toMillis?.()??0;

/** For the Emperor's review of names: what is confirmed for this Game, by whom and when, the names in its recording, and
 * the names each starter was seen under in other Games. All of it is read from the recordings and the Games themselves,
 * so there is no second list to keep right. A name seen elsewhere is a hint for the Emperor and recognises nobody. */
export const adminGetRecordingNames=onCall<{matchId:string;gameId:string}>(callableOptions,async request=>{
  await requireAdmin(request);
  const {matchId,gameId}=request.data??{};competitionId(matchId,'Battle');competitionId(gameId,'Game');
  const matchRef=db.collection('matches').doc(matchId),gameRef=matchRef.collection('games').doc(gameId);
  const [match,snapshot,head,sources,players]=await Promise.all([matchRef.get(),gameRef.get(),matchRef.collection('recordingUpload').doc('current').get(),
    readRecordedNames(gameRef),db.collection('players').get()]);
  const game=snapshot.data();
  if(!match.exists||!game)throw new HttpsError('not-found','Game not found.');
  const nameOf=leagueNames(players),starters:string[]=(game.players??[]).map((player:Data)=>player.playerId);
  const upload=head.data()?.gameId===gameId?(await gameRef.collection('recordingIngress').doc(head.data()!.uploadId).get()).data():undefined;
  const active=sources.find(row=>row.sourceId===game.activeReplayStatisticsId);
  const bindings:Data[]=game.replayParticipantBindings??[],review=game.recordingNamesReview;

  const seen=await Promise.all(starters.map(async playerId=>{
    const battles=(await db.collection('matches').where('participantIds','array-contains',playerId).get()).docs
      .filter(row=>row.id!==matchId).sort((a,b)=>playedAt(b.data())-playedAt(a.data()));
    const rows=await Promise.all(battles.slice(0,BATTLES).map(async battle=>{
      const games=(await battle.ref.collection('games').get()).docs;
      return (await Promise.all(games.map(async row=>{
        const confirmed=new Set((row.data().replayParticipantBindings??[]).map((name:Data)=>name.sourceNameNormalized));
        const recorded=(await readRecordedNames(row.ref)).flatMap(source=>source.names);
        return [...new Set(recorded.filter(name=>name.playerId===playerId).map(name=>String(name.sourceName)))].map(name=>({name,matchId:battle.id,gameId:row.id,
          eventId:(battle.data().eventId??null) as string|null,playedAt:iso(battle.data().completedAt),confirmedByHand:confirmed.has(normalizeReplayName(name))}));
      }))).flat();
    }));
    return [playerId,{names:rows.flat(),olderBattles:Math.max(0,battles.length-BATTLES)}] as const;
  }));
  const seenOf=new Map(seen);
  // The names of an upload that recognised nobody come before those of the recording that still counts.
  const unrecognised:Data[]|null=upload?.state==='FAILED'&&upload.recordedNames||null,recorded:Data[]=unrecognised??active?.names??[];
  // The newest upload can be another file than the one whose names are shown.
  const fileName=unrecognised||upload&&upload.sourceHash===active?.sourceId?upload!.fileName:null;
  return {matchId,gameId,revision:Number(review?.revision??(bindings.length?1:0)),
    review:review?{reviewedBy:{playerId:review.reviewedBy,name:nameOf(review.reviewedBy)},reviewedAt:iso(review.reviewedAt),reason:review.reason}:null,
    editable:!game.canonicalResult&&!game.activeResultDisputeId&&!match.data()!.activeResultDisputeId&&['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(match.data()!.status),
    starters:starters.map(playerId=>{
      const name=bindings.find(row=>row.playerId===playerId);
      return {playerId,name:nameOf(playerId),confirmedName:name?name.sourceName??name.sourceNameNormalized:null,seen:seenOf.get(playerId)!.names,olderBattles:seenOf.get(playerId)!.olderBattles};
    }),
    recording:recorded.length?{fileName:fileName??null,names:recorded.map(row=>({replaySlot:Number(row.replaySlot),recordingName:String(row.sourceName),playerId:(row.playerId??null) as string|null}))}:null};
});
