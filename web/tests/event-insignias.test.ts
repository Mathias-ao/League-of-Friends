import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EVENT_TILE_ICONS} from '../../functions/src/domain/eventTile';
import {INSIGNIA_FAMILIES,insigniaFamilies,insigniaName} from '../src/domain/eventInsignias';
import {drawings} from '../src/ui/insigniaDrawings';

const ids=INSIGNIA_FAMILIES.flatMap(family=>Object.keys(family.insignias));

test('every insignia has one family, one name and one drawing',()=>{
  assert.equal(ids.length,60);assert.equal(new Set(ids).size,60);
  assert.equal(new Set(ids.map(insigniaName)).size,60);
  assert.deepEqual(Object.keys(drawings).sort(),[...ids].sort());
  assert.equal(insigniaName('constructor'),null);assert.equal(insigniaName(null),null);
  for(const id of ids)for(const layer of drawings[id])assert.doesNotMatch(layer.d+(layer.tr??''),/NaN|undefined/,id);
});

test('the Emperor is offered exactly what the server accepts, so no present Event loses its icon',()=>{
  const offered=insigniaFamilies(EVENT_TILE_ICONS).flatMap(family=>family.insignias.map(insignia=>insignia.id));
  assert.deepEqual([...offered].sort(),[...EVENT_TILE_ICONS].sort());
  assert.deepEqual(insigniaFamilies(['grapes']),[{name:'Land & Harvest',insignias:[{id:'grapes',title:'Grapes'}]}]);
});
