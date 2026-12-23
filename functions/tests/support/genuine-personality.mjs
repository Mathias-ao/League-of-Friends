import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {gunzipSync} from 'node:zlib';

const worker=fileURLToPath(new URL('../../../replay-tools/native_ingestion.py',import.meta.url));
const python=process.env.AOF_SOCIAL_CONFORMANCE_PYTHON||'python';
const hash=value=>createHash('sha256').update(value).digest('hex');
export const owner='owner-1';

/** Genuine Statistics from the actual worker. The League binding around them is
 * controlled, and player names never leave the recording. */
export async function genuineDuel(recording){
  const dir=await mkdtemp(join(tmpdir(),'aof-duel-'));
  try{
    await promisify(execFile)(python,[worker,'--replay',recording,'--out',join(dir,'package'),
      '--report',join(dir,'report.json')],{maxBuffer:1<<26});
    const bytes=await readFile(join(dir,'package','statistics.direct.json.gz'));
    const statistics=JSON.parse(gunzipSync(bytes)),sourceHash=hash(await readFile(recording));
    const roster=statistics.participants.map(p=>({playerId:'owner-'+p.replaySlot,replaySlot:p.replaySlot,teamId:null}));
    return {match:{id:'battle',format:'ONE_V_ONE',opponentKind:'HUMAN',firstCompletedAt:{toMillis:()=>1000}},
      game:{id:'g1',gameNumber:1,matchId:'battle',players:roster.map(p=>({playerId:p.playerId,team:p.replaySlot}))},
      statistics,statisticsArtifact:{sha256:hash(bytes),generation:1},
      source:{contract:'AOF_SOCIAL_V1_SHARED_1',matchId:'battle',battleId:'battle',gameId:'g1',
        gameGuid:statistics.matchFacts.game.guid,roster,sourceHash,authorityRevision:hash('authority'),
        mappingDigest:hash('mapping'),statisticsRevision:1,outcome:{qualification:'OFFICIAL'},artifactRefs:[
          {kind:'ORIGINAL',digest:sourceHash,generation:'1'},
          {kind:'RECORDED_EVENTS',digest:statistics.source.recordedEventsSha256,generation:'1'},
          {kind:'STATISTICS',digest:hash(bytes),generation:'1'}]}};
  }finally{await rm(dir,{recursive:true,force:true});}
}
