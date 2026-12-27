import {useState,type ReactNode} from 'react';
import {Medal,ScrollText} from 'lucide-react';
import {Player,type AchievementSummary,type LeagueRecordSummary,type LeagueRepository,type LeagueSnapshot,type PlayerChronicleResponse,type PlayerProfile} from '../domain/league';
import {earnedIn,familyOf} from '../domain/recognition';
import {formatRecord} from '../domain/statistics';
import {HonourPicture} from './CourtArt';

const LIMIT=3;
const date=(value:string|number)=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(value));
const recordLabel=({name,code}:LeagueRecordSummary)=>name??code.toLowerCase().split('_').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ');

const recordValue=(record:LeagueRecordSummary)=>record.value==null?'Held':formatRecord(record.value,record.unit);

/** Oldest first, so the collection reads as a history. An undated award follows the dated ones. */
const dated=(awards:AchievementSummary[])=>[...awards].sort((a,b)=>
  (a.firstAwardedAt??'9999').localeCompare(b.firstAwardedAt??'9999')||a.awardId.localeCompare(b.awardId));

type Remembrance=NonNullable<PlayerChronicleResponse['unbroken']>;
type Season=LeagueSnapshot['season'];

function UnbrokenRemembrance({read,season}:{read:Remembrance;season?:Season}){
  if(read.version!=='AOF_UNBROKEN_REMEMBRANCE_V1'||(read.state!=='PENDING'&&read.state!=='AVAILABLE'))return null;
  if(!read.remembrances.length&&read.state==='AVAILABLE')return null;
  return <section className="chronicle-honours personal-leaf-remembrance" aria-label="The Unbroken remembrance">
    <div className="chronicle-section-heading"><ScrollText size={18} aria-hidden="true"/><h3>The Unbroken</h3></div>
    {read.remembrances.length>0&&<ol>{read.remembrances.map(campaign=>{
      const state=campaign.status==='ENDED_BY_DEFEAT'?'before a defeat':
        campaign.status==='CONCLUDED_UNDEFEATED'?'as the Season concluded':
          campaign.status==='DEVELOPING'?'so far':null;
      const text=state&&campaign.streak!==null&&Number.isSafeInteger(campaign.streak)&&campaign.streak>0?
        'Unbroken for '+campaign.streak+' Games '+state+'.':'The verified streak is pending.';
      return <li key={campaign.id}><span className="personal-leaf-seal" aria-hidden="true"/><div>
        <strong>{season?.seasonId===campaign.seasonId?season.name:campaign.seasonId}</strong>
        <p>{text}</p>
      </div></li>;
    })}</ol>}
    {read.state==='PENDING'&&<p className="chronicle-reserved-copy" role="status">Campaign history is pending.</p>}
  </section>;
}

