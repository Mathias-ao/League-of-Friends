/** The one authority for lifting the veil: the Emperor-authorized shared opening record on leagueState
 * (design 12 §3). A season's legacy War Room field, a frontend flag or a request payload cannot. */
export const GRAND_OPENING_VERSION='AOF_WAR_ROOM_GRAND_OPENING_V1';

const reference=(value:unknown):value is string=>typeof value==='string'&&value.length<=500&&
  value.trim().length>0&&!/(PLACEHOLDER|PENDING|TODO|CODE[_ -]?ONLY)/i.test(value);
const positive=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;

export function grandOpening(reveal:any,now=Date.now()):{open:boolean;openedAt:string|null}{
  const at=reveal?.openedAt?.toMillis?.();
  const open=reveal?.version===GRAND_OPENING_VERSION&&reveal.status==='AUTHORIZED_OPEN'&&
    positive(reveal.revision)&&reference(reveal.authorizationRef)&&positive(at)&&at<=now;
  return {open,openedAt:open?new Date(at).toISOString():null};
}

/** Legacy season rivalry rows follow concealed progression, so before the Grand Opening nothing derived
 * from them may differ: the rivals, the pair that opened the season room, or challenge availability.
 * The season room's own open/closed state predates this veil and is left as it is. */
export function veiledWarRoom<T extends object>(warRoom:T,opened:boolean){
  return opened?warRoom:{...warRoom,openedByRivalryId:null,canChallenge:false,
    qualifiedRivals:[],viewerRivalries:[],pendingIncomingChallenge:null};
}
