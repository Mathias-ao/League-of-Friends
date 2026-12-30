import {useRef,useState} from 'react';
import {isMainEventMatch,type EventDetail,type LeagueRepository} from '../domain/league';

export function MainBattleRosterChange({data,repository,busy,onUpdated}:{data:EventDetail;repository:LeagueRepository;busy:boolean;onUpdated:()=>void}){
  const [battleId,setBattleId]=useState(''),[removePlayerId,setRemovePlayerId]=useState(''),[addPlayerId,setAddPlayerId]=useState('');
  const [reason,setReason]=useState(''),[unplayed,setUnplayed]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const request=useRef<{key:string;id:string}|null>(null),working=useRef(false);
  if(!repository.adjustMainEventBattle)return null;
  const mainBattles=data.matches.filter(isMainEventMatch);
  const available=mainBattles.filter(match=>match.status==='READY'&&!match.result);
  const battle=available.find(match=>match.matchId===battleId);
  const assigned=new Set(mainBattles.filter(match=>!['CANCELLED','VOID','SUPERSEDED'].includes(match.status))
    .flatMap(match=>match.participants.map(player=>player.playerId)));
  const latePlayers=data.signup.confirmed?.filter(player=>['LATE_ADDED','CHECKED_IN','NOT_CHECKED'].includes(player.attendanceStatus??'')&&!assigned.has(player.playerId))??[];
  if(!available.length||!latePlayers.length)return null;
  const resetReason=()=>{setReason('');setUnplayed(false);};
  const save=async()=>{
    if(!battle||!removePlayerId||!addPlayerId||!unplayed||reason.trim().length<8||working.current)return;
    const key=JSON.stringify([battleId,removePlayerId,addPlayerId,reason]);
    if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
    working.current=true;setSaving(true);setError('');
    try {await repository.adjustMainEventBattle!(data.event.eventId,{
      matchId:battleId,requestId:request.current.id,removePlayerId,addPlayerId,reason,confirmUnplayed:true,
    });resetReason();onUpdated();}
    catch(failure){setError(failure instanceof Error?failure.message:'The Battle roster was not changed.');}
    finally {working.current=false;setSaving(false);}
  };
  return <details className="admin-section"><summary>Replace an absent player in a Main Battle</summary>
    <p>Select the affected Battle. The other pairings stay in place.</p>
    <label>Main Battle<select value={battleId} onChange={event=>{setBattleId(event.target.value);setRemovePlayerId('');setAddPlayerId('');resetReason();}}>
      <option value="">Choose a Battle</option>{available.map(match=><option key={match.matchId} value={match.matchId}>{match.participants.map(player=>player.steamName).join(' · ')}</option>)}
    </select></label>
    {battle&&<><label>Absent player<select value={removePlayerId} onChange={event=>{setRemovePlayerId(event.target.value);resetReason();}}>
      <option value="">Choose a player</option>{battle.participants.map(player=><option key={player.playerId} value={player.playerId}>{player.steamName}</option>)}
    </select></label>
    <label>Confirmed late player<select value={addPlayerId} onChange={event=>{setAddPlayerId(event.target.value);resetReason();}}>
      <option value="">Choose a replacement</option>{latePlayers.map(player=><option key={player.playerId} value={player.playerId}>{player.steamName}</option>)}
    </select></label>
    <label>Reason<textarea maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
    <label><input type="checkbox" checked={unplayed} onChange={event=>setUnplayed(event.target.checked)}/>I confirmed that this Battle has not started, including offline play, and the replacement has agreed.</label>
    <button className="primary" type="button" disabled={busy||saving||!removePlayerId||!addPlayerId||!unplayed||reason.trim().length<8} onClick={()=>void save()}>{saving?'Saving replacement…':'Confirm replacement'}</button></>}
    {error&&<p role="alert">{error}</p>}
  </details>;
}
