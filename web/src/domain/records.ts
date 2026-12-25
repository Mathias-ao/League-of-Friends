/** A record's value with its unit. "seconds" is in-game time, "s" a short delay. */
export function formatRecord(value:number,unit?:string):string{
  if(unit==='seconds'){
    const seconds=Math.round(value);
    return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  }
  const text=value.toLocaleString('en-GB',{maximumFractionDigits:2});
  return unit?.startsWith('%')?text+unit:unit?`${text} ${unit}`:text;
}
