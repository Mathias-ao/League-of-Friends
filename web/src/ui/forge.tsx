import {Fragment,useId} from 'react';

/** The forge: the materials, the light and the common parts of AoF's metal insignias.
 * Shapes: P a part of one material, S a stroked part, G an incised line, H a shaded facet, V a hollow. */
export type Material='steel'|'iron'|'crimson'|'dark'|'wax'|'cloth'|'char'|'ember'|'smoke'|'red'|'azure'|'bone'|'gilt';
export interface Shape {t:'P'|'S'|'G'|'H'|'V';d:string[];m?:Material;w?:number;o?:number;tr?:string;edge?:boolean}
export type Layer=Shape|{d:string;tr?:string;l:Layer[]};
export const P=(m:Material,...d:string[]):Shape=>({t:'P',m,d});
export const S=(m:Material,d:string,w:number):Shape=>({t:'S',m,d:[d],w});
export const G=(d:string,w=.9):Shape=>({t:'G',d:[d],w});
export const H=(d:string,o=.34):Shape=>({t:'H',d:[d],o});
export const V=(...d:string[]):Shape=>({t:'V',d});
export const O=(x:number,y:number,r:number,ry=r)=>`M${x-r} ${y}a${r} ${ry} 0 1 0 ${2*r} 0a${r} ${ry} 0 1 0 ${-2*r} 0z`;
export const ring=(x:number,y:number,r:number,q:number)=>O(x,y,r)+`M${x+q} ${y}a${q} ${q} 0 1 0 ${-2*q} 0a${q} ${q} 0 1 0 ${2*q} 0z`;
export type Layers=(Layer|Layer[])[];
export const at=(tr:string,...l:Layers):Layer[]=>l.flat().map(x=>'l' in x?{...x,l:at(tr,...x.l)}:{...x,tr:tr+(x.tr?' '+x.tr:'')});
export const mir=(...l:Layers):Layer[]=>[...l.flat(),...at('matrix(-1 0 0 1 64 0)',...l)];
/** Only what lies inside `d` (placed by `tr`). */
export const clip=(d:string,tr:string|undefined,...l:Layers):Layer=>({d,tr,l:l.flat()});
export const sword=({y0=-4,w=3.8,grip='crimson'}:{y0?:number;w?:number;grip?:Material}={}):Layer[]=>[P('steel',`M32 ${y0}L${32+w} ${y0+8}V42H${32-w}V${y0+8}z`),H(`M32 ${y0}L${32+w} ${y0+8}V42H32z`),G(`M32 ${y0+10}V34`,.8),
 P(grip,'M29.7 46h4.6l.7 11h-6z'),G('M29.5 49l5 1.6M29.4 52l5.2 1.6M29.3 55l5 1.5',.7),P('steel','M19 39.5c4 2 8 2.3 13 2.3s9-.3 13-2.3l1.2 4.3c-4 2.6-9 3-14.2 3s-10.2-.4-14.2-3z'),G('M25 44.3c4 .5 10 .5 14 0',.6),P('steel',O(32,60.5,4.2)),P('crimson',O(32,60.5,1.7))];
export const shield=(field:Material):Layer[]=>[P('steel','M-14 0C-9 1.5-4 1.5 0-.5 4 1.5 9 1.5 14 0v13c0 11.5-6.5 18-14 22-7.5-4-14-10.5-14-22z'),P(field,'M-10.6 3.8c4 .7 7.6.4 10.6-1 3 1.4 6.6 1.7 10.6 1v9.5c0 9-4.8 14-10.6 17.3-5.8-3.3-10.6-8.3-10.6-17.3z')];
export const coronet=[ // upright, open, 40 wide
 P('steel','M12 44L9 22l8.5 9L24 17l8 13 8-13 6.5 14 8.5-9-3 22z',O(9,20.5,2.6),O(24,15.2,2.8),O(40,15.2,2.8),O(55,20.5,2.6)),G('M18 40l-1.5-6M46 40l1.5-6M24 23v14M40 23v14',.8),P('steel','M11 43h42v9.5H11z'),P('crimson','M13.5 45.3h37v5h-37z'),P('steel','M32 44.8l3.5 3-3.5 3-3.5-3z',O(21,47.8,1.5),O(43,47.8,1.5))];

