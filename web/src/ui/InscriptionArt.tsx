/** The pictures of the First Inscription (design 11a §2.2): ten small battle maps and forty answer cards, drawn from one set of
 * ink-and-wash stamps. They show imagined choices, never a past Game, and carry no meaning of their own: every caller hides
 * them from assistive technology and prints the text beside them. Loaded apart from the page. */
import {Fragment,useId,type ReactNode} from 'react';

const ink='#4a3423',blue='#3f597c',red='#93372b',leaf='#7f8a55',earth='#c9a566',thatch='#b5653f',stone='#c2b594',gold='#d2a03a',hide='#8d6a48',steel='#a9aca6';
type Team='us'|'foe'|'ally';
const colour:Record<Team,string>={us:blue,foe:red,ally:'#6d7a3e'};
interface At{x:number;y:number;s?:number;flip?:boolean}
const At=({x,y,s=1,flip,children}:At&{children:ReactNode})=><g transform={`translate(${x} ${y}) scale(${flip?-s:s} ${s})`}>{children}</g>;

/* Land */
const Wash=({x,y,w,h,fill=leaf,o=.3}:{x:number;y:number;w:number;h:number;fill?:string;o?:number})=><ellipse cx={x} cy={y} rx={w} ry={h} fill={fill} opacity={o} stroke="none"/>;
const Tree=(p:At)=><At {...p}><path d="M-1.5 0V-9M1.5 0V-9"/><path d="M-10-10Q-16-17-9-22-8-31 0-30 9-31 10-22 16-17 9-10 0-6-10-10Z" fill={leaf}/><path d="M-5-14q3 3 6 0M1-21q3 3 6 0" opacity=".6"/></At>;
const Pine=(p:At)=><At {...p}><path d="M0 0V-6"/><path d="M-9-5 0-19 9-5ZM-7-14 0-27 7-14ZM-5-22 0-33 5-22Z" fill="#6f7d50"/></At>;
const Wood=({x,y,s=1,pine}:At&{pine?:boolean})=>{const T=pine?Pine:Tree;return <At x={x} y={y} s={s}><Wash x={4} y={2} w={36} h={9}/><T x={-14} y={-6} s={.85}/><T x={8} y={-9} s={.9}/><T x={26} y={-4} s={.8}/><T x={-22} y={3} s={.95}/><T x={0} y={4}/><T x={19} y={6} s={.9}/></At>;};
const Hill=({x,y,s=1,flip}:At)=><At x={x} y={y} s={s} flip={flip}><path d="M-48 0Q-30-26-14-22-2-42 14-26 28-32 50 0Z" fill={earth} fillOpacity=".5"/><path d="M-14-22Q-8-14-10-6M14-26Q18-16 14-8M2-31q-2 8 2 14M30-18q2 6 0 11" opacity=".55"/></At>;
const Ridge=({x,y,s=1}:At)=><At x={x} y={y} s={s}><Hill x={-40} y={0} s={.9}/><Hill x={34} y={3} s={1.05} flip/><Hill x={-2} y={9} s={.7}/></At>;
const River=({d}:{d:string})=><><path d={d} stroke="#8fa3a3" strokeWidth="11" opacity=".55"/><path d={d} stroke="#6f8788" strokeWidth="1.2" strokeDasharray="9 6" opacity=".8"/></>;
const Road=({d}:{d:string})=><path d={d} stroke={hide} strokeWidth="5" opacity=".28" strokeLinecap="round"/>;
/** The dashed line of a plan on the map. The head is drawn at the end point, turned by `turn` degrees. */
const Plan=({d,x,y,turn=0,team='foe'}:{d:string;x:number;y:number;turn?:number;team?:Team})=><g stroke={colour[team]} fill={colour[team]}><path d={d} fill="none" strokeWidth="4" strokeDasharray="10 6"/><path d="M0-8 15 0 0 8 4 0Z" transform={`translate(${x} ${y}) rotate(${turn})`} strokeWidth="1"/></g>;
const Ring=({x,y,r=16}:{x:number;y:number;r?:number})=><ellipse cx={x} cy={y} rx={r} ry={r*.55} stroke={blue} strokeWidth="2" strokeDasharray="5 4"/>;

