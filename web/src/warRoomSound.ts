/** The sound of entering the War Room: iron struck once, far away in a stone hall. The browser makes it from a few numbers, so there is no file to
 * load. It is asked for only after the room stands on the screen, runs outside the page's own work and takes itself apart when it has faded. */
export interface Iron {
  /** Pitch, loudness and fading time of each tone of the metal. A phone cannot play the lowest ones, so the middle ones carry them. */
  tones:readonly (readonly [hertz:number,level:number,seconds:number])[];
  attack:number;hall:number;wet:number;bright:number;second?:number;air?:number;
}
export const iron:Iron={tones:[[58,.9,4.2],[116.8,.55,3.6],[161,.42,3],[233,.26,2.3],[318,.17,1.7],[447,.09,1.1],[611,.05,.7]],attack:.035,hall:2.1,wet:.6,bright:1500};

const key='aof-war-room-sound';
export const soundOn=()=>{try{return localStorage.getItem(key)!=='off';}catch{return true;}};
export const keepSound=(on:boolean)=>{try{localStorage.setItem(key,on?'on':'off');}catch{/* It holds for this visit. */}};

/** Lays the sound into any audio context; returns when it has faded, in seconds from `at`. */
export function strike(context:BaseAudioContext,{tones,attack,hall,wet,bright,second,air}:Iron=iron,at=context.currentTime){
  const out=context.createGain(),limit=context.createDynamicsCompressor(),soft=context.createBiquadFilter(),far=context.createGain(),near=context.createGain();
  soft.type='lowpass';soft.frequency.value=bright;soft.Q.value=-3;far.gain.value=wet*.7;near.gain.value=1-wet*.6;out.gain.value=.62;
  soft.connect(near).connect(limit);limit.connect(out).connect(context.destination);
  // The hall: six walls that answer one another, each a little duller every time. Nothing has to be computed beforehand.
  [.053,.067,.079,.097,.113,.131].forEach((distance,i)=>{
    const way=context.createDelay(.2),back=context.createGain(),stone=context.createBiquadFilter(),place=context.createStereoPanner();
    way.delayTime.value=distance;back.gain.value=.001**(distance/hall);stone.type='lowpass';stone.frequency.value=bright*.7;stone.Q.value=-6;place.pan.value=(i%2?1:-1)*(.35+i*.1);
    soft.connect(way);way.connect(stone).connect(back).connect(way);stone.connect(place).connect(far);
  });
  far.connect(limit);
  let end=0;
  const blow=(start:number,force:number)=>tones.forEach(([hertz,level,seconds],i)=>{
    const tone=context.createOscillator(),gain=context.createGain();
    tone.frequency.setValueAtTime(hertz*1.006,start);tone.frequency.exponentialRampToValueAtTime(hertz,start+.35);
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(level*force*.32,start+attack*(1+i*.12));gain.gain.exponentialRampToValueAtTime(.0001,start+attack+seconds);
    tone.connect(gain).connect(soft);tone.start(start);tone.stop(start+attack+seconds+.05);end=Math.max(end,start-at+attack+seconds);
  });
  blow(at,1);
  if(second)blow(at+second,.45);
  if(air){
    const wind=context.createBufferSource(),low=context.createBiquadFilter(),gain=context.createGain(),breath=context.createBuffer(1,context.sampleRate,context.sampleRate),data=breath.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    wind.buffer=breath;wind.loop=true;low.type='bandpass';low.frequency.value=190;low.Q.value=.8;
    gain.gain.setValueAtTime(.0001,at);gain.gain.linearRampToValueAtTime(air,at+.5);gain.gain.linearRampToValueAtTime(.0001,at+2.4);
    wind.connect(low).connect(gain).connect(limit);wind.start(at);wind.stop(at+2.5);end=Math.max(end,2.5);
  }
  end+=hall*.7;
  out.gain.setValueAtTime(.62,at+end-.8);out.gain.linearRampToValueAtTime(0,at+end);
  return end;
}

let playing:AudioContext|null=null;
/** Plays it once. A browser that refuses stays silent. */
export async function playEntrance(){
  if(playing||typeof AudioContext==='undefined')return;
  try{
    const context=playing=new AudioContext({latencyHint:'playback'});
    const done=()=>{if(playing===context)playing=null;void context.close().catch(()=>{});};
    await context.resume();
    if(context.state!=='running'){done();return;}
    setTimeout(done,strike(context)*1000+300);
  }catch{playing=null;}
}
export const silence=()=>{const context=playing;playing=null;void context?.close().catch(()=>{});};
