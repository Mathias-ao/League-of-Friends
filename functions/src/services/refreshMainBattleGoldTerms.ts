import type {Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import type {MatchParticipant} from '../domain/types.js';
import {assertMainBattleGoldAgreement} from '../engines/operationalEventGold.js';
import {operationalMainTerms,type OperationalTerms} from './operationalEventGold.js';

/** The caller must pass the existing unplayed Battle protection before refreshing the agreement. */
export async function refreshMainBattleGoldTerms(tx:Transaction,matchId:string,match:FirebaseFirestore.DocumentData,
  roster:readonly MatchParticipant[],format:string){
  const current=match.eventEconomyTerms as OperationalTerms|undefined;
  if(!current)return {};
  if(current.kind!=='MAIN_BATTLE'||current.agreement.eventId!==match.eventId||current.agreement.matchId!==matchId||
    current.agreement.balance.fingerprint!==current.policyFingerprint){
    throw new HttpsError('failed-precondition','Main Battle Gold terms require review before a roster change.');
  }
  try{
    assertMainBattleGoldAgreement(current.agreement,match.participants.map((player:MatchParticipant)=>player.playerId),match.format);
  }catch{
    throw new HttpsError('failed-precondition','Existing Main Battle Gold terms do not match its approved roster.');
  }
  const ids=roster.map(player=>player.playerId);
  if(current.agreement.format===format&&ids.length===current.agreement.players.length&&
    current.agreement.players.every(player=>ids.includes(player.playerId)))return {};
  const [league,...players]=await Promise.all([
    tx.get(db.collection(collections.leagueState).doc(leagueStateDocumentId)),
    ...ids.map(id=>tx.get(db.collection(collections.players).doc(id))),
  ]);
  if(players.some(player=>!player.exists)){
    throw new HttpsError('failed-precondition','A Main Battle player no longer exists.');
  }
  const eventEconomyTerms=operationalMainTerms({eventId:match.eventId,matchId,format,ids,
    emperorId:current.agreement.emperorPlayerId,event:{eventEconomyBalance:current.agreement.balance},league:league.data(),
    players:new Map(players.map(player=>[player.id,player.data()!])),
  });
  return {eventEconomyTerms};
}