/* Works */
const Flag=({x,y,s=1,flip,team='us'}:At&{team?:Team})=><At x={x} y={y} s={s} flip={flip}><path d="M0 0V-26"/><path d="M0-26Q7-29 11-25T21-24L16-20 20-15Q13-17 10-15T0-16Z" fill={colour[team]}/></At>;
const House=(p:At)=><At {...p}><path d="M-12 0V-11H12V0Z" fill="#e2cd9d"/><path d="M-16-10-8-22H9L16-10Z" fill={thatch}/><path d="M-3 0V-7H3V0M-8-10-4-21M4-10 1-21" opacity=".75"/></At>;
const Farm=(p:At)=><At {...p}><path d="M-26-4 10-13 27 1-10 12Z" fill={gold} fillOpacity=".45"/><path d="M-21-1 15-9.5M-17 3 19-6M-13.5 7 23-2.5M-26-4v3M-10 12v2M27 1v2" opacity=".75"/></At>;
const Centre=({x,y,s=1,team='us'}:At&{team?:Team})=><At x={x} y={y} s={s}><Wash x={0} y={3} w={44} h={9} fill={earth} o={.4}/><path d="M-32 2V-14H32V2Z" fill="#dcc592"/><path d="M-38-12-29-26H29L38-12Z" fill={thatch}/><path d="M-13-24V-37H13V-24Z" fill="#dcc592"/><path d="M-19-35-8-51H8L19-35Z" fill={thatch}/><path d="M-6 2V-8Q0-14 6-8V2M-25-2v-7h7v7M18-2v-7h7v7M-4-29h8M-22-13l5-12M22-13l-5-12M-9-36l4-14M9-36 5-50" opacity=".75"/><Flag x={0} y={-50} s={.7} team={team}/></At>;
const Barracks=({x,y,s=1,team='us'}:At&{team?:Team})=><At x={x} y={y} s={s}><Wash x={0} y={3} w={34} h={7} fill={earth} o={.4}/><path d="M-26 1V-15H20V1Z" fill="#d8c18f"/><path d="M-31-13-22-28H15L25-13Z" fill="#9b7750"/><path d="M-7 1V-9H3V1" fill={ink} fillOpacity=".5"/><path d="M-21-6 -13 2M-13-6-21 2M-24-14l6-13M-9-14l3-13M7-14l1-13M31 2V-12M27 2V-10M25-8h9M25-3h9" opacity=".8"/><Flag x={-20} y={-27} s={.7} team={team}/></At>;
const Store=(p:At)=><At {...p}><Wash x={0} y={3} w={40} h={8} fill={earth} o={.4}/><path d="M-28 0V-22H28V0Z" fill="#dfc893"/><path d="M-34-20 0-40 34-20Z" fill={thatch}/><path d="M-9 0V-14H9V0" fill={ink} fillOpacity=".45"/><path d="M-28-11H-9M9-11H28M-18-22V0M18-22V0M-17-29 0-39M-20-21-4-36M14-21 5-35" opacity=".6"/></At>;
const Sacks=(p:At)=><At {...p}>{[[-9,0],[3,0],[-3,-8],[14,1]].map(([x,y],i)=><path key={i} d={`M${x-6} ${y}q-2-9 4-10l2-3 2 3q6 1 4 10z`} fill={i%2?gold:'#dcc79a'}/>)}</At>;
const Tower=({x,y,s=1,team='us'}:At&{team?:Team})=><At x={x} y={y} s={s}><Wash x={0} y={2} w={18} h={5} fill={earth} o={.45}/><path d="M-10 1-8-32H8L10 1Z" fill={stone}/><path d="M-12-31V-42h5v4h4v-4h6v4h4v-4h5v11Z" fill={stone}/><path d="M-1.5-20v8M1.5-20v8M-8-8h6M2-15h6M-7-25h5M3-3h5" opacity=".6"/><Flag x={0} y={-40} s={.75} team={team}/></At>;
const Lookout=({x,y,s=1,team='us'}:At&{team?:Team})=><At x={x} y={y} s={s}><path d="M-12 0-7-34M12 0 7-34M-10-13 9-24M10-13-9-24M-10-13H10"/><path d="M-11-34V-44H11V-34Z" fill="#cfae76"/><path d="M-15-44 0-56 15-44Z" fill={thatch}/><Flag x={0} y={-54} s={.7} team={team}/></At>;
const Mill=(p:At)=><At {...p}><path d="M-10 0-6-26H6L10 0Z" fill="#dfc893"/><path d="M-8-25 0-35 8-25Z" fill={thatch}/><path d="M0-25-19-39M0-25 17-41M0-25-16-9M0-25 18-11" strokeWidth="1.6"/><path d="M-19-39l5-4 7 8-4 3zM17-41l4 5-8 6-3-4zM-16-9l-4-5 9-6 2 3zM18-11l-5 4-7-8 4-3z" fill="#eadcb8"/></At>;
const Mine=(p:At)=><At {...p}><path d="M-17 0V-13M17 0V-13M-5 0V-13"/><path d="M-22-12-12-23H14L22-12Z" fill="#9b7750"/><path d="M4 0 13-10M8-11q5-1 8 5" strokeWidth="1.7"/><path d="M-15 0h8v-6h-8z" fill={hide}/></At>;
const Gold=(p:At)=><At {...p}><Wash x={0} y={2} w={24} h={6} fill={gold} o={.35}/><path d="M-19 2-13-8-6-5-3-15 5-12 9-5 15-8 20 2Z" fill={gold}/><path d="M-13-8-9 1M-3-15-1-4 5-12M9-5 8 1M15-8l-3 6" opacity=".7"/></At>;
/** Stakes along a line of points, near ones last. */
const Stakes=({line,team}:{line:[number,number][];team?:Team})=>{
  const at:[number,number][]=[];
  line.slice(1).forEach(([x2,y2],i)=>{const [x1,y1]=line[i],n=Math.max(1,Math.round(Math.hypot(x2-x1,y2-y1)/6));for(let k=0;k<n;k++)at.push([x1+(x2-x1)*k/n,y1+(y2-y1)*k/n]);});
  return <g fill="#b48d5c">{[...at].sort((a,b)=>a[1]-b[1]).map(([x,y],i)=><path key={i} d={`M${x-2.8} ${y}v-${12+i%3}l2.8-4 2.8 4v${12+i%3}z`}/>)}{team&&<Flag x={line[0][0]} y={line[0][1]-10} s={.8} team={team}/>}</g>;};

