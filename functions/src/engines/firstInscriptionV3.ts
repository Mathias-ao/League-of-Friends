/** First Inscription V3 (design 11 §3.2–3.3): ten strategic decisions and the First Leaf composed from them. Like the V2
 * catalogue, the web bundle may import this file, so it holds wording and ids only: how an answer weighs on a published
 * Personality value stays on the server. Changing a meaning, an id or the order of the answers needs the owner. The
 * wording of a passage may change for later inscriptions; a sealed one is stored and never composed again. */
import {FIRST_INSCRIPTION_PROMPT_IDS,FIRST_INSCRIPTION_VERSION,composeOpeningPassage,firstInscriptionCatalogue,inscriptionName,
  validAnswer} from './firstInscriptionCatalogue.js';

export const FIRST_INSCRIPTION_V3='AOF_FIRST_INSCRIPTION_V3';
export type DeclaredAnswers=Record<string,string>;
/** What the owner's client receives. V2 prompts carry only id, text and answers. */
export interface WirePrompt{id:string;text:string;chapter?:string;title?:string;
  answers:{id:string;label:string;line?:string;uncertain?:true}[]}
/** `phrase` carries a sentence; `also` is the short form that follows a contrary answer. */
interface Choice{label:string;line?:string;phrase:string;also:string}
interface Question{id:string;title:string;text:string;choices:readonly [Choice,Choice,Choice,Choice];uncertain:string;
  /** Its answers run from far to near, the other way round than the rest. Only the prose needs to know. */
  farFirst?:true}

