import {useState} from 'react';
import {EVENT_ARTWORK,EVENT_TILE_ICONS,isEventArtwork} from '../../../functions/src/domain/eventTile';
import {TileFace,tileIcons} from './EventGallery';
import '../season-campaign.css';

export interface TileValues {artworkUrl:string|null;tileIcon:string|null;teaser:string}
export const validTile=(tile:TileValues)=>tile.artworkUrl===null||isEventArtwork(tile.artworkUrl);
const own='LINK';

/** How the Event looks in the Season's timeline: its picture, its icon, and what players may glimpse before it is announced. */
export function EventTileEditor({title,tile,onChange}:{title:string;tile:TileValues;onChange:(tile:TileValues)=>void}){
  const bundled=EVENT_ARTWORK.some(picture=>picture.path===tile.artworkUrl);
  const [linked,setLinked]=useState(tile.artworkUrl!==null&&!bundled);
  const shown=validTile(tile)?tile.artworkUrl:null;
  return <fieldset className="tile-editor"><legend>Timeline tile</legend>
    <div className="tile-editor-preview event-tile" aria-hidden="true"><span className="event-tile-frame"><TileFace art={shown} icon={tile.tileIcon??'swords'}/></span><span className="event-tile-name"><strong>{title||'Event title'}</strong></span></div>
    <div className="tile-editor-choices">
      <label>Picture<select value={linked?own:tile.artworkUrl??''} onChange={event=>{
        const value=event.target.value;setLinked(value===own);onChange({...tile,artworkUrl:value===own?'':value||null});}}>
        <option value="">No picture, only the icon</option>{EVENT_ARTWORK.map(picture=><option key={picture.path} value={picture.path}>{picture.name}</option>)}<option value={own}>A picture from a link…</option></select></label>
      {linked&&<label>Link to the picture<input type="url" required placeholder="https://" maxLength={2000} value={tile.artworkUrl??''} onChange={event=>onChange({...tile,artworkUrl:event.target.value.trim()})}/>
        <small className="admin-help">The tile is square and shows the middle of the picture.</small></label>}
      <div role="radiogroup" aria-label="Icon" className="tile-icons">{EVENT_TILE_ICONS.map(icon=>{
        const Icon=tileIcons[icon];
        return <button type="button" role="radio" key={icon} aria-checked={tile.tileIcon===icon} aria-label={icon} title={icon} onClick={()=>onChange({...tile,tileIcon:tile.tileIcon===icon?null:icon})}><Icon size={20} aria-hidden="true"/></button>;
      })}</div>
      <label>While it is a draft, players see<select value={tile.teaser} onChange={event=>onChange({...tile,teaser:event.target.value})}>
        <option value="HIDDEN">A question mark</option><option value="ICON">The icon</option><option value="TITLE">The icon and the title</option></select></label>
    </div>
  </fieldset>;
}
