import type {LeagueRepository,RecordingUploadReceipt} from './league';

export const RECORDING_TRACKING_CHANGED='aof:recording-upload-tracking';
export const receiptActive=(receipt:RecordingUploadReceipt|null|undefined)=>
  receipt?.state==='RECEIVING'||receipt?.state==='RECEIVED'||receipt?.state==='PROCESSING';
export const receiptText=(receipt:RecordingUploadReceipt)=>({
  RECEIVING:'Receiving recording',RECEIVED:'Recording received',PROCESSING:'Processing recording',READY:'Recording processed',
  PENDING_VERSION:receipt.message??"Pending — recording saved. This game version isn't supported yet.",
  FAILED:'Recording needs attention',CANCELLED:'Recording upload cancelled',
})[receipt.state];

const inFlight=new WeakMap<LeagueRepository,Map<string,Promise<RecordingUploadReceipt|null>>>();

export function readRecordingUpload(repository:LeagueRepository,matchId:string){
  if(!repository.recordingUploadStatus)return Promise.resolve(null);
  const reads=inFlight.get(repository)??new Map<string,Promise<RecordingUploadReceipt|null>>();
  inFlight.set(repository,reads);
  const key=(repository.currentAuthUid?.()??'')+'\n'+matchId;
  const pending=reads.get(key);
  if(pending)return pending;
  const request=repository.recordingUploadStatus(matchId).finally(()=>reads.delete(key));
  reads.set(key,request);
  return request;
}

function trackingKey(repository:LeagueRepository,playerId:string){
  const uid=repository.currentAuthUid?.();
  return uid?'aof:my-recording-uploads:'+uid+':'+playerId:null;
}

export function trackedRecordingUploads(repository:LeagueRepository,playerId:string):Record<string,number>{
  const key=trackingKey(repository,playerId);
  if(!key)return {};
  try{
    const records=JSON.parse(window.localStorage.getItem(key)??'{}') as Record<string,number>;
    return Object.fromEntries(Object.entries(records).filter(([id,time])=>/^[A-Za-z0-9_-]+$/.test(id)&&
      Number.isFinite(time)&&Date.now()-time<24*60*60_000));
  }catch{return {};}
}

export function trackRecordingUpload(repository:LeagueRepository,playerId:string,matchId:string,keep=true,receivedAt=Date.now()){
  const key=trackingKey(repository,playerId);
  if(!key)return;
  try{
    const records=trackedRecordingUploads(repository,playerId);
    if(keep)records[matchId]=receivedAt;
    else delete records[matchId];
    window.localStorage.setItem(key,JSON.stringify(records));
    window.dispatchEvent(new Event(RECORDING_TRACKING_CHANGED));
  }catch{/* Battle still retrieves its receipt without local storage. */}
}

/** SHA-256 of the file as it is, before it is packed for the way. Null where the browser cannot tell. */
export async function fingerprint(file:File):Promise<string|null>{
  try{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(byte=>byte.toString(16).padStart(2,'0')).join('');}
  catch{return null;}
}

type RecordingPickerWindow=Window&{
  showOpenFilePicker?(options:{id:string;startIn:'documents';multiple:false;types:{
    description:string;accept:Record<string,string[]>}[]}):Promise<Array<{getFile():Promise<File>}>>;
};

/** Browsers remember the last selected directory for this picker ID. */
export async function chooseRecording(window:RecordingPickerWindow,fallback:()=>void):Promise<File|null>{
  if(!window.showOpenFilePicker){fallback();return null;}
  try{
    const [handle]=await window.showOpenFilePicker({id:'aof-aoe2-de-recordings',startIn:'documents',multiple:false,
      types:[{description:'Age of Empires II recordings',accept:{'application/octet-stream':['.aoe2record','.mgz']}}]});
    return handle?await handle.getFile():null;
  }catch(error){
    if(error instanceof Error&&error.name==='AbortError')return null;
    fallback();
    return null;
  }
}
