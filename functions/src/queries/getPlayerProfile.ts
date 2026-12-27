import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../auth/authorization.js";
import { db } from "../config/firebase.js";
import { callableOptions } from "../config/runtime.js";
import { collections, leagueStateDocumentId } from "../domain/collections.js";
import type { Player } from "../domain/types.js";
import { grandOpening } from "../domain/grandOpening.js";
import { holderAt, performance } from "../engines/trophies.js";
import { PROFILE_HONOURS, type OwnPlayerPart, type ProfileHonour } from "../pages/playerPage.js";
import { readTrophies } from "../services/competitiveRecordsProjection.js";
import { wardrobe } from "../pages/wornPage.js";
import { readPage } from "../services/storedPages.js";
import { wear } from "../services/wornHonours.js";
import { playerMap, publicPlayer } from "./querySupport.js";

interface PlayerProfileInput {
  playerId?: string;
}

const SEALED_TRACK = { status: "UNCONFIGURED", state: "UNESTABLISHED", stageId: null, historicalPeakStageId: null };

/** The veil on the legacy pair documents (design 12 §3.2): another Retainer's pairs are never returned,
 * and the owner gets shared Battle facts without any track, stage or peak. The stored page does not even
 * hold those. Revealed standing has its own authorized read. */
export function veiledPairs(pairs: OwnPlayerPart["pairs"]) {
  return pairs.map(({ otherPlayerId: _, ...pair }) => ({
    ...pair,
    relationshipEngineVersion: null,
    relationshipRulesConfigured: false,
    tracks: { rivalry: SEALED_TRACK, hostility: SEALED_TRACK, bond: SEALED_TRACK },
    chronicle: pair.chronicle.map((entry) => ({ ...entry, tracksTouched: [] })),
  }));
}

/** Names the Battles of an award by their Events. */
const named = (battles: readonly { matchId: string; eventId: string | null }[] | undefined, title: (eventId: string | null) => string) =>
  battles ? { battles: battles.map(({ matchId, eventId }) => ({ matchId, title: title(eventId) })) } : {};

