import {Fragment,useId,type ReactNode} from 'react';

/** The twelve challenge archetypes (design 12 §5), each a relief and its register version. Loaded only where a challenge is shown:
 * nothing else may import this, so no page tells of a challenge by its source. `ui/ChallengeInsignia` is the way in.
 * Shapes: P a part of one material, S a stroked part, G an incised line, H a shaded facet, V a hollow. */
type Material='steel'|'iron'|'crimson'|'dark'|'wax'|'cloth'|'char'|'ember'|'smoke'|'red';
interface Shape {t:'P'|'S'|'G'|'H'|'V';d:string[];m?:Material;w?:number;o?:number;tr?:string;edge?:boolean}
type Layer=Shape|{d:string;tr?:string;l:Layer[]};
const P=(m:Material,...d:string[]):Shape=>({t:'P',m,d}),S=(m:Material,d:string,w:number):Shape=>({t:'S',m,d:[d],w});
const G=(d:string,w=.9):Shape=>({t:'G',d:[d],w}),H=(d:string,o=.34):Shape=>({t:'H',d:[d],o}),V=(...d:string[]):Shape=>({t:'V',d});
const O=(x:number,y:number,r:number,ry=r)=>`M${x-r} ${y}a${r} ${ry} 0 1 0 ${2*r} 0a${r} ${ry} 0 1 0 ${-2*r} 0z`;
const ring=(x:number,y:number,r:number,q:number)=>O(x,y,r)+`M${x+q} ${y}a${q} ${q} 0 1 0 ${-2*q} 0a${q} ${q} 0 1 0 ${2*q} 0z`;
type Layers=(Layer|Layer[])[];
const at=(tr:string,...l:Layers):Layer[]=>l.flat().map(x=>'l' in x?{...x,l:at(tr,...x.l)}:{...x,tr:tr+(x.tr?' '+x.tr:'')});
const mir=(...l:Layers):Layer[]=>[...l.flat(),...at('matrix(-1 0 0 1 64 0)',...l)];
/** Only what lies inside `d` (placed by `tr`). */
const clip=(d:string,tr:string|undefined,...l:Layers):Layer=>({d,tr,l:l.flat()});
const sword=({y0=-4,w=3.8,grip='crimson'}:{y0?:number;w?:number;grip?:Material}={}):Layer[]=>[P('steel',`M32 ${y0}L${32+w} ${y0+8}V42H${32-w}V${y0+8}z`),H(`M32 ${y0}L${32+w} ${y0+8}V42H32z`),G(`M32 ${y0+10}V34`,.8),
 P(grip,'M29.7 46h4.6l.7 11h-6z'),G('M29.5 49l5 1.6M29.4 52l5.2 1.6M29.3 55l5 1.5',.7),P('steel','M19 39.5c4 2 8 2.3 13 2.3s9-.3 13-2.3l1.2 4.3c-4 2.6-9 3-14.2 3s-10.2-.4-14.2-3z'),G('M25 44.3c4 .5 10 .5 14 0',.6),P('steel',O(32,60.5,4.2)),P('crimson',O(32,60.5,1.7))];
