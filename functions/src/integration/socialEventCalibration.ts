import {readFileSync} from 'node:fs';
import {record} from '../engines/eventEconomyBalance.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {validateCalibration,type CalibratedSocialHistoryRules} from '../engines/socialV1History/history.js';

/** The numbers come from config/reputation-relationships.json. What each deed is and which grades it can earn stay here. */
const version='AOF_LIVING_HISTORY_SOCIAL_CALIBRATION_V1';
/** Exactly the numbers in use. This is a second lock, never an approval: SOCIAL_V1_SEMANTICS_SHA256 still
 * pins the same values for the EU resource that the owner approved. */
const fingerprint='7e29902d5126e90a78650d65b1d3a37b68cf0134d791fee02d046911f46a490d';
const reputationTracks=['GALLANTRY','CRUELTY','CHIVALRY'],relationshipTracks=['RIVALRY','BOND','HOSTILITY'];
type Bands=Record<string,number>;

function numbers(value:unknown,label:string,whole=false):number[] {
  if(!Array.isArray(value)||!value.length||value.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<=0||whole&&!Number.isSafeInteger(n)))
    throw new Error(label+' must list positive '+(whole?'whole ':'')+'numbers.');
  return [...value];
}
function byTrack<T>(value:unknown,tracks:readonly string[],label:string,read:(value:unknown,label:string)=>T):Record<string,T> {
  const rows=record(value,tracks,label);
  return Object.fromEntries(tracks.map(track=>[track,read(rows[track],label+' '+track)]));
}
const steps=(value:unknown,label:string)=>{
  const row=record(value,['up','down'],label);
  return {up:numbers(row.up,label+' up',true),down:numbers(row.down,label+' down',true)};
};
const directedSteps=(value:unknown,label:string)=>{
  const {reciprocity,...rest}=record(value,['up','down','reciprocity'],label);
  const needed=record(reciprocity,['3','4'],label+' reciprocity');
  numbers(Object.values(needed),label+' reciprocity',true);
  return {...steps(rest,label),reciprocity:{3:needed['3'] as number,4:needed['4'] as number}};
};
const cap=(value:unknown,label:string)=>{
  const row=record(value,['STRENGTHEN','WEAKEN'],label);
  if(Object.values(row).some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0))throw new Error(label+' must not be negative.');
  return {STRENGTHEN:row.STRENGTHEN as number,WEAKEN:row.WEAKEN as number};
};
const eventCap=(value:unknown,label:string)=>numbers([value],label)[0];

