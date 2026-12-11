/** The explicit disclosure contract that must exist before revealed standing may be shown to anyone but
 * its pilot reader. It is provisioned by separate authorization; no code here writes it, and the
 * private test policies (publicationAllowed:false) never stand in for it. */
export const DISCLOSURE_APPROVAL_PATH='privatePilotApprovals/AOF_RETAINER_DISCLOSURE_V1';
export const DISCLOSURE_VERSION='AOF_RETAINER_DISCLOSURE_V1';

export function disclosureApproved(data:any,projectId:string,now=Date.now()):boolean{
  const decision=data?.decisionRef;
  return data?.version===DISCLOSURE_VERSION&&data.status==='APPROVED'&&data.projectId===projectId&&
    typeof decision==='string'&&decision.trim().length>0&&!/(PLACEHOLDER|PENDING|TODO|CODE[_ -]?ONLY)/i.test(decision)&&
    // Exactly the audiences of design 12 §3.2; a broader or narrower document is a different contract.
    data.summaries==='ACTIVE_LEAGUE_MEMBERS'&&data.relationships==='CONCERNED_PAIR'&&
    (data.expiresAt===undefined||data.expiresAt===null||(data.expiresAt.toMillis?.()??0)>now);
}
