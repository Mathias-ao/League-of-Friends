import type {Track} from '../domain/warRoomPresentation';

/** The relationship cords. Hostility hangs, Bond flows, Rivalry pulls taut: how a cord behaves tells what it is, its craftsmanship tells the
 * milestone, its weight whether both hold it. They lie still. */
export type Point={x:number;y:number};
export type Curve=(t:number)=>Point;
export type Portrait=Point&{width:number;height:number};
type Step=Point&{dx:number;dy:number;s:number};
const f=(n:number)=>n.toFixed(1);
const line=(points:Point[])=>'M'+points.map(p=>f(p.x)+' '+f(p.y)).join('L');
const tier=(values:readonly number[],stage:number)=>values[Math.max(1,Math.min(5,stage))-1];

/** Points at even distances along the curve, with the direction it runs in. */
function walk(curve:Curve,step:number):Step[]{
  const fine=Array.from({length:241},(_,i)=>curve(i/240)),out:Step[]=[];
  let travelled=0,next=0;
  for(let i=1;i<fine.length;i++){
    const a=fine[i-1],b=fine[i],part=Math.hypot(b.x-a.x,b.y-a.y)||1e-6,dx=(b.x-a.x)/part,dy=(b.y-a.y)/part;
    while(next<=travelled+part){const k=next-travelled;out.push({x:a.x+dx*k,y:a.y+dy*k,dx,dy,s:next});next+=step;}
    travelled+=part;
  }
  return out;
}
const beside=(p:Step,side:number,along=0)=>({x:p.x-p.dy*side+p.dx*along,y:p.y+p.dx*side+p.dy*along});
const every=(points:Step[],gap:number)=>{const out:Step[]=[];let next=gap/2;for(const p of points)if(p.s>=next){out.push(p);next+=gap;}return out;};

/** The way of a cord between two portraits. `others` stand in the hall as well: the cord leaves its portraits at the height where it covers the
 * fewest of them and of their names. Where some of them stand in the row between the two, it passes below their names, so nobody else seems tied by
 * it; a taut cord cannot sag, so there it is drawn over a nail. `floor` is how low it may go. */
