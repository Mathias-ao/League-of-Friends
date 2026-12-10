import type {PlayerChronicleBookEntry} from './league';

/** Composition devices for the manuscript (design 11a §2.3). Everything here derives from the visible
 * entries alone: no standing, score or hidden progression selects wording or ornament. */
export function leafEpigraph(entries:PlayerChronicleBookEntry[]):string{
  const opposed=entries.filter(entry=>entry.alignment==='OPPOSED').length;
  const together=entries.filter(entry=>entry.alignment==='TOGETHER').length;
  if(!entries.length)return 'No account has yet been written upon this leaf.';
  if(entries.length>=12)return 'Many campaigns lie between the first account and the present.';
  if(opposed&&together)return 'Their history has not been confined to opposition.';
  if(opposed>=3)return 'A familiar name upon the opposing banner.';
  if(entries.length<=2)return 'Here begins a history as yet little written.';
  return 'These pages follow their recorded league encounters.';
}

/** A chapter opens where the Event, or otherwise the month, changes. */
export function chapterHeadings(entries:PlayerChronicleBookEntry[],eventTitle:(eventId:string)=>string|undefined):(string|null)[]{
  let previous:string|null=null;
  return entries.map(entry=>{
    const title=entry.eventId?eventTitle(entry.eventId):undefined;
    const heading=entry.chronologyStatus==='UNRESOLVED'||entry.playedAtMs==null?'Of uncertain date'
      :title??new Intl.DateTimeFormat(undefined,{month:'long',year:'numeric'}).format(new Date(entry.playedAtMs));
    if(heading===previous)return null;
    previous=heading;
    return heading;
  });
}
