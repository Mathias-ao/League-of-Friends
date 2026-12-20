import {HttpsError} from 'firebase-functions/v2/https';

// Only the authenticated recording worker can place a submission on hold.
// Never infer support from a parser message, an arbitrary 422 or a transient error.
export class UnsupportedRecordingVersion extends HttpsError {
  constructor(){
    super('failed-precondition',"This game version isn't supported yet.",{reason:'UNSUPPORTED_RECORDING_VERSION'});
  }
}

export function checkRecordingVersion(status:number,payload:unknown){
  if(status===422 && (payload as {code?:unknown}|null)?.code==='UNSUPPORTED_RECORDING_VERSION')
    throw new UnsupportedRecordingVersion();
}
