import type {ReactNode} from 'react';
import type {Category} from '../domain/statistics';

/** Original drawings of the Imperial Record Office. They load apart from the page and are always decorative. */
const Metal=({id,stops,...line}:{id:string;stops:string[];x1?:number;y1?:number;x2?:number;y2?:number})=>
  <linearGradient id={id} x1={line.x1??0} y1={line.y1??0} x2={line.x2??0} y2={line.y2??1}>{stops.map((color,index)=><stop key={index} offset={index/(stops.length-1)} stopColor={color}/>)}</linearGradient>;
const ink='#2a1a0f';

const ear=(x:number,y:number,turn:number,size=1)=><g key={`${x}${turn}`} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
  <path d="M0 22V-6" stroke="#a8741f" strokeWidth="1.3"/>
  {[0,1,2,3].map(row=><g key={row} transform={`translate(0 ${-row*4.6})`}><path d="M0 1C-5-.4-5.6-5-4.2-8-1.4-6.4-.2-3.4 0 1z" fill="url(#ro-wheat)"/><path d="M0 1C5-.4 5.6-5 4.2-8 1.4-6.4.2-3.4 0 1z" fill="#c48a2b"/></g>)}
  <path d="M0-13C-2.4-16-2-20 0-23 2-20 2.4-16 0-13z" fill="url(#ro-wheat)"/><path d="M-3-20-5-29M0-22V-33M3-20 5-29" stroke="#dcae52" strokeWidth=".7"/></g>;
const coins=(x:number,y:number,count:number)=>Array.from({length:count},(_,index)=><g key={x+'-'+index} transform={`translate(${x} ${y-index*4})`}>
  <path d="M-8 0v3.6c0 1.9 3.6 3.4 8 3.4s8-1.5 8-3.4V0z" fill="url(#ro-coin)" stroke={ink} strokeWidth=".6"/><path d="M-6 2.6v3M-3 3.4v3M0 3.6v3.2M3 3.4v3M6 2.6v3" stroke="#6f4511" strokeWidth=".6"/>
  <ellipse rx="8" ry="3.4" fill="#e9c064" stroke={ink} strokeWidth=".6"/><ellipse rx="5.4" ry="2.1" fill="none" stroke="#9a6a1f" strokeWidth=".7"/></g>);

