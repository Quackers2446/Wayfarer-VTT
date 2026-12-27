// The beat between the last "Ready" and the door: the party's banner over the tavern, counting down.
// It lives outside the app's markup, so screen redraws never restart it.
import {playSound} from './audio-engine.mjs';

const COUNT=['3','2','1','Go!'],FIRST=1100,BEAT=700,LINGER=600;
let shown=null;

/**
 * Show the send-off for one departure, once however often it is asked for. Resolves when it has finished.
 * `heroes` are {name, face}; `face` is a canvas already holding their portrait, if there is one.
 */
export function showSendOff({key,title,detail,heroes}){
  if(typeof document==='undefined')return Promise.resolve();
  if(shown?.key===key)return shown.done;
  document.querySelector('.send-off')?.remove();
  const make=(tag,name,text)=>{
    const node=document.createElement(tag);
    if(name)node.className=name;
    if(text)node.textContent=text;
    return node;
  };
  const banner=make('div','send-off'),row=make('ul'),count=make('p','send-off-count');
  banner.setAttribute('role','status');
  count.setAttribute('aria-hidden','true');
  heroes.forEach((hero,seat)=>{
    const item=make('li'),face=make('span','send-off-face');
    item.style.setProperty('--seat',seat);
    if(hero.face){
      const canvas=make('canvas');
      canvas.width=hero.face.width;canvas.height=hero.face.height;
      canvas.getContext('2d').drawImage(hero.face,0,0);
      face.append(canvas);
    }else face.textContent=hero.name.charAt(0);
    item.append(face,make('span','',hero.name));
    row.append(item);
  });
  banner.append(make('p','send-off-ready','Everyone is ready'),make('h2','',title),make('p','send-off-detail',detail),row,count);
  document.body.append(banner);
  void playSound('thunder',{volume:.55});
  COUNT.forEach((word,i)=>setTimeout(()=>{
    // A fresh span each beat, so its pop plays again.
    count.replaceChildren(make('span','',word));
    if(i===COUNT.length-1)void playSound('door-stone');
  },FIRST+i*BEAT));
  const done=new Promise(resolve=>setTimeout(()=>{banner.remove();resolve();},FIRST+(COUNT.length-1)*BEAT+LINGER));
  shown={key,done};
  return done;
}

/** Settles once any send-off on screen has finished. */
export const sendOffDone=()=>shown?.done??Promise.resolve();
