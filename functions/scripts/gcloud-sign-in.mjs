/** Release scripts sign in as `gcloud` is signed in on this computer: no key file and no application-default credentials. */
import {execSync} from 'node:child_process';
import {Firestore} from 'firebase-admin/firestore';
import {OAuth2Client} from 'google-auth-library';

export function accessToken(){
  let token;
  try{token=execSync('gcloud auth print-access-token',{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{/* Said below. */}
  if(!token)throw Error('gcloud is not signed in. Run: gcloud auth login');
  return token;
}
export function gcloudFirestore(projectId){
  // A Google library would reach the emulator while the script reports a hosted project.
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('FIRESTORE_EMULATOR_HOST is set. Unset it to reach '+projectId+'.');
  const authClient=new OAuth2Client();
  // gcloud hands out a token that may be nearly an hour old, so ask again well before that.
  authClient.refreshHandler=async()=>({access_token:accessToken(),expiry_date:Date.now()+10*60*1000});
  return new Firestore({projectId,authClient});
}
