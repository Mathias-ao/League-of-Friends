/** First Inscription catalogue and passage (design 11 section 3): wording, ids, the uncertain flag and the deterministic,
 * attributed opening passage. Deliberately free of every mechanical mapping so the client bundle never carries one; the
 * declared-Personality mapping lives only in firstInscription.ts (server). Pure: no storage, authority or Personality input.
 * An uncertain answer is never a midpoint, and nothing here grants progression, rating, Reputation,
 * Relationship, tradition, honour, Gold, Season Points or War Room eligibility. */
export const FIRST_INSCRIPTION_VERSION='AOF_FIRST_INSCRIPTION_V2';

export type PromptId='priorities'|'beyondSettlements'|'forces'|'domain'|'acquaintance'|'draw';
interface AnswerDef{readonly id:string;readonly label:string;readonly phrase:string;readonly uncertain?:boolean}
interface PromptDef{readonly id:PromptId;readonly text:string;readonly answers:readonly AnswerDef[]}

/** Wording may be polished in testing without changing the meanings or ids (design 11 section 3.2). */
export const FIRST_INSCRIPTION_PROMPTS:readonly PromptDef[]=Object.freeze([
  {id:'priorities',text:'When a new campaign begins, where do your priorities lie?',answers:[
    {id:'PROSPERITY_FIRST',label:'Prosperity first',phrase:'prosperity'},
    {id:'BALANCED_PREPARATION',label:'Balanced preparation',phrase:'balanced preparation'},
    {id:'MILITARY_INITIATIVE',label:'Military initiative',phrase:'military initiative'},
    {id:'DEPENDS_ON_CIRCUMSTANCES',label:'It depends on circumstances',phrase:'priorities',uncertain:true}]},
  {id:'beyondSettlements',text:'When opportunity presents itself beyond your settlements, how do you proceed?',answers:[
    {id:'SECURE_EXISTING_HOLDINGS',label:'Secure existing holdings',phrase:'secure settlements'},
    {id:'ADVANCE_ON_FAVOURABLE_OPPORTUNITY',label:'Wait for a good opening, then advance',phrase:'advancing upon favourable opportunity'},
    {id:'EARLY_DARING_COMMITMENT',label:'Strike out early and accept the risk',phrase:'early and daring commitment'},
    {id:'NO_SETTLED_APPROACH',label:'No settled approach',phrase:'the pursuit of opportunity',uncertain:true}]},
  {id:'forces',text:'When choosing your forces, what appeals to you most?',answers:[
    {id:'FAMILIAR_PROVEN_ARMIES',label:'Rely on armies I know well',phrase:'familiar armies'},
    {id:'ADAPT_FAMILIAR_FOUNDATION',label:'Keep a trusted core and vary the rest',phrase:'adapting familiar armies'},
    {id:'EXPERIMENT',label:'Try new armies and untested strategies',phrase:'experimenting with new armies and strategies'},
    {id:'NO_PARTICULAR_PREFERENCE',label:'No particular preference',phrase:'the choice of forces',uncertain:true}]},
  {id:'domain',text:'How do you prefer to establish your domain?',answers:[
    {id:'CONCENTRATED_HEARTLAND',label:'Hold one compact, defensible heartland',phrase:'a concentrated heartland'},
    {id:'GRADUAL_EXPANSION',label:'Spread outward from home, step by step',phrase:'gradual expansion'},
    {id:'DISTRIBUTED_SETTLEMENTS',label:'Scatter settlements widely to claim new resources',phrase:'distributed settlements'},
    {id:'DEPENDS_ON_BATTLEFIELD',label:'It depends on the battlefield',phrase:'the founding of a domain',uncertain:true}]},
  {id:'acquaintance',text:'How acquainted are you with the art of war?',answers:[
    {id:'STILL_LEARNING',label:'A newcomer, still learning',phrase:'still learning'},
    {id:'EXPERIENCED_BUT_LEARNING',label:'Seasoned, but not yet a master',phrase:'experienced yet still learning'},
    {id:'EXPERIENCED_COMMANDER',label:'A veteran, confident in command',phrase:'an experienced commander'},
    {id:'LET_DEEDS_ANSWER',label:'Let deeds answer',phrase:'content to let deeds answer',uncertain:true}]},
  {id:'draw',text:'What draws you most to the field?',answers:[
    {id:'PROSPEROUS_DOMAIN',label:'A prosperous domain',phrase:'a prosperous domain'},
    {id:'WORTHY_OPPOSITION',label:'Worthy opposition',phrase:'worthy opposition'},
    {id:'FELLOWSHIP',label:'The bond between comrades-in-arms',phrase:'fellowship'},
    {id:'UNUSUAL_ENCOUNTERS',label:'Unusual encounters',phrase:'unusual encounters'},
    {id:'ENJOYMENT_AMONG_FRIENDS',label:'A merry time with friends, win or lose',phrase:'the enjoyment of friends'},
    {id:'NO_SETTLED_PREFERENCE',label:'No settled preference',phrase:'the field',uncertain:true}]}]);

