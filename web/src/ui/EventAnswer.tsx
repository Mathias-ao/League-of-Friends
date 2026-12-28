import {formatName,type MatchRecord} from '../domain/league';
import {BattleOverlay} from './BattleOverlay';
import {DateLabel} from './Primitives';

/** The ceremonial name of a deed with its plain word beside it. */
export const deeds={REGISTER:'Raise Banner · Register',CHECK_IN:'Draw Steel · Check in'} as const;
export const answered=(title:string,value:'YES'|'NO',withdrawn:boolean)=>value==='YES'?`Your banner is raised for ${title}.`:withdrawn?`You withdrew from ${title}.`:`You declined ${title}.`;

/** Giving back a place names the Event and says what follows from it, as the server applies it: an agreed Warmup is not touched. */
export function WithdrawDialog({event,warmups,checkedIn,viewerId,busy,onClose,onWithdraw}:{event:{title:string;signupDeadlineAt?:string|null};warmups:MatchRecord[];checkedIn:boolean;viewerId?:string;busy:boolean;onClose:()=>void;onWithdraw:()=>void}){
  const agreed=warmups.filter(match=>['READY','ACTIVE','SCHEDULED'].includes(match.status));
  return <BattleOverlay title={'Withdraw from '+event.title+'?'} onClose={onClose}>
    <p>You give up your place{checkedIn?' and your check-in':''}. It goes to the first on the waiting list, if there is one.</p>
    {agreed.map(match=><p key={match.matchId}>Your agreed Warmup against {match.participants.filter(player=>player.playerId!==viewerId).map(player=>player.steamName).join(', ')||formatName(match.format)} stands and can still be played.</p>)}
    {event.signupDeadlineAt&&<p>You can register again until <DateLabel value={event.signupDeadlineAt}/>, if there is room.</p>}
    <div className="actions"><button type="button" className="primary" onClick={onClose}>Keep my place</button>
      <button type="button" className="text-button" disabled={busy} onClick={onWithdraw}>Withdraw</button></div>
  </BattleOverlay>;
}
