import {bannerIndex} from '../domain/bannerColour';
import {useEffect,useId,useRef,type ReactNode} from 'react';
import {Shield,Swords,X} from 'lucide-react';
import {Avatar} from './Primitives';
import {leadingRecording} from '../domain/recordingState';
import {Player,officialWinners,type MatchRecord,type PlayerRecord} from '../domain/league';

export function RoundTableBanner({player}:{player:PlayerRecord}){
  const color=bannerIndex(player.playerId);
  return <span className="round-table-banner" data-color={color} aria-hidden="true">
    <Shield size={42} strokeWidth={1.2}/><Avatar player={player}/>
  </span>;
}

const underReview=(match:MatchRecord)=>match.status!=='COMPLETED'&&(match.status==='DISPUTED'||['AWAITING_REVIEW','NAMES_NEED_REVIEW'].includes(leadingRecording(match)?.state??''));
export function RoundTableSeats({players,viewerId,disabled,openPlayer,openMatch,matches,open,reserved,relation}:{
  /** An agreed line also leads to its Battle. The list below the table does the same by keyboard. */ openMatch?:(matchId:string)=>void;
  /** Where the viewer and this player stand: a word beside the seat. */ relation?:(playerId:string)=>{word:string;act?:'CHALLENGE'|'ANSWER'}|null;
  players:PlayerRecord[];viewerId:string;disabled:boolean;matches:MatchRecord[];open:boolean;reserved:boolean;
  openPlayer:(player:PlayerRecord,trigger:HTMLButtonElement)=>void
}){
  const seats=players.map((player,i)=>{
    const angle=i*2*Math.PI/players.length+(players.length===2?Math.PI/2:0);
    const games=matches.filter(m=>m.participants.some(p=>p.playerId===player.playerId));
    const locked=games.some(m=>m.status!=='COMPLETED')||(!games.length&&player.playerId===viewerId&&reserved);
    const status=games.some(underReview)?'In review':locked?'Locked in':games.length?'Done':open?'Open':'Closed';
    const own=player.playerId===viewerId?null:relation?.(player.playerId)??null;
    return {player,status:own?.word??status,act:own?.act,x:50+40*Math.sin(angle),y:50-40*Math.cos(angle)};
  });
  return <div className="table-scroll">
    <div className="table-orbit" style={{width:'min(100%,'+Math.max(Math.min(450,280+players.length*21),players.length*40)+'px)',minWidth:'min(100%,246px)'}}>
      <div className="table-oak"><Swords aria-hidden="true"/></div>
      <svg className="table-bonds" viewBox="0 0 100 100" aria-hidden="true">
        {matches.map(m=>{
          const group=seats.filter(s=>m.participants.some(p=>p.playerId===s.player.playerId));
          if(group.length<2)return null;
          const [a,b]=group,pair=group.length===2,done=!!officialWinners(m),review=underReview(m);
          const via={x:50+(a.y-b.y)*.35,y:50+(b.x-a.x)*.35},line=`M${a.x} ${a.y} Q${via.x} ${via.y} ${b.x} ${b.y}`;
          // The mark sits on the line itself, halfway between the two shields.
          const at=pair?{x:(a.x+2*via.x+b.x)/4,y:(a.y+2*via.y+b.y)/4}:{x:50+(a.x-50)*.65,y:50+(a.y-50)*.65};
          return <g key={m.matchId} data-done={m.status==='COMPLETED'} data-review={review||undefined}>{pair?<path className="bond" d={line}/>:
            <polygon points={group.map(s=>s.x+','+s.y).join(' ')}/>}
            {(done||review)&&<g className="bond-mark" transform={`translate(${at.x} ${at.y})`}><circle r="2.7"/>{done?<path d="M-1.3 .1 -.35 1.1 1.4 -1"/>:<path d="M0 -1.4V.3M0 1.3v.1"/>}</g>}
            {pair&&openMatch&&<path className="bond-reach" d={line} onClick={()=>openMatch(m.matchId)}/>}</g>;
        })}
      </svg>
      <ul className="round-table-seats" aria-label="Round Table seats">
        {seats.map(({player,x,y,status,act})=>{
          const name=new Player(player).name;
          const label=<><RoundTableBanner player={player}/><strong title={name}>{player.playerId===viewerId?'You':name}</strong><small>{status}</small></>;
          return <li key={player.playerId} style={{left:x+'%',top:y+'%'}} data-state={status} data-act={act}>
            <button type="button" className="round-table-seat" disabled={disabled} aria-haspopup="dialog" aria-label={act==='CHALLENGE'?`Challenge ${name}`:`Open player card for ${name}`} aria-description={status}
                onClick={event=>openPlayer(player,event.currentTarget)}>{label}</button>
          </li>;
        })}
      </ul>
    </div>
  </div>;
}

export function RoundTableDialog({title,children,onClose,returnFocus,council=false}:{council?:boolean;title:string;children:ReactNode;onClose:()=>void;returnFocus:()=>void}){
  const ref=useRef<HTMLDialogElement>(null),id=useId();
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>{dialog.close();returnFocus();};
  },[returnFocus]);
  return <dialog ref={ref} className={council?"round-table-dialog event-council":"round-table-dialog"} aria-labelledby={id}
    onCancel={event=>{event.stopPropagation();event.preventDefault();onClose();}}
    onClick={event=>{
      if(event.target!==event.currentTarget)return;
      // A letter or a seat beside the open card opens with this same click.
      event.currentTarget.close();
      const below=document.elementFromPoint?.(event.clientX,event.clientY)?.closest<HTMLElement>('.round-table-correspondence button,.round-table-seat');
      onClose();below?.click();
    }}>
    <div className="round-table-dialog-body">
      <header>
        <h4 id={id}>{title}</h4>
        <button type="button" className="icon-button" aria-label={council?"Close Council":"Close Round Table card"} onClick={onClose}><X size={20}/></button>
      </header>
      {children}
    </div>
  </dialog>;
}