export type Answers=Partial<Record<PromptId,string>>;
const byId=new Map(FIRST_INSCRIPTION_PROMPTS.map(p=>[p.id,p]));
export const FIRST_INSCRIPTION_PROMPT_IDS=FIRST_INSCRIPTION_PROMPTS.map(p=>p.id);

/** Wire-safe catalogue for the owner's client: ids, wording and answer labels only, never a mapping. */
export const firstInscriptionCatalogue=()=>FIRST_INSCRIPTION_PROMPTS.map(p=>({id:p.id,text:p.text,
  answers:p.answers.map(a=>({id:a.id,label:a.label}))}));

export function validAnswer(promptId:unknown,answerId:unknown):promptId is PromptId{
  const prompt=typeof promptId==='string'?byId.get(promptId as PromptId):undefined;
  return !!prompt&&typeof answerId==='string'&&prompt.answers.some(a=>a.id===answerId);
}
/** Pure, order-independent update: one answer per prompt; a prompt may be re-answered before completion. */
export function withAnswer(answers:Answers,promptId:PromptId,answerId:string):Answers{
  if(!validAnswer(promptId,answerId))throw new Error('FIRST_INSCRIPTION_INVALID_ANSWER');
  return {...answers,[promptId]:answerId};
}
export const unanswered=(answers:Answers):PromptId[]=>FIRST_INSCRIPTION_PROMPT_IDS.filter(id=>!answers[id]);
export const isComplete=(answers:Answers)=>unanswered(answers).length===0&&
  Object.keys(answers).every(k=>validAnswer(k,(answers as Record<string,string>)[k]));

const list=(items:string[])=>items.length<=1?items.join(''):items.slice(0,-1).join(', ')+' and '+items.at(-1);
/** Printable, bounded display name: no control characters, no markup significance, 1..64 characters. */
export function inscriptionName(raw:unknown){
  const name=typeof raw==='string'?Array.from(raw.replace(/[\p{Cc}\p{Cf}<>]/gu,'').replace(/\s+/g,' ').trim()).slice(0,64).join(''):'';
  return name||'The Retainer';
}
/** Deterministic opening passage, worded for the moment of inscription (an existing member may inscribe long after
 * admission, so no answer is attributed to an earlier admission). Pronoun-free (no pronouns are known), attributed and dated by the caller,
 * and never a trait claim: "professed" and "declared" only. Same inputs, same text, forever. */
export function composeOpeningPassage(rawName:unknown,answers:Answers){
  if(!isComplete(answers))throw new Error('FIRST_INSCRIPTION_INCOMPLETE');
  const name=inscriptionName(rawName),pick=(id:PromptId)=>byId.get(id)!.answers.find(a=>a.id===answers[id])!;
  const settled=(['priorities','beyondSettlements','forces','domain'] as PromptId[]).map(pick);
  const sure=settled.filter(a=>!a.uncertain).map(a=>a.phrase),unsure=settled.filter(a=>a.uncertain).map(a=>a.phrase);
  const parts:string[]=[];
  parts.push(sure.length?'At the First Inscription, '+name+' professed a preference for '+list(sure)+'.':
    'At the First Inscription, '+name+' professed no settled preference.');
  if(sure.length&&unsure.length)parts.push('Of '+list(unsure)+', '+name+' professed no settled preference.');
  const learned=pick('acquaintance'),draw=pick('draw');
  parts.push('Of the art of war, '+name+' professed to be '+learned.phrase+'.');
  parts.push(draw.uncertain?'Of the field, '+name+' named no settled preference.':
    'Of the field, '+name+' spoke most fondly of '+draw.phrase+'.');
  parts.push('What follows shall be written by your deeds.');
  return parts.join(' ');
}