export function prepareSocialEventCalibration(input:unknown):CalibratedSocialHistoryRules {
  const raw=record(input,['version','stages','budgets','grades','treachery'],'Reputation and Relationships balance',['$comment']);
  if(Object.hasOwn(raw,'$comment')&&typeof raw.$comment!=='string')throw new Error('Reputation and Relationships comment must be text.');
  if(raw.version!==version)throw new Error('Reputation and Relationships version '+String(raw.version)+' is not approved.');
  const stages=record(raw.stages,['REPUTATION','RELATIONSHIP'],'Stages');
  const budgets=record(raw.budgets,['reputationBattle','reputationEvent','relationshipEvent'],'Budgets');
  const treachery=record(raw.treachery,['consumptionUnits','maximumStage'],'Treachery');
  numbers(Object.values(treachery),'Treachery',true);
  const unread=new Map(Object.entries(record(raw.grades,Object.keys(raw.grades??{}),'Grades')));
  const bands=(rule:string,grades:readonly string[]):Bands=>{
    const row=record(unread.get(rule),grades,'Grades '+rule);unread.delete(rule);
    numbers(Object.values(row),'Grades '+rule);
    return Object.fromEntries(grades.map(grade=>[grade,row[grade] as number]));
  };
  const eventRule=(id:string,system:'REPUTATION'|'RELATIONSHIP',track:string,grades:string[],voluntaryContest=false)=>
    [id,{system,track,bands:bands(id,grades),effect:'STRENGTHEN' as const,eventDerived:true,voluntaryContest}] as const;
  const admitted=(id:string,system:'REPUTATION'|'RELATIONSHIP',track:string,effect:'STRENGTHEN'|'WEAKEN',grades:string[],
    reciprocityEligible=false)=>[id,{system,track,effect,reciprocityEligible,bands:bands(id,grades)}] as const;
  const calibration=validateCalibration({
    version,policy:{policyVersion:'AOF_LIVING_HISTORY_SOCIAL_V1',configurationVersion:version,
      status:'APPROVED',approvalRef:'docs/product/design/09-reputation.md + docs/product/design/10-relationships.md'},
    stages:{REPUTATION:byTrack(stages.REPUTATION,reputationTracks,'Reputation stages',steps),
      RELATIONSHIP:byTrack(stages.RELATIONSHIP,relationshipTracks,'Relationship stages',directedSteps)},
    budgets:{reputationBattle:byTrack(budgets.reputationBattle,reputationTracks,'Reputation Battle cap',cap),
      reputationEvent:byTrack(budgets.reputationEvent,reputationTracks,'Reputation Event cap',eventCap),
      relationshipEvent:byTrack(budgets.relationshipEvent,['RIVALRY','HOSTILITY','BOND'],'Relationship Event cap',cap)},
    rules:Object.fromEntries([
      eventRule('R1','RELATIONSHIP','RIVALRY',['0.5','1']),
      eventRule('R3','RELATIONSHIP','RIVALRY',['0.5']),
      eventRule('B3','RELATIONSHIP','BOND',['1']),
      eventRule('G1','REPUTATION','GALLANTRY',['1','2'],true),
      eventRule('CH2','REPUTATION','CHIVALRY',['1']),
      admitted('G2','REPUTATION','GALLANTRY','STRENGTHEN',['1','2','3']),
      admitted('C1','REPUTATION','CRUELTY','STRENGTHEN',['1','2']),
      admitted('C2','REPUTATION','CRUELTY','STRENGTHEN',['2','3']),
      admitted('CH1','REPUTATION','CHIVALRY','STRENGTHEN',['1','2','3']),
      admitted('R2','RELATIONSHIP','RIVALRY','STRENGTHEN',['0.5','1','2','3'],true),
      admitted('R4','RELATIONSHIP','RIVALRY','WEAKEN',['0.5','1']),
      admitted('H1','RELATIONSHIP','HOSTILITY','STRENGTHEN',['1','2','3'],true),
      admitted('H2','RELATIONSHIP','HOSTILITY','STRENGTHEN',['0.5']),
      admitted('H3','RELATIONSHIP','HOSTILITY','WEAKEN',['0.5','1','2']),
      admitted('B1','RELATIONSHIP','BOND','STRENGTHEN',['0.5','1','2','3'],true),
      admitted('B2','RELATIONSHIP','BOND','STRENGTHEN',['0.5','1','2','3'],true),
      admitted('B4','RELATIONSHIP','BOND','WEAKEN',['1','2','3']),
    ]),
    treachery:{consumptionUnits:treachery.consumptionUnits as number,maximumStage:treachery.maximumStage as number},
  } as CalibratedSocialHistoryRules);
  if(unread.size)throw new Error('Grades name an unsupported deed: '+[...unread.keys()].join(', ')+'.');
  freeze(calibration);
  return calibration;
}
/** Refuses any change to the numbers in use. */
export function approvedSocialEventCalibration(input:unknown):CalibratedSocialHistoryRules {
  const calibration=prepareSocialEventCalibration(input),actual=bindingDigest(calibration);
  if(actual!==fingerprint)throw new Error('Reputation and Relationships '+version+' differ from the numbers in use; the fingerprint is '+actual+'.');
  return calibration;
}
export function loadSocialEventCalibration():CalibratedSocialHistoryRules {
  return approvedSocialEventCalibration(JSON.parse(readFileSync(new URL('../../config/reputation-relationships.json',import.meta.url),'utf8')));
}
function freeze(value:unknown){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
}
/** Read once when the Functions load, so a bad file stops the build or the deployment and never an evaluation. */
export const SOCIAL_EVENT_CALIBRATION=loadSocialEventCalibration();