export function route(track:Track,from:Portrait,to:Portrait,stage:number,others:readonly Portrait[],floor:number):{curve:Curve;nail?:Point}{
  const upright=Math.abs(to.x-from.x)<from.width*.5,side=Math.sign(to.x-from.x)||1;
  const between=upright||Math.abs(to.y-from.y)>=from.height*.6?[]:others.filter(p=>(p.x-from.x)*(p.x-to.x)<0&&Math.abs(p.y-(from.y+to.y)/2)<p.height*.6);
  if(between.length){
    const below=Math.max(...between.map(p=>p.y+p.height/2)),low=Math.min(floor,below+{rivalry:76,bond:88,hostility:106}[track]);
    const corner=(p:Portrait,way:number)=>({x:p.x+way*p.width*.44,y:p.y+p.height*{bond:.2,rivalry:.36,hostility:.42}[track]});
    const a=corner(from,side),b=corner(to,-side),middle=(a.y+b.y)/2;
    if(track==='rivalry'){const nail={x:(a.x+b.x)/2,y:low};
      return {nail,curve:t=>{const [p,q,k]=t<.5?[a,nail,t*2]:[nail,b,t*2-1];return {x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k};}};}
    const waves=track==='bond'?Math.round(Math.abs(b.x-a.x)/210):0;
    return {curve:t=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t+(low-middle)*(1-Math.abs(2*t-1)**1.65)+(waves?Math.sin(2*Math.PI*waves*t)*Math.sin(Math.PI*t)*tier([5,6,9,9,10],stage):0)})};
  }
  if(upright){
    // Beside the names, each kind on its own side.
    const beside={bond:-.4,rivalry:.42,hostility:.34}[track],x=from.x+from.width*beside,end=to.x+to.width*beside,small=Math.min(from.width,to.width);
    const waves=Math.max(1,Math.round(Math.abs(to.y-from.y)/210)),sway=track==='bond'?tier([5,6,8,8,9],stage):0,slack=track==='hostility'?small*.3:track==='bond'?-small*.08:0;
    return {curve:t=>({x:x+(end-x)*t+sway*Math.sin(2*Math.PI*waves*t)+slack*Math.sin(Math.PI*t)**.7,y:from.y+(to.y-from.y)*t})};
  }
  const usual={bond:-.2,rivalry:.02,hostility:.24}[track],heights=[-.24,-.12,0,.12,.24].map(step=>usual+step);
  let best:Curve|undefined,least=Infinity;
  for(const first of heights)for(const last of heights){
    const curve=free(track,{x:from.x,y:from.y+from.height*first},{x:to.x,y:to.y+to.height*last},stage,floor);
    let covered=0;
    for(let i=1;i<36;i++){const p=curve(i/36);if(others.some(o=>Math.abs(p.x-o.x)<o.width/2+5&&p.y>o.y-o.height/2-5&&p.y<o.y+o.height/2+48))covered++;}
    const cost=covered*3+Math.abs(first-usual)*4+Math.abs(last-usual)*4;
    if(cost<least){least=cost;best=curve;}
  }
  return {curve:best!};
}
function free(track:Track,a:Point,b:Point,stage:number,floor:number):Curve{
  const length=Math.hypot(b.x-a.x,b.y-a.y)||1,at=(t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  if(track==='rivalry')return at;
  if(track==='hostility'){
    const sag=Math.min(length*tier([.1,.13,.19,.23,.26],stage),Math.max(24,floor-(a.y+b.y)/2));
    return t=>({x:at(t).x,y:at(t).y+sag*(1-(2*t-1)**2)});
  }
  const waves=Math.max(1,Math.round(length/210)),sway=Math.min(tier([6,7,10,11,12],stage),length*.05),nx=-(b.y-a.y)/length,ny=(b.x-a.x)/length,lift=-length*.05*(ny<0?-1:1);
  return t=>{const p=at(t),off=Math.sin(2*Math.PI*waves*t)*Math.sin(Math.PI*t)**.5*sway+4*t*(1-t)*lift;return {x:p.x+nx*off,y:p.y+ny*off};};
}

/** Blackened iron. From the third milestone the links are forged with a bar across them, as in an anchor chain; then they are doubled. */
function Chain({curve,stage,mutual}:{curve:Curve;stage:number;mutual:boolean}){
  const width=tier([2.5,3,4.6,5.6,6.2],stage)*(mutual?1.4:.95),long=width*1.65,points=walk(curve,long*1.32),faces=points.filter((_,i)=>i%2===0);
  const ring=(scale:number)=>faces.map(p=>{const turn=Math.atan2(p.dy,p.dx)*180/Math.PI,l=long*scale,x=p.dx*l,y=p.dy*l,h=width*.86*scale;
    return `M${f(p.x-x)} ${f(p.y-y)}a${f(l)} ${f(h)} ${f(turn)} 1 0 ${f(2*x)} ${f(2*y)}a${f(l)} ${f(h)} ${f(turn)} 1 0 ${f(-2*x)} ${f(-2*y)}`;}).join('');
  const edge=points.filter((_,i)=>i%2===1).map(p=>line([beside(p,0,-long*.72),beside(p,0,long*.72)])).join('');
  const bars=stage>2?faces.map(p=>line([beside(p,-width*.7),beside(p,width*.7)])).join(''):'';
  const thick=width*(stage>2?.62:.5);
  return <><path className="cord-edge" d={ring(1)+edge} strokeWidth={thick+2.6}/><path className="iron-body" d={ring(1)+edge+bars} strokeWidth={thick}/>
    <path className="iron-light" d={ring(1.02)} strokeWidth={width*.17}/>{stage>3&&<path className="iron-light" d={ring(.68)} strokeWidth={width*.2}/>}</>;
}
/** A silk ribbon that turns over as it runs, broad where it faces us and narrow where it turns. */
function Ribbon({points,width,turn,shift=0,hem,second}:{points:Step[];width:number;turn:number;shift?:number;hem:boolean;second?:boolean}){
  const half=(p:Step)=>width*(.24+.76*Math.abs(Math.cos(Math.PI*(p.s/turn+shift))));
  const pieces:Step[][]=[];
  points.forEach((p,i)=>{const side=Math.floor(p.s/turn+shift+.5);if(!i||side!==Math.floor(points[i-1].s/turn+shift+.5))pieces.push(i?[points[i-1],p]:[p]);else pieces.at(-1)!.push(p);});
  const shape=(piece:Step[],from:number,to:number)=>line([...piece.map(p=>beside(p,half(p)*from)),...[...piece].reverse().map(p=>beside(p,half(p)*to))])+'Z';
  const name=second?'silk second':'silk';
  return <><path className={name+' silk-edge'} d={[-1,1].map(way=>line(points.map(p=>beside(p,half(p)*way)))).join('')} strokeWidth={2.8}/>
    {[0,1].map(face=><path key={face} className={name+(face?' silk-back':' silk-face')} d={pieces.filter((_,i)=>i%2===face).map(piece=>shape(piece,-1,1)).join('')}/>)}
    <path className={name+' silk-sheen'} d={pieces.map(piece=>shape(piece,-.62,-.12)).join('')}/>
    {hem&&<path className={name+' silk-hem'} d={pieces.map(piece=>line(piece.map(p=>beside(p,half(p)*.8)))+line(piece.map(p=>beside(p,-half(p)*.8)))).join('')} strokeWidth={1}/>}</>;
}
function Silk({curve,stage,mutual}:{curve:Curve;stage:number;mutual:boolean}){
  const width=tier([1.7,2.4,4.6,5,5.6],stage)*(mutual?1.45:.95),points=walk(curve,2.5),turn=stage>2?66:88;
  if(stage<4)return <Ribbon points={points} width={width} turn={turn} hem={stage>2}/>;
  // From the fourth milestone a second ribbon is woven through the first, each over the other in turn.
  const woven=(way:number)=>points.map(p=>({...p,...beside(p,way*width*.95*Math.sin(Math.PI*p.s/turn))})),one=woven(1),two=woven(-1),last=points.at(-1)?.s??0,over:Step[][]=[];
  for(let n=1;n*turn<last;n+=2)over.push(two.filter(p=>Math.abs(p.s-n*turn)<turn*.34));
  return <><Ribbon points={two} width={width*.82} turn={turn} shift={.25} hem second/><Ribbon points={one} width={width*.82} turn={turn} shift={.75} hem/>
    {over.map((piece,i)=>piece.length>2&&<Ribbon key={i} points={piece} width={width*.82} turn={turn} shift={.25} hem second/>)}</>;
}
/** A duelling cord of oxblood yarn, drawn tight. From the third milestone a steel wire is laid into it. */
function Duelling({curve,stage,mutual}:{curve:Curve;stage:number;mutual:boolean}){
  const width=tier([3.2,4.1,6.4,7.8,8.8],stage)*(mutual?1.35:.85),points=walk(curve,2);
  const turn=(p:Step)=>{const a=beside(p,-width*.5,-width*.7),b=beside(p,-width*.1,0),c=beside(p,width*.1,0),d=beside(p,width*.5,width*.7);
    return `M${f(a.x)} ${f(a.y)}C${f(b.x)} ${f(b.y)} ${f(c.x)} ${f(c.y)} ${f(d.x)} ${f(d.y)}`;};
  const turns=every(points,width*.62),wired=stage>2,seam=turns.filter((_,i)=>!wired||i%3!==2).map(turn).join(''),wire=wired?turns.filter((_,i)=>i%3===2).map(turn).join(''):'';
  return <><path className="cord-edge" d={line(points)} strokeWidth={width+2.8}/><path className="yarn-body" d={line(points)} strokeWidth={width}/>
    <path className="yarn-light" d={line(points.map(p=>beside(p,-width*.2)))} strokeWidth={width*.3}/><path className="yarn-seam" d={seam} strokeWidth={Math.max(1,width*.17)}/>
    {wire&&<path className="yarn-wire" d={wire} strokeWidth={width*(stage>3?.17:.13)}/>}</>;
}
/** `mutual`: both hold it, so it is the heavier of its kind. Otherwise it is light and runs from the one who does to a metal tip at `tip`. */
export function Cord({track,curve,stage,mutual,tip=1}:{track:Track;curve:Curve;stage:number;mutual:boolean;tip?:number}){
  const end=curve(tip),before=curve(tip-.01),turn=Math.atan2(end.y-before.y,end.x-before.x)*180/Math.PI;
  const Kind=track==='hostility'?Chain:track==='bond'?Silk:Duelling;
  return <><Kind curve={curve} stage={stage} mutual={mutual}/>
    {!mutual&&<path className="cord-tip" d="M-13-4.5L-9 0L-13 4.5L5 0Z" transform={`translate(${f(end.x)} ${f(end.y)}) rotate(${f(turn)}) scale(1.25)`}/>}</>;
}
const samples:Record<Track,Curve>={hostility:t=>({x:-8+78*t,y:4+15*(1-(2*t-1)**2)}),bond:t=>({x:-8+78*t,y:12-5*Math.sin(2*Math.PI*t)}),rivalry:t=>({x:-8+78*t,y:12})};
/** A short piece of a cord, to name it by: what a switch lays out. */
export const CordSample=({track}:{track:Track})=><svg className="ico-cord ico-cord-sample" viewBox="0 0 62 24" width={62} height={24} aria-hidden="true" focusable="false">
  <Cord track={track} stage={3} mutual curve={samples[track]}/></svg>;
