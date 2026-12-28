/** Contrasting fortunes (design 11 §5.2 N07/N08): what the official results of earlier opposed
 * league Battles show about this one. Results belong to sides, never to a personal duel, and any
 * earlier Battle whose alignment or result is not established interrupts what may be claimed. */
export const CHRONICLE_FORTUNES_VERSION='AOF_CHRONICLE_FORTUNES_F1';

const rows=value=>Array.isArray(value)?value:[];
const GAP=null;
const ORDINAL={3:'third',5:'fifth',10:'tenth'};
const COUNT=['','one','two','three','four','five','six','seven','eight','nine','ten'];

/** The winning player of an opposed Battle, GAP when it cannot be known, undefined when it was no contest between them. */
function opposedWinner(group,ownerId,counterpartId){
  const contexts=[...new Set(rows(group?.contexts))];
  if(contexts.length!==1||contexts[0]!=='OPPOSED'){
    // Wholly known fellowship or open diplomacy is simply not part of the contest.
    return contexts.length&&!contexts.includes('UNKNOWN')&&!contexts.includes('OPPOSED')?undefined:GAP;
  }
  const winners=group?.result?.winningPlayerIds;
  if(group?.result?.qualification!=='OFFICIAL'||!Array.isArray(winners))return GAP;
  const own=winners.includes(ownerId),other=winners.includes(counterpartId);
  return own===other?GAP:own?ownerId:counterpartId;
}

function stableIndex(value,length){
  let hash=2166136261;
  for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}
  return (hash>>>0)%length;
}

const LINES={
  RUN_ENDED:[
    (winner,loser,run)=>'With it, the side of '+winner+' ended '+run+' for the side of '+loser+' in their recorded opposed Battles.',
    (winner,loser,run)=>'There '+run+' for the side of '+loser+' over that of '+winner+' in their recorded contests came to its end.',
    (winner,loser,run)=>'In the record until then stood '+run+' for the side of '+loser+'; this time the side of '+winner+' prevailed.',
  ],
  FIRST_VICTORY:[
    winner=>'It was the first of their recorded opposed Battles to fall to the side of '+winner+'.',
    winner=>'Never before in their recorded contests had the side of '+winner+' carried the field.',
    winner=>'Here the side of '+winner+' first prevailed in a recorded Battle between their opposing banners.',
  ],
  RUN_EXTENDED:[
    (winner,loser,ordinal)=>'It was the '+ordinal+' successive time the side of '+winner+' had prevailed in their recorded opposed Battles.',
    (winner,loser,ordinal)=>'For the '+ordinal+' time in succession, their recorded opposed Battle went to the side of '+winner+'.',
    (winner,loser,ordinal)=>'The side of '+winner+' had now prevailed for a '+ordinal+' successive recorded time against that of '+loser+'.',
  ],
};

/**
 * priorGroups must be the earlier Battles of this pair in qualified order. Returns null unless this
 * Battle's official result genuinely contrasts with, or marks a point in, that history.
 */
export function chronicleFortune({group,priorGroups=[],chronologyComplete=false,ownerPlayerId,counterpartPlayerId,names={}}={}){
  if(!chronologyComplete||group?.chronologyQualified!==true)return null;
  const winner=opposedWinner(group,ownerPlayerId,counterpartPlayerId);
  if(!winner)return null;
  const loser=winner===ownerPlayerId?counterpartPlayerId:ownerPlayerId;
  const earlier=priorGroups.map(prior=>opposedWinner(prior,ownerPlayerId,counterpartPlayerId)).filter(result=>result!==undefined);

  // The unbroken run immediately before this Battle, and whether its start is actually known.
  const last=earlier.at(-1);
  if(!last)return null;
  let run=0;
  while(run<earlier.length&&earlier[earlier.length-1-run]===last)run++;
  const bounded=run===earlier.length||earlier[earlier.length-1-run]!==GAP;

  let kind,detail,title;
  if(last===loser&&run>=2){
    kind='RUN_ENDED';title='A run of victories ended';
    detail=bounded&&COUNT[run]?'a run of '+COUNT[run]+' successive victories':'a run of successive victories';
  }else if(!earlier.includes(GAP)&&!earlier.includes(winner)){
    kind='FIRST_VICTORY';title='The first victory';
  }else if(last===winner&&bounded&&ORDINAL[run+1]){
    kind='RUN_EXTENDED';title='A run of victories';detail=ORDINAL[run+1];
  }else return null;

  const variants=LINES[kind];
  const seed=[CHRONICLE_FORTUNES_VERSION,group.battleId,...[ownerPlayerId,counterpartPlayerId].sort()].join('|');
  const name=id=>names[id]??'Unknown player';
  return {kind,title,rubric:'FORTUNES OF CONTEST',
    sentence:variants[stableIndex(seed,variants.length)](name(winner),name(loser),detail)};
}
