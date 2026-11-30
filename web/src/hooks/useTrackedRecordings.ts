import {useEffect,useRef,useState} from 'react';
import type {LeagueRepository,RecordingUploadReceipt} from '../domain/league';
import {readRecordingUpload,receiptActive,RECORDING_TRACKING_CHANGED,trackedRecordingUploads} from '../domain/recordingSubmission';

export function useTrackedRecordings(repository:LeagueRepository,playerId:string|undefined,refresh:()=>void){
  const [results,setResults]=useState<RecordingUploadReceipt[]>([]);
  const refreshCurrent=useRef(refresh);refreshCurrent.current=refresh;
  const announced=useRef(new Set<string>());
  const uid=repository.currentAuthUid?.();
  useEffect(()=>{
    setResults([]);announced.current.clear();
    if(!playerId||!uid||!repository.recordingUploadStatus)return;
    let active=true,revision=0,timer:number|undefined;
    const check=async()=>{
      const readRevision=++revision;
      window.clearTimeout(timer);
      const records=Object.entries(trackedRecordingUploads(repository,playerId));
      const responses=await Promise.allSettled(records.map(([matchId])=>readRecordingUpload(repository,matchId)));
      if(!active||readRevision!==revision||repository.currentAuthUid?.()!==uid)return;
      const receipts=responses.flatMap((response,index)=>{
        const receipt=response.status==='fulfilled'?response.value:null;
        return receipt&&(receiptActive(receipt)||receipt.receivedAt>=records[index][1]-1000)?[receipt]:[];
      });
      setResults(receipts);
      const ready=receipts.filter(receipt=>receipt.state==='READY'&&!announced.current.has(receipt.uploadId));
      if(ready.length){
        ready.forEach(receipt=>announced.current.add(receipt.uploadId));
        refreshCurrent.current();
      }
      if(receipts.some(receiptActive)||records.some(([id,time])=>!receipts.some(r=>r.matchId===id)&&Date.now()-time<5*60_000))
        timer=window.setTimeout(()=>void check(),3000);
    };
    const reconcile=()=>void check();
    window.addEventListener(RECORDING_TRACKING_CHANGED,reconcile);
    window.addEventListener('storage',reconcile);
    window.addEventListener('focus',reconcile);
    reconcile();
    return()=>{
      active=false;window.clearTimeout(timer);
      window.removeEventListener(RECORDING_TRACKING_CHANGED,reconcile);
      window.removeEventListener('storage',reconcile);
      window.removeEventListener('focus',reconcile);
    };
  },[playerId,repository,uid]);
  return results;
}
