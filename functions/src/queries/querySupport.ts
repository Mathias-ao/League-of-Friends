import { Timestamp } from "firebase-admin/firestore";
import {leagueName} from "../domain/playerName.js";
import type { Player } from "../domain/types.js";

export function iso(value: Timestamp | null | undefined): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

export function publicPlayer(playerId: string, player: Player | undefined) {
  return {
    playerId,
    // The name chosen in the league, under the key that every page reads.
    steamName: leagueName(player),
    leagueAlias:player?.leagueAlias??null,
    avatarUrl: player?.avatarUrl ?? null,
    currentPowerRating: player?.currentPowerRating ?? null,
    provisionalRating: player?.provisionalRating ?? true,
  };
}

export function playerMap(
  snapshot: FirebaseFirestore.QuerySnapshot,
): Map<string, Player> {
  return new Map(snapshot.docs.map((document) => [document.id, document.data() as Player]));
}

/** Which slot of a recording belongs to whom. The names in the recording never leave the server with it. */
export function publicMapping(mapping: unknown) {
  return (Array.isArray(mapping) ? mapping as { replaySlot: number; playerId: string }[] : [])
    .map(({ replaySlot, playerId }) => ({ replaySlot, playerId }));
}
