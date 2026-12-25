import {createHash,randomUUID} from 'node:crypto';
import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {EVENT_PICTURES,EVENT_PICTURE_BYTES,isPictureKind,pictureHeight,type EventPictureKind} from '../../domain/eventTile.js';
import {writeAdminAudit} from '../../services/audit.js';

/** Width and height of a complete JPEG, or null. */
export function jpegSize(bytes:Buffer):{width:number;height:number}|null{
  if(bytes.length<4||bytes.readUInt16BE(0)!==0xffd8||bytes.readUInt16BE(bytes.length-2)!==0xffd9)return null;
  for(let at=2;at+9<bytes.length;){
    if(bytes[at]!==0xff)return null;
    const marker=bytes[at+1];
    if(marker===0xff){at++;continue;}
    // Start of frame; C4, C8 and CC are tables.
    if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker))return {height:bytes.readUInt16BE(at+5),width:bytes.readUInt16BE(at+7)};
    if(marker===0xda||marker===0xd9)return null;
    const length=bytes.readUInt16BE(at+2);
    if(length<2)return null;
    at+=2+length;
  }
  return null;
}
export function checkEventPicture(kind:EventPictureKind,data:unknown):Buffer{
  if(typeof data!=='string'||data.length>Math.ceil(EVENT_PICTURE_BYTES/3)*4+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))
    throw new HttpsError('invalid-argument','The picture is missing or too large.');
  const bytes=Buffer.from(data,'base64'),size=jpegSize(bytes),rule=EVENT_PICTURES[kind];
  if(bytes.length>EVENT_PICTURE_BYTES)throw new HttpsError('invalid-argument','The picture is missing or too large.');
  if(!size||size.width<rule.minWidth||size.width>rule.width||size.height!==pictureHeight(kind,size.width))
    throw new HttpsError('invalid-argument','The picture does not have the size of an Event '+rule.name.toLowerCase()+'.');
  return bytes;
}

/** Stores a picture the editor prepared. Storage stays closed to every client: the link carries its own token, and only
 * an announced Event sends it to players. */
export const adminUploadEventPicture=onCall<{kind:string;data:string}>({...callableOptions,memory:'512MiB'},async request=>{
  const actor=await requireAdmin(request),kind=request.data?.kind;
  if(!isPictureKind(kind))throw new HttpsError('invalid-argument','Choose the tile or the banner.');
  const bytes=checkEventPicture(kind,request.data.data),path=`eventArtwork/${kind}-${createHash('sha256').update(bytes).digest('hex')}.jpg`;
  const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  const bucket=getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),file=bucket.file(path),token=randomUUID();
  const code=(error:unknown)=>Number((error as {code?:unknown}).code);
  const link=async()=>{
    const metadata=await file.getMetadata().then(([row])=>row,error=>{if(code(error)!==404)throw error;return null;});
    return metadata&&String(metadata.metadata?.firebaseStorageDownloadTokens??'').split(',')[0];
  };
  // The same picture again keeps its link: another Event may use it.
  let stored=await link(),created=false;
  if(stored===null){
    try{await file.save(bytes,{resumable:false,preconditionOpts:{ifGenerationMatch:0},
      metadata:{contentType:'image/jpeg',cacheControl:'public, max-age=31536000, immutable',metadata:{firebaseStorageDownloadTokens:token}}});stored=token;created=true;}
    catch(error){if(code(error)!==412)throw error;stored=await link();}
  }
  if(!stored)throw new HttpsError('failed-precondition','The stored picture has no link. Upload a changed version.');
  if(created)await db.runTransaction(async tx=>writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'EVENT_PICTURE_UPLOADED',
    targetType:'EVENT_PICTURE',targetId:path.slice('eventArtwork/'.length),after:{kind,bytes:bytes.length}}));
  return {url:`https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${stored}`};
});
