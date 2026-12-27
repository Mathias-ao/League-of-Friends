import {at,clip,coronet,Forged,G,mir,O,P,ring,S,sword,V,type Layer,type Material} from './forge';
import type {RelationshipMark} from '../domain/warRoomPresentation';

/** The insignias of the three relationship tracks (design 10 §3): a shield for Bond, swords for Rivalry, a skull for Hostility.
 * Each public milestone adds craftsmanship to the same symbol, and the fourth is the culmination. */
const heater='M8 4C16 6 25 5.5 32 1 39 5.5 48 6 56 4v24C56 47 45 58 32 66 19 58 8 47 8 28z',field='M13.5 9.5C20 10.5 27 10 32 7c5 3 12 3.5 18.5 2.5V28c0 15.5-8.5 24.5-18.5 31.5C22 52.5 13.5 43.5 13.5 28z';
const small=(scale:number,...l:(Layer|Layer[])[])=>at(`translate(32 29) scale(${scale}) translate(-32 -32)`,...l);
const shield=(scale:number,m:Material,...charge:Layer[])=>small(scale,P('steel',heater),P(m,field),...charge);
const crossed=(scale:number,grip:Material,y0=-14)=>small(scale,at('rotate(-39 32 28)',...sword({y0,grip})),at('rotate(39 32 28)',...sword({y0,grip})));
/** Two branches that open towards the top. */
const branches=(m:Material)=>mir(S(m,'M30 63C12 60-1 47-1 28',1.6),...Array.from({length:8},(_,i)=>{
  const a=(82-i*13.5)*Math.PI/180,x=32-33*Math.cos(a),y=30+33*Math.sin(a);
  return at(`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(-82+i*13.5).toFixed(1)}) scale(.86)`,P(m,'M0 0C-7-1.5-10-7-9-13-3-11 0-6 0 0z','M0 0C5-3.5 6-9 3.5-14-.5-11-1.5-5 0 0z'));}).flat());
const crown=(m:Material,gem:Material)=>at('translate(32 -7) scale(.5) translate(-32 -34)',...coronet.map(part=>'l' in part||!part.m?part:{...part,m:part.m==='crimson'?gem:m}));
const skull=(eyes?:Material):Layer[]=>[
  P('bone','M20 45h24l-1.5 12c-2.5 3.2-6.4 4.5-10.5 4.5S24 60.2 21.5 57z'),G('M27 50v9M32 50v10M37 50v9',.9),
  P('bone','M32-2C17-2 7 8 7 22c0 7 2.6 11.5 6.5 14.4 1.6 1.2 1.7 3 1.7 5V46c4 2.4 10 3.4 16.8 3.4S44.8 48.4 48.8 46v-4.6c0-2 .1-3.8 1.7-5C54.4 33.5 57 29 57 22 57 8 47-2 32-2z'),
  V('M14.5 24c3-3.5 10-3.2 13 .8.8 5.5-2 9.7-6.5 9.7S14 30 14.5 24zM49.5 24c-3-3.5-10-3.2-13 .8-.8 5.5 2 9.7 6.5 9.7S50 30 49.5 24z','M32 32l3.6 8.5c-1 1.2-2.4.8-3.6-.6-1.2 1.4-2.6 1.8-3.6.6z'),
  ...(eyes?[P(eyes,O(21.5,29,2.4),O(42.5,29,2.4))]:[]),G('M44 1c-2 4 1 6-1.5 10',.9)];
const heads=(scale:number,...l:Layer[])=>small(scale,...l);
const pair=(()=>{const L='translate(20 7) rotate(-8) scale(.74) translate(-32 0)',R='translate(44 7) rotate(8) scale(.74) translate(-32 0)';
  return [at(L,P('azure',heater)),at(R,P('iron',heater)),clip(heater,L,clip(heater,R,P('azure','M-20-20H90V90H-20z'))),at(L,S('steel',heater,5)),at(R,S('steel',heater,5)),clip('M-20 34H90V90H-20z',undefined,at(L,S('steel',heater,5)))].flat();})();

type Track=RelationshipMark['track'];
export const reliefs:Readonly<Record<Track,readonly [Layer[],Layer[],Layer[],Layer[]]>>={
  bond:[
    shield(.74,'azure',P('steel',O(32,30,6.5)),G(O(32,30,3.5),.8)),
    shield(.86,'azure',P('steel',ring(25,30,9.5,6)),P('steel',ring(39,30,9.5,6)),{...P('steel','M33.7 23.5l2.3-2.6 3.5 2.5-2.2 2.6z')}),
    [...at('translate(0 -9) rotate(180 32 30)',...sword({y0:-19,w:4.2,grip:'azure'})),...shield(.84,'azure',P('steel','M13.6 35L32 20.5 50.4 35v9.5L32 30 13.7 44.5z'),P('steel',O(32,45,3.2)))],
    small(.95,...branches('gilt'),...small(.96,...pair),...crown('gilt','azure'))],
  rivalry:[
    crossed(.74,'iron',-8),
    [...small(.9,P('iron',O(32,30,24)),P('crimson',O(32,30,20)),G(O(32,30,13),.9)),...crossed(.92,'iron')],
    [...shield(.84,'crimson'),...crossed(1,'crimson',-16)],
    small(.95,...branches('gilt'),...shield(.78,'crimson'),...crossed(.9,'crimson',-14),...crown('gilt','crimson'))],
  hostility:[
    heads(.7,...skull()),
    [...at('rotate(-42 32 30)',...sword({y0:-18,grip:'dark'})),...heads(.78,...skull())],
    [...crossed(1.06,'dark',-18),...heads(.78,...skull())],
    small(.95,...branches('iron'),...crossed(.95,'dark',-18),...heads(.76,...skull('ember')),...at('translate(0 5)',...crown('iron','crimson')))],
};
const bold=(m:Material)=>[P('steel',heater),P(m,field)];
const blade=at('translate(0 2)',P('steel','M32-14l5 9v38H27V-5z'),P('red','M19 33h26v6.5H19z'),P('steel','M28.8 40h6.4v17h-6.4z'));
/** The same three symbols for seals, rows and threads. */
export const marks:Readonly<Record<Track,Layer[]>>={bond:[...bold('azure'),P('steel','M29 8h6v50h-6z','M14 25h36v6H14z')],rivalry:[...at('rotate(-40 32 30)',...blade),...at('rotate(40 32 30)',...blade)],
  hostility:[P('bone','M32-6C14-6 4 6 4 21c0 8 4 13 9 16v10h7l1 13h22l1-13h7V37c5-3 9-8 9-16C60 6 50-6 32-6z'),V(O(20.5,24,7.5),O(43.5,24,7.5),'M32 33l5 9H27z')]};
const topped=(layers:Layer[])=>[...at('translate(32 36) scale(.8) translate(-32 -30)',...layers),...at('translate(32 -7) scale(.62) translate(-32 -30)',P('gilt','M10 46L6 16l13 11L32 9l13 18 13-11-4 30z'))];

/** `relief` for prominent places, `mark` for small ones. The fourth milestone is crowned in both. */
export default function Relationship({track,stage,form,height}:{track:Track;stage:number;form:'relief'|'mark';height:number}){
  const step=Math.max(1,Math.min(4,stage));
  return <Forged name="relationship" mark={form} flat={form==='mark'} height={height} layers={form==='relief'?reliefs[track][step-1]:step===4?topped(marks[track]):marks[track]}/>;
}
