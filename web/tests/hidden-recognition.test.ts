import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/** 14a §4.4: nothing a player can download may name or hint at an unearned School. CI builds the site first,
 * so the finished bundle is checked too, with everything it takes from the Functions. */
test('neither the website nor its bundle names a hidden School or its rules',()=>{
  const hint=/three.?schools|AR2_SCHOOL|\bthe club\b|sword and bow|the plough|AOF_RECOGNITION_BALANCE|recognition(Balance|Catalogue)/i;
  const read:string[]=[];
  for(const folder of ['src','public','dist']){
    const root=fileURLToPath(new URL('../'+folder+'/',import.meta.url));
    if(!existsSync(root))continue;
    for(const name of readdirSync(root,{recursive:true}) as string[]){
      if(!/\.(tsx?|jsx?|css|html|json|svg|txt|map|webmanifest)$/.test(name))continue;
      read.push(folder);
      assert.doesNotMatch(readFileSync(root+name,'utf8'),hint,folder+'/'+name);
    }
  }
  assert.ok(read.includes('src'));
});
