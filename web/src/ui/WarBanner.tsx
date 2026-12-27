/** Embroidered charges. They belong to the hall and stand for no player, team or result. */
const charges={
  swords:'M22 14l34 42M78 14L44 56M18 50l16 16M82 50L66 66M27 59L16 74M73 59l11 15M46 60l-9 12M54 60l9 12',
  tower:'M28 84h44M34 84V44h32v40M26 44V28h10v7h9v-7h10v7h9v-7h10v16zM44 84V70a6 6 0 0 1 12 0v14M42 54h5M53 54h5',
  lily:'M50 12c13 16 13 28 0 44-13-16-13-28 0-44zM44 58C38 34 14 34 16 54c1 9 13 9 14 1M56 58c6-24 30-24 28-4-1 9-13 9-14 1M34 60h32M48 63c0 10-4 18-12 23M52 63c0 10 4 18 12 23M50 63v25',
  eagle:'M50 22c-8-9-17-4-15 3 5 0 8 3 8 8C30 24 16 26 10 40c7 0 9 2 9 7 6-1 9 1 10 6 5-2 9 0 11 5l-5 20 9-6 6 14 6-14 9 6-5-20c2-5 6-7 11-5 1-5 4-7 10-6 0-5 2-7 9-7-6-14-20-16-33-7 0-5 3-8 8-8 2-7-7-12-15-3z',
};
/** Heavy cloth on an iron rod in the hall's margins. Decoration only. */
export function WarBanner({charge,cloth}:{charge:keyof typeof charges;cloth:'wine'|'blue'|'green'|'bronze'}){
  return <span className={'war-banner '+cloth} aria-hidden="true">
    <span className="war-cloth"><svg viewBox="0 0 100 100" focusable="false"><path d="M50 1L99 50 50 99 1 50z"/><path className="charge" d={charges[charge]}/></svg></span>
  </span>;
}
