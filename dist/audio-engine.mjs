import {escape} from './format.mjs';
import {subscribeActionEvents} from './action-events.mjs';

const storageKey='wayfarer-audio-v1';
const defaults={master:.7,sfx:.65,ambience:.32,voice:1,muted:false};
const allowed=new Set(['dice','swing','hit','parry','critical','arcane','flame','frost','thunder','door','lock','coins','turn','tavern','dungeon','combat']);
const channels=['master','sfx','ambience','voice'];
const titles={master:'Master',sfx:'SFX',ambience:'Ambience',voice:'Voice'};
const clamp=value=>Math.max(0,Math.min(1,value));
let settings={...defaults};
try {
  const saved=JSON.parse(globalThis.localStorage?.getItem(storageKey));
  for(const channel of channels)if(Number.isFinite(saved?.[channel]))settings[channel]=clamp(saved[channel]);
  if(typeof saved?.muted==='boolean')settings.muted=saved.muted;
} catch {}
const listeners=new Set();
export const voiceVolume=()=>settings.muted?0:settings.master*settings.voice;
export function subscribeVolume(callback){listeners.add(callback);return ()=>listeners.delete(callback);}
let context,master,sfx,ambience,loop,desiredTrack,loopRequest=0;
const buffers=new Map();
let voices=0,lastClatter=0;

function updateGains(){
  if(!context)return;
  master.gain.setTargetAtTime(settings.muted?0:settings.master,context.currentTime,.025);
  sfx.gain.setTargetAtTime(settings.sfx,context.currentTime,.025);
  ambience.gain.setTargetAtTime(settings.ambience,context.currentTime,.065);
}
export function setAudioVolume(channel,value){
  if(channel==='muted')settings.muted=Boolean(value);
  else if(channels.includes(channel)&&Number.isFinite(value))settings[channel]=clamp(value);
  else return;
  try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{}
  updateGains();
  for(const listener of listeners)listener();
  if(channel==='ambience'||channel==='muted'||channel==='master')void changeAmbience(desiredTrack);
}

export function audioControls(){
  return `<div class="audio-controls"><label><input type="checkbox" data-audio-channel="muted"${settings.muted?' checked':''}> Mute all audio</label>${
    channels.map(channel=>`<label><span>${escape(titles[channel])}</span><input type="range" min="0" max="100" value="${Math.round(settings[channel]*100)}" data-audio-channel="${channel}"></label>`).join('')
  }</div>`;
}
function buffer(name){
  if(!buffers.has(name))buffers.set(name,fetch(new URL('assets/audio/'+name+'.wav',import.meta.url))
    .then(response=>{if(!response.ok)throw Error('Audio unavailable.');return response.arrayBuffer();})
    .then(data=>context.decodeAudioData(data)).catch(()=>{buffers.delete(name);return null;}));
  return buffers.get(name);
}
async function unlock(){
  if(!context){
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)return;
    context=new Audio();
    master=context.createGain();sfx=context.createGain();ambience=context.createGain();
    master.connect(context.destination);sfx.connect(master);ambience.connect(master);
    updateGains();
  }
  try{
    if(context.state!=='running')await context.resume();
    void changeAmbience(desiredTrack);
  }catch{}
}
export async function playSound(name,{volume=1,rate=1}={}){
  if(!context||context.state!=='running'||settings.muted||!settings.master||!settings.sfx||voices>=10||!allowed.has(name))return;
  voices++;
  try{
    const clip=await buffer(name);
    if(!clip||context.state!=='running'||settings.muted)return;
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=clip;source.playbackRate.value=rate;gain.gain.value=volume;
    source.connect(gain).connect(sfx);
    await new Promise(resolve=>{source.onended=resolve;source.start();});
    source.disconnect();gain.disconnect();
  }finally{voices--;}
}

export function playDiceClatter({faces,speed}){
  const now=performance.now();
  if(speed<1.1||now-lastClatter<34)return;
  lastClatter=now;
  void playSound('dice',{rate:1.34-faces*.023+(Math.random()-.5)*.12,volume:Math.min(.85,speed/8)});
}

async function changeAmbience(track){
  desiredTrack=track;
  const ticket=++loopRequest;
  if(!context||context.state!=='running')return;
  const next=settings.muted||!settings.master||!settings.ambience?null:track;
  if(next===loop?.name)return;
  const clip=next?await buffer(next):null;
  if(ticket!==loopRequest)return;
  const time=context.currentTime;
  if(loop){
    const {source,gain}=loop;
    if(gain.gain.cancelAndHoldAtTime)gain.gain.cancelAndHoldAtTime(time);
    else gain.gain.cancelScheduledValues(time);
    gain.gain.linearRampToValueAtTime(0,time+.7);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.stop(time+.75);
    loop=null;
  }
  if(!clip)return;
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=clip;source.loop=true;
  source.connect(gain).connect(ambience);
  gain.gain.setValueAtTime(0,time);
  gain.gain.linearRampToValueAtTime(.68,time+.7);
  source.start();
  loop={name:next,source,gain};
}

export function syncAmbience(map,inCombat){
  const track=map?(inCombat?'combat':map.ambience??(map.module==='YPHub'?'tavern':'dungeon')):null;
  if(track!==desiredTrack)void changeAmbience(track);
}
export function actionSounds(event,phase){
  if(phase==='start'&&event.kind==='attack')return ['swing'];
  if(phase!=='reveal')return [];
  if(event.kind==='attack')return [/critical/i.test(event.outcome??'')?'critical':/miss|block|parry/i.test(event.outcome??'')?'parry':'hit'];
  if(event.kind==='spell'){
    const type=event.type??event.impacts?.find(impact=>impact.type)?.type;
    return [({fire:'flame',cold:'frost',thunder:'thunder',lightning:'thunder',necromancy:'frost',N:'frost',evocation:'flame',V:'flame',abjuration:'arcane',A:'arcane',T:'arcane'})[type??event.school]??'arcane'];
  }
  return ({door:['door'],lockpick:['lock'],loot:['coins'],trade:['coins']})[event.kind]??[];
}
subscribeActionEvents((event,phase)=>{
  for(const sound of actionSounds(event,phase))void playSound(sound);
});
if(globalThis.document){
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{if(!context||context.state==='suspended')void unlock();},{passive:true,capture:true});
  document.addEventListener('input',event=>{
    const channel=event.target.dataset?.audioChannel;
    if(!channel)return;
    setAudioVolume(channel,channel==='muted'?event.target.checked:Number(event.target.value)/100);
    for(const input of document.querySelectorAll('[data-audio-channel="'+channel+'"]')){
      if(input===event.target)continue;
      if(channel==='muted')input.checked=event.target.checked;
      else input.value=event.target.value;
    }
  });
}
