import {useEffect,useMemo,useState} from 'react';

/** The address of the Players page: `#players/<player>` and, with the Chronicle open, `#players/<player>/chronicle/<leaf>`.
 * It carries league player ids only. Who may read what is decided where it is read. */
export interface PlayersRoute {player?:string;leaf?:string}
const part=(value:string|undefined)=>{try{return value?decodeURIComponent(value):undefined;}catch{return undefined;}};
export function readPlayersRoute(hash:string):PlayersRoute{
  const [page,player,book,leaf]=hash.replace(/^#/,'').split('/');
  return page==='players'?{player:part(player),leaf:book==='chronicle'?part(leaf)??part(player):undefined}:{};
}
const address=({player,leaf}:PlayersRoute)=>'#players'+(player?'/'+encodeURIComponent(player)+(leaf?'/chronicle/'+encodeURIComponent(leaf):''):'');
export interface ChronicleRoute {leaf?:string;open:()=>void;turn:(leaf:string)=>void;close:()=>void}

/** Choosing a player or turning a leaf corrects the address in place; only opening the Chronicle is a step of its own, so Back closes it. */
export function usePlayersRoute(){
  const [route,setRoute]=useState(()=>readPlayersRoute(typeof window==='undefined'?'':window.location.hash));
  useEffect(()=>{
    const read=()=>setRoute(readPlayersRoute(window.location.hash));
    window.addEventListener('popstate',read);window.addEventListener('hashchange',read);
    return()=>{window.removeEventListener('popstate',read);window.removeEventListener('hashchange',read);};
  },[]);
  return useMemo(()=>{
    // Under the other address of this page (the War Room) nothing is written.
    const here=()=>/^#players(\/|$)/.test(window.location.hash);
    const go=(next:PlayersRoute,push=false)=>{
      if(here()){if(push)window.history.pushState({aofChronicle:true},'',address(next));else window.history.replaceState(window.history.state,'',address(next));}
      setRoute(next);
    };
    return {route,choose:(player:string)=>go({player}),
      chronicle:(player:string):ChronicleRoute=>({leaf:route.leaf,open:()=>go({player,leaf:player},true),turn:leaf=>go({player,leaf}),
        // Opened here, it is closed by going back; reached by a link, there is nothing behind it to go back to.
        close:()=>{if(here()&&window.history.state?.aofChronicle)window.history.back();else go({player});}})};
  },[route]);
}
