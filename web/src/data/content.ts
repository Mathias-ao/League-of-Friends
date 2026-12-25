import brand from '../../../branding/site.json';
import season from '../../../seasons/S001-fiefdom-of-bad-neighbors.json';
import lombardia from '../../../events/E001-lombardia.json';
export {brand,season,lombardia};
/** `artwork` is the picture in the Event's frame, once there is one. */
export const plannedEvents:{id:string;title:string;format:string;period:string;description:string;icon:string;artwork?:string}[]=[
  {id:'E002',title:'The Mediterranean',icon:'ship',format:'2v2 · Land & sea',period:'DATE TBA',description:'Multiple 2v2 battles on a shared landmass, with naval warfare and Mediterranean civilizations.'},
  {id:'halloween',title:'Halloween',icon:'moon',format:'Free-for-all',period:'HALLOWEEN',description:'A Halloween free-for-all. Final battlefield and rules to be announced.'},
  {id:'christmas',title:'Christmas',icon:'snowflake',format:'FFA · Capture the Relic',period:'CHRISTMAS',description:'A Christmas free-for-all with Capture the Relic.'},
  {id:'new-year',title:'New Year',icon:'crown',format:'King of the Hill',period:'NEW YEAR',description:'King of the Hill. Final event details to be announced.'}
];
