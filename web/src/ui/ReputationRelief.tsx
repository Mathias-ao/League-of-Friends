/** Carved heraldic reliefs (design 12a §4). The central symbol never changes along a track; standing
 * shows only as craftsmanship around it. Drawn here so the book and profile stay free of image imports. */
import type {ReactElement} from 'react';
export type ReliefTrack='gallantry'|'cruelty'|'chivalry';

const SYMBOL:Record<ReliefTrack,ReactElement>={
  // Upright sword between laurels.
  gallantry:<g>
    <path d="M60 20l5 9v45h-10V29z"/><path d="M44 74h32v6H44z"/><path d="M56 80h8v14h-8z"/><circle cx="60" cy="98" r="5"/>
    <path className="relief-line" d="M45 92C30 82 27 62 34 46M75 92c15-10 18-30 11-46"/>
    <path d="M34 48c-7-1-10-7-9-12 6 1 10 6 9 12zm-2 13c-7 1-11-3-12-9 6-1 11 3 12 9zm3 13c-6 3-12 1-15-4 6-3 12-1 15 4zm8 11c-5 5-11 5-15 1 4-5 11-5 15-1z"/>
    <path d="M86 48c7-1 10-7 9-12-6 1-10 6-9 12zm2 13c7 1 11-3 12-9-6-1-11 3-12 9zm-3 13c6 3 12 1 15-4-6-3-12-1-15 4zm-8 11c5 5 11 5 15 1-4-5-11-5-15-1z"/>
  </g>,
  // Clenched iron gauntlet, knuckles uppermost.
  cruelty:<g>
    <path d="M38 52V40c0-8 11-8 11 0v-5c0-8 11-8 11 0v-2c0-8 11-8 11 0v4c0-8 11-8 11 0v30c0 10-7 16-14 18H52c-9-3-14-10-14-19z"/>
    <path d="M38 56c-9-1-11 9-4 14l10 8 5-8-6-6v-8z"/>
    <path d="M48 85h28l5 17H43z"/>
    <path className="relief-cut" d="M49 38v18M60 35v21M71 37v19M39 57h43M44 93h36"/>
    <circle className="relief-cut" cx="52" cy="97" r="1.8"/><circle className="relief-cut" cx="72" cy="97" r="1.8"/>
  </g>,
  // Two armoured hands clasped.
  chivalry:<g>
    <path d="M14 48l20-8 12 24-20 9z"/><path d="M106 48l-20-8-12 24 20 9z"/>
    <path d="M34 42l16 3 13 7 21-2 3 16-17 15c-5 4-9 2-9-2-3 4-9 3-9-1-4 3-9 1-8-3-4 1-8-2-6-6l-8-5z"/>
    <path className="relief-cut" d="M50 52l-8 8c-3 5 3 9 8 5l11-9 15 17M40 75l6-6M49 78l6-7M58 82l5-7M19 54l16-7M101 54l-16-7"/>
  </g>,
};

/** stage 0 is a plain carving; null (not yet verifiable) is the same carving, dimmed. */
export function ReputationRelief({track,stage,label}:{track:ReliefTrack;stage:number|null;label:string}){
  const rank=stage===null?0:Math.max(0,Math.min(5,Math.trunc(stage)));
  return <svg className={`reputation-relief relief-${track} relief-rank-${rank}${stage===null?' relief-unverified':''}`}
    viewBox="0 0 120 132" role="img" aria-label={label}>
    <path className="relief-field" d="M8 8h104v68c0 28-26 42-52 50C34 118 8 104 8 76z"/>
    {rank>=1&&<path className="relief-border" d="M15 15h90v61c0 23-22 36-45 43-23-7-45-20-45-43z"/>}
    {rank>=3&&<path className="relief-border relief-fine" d="M20 20h80v56c0 20-19 31-40 38-21-7-40-18-40-38z"/>}
    {rank>=2&&[[15,15],[105,15],[15,76],[105,76]].map(([x,y])=><circle className="relief-stud" key={x+'-'+y} cx={x} cy={y} r="3.4"/>)}
    {rank>=4&&<path className="relief-crest" d="M40 8l4-7 8 5 8-6 8 6 8-5 4 7z"/>}
    {rank>=5&&<path className="relief-rays" d="M60 119v11M36 108l-6 9M84 108l6 9M8 40H1M112 40h7"/>}
    <g className="relief-symbol">{SYMBOL[track]}</g>
  </svg>;
}
