import {useState} from 'react';
import type {LeagueRepository,MatchDetail} from '../domain/league';

export function BattleResultConfirmation({repository,data,game,onUpdated}:{
  repository:LeagueRepository;data:MatchDetail;game:MatchDetail['games'][number];onUpdated:()=>void;
}){
  const [winner,setWinner]=useState(''),[pending,setPending]=useState(false);
  const [notice,setNotice]=useState(''),[error,setError]=useState('');
  if(!data.viewer.isParticipant||game.result||game.resultDisputeOpen||
    !['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(data.match.status)||
    !['READY','AWAITING_CONFIRMATION'].includes(game.status)||
    (data.match.playOpensAt&&Date.now()<Date.parse(data.match.playOpensAt)))return null;

  const special=data.match.warmupMode==='SPECIAL';
  const claim=game.viewerSubmission;
  const currentClaim=claim&&['PENDING_CONFIRMATION','PENDING_ADMIN_REVIEW'].includes(claim.status);
  const confirmations=game.confirmationRequests??[];
  if(!special&&!currentClaim&&!confirmations.length)return null;

  const solo=data.match.format==='FFA';
  const teams=[...new Set(game.players.flatMap(p=>p.team==null?[]:[p.team]))];
  const options=solo?game.players.map(p=>({value:p.playerId,label:p.steamName})):
    teams.map(team=>({value:String(team),label:game.players.filter(p=>p.team===team).map(p=>p.steamName).join(' and ')}));
  const perform=async(action:()=>Promise<unknown>,message:string)=>{
    setPending(true);setError('');setNotice('');
    try{await action();setNotice(message);onUpdated();}
    catch(e){setError(e instanceof Error?e.message:'Could not save this result.');}
    finally{setPending(false);}
  };
  return <details className="draft-admin" open={confirmations.length>0||undefined}>
    <summary>{special?'Report a Special result':'Review reported results'}</summary>
    {currentClaim&&<p role="status">{claim.status==='PENDING_ADMIN_REVIEW'?
      'Your result is awaiting Emperor review.':'Your result is awaiting another participant’s confirmation.'}</p>}
    {special&&!currentClaim&&repository.submitGameResult&&<form onSubmit={event=>{
      event.preventDefault();
      if(!pending&&winner)void perform(()=>repository.submitGameResult!(data.match.matchId,game.gameId,
        solo?{winnerPlayerId:winner}:{winnerTeam:Number(winner)}),'Result sent to the Emperor for review.');
    }}>
      <label>Winner<select required value={winner} onChange={event=>setWinner(event.target.value)}>
        <option value="">Choose after playing</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
      </select></label>
      <button disabled={pending||!winner}>Report played result</button>
    </form>}
    {!special&&repository.confirmGameResult&&confirmations.map(row=>{
      const outcome=row.outcome;
      const winners=game.players.filter(p=>outcome?.winnerTeam!=null?p.team===outcome.winnerTeam:
        outcome?.winnerPlayerIds?.includes(p.playerId)||p.playerId===outcome?.winnerPlayerId);
      return <form key={row.submissionId} onSubmit={event=>{
        event.preventDefault();
        if(!pending&&winners.length)void perform(()=>repository.confirmGameResult!(data.match.matchId,game.gameId,row.submissionId),'Result confirmed.');
      }}>
        <p>{row.submittedBy.steamName} reported {winners.map(p=>p.steamName).join(' and ')||'an unresolved outcome'} as winner.</p>
        <label><input required type="checkbox"/> I independently verified the result.</label>
        <button disabled={pending||!winners.length}>Confirm result</button>
      </form>;
    })}
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
  </details>;
}
