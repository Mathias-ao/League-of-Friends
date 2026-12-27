import {Timestamp,type Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import type {DistinctionAward} from '../engines/distinctions.js';
import {publicBattles,type HighDistinctionBattle} from '../engines/highDistinctions.js';
import {recordShown,type RecordStanding} from '../engines/competitiveRecords.js';
import {iso} from '../queries/querySupport.js';

interface CompetitionStatsDocument {
  schemaVersion?: string;
  playerId?: string;
  seasonId?: string;
  matchesPlayed?: number;
  matchesWon?: number;
  matchesLost?: number;
  currentWinStreak?: number;
  currentLossStreak?: number;
  longestWinStreak?: number;
  longestLossStreak?: number;
  byFormat?: Record<string, unknown>;
  firstMatchId?: string | null;
  lastMatchId?: string | null;
  firstPlayedAt?: Timestamp | null;
  lastPlayedAt?: Timestamp | null;
}

interface RelationshipDocument {
  otherPlayerId?: string;
  matchesTogether?: number;
  wins?: number;
  losses?: number;
  firstMatchId?: string;
  lastMatchId?: string;
  firstPlayedAt?: Timestamp | null;
  lastPlayedAt?: Timestamp | null;
}

interface ChronicleEntryDocument {
  entryId?: string;
  matchId?: string;
  eventId?: string | null;
  seasonId?: string | null;
  playedAtMs?: number;
  kind?: string;
  title?: string;
  text?: string;
  relation?: string;
}

interface PairRelationshipDocument {
  pairId?: string;
  playerOneId?: string;
  playerTwoId?: string;
  chronicle?: ChronicleEntryDocument[];
}

interface AwardDocument {
  achievementId?: string;
  name?: string;
  description?: string;
  rank?: number;
  epithet?: boolean;
  rises?: DistinctionAward['rises'];
  tab?: string;
  leagueWide?: boolean;
  eventId?: string|null;
  battles?: HighDistinctionBattle[];
  scope?: string;
  status?: string;
  firstAwardedAt?: Timestamp | null;
}

export const PROFILE_HONOURS=['HIGH_DISTINCTION','TROPHY','RARE','EPITHET','DISTINCTION'] as const;
export interface ProfileHonour {
  kind:typeof PROFILE_HONOURS[number];awardId:string;name:string;description:string;rank:number|null;firstAwardedAt:string|null;
  battles?:{matchId:string;eventId:string|null}[];
}
type PageAward=Pick<AwardDocument,'status'|'leagueWide'|'epithet'|'eventId'|'battles'|'rises'>&{awardId:string;tab?:string|null;rank?:number|null;name:string;description:string;firstAwardedAt:string|null};
/** What everyone sees on a profile: every earned honour, the weightiest first (owner, 25 December 2026). What a War Room
 * contest brought stays unmentioned until the Grand Opening: a Distinction then shows the rank its Events brought. */
export function publicHonours(awards:readonly PageAward[],warRoomOpen:boolean):ProfileHonour[]{
  const open=({eventId}:{eventId?:string|null})=>typeof eventId==='string'||warRoomOpen&&eventId===null,day=(ms:number)=>new Date(ms).toISOString();
  const schoolsOpen=awards.filter(award=>award.leagueWide).every(open);
  return awards.flatMap((award):ProfileHonour[]=>{
    const {awardId,name,description,firstAwardedAt,rank}=award,battles=publicBattles(award,{warRoomOpen}),rise=award.rises?.filter(open).at(-1);
    if(battles.length)return [{kind:'HIGH_DISTINCTION',awardId,name,description,rank:rank??null,battles:battles.map(({matchId,eventId})=>({matchId,eventId})),firstAwardedAt:day(battles[0].earnedAtMs)}];
    // Without its ID, which would tell that it belongs to a group.
    if(award.leagueWide&&open(award)||award.epithet&&schoolsOpen)return [{kind:award.epithet?'EPITHET':'RARE',awardId:name,name,description,rank:null,firstAwardedAt}];
    return rise?[{kind:'DISTINCTION',awardId,name:rise.name,description,rank:rise.rank,firstAwardedAt:day(rise.earnedAtMs)}]:[];
  }).sort((a,b)=>PROFILE_HONOURS.indexOf(a.kind)-PROFILE_HONOURS.indexOf(b.kind)||(b.rank??0)-(a.rank??0)||a.name.localeCompare(b.name));
}

/** A stored award as the pages use it. */
export function pageAward(document:FirebaseFirestore.QueryDocumentSnapshot){
  const award=document.data() as AwardDocument;
  return {
    awardId:document.id,
    achievementId:award.achievementId??null,
    name:award.name??award.achievementId??document.id,
    description:award.description??'',
    scope:award.scope??null,
    rank:award.rank??null,
    tab:award.tab??null,
    status:'ACTIVE',
    ...(award.leagueWide?{leagueWide:true}:{}),
    ...(award.epithet?{epithet:true}:{}),
    ...(award.eventId!==undefined?{eventId:award.eventId}:{}),
    ...(award.battles?{battles:award.battles}:{}),
    ...(award.rises?{rises:award.rises}:{}),
    firstAwardedAt:iso(award.firstAwardedAt),
  };
}

function competitionStats(data: CompetitionStatsDocument | undefined) {
  if (!data) return null;
  return {
    schemaVersion: data.schemaVersion ?? null,
    matchesPlayed: Number(data.matchesPlayed ?? 0),
    matchesWon: Number(data.matchesWon ?? 0),
    matchesLost: Number(data.matchesLost ?? 0),
    currentWinStreak: Number(data.currentWinStreak ?? 0),
    currentLossStreak: Number(data.currentLossStreak ?? 0),
    longestWinStreak: Number(data.longestWinStreak ?? 0),
    longestLossStreak: Number(data.longestLossStreak ?? 0),
    byFormat: data.byFormat ?? {},
    firstMatchId: data.firstMatchId ?? null,
    lastMatchId: data.lastMatchId ?? null,
    firstPlayedAt: iso(data.firstPlayedAt),
    lastPlayedAt: iso(data.lastPlayedAt),
  };
}

/** What every Retainer may read on a profile, with player IDs instead of names. */
export type PlayerPart=NonNullable<Awaited<ReturnType<typeof buildPlayerPage>>>['shared'];
/** What everyone may read once the War Room is open: the honours and records, now with its contests. */
export type VeiledPlayerPart=NonNullable<Awaited<ReturnType<typeof buildPlayerPage>>>['veiled'];
/** What only the player may read: every award with all it holds, and the own pairs. */
export type OwnPlayerPart=NonNullable<Awaited<ReturnType<typeof buildPlayerPage>>>['private'][string];

export async function buildPlayerPage(tx:Transaction,playerId:string){
  const playerRef=db.collection(collections.players).doc(playerId);
  const [player,league,lifetime,achievements,opponents,teammates,leagueRecords,asOne,asTwo]=await Promise.all([
    tx.get(playerRef),
    tx.get(db.collection(collections.leagueState).doc(leagueStateDocumentId)),
    tx.get(playerRef.collection('statistics').doc('lifetime')),
    tx.get(playerRef.collection('achievements')),
    tx.get(playerRef.collection('opponentStats')),
    tx.get(playerRef.collection('teammateStats')),
    tx.get(db.collection(collections.leagueRecords)),
    tx.get(db.collection(collections.relationships).where('playerOneId','==',playerId)),
    tx.get(db.collection(collections.relationships).where('playerTwoId','==',playerId))]);
  if(!player.exists)return null;
  const seasonId=(league.data()?.activeSeasonId as string|undefined)||null;
  const seasonRef=seasonId?db.collection(collections.seasons).doc(seasonId):null;
  const [seasonStatistics,seasonRecords]=seasonRef?await Promise.all([
    tx.get(seasonRef.collection('statistics').doc(playerId)),tx.get(seasonRef.collection('replayRecords'))]):[null,null];

  const held=(snapshot:FirebaseFirestore.QuerySnapshot|null,warRoomOpen:boolean)=>(snapshot?.docs??[]).flatMap(document=>{
    const row=document.data() as RecordStanding,shown=recordShown(row,warRoomOpen);
    return shown?.holders.some(holder=>holder.playerId===playerId)?[{code:document.id,name:row.name,direction:row.direction,unit:row.unit,value:shown.value,
      holders:shown.holders.map(({playerId,value,matchId})=>({playerId,value,matchId}))}]:[];
  });
  const shared=(snapshot:FirebaseFirestore.QuerySnapshot)=>snapshot.docs.map(document=>{
    const data=document.data() as RelationshipDocument;
    return {
      playerId:data.otherPlayerId??document.id,
      matchesTogether:Number(data.matchesTogether??0),
      wins:Number(data.wins??0),
      losses:Number(data.losses??0),
      firstMatchId:data.firstMatchId??null,
      lastMatchId:data.lastMatchId??null,
      firstPlayedAt:iso(data.firstPlayedAt),
      lastPlayedAt:iso(data.lastPlayedAt),
    };
  });
  const pairs=[...asOne.docs,...asTwo.docs].flatMap(document=>{
    const data=document.data() as PairRelationshipDocument;
    const otherPlayerId=data.playerOneId===playerId?data.playerTwoId:data.playerOneId;
    return otherPlayerId?[{
      pairId:data.pairId??document.id,
      otherPlayerId,
      chronicle:(data.chronicle??[])
        .map(entry=>({
          entryId:entry.entryId??`${entry.matchId??'unknown'}:${entry.kind??'ENTRY'}`,
          matchId:entry.matchId??null,
          eventId:entry.eventId??null,
          seasonId:entry.seasonId??null,
          playedAt:Number.isFinite(entry.playedAtMs)?new Date(Number(entry.playedAtMs)).toISOString():null,
          kind:entry.kind??'ENTRY',
          title:entry.title??'Recorded encounter',
          text:entry.text??'A shared Battle was entered into the chronicle.',
          relation:entry.relation??null,
        }))
        .sort((left,right)=>(right.playedAt??'').localeCompare(left.playedAt??'')),
    }]:[];
  });
  const awards=achievements.docs.filter(document=>(document.data() as AwardDocument).status==='ACTIVE').map(pageAward);
  /** What a War Room contest can have changed. */
  const told=(warRoomOpen:boolean)=>({honours:publicHonours(awards,warRoomOpen),records:{lifetime:held(leagueRecords,warRoomOpen),season:held(seasonRecords,warRoomOpen)}});
  return {shared:{
    lifetime:{competition:competitionStats(lifetime.data() as CompetitionStatsDocument|undefined)},
    season:seasonId?{seasonId,competition:competitionStats(seasonStatistics!.data() as CompetitionStatsDocument|undefined)}:null,
    ...told(false),
    opponents:shared(opponents),teammates:shared(teammates),
  },veiled:told(true),private:{[playerId]:{awards,pairs}}};
}
