import {Timestamp,type Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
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

/** What other Retainers may see: at most three chosen awards, and never one that is its owner's alone. */
export function showcasedAwards<T extends {awardId:string;ownerOnly?:boolean}>(awards:T[],showcasedAwardIds:string[]){
  const chosen=showcasedAwardIds.slice(0,3);
  return awards.filter(award=>chosen.includes(award.awardId)&&!award.ownerOnly);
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
      ...(award.ownerOnly?{ownerOnly:true}:{}),
      firstAwardedAt:iso(award.firstAwardedAt),
    }));
  return {shared:{
    lifetime:{competition:competitionStats(lifetime.data() as CompetitionStatsDocument|undefined),recordsHeld:held(leagueRecords)},
    season:seasonId?{seasonId,competition:competitionStats(seasonStatistics!.data() as CompetitionStatsDocument|undefined),
      recordsHeld:held(seasonRecords)}:null,
    awards:showcasedAwards(awards,player.data()!.showcasedAwardIds??[]),
    opponents:shared(opponents),teammates:shared(teammates),
  },private:{[playerId]:{awards,pairs}}};
}
