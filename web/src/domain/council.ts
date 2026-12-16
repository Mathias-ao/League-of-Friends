export type Choice={recipient:string;name:string;revision:string};
export type CouncilView={eventId:string;owner:string;state:'OPEN'|'SEALED'|'STALE';pending:boolean;choices:Choice[]};
export function councilEnabled(env:Record<string,string|boolean|undefined>){
 return env?.VITE_AOF_COUNCIL==='preview-v1'&&env.VITE_USE_EMULATORS==='true'&&
  String(env.VITE_FIREBASE_PROJECT_ID).startsWith('demo-');
}
