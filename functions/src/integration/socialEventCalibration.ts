import {validateCalibration,type CalibratedSocialHistoryRules} from '../engines/socialV1History/history.js';

const version='AOF_LIVING_HISTORY_SOCIAL_CALIBRATION_V1';
const reputation={up:[4,6,12,20,28],down:[4,6,12,20,28]};
const directed={up:[1,2,4,10],down:[2,3,4,5],reciprocity:{3:3,4:6}};
const repCap={STRENGTHEN:3,WEAKEN:0};
const relCap={STRENGTHEN:3,WEAKEN:3};
const eventRule=(system:'REPUTATION'|'RELATIONSHIP',track:string,bands:Record<string,number>,voluntaryContest=false)=>
  ({system,track,bands,effect:'STRENGTHEN' as const,eventDerived:true,voluntaryContest});
const admitted=(system:'REPUTATION'|'RELATIONSHIP',track:string,effect:'STRENGTHEN'|'WEAKEN',units:number[],
  reciprocityEligible=false)=>({system,track,effect,reciprocityEligible,bands:Object.fromEntries(units.map(n=>[String(n),n]))});
export const SOCIAL_EVENT_CALIBRATION=validateCalibration({
  version,policy:{policyVersion:'AOF_LIVING_HISTORY_SOCIAL_V1',configurationVersion:version,
    status:'APPROVED',approvalRef:'docs/product/design/09-reputation.md + docs/product/design/10-relationships.md'},
  stages:{REPUTATION:{GALLANTRY:reputation,CRUELTY:reputation,CHIVALRY:reputation},
    RELATIONSHIP:{RIVALRY:directed,BOND:directed,
      HOSTILITY:{up:[1,2,5,12],down:[1,2,2,3,4],reciprocity:{3:2,4:5}}}},
  budgets:{reputationBattle:{GALLANTRY:repCap,CRUELTY:repCap,CHIVALRY:repCap},
    reputationEvent:{GALLANTRY:5,CRUELTY:5,CHIVALRY:5},
    relationshipEvent:{RIVALRY:{...relCap,WEAKEN:1},HOSTILITY:relCap,BOND:relCap}},
  rules:{
    R1:eventRule('RELATIONSHIP','RIVALRY',{'0.5':.5,'1':1}),
    R3:eventRule('RELATIONSHIP','RIVALRY',{'0.5':.5}),
    B3:eventRule('RELATIONSHIP','BOND',{'1':1}),
    G1:eventRule('REPUTATION','GALLANTRY',{'1':1,'2':2},true),
    CH2:eventRule('REPUTATION','CHIVALRY',{'1':1}),
    G2:admitted('REPUTATION','GALLANTRY','STRENGTHEN',[1,2,3]),
    C1:admitted('REPUTATION','CRUELTY','STRENGTHEN',[1,2]),
    C2:admitted('REPUTATION','CRUELTY','STRENGTHEN',[2,3]),
    CH1:admitted('REPUTATION','CHIVALRY','STRENGTHEN',[1,2,3]),
    R2:admitted('RELATIONSHIP','RIVALRY','STRENGTHEN',[.5,1,2,3],true),
    R4:admitted('RELATIONSHIP','RIVALRY','WEAKEN',[.5,1]),
    H1:admitted('RELATIONSHIP','HOSTILITY','STRENGTHEN',[1,2,3],true),
    H2:admitted('RELATIONSHIP','HOSTILITY','STRENGTHEN',[.5]),
    H3:admitted('RELATIONSHIP','HOSTILITY','WEAKEN',[.5,1,2]),
    B1:admitted('RELATIONSHIP','BOND','STRENGTHEN',[.5,1,2,3],true),
    B2:admitted('RELATIONSHIP','BOND','STRENGTHEN',[.5,1,2,3],true),
    B4:admitted('RELATIONSHIP','BOND','WEAKEN',[1,2,3]),
  },
  treachery:{consumptionUnits:2,maximumStage:5},
} satisfies CalibratedSocialHistoryRules);
function freeze(value:unknown){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
}
freeze(SOCIAL_EVENT_CALIBRATION);
