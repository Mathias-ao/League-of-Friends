import {useRef,useState} from 'react';
import {Upload} from 'lucide-react';
import {EVENT_ARTWORK,EVENT_PICTURES,EVENT_PICTURE_TYPES,EVENT_TILE_ICONS,pictureHeight,type EventPictureKind} from '../../../functions/src/domain/eventTile';
import {preparePicture} from '../domain/eventPicture';
import {TileFace,tileIcons} from './EventGallery';
import '../season-campaign.css';

export interface TileValues {artworkUrl:string|null;bannerUrl:string|null;tileIcon:string|null;teaser:string}
export type PictureUpload=(kind:EventPictureKind,data:string)=>Promise<{url:string}>;
const OWN='OWN';
const hint:Record<EventPictureKind,string>={tile:'Keep the subject in the middle; it is also shown small.',
  banner:'Keep the subject on the right and at mid-height; the left side fades behind the text.'};

function PictureField({kind,value,onChange,upload,busy,prepare}:{kind:EventPictureKind;value:string|null;onChange:(value:string|null)=>void;upload?:PictureUpload;busy:boolean;prepare:typeof preparePicture}){
  const file=useRef<HTMLInputElement>(null),[state,setState]=useState<{working?:boolean;error?:string}>({});
  const rule=EVENT_PICTURES[kind],own=value!==null&&!EVENT_ARTWORK.some(picture=>picture.path===value);
  const take=async(chosen:File|undefined)=>{
    if(!chosen||!upload)return;
    setState({working:true});
    try{onChange((await upload(kind,await prepare(kind,chosen))).url);setState({});}
    catch(error){setState({error:error instanceof Error?error.message:'The picture could not be uploaded.'});}
  };
  return <div className="picture-field"><strong>{rule.name}</strong>
    <div className="picture-field-choice"><select aria-label={rule.name+' picture'} value={own?OWN:value??''} disabled={state.working} onChange={event=>{setState({});onChange(event.target.value===OWN?value:event.target.value||null);}}>
      <option value="">{kind==='tile'?'No picture, only the icon':'The same as the tile'}</option>{own&&<option value={OWN}>Your uploaded picture</option>}
      {EVENT_ARTWORK.map(picture=><option key={picture.path} value={picture.path}>{picture.name}</option>)}</select>
      {upload&&<><input ref={file} type="file" hidden accept={EVENT_PICTURE_TYPES.join(',')} aria-label={'Upload a '+rule.name.toLowerCase()} onChange={event=>{const chosen=event.target.files?.[0];event.target.value='';void take(chosen);}}/>
        <button type="button" disabled={busy||state.working} onClick={()=>file.current?.click()}><Upload size={16} aria-hidden="true"/> {state.working?'Uploading…':'Upload'}</button></>}</div>
    <small className="admin-help">{rule.ratio.join(':')} · best {rule.width} × {pictureHeight(kind,rule.width)} pixels, at least {rule.minWidth} × {pictureHeight(kind,rule.minWidth)} · PNG, JPEG or WebP. {hint[kind]}</small>
    {state.error&&<p className="admin-error" role="alert">{state.error}</p>}
  </div>;
}

/** How the Event looks to the players: its two pictures, its icon, and what they may glimpse before it is announced. */
export function EventTileEditor({title,tile,onChange,upload,busy=false,prepare=preparePicture}:{title:string;tile:TileValues;onChange:(change:(tile:TileValues)=>TileValues)=>void;upload?:PictureUpload;busy?:boolean;prepare?:typeof preparePicture}){
  const banner=tile.bannerUrl??tile.artworkUrl,set=(change:Partial<TileValues>)=>onChange(current=>({...current,...change}));
  return <fieldset className="tile-editor"><legend>Pictures and timeline tile</legend>
    <div className="tile-editor-preview event-tile" aria-hidden="true"><span className="event-tile-frame"><TileFace art={tile.artworkUrl} icon={tile.tileIcon??'swords'}/></span><span className="event-tile-name"><strong>{title||'Event title'}</strong></span></div>
    <div className="tile-editor-choices">
      <PictureField kind="tile" value={tile.artworkUrl} onChange={artworkUrl=>set({artworkUrl})} upload={upload} busy={busy} prepare={prepare}/>
      <PictureField kind="banner" value={tile.bannerUrl} onChange={bannerUrl=>set({bannerUrl})} upload={upload} busy={busy} prepare={prepare}/>
      {banner&&<div className="banner-preview" aria-hidden="true" style={{backgroundImage:`url(${JSON.stringify(banner)})`}}/>}
      <div role="radiogroup" aria-label="Icon" className="tile-icons">{EVENT_TILE_ICONS.map(icon=>{
        const Icon=tileIcons[icon];
        return <button type="button" role="radio" key={icon} aria-checked={tile.tileIcon===icon} aria-label={icon} title={icon} onClick={()=>set({tileIcon:tile.tileIcon===icon?null:icon})}><Icon size={20} aria-hidden="true"/></button>;
      })}</div>
      <label>While it is a draft, players see<select value={tile.teaser} onChange={event=>set({teaser:event.target.value})}>
        <option value="HIDDEN">A question mark</option><option value="ICON">The icon</option><option value="TITLE">The icon and the title</option></select></label>
    </div>
  </fieldset>;
}