interface Finish {tones:string[];blur?:number;h?:number;diff?:number;spec?:number;exp?:number;grain?:number;freq?:string;light?:string}
const finishes:Record<Material,Finish>={
  steel:{tones:['#c9ced4','#8f959d','#5b6069']},
  iron:{tones:['#6d727b','#474b53','#2c2f36'],spec:.4},
  crimson:{tones:['#8d1b23','#6c1219','#450a10'],blur:.9,spec:.75,exp:34,grain:.03,light:'#ffd9d4'},
  dark:{tones:['#4a0e14','#2e0a0e','#1c070a'],spec:.1,grain:.02},
  wax:{tones:['#8f1f22','#701519','#4c0c10'],blur:1.7,h:4.5,spec:.55,exp:16,grain:.05,freq:'.12',light:'#ffc9bd'},
  cloth:{tones:['#7e1a22','#5c1118','#3b0a0f'],blur:1,spec:.12,grain:.2,freq:'.5 .5'},
  char:{tones:['#3a3230','#1d1817','#120e0e'],spec:.15,grain:.3,freq:'.3'},
  ember:{tones:['#d8462a','#b02c20','#8a1c18'],spec:.2,grain:0},
  smoke:{tones:['#8d9199','#767a83','#5d616a'],blur:1.2,spec:.2,grain:0},
  red:{tones:['#c8323a','#a9222a','#8e1a21']},
  azure:{tones:['#456788','#2b4661','#16283b'],blur:.9,spec:.7,exp:30,grain:.03,light:'#dcecff'},
  bone:{tones:['#d6cbb4','#a89b82','#6b604e'],blur:1.6,h:4,spec:.3,exp:14,grain:.12,freq:'.25'},
  gilt:{tones:['#d2a656','#a67a34','#654415'],blur:.8,spec:.7,exp:24,grain:.05,light:'#fff1c8'},
};
/** In rows and seals the tones are brighter. */
const flatTones:Partial<Record<Material,string[]>>={steel:['#f1f3f5','#cdd1d6','#a4a9b1'],azure:['#6d8dab','#4b6c8c','#314d69'],bone:['#f2ead8','#dccfb5','#b3a486'],gilt:['#f7dc98','#dcae5b','#a67a30']};
/** The light of the forge: a soft bevel, a restrained highlight, a trace of grain and the shadow of one part on the next. */
function Bevel({id,finish:{blur=.75,h=2.6,diff=1.18,spec=.6,exp=18,grain=.07,freq='.05 .7',light='#fff'}}:{id:string;finish:Finish}){
  return <filter id={id} x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation={blur} result="b"/>
    <feDiffuseLighting in="b" surfaceScale={h} diffuseConstant={diff} lightingColor="#fff" result="d"><feDistantLight azimuth={240} elevation={56}/></feDiffuseLighting>
    <feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1={1} k2={0} k3={0} k4={0} result="lit"/>
    <feSpecularLighting in="b" surfaceScale={h} specularConstant={spec} specularExponent={exp} lightingColor={light} result="s"><feDistantLight azimuth={240} elevation={38}/></feSpecularLighting>
    <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves={2} seed={7} result="t"/>
    <feColorMatrix in="t" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${grain*4} 0 0 0 ${-grain*1.5}`} result="g"/>
    <feMerge result="m"><feMergeNode in="lit"/><feMergeNode in="g"/><feMergeNode in="s"/></feMerge>
    <feComposite in="m" in2="SourceAlpha" operator="in" result="o"/><feDropShadow in="o" dx={.5} dy={1.1} stdDeviation={.9} floodColor="#000" floodOpacity={.85}/></filter>;
}
const materials=(layers:Layer[]):Material[]=>[...new Set(layers.flatMap(layer=>'l' in layer?materials(layer.l):layer.m?[layer.m]:[]))];

function Shapes({layers,own,flat}:{layers:Layer[];own:string;flat:boolean}){
  return layers.map((layer,i)=>{
    if('l' in layer)return <Fragment key={i}><clipPath id={own+i}><path d={layer.d} transform={layer.tr}/></clipPath>
      <g clipPath={`url(#${own+i})`}><Shapes layers={layer.l} own={own+i+'-'} flat={flat}/></g></Fragment>;
    const {t,m,w,tr}=layer,tone=`url(#${own.split('.')[0]}.${m})`;
    const draw=(look:object)=>layer.d.map((d,j)=><path key={j} d={d} transform={tr} {...look}/>);
    if(t==='V')return <Fragment key={i}>{draw({fill:'#0a090b'})}</Fragment>;
    if(t==='H')return <Fragment key={i}>{draw({fill:'#05060a',fillOpacity:layer.o})}</Fragment>;
    if(t==='G')return <Fragment key={i}><g transform="translate(.25 .55)">{draw({fill:'none',stroke:'#fff',strokeOpacity:.32,strokeWidth:w})}</g>{draw({fill:'none',stroke:'#08080a',strokeOpacity:.82,strokeWidth:w})}</Fragment>;
    const line={fill:'none',stroke:tone,strokeWidth:w};
    if(flat)return <Fragment key={i}>{layer.edge&&draw({...line,stroke:'#0c0a0c',strokeWidth:w!+2.4})}{draw(t==='S'?line:{fill:tone,stroke:'#0c0a0c',strokeWidth:2.6,paintOrder:'stroke'})}</Fragment>;
    return <g key={i} filter={`url(#${own.split('.')[0]}.f-${m})`}>{draw(t==='S'?line:{fill:tone,fillRule:'evenodd'})}</g>;
  });
}

/** One forged picture. `flat` leaves out light and grain, for small sizes. */
export function Forged({layers,flat=false,height,name,mark}:{layers:Layer[];flat?:boolean;height:number;name:string;mark?:string}){
  const own=name+'-'+useId().replace(/[^\w-]/g,'');
  return <svg className={name+'-insignia'} data-form={mark} viewBox="-10 -18 84 90" width={Math.round(height*84/90)} height={height} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
    <defs>{materials(layers).map(m=><Fragment key={m}><linearGradient id={`${own}.${m}`} gradientUnits="userSpaceOnUse" x1="8" y1="-10" x2="54" y2="68">
      {((flat&&flatTones[m])||finishes[m].tones).map((tone,i,all)=><stop key={i} offset={i/(all.length-1)} stopColor={tone}/>)}</linearGradient>
      {!flat&&<Bevel id={`${own}.f-${m}`} finish={finishes[m]}/>}</Fragment>)}</defs>
    <Shapes layers={layers} own={own+'.c'} flat={flat}/></svg>;
}
