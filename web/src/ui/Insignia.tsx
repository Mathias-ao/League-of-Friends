import {lazy,Suspense} from 'react';
import '../insignia.css';

/** Without its drawing the place stays empty: every insignia stands beside the name of its Event. */
const Drawing=lazy(()=>import('./insigniaDrawings').catch(()=>({default:()=>null})));
const plate={viewBox:'-2 -3 68 70',strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true,focusable:'false'} as const;

/** One insignia of the library, without a frame: the place where it stands supplies that. Always decorative. */
export function Insignia({id,size,className}:{id:string;size?:number;className?:string}){
  const svg={...plate,width:size,height:size,className:'insignia'+(className?' '+className:''),'data-insignia':id};
  return <Suspense fallback={<svg {...svg}/>}><Drawing {...svg} id={id}/></Suspense>;
}
