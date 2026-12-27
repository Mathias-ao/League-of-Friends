import type {LeagueRepository} from '../domain/league';
import {unbrokenText} from '../domain/recognition';
import {HonourPicture} from './CourtArt';
import {useServerRead} from './useServerRead';

/** The owner's own recognition (design 14): The Last Standard and The Unbroken. Each reads on its own,
 * so one slow or failed read never hides the other; what is not decided is shown as Developing. */
export function RecognitionShelf({repository}:{repository:Pick<LeagueRepository,'myHighDistinctions'|'myUnbroken'>}){
  const standards=useServerRead(repository.myHighDistinctions?.bind(repository));
  const unbroken=useServerRead(repository.myUnbroken?.bind(repository));
  const standard=standards.value?.distinctions.find(item=>item.id==='AR2_HIGH_LAST_STANDARD')??standards.value?.distinctions[0];
  return <section className="recognition-shelf" aria-label="Recognition">
    <section aria-label="The Last Standard"><h3>The Last Standard</h3>
      {standards.error?<p role="alert">Unavailable. <button type="button" onClick={()=>void standards.retry()}>Retry</button></p>
        :!standards.value?<p role="status">Reading…</p>
        :<>{standard&&standard.grade>0&&<HonourPicture name={standard.name} rank={standard.grade} medal>{null}</HonourPicture>}<p>{standard&&standard.grade>0?`Grade ${standard.grade}: ${standard.victories} sole victories in the last stand.`
            :`${standard?.victories??0} sole victories so far.`}
          {standard?.nextGradeAt?` The next grade comes at ${standard.nextGradeAt}.`:''}</p>
          {standards.value.pendingBattles>0&&<p role="status">Developing: {standards.value.pendingBattles} Battle{standards.value.pendingBattles===1?'':'s'} not yet decided.</p>}</>}
    </section>
    <section aria-label="The Unbroken"><h3>The Unbroken</h3>
      {unbroken.error?<p role="alert">Unavailable. <button type="button" onClick={()=>void unbroken.retry()}>Retry</button></p>
        :!unbroken.value?<p role="status">Reading…</p>
        :<>{unbroken.value.current
            ?<p>{unbrokenText(unbroken.value.current,unbroken.value.required)}</p>
            :<p>No Games this Season yet.</p>}
          {unbroken.value.commemorations.filter(campaign=>!campaign.active).length>0&&<ul aria-label="Past Seasons">
            {unbroken.value.commemorations.filter(campaign=>!campaign.active).map(campaign=>
              <li key={campaign.seasonId}>{campaign.seasonId}: {unbrokenText(campaign,unbroken.value!.required)}</li>)}</ul>}</>}
    </section>
  </section>;
}
