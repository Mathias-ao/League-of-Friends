import {EVENT_PICTURES,EVENT_PICTURE_BYTES,EVENT_PICTURE_FILE_BYTES,EVENT_PICTURE_TOLERANCE,EVENT_PICTURE_TYPES,pictureHeight,type EventPictureKind} from '../../../functions/src/domain/eventTile';

/** How the original is cut and scaled, or why it cannot be used. Nothing is ever enlarged. */
export function picturePlan(kind:EventPictureKind,file:{type:string;size:number},width:number,height:number){
  const rule=EVENT_PICTURES[kind],[w,h]=rule.ratio,wanted=w/h,least=rule.minWidth+' × '+pictureHeight(kind,rule.minWidth);
  if(!(EVENT_PICTURE_TYPES as readonly string[]).includes(file.type))throw Error('Use a PNG, JPEG or WebP file.');
  if(file.size>EVENT_PICTURE_FILE_BYTES)throw Error('The file is larger than 20 MB.');
  if(Math.abs(width/height/wanted-1)>EVENT_PICTURE_TOLERANCE)throw Error(`The ${rule.name.toLowerCase()} must be ${w}:${h}. This picture is ${width} × ${height}.`);
  // The largest part with the exact proportions, from the middle.
  const cutWidth=Math.min(width,Math.floor(height*wanted)),cutHeight=Math.min(height,Math.round(cutWidth/wanted));
  if(cutWidth<rule.minWidth)throw Error(`The ${rule.name.toLowerCase()} needs at least ${least} pixels. This picture is ${width} × ${height}.`);
  const outWidth=Math.min(cutWidth,rule.width);
  return {x:Math.floor((width-cutWidth)/2),y:Math.floor((height-cutHeight)/2),cutWidth,cutHeight,width:outWidth,height:pictureHeight(kind,outWidth)};
}

/** A clean JPEG of the exact size: no metadata, no transparency, and small enough for every visitor. */
export async function preparePicture(kind:EventPictureKind,file:File):Promise<string>{
  const bitmap=await createImageBitmap(file).catch(()=>{throw Error('This file could not be read as a picture.');});
  try{
    const plan=picturePlan(kind,file,bitmap.width,bitmap.height),canvas=document.createElement('canvas'),context=canvas.getContext('2d');
    canvas.width=plan.width;canvas.height=plan.height;
    if(!context)throw Error('This browser cannot prepare pictures.');
    context.fillStyle='#1c1510';context.fillRect(0,0,plan.width,plan.height);context.imageSmoothingQuality='high';
    context.drawImage(bitmap,plan.x,plan.y,plan.cutWidth,plan.cutHeight,0,0,plan.width,plan.height);
    for(const quality of [.88,.78,.66]){
      const data=canvas.toDataURL('image/jpeg',quality).split(',')[1]??'';
      if(data.length*3/4<=EVENT_PICTURE_BYTES)return data;
    }
    throw Error('The picture has too much fine detail to store. Try a calmer one.');
  }finally{bitmap.close();}
}