export function PersonalLeaf({repository,profile,freshAwards,inscription,recognition,remembrance,season}:{
  repository:LeagueRepository;profile:PlayerProfile;freshAwards:Set<string>;
  recognition?:ReactNode;
  remembrance?:Remembrance;season?:Season;
  inscription?:{openingPassage:string;inscribedAtMs:number}|null;
}){
  const held=profile.lifetime?.recordsHeld??[];
  const [chosen,setChosen]=useState(()=>(profile.chronicleShowcase?.selectedRecords??[]).map(record=>record.code));
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  // Only a record still held can be shown; a corrected or lost record leaves the leaf by itself.
  const shown=chosen.flatMap(code=>held.find(record=>record.code===code)??[]).slice(0,LIMIT);
  const canChoose=Boolean(repository.setShowcasedRecords&&profile.chronicleShowcase);
  const save=async(codes:string[],said:string)=>{
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      const result=await repository.setShowcasedRecords!(codes);
      setChosen(result.codes);setNotice(said);
    }catch(reason){setError(reason instanceof Error?reason.message:'Your choice could not be saved.');}
    finally{setBusy(false);}
  };
  const shownCodes=shown.map(record=>record.code);
  const awards=dated(profile.achievementCollection??profile.achievements);
  return <section className="chronicle-self-page" aria-label="Personal Chronicle page">
    <header className="chronicle-title chronicle-self-title">
      {/* The shared initials portrait, written here so the book keeps free of image imports. */}
      <div className="personal-leaf-portrait"><span className="avatar large" aria-hidden="true">{new Player(profile.player).initials}</span></div>
      <span className="eyebrow">PERSONAL LEAF</span>
      <h2>{profile.player.steamName}</h2>
    </header>
    {inscription&&<section className="chronicle-first-inscription" aria-label="The First Inscription">
      <span className="eyebrow">THE FIRST INSCRIPTION · {date(inscription.inscribedAtMs).toUpperCase()}</span>
      <blockquote><p>{inscription.openingPassage}</p></blockquote>
    </section>}
    <div className="chronicle-self-grid">
      <section className="chronicle-honours">
        <div className="chronicle-section-heading"><Medal size={18}/><div><span className="eyebrow">DISTINCTIONS &amp; HONOURS</span><h3>Honours entered in the book</h3></div></div>
        {awards.length?<ol>{awards.map(award=><li key={award.awardId}>
          <span className="personal-leaf-stamp" aria-hidden="true"><HonourPicture name={award.rank?familyOf(award.name):award.name} rank={award.rank}><i className="personal-leaf-seal"/></HonourPicture></span>
          <div><strong>{award.name}{award.battles&&award.battles.length>1?` ×${award.battles.length}`:''}</strong>{freshAwards.has(award.awardId)&&<span className="chronicle-new-honour">NEW</span>}
            {award.description&&<p>{award.description}</p>}
            {award.battles?.length?<p>{earnedIn(award.battles)}</p>:null}
            {award.firstAwardedAt&&<time dateTime={award.firstAwardedAt}>Entered {date(award.firstAwardedAt)}</time>}</div>
        </li>)}</ol>:<p className="chronicle-reserved-copy">No honour has yet been entered on this leaf.</p>}
      </section>
      <section className="chronicle-selected-records" aria-busy={busy}>
        <div className="chronicle-section-heading"><ScrollText size={18}/><div><span className="eyebrow">SELECTED RECORDS</span><h3>Marks worth keeping close</h3></div></div>
        {shown.length?<ol className="personal-leaf-shown">{shown.map(record=><li key={record.code}><strong>{recordLabel(record)}</strong><span>{recordValue(record)}</span></li>)}</ol>
          :<p className="chronicle-reserved-copy">No record has been chosen for this leaf.</p>}
        {held.length?<>
          <h4 className="personal-leaf-ledger-title">Records you presently hold</h4>
          <p className="personal-leaf-note">Only you see this list.{canChoose?' Choose up to three to keep on your leaf.':''}</p>
          <ul className="personal-leaf-ledger">{held.map(record=>{
            const on=shownCodes.includes(record.code),label=recordLabel(record);
            return <li key={record.code}><span>{label} · {recordValue(record)}</span>
              {canChoose&&<button type="button" aria-pressed={on} aria-label={`${on?'Remove':'Keep'} ${label} ${on?'from':'on'} your leaf`}
                aria-disabled={busy||(!on&&shown.length>=LIMIT)}
                onClick={()=>{
                  if(!on&&shown.length>=LIMIT){setNotice('Three records are already chosen. Remove one first.');return;}
                  void save(on?shownCodes.filter(code=>code!==record.code):[...shownCodes,record.code],
                    on?`${label} removed from your leaf.`:`${label} kept on your leaf.`);
                }}>{on?'Remove':'Keep on leaf'}</button>}
            </li>;
          })}</ul>
        </>:<p className="personal-leaf-note">You hold no league record at present.</p>}
        <p className="personal-leaf-note" role="status">{notice}</p>
        {error&&<p className="personal-leaf-error" role="alert">{error}</p>}
      </section>
    </div>
    {remembrance&&<UnbrokenRemembrance read={remembrance} season={season}/>}
    {recognition}
  </section>;
}
