import type {GameConfiguration} from '../../../functions/src/domain/types';
import {defaultEventGame,warmupModeNames,type EventWarmupFormat,type EventWarmupMode,type EventWarmupPolicy} from '../domain/eventAdministration';
import {formatName} from '../domain/league';
import {GameSettingsEditor} from './GameSettingsEditor';

const formats:EventWarmupFormat[]=['ONE_V_ONE','TWO_V_TWO','THREE_V_THREE','FOUR_V_FOUR','FFA'];
const summaries:Record<EventWarmupMode,string>={
  RIGID:'Players choose opponents and play to the announced rules.',
  SEMI_OPEN:'Players agree on a format and opponents before play.',
  SPECIAL:'Players compete in a custom scenario. The Emperor can review unusual results.',
};

function FormatField({value,onChange}:{value:EventWarmupFormat|undefined;onChange:(format:EventWarmupFormat)=>void}){
  return <label>Battle format<select value={value??'ONE_V_ONE'} onChange={event=>onChange(event.target.value as EventWarmupFormat)}>
    {formats.map(format=><option key={format} value={format}>{formatName(format)}</option>)}
  </select></label>;
}

function WarmupGameFields({config,onChange,special=false,ffa=false}:{config:GameConfiguration;onChange:(config:GameConfiguration)=>void;special?:boolean;ffa?:boolean}){
  const victory=config.victory.customRuleCode?'SPECIAL':config.victory.wonder||config.victory.relic?'STANDARD':'CONQUEST';
  return <>
    {!special&&ffa&&import.meta.env?.VITE_AOF_RECKONING_V1==='enabled'&&<label>
      <input type="checkbox" checked={config.diplomacyEnabled===true}
        onChange={event=>onChange({...config,diplomacyEnabled:event.target.checked})}/>Allow diplomacy
    </label>}
    {special?<><label>Scenario or custom map<input required maxLength={80} value={config.maps.pool[0]??''}
      onChange={event=>onChange({...config,maps:{selectionMode:'ADMIN',pool:[event.target.value]}})}/></label>
      <label>How to win<input required maxLength={80} value={config.victory.customRuleCode??''}
        onChange={event=>onChange({...config,victory:{conquest:false,wonder:false,relic:false,customRuleCode:event.target.value}})}/></label></>:
      <label>Victory condition<select value={victory} onChange={event=>onChange({...config,victory:{conquest:true,wonder:event.target.value==='STANDARD',relic:event.target.value==='STANDARD',customRuleCode:null}})}>
        <option value="CONQUEST">Conquest</option><option value="STANDARD">Standard (Conquest, Wonder, Relic)</option>
      </select></label>}
    <GameSettingsEditor act="Warmup" config={config} onChange={onChange} locationVisible={!special}/>
  </>;
}

export function newWarmupPolicy(mode:EventWarmupMode,previous?:EventWarmupPolicy|null):EventWarmupPolicy {
  const previousGame={...(previous?.mode==='SPECIAL'?defaultEventGame():previous?.gameConfig??defaultEventGame()),diplomacyEnabled:false};
  if(mode==='SPECIAL')return {mode,format:'ONE_V_ONE',gameConfig:{...defaultEventGame(),maps:{pool:[],selectionMode:'ADMIN'},
    additionalSettings:{mapStyle:'CUSTOM'},victory:{conquest:false,wonder:false,relic:false,customRuleCode:''}}};
  if(mode==='SEMI_OPEN')return {mode,gameConfig:previousGame,formats:[{label:'',format:'ONE_V_ONE',gameConfig:previousGame}]};
  return {mode,format:'ONE_V_ONE',gameConfig:previousGame};
}

export function WarmupSettingsEditor({policy,onChange}:{policy:EventWarmupPolicy;onChange:(policy:EventWarmupPolicy)=>void}){
  const options=policy.formats??[];
  const updateOptions=(updated:NonNullable<EventWarmupPolicy['formats']>)=>onChange({...policy,formats:updated,gameConfig:updated[0].gameConfig});
  return <>
    <label>Warmup mode<select value={policy.mode} onChange={event=>onChange(newWarmupPolicy(event.target.value as EventWarmupMode,policy))}>
      {Object.entries(warmupModeNames).map(([mode,name])=><option key={mode} value={mode}>{name}</option>)}
    </select></label>
    <p>{summaries[policy.mode]}</p>
    {policy.mode==='SEMI_OPEN'?<>
      {options.map((option,index)=><fieldset key={index}><legend>{option.label||'Permitted format'}</legend>
        <label>Format name<input required maxLength={80} value={option.label} onChange={event=>updateOptions(options.map((row,i)=>i===index?{...row,label:event.target.value}:row))}/></label>
        <FormatField value={option.format} onChange={format=>updateOptions(options.map((row,i)=>i===index?
          {...row,format,gameConfig:{...row.gameConfig,diplomacyEnabled:format==='FFA'&&row.gameConfig.diplomacyEnabled===true}}:row))}/>
        <WarmupGameFields config={option.gameConfig} ffa={option.format==='FFA'}
          onChange={gameConfig=>updateOptions(options.map((row,i)=>i===index?{...row,gameConfig}:row))}/>
        {options.length>1&&<button type="button" onClick={()=>updateOptions(options.filter((_,i)=>i!==index))}>Remove this format</button>}
      </fieldset>)}
      <button type="button" onClick={()=>updateOptions([...options,{format:'ONE_V_ONE',label:'',gameConfig:defaultEventGame()}])}>Add a permitted format</button>
    </>:<>
      <FormatField value={policy.format} onChange={format=>onChange({...policy,format,
        gameConfig:{...policy.gameConfig,diplomacyEnabled:format==='FFA'&&policy.gameConfig.diplomacyEnabled===true}})}/>
      <WarmupGameFields config={policy.gameConfig} ffa={policy.format==='FFA'}
        onChange={gameConfig=>onChange({...policy,gameConfig})} special={policy.mode==='SPECIAL'}/>
    </>}
  </>;
}
