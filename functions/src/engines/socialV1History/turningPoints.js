// Trusted, chapter-bound evidence only. No absence of an action is a
// non-contact observation and no ordinary movement can award a fifth stage.
export function turningPoints(input,{key,encode,unique,state,source,position,blocked,credits}){
 const quiet=new Map(),contacts=new Set(),claimed=new Set();
 const subject=(track,a,b)=>({system:'RELATIONSHIP',track,fromPlayerId:a,toPlayerId:b});
 function entries(){
  const out=[];
  for(const row of unique(input.turningPoints??[])){
   const ch=source(row),at=ch&&position(ch,row.historicalPosition);
   const b=input.battles.find(x=>x.eventId===row.eventId&&x.battleId===row.battleId);
   if(!at||!b?.officialMain||!b.settled||!b.result||row.result!==b.result||!row.proofRevision||
      row.status!=='SOURCE_ADMITTED'||row.a===row.b||!b.humans.includes(row.a)||!b.humans.includes(row.b))continue;
   const {track,a,b:other,kind}=row;
   if(kind==='NON_CONTACT'){
    if(!['RIVALRY','HOSTILITY'].includes(track)||row.completeOpportunity!==true||
       row.meaningfulOpposition!==true||row.independentNonContact!==true||!row.methodRevision)continue;
   }else{
    if(!row.contractRevision||!row.settlementRevision||!row.eligibilityRevision||row.acceptedByBoth!==true)continue;
    if(kind==='AGAINST_THE_ODDS'){
     if(track!=='BOND'||b.humans.length!==5||new Set(b.humans).size!==5||row.verifiedTwoAgainstThree!==true||
        row.bothFeesSettled!==true||row.officialPairVictory!==true)continue;
    }else if(kind==='TRIAL'){
     if(track!=='RIVALRY'||b.humans.length!==2||row.bothFeesSettled!==true)continue;
    }else continue;
   }
   const id=encode([kind,row.battleId,track,kind==='NON_CONTACT'?[a,other]:[a,other].sort()]);
   if(claimed.has(id))throw Error('CONFLICTING_TURNING_POINT');
   claimed.add(id);
   out.push({kind:'TURNING_POINT',row,ch,at,subject:subject(track,a,other)});
  }
  return out;
 }
 function contact(e){
  if(e.kind!=='TREACHERY'&&(e.kind!=='MOVE'||e.adjustment||e.reflection||e.speech||
    !(e.subject.track==='HOSTILITY'?e.claim.ruleId==='H1':['R1','R2','R3'].includes(e.claim.ruleId))))return;
  const s=state(e.subject);
  contacts.add(encode([key(s.subject),e.row.eventId]));
  quiet.delete(key(s.subject));s.dormant=false;
 }
 function apply(e){
  const r=e.row,s=state(e.subject),k=key(e.subject);
  if(r.kind==='NON_CONTACT'){
   if(!s.stage||contacts.has(encode([k,r.eventId])))return;
   const set=quiet.get(k)??new Set();
   set.add(r.eventId);quiet.set(k,set);
   if(set.size>=2)s.dormant=true;
   return;
  }
  const reverse=subject(r.track,r.b,r.a);
  if(blocked(reverse,e.at))return;
  const other=state(reverse);
  if(s.stage!==4||other.stage!==4)return;
  const advance=(target,n)=>{
   credits.spend(target,target.upBank);
   target.upBank=0;target.downBank=0;
   target.stage=target.lastVerifiedHistoricalStage=n;
   target.peak=Math.max(target.peak,n);
   target.transitions.push({kind:n===5?'EXCEPTIONAL_UP':'DOWN',stage:n,at:e.at});
   quiet.delete(key(target.subject));target.dormant=false;
  };
  if(r.kind==='AGAINST_THE_ODDS'){advance(s,5);advance(other,5);return;}
  if(r.extraordinaryParity===true&&r.decisiveSuperiority!==true&&r.reaffirmedA&&r.reaffirmedB&&r.reaffirmedA!==r.reaffirmedB){
   advance(s,5);advance(other,5);
  }else if(r.decisiveSuperiority===true&&r.extraordinaryParity!==true&&[r.a,r.b].includes(r.winner)){
   advance(r.winner===r.a?s:other,2);
   if(r.defeatedAcknowledgment&&r.defeatedSettlement)advance(r.winner===r.a?other:s,2);
  }
 }
 return {entries,contact,apply};
}
