import {lazy,Suspense} from 'react';
import type {ChallengeProps} from './courtReliefs';
import '../insignia.css';

const Challenge=lazy(()=>import('./courtReliefs').catch(()=>({default:({children}:ChallengeProps)=><>{children?.(null)}</>})));

/** The permanent insignia of a War Room challenge: `ceremonial` is the detailed relief for prominent places, `register` the simplified one for rows.
 * `children` receives the name of the challenge, or null while it is not known. Show it only for a challenge the server has named to this viewer. */
export function ChallengeInsignia(props:ChallengeProps){
  return <Suspense fallback={<>{<svg className="challenge-insignia" width={Math.round(props.height*84/90)} height={props.height} aria-hidden="true"/>}{props.children?.(null)}</>}><Challenge {...props}/></Suspense>;
}