const instruments:Record<Category|'Records',ReactNode>={
  Opening:<>
    <defs><Metal id="ro-page" stops={['#fbefcf','#e2c893']}/><Metal id="ro-page2" x2={1} y2={0} stops={['#b99a64','#f3e3b9','#ead4a0']}/><Metal id="ro-feather" x2={1} stops={['#fffaf0','#d9c8a6','#9c8763']}/><Metal id="ro-hide" stops={['#8d3429','#4c1511']}/></defs>
    <path d="M5 33 36 39 67 33V60L36 66 5 60z" fill="url(#ro-hide)" stroke={ink}/><path d="M8 31C18 28 29 30 36 36V62C28 57 18 55 8 58z" fill="url(#ro-page)" stroke={ink} strokeWidth=".9"/>
    <path d="M64 31C54 28 43 30 36 36V62C44 57 54 55 64 58z" fill="url(#ro-page2)" stroke={ink} strokeWidth=".9"/>
    <path d="M8 58.6C18 55.6 28 57.6 36 62.8 44 57.6 54 55.6 64 58.6" stroke="#c7a76c" strokeWidth="1.4"/><path d="M13 36.5h5v6h-5z" fill="#9b3a2c"/><path d="M14.4 41.4 15.5 37.8 16.6 41.4" stroke="#f3d68b" strokeWidth=".8"/>
    <path d="M20 37.2C24 37.4 28 38.8 32 41M20 41C24 41.2 28 42.6 32 44.8M13 46C20 45 27 46.6 32 49.2M13 50C20 49 27 50.6 32 53.2M40 41C45 38.6 51 37.2 59 37.4M40 45C45 42.6 51 41.2 59 41.4M40 49C45 46.6 50 45.4 54 45.2" stroke="#7d5c33" strokeWidth=".9"/>
    <path d="M44.5 53C45.8 43 49 32 56 19 59 13 62 8 66 4 67 13 65 22 60 30 56.6 35.8 52 40.6 48 44.6z" fill="url(#ro-feather)" stroke={ink} strokeWidth=".9"/>
    <path d="M43.6 57C46 43 53 26 65 6" stroke="#8b7349" strokeWidth="1.1"/><path d="M50.4 38.8 59 29.5M52.6 33.4 62.4 23.4M55.2 28 64.6 17M58.4 22 65.6 11.6M48.6 43 55 36.6" stroke="#a8946d" strokeWidth=".6"/><path d="M43.4 58.4 44.6 52.4 46.6 53z" fill={ink}/>
    <path d="M33 62v8l3-2.4L39 70v-8z" fill="#8d2b22" stroke={ink} strokeWidth=".7"/></>,
  Economy:<>
    <defs><Metal id="ro-wheat" stops={['#f7dc8c','#d39c38']}/><Metal id="ro-coin" x2={1} y2={0} stops={['#8a5a1b','#ecc566','#a8701f']}/></defs>
    <path d="M19 66C21 56 24 50 27 45L31 45C34 50 37 57 39 66 32 69 25 69 19 66z" fill="#c08a32" stroke={ink} strokeWidth=".9"/><path d="M23.5 66 28 47M27.5 67.4 28.8 47M31.5 67.4 29.6 47M35 66 30.4 47" stroke="#7f561a" strokeWidth=".8"/>
    <g fill="none">{ear(13,30,-34,.86)}{ear(45,30,34,.86)}{ear(20,25,-18,.95)}{ear(38,25,18,.95)}{ear(29,24,0,1.05)}</g>
    <path d="M22.4 47.4C27 50 31.6 50 36 47.4L35.4 42.6C31.4 44.8 27 44.8 23 42.6z" fill="#8d2b22" stroke={ink} strokeWidth=".9"/><path d="M24 44.8C27.4 46.4 31.2 46.4 34.6 44.8" stroke="#d98a72" strokeWidth=".8"/>
    {coins(49,63,2)}{coins(61,62,4)}<g transform="translate(50 52)"><ellipse rx="7.4" ry="6.8" fill="#e2b250" stroke={ink} strokeWidth=".8"/><ellipse rx="5.2" ry="4.7" fill="none" stroke="#91601b" strokeWidth=".8"/><path d="M-2.6 1.6V-1.8L-1 0 0-2.6 1 0 2.6-1.8V1.6z" fill="#91601b"/></g></>,
  Military:<>
    <defs><Metal id="ro-steel" x2={1} y2={.4} stops={['#eef0ec','#9aa09f','#4a4f50','#2c2f30']}/><Metal id="ro-steel2" stops={['#b9bebb','#4c5152']}/><Metal id="ro-brass" x2={1} stops={['#f3d487','#a8762c','#5f3d12']}/><Metal id="ro-plume" stops={['#d1493a','#6c1612']}/></defs>
    <path d="M30 13C32 4 43 0 52 4 62 8.6 68 20 66 34 64.6 42.6 61 48 58 51 60 41 58 31 52 24 46 17 38 14 30 13z" fill="url(#ro-plume)" stroke={ink} strokeWidth=".9"/>
    <path d="M34 11.4C45 8.4 56 15 61 31M38 7.6C50 6.4 60 16 63.4 30M42 14C50 17 57 27 59 41" stroke="#f09a80" strokeWidth=".8"/>
    <path d="M12 33C12 19 22 11.6 33 11.6 46 11.6 55 21 55 34 55 44 53.6 51 56 60 48 66 37 67.4 27 65L24 54 14 49 10.6 41z" fill="url(#ro-steel)" stroke={ink}/>
    <path d="M33 11.6C41 16 45.6 24 46 34 46.4 45 45 55 48 63.6" stroke="#2f3334" strokeWidth=".9"/><path d="M31.6 11.8C39 16.4 43.4 24 44 34" stroke="#fff" strokeOpacity=".55" strokeWidth=".9"/>
    <path d="M10.6 34.6 37 30.4C39.4 36 39.6 43 37.6 49.4L25 55 14 49.6 7.6 42.4z" fill="url(#ro-steel2)" stroke={ink} strokeWidth=".9"/><path d="M12 36.8 34 33.4 33.6 36.2 12 39.4z" fill="#120d0b"/>
    <path d="M14 42.6v4M17.6 42v6M21.2 41.4v8M24.8 40.8v9" stroke="#1b1614" strokeWidth="1.2"/><circle cx="39" cy="35" r="3.4" fill="url(#ro-brass)" stroke={ink} strokeWidth=".8"/>
    <path d="M26.6 61.4C37 64 47.6 62.6 55.4 57L56.6 62C48 68.6 36.6 70 27.6 67z" fill="url(#ro-brass)" stroke={ink} strokeWidth=".8"/><path d="M12.6 30.4 45.8 25.6" stroke="#d6aa55" strokeWidth="1.5"/>
    <g fill="#f0d48c">{[[31,65],[38,65.6],[45,64.4],[51.6,61.4]].map(([x,y])=><circle key={x} cx={x} cy={y} r=".9"/>)}</g></>,
  'Map Presence':<>
    <defs><Metal id="ro-chart" x2={1} stops={['#f6e6bd','#d2b27a']}/><Metal id="ro-arm" x2={1} y2={0} stops={['#f6da92','#a9762b']}/></defs>
    <path d="M4 38 22 33 40 39 58 33 68 37 65 64 48 68 31 62 13 67 5 62z" fill="url(#ro-chart)" stroke={ink} strokeWidth=".9"/><path d="M22 33 20.4 65M40 39 39 65M58 33 57 66" stroke="#a98a55" strokeWidth=".8"/>
    <path d="M7 50C13 45 17 52 23 48 28 45 28 41 34 42 40 43 38 50 45 50 52 50 52 43 61 44" stroke="#4d6f78" strokeWidth="1.7"/><path d="M10 59 13 54.6 16 59zM15 60 18 55.8 21 60z" fill="#7b5a34"/><path d="M47 60c0-3 2-4.6 3.6-4.6S54 57 54 60z" fill="#5f7043"/>
    <path d="M24 57 29 54 34 57.6 41 56" stroke="#8d2b22" strokeWidth="1.2" strokeDasharray="2.4 1.8"/><path d="M41.8 53.6 45.4 57.2M45.4 53.6 41.8 57.2" stroke="#8d2b22" strokeWidth="1.5"/>
    <path d="M33.4 12 37 14 24.4 48 20.6 55 21.4 47z" fill="url(#ro-arm)" stroke={ink} strokeWidth=".9"/><path d="M40.6 12 37 14 47.6 45 52 52.6 51 44z" fill="url(#ro-arm)" stroke={ink} strokeWidth=".9"/>
    <path d="M28.4 31.4C34 34.6 40 34.6 46 31.4" stroke="url(#ro-arm)" strokeWidth="2.6"/><path d="M28.4 33C34 36 40 36 46 33" stroke={ink} strokeWidth=".7"/><circle cx="37" cy="12" r="5.6" fill="url(#ro-arm)" stroke={ink} strokeWidth=".9"/><circle cx="37" cy="12" r="2" fill="#5d3d13"/><path d="M35.4 2h3.2v5h-3.2z" fill="url(#ro-arm)" stroke={ink} strokeWidth=".8"/></>,
  Execution:<>
    <defs><Metal id="ro-frame" x2={1} y2={0} stops={['#6d4615','#f4d68c','#b17e31','#5c3a10']}/><Metal id="ro-glass" x2={1} y2={0} stops={['#dfeceb','#8fa5a6','#e9f2ef']}/><Metal id="ro-sand" stops={['#f7dc96','#cf9438']}/></defs>
    <path d="M24 13C24 25 32 30 34.6 36 32 42 24 47 24 59H48C48 47 40 42 37.4 36 40 30 48 25 48 13z" fill="url(#ro-glass)" fillOpacity=".34" stroke="#c9d6d3" strokeWidth="1.1"/>
    <path d="M27.4 23H44.6C42.6 28.6 38 31.4 36 35.4 34 31.4 29.4 28.6 27.4 23z" fill="url(#ro-sand)"/><path d="M36 35v14" stroke="#f3cf7d" strokeWidth="1.2"/><path d="M25.4 58.6C26.6 53.6 32 51.6 36 47.6 40 51.6 45.4 53.6 46.6 58.6z" fill="url(#ro-sand)"/>
    <path d="M27 16C27.4 22 29.4 25.6 31.6 28M27 56C27.4 50 29.4 46.4 31.6 44" stroke="#fff" strokeOpacity=".75" strokeWidth="1.2"/>
    <g stroke={ink} strokeWidth=".8" fill="url(#ro-frame)">{[18,50].map(x=><path key={x} d={`M${x+.6} 12h2.8l.6 7-1.4 3 1 11h-1.2l1.6 3-1.6 3h1.2l-1 11 1.4 3-.6 7h-2.8l-.6-7 1.4-3-1-11h1.2l-1.6-3 1.6-3h-1.2l1-11-1.4-3z`}/>)}
      <path d="M14 7.6h44v5H14zM17 4h38v3.6H17zM14 59.4h44v5H14zM17 64.4h38V68H17z"/></g><path d="M16 9.2h40M16 61h40" stroke="#fdeab8" strokeOpacity=".7" strokeWidth=".8"/><circle cx="36" cy="10" r="1.4" fill="#8d2b22"/><circle cx="36" cy="62" r="1.4" fill="#8d2b22"/></>,
  Records:<>
    <defs><Metal id="ro-charter" x2={1} stops={['#fbeecb','#d8bb82']}/><Metal id="ro-rod" x2={1} y2={0} stops={['#6d4615','#f0cf82','#8a5a1b']}/><Metal id="ro-wax" x2={1} stops={['#d14a3a','#8a221a','#54100c']}/></defs>
    <path d="M14 10H58V54C52 57 46 52 40 55 33 58 26 53 20 56 17.6 57 15.6 56.6 14 56z" fill="url(#ro-charter)" stroke={ink} strokeWidth=".9"/><g stroke={ink} strokeWidth=".8" fill="url(#ro-rod)"><path d="M10 6.6h52v6H10z"/><circle cx="9" cy="9.6" r="4"/><circle cx="63" cy="9.6" r="4"/></g>
    <path d="M20 18h8v9h-8z" fill="#8d2b22"/><path d="M21.6 25.4 24 19.6 26.4 25.4M22.4 23.6h3.2" stroke="#f3d68b" strokeWidth=".9"/><path d="M31.4 19.4H52M31.4 23H50M31.4 26.6H52M20 31.4H52M20 35H49M20 38.6H33M20 42.2H31M20 45.8H32" stroke="#7d5c33" strokeWidth=".95"/>
    <path d="M40 52 35.6 69 40.6 66 43 70.6 47 56zM50 52 55 69 50 66.4 47.6 70.6 44 56z" fill="#a8762c" stroke={ink} strokeWidth=".7"/>
    <path d="M45 35.4C48 34.4 50.4 36 52.6 37 55.6 38 57 40.6 57 43.4 58.4 46 57.4 49 55.4 51 54.4 54 51.4 55.4 48.6 55.6 46 57.2 42.6 56.8 40.4 55 37.4 54.4 35.4 52 35.2 49.2 33.4 46.6 34 43.4 35.8 41.2 36.4 38.4 39 36.6 41.8 36.6 42.8 35.8 44 35.4 45 35.4z" fill="url(#ro-wax)" stroke={ink} strokeWidth=".9"/>
    <circle cx="45.8" cy="46" r="7.4" fill="none" stroke="#f0a18c" strokeOpacity=".7" strokeWidth=".9"/><path d="M41.4 49V43.4L43.8 45.8 45.8 41.8 47.8 45.8 50.2 43.4V49z" fill="#f6c0ab" fillOpacity=".85"/></>,
};

