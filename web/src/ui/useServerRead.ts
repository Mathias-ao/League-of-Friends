import {useCallback,useEffect,useRef,useState} from 'react';

/** One server read with its own error and retry, so a slow or failed secondary read never blocks the
 * surface around it. A later attempt or an unmount discards an earlier answer. */
export function useServerRead<T>(read:(()=>Promise<T>)|undefined,enabled=true){
  const [state,setState]=useState<{value:T|null;error:boolean;loading:boolean}>({value:null,error:false,loading:!!read&&enabled});
  const attempt=useRef(0),reader=useRef(read);
  reader.current=read;
  const load=useCallback(async()=>{
    const token=++attempt.current,read=reader.current;
    if(!read){setState({value:null,error:true,loading:false});return;}
    setState(previous=>({value:previous.value,error:false,loading:true}));
    try{
      const value=await read();
      if(token===attempt.current)setState({value,error:false,loading:false});
    }catch{if(token===attempt.current)setState({value:null,error:true,loading:false});}
  },[]);
  useEffect(()=>{
    if(!enabled)return;
    void load();
    return()=>{attempt.current++;};
  },[enabled,load]);
  return {...state,retry:load};
}
