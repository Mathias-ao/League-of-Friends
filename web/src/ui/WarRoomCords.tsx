import type {Track} from '../domain/warRoomPresentation';

export type Point={x:number;y:number};
export type Curve=(t:number)=>Point;
const f=(n:number)=>n.toFixed(1);
const line=(points:Point[])=>'M'+points.map(p=>f(p.x)+' '+f(p.y)).join('L');

/** Points at even distances along the curve, with the direction it runs in. */
function walk(curve:Curve,step:number){
  const fine=Array.from({length:161},(_,i)=>curve(i/160)),out:(Point&{dx:number;dy:number;s:number})[]=[];
  let travelled=0,next=0;
  for(let i=1;i<fine.length;i++){
    const a=fine[i-1],b=fine[i],part=Math.hypot(b.x-a.x,b.y-a.y)||1e-6,dx=(b.x-a.x)/part,dy=(b.y-a.y)/part;
    while(next<=travelled+part){const k=next-travelled;out.push({x:a.x+dx*k,y:a.y+dy*k,dx,dy,s:next});next+=step;}
    travelled+=part;
  }
  return out;
}
const beside=(p:Point&{dx:number;dy:number},side:number,along=0)=>({x:p.x-p.dy*side+p.dx*along,y:p.y+p.dx*side+p.dy*along});

/** One twisted strand: its shadow, its body and the turns of the yarn. */
function Strand({points,width}:{points:ReturnType<typeof walk>;width:number}){
  const turns=points.filter((_,i)=>i%2===0&&i>0&&i<points.length-1).map(p=>{const a=beside(p,-width*.42,-width*.38),b=beside(p,width*.42,width*.38);return `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`;}).join('');
  return <><path className="cord-edge" d={line(points)} strokeWidth={width+3}/><path className="cord-body" d={line(points)} strokeWidth={width}/>
    <path className="cord-turn" d={turns} strokeWidth={Math.max(1,width*.3)}/></>;
}
/** Two strands plaited into one, each over the other in turn. */
function Plait({curve,width}:{curve:Curve;width:number}){
  const points=walk(curve,3),half=width*3.1,sway=width*.62;
  const strand=(sign:number)=>points.map(p=>({...p,...beside(p,sign*sway*Math.sin(p.s/half*Math.PI))}));
  const a=strand(1),b=strand(-1),over:(typeof a)[]=[];
  for(let n=1;n*half<(points.at(-1)?.s??0);n+=2)over.push(b.filter(p=>Math.abs(p.s-n*half)<half*.5));
  return <><Strand points={b} width={width*.8}/><Strand points={a} width={width*.8}/>{over.map((piece,i)=>piece.length>2&&<Strand key={i} points={piece} width={width*.8}/>)}</>;
}
/** Hostility is iron: a chain, and a heavy one where both sides hold it. */
function Chain({curve,width}:{curve:Curve;width:number}){
  const long=width*1.65,points=walk(curve,long*1.32);
  const face=points.filter((_,i)=>i%2===0).map(p=>{const turn=Math.atan2(p.dy,p.dx)*180/Math.PI,x=p.dx*long,y=p.dy*long;
    return `M${f(p.x-x)} ${f(p.y-y)}a${f(long)} ${f(width*.8)} ${f(turn)} 1 0 ${f(2*x)} ${f(2*y)}a${f(long)} ${f(width*.8)} ${f(turn)} 1 0 ${f(-2*x)} ${f(-2*y)}`;}).join('');
  const edge=points.filter((_,i)=>i%2===1).map(p=>line([beside(p,0,-long*.72),beside(p,0,long*.72)])).join('');
  return <>{[['cord-edge',width*.55+2.6],['cord-body',width*.55]].map(([name,w])=><path key={name} className={name as string} d={face+edge} strokeWidth={w}/>)}
    <path className="cord-turn" d={face} strokeWidth={width*.16}/></>;
}
/** The cord of one relationship. `mutual`: both sides hold it, so it is one plaited cord. Otherwise a single strand runs from the one who holds it
 * and ends in a metal tip at `tip`, the place where it reaches the other. */
export function Cord({track,curve,stage,mutual,tip}:{track:Track;curve:Curve;stage:number;mutual:boolean;tip:number}){
  const width=[3,3.6,4.3,5.2][Math.min(4,stage)-1];
  const end=curve(tip),before=curve(tip-.01),turn=Math.atan2(end.y-before.y,end.x-before.x)*180/Math.PI;
  return <>{track==='hostility'?<Chain curve={curve} width={width*(mutual?1.35:.85)}/>:mutual?<Plait curve={curve} width={width}/>:<Strand points={walk(curve,3)} width={width*.9}/>}
    {!mutual&&<path className="cord-tip" d="M-13-4.5L-9 0L-13 4.5L5 0Z" transform={`translate(${f(end.x)} ${f(end.y)}) rotate(${f(turn)}) scale(1.25)`}/>}</>;
}