export function Instrument({name}:{name:Category|'Records'}){
  return <svg className="office-instrument" viewBox="0 0 72 72" fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">{instruments[name]}</svg>;
}

const roll=(x:number,y:number,turn:number,length:number)=><g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}><path d={`M-7 0V${-length}h14V0z`} fill="url(#rs-roll)" stroke="#3a2514"/><ellipse cy={-length} rx="7" ry="3" fill="#ecd7a6" stroke="#3a2514"/><ellipse cy={-length} rx="3" ry="1.2" fill="#9b7a47"/></g>;
/** A scribe before an open ledger in morning light. Shown while the Season has no eligible Battle. */
export function Scriptorium(){
  return <svg className="office-scriptorium" viewBox="0 0 900 420" preserveAspectRatio="xMidYMid slice" fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
    <defs><Metal id="rs-wall" x2={1} y2={.3} stops={['#20150e','#4a3420','#2b1c12','#120c08']}/><Metal id="rs-sky" stops={['#fff3cf','#f6d391','#d59a56']}/><Metal id="rs-beam" x2={1} stops={['#ffe6a8','#ffd98c']}/><Metal id="rs-desk" stops={['#6b4426','#2c190d']}/><Metal id="rs-robe" x2={1} y2={.2} stops={['#a24a35','#6b2219','#30100c']}/>
      <Metal id="rs-paper" stops={['#fff4d2','#dcbf86']}/><Metal id="rs-roll" x2={1} y2={0} stops={['#f0dcae','#a98754']}/><Metal id="rs-brass" x2={1} stops={['#f7d98e','#8c5d20']}/>
      <linearGradient id="rs-fade" x1="0" y1="0" x2="1" y2=".75"><stop offset="0" stopColor="#ffe9b4" stopOpacity=".55"/><stop offset="1" stopColor="#ffd98c" stopOpacity="0"/></linearGradient><filter id="rs-soft" x="-.2" y="-.2" width="1.4" height="1.4"><feGaussianBlur stdDeviation="13"/></filter>
      <linearGradient id="rs-face" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#f0c08d"/><stop offset="1" stopColor="#7a4a2a"/></linearGradient><linearGradient id="rs-hood" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stopColor="#9c4431"/><stop offset=".4" stopColor="#5c1e15"/><stop offset="1" stopColor="#240b07"/></linearGradient></defs>
    <path d="M0 0h900v420H0z" fill="url(#rs-wall)"/><path d="M0 70h900M0 140h900M0 210h900M0 280h900M90 0v70M330 0v70M520 0v70M700 0v70M40 70v70M400 70v70M600 70v70M800 70v70M340 140v70M500 140v70M720 140v70M60 210v70M420 210v70M620 210v70M840 210v70" stroke="#0a0604" strokeOpacity=".4"/>
    <path d="M120 330V130a78 98 0 0 1 156 0v200z" fill="#6f573a"/><path d="M134 322V132a64 84 0 0 1 128 0v190z" fill="url(#rs-sky)"/><circle cx="222" cy="156" r="20" fill="#fffbe8"/>
    <path d="M134 262c24-22 40-8 58-20s44-14 70 2v78H134z" fill="#a9804b" fillOpacity=".75"/><path d="M168 262v-26l7-9 7 9v26M186 262v-16h16v16" fill="#8a6638"/>
    <path d="M198 48v274M134 136h128M134 204h128M134 268h128M166 62v260M230 62v260" stroke="#33220f" strokeWidth="3.4"/><path d="M108 322h180v14H108z" fill="#8c7048"/>
    <path d="M262 92 720 420H250V322z" fill="url(#rs-fade)" filter="url(#rs-soft)"/>
    <path d="M700 118h160v10H700zM700 206h160v10H700z" fill="#4c301b"/><g stroke="#150c07">{[['#6b2219',704,58],['#3f4a33',720,50],['#7a5227',734,62],['#2f4550',752,54],['#6b2219',768,60],['#85602f',786,46]].map(([color,x,height])=><path key={x} d={`M${x} 118v-${height}h13v${height}z`} fill={color as string}/>)}</g>
    <g>{[718,744,770,796,824].map((x,index)=><g key={x}><circle cx={x} cy={194-(index%2)*3} r="11" fill="url(#rs-roll)" stroke="#2a190d"/><circle cx={x} cy={194-(index%2)*3} r="4.4" fill="#8b6a3b"/></g>)}</g>
    <path d="M532 348C520 306 530 262 552 236 566 220 612 214 634 232 664 258 676 306 676 348z" fill="url(#rs-robe)"/>
    <path d="M544 176C542 184 536 192 533 199 532 202 535 203 538 203L538 209 541 211 540 216C540 222 546 224 554 222L566 232 588 220 584 172 562 160z" fill="url(#rs-face)"/>
    <path d="M541 184 551 182M542 189C545 187 548 187 550 189M541 212 548 211" stroke="#4d2a14" strokeWidth="1.5"/><path d="M540 214C538 230 546 246 556 252 566 246 572 230 568 216 560 222 550 222 540 214z" fill="#e6d9bf"/><path d="M546 224C546 234 550 242 555 247M556 225C557 233 558 240 558 246" stroke="#b5a282" strokeWidth="1"/>
    <path d="M542 178C540 158 556 144 580 144 608 145 622 168 620 196 619 218 626 230 640 242 612 262 576 258 560 240 572 226 576 206 570 188 566 178 554 172 542 178z" fill="url(#rs-hood)"/><path d="M542 178C554 172 566 178 570 188 576 206 572 226 560 240" stroke="#d98a63" strokeOpacity=".75" strokeWidth="1.8"/>
    <path d="M588 250C566 262 546 280 520 292L496 297 498 308C532 314 574 310 606 290 624 278 620 246 588 250z" fill="url(#rs-hood)"/><path d="M588 250C566 262 546 280 520 292L496 297" stroke="#e09a70" strokeOpacity=".8" strokeWidth="1.8"/><path d="M512 295C518 300 520 306 518 311M560 272C566 282 566 296 560 308M584 256C598 268 602 282 596 296" stroke="#1d0805" strokeOpacity=".6" strokeWidth="1.8"/>
    <path d="M500 296C492 291 484 292 479 297L474 302 480 304 486 308 499 307z" fill="url(#rs-face)"/><path d="M640 250C658 276 664 314 662 344M620 292C626 310 628 328 626 344" stroke="#1d0805" strokeOpacity=".55" strokeWidth="2.4"/>
    <path d="M320 336 420 322H700L760 336V352H320z" fill="url(#rs-desk)" stroke="#170c06" strokeWidth="2"/><path d="M338 352h404v68H338z" fill="#2a180d"/><path d="M356 364h116v56H356zM484 364h116v56H484zM612 364h112v56H612z" stroke="#573720" strokeWidth="2"/><path d="M322 338H758" stroke="#d8a765" strokeOpacity=".6" strokeWidth="1.6"/>
    <path d="M356 330 384 296 462 304 540 296 566 330 462 340z" fill="#5a1d15" stroke="#1c0a07" strokeWidth="1.6"/><path d="M364 326 388 292C414 286 442 290 462 304V334C434 322 400 320 364 326z" fill="url(#rs-paper)" stroke="#6a4a24"/><path d="M558 326 536 292C510 286 482 290 462 304V334C490 322 524 320 558 326z" fill="#eed8a5" stroke="#6a4a24"/>
    <path d="M396 299C416 295 436 298 454 308M390 307C412 303 434 306 454 316M384 315C408 311 432 314 454 324" stroke="#b8955c" strokeWidth="1"/>
    <path d="M478 302C482 272 496 244 520 226 520 250 506 276 486 294z" fill="#fff6e2" stroke="#6a4a24"/><path d="M474 312C482 280 498 250 518 230" stroke="#8b7349" strokeWidth="1.4"/>
    <path d="M586 326h24l-3-16h-18z" fill="#2b2320" stroke="#0d0907"/><path d="M596 310h6" stroke="#c09353" strokeWidth="3"/>
    <g transform="translate(706 292)"><circle r="24" fill="#5b7a78" stroke="url(#rs-brass)" strokeWidth="4"/><path d="M-16-10C-6-16 2-6-4 0S-14 8-18 4zM4 4C12 0 18 6 14 14 8 18 2 12 4 4z" fill="#c8ab70"/><path d="M0-30v60M-18 32h36" stroke="url(#rs-brass)" strokeWidth="3.4"/></g>
    <path d="M56 420 64 356h84l8 64z" fill="#4c301b" stroke="#170c06" strokeWidth="2"/><path d="M62 376h88M60 396h92" stroke="#7a5227" strokeWidth="2"/>{roll(82,360,-12,62)}{roll(104,360,-2,80)}{roll(128,360,13,58)}
    <path d="M790 420V330M790 330l-18 90M790 330l18 90" stroke="url(#rs-brass)" strokeWidth="4"/><circle cx="790" cy="312" r="22" stroke="url(#rs-brass)" strokeWidth="4"/><ellipse cx="790" cy="312" rx="22" ry="7" stroke="url(#rs-brass)" strokeWidth="2.4"/><ellipse cx="790" cy="312" rx="7" ry="22" stroke="url(#rs-brass)" strokeWidth="2.4"/>
    <g fill="#fff0c4">{[[330,190,1.6],[372,236,1.2],[420,214,1.8],[448,262,1.2],[350,274,1.4],[498,206,1.1]].map(([x,y,r])=><circle key={x} cx={x} cy={y} r={r} fillOpacity=".6"/>)}</g></svg>;
}
