import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Scale,X,type LucideIcon} from 'lucide-react';
import {addSeen,announcementsSeenKey,readSeen,type Announcement} from '../domain/announcements';
import type {ViewProps} from './App';
import {TrophyCup} from './CourtArt';
import './Announcements.css';

/** What a button does. Without `run` it only closes. A promise is an answer: the window stays until it is `true`. */
export interface AnnouncementAction {label:string;run?:()=>void|Promise<boolean>}
/** `icon` stands on the cloth; an honour hangs there itself, as its `picture`. */
export interface AnnouncementText {icon?:LucideIcon;picture?:ReactNode;context:string;title:string;body:ReactNode;main:AnnouncementAction;other?:AnnouncementAction}
type Deeds=Pick<ViewProps,'openEvent'|'openMatch'>;

/** The words of each kind. A new kind of announcement is added here and in the server's `Facts`. */
export function announcementText(row:Announcement,{openEvent,openMatch}:Deeds):AnnouncementText{
  if(row.kind==='TROPHY'){
    const {matchId}=row;
    return {picture:<TrophyCup castle={row.trophy.startsWith('Fast Castle')}/>,context:'Imperial trophy',
      title:`The ${row.trophy} ${row.from?'changes hands':'is claimed'}`,
      body:<><p><strong>{row.holder}</strong> {row.from?<>has taken it from {row.from}.</>:'is the first to hold it.'}</p><p className="announcement-deed">{row.record}</p></>,
      main:{label:'Continue'},...(matchId?{other:{label:'See the Battle',run:()=>openMatch(matchId)}}:{})};
  }
  return {icon:Scale,context:row.title,title:'The Imperial Verdict is given',
    body:<p>The Event has concluded. Its standings and honours await you.</p>,
    main:{label:'Witness the Verdict',run:()=>openEvent(row.eventId,'roundoff')},other:{label:'Later'}};
}

/** The one place for the sound of a significant event. It comes near launch (13) and is silent until then. It must
 * respect a mute setting and the browser's autoplay rules; the Man of the Hour has none. */
function soundAnnouncement(_row:Announcement){}

/** The announcements of the page being entered, one at a time. `open`: the page is shown and nothing lies over it. */
export function Announcements({rows,playerId,open,openEvent,openMatch,text=announcementText}:Deeds&{
  rows:readonly Announcement[];playerId:string;open:boolean;text?:typeof announcementText;
}){
  const key=announcementsSeenKey(playerId);
  // Also kept here, so that a device without storage does not repeat them within a visit.
  const [closed,setClosed]=useState<string[]>([]);
  let stored:string|null=null;
  try{stored=window.localStorage.getItem(key);}catch{/* No storage: once per visit. */}
  const seen=new Set(readSeen(stored));
  const waiting=rows.filter(row=>!closed.includes(row.id)&&(row.stays||!seen.has(row.id)));
  const row=open?waiting[0]:undefined,passed=rows.filter(other=>closed.includes(other.id)).length;
  if(!row)return null;
  const queue=waiting.filter(item=>item.kind==='VERDICT');
  if(row.kind==='VERDICT'&&queue.length>1&&text===announcementText){
    // Leaving the window defers the entire list for this visit. Only the chosen Event is seen.
    const defer=()=>setClosed(ids=>[...ids,...queue.map(item=>item.id)]);
    const choose=(item:typeof row)=>{
      if(!item.stays)try{window.localStorage.setItem(key,addSeen(window.localStorage.getItem(key),item.id));}catch{/* Visit only. */}
      defer();
      openEvent(item.eventId,'roundoff');
    };
    return <AnnouncementWindow key="verdicts" row={row} place={[1,1]} onClose={defer} text={{
      icon:Scale,context:'Imperial Verdicts',title:'Choose an Event',
      body:<div className="verdict-choices">{queue.map(item=><button type="button" key={item.id} onClick={()=>choose(item)}>{item.title}</button>)}</div>,
      main:{label:'Later'}
    }}/>;
  }
  const close=()=>{
    if(!row.stays)try{window.localStorage.setItem(key,addSeen(window.localStorage.getItem(key),row.id));}catch{/* As above. */}
    setClosed(ids=>[...ids,row.id]);
  };
  return <AnnouncementWindow key={row.id} row={row} text={text(row,{openEvent,openMatch})} place={[passed+1,passed+waiting.length]} onClose={close}/>;
}

function AnnouncementWindow({row,text,place:[at,of],onClose}:{row:Announcement;text:AnnouncementText;place:[number,number];onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),id=useId();
  const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  useEffect(()=>{
    const dialog=ref.current!,previous=document.activeElement as HTMLElement|null;
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    // The heading, so that no answer is given by an Enter meant for the page.
    heading.current?.focus();
    soundAnnouncement(row);
    return ()=>{if(typeof dialog.close==='function'&&dialog.open)dialog.close();previous?.focus();};
  },[]);// eslint-disable-line react-hooks/exhaustive-deps
  const act=async({run}:AnnouncementAction)=>{
    const answer=run?.();
    if(!answer){onClose();return;}
    setBusy(true);setFailed(false);
    const done=await answer.catch(()=>false);
    setBusy(false);
    if(done)onClose();else setFailed(true);
  };
  const {icon:Icon,picture,main,other}=text;
  return createPortal(<dialog ref={ref} className="announcement" aria-labelledby={id+'t'} aria-describedby={id+'b'}
    onCancel={event=>{event.preventDefault();event.stopPropagation();if(!busy)onClose();}}>
    <div className="announcement-plate">
      <div className="announcement-cloth" aria-hidden="true">{picture??<span>{Icon&&<Icon size={40} strokeWidth={1.3}/>}</span>}</div>
      <div className="announcement-text">
        <small>{text.context}</small>
        <h2 ref={heading} id={id+'t'} tabIndex={-1}>{text.title}</h2>
        <div id={id+'b'}>{text.body}</div>
        {failed&&<p role="alert">Your answer did not arrive. Try again.</p>}
        <div className="announcement-actions">
          <button type="button" className="main" disabled={busy} onClick={()=>void act(main)}>{main.label}</button>
          {other&&<button type="button" disabled={busy} onClick={()=>void act(other)}>{other.label}</button>}
        </div>
        {of>1&&<p className="announcement-count">{at} of {of}</p>}
      </div>
      <button type="button" className="announcement-close" aria-label="Close announcement" disabled={busy} onClick={onClose}><X size={22}/></button>
    </div>
  </dialog>,document.body);
}