/* People */
const Tent=({x,y,s=1,team='us'}:At&{team?:Team})=><At x={x} y={y} s={s}><path d="M-15 0-1-20 15 0Z" fill={colour[team]} fillOpacity=".75"/><path d="M-1-20-5 0H4ZM-1-20v-5" fill="#e6d5ab"/></At>;
const Foot=({x,y,s=1,flip,team='us',arm='spear'}:At&{team?:Team;arm?:'spear'|'bow'|'sword'|'none'})=><At x={x} y={y} s={s} flip={flip}>
  <path d="M-3 0-2-9M4 0 2-9" strokeWidth="2.2"/><path d="M-7-7Q-8-20 0-22 8-20 7-7 0-4-7-7Z" fill={colour[team]}/><circle cy={-26} r="3.9" fill="#e3c095"/><path d="M-4.8-26.5Q-4-33 0-33.5 4-33 4.8-26.5Z" fill={steel}/>
  {arm==='spear'?<><path d="M9 3V-37"/><path d="M9-44 6.5-37h5z" fill={steel}/><ellipse cx={-5} cy={-13} rx="5" ry="6.5" fill="#d8c39a"/><path d="M-5-19v12M-10-13h10"/></>:
    arm==='bow'?<><path d="M10-30Q19-17 10-4M10-30V-4M3-17h15" /></>:arm==='sword'?<><path d="M6-15 17-29M8-20l5 4" strokeWidth="1.8"/><ellipse cx={-5} cy={-13} rx="5" ry="6.5" fill="#d8c39a"/></>:null}</At>;
const Rider=({x,y,s=1,flip,team='us'}:At&{team?:Team})=><At x={x} y={y} s={s} flip={flip}>
  <path d="M-15-11-19 0M-10-9-9 0M10-9 14 0M14-12 21-3" strokeWidth="2.2"/><path d="M-17-17Q-14-23-4-22L9-21Q13-33 20-35L28-28 25-24 20-26Q19-14 14-9L-12-8Q-18-10-17-17Z" fill={hide}/><path d="M-17-17Q-24-14-22-5M13-28q-5 2-6 7"/>
  <path d="M-7-18Q-8-34 0-36 7-34 6-18Z" fill={colour[team]}/><circle cy={-40} r="3.9" fill="#e3c095"/><path d="M-4.8-40.5Q-4-47 0-47.5 4-47 4.8-40.5Z" fill={steel}/><path d="M-10-22 30-46"/><path d="M36-50 28-47.5 30.5-43.5z" fill={steel}/></At>;
const Ram=({x,y,s=1,flip}:At)=><At x={x} y={y} s={s} flip={flip}><path d="M-22-4 0-25 22-4Z" fill="#9b7750"/><path d="M0-25V-4M-11-14.5V-4M11-14.5V-4M20-9H32" /><path d="M32-13h6v7h-6z" fill={steel}/><circle cx={-13} cy={-1} r="5" fill="#cfae76"/><circle cx={13} cy={-1} r="5" fill="#cfae76"/></At>;
const Villager=({x,y,s=1,flip,tool=true}:At&{tool?:boolean})=><At x={x} y={y} s={s} flip={flip}><path d="M-2.5 0-2-8M3 0 2-8" strokeWidth="2"/><path d="M-6-6Q-7-19 0-21 7-19 6-6Z" fill="#c9b184"/><circle cy={-25} r="3.8" fill="#e3c095"/><path d="M-6-26H6M-3.5-27Q0-32 3.5-27" fill={gold}/>{tool&&<path d="M4-14 14-28M9-30q6 0 8 6" strokeWidth="1.7"/>}</At>;
const Sheep=(p:At)=><At {...p}><path d="M-4 0V-3M4 0V-3"/><path d="M-8-4q-2-7 5-7 8-2 10 3l3 0 0 3-4 1q-6 4-14 0z" fill="#efe5cc"/></At>;
const Wagon=(p:At)=><At {...p}><path d="M-22-6H18L14-18H-18Z" fill="#a8845a"/><path d="M-14-18q2-9 9-8 6-6 11 0 8 0 6 8z" fill={gold} fillOpacity=".8"/><circle cx={-12} cy={-3} r="7" fill="#cfae76"/><circle cx={9} cy={-3} r="7" fill="#cfae76"/><path d="M-12-10V4M-19-3h14M9-10V4M2-3h14M18-8 34-13"/></At>;
const Host=({x,y,s=1,team='us',arm='spear',n=6,flip}:At&{team?:Team;arm?:'spear'|'bow'|'sword';n?:number})=><At x={x} y={y} s={s} flip={flip}><Wash x={0} y={2} w={n*8} h={8} fill={earth} o={.4}/>
  {Array.from({length:n},(_,i)=><Foot key={i} x={(i-(n-1)/2)*15+(i%2?4:-2)} y={i%2?4:-5} team={team} arm={arm} s={.85}/>)}</At>;
