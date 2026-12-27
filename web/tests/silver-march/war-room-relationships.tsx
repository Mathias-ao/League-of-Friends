import type {PlayerRecord} from '../../src/domain/league';
import type {Milestone,Track,VisiblePair} from '../../src/ui/WarRoomRelationships';
export * from '../../src/ui/WarRoomRelationships';

// Separate, explicitly fictional public projection for the visual review. Never sourced from private directions.
const specimen=(a:string,b:string,values:readonly [Track,Milestone,string,('INCOMING'|'OUTGOING')?][]):VisiblePair=>({
  ids:['silver-'+a,'silver-'+b],marks:values.map(([track,stage,developedAt,direction])=>({track,stage,developedAt,...(direction&&{direction})})),
});
const silverMarchPairs=[
  specimen('duncan','baldwin',[['rivalry',3,'2026-11-21','OUTGOING'],['rivalry',2,'2026-11-01','INCOMING'],['bond',3,'2026-09-05','INCOMING'],['bond',3,'2026-09-05','OUTGOING']]),
  specimen('aldric','duncan',[['rivalry',4,'2026-11-19'],['bond',2,'2026-11-02']]),
  specimen('duncan','edmund',[['hostility',3,'2026-11-14'],['rivalry',2,'2026-09-02']]),
  specimen('baldwin','geoffrey',[['hostility',4,'2026-11-12'],['rivalry',3,'2026-11-04']]),
  specimen('edmund','frederic',[['bond',4,'2026-11-17']]),
  specimen('aldric','cedric',[['bond',3,'2026-11-20','OUTGOING']]),
  specimen('baldwin','frederic',[['rivalry',3,'2026-10-19','OUTGOING']]),
  specimen('cedric','geoffrey',[['hostility',2,'2026-10-10','INCOMING']]),
];

export function fictionalPairs(players:PlayerRecord[],occupied:boolean){
  const roster=new Set(players.map(player=>player.playerId));
  return occupied?silverMarchPairs.filter(pair=>pair.ids.every(id=>roster.has(id))):[];
}
