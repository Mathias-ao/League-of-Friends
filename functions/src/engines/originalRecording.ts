/** An original recording in Storage. `sha256` and `bytes` always describe the recording itself, unpacked: they are its
 * identity. Originals are stored as a plain .gz object since 25 December 2026; `stored…` then describes that object.
 * Earlier originals have none of the last three fields and stay as they are. */
export interface OriginalRecording {
  path:string;sha256:string;bytes:number;generation:string;
  compression?:'gzip';storedSha256?:string;storedBytes?:number;
}

/** Whether this is the original stored for `path`, in either form. */
export function isOriginalAt(original:any,path:string):boolean {
  if(original?.compression===undefined)return original?.path===path;
  return original.compression==='gzip'&&original.path===path+'.gz'&&/^[a-f0-9]{64}$/.test(original.storedSha256??'')&&
    Number.isSafeInteger(original.storedBytes)&&original.storedBytes>0;
}