const shield=(field:Material):Layer[]=>[P('steel','M-14 0C-9 1.5-4 1.5 0-.5 4 1.5 9 1.5 14 0v13c0 11.5-6.5 18-14 22-7.5-4-14-10.5-14-22z'),P(field,'M-10.6 3.8c4 .7 7.6.4 10.6-1 3 1.4 6.6 1.7 10.6 1v9.5c0 9-4.8 14-10.6 17.3-5.8-3.3-10.6-8.3-10.6-17.3z')];
const spear=[P('steel','M29.8-8h4.4L35 6h-6z'),P('steel','M32 28l-6.5-15L30 4h4l4.5 9z'),H('M32 28l6.5-15L34 4h-2z'),G('M32 7v13',.7),G('M29.5-1h5M29.3 1.5h5.4',.6)];
const wing=[P('steel','M23 20C16 12 7 8-6 9c3 4 5 5 8 6-3 .5-5 .3-7 0 2 4 5 6 8 7-2 .6-3 .6-5 .4 2 4 5 6 8 6.6-1 .6-2 .8-4 .8 3 4 6 5.5 9 5.7l12 1z'),G('M21 22C14 16 8 14 2 15M21 26c-6-4-11-5-18-4M21 30c-5-2-9-2.5-15-1.6',.9),H('M23 27l0 9.5-12-1c4-.5 8-3 12-8.5z',.25)];
const coronet=[ // upright, open, 40 wide
 P('steel','M12 44L9 22l8.5 9L24 17l8 13 8-13 6.5 14 8.5-9-3 22z',O(9,20.5,2.6),O(24,15.2,2.8),O(40,15.2,2.8),O(55,20.5,2.6)),G('M18 40l-1.5-6M46 40l1.5-6M24 23v14M40 23v14',.8),P('steel','M11 43h42v9.5H11z'),P('crimson','M13.5 45.3h37v5h-37z'),P('steel','M32 44.8l3.5 3-3.5 3-3.5-3z',O(21,47.8,1.5),O(43,47.8,1.5))];