const choice=(label:string,phrase:string,also='',line?:string):Choice=>({label,phrase,also,...(line?{line}:{})});
const CHAPTERS=['I · The Founding','II · The Frontier','III · The Trial','IV · The Domain','V · The Oath'];
const QUESTIONS:readonly Question[]=[
  {id:'Q1',title:'Before the First Sword Is Drawn',text:'The Town Centre is busy, your scout has ridden out, and there is work enough for every villager. What deserves your attention first?',choices:[
    choice('Grow the economy','a realm made prosperous before any banner is raised','prosperity before banners'),
    choice('Build a strong economy, then muster','full storehouses first, and only then the muster','full storehouses first'),
    choice('Raise troops while expanding','fields and barracks rising side by side','fields and barracks together'),
    choice('Prepare an early attack','an army on the march while others still plough','an early march')],uncertain:'It depends on the map.'},
  {id:'Q2',title:'The Price of an Army',text:'You have reached Castle Age, but your resources will not stretch to everything. Where do they go first?',choices:[
    choice('Build another Town Centre','treasure spent on new hearths before new spears','new hearths before new spears'),
    choice('Improve the economy and keep a modest guard','patient improvement behind a modest guard','a modest guard'),
    choice('Maintain growth while training a larger army','a growing army fed by growing fields','a growing army'),
    choice('Turn resources into troops and pressure','a treasury emptied to put soldiers in the field','soldiers above savings')],uncertain:'The situation decides.'},
  {id:'Q3',title:'Beyond the Safety of Your Walls',text:'You can strengthen home or establish a military foothold nearer the enemy. Where do your builders go?',choices:[
    choice('Behind my existing defences','towers raised behind walls already standing','the shelter of the walls'),
    choice('To the edge of secure ground','works at the very edge of safe ground','the edge of safe ground'),
    choice('To a defended forward position','a guarded foothold well beyond home','a foothold far from home'),
    choice('Close to the enemy, where pressure matters','strongholds planted close beneath the enemy’s eyes','strongholds near the enemy')],uncertain:'The battlefield decides.'},
  {id:'Q4',farFirst:true,title:'The Enemy’s Defences Lie Exposed',text:'Your scouts discover an unprotected route into the enemy’s economy. Your forces are ready, but you cannot be certain what awaits beyond. What do you do?',choices:[
    choice('Strike immediately','an immediate strike down any road left unguarded','a swift strike down an open road','Opportunity favours the bold.'),
    choice('Scout further, then commit','a second look by the scouts, and then the attack','a second look by the scouts','A good attack begins with information.'),
    choice('Build up my forces first','a full muster before any road is taken','a full muster first','Better to attack when prepared.'),
    choice('Secure my own position','a secure home over the lure of an open road','the safety of home','An exposed enemy may be setting a trap.')],uncertain:'It depends on the battlefield.'},
  {id:'Q5',title:'The Army You Trust',text:'A new campaign begins, and your civilization offers several ways to fight. Which army feels most natural?',choices:[
    choice('The army I know best','the soldiers longest known and best understood','soldiers long known'),
    choice('A familiar core with one supporting unit','a familiar core with one new companion in the line','a familiar core'),
    choice('A varied force suited to the situation','a host of many arms, shaped to the day','a host of many arms'),
    choice('Something different each time','a different army for every campaign','a new army each time')],uncertain:'No settled preference.'},
  {id:'Q6',title:'When Your Battle Plan Falls Apart',text:'Your opponent has prepared an answer to your preferred troops. What comes next?',choices:[
    choice('Keep my core and find a better way to use it','the old troops, put to better use','old troops better used'),
    choice('Add the counter I know','a trusted counter added to a trusted line','a trusted counter'),
    choice('Rebuild around a different composition','a host remade when the enemy finds its measure','a host remade'),
    choice('Change the whole approach','a wholly new design when the first one fails','a wholly new design')],uncertain:'It depends on what I see.'},
  {id:'Q7',title:'Where Shall Your People Settle?',text:'There are resources beside your town and further across the map. Where will the next settlement rise?',choices:[
    choice('Strengthen one compact heartland','one strong heartland, close about the first hearth','one strong heartland'),
    choice('Expand outwards, step by step','a border moving outward field by field','a slowly moving border'),
    choice('Establish a second distant foothold','a second home founded far from the first','a second, distant home'),
    choice('Claim several distant positions','settlements scattered wide across the map','settlements spread wide')],uncertain:'The map decides.'},
  {id:'Q8',title:'Gold Beyond the Hills',text:'A rich vein of gold lies beyond the hills, but your miners will be far from home. How do you secure it?',choices:[
    choice('Work safer gold nearer home','miners at work on the nearer, safer gold','gold nearer home'),
    choice('Push my borders out gradually','a frontier pushed patiently toward the distant gold','a patient frontier'),
    choice('Escort villagers to the distant vein','villagers led under escort to gold beyond the hills','far gold under escort'),
    choice('Build a lasting mining settlement there','a lasting town beside the gold beyond the hills','a town beside distant gold')],uncertain:'It depends on the battlefield.'},
  {id:'Q9',title:'When an Ally Calls for Aid',text:'In a team battle, an ally signals that their base is under pressure. What would you offer?',choices:[
    choice('Send troops to defend them','soldiers at the threatened gate'),
    choice('Send resources so they can recover','wagons of food and timber'),
    choice('Strike elsewhere to draw the enemy away','a blow elsewhere to draw the enemy off'),
    choice('Coordinate our armies before committing','one plan agreed before either army marches')],uncertain:'I cannot say; it depends.'},
  {id:'Q10',title:'Why Do You Raise Your Banner?',text:'Win or lose, what brings you back for another Game?',choices:[
    choice('A worthy challenge','a worthy opponent'),
    choice('An evening with friends','an evening among friends'),
    choice('Seeing a plan come together','the quiet joy of a plan fulfilled'),
    choice('The surprise of every match','the surprise that waits in every match')],uncertain:'A little of everything.'}];
const LETTERS=['A','B','C','D'];
const V3_IDS=QUESTIONS.map(question=>question.id);
const v3Prompts=():WirePrompt[]=>QUESTIONS.map((question,index)=>({id:question.id,chapter:CHAPTERS[index>>1],title:question.title,text:question.text,
  answers:[...question.choices.map(({label,line},i)=>({id:question.id+LETTERS[i],label,...(line?{line}:{})})),
    {id:question.id+'U',label:question.uncertain,uncertain:true as const}]}));

/** Four pairs of questions, each distilled to one sentence. Two answers of one mind keep the firmer; two that pull apart
 * keep both, since the tension is worth recording. An unsettled pair is gathered at the end, never read as a middle. */
const THEMES=[
  {ids:['Q1','Q2'],unsettled:'treasury and muster',say:(name:string)=>'Before the Emperor’s seal, '+name+' spoke of ',but:', yet also of '},
  {ids:['Q3','Q4'],unsettled:'the frontier',say:()=>'On the frontier, the Retainer declared for ',but:', yet praised '},
  {ids:['Q5','Q6'],unsettled:'the choice of armies',say:()=>'In the matter of armies, faith was professed in ',but:', though also in '},
  {ids:['Q7','Q8'],unsettled:'the shape of the realm',say:()=>'The realm imagined that day held ',but:', but also '}];
