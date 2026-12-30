import {useId,useLayoutEffect,useRef,useState,type ReactNode} from 'react';

/** One anchored breakdown, inside the Event dialog. Pointer and keyboard share the same panel. */
export function VerdictDetail({label,button,children,className,tier,inspect}:{label:string;button:ReactNode;children:ReactNode;
  className:string;tier?:string;inspect?:()=>void}){
  const id=useId(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
  const [mode,show]=useState<'peek'|'pin'|null>(null);
  const visible=!!mode;
  useLayoutEffect(()=>{
    if(!visible)return;
    const host=root.current!,anchor=trigger.current!,body=panel.current!;
    const place=()=>{
      const rect=anchor.getBoundingClientRect();
      const bounds=anchor.closest('dialog')?.getBoundingClientRect();
      const left=Math.max(8,(bounds?.left??0)+8),right=Math.min(window.innerWidth,bounds?.right||window.innerWidth)-8;
      const above=rect.top-Math.max(8,(bounds?.top??0)+8),below=Math.min(window.innerHeight,bounds?.bottom||window.innerHeight)-8-rect.bottom;
      const style=body.style;
      style.maxWidth=Math.max(0,right-left)+'px';
      style.left=Math.max(left,Math.min(right-body.offsetWidth,rect.left+(rect.width-body.offsetWidth)/2))+'px';
      style.maxHeight=Math.max(0,Math.max(above,below))+'px';
      style.top=(below>=body.offsetHeight||below>=above?rect.bottom:rect.top-body.offsetHeight)+'px';
    };
    const close=()=>show(null);
    const outside=(e:Event)=>{if(!host.contains(e.target as Node))close();};
    const escape=(e:KeyboardEvent)=>{
      if(e.key!=='Escape')return;
      e.preventDefault();e.stopPropagation();
      if(body.contains(document.activeElement))anchor.focus({preventScroll:true});
      close();
    };
    const other=(e:Event)=>{if(e.target!==host)close();};
    host.dispatchEvent(new window.Event('verdict-detail',{bubbles:true}));
    document.addEventListener('verdict-detail',other);
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside,true);
    document.addEventListener('keydown',escape,true);
    window.addEventListener('scroll',place,true);
    window.addEventListener('resize',place);
    place();
    return ()=>{
      document.removeEventListener('verdict-detail',other);
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('focusin',outside,true);
      document.removeEventListener('keydown',escape,true);
      window.removeEventListener('scroll',place,true);
      window.removeEventListener('resize',place);
    };
  },[visible]);
  return <div ref={root} className={className} data-tier={tier}
    onPointerLeave={()=>{if(mode==='peek'&&!panel.current?.contains(document.activeElement))show(null);}}
    onBlur={e=>{if(!(e.relatedTarget instanceof window.Node)||!e.currentTarget.contains(e.relatedTarget))show(null);}}>
    <button ref={trigger} type="button" className={tier?'medal-action':undefined} aria-label={label}
      aria-expanded={visible} aria-controls={visible?id:undefined} aria-describedby={visible?id:undefined}
      onFocus={()=>show(previous=>previous??'peek')}
      onPointerEnter={e=>{if(e.pointerType==='mouse')show(previous=>previous??'peek');}}
      onClick={()=>show(mode==='pin'?null:'pin')}>{button}</button>
    {visible&&<div ref={panel} id={id} role="group" aria-label={label} className="verdict-detail">{children}</div>}
    {inspect&&<button type="button" className="medal-audit" aria-label={'Open War Audit for '+label} onClick={inspect}>↗</button>}
  </div>;
}
