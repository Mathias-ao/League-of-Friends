import test from 'node:test';
import assert from 'node:assert/strict';
import {civilizationIdentities,compatibleCivilizations,civilizationIdentity} from '../lib/domain/civilizationCatalogue.js';
import {validateEventCivilizationPool,createCivilizationDraft,applyCivilizationDraftPick} from '../lib/engines/civilizationDraftEngine.js';
import {validateEventGameSettings} from '../lib/engines/eventGameSettings.js';
const configuration=(allowed,set='AOE2')=>({maps:{pool:['Arabia'],selectionMode:'ADMIN'},victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},civilizations:{mode:'DRAFT',allowed,banned:[],draft:{ruleVersion:'AOF_CIV_DRAFT_V1',turnOrder:'SLOT',reusePolicy:'RESET_EACH_GAME',uniqueWithinGame:true},customRuleCode:null},diplomacyEnabled:false,additionalSettings:{civilizationSet:set}});
test('current shared multiplayer inventory retains game IDs, historical symbolic IDs and compatible sets',()=>{
 assert.equal(civilizationIdentities.length,62);assert.equal(compatibleCivilizations('AOE2').length,56);assert.equal(compatibleCivilizations('CHRONICLES').length,6);
 assert.equal(new Set(civilizationIdentities.map(c=>c.gameId)).size,62);
 assert.deepEqual(['SAXONS','VARANGIANS','DANES'].map(id=>civilizationIdentity(id).gameId),[60,61,62]);
 assert.equal(civilizationIdentity('Hindustanis').gameId,20);assert.equal(civilizationIdentity('MAGYARS').gameId,22);
 assert.deepEqual(compatibleCivilizations('CHRONICLES').map(c=>c.gameId),[46,47,48,54,55,56]);
 assert.equal(civilizationIdentity('ROR_ROMANS'),null);
});
test('Event capacity rejects duplicates, unknown, incompatible and insufficient IDs before play',()=>{
 for(const pool of [[],['BRITONS','BRITONS'],['BRITONS','britons'],['BRITONS','FAKE'],['BRITONS','ATHENIANS']])assert.throws(()=>validateEventCivilizationPool(configuration(pool),2));
 for(const n of [2,4,8]){
  const pool=compatibleCivilizations().slice(0,n).map(c=>c.id);validateEventCivilizationPool(configuration(pool),n);
  assert.throws(()=>validateEventCivilizationPool(configuration(pool.slice(1)),n));
 }
 const mixed=configuration(['DANES','ATHENIANS'],'ALL');validateEventCivilizationPool(mixed,2);
 const draft=createCivilizationDraft({matchId:'current',gameId:'G1',gameNumber:1,participants:[{playerId:'a',team:1,slot:1},{playerId:'b',team:2,slot:2}],civilizationConfiguration:mixed.civilizations,civilizationSet:'ALL'});
 assert.deepEqual(draft.pool,['DANES','ATHENIANS']);
 assert.throws(()=>applyCivilizationDraftPick(draft,'a','BRITONS'),/not available/);
 const picked=applyCivilizationDraftPick(draft,'a','DANES');
 assert.equal(picked.selections[0].civilization,'DANES');
 assert.throws(()=>applyCivilizationDraftPick(picked,'b','DANES'),/not available/);
 assert.equal(applyCivilizationDraftPick(picked,'b','ATHENIANS').status,'COMPLETED');
});
test('separate announced settings round trip without mutating the other act or inventing evidence',()=>{
 const main=configuration(['BRITONS','FRANKS']),warmup={...configuration([]),civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null}};
 main.additionalSettings={mapStyle:'STANDARD',mapSize:'NORMAL',resources:'LOW',population:200,gameSpeed:'NORMAL',revealMap:'NORMAL',startingAge:'DARK_AGE',endingAge:'IMPERIAL_AGE',treatyLength:0};
 validateEventGameSettings(main,'ONE_V_ONE');validateEventGameSettings(warmup,'ONE_V_ONE',true);
 assert.deepEqual(warmup.additionalSettings,{civilizationSet:'AOE2'});
 for(const additionalSettings of [{population:201},{mapStyle:'INVENTED'},{startingAge:'IMPERIAL_AGE',endingAge:'DARK_AGE'},{progressionEligible:true}])assert.throws(()=>validateEventGameSettings({...main,additionalSettings},'ONE_V_ONE'));
 assert.throws(()=>validateEventGameSettings({...warmup,victory:{conquest:true,wonder:true,relic:true}},'ONE_V_ONE',true));
});