const Cavalry=({x,y,s=1,team='us',n=3,flip}:At&{team?:Team;n?:number})=><At x={x} y={y} s={s} flip={flip}><Wash x={0} y={2} w={n*20} h={9} fill={earth} o={.4}/>{Array.from({length:n},(_,i)=><Rider key={i} x={(i-(n-1)/2)*36} y={i%2?5:-4} team={team} s={.85}/>)}</At>;
/** The scout with the spyglass, large, from behind. */
const Scout=(p:At)=><At {...p}><path d="M-34 0Q-36-34-14-48L10-46Q24-30 20 0Z" fill={blue}/><path d="M-19-46Q-20-70-2-72 15-70 14-48 0-38-19-46Z" fill="#5a6f8c"/><path d="M14-58q5 2 4 7l-7 2" fill="#e3c095"/><path d="M17-60 46-68 48-61 19-53Z" fill={hide}/><path d="M36-65l2 7M17-44q14-2 13-12M-14-30Q-6-14-10 0M4-34Q10-18 7 0" opacity=".7"/></At>;
const Boughs=()=><path d="M0 0H92Q88 13 74 13 68 25 54 20 46 33 34 25 24 38 14 30 6 36 0 32Z" fill={leaf}/>;
const Block=({x,y,w=34,h=16,team='us'}:{x:number;y:number;w?:number;h?:number;team?:Team})=><g><rect x={x-w/2} y={y-h/2} width={w} height={h} rx="1.5" fill={colour[team]} fillOpacity=".8"/><path d={`M${x-w/2} ${y+h/2}L${x+w/2} ${y-h/2}`} stroke="#efe2bf"/></g>;

