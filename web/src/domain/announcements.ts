import type {Announcement} from '../../../functions/src/services/announcements';
export type {Announcement};

/** Which announcements this device has shown to this player. */
export const announcementsSeenKey=(playerId:string)=>'aof:announcements-seen:v1:'+encodeURIComponent(playerId);
export function readSeen(raw:string|null):string[]{
  try{
    const seen:unknown=JSON.parse(raw??'[]');
    return Array.isArray(seen)?seen.filter(id=>typeof id==='string'):[];
  }catch{return [];}
}
/** The latest 300 are plenty: the server stops sending news after two weeks. */
export const addSeen=(raw:string|null,id:string)=>JSON.stringify([...readSeen(raw).filter(known=>known!==id),id].slice(-300));
