export type Choice={context?:{game:number;second:number};recipient:string;name:string;revision:string;battleId?:string;phrases?:string[];words?:string;until?:number};
export type Statement={author:string;recipient:string;name:string;battleId:string;at:number;words:string;
 slot:'grievance'|'honour'|'reply';corrected:boolean};
export type CouncilView={eventId:string;owner:string;state:'OPEN'|'SEALED'|'STALE'|'HELD';pending:boolean;
 audience?:string[];entries?:Statement[];detailsAvailable:boolean;universalSeal?:true;expiresAt?:number;choices:Choice[]};
export function councilEnabled(env:Record<string,string|boolean|undefined>={}){
 return ['private-e2e-v1','speech-v2'].includes(String(env.VITE_AOF_COUNCIL))&&env.VITE_FIREBASE_PROJECT_ID==='age-of-friends-staging-eu'&&
  env.VITE_FIREBASE_REGION==='europe-west1'&&env.VITE_USE_EMULATORS!=='true'||
  ['preview-v1','speech-v2'].includes(String(env.VITE_AOF_COUNCIL))&&env.VITE_USE_EMULATORS==='true'&&String(env.VITE_FIREBASE_PROJECT_ID).startsWith('demo-');
}
export const universal='Honourable Conduct';
export function visibleCouncil(view:CouncilView,owner:string,eventId:string,opened:boolean,now=Date.now()){
 if(view.owner!==owner||view.eventId!==eventId)throw Error('Council changed');
 const allowed=opened&&view.detailsAvailable&&Number.isFinite(view.expiresAt)&&view.expiresAt!>now;
 if(view.audience){
  if(!view.audience.includes(owner)||!Number.isFinite(view.expiresAt)||view.expiresAt!<=now)throw Error('Council closed');
  const visible=(c:{name:string})=>allowed||!['Worthy Adversary','Undaunted Spirit'].includes(c.name);
  return {...view,detailsAvailable:allowed,pending:allowed&&view.pending,entries:view.entries?.filter(visible),
   choices:view.choices.filter(c=>(allowed||c.name===universal||c.name==='Reply')&&c.name!=='Undaunted Spirit'&&c.until!>now)};
 }
 if(allowed)return view;
 const choices=view.choices.filter(c=>c.name===universal);
 return {...view,choices,detailsAvailable:false,pending:false,
  state:(view.state==='SEALED'&&!choices.length||view.state==='STALE'&&!view.universalSeal)?'HELD' as const:view.state};
}
