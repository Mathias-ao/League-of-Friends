import {createRoot} from 'react-dom/client';
import {App} from '../../src/ui/App';
import {PreviewLeagueRepository} from '../../src/data/PreviewLeagueRepository';
import '@fontsource/cinzel/500';
import '@fontsource/cinzel/600';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '../../src/styles.css';
import '../../src/aof-seal.css';
import '../../src/stone-shell.css';
import '../../src/stone-content.css';
import '../../src/league-entry.css';
import '../../src/first-inscription.css';
import '../../src/personal-leaf.css';
import '../../src/relationship-chronicle.css';
import '../../src/player-profile-refinement.css';
import '../../src/retainer.css';

/** Start the existing memory-only repository at the ceremony without an account or auth client. */
async function start(){
  const repository=new PreviewLeagueRepository({firstInscription:true});
  await repository.signIn();
  await repository.requestMembership('Retainer of the Silver March','','K7M4Q9');
  createRoot(document.getElementById('root')!).render(<App repository={repository}/>);
}
void start().catch(error=>{
  document.getElementById('root')!.textContent='The fictional ceremony could not open. '+String(error);
});
