import {useEffect,useId,useRef,type ReactNode} from 'react';
import {Shield,X} from 'lucide-react';
import {Avatar} from './Primitives';
import {Player,type PlayerRecord} from '../domain/league';

export function RoundTableBanner({player}:{player:PlayerRecord}){
  let color=0;
  for(const character of player.playerId)color=(color+character.charCodeAt(0))%4;
  return <span className="round-table-banner" data-color={color} aria-hidden="true">
    <Shield size={42} strokeWidth={1.2}/><Avatar player={player}/>
  </span>;
}

export function RoundTableSeats({players,viewerId,disabled,openPlayer}:{players:PlayerRecord[];viewerId:string;disabled:boolean;openPlayer:(player:PlayerRecord,trigger:HTMLButtonElement)=>void}){
  return <ul className="round-table-seats" aria-label="Round Table seats">
    {players.map(player=>{
      const name=new Player(player).name;
      return <li key={player.playerId}>
        {player.playerId===viewerId
          ?<div className="round-table-seat"><RoundTableBanner player={player}/><strong>{name}</strong><small>Your seat</small></div>
          :<button type="button" className="round-table-seat" disabled={disabled} aria-haspopup="dialog" aria-label={`Open player card for ${name}`}
              onClick={event=>openPlayer(player,event.currentTarget)}><RoundTableBanner player={player}/><strong>{name}</strong></button>}
      </li>;
    })}
  </ul>;
}

export function RoundTableDialog({title,children,onClose,returnFocus}:{title:string;children:ReactNode;onClose:()=>void;returnFocus:()=>void}){
  const ref=useRef<HTMLDialogElement>(null),id=useId();
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>{dialog.close();returnFocus();};
  },[returnFocus]);
  return <dialog ref={ref} className="round-table-dialog" aria-labelledby={id}
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="round-table-dialog-body">
      <header>
        <h4 id={id}>{title}</h4>
        <button type="button" className="icon-button" aria-label="Close Round Table card" onClick={onClose}><X size={20}/></button>
      </header>
      {children}
    </div>
  </dialog>;
}