const cards:Record<string,ReactNode>={
  // I · The Founding
  Q1A:<><Farm x={62} y={78} s={1.35}/><Farm x={150} y={60} s={1.15}/><Farm x={140} y={112} s={1.55}/><Villager x={90} y={118} s={1.25}/><Mill x={208} y={72} s={1.15}/></>,
  Q1B:<><Store x={112} y={112} s={1.75}/><Sacks x={186} y={122} s={1.45}/><Sacks x={38} y={126} s={1.15}/><Foot x={214} y={106} s={1}/></>,
  Q1C:<><Farm x={62} y={104} s={1.8}/><Barracks x={166} y={86} s={1.55}/><Villager x={56} y={74} s={1}/><Foot x={150} y={130} s={1.05}/><Foot x={176} y={134} s={1.05}/></>,
  Q1D:<><Hill x={190} y={62} s={.9}/><Road d="M10 138Q90 96 224 74"/><Host x={104} y={118} s={1.55} n={6}/><Flag x={48} y={86} s={1.5}/></>,
  Q2A:<><Centre x={70} y={78} s={1.05}/><Centre x={160} y={126} s={1.35}/><Road d="M84 84Q110 96 132 116"/><Villager x={52} y={122} s={1}/></>,
  Q2B:<><Mill x={62} y={108} s={1.7}/><Farm x={122} y={118} s={1.25}/><Tower x={186} y={110} s={1.35}/><Foot x={214} y={126} s={1.1}/></>,
  Q2C:<><Farm x={58} y={74} s={1.35}/><Farm x={118} y={58} s={1.05}/><Barracks x={190} y={74} s={1.15}/><Host x={128} y={132} s={1.35} n={7}/></>,
  Q2D:<><Barracks x={48} y={66} s={1}/><Host x={96} y={102} s={1.15} n={8}/><Host x={126} y={136} s={1.35} n={9}/><Flag x={206} y={92} s={1.5}/></>,
  // II · The Frontier
  Q3A:<><Tower x={118} y={106} s={1.65}/><House x={62} y={98} s={1.2}/><House x={178} y={100} s={1.1}/><Stakes line={[[14,122],[70,132],[170,132],[226,122]]}/></>,
  Q3B:<><House x={34} y={92} s={1}/><Stakes line={[[8,118],[60,126],[112,118]]}/><Tower x={146} y={112} s={1.55}/><path d="M178 34Q166 84 186 142" stroke={red} strokeWidth="2.5" strokeDasharray="7 6"/><Wood x={214} y={110} s={.75}/></>,
  Q3C:<><House x={22} y={62} s={.7}/><Road d="M34 66Q80 78 112 100"/><Tower x={150} y={92} s={1.35}/><Stakes line={[[112,104],[136,124],[182,124],[206,104]]} team="us"/><Foot x={86} y={122} s={1.1}/></>,
  Q3D:<><Barracks x={78} y={118} s={1.55}/><Foot x={134} y={130} s={1.1}/><Stakes line={[[168,72],[196,64],[232,66]]} team="foe"/><House x={210} y={52} s={.9}/><Stakes line={[[168,72],[180,96],[234,104]]}/></>,
  Q4A:<><path d="M34 128 52 22" strokeWidth="2.6"/><path d="M52 22Q78 10 104 26T172 26Q158 40 174 58 148 66 122 54T44 66Z" fill={red}/><path d="M92 36q9-7 18 0l-4 6q-6 9-14 4z" fill="#e8c989"/><Host x={146} y={128} s={1.55} n={6} team="foe" arm="sword"/><Foot x={48} y={138} s={1.7} team="foe" arm="sword"/></>,
  Q4B:<><Boughs/><House x={184} y={76} s={.75}/><House x={208} y={80} s={.65}/><Stakes line={[[166,86],[226,90]]}/><path d="M192 56q-4-10 3-16t0-16" opacity=".5"/><Wood x={204} y={128} s={.8}/><Scout x={82} y={140} s={1.4}/></>,
  Q4C:<><Barracks x={74} y={86} s={1.5}/><Host x={172} y={96} s={1.05} n={5}/><path d="M34 128h66M38 120h58M42 112h50" stroke={hide} strokeWidth="7"/><path d="M34 128h66M38 120h58M42 112h50"/><Stakes line={[[126,134],[206,134]]}/><Flag x={214} y={100} s={1.4}/></>,
  Q4D:<><Stakes line={[[8,120],[84,124]]}/><Lookout x={118} y={128} s={1.55}/><Stakes line={[[150,124],[232,120]]}/><Hill x={204} y={76} s={.8}/><House x={38} y={92} s={1}/></>,
  // III · The Trial
  Q5A:<><Host x={116} y={92} s={1.25} n={6}/><Host x={124} y={130} s={1.5} n={6}/><Flag x={208} y={96} s={1.7}/></>,
  Q5B:<><Host x={92} y={124} s={1.55} n={6}/><Foot x={196} y={122} s={1.75} arm="bow"/></>,
  Q5C:<><Rider x={58} y={76} s={1.15}/><Foot x={122} y={74} s={1.15} arm="bow"/><Foot x={152} y={74} s={1.15} arm="bow"/><Ram x={190} y={122} s={1.15}/><Host x={90} y={130} s={1.25} n={5}/></>,
  Q5D:<><Ram x={56} y={120} s={1.2}/><Rider x={126} y={82} s={1.2} flip/><Foot x={122} y={134} s={1.35} arm="sword"/><Foot x={204} y={92} s={1.3} arm="bow"/><Villager x={186} y={134} s={1.3}/></>,
  Q6A:<><Block x={62} y={106}/><Block x={62} y={82}/><Ring x={62} y={94} r={34}/><Plan d="M96 90Q134 56 168 56" x={164} y={56} team="us"/><Block x={204} y={56}/><Host x={152} y={134} s={1} n={5}/></>,
  Q6B:<><Host x={82} y={124} s={1.4} n={5}/><path d="M146 90v24M134 102h24" stroke={red} strokeWidth="4"/><Rider x={198} y={122} s={1.35}/></>,
  Q6C:<><Host x={62} y={90} s={1.05} n={4}/><Plan d="M104 92Q124 104 136 104" x={132} y={104} team="us"/><Cavalry x={184} y={92} s={.95} n={2}/><Foot x={166} y={136} s={1.15} arm="bow"/><Foot x={192} y={136} s={1.15} arm="bow"/></>,
  Q6D:<><Block x={150} y={78} team="foe" w={44}/><Block x={150} y={56} team="foe" w={44}/><Block x={40} y={116}/><Plan d="M62 116Q132 144 186 122 216 108 200 82" x={201} y={88} turn={-108} team="us"/><path d="M62 104 108 80" stroke={blue} strokeWidth="2" strokeDasharray="3 5"/><path d="M104 74l10 10M114 74l-10 10" stroke={blue} strokeWidth="2.5"/></>,
  // IV · The Domain
  Q7A:<><Ring x={120} y={94} r={86}/><Centre x={120} y={92} s={1.05}/><House x={62} y={92} s={1}/><House x={178} y={92} s={1}/><House x={86} y={122} s={1.05}/><House x={152} y={124} s={1.05}/></>,
  Q7B:<><Centre x={48} y={78} s={.9}/><Farm x={104} y={88} s={.95}/><House x={120} y={116} s={1}/><Farm x={166} y={100} s={.95}/><House x={184} y={130} s={1}/><Plan d="M84 134Q120 142 146 138" x={142} y={138} team="us"/></>,
  Q7C:<><Centre x={44} y={66} s={.8}/><path d="M76 74Q124 78 158 104" stroke={hide} strokeWidth="2.5" strokeDasharray="6 6"/><Wood x={110} y={58} s={.75}/><Centre x={180} y={128} s={1.1}/><Farm x={118} y={132} s={.9}/></>,
  Q7D:<><Centre x={48} y={62} s={.72}/><Centre x={182} y={58} s={.72}/><Centre x={118} y={100} s={.72}/><Centre x={48} y={138} s={.72}/><Centre x={196} y={136} s={.72}/></>,
  Q8A:<><Centre x={64} y={94} s={1.05}/><Gold x={160} y={112} s={1.45}/><Villager x={122} y={120} s={1.2}/><Villager x={198} y={122} s={1.2} flip/></>,
  Q8B:<><Stakes line={[[14,92],[44,100]]}/><Stakes line={[[64,104],[96,112]]}/><Stakes line={[[116,116],[150,122]]}/><House x={30} y={78} s={.9}/><Plan d="M48 60Q106 62 140 82" x={137} y={80} turn={32} team="us"/><Gold x={196} y={112} s={1.35}/></>,
  Q8C:<><Hill x={62} y={76} s={.95}/><Gold x={206} y={76} s={1}/><Road d="M8 132Q110 118 194 82"/><Foot x={40} y={132} s={1.15}/><Villager x={76} y={128} s={1.15}/><Villager x={106} y={122} s={1.15}/><Foot x={142} y={118} s={1.15}/></>,
  Q8D:<><Hill x={34} y={62} s={.7}/><Mine x={78} y={112} s={1.55}/><Gold x={134} y={122} s={1.4}/><Centre x={186} y={86} s={.95}/><Villager x={176} y={132} s={1.15} flip/></>,
  // V · The Oath
  Q9A:<><Stakes line={[[150,96],[228,96]]} team="ally"/><House x={196} y={74} s={1}/><Host x={76} y={126} s={1.4} n={5}/><Plan d="M118 96Q130 84 142 86" x={138} y={86} team="us"/></>,
  Q9B:<><Road d="M8 134Q120 128 234 100"/><Wagon x={84} y={122} s={1.75}/><Sacks x={172} y={126} s={1.1}/><House x={204} y={78} s={1}/><Flag x={222} y={70} s={1} team="ally"/></>,
  Q9C:<><House x={48} y={58} s={.85}/><Flag x={62} y={52} s={.9} team="ally"/><Block x={98} y={70} team="foe"/><Block x={40} y={128}/><Plan d="M62 126Q130 134 168 96" x={166} y={99} turn={-48} team="us"/><Centre x={198} y={78} s={.75} team="foe"/><path d="M112 82Q132 92 152 86" stroke={red} strokeWidth="2.2" strokeDasharray="4 5"/></>,
  Q9D:<><Host x={58} y={116} s={1.1} n={4}/><Host x={184} y={116} s={1.1} n={4} team="ally" flip/><path d="M88 134H152L144 122H96Z" fill="#e8d6a8"/><path d="M104 130l10-5 8 4 14-5" stroke={red} strokeWidth="1.8"/><Flag x={22} y={86} s={1.2}/><Flag x={218} y={86} s={1.2} team="ally" flip/></>,
  Q10A:<><path d="M70 140 88 26M170 140 152 26" strokeWidth="2.6"/><path d="M88 28Q58 20 26 34L36 56 24 78Q56 66 81 76Z" fill={blue}/><path d="M152 28Q182 20 214 34L204 56 216 78Q184 66 159 76Z" fill={red}/><path d="M100 132 140 92M140 132 100 92M100 122l10 10M140 122l-10 10" strokeWidth="2.4"/></>,
  Q10B:<><ellipse cx={120} cy={112} rx={78} ry={24} fill="#a8845a"/><ellipse cx={120} cy={106} rx={78} ry={23} fill="#c39a66"/><path d="M106 58h28M120 58V96M108 58q0-9 0-12M120 58V44M132 58V46"/><path d="M108 45q-3-5 0-9 3 4 0 9M120 43q-3-5 0-9 3 4 0 9M132 45q-3-5 0-9 3 4 0 9" fill={gold}/>{[[70,102],[98,118],[146,118],[172,102]].map(([x,y])=><path key={x} d={`M${x-7} ${y-16}h14l-2 11q-5 4-10 0zM${x} ${y-3}v5M${x-5} ${y+3}h10`} fill={gold}/>)}<Foot x={34} y={116} s={1.35} arm="none"/><Foot x={206} y={116} s={1.35} arm="none" team="foe"/></>,
  Q10C:<><path d="M34 30H206V132H34Z" fill="#eedfb6"/><Block x={66} y={62}/><Block x={66} y={88}/><Block x={66} y={114}/><Plan d="M88 62Q130 48 156 70" x={153} y={68} turn={38} team="us"/><Plan d="M88 88H142" x={138} y={88} team="us"/><Plan d="M88 114Q130 128 156 106" x={153} y={109} turn={-38} team="us"/><circle cx={178} cy={88} r="11" stroke={red} strokeWidth="3"/><path d="M171 81l14 14M185 81l-14 14" stroke={red} strokeWidth="2.6"/></>,
  Q10D:<><path d="M30 36 78 24 122 36 166 24 212 36V126L166 114 122 126 78 114 30 126Z" fill="#eedfb6"/><path d="M78 24V114M122 36V126M166 24V114" opacity=".45"/><path d="M46 104Q60 72 92 82T132 60" stroke={red} strokeWidth="2.6" strokeDasharray="7 5"/><path d="M92 82Q118 100 148 92" stroke={red} strokeWidth="2.6" strokeDasharray="7 5"/><Pine x={54} y={66} s={.75}/><Pine x={66} y={72} s={.75}/><text x={148} y={64} fontFamily="Cinzel,serif" fontSize="30" fill={red} stroke="none">?</text><text x={172} y={104} fontFamily="Cinzel,serif" fontSize="22" fill={red} stroke="none">?</text></>,
};

