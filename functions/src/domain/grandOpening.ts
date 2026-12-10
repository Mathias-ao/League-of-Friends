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
