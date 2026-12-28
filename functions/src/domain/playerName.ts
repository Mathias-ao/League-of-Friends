/** The one name of a person in the league: the player name chosen when joining (owner, 28 December 2026; 00 §Names).
 * Steam names and the names in recordings only recognise a player. They are never shown as anyone's name, and neither
 * is a player ID. `steamName` is the older field for the same chosen name, never the name on Steam. */
export const UNKNOWN_PLAYER='Unknown player';
export function leagueName(player:{leagueAlias?:string|null;steamName?:string|null}|null|undefined):string{
  return player?.leagueAlias?.trim()||player?.steamName?.trim()||UNKNOWN_PLAYER;
}
/** Names by player ID, as they are now. Look them up when answering, so that a rename also reaches old entries. */
export function leagueNames(players:{docs:readonly {id:string;data():FirebaseFirestore.DocumentData|undefined}[]}):(playerId:string)=>string{
  const names=new Map(players.docs.map(row=>[row.id,leagueName(row.data())]));
  return playerId=>names.get(playerId)??UNKNOWN_PLAYER;
}
