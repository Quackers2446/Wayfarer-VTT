// Aneirin's tune: a short original air, plucked from noise the way a string rings (Karplus–Strong).
import {playTune} from './audio-engine.mjs';

// [beat, MIDI note] in D dorian, three to the bar; a bass note opens each bar.
const MELODY=[[0,69],[1,74],[2,76],[3,77],[4.5,76],[5,74],[6,72],[7,76],[8,74],[9,69],
  [12,69],[13,74],[14,76],[15,77],[16,81],[17,79],[18,77],[19,76],[20,72],[21,74]];
const BASS=[[0,50],[3,53],[6,48],[9,50],[12,50],[15,53],[18,55],[19.5,48],[21,50],[21.25,57],[21.5,62]];
const BEAT=.36,SECONDS=BEAT*24+1.6;

export function renderTune(context){
  const rate=context.sampleRate,out=context.createBuffer(1,Math.ceil(SECONDS*rate),rate),data=out.getChannelData(0);
  let seed=1;
  const noise=()=>(seed=(seed*16807)%2147483647)/1073741823-1;
  const pluck=(at,note,loud,ring)=>{
    const period=Math.round(rate/(440*2**((note-69)/12))),line=new Float32Array(period);
    // Softened noise: a fingertip, not a plectrum.
    let last=0;
    for(let i=0;i<period;i++)line[i]=last=(last+noise())/2;
    const start=Math.floor(at*rate),length=Math.min(data.length-start,Math.floor(ring*rate));
    for(let i=0;i<length;i++){
      const here=i%period,value=line[here];
      line[here]=(value+line[(here+1)%period])*.4975;
      data[start+i]+=value*loud*Math.min(1,i/90,(length-i)/400);
    }
  };
  for(const [beat,note] of MELODY)pluck(beat*BEAT+.05,note,.42,1.5);
  for(const [beat,note] of BASS)pluck(beat*BEAT+.05,note,.3,1.8);
  return out;
}

export const playLute=()=>playTune(renderTune,{volume:.7});
