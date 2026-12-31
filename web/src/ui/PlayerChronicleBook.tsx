import {PersonalLeaf} from './PersonalLeaf';
import {RecognitionShelf} from './RecognitionShelf';
import {mayReadRecognition} from '../domain/warRoomPresentation';
import {chapterHeadings,leafEpigraph} from '../domain/chronicleManuscript';
import {PrivateProgression} from './PrivateProgression';
import {PrivateChronicleInteractions} from './PrivateChronicleInteractions';
import {privateChronicleInteractionsEnabled,hostedPrivateChronicleEnabled} from '../domain/privateChronicleInteractions';
import {privateProgressionEnabled} from '../domain/privateProgression';
import {chronicleEntryKey,migrateChronicleSeen} from '../domain/chronicleReadHistory';
import {honoursSeenKey,HONOURS_VIEWED_EVENT,markHonoursViewed,reconcileHonourNotices} from '../domain/achievementNotices';
import {PrivatePersonalityHistory} from './PrivatePersonalityHistory';
import {PlayerLivingHistory} from './PlayerLivingHistory';
import {livingHistoryEnabled} from '../domain/livingHistory';
import {PrivateGameplayPreview} from './PrivateGameplayPreview';
import {gameplayCandidatesEnabled,gameplayPreviewEnabled} from '../domain/gameplayPreview';
import {privateHistoryEnabled} from '../domain/privateHistory';
import {useEffect,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react';
import {BookOpen,ScrollText,X} from 'lucide-react';
import type {
  LeagueRepository,LeagueSnapshot,PlayerChronicleBookEntry,PlayerChronicleBookPage,
  PlayerProfile,PlayerRecord,PlayerRelationshipSummary,PlayerChronicleResponse
} from '../domain/league';
import {canBrowseLeague,formatName} from '../domain/league';

interface PlayerChronicleBookProps {
  councilLeaf?:React.ReactNode;
  invitationBattles?:string[];
  repository:LeagueRepository;
  snapshot:LeagueSnapshot;
  sourceProfile:PlayerProfile;
  initialPagePlayerId:string;
  authUid?:string|null;
  onTurn?:(playerId:string)=>void;onClose:()=>void;
}

function compactDate(ms:number|null|undefined){
  if(ms==null||!Number.isFinite(ms))return 'Date pending';
  return new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'}).format(new Date(ms));
}

function monogram(name:string){
  const letters=[...name].filter(character=>/[\p{L}\p{N}]/u.test(character));
  return (letters.slice(0,2).join('')||'?').toUpperCase();
}

function hashValue(value:string){
  let result=2166136261;
  for(const character of value)result=Math.imul(result^character.codePointAt(0)!,16777619);
  return result>>>0;
}

function uniqueBookmarkTones(players:PlayerRecord[],ownerId:string){
  const result=new Map<string,{a:string;b:string}>(),used:number[]=[];
  const others=players.filter(player=>player.playerId!==ownerId).sort((a,b)=>a.playerId.localeCompare(b.playerId));
  const minDistance=Math.max(12,Math.min(34,280/Math.max(1,others.length)));
  const distance=(a:number,b:number)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
  for(const player of others){
    let hue=hashValue(player.playerId)%360,attempt=0;
    while(used.some(existing=>distance(existing,hue)<minDistance)&&attempt<32){hue=(hue+137.508)%360;attempt++;}
    used.push(hue);
    const saturation=24+(hashValue(player.playerId+':s')%8),lightness=33+(hashValue(player.playerId+':l')%5);
    result.set(player.playerId,{
      a:'hsl('+hue.toFixed(1)+' '+saturation+'% '+lightness+'%)',
      b:'hsl('+hue.toFixed(1)+' '+Math.min(38,saturation+4)+'% '+Math.max(18,lightness-14)+'%)',
    });
  }
  return result;
}

/** Track scalars do not establish another player's feelings, manners or intent.
 * Source-specific narration belongs to the accepted scene; author perspective
 * stays separately attributed and private. */
export function relationshipEpigraph(_relationship:PlayerRelationshipSummary|null){
  return 'These pages follow their recorded league encounters.';
}

type ChronicleFlavor='neutral'|'rivalry'|'hostility'|'bond'|'mixed';
type ChronicleMarker='origin'|'contest'|'support'|'common'|'diplomacy'|'fracture'|'crown'|'record';

function relationshipFlavor(relationship:PlayerRelationshipSummary|null):ChronicleFlavor{
  if(!relationship?.relationshipRulesConfigured)return 'neutral';
  const present:(Exclude<ChronicleFlavor,'neutral'|'mixed'>)[]=[];
  if(relationship.tracks.rivalry.stageId||relationship.tracks.rivalry.historicalPeakStageId)present.push('rivalry');
  if(relationship.tracks.hostility.stageId||relationship.tracks.hostility.historicalPeakStageId)present.push('hostility');
  if(relationship.tracks.bond.stageId||relationship.tracks.bond.historicalPeakStageId)present.push('bond');
  return present.length===1?present[0]:present.length>1?'mixed':'neutral';
}

function markerForEntry(entry:PlayerChronicleBookEntry):ChronicleMarker{
  const rubric=entry.rubric.toUpperCase();
  if(rubric.includes('FIRST'))return 'origin';
  if(rubric.includes('DUEL')||rubric.includes('CONTEST'))return 'contest';
  if(rubric.includes('SUPPORT')||rubric.includes('AID'))return 'support';
  if(rubric.includes('COMMON'))return 'common';
  if(rubric.includes('DIPLOMACY')||rubric.includes('DECLARATION'))return 'diplomacy';
  if(rubric.includes('WITHDRAWAL')||rubric.includes('OFFENSE')||rubric.includes('FRACTURE'))return 'fracture';
  if(rubric.includes('KING'))return 'crown';
  return 'record';
}

function ManuscriptSpine(){
  return <div className="chronicle-manuscript-spine" aria-hidden="true">
    <span className="chronicle-spine-cap cap-top"/>
    <svg className="chronicle-spine-pattern" width="58" height="100%" focusable="false">
      <defs>
        <pattern id="chronicle-spine-weave" width="58" height="76" patternUnits="userSpaceOnUse">
          <path className="spine-ink-line" d="M29 -8 C11 6 13 23 29 34 C45 45 47 62 29 84"/>
          <path className="spine-accent-line" d="M29 -8 C47 6 45 23 29 34 C13 45 11 62 29 84"/>
          <path className="spine-fine-line" d="M29 4 C22 11 22 19 29 26 C36 19 36 11 29 4 Z M29 42 C22 49 22 57 29 64 C36 57 36 49 29 42 Z"/>
          <circle className="spine-knot" cx="29" cy="34" r="3.2"/>
          <path className="spine-leaf" d="M20 16 C12 13 8 17 9 23 C14 22 19 20 23 17 M38 54 C46 51 50 55 49 61 C44 60 39 58 35 55"/>
        </pattern>
      </defs>
      <rect width="58" height="100%" fill="url(#chronicle-spine-weave)"/>
    </svg>
    <span className="chronicle-spine-cap cap-bottom"/>
  </div>;
}

function ChronicleSpineMarker({kind}:{kind:ChronicleMarker}){
  return <span className={`chronicle-spine-marker marker-${kind}`} aria-hidden="true">
    {kind==='contest'?<svg viewBox="0 0 32 32"><path d="M8 6l17 18M24 6L7 24M6 5l4 1-3 3zM26 5l-4 1 3 3zM5 26l5-1-4-4zM27 26l-5-1 4-4z"/></svg>
      :kind==='support'?<svg viewBox="0 0 32 32"><path d="M8 16c4-7 12-7 16 0-4 7-12 7-16 0zM12 16c2 3 6 3 8 0-2-3-6-3-8 0z"/></svg>
      :kind==='common'?<svg viewBox="0 0 32 32"><path d="M7 22l9-15 9 15H7zm5-2l4-7 4 7h-8z"/></svg>
      :kind==='diplomacy'?<svg viewBox="0 0 32 32"><path d="M10 26V6m1 2h13l-4 5 4 5H11"/></svg>
      :kind==='fracture'?<svg viewBox="0 0 32 32"><path d="M9 6l6 8-4 4 12 8M23 6l-6 8 4 4-12 8"/></svg>
      :kind==='crown'?<svg viewBox="0 0 32 32"><path d="M7 11l6 5 3-9 3 9 6-5-2 13H9L7 11zm3 16h12"/></svg>
      :kind==='origin'?<svg viewBox="0 0 32 32"><path d="M16 5l3 8 8 3-8 3-3 8-3-8-8-3 8-3 3-8z"/></svg>
      :<svg viewBox="0 0 32 32"><path d="M16 7l6 9-6 9-6-9 6-9z"/></svg>}
  </span>;
}

function battleLabel(entry:PlayerChronicleBookEntry,snapshot:LeagueSnapshot){
  const event=entry.eventId?snapshot.events.find(candidate=>candidate.eventId===entry.eventId):null;
  if(event?.title)return event.title;
  const match=snapshot.matches.find(candidate=>candidate.matchId===entry.battleId);
  return match?.format?`${formatName(match.format)} Battle`:'League Battle';
}

function RelationshipPage({owner,counterpart,page,official,snapshot,partial,freshEntryIds}:{
  owner:PlayerRecord;counterpart:PlayerRecord;page:PlayerChronicleBookPage|null;official:PlayerRelationshipSummary|null;
  snapshot:LeagueSnapshot;partial:boolean;freshEntryIds:Set<string>;
}){
  const entries=page?.entries??[];
  const flavor=relationshipFlavor(official);
  const headings=chapterHeadings(entries,eventId=>snapshot.events.find(event=>event.eventId===eventId)?.title);
  return <section className={`chronicle-relationship-page flavor-${flavor}`} aria-label={`Chronicle with ${counterpart.steamName}`}>
    <header className="chronicle-title">
      <span className="eyebrow">RELATIONSHIP CHRONICLE</span>
      <h2>{owner.steamName} <span>&amp;</span> {counterpart.steamName}</h2>
      {entries.length>0&&<p className="chronicle-epigraph">{leafEpigraph(entries)}</p>}
    </header>
    {entries.length?<div className="chronicle-manuscript">
      <ManuscriptSpine/>
      <ol className="chronicle-entries">{entries.map((entry,index)=>{
        const significance=entry.significance??'NOTEWORTHY';
        return <li className={`chronicle-entry significance-${significance.toLowerCase()}${freshEntryIds.has(chronicleEntryKey(entry))?' is-new':''}`} key={chronicleEntryKey(entry)}>
          {headings[index]&&<h3 className="chronicle-chapter">{headings[index]}</h3>}
          <div className="chronicle-entry-body">
            <ChronicleSpineMarker kind={markerForEntry(entry)}/>
            <article className="chronicle-entry-card">
              <h4 className={significance==='ORDINARY'?'chronicle-quiet-title':undefined}>{entry.title}</h4>
              {entry.paragraphs.map((paragraph,paragraphIndex)=><p key={paragraphIndex}>{paragraph}</p>)}
              {entry.resultStatus==='UNRESOLVED'&&<p className="chronicle-marginal-note">Battle result pending.</p>}
              {entry.chronologyStatus==='UNRESOLVED'&&<p className="chronicle-marginal-note">Historical order unresolved.</p>}
              <footer className="chronicle-entry-signature"><span>{battleLabel(entry,snapshot)}</span><time>{compactDate(entry.playedAtMs)}</time></footer>
            </article>
          </div>
        </li>;
      })}</ol>
    </div>:<div className="chronicle-empty-leaf"><BookOpen size={28}/><h3>This leaf remains unwritten</h3><p>An entry can appear here once a Battle you both fought in has been recorded and read.</p></div>}
    {partial&&<footer className="chronicle-coverage-note">Some Battles are not yet written into this Chronicle. Their absence here says nothing of what passed.</footer>}
  </section>;
}

export function PlayerChronicleBook({councilLeaf,invitationBattles,repository,snapshot,sourceProfile,initialPagePlayerId,onClose,onTurn,authUid}:PlayerChronicleBookProps){
  const dialogRef=useRef<HTMLDialogElement>(null);
  const ownerId=snapshot.viewer?.playerId??'';
  const access=useRef({snapshot,authUid});
  access.current={snapshot,authUid};
  const mayRead=()=>access.current.authUid===authUid&&mayReadRecognition(access.current.snapshot,repository,authUid,ownerId,import.meta.env);
  const ownerRead=<T,>(read:(()=>Promise<T>)|undefined)=>read?async()=>{
    if(!mayRead())throw Error('Access changed.');
    const result=await read.call(repository);
    if(!mayRead())throw Error('Access changed.');
    return result;
  }:undefined;
  const [ownerProfile,setOwnerProfile]=useState<PlayerProfile|null>(sourceProfile.player.playerId===ownerId?sourceProfile:null);
  const [chronicleState,setChronicleRead]=useState<{
    history:PlayerChronicleResponse;privateAccess?:{repository:LeagueRepository;uid:string};
  }|null>(null);
  const chronicleRead=chronicleState?.history.chronicle.ownerPlayerId===ownerId?chronicleState.history:null;
  const [selectedPlayerId,setSelectedPlayerId]=useState(initialPagePlayerId||ownerId);
  const [freshEntryIds,setFreshEntryIds]=useState<Set<string>>(()=>new Set());
  const [freshAwardIds,setFreshAwardIds]=useState<Set<string>>(()=>new Set());
  const [profileLoading,setProfileLoading]=useState(sourceProfile.player.playerId!==ownerId);
  const [chronicleLoading,setChronicleLoading]=useState(true);
  const [profileError,setProfileError]=useState('');
  const [chronicleError,setChronicleError]=useState('');

  const players=useMemo(()=>{
    const byId=new Map(snapshot.players.map(player=>[player.playerId,player]));
    if(snapshot.viewer)byId.set(snapshot.viewer.playerId,snapshot.viewer);
    if(ownerProfile?.player.playerId===ownerId)byId.set(ownerProfile.player.playerId,ownerProfile.player);
    if(!byId.has(sourceProfile.player.playerId))byId.set(sourceProfile.player.playerId,sourceProfile.player);
    for(const relationship of (ownerProfile?.player.playerId===ownerId?ownerProfile.relationships:[])??[])if(!byId.has(relationship.otherPlayer.playerId))byId.set(relationship.otherPlayer.playerId,relationship.otherPlayer);
    for(const page of chronicleRead?.chronicle.pages??[]){
      if(byId.has(page.counterpartPlayerId))continue;
      byId.set(page.counterpartPlayerId,{playerId:page.counterpartPlayerId,steamName:chronicleRead?.names[page.counterpartPlayerId]??'Unknown player'});
    }
    const owner=ownerId?byId.get(ownerId):null;
    const others=[...byId.values()].filter(player=>player.playerId!==ownerId).sort((left,right)=>left.steamName.localeCompare(right.steamName));
    return owner?[owner,...others]:others;
  },[snapshot.players,snapshot.viewer,sourceProfile.player,ownerProfile,chronicleRead,ownerId]);

  const bookmarkTones=useMemo(()=>uniqueBookmarkTones(players,ownerId),[players,ownerId]);

  useEffect(()=>{
    const dialog=dialogRef.current;
    if(!dialog)return;
    const previous=document.activeElement as HTMLElement|null;
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    return ()=>{if(typeof dialog.close==='function'&&dialog.open)dialog.close();else dialog.removeAttribute('open');previous?.focus();};
  },[]);

  useEffect(()=>{
    setSelectedPlayerId(initialPagePlayerId||ownerId);
  },[initialPagePlayerId,ownerId]);

  useEffect(()=>{
    if(!ownerId){setProfileError('The Chronicle needs a signed-in player.');setProfileLoading(false);return;}
    if(sourceProfile.player.playerId===ownerId){
      setOwnerProfile(sourceProfile);setProfileError('');setProfileLoading(false);return;
    }
    let active=true;
    setProfileLoading(true);setProfileError('');
    setOwnerProfile(null);
    repository.player(ownerId).then(profile=>{if(active){if(profile.player.playerId!==ownerId)throw new Error('Profile owner changed. Reopen your book.');setOwnerProfile(profile);}}).catch(reason=>{
      if(active)setProfileError(reason instanceof Error?reason.message:'The personal Chronicle leaf could not be read.');
    }).finally(()=>{if(active)setProfileLoading(false);});
    return ()=>{active=false;};
  },[repository,ownerId,sourceProfile]);

  useEffect(()=>{
    if(!ownerId){setChronicleError('The Chronicle needs a signed-in player.');setChronicleLoading(false);return;}
    const privateRead=privateHistoryEnabled(import.meta.env)&&repository.myPrivateChronicle;
    const read=privateRead||repository.playerChronicle;
    if(!read){setChronicleError('The Chronicle read surface is unavailable.');setChronicleLoading(false);return;}
    let active=true;
    setChronicleRead(null);setChronicleLoading(true);setChronicleError('');
    const privateSession=privateRead&&repository.mode==='live'&&authUid&&repository.currentAuthUid?.()===authUid?authUid:null;
    read.call(repository).then(history=>{
      if(!active||(privateSession&&repository.currentAuthUid?.()!==privateSession))return;
      if(history.chronicle.ownerPlayerId!==ownerId)throw new Error('Chronicle owner changed. Reopen your book.');
      const privateAccess=privateSession?
        {repository,uid:privateSession}:undefined;
      setChronicleRead({history,privateAccess});
    }).catch(reason=>{
      if(active)setChronicleError(reason instanceof Error?reason.message:'The relationship Chronicle could not be read.');
    }).finally(()=>{if(active)setChronicleLoading(false);});
    return ()=>{active=false;};
  },[repository,ownerId,authUid]);

  const [inscriptionLeaf,setInscriptionLeaf]=useState<{openingPassage:string;inscribedAtMs:number}|null>(null);
  useEffect(()=>{
    setInscriptionLeaf(null);
    if(!ownerId||!repository.firstInscription)return;
    let active=true;
    repository.firstInscription().then(state=>{if(active&&state?.declaration)setInscriptionLeaf(state.declaration);}).catch(()=>{});
    return ()=>{active=false;};
  },[repository,ownerId]);

  const selectedPlayer=players.find(player=>player.playerId===selectedPlayerId)??players[0]??null;
  const isSelf=selectedPlayer?.playerId===ownerId;
  const remembrance=isSelf&&canBrowseLeague(snapshot)&&authUid&&repository.currentAuthUid?.()===authUid&&
    chronicleState?.privateAccess?.repository===repository&&chronicleState.privateAccess.uid===authUid?
    chronicleRead?.unbroken:undefined;
  const page=!isSelf&&selectedPlayer?chronicleRead?.chronicle.pages.find(candidate=>candidate.counterpartPlayerId===selectedPlayer.playerId)??null:null;
  const official=!isSelf&&selectedPlayer&&ownerProfile
    ? ownerProfile.relationships?.find(relationship=>relationship.otherPlayer.playerId===selectedPlayer.playerId)??null
    : null;
  const entrySignature=page?.entries.map(entry=>[chronicleEntryKey(entry),entry.sceneRevision??'',entry.entryId].join(':')).join('|')??'';
  const ownerMismatch=ownerProfile?.player.playerId!==ownerId;
  const pageLoading=(!profileError&&ownerMismatch)||(isSelf?profileLoading:profileLoading||chronicleLoading);
  const pageError=isSelf?profileError:profileError||chronicleError;

  useEffect(()=>{
    if(!isSelf||ownerMismatch||profileLoading||!ownerProfile?.achievementCollection||typeof window==='undefined')return;
    const key=honoursSeenKey(ownerId),awards=ownerProfile.achievementCollection;
    try{
      const raw=window.localStorage.getItem(key);
      const reconciliation=reconcileHonourNotices(awards,raw);
      setFreshAwardIds(new Set(reconciliation.unseen.map(award=>award.awardId)));
      window.localStorage.setItem(key,markHonoursViewed(awards,raw));
      window.dispatchEvent(new window.Event(HONOURS_VIEWED_EVENT));
    }catch{setFreshAwardIds(new Set());}
  },[isSelf,ownerMismatch,profileLoading,ownerProfile,ownerId]);

  useEffect(()=>{
    if(!page||typeof window==='undefined'){setFreshEntryIds(new Set());return;}
    const key=`aof:chronicle-seen:${ownerId}:${page.counterpartPlayerId}`;
    try{
      const migration=migrateChronicleSeen(window.localStorage.getItem(key),page.entries,ownerId,page.counterpartPlayerId);
      window.localStorage.setItem(key,JSON.stringify(migration.storedIds));
      setFreshEntryIds(migration.fresh);
    }catch{setFreshEntryIds(new Set());}
  },[ownerId,page?.counterpartPlayerId,entrySignature]);

  const railRef=useRef<HTMLElement>(null);
  const moveAlongRail=(event:KeyboardEvent)=>{
    const bookmarks=[...railRef.current!.querySelectorAll<HTMLButtonElement>('.chronicle-bookmark')];
    const at=bookmarks.indexOf(event.target as HTMLButtonElement);
    const to=event.key==='ArrowRight'?at+1:event.key==='ArrowLeft'?at-1:event.key==='Home'?0:event.key==='End'?bookmarks.length-1:null;
    if(at<0||to===null)return;
    event.preventDefault();
    bookmarks[(to+bookmarks.length)%bookmarks.length].focus();
  };
  const toBookmarks=()=>{
    const active=railRef.current?.querySelector<HTMLButtonElement>('.chronicle-bookmark.active');
    active?.focus();active?.scrollIntoView?.({block:'nearest',inline:'center'});
  };

  return <dialog ref={dialogRef} className="relationship-chronicle-dialog" aria-labelledby="player-chronicle-title" onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <button type="button" className="chronicle-close" aria-label="Close Chronicle" onClick={onClose}><X size={23}/></button>
    <div className="chronicle-scroll-stage">
      <nav ref={railRef} onKeyDown={moveAlongRail} className="chronicle-bookmarks" aria-label="Chronicle pages">{players.map(player=>{
        const self=player.playerId===ownerId,active=player.playerId===selectedPlayer?.playerId;
        const tone=bookmarkTones.get(player.playerId);
        const style=!self&&tone?({'--bookmark-a':tone.a,'--bookmark-b':tone.b} as CSSProperties):undefined;
        return <button type="button" tabIndex={active?0:-1} aria-pressed={active} style={style} className={`chronicle-bookmark ${self?'bookmark-self':'bookmark-player'}${active?' active':''}`} onClick={()=>{setSelectedPlayerId(player.playerId);onTurn?.(player.playerId);}} title={self?'Open your personal Chronicle leaf':`Open your Chronicle with ${player.steamName}`} key={player.playerId}>
          <span className="bookmark-monogram" aria-hidden="true">{monogram(player.steamName)}</span>
          <span className="bookmark-player-name">{self?'My record':player.steamName}</span>
        </button>;
      })}</nav>
      <article className="chronicle-parchment">
        <div className="chronicle-seal" aria-hidden="true"><BookOpen size={24}/></div>
        <span className="chronicle-book-owner" id="player-chronicle-title">{(ownerProfile?.player.playerId===ownerId?ownerProfile.player.steamName:snapshot.viewer?.steamName)??'Player'}'s Chronicle</span>
        {pageLoading?<div className="chronicle-loading" role="status"><BookOpen size={30}/><p>Opening the record…</p></div>
          :pageError?<div className="chronicle-loading" role="alert"><p>{pageError}</p></div>
          :ownerProfile&&selectedPlayer?(isSelf
            ?<><PersonalLeaf key={ownerId} repository={repository} profile={ownerProfile} freshAwards={freshAwardIds} inscription={inscriptionLeaf} remembrance={remembrance} season={snapshot.season}
              recognition={mayRead()&&<RecognitionShelf key={authUid} repository={{
                myHighDistinctions:ownerRead(repository.myHighDistinctions),myUnbroken:ownerRead(repository.myUnbroken),
              }}/>}/>{authUid&&repository.currentAuthUid?.()===authUid&&canBrowseLeague(snapshot)&&snapshot.membership==='ACTIVE'&&councilLeaf}{privateProgressionEnabled(import.meta.env)&&<PrivateProgression repository={repository} ownerId={ownerId}/>}{livingHistoryEnabled(import.meta.env)?<PlayerLivingHistory book emperor={ownerId===snapshot.emperor?.playerId} repository={repository} ownerId={ownerId}/>:privateHistoryEnabled(import.meta.env)&&<PrivatePersonalityHistory repository={repository} ownerId={ownerId}/>}{privateChronicleInteractionsEnabled(import.meta.env)&&<PrivateChronicleInteractions invitationBattles={invitationBattles} repository={repository} ownerId={ownerId}
              hosted={hostedPrivateChronicleEnabled(import.meta.env)}
              counterpartNames={Object.fromEntries(players.map(p=>[p.playerId,p.steamName]))}/>}{(gameplayCandidatesEnabled(import.meta.env)||gameplayPreviewEnabled(import.meta.env))&&<PrivateGameplayPreview repository={repository} sourceCandidates={gameplayCandidatesEnabled(import.meta.env)} ownerId={ownerId}/>}</>
            :<RelationshipPage owner={ownerProfile.player} counterpart={selectedPlayer} page={page} official={official} snapshot={snapshot} partial={chronicleRead?.status==='PARTIAL'} freshEntryIds={freshEntryIds}/>)
          :<div className="chronicle-loading"><p>The Chronicle has no page to show.</p></div>}
        {!pageLoading&&!pageError&&<button type="button" className="chronicle-return" onClick={toBookmarks}>Return to the bookmarks</button>}
      </article>
    </div>
  </dialog>;
}
