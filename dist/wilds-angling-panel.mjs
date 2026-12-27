// The rod's panel: a line of words, the two gauges of a fight or the fish just landed, and one big button.
// It sits at the foot of the board, clear of the water, and is kept up to date without redrawing the game.
import {FISH,fishName,fishPrice,sizeWord} from './wilds-fishing.mjs';
import {coinValueText} from './coin-purse.mjs';
import {ART_H,ART_W,drawCatch} from './wilds-fish-art.mjs';

const make=(parent,tag,className,text='')=>{const element=document.createElement(tag);element.className=className;element.textContent=text;parent.append(element);return element;};
const set=(element,text)=>{if(element.textContent!==text)element.textContent=text;};

export function createPanel({press,release,away}){
  let parts=null,drawn='';
  function build(){
    const root=document.createElement('div');root.className='game-angling';root.setAttribute('role','group');root.setAttribute('aria-label','Fishing');
    const words=make(root,'p','game-angling-words');words.setAttribute('role','status');
    const caught=make(root,'div','game-angling-catch'),art=make(caught,'canvas','game-angling-art');
    art.width=ART_W;art.height=ART_H;art.setAttribute('aria-hidden','true');
    const label=make(caught,'div','game-angling-name'),name=make(label,'strong',''),size=make(label,'small','');
    const gauges=make(root,'div','game-angling-gauges');
    const gauge=(kind,title)=>{
      const row=make(gauges,'div','game-angling-gauge '+kind);make(row,'span','',title);
      const bar=make(row,'div','game-angling-bar');bar.setAttribute('role','meter');bar.setAttribute('aria-label',title);
      bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');
      return {bar,fill:make(bar,'i','')};
    };
    const line=gauge('is-line','Line in'),strain=gauge('is-strain','Tension');
    const buttons=make(root,'div','game-angling-buttons');
    const go=make(buttons,'button','game-button game-angling-go');go.type='button';
    const close=make(buttons,'button','game-button game-angling-away','✕');close.type='button';
    close.setAttribute('aria-label','Put the rod away');close.title='Put the rod away (Esc)';
    go.addEventListener('pointerdown',event=>{if(event.button)return;event.preventDefault();press();});
    // A click from the keyboard is a tap; the pointer presses and holds.
    go.addEventListener('click',event=>{if(!event.detail){press();release();}});
    close.addEventListener('click',away);
    for(const type of ['pointerup','pointercancel'])addEventListener(type,release,true);
    return {root,words,caught,art,name,size,gauges,line,strain,go};
  }
  function fill({bar,fill},value){
    const percent=Math.round(value*100);
    fill.style.width=percent+'%';bar.setAttribute('aria-valuenow',String(percent));
  }
  return {
    update(view,host){
      parts??=build();
      const {root,words,caught,art,name,size,gauges,line,strain,go}=parts;
      if(host&&root.parentNode!==host)host.append(root);
      root.dataset.state=view.state;
      root.classList.toggle('is-running',view.state==='fight'&&view.run);
      root.classList.toggle('is-danger',view.state==='fight'&&view.strain>.7);
      gauges.hidden=view.state!=='fight';
      caught.hidden=!view.caught;
      set(go,view.label);go.classList.toggle('is-held',view.held);
      if(view.state==='fight'){fill(line,view.line);fill(strain,view.strain);}
      if(view.caught){
        const {id,cm}=view.caught,junk=FISH[id]?.junk;
        if(drawn!==id+cm){drawn=id+cm;drawCatch(art.getContext('2d'),id,FISH[id]?.colour);}
        set(name,fishName(id));set(size,junk?'':[sizeWord(id,cm),cm+' cm','worth '+coinValueText(fishPrice(id,cm))].filter(Boolean).join(' · '));
      }else drawn='';
      // What came of it is said once, in full, under the picture.
      set(words,view.caught?view.caught.words:view.words);
      words.hidden=!words.textContent;
    },
    remove(){parts?.root.remove();drawn='';},
  };
}
