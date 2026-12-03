import {createHash} from 'node:crypto';

export function committedPowerRatingBinding(
  generation:string, playerId:string, rating:number, ratedMatches:number, provisional:boolean,
):string {
  return createHash('sha256').update(JSON.stringify([generation,playerId,rating,ratedMatches,provisional])).digest('hex');
}
