export interface DetailSectionState {status:'loading'|'ready'|'error';error?:string;retry:()=>void;request?:()=>void;}
/** A part still being read, where one announcement already speaks for the whole. */
export const ReadingMark=()=><span className="reading-mark" aria-hidden="true"/>;
export function DetailLoadState({label,error,retry,quiet=false}:{label:string;error?:string;retry:()=>void;quiet?:boolean}){
  return <section aria-label={label} aria-busy={!error}>
    {quiet&&!error?<ReadingMark/>:<p role={error?'alert':'status'}>{error?`${label} could not be loaded. ${error}`:`Loading ${label.toLowerCase()}…`}</p>}
    {error&&<button type="button" onClick={retry}>Retry {label.toLowerCase()}</button>}
  </section>;
}
