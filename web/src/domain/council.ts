export type Choice={recipient:string;name:string;revision:string};
export type CouncilView={eventId:string;owner:string;state:'OPEN'|'SEALED'|'STALE'|'HELD';pending:boolean;
 detailsAvailable:boolean;universalSeal?:true;expiresAt?:number;choices:Choice[]};
export function councilEnabled(env:Record<string,string|boolean|undefined>={}){
 return env.VITE_AOF_COUNCIL==='private-e2e-v1'&&env.VITE_FIREBASE_PROJECT_ID==='age-of-friends-staging-eu'&&
  env.VITE_FIREBASE_REGION==='europe-west1'&&env.VITE_USE_EMULATORS!=='true'||
  env.VITE_AOF_COUNCIL==='preview-v1'&&env.VITE_USE_EMULATORS==='true'&&String(env.VITE_FIREBASE_PROJECT_ID).startsWith('demo-');
}
export const universal='Honourable Conduct';
export function visibleCouncil(view:CouncilView,owner:string,eventId:string,opened:boolean,now=Date.now()){
 if(view.owner!==owner||view.eventId!==eventId)throw Error('Council changed');
 const allowed=opened&&view.detailsAvailable&&Number.isFinite(view.expiresAt)&&view.expiresAt!>now;
 if(allowed)return view;
 const choices=view.choices.filter(c=>c.name===universal);
 return {...view,choices,detailsAvailable:false,pending:false,
  state:(view.state==='SEALED'&&!choices.length||view.state==='STALE'&&!view.universalSeal)?'HELD' as const:view.state};
}
