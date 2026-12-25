import {Timestamp,type Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {publicBattles,type HighDistinctionBattle} from '../engines/highDistinctions.js';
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
  ownerOnly?: boolean;
  tab?: string;
  leagueWide?: boolean;
  eventId?: string|null;
  battles?: HighDistinctionBattle[];
  scope?: string;
  status?: string;
  firstAwardedAt?: Timestamp | null;
}

interface RecordDocument {
  code?: string;
  direction?: string;
  unit?: string;
  value?: number | null;
  holders?: Array<{ playerId?: string; value?: number; matchId?: string; gameId?: string }>;
}

interface ShownAward {
  awardId:string;name:string;description:string;firstAwardedAt:string|null;tab?:string|null;status?:string;ownerOnly?:boolean;leagueWide?:boolean;eventId?:string|null;
  battles?:{matchId:string;eventId:string|null;earnedAtMs:number}[];
}
/** What everyone sees on a profile: every High Distinction, every earned School with its explanation (owner, 25 December
 * 2026), and up to three chosen awards. What a War Room contest brought stays unmentioned until the Grand Opening. */
export function showcasedAwards<T extends ShownAward>(awards:T[],showcasedAwardIds:string[],warRoomOpen:boolean):{always:ShownAward[];chosen:ShownAward[]}{
  const chosen=showcasedAwardIds.slice(0,3),high=(award:T)=>award.tab==='High Distinctions';
  return {always:[...awards.filter(high).flatMap(award=>{
    const battles=publicBattles(award,{warRoomOpen}) as NonNullable<ShownAward['battles']>;
    return battles.length?[{...award,battles,firstAwardedAt:new Date(battles[0].earnedAtMs).toISOString()}]:[];
  }),
  // Without its ID, which would place it in a group.
  ...awards.filter(award=>award.leagueWide&&!award.ownerOnly&&(typeof award.eventId==='string'||warRoomOpen))
    .map(({name,description,firstAwardedAt})=>({awardId:name,name,description,firstAwardedAt}))],
  chosen:awards.filter(award=>chosen.includes(award.awardId)&&!award.ownerOnly&&!award.leagueWide&&!high(award))};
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
/** What everyone may read once the War Room is open: the awards, now with its contests. */
export type VeiledPlayerPart=NonNullable<Awaited<ReturnType<typeof buildPlayerPage>>>['veiled'];
/** What only the player may read: every award, including those that are the owner's alone, and the own pairs. */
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

  const held=(snapshot:FirebaseFirestore.QuerySnapshot|null)=>(snapshot?.docs??[])
    .map(document=>({code:document.id,...document.data() as RecordDocument}))
    .filter(record=>(record.holders??[]).some(holder=>holder.playerId===playerId));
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
  const awards=achievements.docs
    .map(document=>({awardId:document.id,...document.data() as AwardDocument}))
    .filter(award=>award.status==='ACTIVE')
    .map(award=>({
      awardId:award.awardId,
      achievementId:award.achievementId??null,
      name:award.name??award.achievementId??award.awardId,
      description:award.description??'',
      scope:award.scope??null,
      rank:award.rank??null,
      tab:award.tab??null,
      status:'ACTIVE',
      ownerOnly:award.ownerOnly===true,
      leagueWide:award.leagueWide===true,
      ...(award.eventId!==undefined?{eventId:award.eventId}:{}),
      ...(award.battles?{battles:award.battles.map(({matchId,eventId,earnedAtMs})=>({matchId,eventId,earnedAtMs}))}:{}),
      firstAwardedAt:iso(award.firstAwardedAt),
    }));
  const shown=(warRoomOpen:boolean)=>showcasedAwards(awards,player.data()!.showcasedAwardIds??[],warRoomOpen);
  return {shared:{
    lifetime:{competition:competitionStats(lifetime.data() as CompetitionStatsDocument|undefined),recordsHeld:held(leagueRecords)},
    season:seasonId?{seasonId,competition:competitionStats(seasonStatistics!.data() as CompetitionStatsDocument|undefined),
      recordsHeld:held(seasonRecords)}:null,
    awards:shown(false),
    opponents:shared(opponents),teammates:shared(teammates),
  },veiled:{awards:shown(true)},private:{[playerId]:{awards,pairs}}};
}
