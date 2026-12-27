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

type Walk=ReturnType<typeof walk>;
/** The walk again, moved sideways: for what lies beside the middle of a cord. */
const aside=(points:Walk,side:number):Walk=>points.map(p=>({...p,...beside(p,side)}));
const every=(points:Walk,gap:number,from=gap/2)=>{const out:Walk=[];let next=from;for(const p of points)if(p.s>=next){out.push(p);next+=gap;}return out;};

/** A laid hemp rope: the strands turn round one another, so the seams run in long slanted curves. */
function Rope({points,width}:{points:Walk;width:number}){
  const seams=every(points,width*.72).map(p=>{const a=beside(p,-width*.5,-width*.62),b=beside(p,-width*.12,-width*.02),c=beside(p,width*.12,width*.02),d=beside(p,width*.5,width*.62);
    return `M${f(a.x)} ${f(a.y)}C${f(b.x)} ${f(b.y)} ${f(c.x)} ${f(c.y)} ${f(d.x)} ${f(d.y)}`;}).join('');
  return <><path className="cord-edge" d={line(points)} strokeWidth={width+2.6}/><path className="rope-body" d={line(points)} strokeWidth={width}/>
    <path className="rope-light" d={line(aside(points,-width*.2))} strokeWidth={width*.34}/><path className="rope-seam" d={seams} strokeWidth={Math.max(1,width*.17)}/></>;
}
/** Bond is rope. One Retainer's is a single light line; where both hold it, two ropes lie side by side, lashed together in blue. */
function Bond({curve,width,mutual}:{curve:Curve;width:number;mutual:boolean}){
  const points=walk(curve,2),rope=width*(mutual?1.45:1.25),apart=mutual?rope*.54:0,half=(mutual?rope*1.12:rope*.62)+1;
  const lashings=every(points,mutual?74:92,mutual?37:46);
  const wraps=(from:number,to:number,step:number)=>lashings.flatMap(p=>{const turns=[];for(let k=from;k<=to+.01;k+=step)turns.push(line([beside(p,-half,k),beside(p,half,k)]));return turns;}).join('');
  const long=mutual?6:3.2;
  return <>{mutual?<><Rope points={aside(points,apart)} width={rope}/><Rope points={aside(points,-apart)} width={rope}/></>:<Rope points={points} width={rope}/>}
    <path className="cord-edge flat" d={lashings.map(p=>line([beside(p,0,-long-1.4),beside(p,0,long+1.4)])).join('')} strokeWidth={half*2+2.4}/>
    <path className="lash-body flat" d={lashings.map(p=>line([beside(p,0,-long),beside(p,0,long)])).join('')} strokeWidth={half*2}/>
    <path className="lash-turn flat" d={wraps(-long+1.4,long-1,2.6)} strokeWidth={.9}/></>;
}
/** Rivalry is a war strap of red leather with iron studs. One Retainer's is narrow; where both hold it, it is broad and bears spikes on either side. */
function Strap({curve,width,mutual}:{curve:Curve;width:number;mutual:boolean}){
  const points=walk(curve,2),broad=width*(mutual?2.1:1.35),gap=mutual?17:15,studs=every(points,gap),size=mutual?width*.6:width*.42;
  const dot=(p:Walk[number],r:number)=>`M${f(p.x-r)} ${f(p.y)}a${f(r)} ${f(r)} 0 1 0 ${f(2*r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2*r)} 0`;
  const spikes=mutual?every(points,gap,gap).flatMap(p=>[-1,1].map(side=>{const root=broad*.46,a=beside(p,side*root,-width*.74),b=beside(p,side*(root+width*1.75),0),c=beside(p,side*root,width*.74);
    return `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}L${f(c.x)} ${f(c.y)}Z`;})).join(''):'';
  return <>{spikes&&<path className="strap-spike" d={spikes}/>}<path className="cord-edge" d={line(points)} strokeWidth={broad+2.6}/><path className="strap-body" d={line(points)} strokeWidth={broad}/>
    <path className="strap-light" d={line(aside(points,-broad*.36))+line(aside(points,broad*.36))} strokeWidth={mutual?1.1:.7}/>
    <path className="strap-stud" d={studs.map(p=>dot(p,size)).join('')}/><path className="strap-glint" d={studs.map(p=>dot({...p,x:p.x-size*.28,y:p.y-size*.32},size*.36)).join('')}/></>;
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
/** The cord of one relationship. `mutual`: both sides hold it, so it is one heavy cord. Otherwise a light one runs from the one who holds it
 * and ends in a metal tip at `tip`, the place where it reaches the other. */
export function Cord({track,curve,stage,mutual,tip}:{track:Track;curve:Curve;stage:number;mutual:boolean;tip:number}){
  const width=[3,3.6,4.3,5.2][Math.min(4,stage)-1];
  const end=curve(tip),before=curve(tip-.01),turn=Math.atan2(end.y-before.y,end.x-before.x)*180/Math.PI;
  return <>{track==='hostility'?<Chain curve={curve} width={width*(mutual?1.35:.85)}/>:track==='bond'?<Bond curve={curve} width={width} mutual={mutual}/>:<Strap curve={curve} width={width} mutual={mutual}/>}
    {!mutual&&<path className="cord-tip" d="M-13-4.5L-9 0L-13 4.5L5 0Z" transform={`translate(${f(end.x)} ${f(end.y)}) rotate(${f(turn)}) scale(1.25)`}/>}</>;
}

/** A short piece of a cord, to name it by: what a switch lays out. */
export const CordSample=({track}:{track:Track})=><svg className="ico-cord ico-cord-sample" data-track={track} viewBox="0 0 62 24" width={62} height={24} aria-hidden="true" focusable="false">
  <Cord track={track} stage={2} mutual tip={1} curve={t=>({x:-12+86*t,y:12})}/></svg>;