const listed=(items:string[])=>items.length<2?items.join(''):items.slice(0,-1).join(', ')+' and '+items.at(-1);

/** 90 to 140 words for an ordinary name, the same for the same name and answers. It reports what was professed, never a
 * trait, a deed or a promise kept, and assumes no pronoun. */
export function composeFirstLeaf(rawName:unknown,answers:DeclaredAnswers){
  if(!V3_IDS.every(id=>validV3(id,answers[id])))throw new Error('FIRST_INSCRIPTION_INCOMPLETE');
  const name=inscriptionName(rawName);
  const read=(id:string)=>{
    const place=LETTERS.indexOf(answers[id].at(-1)!),question=QUESTIONS[V3_IDS.indexOf(id)];
    return place<0?null:{...question.choices[place],far:place>1!==!!question.farFirst,firm:place===0||place===3};
  };
  const parts:string[]=[],open:string[]=[];let tensions=0;
  for(const theme of THEMES){
    const [a,b]=theme.ids.map(read),first=a??b;
    if(!first){open.push(theme.unsettled);continue;}
    const apart=!!a&&!!b&&a.far!==b.far;
    if(apart)tensions++;
    parts.push(theme.say(name)+(apart?a.phrase+theme.but+b.also:(a&&b&&b.firm&&!a.firm?b:first).phrase)+'.');
  }
  if(open.length===THEMES.length)parts.push('Before the Emperor’s seal, '+name+' claimed no settled habit of rule. Treasury and muster, '+
    'frontier and army, the very shape of the realm: each was left to the day, the map and the enemy across it.');
  else if(open.length){
    if(open[0]===THEMES[0].unsettled)parts.unshift('Before the Emperor’s seal, '+name+' answered only where the answer was known.');
    parts.push('Of '+listed(open)+' the Retainer professed no settled course'+
      (open.length>1?', and the Chronicler left those lines open':'')+(open.length>2?', for an honest silence is also an answer.':'.'));
  }
  const aid=read('Q9'),banner=read('Q10');
  parts.push((aid?'To an ally in need, the Retainer would offer '+aid.phrase:'Of aid to an ally, the Retainer would promise nothing before the hour came')+
    '; and when asked why the banner is raised at all, '+name+' named '+(banner?banner.phrase:'a little of everything')+'.');
  // A leaf that already carries contrary and open answers closes sooner.
  if(tensions+Math.min(open.length,1)<2)parts.push('So the Chronicler set down these intentions exactly as spoken, and left all the pages yet to come white.');
  else if(open.length>1)parts.push('So the Chronicler set down these intentions exactly as spoken.');
  parts.push('What follows shall be written by your deeds.');
  return parts.join(' ');
}
const validV3=(promptId:unknown,answerId:unknown)=>typeof promptId==='string'&&typeof answerId==='string'&&V3_IDS.includes(promptId)&&
  answerId.length===promptId.length+1&&answerId.startsWith(promptId)&&[...LETTERS,'U'].includes(answerId.at(-1)!);

/** One catalogue with its own ids and composer. A draft is finished under the one it was begun with. */
export interface InscriptionEdition{version:string;ids:readonly string[];prompts():WirePrompt[];
  valid(promptId:unknown,answerId:unknown):boolean;compose(name:unknown,answers:DeclaredAnswers):string}
export const V2_EDITION:InscriptionEdition={version:FIRST_INSCRIPTION_VERSION,ids:FIRST_INSCRIPTION_PROMPT_IDS,
  prompts:firstInscriptionCatalogue,valid:validAnswer,compose:composeOpeningPassage};
export const V3_EDITION:InscriptionEdition={version:FIRST_INSCRIPTION_V3,ids:V3_IDS,prompts:v3Prompts,valid:validV3,compose:composeFirstLeaf};
/** Nothing begun yet means V3. Everything begun or sealed before it belongs to V2, which also finishes V1 drafts. */
export const editionOf=(stored:{version?:unknown}|null|undefined)=>!stored||stored.version===FIRST_INSCRIPTION_V3?V3_EDITION:V2_EDITION;
export const remainingIn=(edition:InscriptionEdition,answers:DeclaredAnswers)=>edition.ids.filter(id=>!edition.valid(id,answers[id]));