const scenes:Record<string,ReactNode>={
  Q1:<><Wood x={60} y={70}/><Wood x={500} y={250} pine/><Road d="M280 180Q400 130 548 52"/><Centre x={240} y={184} s={1.45}/><Farm x={128} y={184} s={1.25}/><Farm x={170} y={240} s={1.35}/><House x={332} y={196} s={1}/>{[[330,240],[352,250],[374,238],[346,266]].map(([x,y])=><Sheep key={x} x={x} y={y} s={1.1}/>)}<Rider x={452} y={118} s={.9}/><Hill x={420} y={60} s={.9}/></>,
  Q2:<><Ridge x={450} y={78}/><Centre x={190} y={150} s={1.5}/><Farm x={82} y={176} s={1.15}/><Farm x={112} y={224} s={1.25}/><Mill x={60} y={132} s={1.1}/><Barracks x={390} y={180} s={1.4}/><Host x={400} y={246} s={1.05} n={7}/><Tower x={290} y={112} s={1}/><path d="M232 176Q290 214 330 196" stroke={hide} strokeWidth="2.5" strokeDasharray="6 6"/><Gold x={250} y={252} s={1.1}/></>,
  Q3:<><Stakes line={[[36,120],[96,92],[176,96],[206,136]]}/><Centre x={118} y={150} s={1.15}/><House x={64} y={164} s={.9}/><Stakes line={[[36,120],[42,176],[112,206],[190,188],[206,136]]} team="us"/><Ridge x={296} y={92} s={.85}/><Wood x={330} y={226} s={1.05}/><Wood x={400} y={176} s={.85} pine/><path d="M436 26Q404 120 454 282" stroke={red} strokeWidth="3" strokeDasharray="10 8"/><Plan d="M222 160Q290 178 370 128" x={367} y={130} turn={-32} team="us"/><Stakes line={[[474,96],[500,88],[536,94]]} team="foe"/><House x={506} y={74} s={.95}/></>,
  Q4:<><Wood x={92} y={70}/><Wood x={56} y={168} s={.9}/><Wood x={390} y={250} pine/><River d="M178 0Q204 46 176 86 146 124 196 160 224 190 176 226"/><path d="M146 108h54M146 120h54M152 102v24M194 102v24" stroke={hide} strokeWidth="3"/>
    <Stakes line={[[324,82],[384,40],[470,28],[542,52]]}/><Farm x={398} y={96} s={1.25}/><Farm x={492} y={146} s={1.05}/><House x={460} y={78} s={1.35}/><House x={516} y={96} s={1}/><Mill x={440} y={156} s={1.2}/><Tower x={330} y={112} s={1.05} team="foe"/>
    <Stakes line={[[350,142],[372,164]]}/><Stakes line={[[412,186],[470,196],[540,166],[542,52]]} team="foe"/><Plan d="M182 246Q230 178 336 190 366 186 386 168" x={382} y={171} turn={-42}/>
    <Wash x={118} y={278} w={96} h={13} fill={earth} o={.45}/><Tent x={48} y={282}/><Tent x={80} y={276} s={1.1}/><Tent x={150} y={282} s={1.1}/><Host x={128} y={264} s={.8} n={5}/><Flag x={104} y={262} s={2}/></>,
  Q5:<><Barracks x={92} y={96} s={1.25}/><Host x={250} y={116} s={1.05} n={7}/><Host x={262} y={156} s={1.1} n={7}/><Flag x={336} y={112} s={1.5}/><Rider x={150} y={222} s={1}/><Rider x={196} y={232} s={1}/>
    <Plan d="M350 124Q420 90 500 44" x={496} y={46} turn={-32} team="us"/><Plan d="M356 140Q440 128 520 122" x={516} y={122} turn={-4} team="us"/><Plan d="M356 156Q440 176 516 202" x={512} y={200} turn={18} team="us"/><Plan d="M340 176Q396 226 452 262" x={449} y={260} turn={36} team="us"/><Wood x={440} y={62} s={.7}/><Hill x={470} y={168} s={.6}/><Wood x={50} y={250} s={.85}/></>,
  Q6:<><River d="M282 0Q256 80 292 150T276 300"/><Wood x={70} y={64} s={.9}/><Wood x={500} y={254} s={.9} pine/>{[92,138,184].map(y=><Block key={y} x={150} y={y} w={58} h={24}/>)}{[92,138,184].map(y=><Block key={y} x={420} y={y} w={58} h={24} team="foe"/>)}<Plan d="M190 138H262" x={258} y={138} team="us"/><Plan d="M380 116Q340 116 318 126" x={321} y={125} turn={160}/><Plan d="M380 160Q340 164 318 152" x={321} y={153} turn={198}/><Flag x={92} y={150} s={1.7}/><Flag x={480} y={150} s={1.7} team="foe"/><Hill x={180} y={266} s={.8}/></>,
  Q7:<><Ridge x={330} y={64} s={.8}/><Centre x={108} y={200} s={1.25}/><Farm x={188} y={222} s={1}/><House x={52} y={222} s={.9}/><River d="M300 300Q270 220 320 168T360 90"/><Gold x={238} y={128} s={1}/><Wood x={404} y={214} s={1}/><Gold x={496} y={92} s={1.2}/><Farm x={476} y={256} s={1.1}/>{[[210,176],[388,142],[512,178]].map(([x,y])=><Fragment key={x}><Ring x={x} y={y} r={24}/><text x={x-5} y={y+7} fontFamily="Cinzel,serif" fontSize="20" fill={blue} stroke="none">?</text></Fragment>)}</>,
  Q8:<><Centre x={92} y={196} s={1.25}/><House x={40} y={222} s={.9}/><Farm x={156} y={238} s={1.05}/><Ridge x={280} y={142} s={1.35}/><Wood x={230} y={248} s={.85}/><Gold x={468} y={122} s={1.9}/><path d="M140 178Q210 196 270 178 350 190 430 138" stroke={hide} strokeWidth="2.8" strokeDasharray="7 6"/><Pine x={410} y={228} s={1}/><Pine x={430} y={238} s={1.1}/><Villager x={176} y={196} s={.95}/></>,
  Q9:<><Stakes line={[[356,96],[404,66],[488,70],[526,104]]} team="ally"/><Centre x={440} y={134} s={1.1} team="ally"/><House x={496} y={142} s={.85}/><Stakes line={[[356,96],[372,150],[440,178],[514,156],[526,104]]}/><Host x={450} y={232} s={.95} n={5} team="foe"/><Plan d="M452 204V192" x={452} y={196} turn={-90}/><Tent x={60} y={208} s={1.2}/><Tent x={98} y={218} s={1.2}/><Flag x={80} y={184} s={1.6}/><Host x={90} y={256} s={.9} n={5}/><path d="M344 118Q240 110 128 188" stroke={hide} strokeWidth="2.8" strokeDasharray="7 6"/><Rider x={232} y={150} s={.95} flip team="ally"/><Wood x={250} y={62} s={.9}/><Wood x={278} y={244} s={.8} pine/></>,
  Q10:<><path d="M70 62H490L536 250H24Z" fill="#b98d5a"/><path d="M24 250v16H536v-16" fill="#96703f"/><path d="M132 82 246 74 262 88 424 80 452 222 110 230Z" fill="#eedfb6"/><path d="M160 196Q210 130 282 160T404 118" stroke={red} strokeWidth="3" strokeDasharray="10 6"/><Wood x={190} y={126} s={.6}/><Centre x={176} y={214} s={.6}/><Centre x={398} y={122} s={.6} team="foe"/><Hill x={310} y={214} s={.5}/>
    <Foot x={62} y={78} s={1.4} arm="none"/><Foot x={250} y={62} s={1.4} arm="none" team="ally"/><Foot x={500} y={82} s={1.4} arm="none" team="foe"/><Flag x={84} y={186} s={1.3}/><Flag x={484} y={196} s={1.3} team="foe"/><path d="M470 100h18l-3 14q-6 5-12 0zM479 118v7M472 126h14" fill={gold}/></>,
};

