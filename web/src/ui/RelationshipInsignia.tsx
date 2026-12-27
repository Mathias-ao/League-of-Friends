import {lazy,Suspense} from 'react';
import type {Track} from '../domain/warRoomPresentation';

const Relationship=lazy(()=>import('./relationshipReliefs').catch(()=>({default:()=><></>})));

/** The insignia of a relationship at one of its four public milestones: `relief` for prominent places, `mark` for seals, rows and threads. */
export function RelationshipInsignia({track,stage=3,form='mark',height}:{track:Track;stage?:number;form?:'relief'|'mark';height:number}){
  return <Suspense fallback={<svg className="relationship-insignia" width={Math.round(height*84/90)} height={height} aria-hidden="true"/>}><Relationship track={track} stage={stage} form={form} height={height}/></Suspense>;
}
