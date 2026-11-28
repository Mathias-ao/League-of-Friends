/** Roster-driven reconciliation: unaffected pairs stay; free players pair first.
 * No random reroll, historical mutation, points or attendance inference. */
export function warmupAdjustment(input:{eligible:string[];previousRoster:string[];battles:Array<{id:string;playerIds:string[];protected:boolean;current:boolean}>;unpairedPlayerId?:string|null}){
 const eligible=new Set(input.eligible),previous=new Set(input.previousRoster);
 const added=input.eligible.filter(id=>!previous.has(id)),removed=input.previousRoster.filter(id=>!eligible.has(id));
 const protectedBattles=input.battles.filter(b=>b.current&&b.protected),reserved=new Set(protectedBattles.flatMap(b=>b.playerIds));
 // Accepted guests can have a second best-warmup opportunity. Preserve every
 // overlapping retained pairing rather than pulling its participant into a draw.
 let expanded:boolean;
 do{expanded=false;for(const battle of input.battles)if(battle.current&&!protectedBattles.includes(battle)&&battle.playerIds.some(id=>reserved.has(id))){protectedBattles.push(battle);for(const id of battle.playerIds)reserved.add(id);expanded=true;}}while(expanded);
 const untouched=input.battles.filter(b=>b.current&&!protectedBattles.includes(b)),retained=untouched.filter(b=>b.playerIds.every(id=>eligible.has(id)));
 for(const battle of retained)for(const id of battle.playerIds)reserved.add(id);
 const replaced=untouched.filter(b=>!retained.includes(b));
 const free=input.eligible.filter(id=>!reserved.has(id)).sort();
 // Keep the existing odd player if possible rather than rearranging a pair.
 let unpairedPlayerId:string|null=null;
 if(free.length%2){unpairedPlayerId=free.includes(input.unpairedPlayerId??'')?input.unpairedPlayerId!:free[free.length-1];free.splice(free.indexOf(unpairedPlayerId),1);}
 const pairs:string[][]=[];for(let i=0;i<free.length;i+=2)pairs.push([free[i],free[i+1]]);
 const changed=!!(added.length||removed.length);
 return {changed,added,removed,eligible:[...input.eligible],protectedIds:protectedBattles.map(b=>b.id),retainedIds:retained.map(b=>b.id),cancelIds:replaced.map(b=>b.id),pairs,unpairedPlayerId};
}