/** A light hand: lines tremble a little, washes stay thin. */
function Drawing({view,className,children}:{view:string;className:string;children:ReactNode}){
  const id=useId().replace(/[^a-zA-Z0-9]/g,'');
  return <svg className={className} viewBox={view} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">
    <filter id={'ink'+id} x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="1" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter>
    <radialGradient id={'wash'+id}><stop offset=".25" stopColor={earth} stopOpacity=".34"/><stop offset=".6" stopColor={leaf} stopOpacity=".15"/><stop offset="1" stopColor={earth} stopOpacity="0"/></radialGradient>
    <rect width="100%" height="100%" fill={`url(#wash${id})`}/>
    <g fill="none" stroke={ink} strokeWidth="1.15" strokeLinejoin="round" strokeLinecap="round" fillOpacity=".78" filter={`url(#ink${id})`}>{children}</g></svg>;
}
export const hasScene=(id:string)=>Object.hasOwn(scenes,id);
export const hasCard=(id:string)=>Object.hasOwn(cards,id);
export default function InscriptionArt({id}:{id:string}){
  return hasScene(id)?<Drawing view="0 0 560 300" className="inscription-scene-art">{scenes[id]}</Drawing>:
    hasCard(id)?<Drawing view="0 0 240 150" className="inscription-card-art">{cards[id]}</Drawing>:null;
}
