import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {NOW,STATES,VIEWERS,websiteAnswers} from './support/website-answers.mjs';

/* contracts/website-reads holds what the server really answers, and the website tests itself against it. This test keeps the
 * two together: it fails when an answer changes. If the change is meant, write the files anew, and look at the difference:
 *   npm run build && UPDATE_WEBSITE_ANSWERS=1 node --test tests/website-answers.test.mjs */
const folder=new URL('../../contracts/website-reads/',import.meta.url),file=state=>new URL(state+'.json',folder);
mock.timers.enable({apis:['Date'],now:NOW});mock.method(console,'info',()=>{});

const OFFICIAL={'settled':'id-ben','settled-points-outstanding':'id-ben','settled-by-exception':'id-ben','corrected':'id-ada','main-not-possible':'id-ben','closed-without-main':'id-ben'};
for(const state of Object.keys(STATES))test('what the website gets: '+state,async()=>{
  const answers=await websiteAnswers(state),text=JSON.stringify(answers,null,1)+'\n';
  assert.doesNotMatch(text,/Recorded One|Recorded Two|winter-duel/,'no name from the recording and no file name');
  assert.doesNotMatch(JSON.stringify([answers.player,answers.member]),/Both agreed|Only one player came|provenWinner/,'the Emperor’s reason and review are for the Emperor');
  // Whoever asks and whichever read answers: the same winner, or none.
  const winners=OFFICIAL[state]?[OFFICIAL[state]]:null;
  for(const viewer of Object.keys(VIEWERS)){
    const {directory:{matches:[listed]},eventEssential:{matches:[shown]},match}=answers[viewer];
    assert.deepEqual({list:listed.result?.winningPlayerIds??null,event:shown.officialWinningPlayerIds,named:shown.result?.winners.map(row=>row.playerId)??null,
      battle:match.match.officialWinningPlayerIds,game:match.games[0].officialWinningPlayerIds},{list:winners,event:winners,named:winners,battle:winners,game:winners},viewer);
  }
  if(process.env.UPDATE_WEBSITE_ANSWERS==='1')writeFileSync(file(state),text);
  assert.deepEqual(answers,JSON.parse(readFileSync(file(state),'utf8')),'contracts/website-reads/'+state+'.json no longer holds what the server answers. See the top of this test.');
});
test('there is no answer without its state',()=>assert.deepEqual(readdirSync(folder).filter(name=>name.endsWith('.json')).sort(),Object.keys(STATES).map(state=>state+'.json').sort()));
