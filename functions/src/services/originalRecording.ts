import {createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {gunzip,gzip} from 'node:zlib';
import {HttpsError} from 'firebase-functions/v2/https';
import {isOriginalAt,type OriginalRecording} from '../engines/originalRecording.js';
import {saveNativeArtifact} from '../engines/nativeRecordingIntegration.js';
import {readImmutable,readRetainedArtifact} from './evidenceReader.js';

export const MAX_ORIGINAL_BYTES=32*1024*1024;
/** A recording that does not compress grows by a few bytes per block. */
const MAX_STORED_BYTES=MAX_ORIGINAL_BYTES+64*1024;
const pack=promisify(gzip),unpack=promisify(gunzip);
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const damaged=()=>new HttpsError('data-loss','Pinned original recording failed integrity verification.');

async function unpacked(stored:Buffer,original:OriginalRecording):Promise<Buffer> {
  const bytes=await unpack(stored,{maxOutputLength:original.bytes}).catch(()=>{throw damaged();});
  if(bytes.length!==original.bytes||digest(bytes)!==original.sha256)throw damaged();
  return bytes;
}

/** Keep an original once, and prove by reading it back that it unpacks to exactly this recording. */
export async function saveOriginalRecording(bucket:any,path:string,bytes:Buffer):Promise<OriginalRecording> {
  if(!bytes.length||bytes.length>MAX_ORIGINAL_BYTES)throw new HttpsError('invalid-argument','Expected a recording of 1 byte to 32 MiB.');
  const missing=(error:any)=>{if(Number(error?.code)!==404)throw error;return null;};
  // The same recording may have been kept before originals were compressed. That copy stays the only one.
  if(await bucket.file(path).getMetadata().catch(missing))return saveNativeArtifact(bucket,path,bytes,'application/octet-stream');
  const sha256=digest(bytes),file=bucket.file(path+'.gz');
  // No Content-Encoding: Storage would unpack such an object by itself.
  try{await file.save(await pack(bytes),{resumable:false,preconditionOpts:{ifGenerationMatch:0},
    metadata:{contentType:'application/gzip',cacheControl:'private, no-store',metadata:{sha256}}});}
  catch(error:any){if(Number(error?.code)!==412)throw error;}
  const [{generation}]=await file.getMetadata();
  if(!/^\d+$/.test(String(generation)))throw damaged();
  const [stored]=await bucket.file(path+'.gz',{generation}).download();
  const original:OriginalRecording={path:path+'.gz',sha256,bytes:bytes.length,generation:String(generation),
    compression:'gzip',storedSha256:digest(stored),storedBytes:stored.length};
  await unpacked(stored,original);
  return original;
}

/** The recording itself, from either stored form. */
export async function readOriginalRecording(bucket:any,original:OriginalRecording):Promise<Buffer> {
  if(original.compression===undefined)return readImmutable(bucket,original,MAX_ORIGINAL_BYTES);
  if(!isOriginalAt(original,original.path.replace(/\.gz$/,''))||original.storedBytes!>MAX_STORED_BYTES||
    !Number.isSafeInteger(original.bytes)||original.bytes<1||original.bytes>MAX_ORIGINAL_BYTES)
    throw new HttpsError('failed-precondition','Native artifact exceeds publication limits.');
  const {path,generation,storedSha256,storedBytes}=original;
  return unpacked(await readRetainedArtifact(bucket,{path,generation,sha256:storedSha256,bytes:storedBytes}),original);
}