export const getPlayerProfile = onCall<PlayerProfileInput>(callableOptions, async (request) => {
  const actor = await requireLeaguePlayer(request);
  const playerId = request.data.playerId?.trim() || actor.playerId;
  const own = playerId === actor.playerId;
  if (playerId.includes("/")) throw new HttpsError("not-found", "Player not found.");

  // Who the player is, which records they chose to show and which Season runs are always read live.
  const [playersSnapshot, leagueStateSnapshot] = await Promise.all([
    db.collection(collections.players).get(),
    db.collection(collections.leagueState).doc(leagueStateDocumentId).get(),
  ]);
  const players = playerMap(playersSnapshot);
  const player = players.get(playerId) as (Player & { showcasedRecordCodes?: string[] }) | undefined;
  if (!player || player.membershipStatus === "SUSPENDED") throw new HttpsError("not-found", "Player not found.");
  const activeSeasonId = (leagueStateSnapshot.data()?.activeSeasonId as string | undefined) || null;
  const warRoomOpen = grandOpening(leagueStateSnapshot.data()?.personalityRevelation).open;
  const [page, seasonPage, trophies] = await Promise.all([
    // A page of the previous Season is outdated the moment the next one opens.
    readPage("player", playerId, { owner: own ? playerId : undefined, veiled: warRoomOpen,
      current: (stored) => (stored.season?.seasonId ?? null) === activeSeasonId }),
    activeSeasonId ? readPage("season", activeSeasonId) : null,
    // Possession changes with the clock, so it is read live.
    activeSeasonId ? readTrophies(activeSeasonId) : [],
  ]);
  if (!page) throw new HttpsError("not-found", "Player not found.");
  const { shared } = page;
  const held = trophies.flatMap((trophy): ProfileHonour[] => {
    const holder = holderAt(trophy, Date.now());
    return holder?.playerId === playerId ? [{ kind: "TROPHY", awardId: trophy.trophyId, name: trophy.name, rank: null,
      description: performance(trophy.trophyId, holder.score), firstAwardedAt: new Date(holder.fromMs).toISOString() }] : [];
  });

  // A High Distinction names every Battle it was earned in, by its Event. A renamed Event shows at once.
  const { honours: earned, records } = page.veiled ?? shared;
  const honours = [...earned, ...held].sort((a, b) => PROFILE_HONOURS.indexOf(a.kind) - PROFILE_HONOURS.indexOf(b.kind));
  const eventIds = [...new Set([...honours, ...(page.own?.awards ?? [])].flatMap((award: { battles?: { eventId: string | null }[] }) => (award.battles ?? []).flatMap((row) => row.eventId ?? [])))];
  const events = new Map((await Promise.all(eventIds.map((id) => db.collection(collections.events).doc(id).get()))).map((event) => [event.id, event.data()?.title]));
  const title = (eventId: string | null) => eventId === null ? "War Room contest" : String(events.get(eventId) ?? eventId);

  let season = null;
  if (activeSeasonId) {
    const standings = seasonPage!.shared;
    const row = standings.rows.find((entry) => entry.playerId === playerId);
    season = {
      seasonId: activeSeasonId,
      leaguePoints: row?.leaguePoints ?? 0,
      competition: standings.recorded.includes(playerId) ? {
        matchesPlayed: (row?.wins ?? 0) + (row?.losses ?? 0),
        matchesWon: row?.wins ?? 0,
        matchesLost: row?.losses ?? 0,
      } : shared.season?.competition ?? null,
      recordsHeld: records.season,
    };
  }

  const others = (rows: typeof shared.opponents) => rows
    .map(({ playerId: other, ...row }) => ({ player: publicPlayer(other, players.get(other)), ...row }))
    .sort((left, right) => right.matchesTogether - left.matchesTogether || left.player.steamName.localeCompare(right.player.steamName));
  const pairs = (page.own?.pairs ?? [])
    .map((pair) => ({ pair, otherPlayer: publicPlayer(pair.otherPlayerId, players.get(pair.otherPlayerId)) }))
    .sort((left, right) => left.otherPlayer.steamName.localeCompare(right.otherPlayer.steamName));

  return {
    schemaVersion: "PLAYER_PROFILE_V2",
    generatedAt: new Date().toISOString(),
    player: {
      ...publicPlayer(playerId, player),
      membershipStatus: player.membershipStatus,
      role: player.role,
      powerRatingGames: Number(player.powerRatingGames ?? 0),
      powerRatingAlgorithmVersion: player.powerRatingAlgorithmVersion ?? null,
      ...(own || actor.role === "ADMIN" ? { goldBalance: Number(player.goldBalance ?? 0) } : {}),
    },
    lifetime: { ...shared.lifetime, recordsHeld: records.lifetime },
    activeSeason: season,
    // The collection below also holds what is still behind the veil, so only its owner reads it.
    achievements: honours.map((honour) => ({ ...honour, ...named(honour.battles, title) })),
    ...(own ? {
      // As it stands now, for the control on the player's own profile.
      wornChoice: wear(wardrobe(earned), player.wornChoice).choice,
      achievementCollection: page.own!.awards.map(({ status: _, leagueWide: _school, epithet: _title, eventId: _event, rises: _rises, ...award }) => ({ ...award, ...named(award.battles, title) })),
      chronicleShowcase: { selectedRecords: (player.showcasedRecordCodes ?? []).filter((code) => typeof code === "string").slice(0, 3)
        .flatMap((code) => records.lifetime.filter((record) => record.code === code)) },
    } : {}),
    opponents: others(shared.opponents),
    teammates: others(shared.teammates),
    relationships: pairs.map(({ pair, otherPlayer }) => ({ ...veiledPairs([pair])[0], otherPlayer })),
  };
});