export const challenges:Readonly<Record<string,{name:string;ceremonial:Layer[];register:Layer[]}>>={
  THE_UPSET:{name:'The Upset',
   ceremonial:[
 ...at('rotate(16 32 38)',P('iron',O(32,28,19,5.5)),V(O(32,28,16,3.6))),
 P('steel','M32-12l4.2 9V34h-8.4V-3z'),H('M32-12l4.2 9V34H32z'),G('M32-2v24',.8),
 ...at('rotate(16 32 38)',P('steel','M13 28c1.5 4 9 5.8 19 5.8S49.5 32 51 28l2 22.5-7.5-7L41 57l-9-10.5L23 57l-4.5-13.5-7.5 7z',O(11,52.5,2.4),O(23,59,2.5),O(41,59,2.5),O(53,52.5,2.4)),P('crimson','M14 32.5c4 3 10 4.3 18 4.3s14-1.3 18-4.3l.4 5c-4 2.7-10.4 4-18.4 4s-14.4-1.3-18.4-4z'),P('steel','M32 36.2l2.6 2.9-2.6 2.9-2.6-2.9z')),
 P('steel','M4 66l5-3 2 5-4 2z'),P('steel','M50 68l4-4 3 4z')],
   register:[P('steel','M32-16l6 11v32H26V-5z'),...at('rotate(16 32 38)',P('steel','M9 25h46l5 34-11-9-6 17-11-15-11 15-6-17-11 9z'),P('red','M9 23h46l1.4 10H7.6z'))]},
  FORMAL_DUEL:{name:'Formal Duel',
   ceremonial:[P('iron',ring(32,28,27.5,23.5)),G(O(32,28,25.5),.6),...[0,90,180,270].map(a=>at(`rotate(${a} 32 28)`,P('crimson','M32-1.8l3 4.3-3 4.3-3-4.3z'))).flat(),
 ...at('rotate(-39 32 21)',...sword({y0:-14})),...at('rotate(39 32 21)',...sword({y0:-14}))],
   register:[...at('rotate(-40 32 32)',P('steel','M32-6l5 9v36H27V3z'),P('red','M19 39h26v6H19z'),P('steel','M29 45h6v17h-6z')),...at('rotate(40 32 32)',P('steel','M32-6l5 9v36H27V3z'),P('red','M19 39h26v6H19z'),P('steel','M29 45h6v17h-6z'))]},
  NEMESIS_CHALLENGE:{name:'Nemesis Challenge',
   ceremonial:[
 ...mir(P('crimson','M24 14C22 2 11-4 1 1c-6 3-8 11-7 20l5 14C-3 20 1 8 11 8c6 0 10 2 13 6z'),G('M20 7l-2.5 3M14 2.5l-1 4.5M7 2l1 5M1 5.5L4 10M-3 12l5 2.5M-4 20l5 .5',.9),
  P('steel','M26 30C27 17 21 9.5 12.5 9.5 4 9.5-1 17-1 27v27l11 8 2.5-15.5 9 3.5 3.5-7-8.5-.5.8-7.5H26z'),V('M17 32.5l9.5-1.8v3.3l-9.8 2z'),G('M3 25c0 10 0 18 .7 28M7 15.5c4-3 9-2 12 2',.9),H('M-1 41v13l11 8 2.5-15.5z',.28),P('steel',O(8.5,30,1.7)),P('steel',O(6,47,1.3))),
 P('steel','M32-10l4.2 44L32 70l-4.2-36z'),H('M32-10l4.2 44L32 70z',.42)],
   register:[...mir(P('red','M25 12C22 0 9-5 0 2c-5 4-6 12-5 20 4-8 9-12 16-12 6 0 10 1 14 2z'),P('steel','M26 32C26 18 21 12 12 12 3 12-2 19-2 29v25l13 9 3-14 9 3 3-8h-9l1-7h8z')),P('steel','M32-8l4.5 42L32 70l-4.5-36z')]},
  GRUDGE_MATCH:{name:'Grudge Match',
   ceremonial:[
 P('cloth','M17 44l-7 24 7-3 5 5 6-22z'),P('cloth','M47 44l7 24-7-3-5 5-6-22z'),G('M20 50l-4 13M44 50l4 13',.8),
 ...at('translate(-2.5 .5) rotate(-4 32 30)',P('wax','M30 2C21 0 13 5 9 12 2 17 1 26 4 33c0 9 6 16 14 18 4 4 9 5 14 3l-2-10 4-7-6-6 5-9-5-8z'),G('M26 10.5C17 12 11 20 12.5 31c1 8 6 13 13.5 14.5',1.3),G('M26 17C20.5 18.5 17.5 24 18.3 31c.7 5 3.7 8.5 7.7 9.8',.9)),
 ...at('translate(2.5-.5) rotate(5 32 30)',P('wax','M33 2c9-1 17 3 21 10 7 5 8 14 6 21 0 9-6 16-14 18-3 3.5-7 4.5-12 3.5l-2-10.5 4-7-6-6 5-9-5-8z'),G('M39 10.5C47 12 53 20 51.5 31c-1 8-6 13-13 14.5',1.3),G('M39 17c5 1.5 7.5 7 6.7 14-.7 5-3.5 8.5-7.2 9.8',.9)),
 P('wax','M28 56l4-2 3 4-4 3z'),
 ...at('rotate(180 32 21) translate(0 -9) ',P('steel','M32 -10L36 0V38H28V0z'),H('M32-10L28 0V38H32z'),G('M32 2v26',.8),P('iron','M29.8 42h4.4l.4 9h-5.2z'),P('steel','M22 37.5h20v4.8H22z'),P('steel',O(32,53.5,3.6)))],
   register:[...at('translate(-3 0)',P('red','M30 6C14 4 3 14 3 31c0 16 9 26 27 27l-3-13 6-8-8-7 7-9-6-8z')),...at('translate(3 0)',P('red','M34 6C50 4 61 14 61 31c0 16-9 26-27 27l-3-13 6-8-8-7 7-9-6-8z')),P('steel','M28 6h8v38l-4 14-4-14z'),P('steel','M19 0h26v7H19zM28.5-10h7V0h-7z')]},
  FEUD:{name:'Feud',
   ceremonial:[...at('translate(-11.5 1)',...sword({y0:-9,w:4,grip:'iron'})),...at('rotate(180 32 30) translate(-11.5 1)',...sword({y0:-9,w:4,grip:'iron'})),
 ...[19,25.5,32].flatMap((y,i)=>[P('cloth',`M11.5 ${y+3.5}c-.3-3 1.5-4 4-4.4l32-5.5c4.5-.7 6 4.8 2 5.8l-33 6.6c-2.7.5-4.7.3-5-2.5z`),G(Array.from({length:7},(_,j)=>`M${16+j*5} ${y+4.9-j*.9}l3-4.6`).join(''),.7)]),
 S('cloth','M50 27c6 3 9 10 5 18-1 3-1 5 1 8M50 28c3 6 2 11-2 16-2 3-2 6-1 9',2.7)],
   register:[P('steel','M20.5-8l5.5 9v38H15V1z'),P('steel','M43.5 70l-5.5-9V23h11v38z'),P('steel','M11 43h19v6H11zM17.5 49h6v14h-6z'),P('steel','M34 13h19v6H34zM40.5-1h6v14h-6z'),...[21,30,39].map(y=>P('red',`M9 ${y}l46-7v6.5l-46 7z`))]},
  TRIAL_OF_SUPREMACY:{name:'Trial of Supremacy',
   ceremonial:[
 ...at('rotate(41 32 30) translate(0 11)',...sword({y0:-4})),...at('rotate(-41 32 30) translate(0 11)',...sword({y0:-4})),
 ...at('translate(32 14) scale(.84) translate(-32 -33)',...coronet)],
   register:[...at('rotate(34 32 30) translate(0 10)',P('steel','M27.5 5h9v36h-9z'),P('red','M20 40h24v6H20z'),P('steel','M29 46h6v14h-6z')),...at('rotate(-34 32 30) translate(0 10)',P('steel','M27.5 5h9v36h-9z'),P('red','M20 40h24v6H20z'),P('steel','M29 46h6v14h-6z')),P('steel','M12 18L7-7l13 10L32-12 44 3 57-7l-5 25z'),P('red','M11 18h42v8H11z')]},
  BROTHERS_IN_ARMS:{name:'Brothers in Arms',
   ceremonial:(()=>{
 const o='M-14 0C-9 1.5-4 1.5 0-.5 4 1.5 9 1.5 14 0v13c0 11.5-6.5 18-14 22-7.5-4-14-10.5-14-22z',L1='translate(19 5) rotate(-7) scale(1.55)',R1='translate(45 5) rotate(7) scale(1.55)';
 const rim=(x:string)=>at(x,S('steel',o,2.6)),lens=clip(o,L1,clip(o,R1,P('dark','M-10-10H74V74H-10z')));
 return [at(L1,P('crimson',o)),at(R1,P('iron',o)),lens,rim(L1),rim(R1),clip('M-20 34H90V90H-20z',undefined,rim(L1)),
  ...at('translate(32 28) scale(.6) rotate(180) translate(-32 -26)',...sword({y0:-9,w:4.4}))].flat();})(),
   register:(()=>{const h='M-14 0h28v13c0 12-6.5 19-14 23-7.5-4-14-11-14-23z',L1='translate(19 6) scale(1.45)',R1='translate(45 6) scale(1.45)';const rim=(x:string)=>at(x,{...S('steel',h,4),edge:true});
 return [at(L1,P('red',h)),at(R1,V(h)),rim(L1),rim(R1),clip('M-20 32H90V90H-20z',undefined,rim(L1))].flat();})()},
  AGAINST_THE_ODDS:{name:'Against the Odds',
   ceremonial:[...at('translate(-21 0) rotate(-9 32 28)',...spear),...at('translate(21 0) rotate(9 32 28)',...spear),...spear,
 ...at('translate(46.5 32) rotate(4) scale(1.02)',...shield('crimson'),G('M0 5v21M-7 12h14',1.1)),...at('translate(17.5 32) rotate(-4) scale(1.02)',...shield('crimson'),G('M0 5v21M-7 12h14',1.1))],
   register:[...[9,32,55].map(x=>P('steel',`M${x-2.5}-8h5v9l5 9-7.5 19-7.5-19 5-9z`)),...[17,47].flatMap(x=>at(`translate(${x} 31)`,P('red','M-14 0h28v13c0 12-6.5 19-14 23-7.5-4-14-11-14-23z')))]},
  FAST_CASTLE_RACE:{name:'Fast Castle Race',
   ceremonial:[...mir(...wing),P('steel','M19 66l3-34h-4.5V13h7v5.5h4V13h7v5.5h4V13h7v19H42l3 34z'),G('M18.5 31.5h27',1),G('M23 39h6M35 39h6M22.5 45h4M37.5 45h4.5M22 51h4M38 51h4.5M21.5 57h3.5M39 57h4',.7),H('M36 32h6l3 34h-6z',.25),V('M30.5 22h3v7h-3z'),P('iron','M25 66V54a7 7 0 0 1 14 0v12z'),P('crimson','M27.2 66V54.2a4.8 4.8 0 0 1 9.6 0V66z'),G('M30.4 50v16M33.6 50v16M27.2 56h9.6M27.2 61h9.6',.9),P('steel','M31.2 13V-6h1.6v19z'),P('cloth','M33-6c7-2 11 3 20 0-4 3-4 4-3 7-7 2-11-2-17 1z')],
   register:[...mir(P('steel','M20 24C14 14 4 9-7 11c3 5 5 6 8 7-2 1-3 1-5 .5 3 5 5 6.5 8 7-1 1-2 1-4 1 4 6 9 8 20 7z')),P('steel','M15 66l3-30h-5V14h9v7h6v-7h8v7h6v-7h9v22h-5l3 30z'),P('red','M24 66V52a8 8 0 0 1 16 0v14z')]},
  WONDER_RACE:{name:'Wonder Race',
   ceremonial:[
 ...[-60,-30,0,30,60].flatMap(a=>at(`rotate(${a} 32 2)`,P('iron',a%60?'M31.2-14h1.6l.6 8h-2.8z':'M30.7-17h2.6l.8 11h-4.2z'))),
 P('steel','M5 50h54v13H5z'),P('steel','M13 31h38v17H13z'),P('steel','M21 14h22v15H21z'),P('steel','M2 62h60v6H2z'),P('steel','M3 47.5h58v3.5H3zM11 28.5h42V32H11zM19 11.5h26V15H19z'),
 ...[11,22.5,34,45.5].flatMap(x=>[V(`M${x} 62v-5a3.7 3.7 0 0 1 7.4 0v5z`)]),...[18.5,28.3,38.1].flatMap(x=>[V(`M${x} 47.5V41a3.7 3.7 0 0 1 7.4 0v6.5z`)]),P('crimson','M28 28.5V22a4 4 0 0 1 8 0v6.5z'),
 P('iron','M26 7h12l-2 4.5h-8z'),P('crimson','M32-7c1 4 5.5 5.5 5.5 10 0 3-2 4.5-5.5 4.5S26.5 6 26.5 3c0-3 2-4 2.5-6 1 1 1.5 1.5 2 1.5 0-2 .3-3.5 1-5.5z'),G('M4 65h56',.7)],
   register:[P('steel','M2 48h60v18H2z'),P('steel','M11 30h42v18H11z'),P('steel','M20 13h24v17H20z'),V('M9 66v-6a5 5 0 0 1 10 0v6zM27 66v-6a5 5 0 0 1 10 0v6zM45 66v-6a5 5 0 0 1 10 0v6zM19 48v-6a4.5 4.5 0 0 1 9 0v6zM36 48v-6a4.5 4.5 0 0 1 9 0v6z'),P('red','M32-12c2 7 9 9 9 17 0 5-3 8-9 8s-9-3-9-8c0-5 3-7 4-10 2 2 3 3 4 3 0-4 0-6 1-10z')]},
  THE_LAST_CONTEST:{name:'The Last Contest',
   ceremonial:[
 P('steel','M1 66V27C1 7 14-9 32-9S63 7 63 27v39H52V28C52 13 44 2 32 2S12 13 12 28v38z'),
 G('M1 40h11M1 53h11M52 40h11M52 53h11M2 23l10 2.5M62 23l-10 2.5M7 8l8 6.5M57 8l-8 6.5M17.5-3l5 8.5M46.5-3l-5 8.5',1),G('M4.5 64V27.5C4.5 9 16.5-5.5 32-5.5S59.5 9 59.5 27.5V64',.6),
 P('steel','M26.5-12h11l-2.5 17h-6z'),P('crimson','M29-9.5h6l-1.7 12h-2.6z'),
 ...at('translate(-8.5 13.5) rotate(180 32 26) scale(1) ',at('translate(9.6 7.8) scale(.7)',...sword({y0:-12,w:4.6}))),...at('translate(8.5 13.5) rotate(180 32 26)',at('translate(9.6 7.8) scale(.7)',...sword({y0:-12,w:4.6}))),
 P('steel','M-3 63h70v6H-3z'),P('crimson','M2 65h60v2H2z')],
   register:[P('steel','M0 66V28C0 6 14-9 32-9S64 6 64 28v38H53V28C53 13 44 2.5 32 2.5S11 13 11 28v38z'),P('red','M25.5-12h13L36 7h-8z'),...[23.5,40.5].flatMap(x=>[P('steel',`M${x-3.5} 26h7v28l-3.5 8-3.5-8z`),P('steel',`M${x-7.2} 20.5h14.4v5.5h-14.4z`),P('red',`M${x-2.3} 11h4.6v9.5h-4.6z`)]),P('steel','M-3 63h70v7H-3z')]},
  BATTLE_TO_THE_DEATH:{name:'Battle to the Death',
   ceremonial:[
 ...at('translate(-13 6) rotate(180 32 28)',...sword({y0:-7,w:4.8,grip:'iron'})),
 ...at('translate(15 0)',P('iron','M29 30h6.5l-1.7 36h-3.2z'),G('M29.5 38l5.2 1.5M29.8 45l4.6 1.5M30 52l4 1.5',.8),P('steel','M22.5 17h19l-4 14h-11z'),G('M23.5 21h17M25.5 27.5h13',.8),H('M34 17h7.5l-4 14H33z',.3),
  P('char','M24 17c-1-4 1-7 4-8 1-3 5-4 7-1 4 0 6 4 5 9z'),S('ember','M27.5 14.5l2.5-2.5 1.5 2.5 3-3.5 2 3',1.1),
  S('smoke','M32 7C24 1 41-4 33-10c-3-2.6-4-4-2.5-7',3.2),S('smoke','M37 6c5-4-1-7 2-11',1.9)),
 P('steel','M-2 64h68v5.5H-2z'),P('crimson','M3 65.8h58v1.9H3z')],
   register:[P('steel','M12 14h13v36l-6.5 12L12 50z'),P('steel','M5 7h27v7.5H5z'),P('red','M15-9h7V7h-7z'),P('steel','M44 32h8l-2 32h-4z'),P('steel','M37 17h22l-5 15H42z'),V('M39 17c0-6 4-9 9-9s9 3 9 9z'),S('steel','M48 7C38 0 57-5 47-14',5),P('red','M-2 62h68v7H-2z')]},
};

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
};
const registerSteel=['#f1f3f5','#cdd1d6','#a4a9b1'];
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

export interface ChallengeProps {id:string;form:'ceremonial'|'register';height:number;children?:(name:string|null)=>ReactNode}
export default function Challenge({id,form,height,children}:ChallengeProps){
  const own='challenge-'+useId().replace(/[^\w-]/g,''),known=Object.hasOwn(challenges,id)?challenges[id]:null,flat=form==='register';
  const layers=known?.[form]??[];
  return <>{known&&<svg className="challenge-insignia" data-challenge={form} viewBox="-10 -18 84 90" width={Math.round(height*84/90)} height={height} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
    <defs>{materials(layers).map(m=><Fragment key={m}><linearGradient id={`${own}.${m}`} gradientUnits="userSpaceOnUse" x1="8" y1="-10" x2="54" y2="68">
      {(flat&&m==='steel'?registerSteel:finishes[m].tones).map((tone,i,all)=><stop key={i} offset={i/(all.length-1)} stopColor={tone}/>)}</linearGradient>
      {!flat&&<Bevel id={`${own}.f-${m}`} finish={finishes[m]}/>}</Fragment>)}</defs>
    <Shapes layers={layers} own={own+'.c'} flat={flat}/></svg>}{children?.(known?.name??null)}</>;
}
