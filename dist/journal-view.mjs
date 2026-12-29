// The Field Journal: everything a hero has met, caught, collected, won and lost, in one window.
import {combineJournals} from './journal.mjs';
import {bestiaryGroups,bestiarySource} from './journal-catalogue.mjs';
import {FISH} from './wilds-fishing.mjs';
import {ART_H,ART_W,drawCatch} from './wilds-fish-art.mjs';
import {ANIMALS} from './wilds.mjs';
import {PETS,petInfo} from './pets.mjs';
import {PLACE_IDS,placeName} from './delve-records.mjs';
import {coinValueText} from './coin-purse.mjs';
import {bestiaryTokenPath} from './rules-library.mjs';
import {monsterArtwork} from './monster-art.mjs';

const TABS=[['bestiary','Bestiary'],['fishing','Fishing'],['creatures','Pets & wildlife'],['records','Records']];
const STYLE=`
.field-journal{width:min(940px,96vw);max-width:96vw;height:min(760px,92vh);padding:0;border:1px solid #ffffff22;border-radius:16px;
  background:#141a28;color:#eef1f8;overflow:hidden}
.field-journal[open]{display:flex;flex-direction:column}
.field-journal::backdrop{background:#05070cb3}
.fj-head{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;padding:16px 20px 10px}
.fj-head h2{margin:0;font-size:22px;flex:1 1 auto;color:#eef1f8}
.fj-head label{display:flex;gap:8px;align-items:center;font-size:13px;color:#c5ccdc}
.fj-head select,.fj-head button,.fj-tabs button{font:inherit;font-size:13px;color:#eef1f8;background:#222b40;border:1px solid #ffffff30;border-radius:8px;padding:6px 12px;cursor:pointer}
.fj-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:0 20px 12px;border-bottom:1px solid #ffffff1c}
.fj-tabs button[aria-selected=true]{background:#e8b64c;border-color:#e8b64c;color:#1c1405;font-weight:700}
.fj-body{overflow:auto;padding:14px 20px 22px;flex:1}
.fj-body h3{margin:18px 0 8px;font-size:15px;color:#f2cf55;display:flex;justify-content:space-between;gap:12px}
.fj-body h3:first-of-type{margin-top:10px}
.fj-total{margin:0;font-size:15px}
.fj-note{margin:4px 0 0;font-size:13px;color:#aab3c8}
.fj-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px;margin:0;padding:0;list-style:none}
.fj-grid li{display:flex;gap:10px;align-items:center;min-height:56px;padding:6px 10px;border-radius:10px;background:#1e2639;border:1px solid #ffffff14}
.fj-grid li.unknown{background:#181e2d;color:#8b94a9}
.fj-art{flex:none;width:44px;height:44px;border-radius:50%;background:#0d111b;display:grid;place-items:center;font-weight:700;overflow:hidden}
.fj-art canvas{width:44px;height:44px}
.fj-art canvas.fj-fish{width:44px;height:22px;image-rendering:pixelated}
.fj-words{min-width:0}
.fj-words strong{display:block;font-size:14px;line-height:1.25;overflow-wrap:anywhere}
.fj-words small{display:block;font-size:12px;color:#aab3c8}
.fj-facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:2px 24px;margin:0}
.fj-facts div{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid #ffffff14;font-size:14px}
.fj-facts dt{color:#c5ccdc}.fj-facts dd{margin:0;font-weight:700;text-align:right}
`;

function make(parent,tag,className,text){
  const node=parent.appendChild(document.createElement(tag));
  if(className)node.className=className;
  if(text!==undefined)node.textContent=text;
  return node;
}
const whole=value=>(value??0).toLocaleString('en-US');
const coins=copper=>copper ? coinValueText(copper) : '0 gp';
/** "Up 2 gp" or "Down 3 gp": what the tables have done to a purse. */
export const standing=net=>net>0 ? 'Up '+coins(net) : net<0 ? 'Down '+coins(-net) : 'Even';

function portrait(holder,name){
  const canvas=make(holder,'canvas');canvas.width=canvas.height=88;
  // The initial stands in until the picture arrives, or for good when there is none.
  const ink=canvas.getContext('2d');
  ink.fillStyle='#aab3c8';ink.font='bold 38px sans-serif';ink.textAlign='center';ink.textBaseline='middle';ink.fillText(name[0],44,46);
  const creature={id:'journal:'+name,name,statName:name,source:bestiarySource(name),tokenArt:bestiaryTokenPath({name,source:bestiarySource(name)})};
  const draw=()=>{
    const art=monsterArtwork(creature,{module:'journal'},()=>{if(canvas.isConnected)draw();});
    if(art){ink.clearRect(0,0,88,88);ink.drawImage(art.image,0,0,88,88);}
  };
  draw();
}

/** A row of cards; an entry not yet found keeps its secret. */
function cards(body,entries){
  const list=make(body,'ul','fj-grid');
  for(const entry of entries){
    const row=make(list,'li',entry.known?'':'unknown'),art=make(row,'span','fj-art');
    art.setAttribute('aria-hidden','true');
    if(!entry.known)art.textContent='?';
    else if(entry.creature)portrait(art,entry.creature);
    else if(entry.fish){
      const canvas=make(art,'canvas','fj-fish');canvas.width=ART_W;canvas.height=ART_H;
      drawCatch(canvas.getContext('2d'),entry.fish,FISH[entry.fish].colour);
    }
    else art.textContent=entry.name[0];
    const words=make(row,'span','fj-words');
    make(words,'strong','',entry.known?entry.name:'???');
    make(words,'small','',entry.known?entry.detail:entry.hint);
  }
}
function heading(body,title,found,of){
  const head=make(body,'h3');
  make(head,'span','',title);
  make(head,'span','',of===undefined?String(found):found+' of '+of);
}
function facts(body,title,rows){
  make(body,'h3','',title);
  const list=make(body,'dl','fj-facts');
  for(const [label,value] of rows){const line=make(list,'div');make(line,'dt','',label);make(line,'dd','',value);}
}

const PAGES={
  bestiary(body,{count={},best={}}){
    const groups=bestiaryGroups(),known=new Set(groups.flatMap(group=>group.names));
    const met=name=>Boolean(best['seen:'+name]||count['kill:'+name]);
    const card=name=>({name,creature:name,known:met(name),hint:'Not yet met',
      detail:count['kill:'+name] ? whole(count['kill:'+name])+' defeated' : 'Seen'});
    make(body,'p','fj-total',[...known].filter(met).length+' of '+known.size+' creatures met');
    for(const group of groups){
      heading(body,group.title,group.names.filter(met).length,group.names.length);
      cards(body,group.names.map(card));
    }
    const elsewhere=[...new Set([...Object.keys(best),...Object.keys(count)].filter(key=>/^(seen|kill):/.test(key))
      .map(key=>key.slice(key.indexOf(':')+1)))].filter(name=>!known.has(name)).sort((a,b)=>a.localeCompare(b));
    if(elsewhere.length){heading(body,'Met elsewhere',elsewhere.length);cards(body,elsewhere.map(card));}
  },
  fishing(body,{count={},best={}}){
    const kinds=Object.entries(FISH),real=kinds.filter(([,fish])=>!fish.junk);
    make(body,'p','fj-total',real.filter(([id])=>count['fish:'+id]).length+' of '+real.length+' kinds of fish landed');
    const hauled=list=>list.reduce((sum,[id])=>sum+(count['fish:'+id]??0),0),junk=hauled(kinds.filter(([,fish])=>fish.junk));
    make(body,'p','fj-note',whole(hauled(real))+' fish in all, and '+whole(junk)+(junk===1?' piece':' pieces')+' of junk.');
    heading(body,'Glasswater',real.filter(([id])=>count['fish:'+id]).length,real.length);
    cards(body,real.map(([id,fish])=>({name:fish.name,fish:id,known:Boolean(count['fish:'+id]),hint:'Not yet caught',
      detail:whole(count['fish:'+id])+' landed · biggest '+(best['fish:'+id]??'—')+' cm'})));
  },
  creatures(body,{best={}},heroes){
    const owned=new Map(heroes.flatMap(hero=>(hero.items??[]).map(petInfo).filter(Boolean)).map(pet=>[pet.id,pet]));
    const shop=Object.entries(PETS);
    heading(body,'Pets',shop.filter(([id])=>owned.has(id)).length,shop.length);
    cards(body,shop.map(([id,pet])=>({name:pet.name,known:owned.has(id),detail:pet.perk,
      hint:pet.price?'Sold at the counter':'Met on a delve'})));
    const hatched=[...owned.values()].filter(pet=>pet.id.startsWith('own:'));
    if(hatched.length){heading(body,'Hatched from eggs',hatched.length);cards(body,hatched.map(pet=>({name:pet.name,known:true,detail:pet.perk})));}
    const seen=ANIMALS.filter(animal=>best['animal:'+animal.id]);
    heading(body,'Wildlife of the vale',seen.length,ANIMALS.length);
    cards(body,ANIMALS.map(animal=>({name:animal.name,known:Boolean(best['animal:'+animal.id]),detail:'Seen',hint:'Not yet seen'})));
  },
  records(body,{count={},best={}}){
    const prefixed=prefix=>Object.entries(count).filter(([key])=>key.startsWith(prefix)).map(([key,value])=>[key.slice(prefix.length),value]);
    const kills=prefixed('kill:').sort((a,b)=>b[1]-a[1]);
    facts(body,'Fighting',[
      ['Foes defeated',whole(kills.reduce((sum,[,n])=>sum+n,0))],
      ['Most often defeated',kills.length ? kills[0][0]+' ('+whole(kills[0][1])+')' : '—'],
      ['Damage dealt',whole(count.dealt)],['Biggest single blow',whole(best.hit)],
      ['Times knocked down',whole(count.downs)],['Deaths',whole(count.deaths)],
    ]);
    facts(body,'PvP bouts',[['Won',whole(count['bout:wins'])],['Lost',whole(count['bout:losses'])],['Drawn',whole(count['bout:draws'])],
      ['Coin won on bets',coins(count['bout:coinWon']??0)],['Coin lost on bets',coins(count['bout:coinLost']??0)]]);
    const net=game=>(count[game+':paid']??0)-(count[game+':staked']??0);
    for(const [game,title,plays] of [['roulette','Roulette','Spins'],['blackjack','Blackjack','Hands']]){
      facts(body,title,[
        [plays,whole(count[game+':plays'])],['Times won',whole(count[game+':wins'])],
        ['Coin wagered',coins(count[game+':staked']??0)],['Coin paid back',coins(count[game+':paid']??0)],
        ['Biggest win',coins(best[game+':win']??0)],['All told',standing(net(game))],
      ]);
    }
    facts(body,'The tables together',[['All told',standing(net('roulette')+net('blackjack'))]]);
    facts(body,'Delves',PLACE_IDS.map(place=>{
      const name=placeName(place);
      const runs=count['delve:'+place+':runs'];
      return [name[0].toUpperCase()+name.slice(1),
        runs ? whole(count['delve:'+place+':clears'])+' cleared of '+whole(runs)+' tried' : 'Not yet tried'];
    }));
    const slain=prefixed('lord:').sort((a,b)=>a[0].localeCompare(b[0]));
    if(slain.length)facts(body,'Lords brought down',slain.map(([name,n])=>[name,whole(n)]));
  },
};

let dialog,tab='bestiary',who='all';
/** `heroes` are [{id,name,journal,items}]; `current` is the one to open on. */
export function openFieldJournal({heroes=[],current}={}){
  if(!dialog){
    const style=make(document.head,'style');style.textContent=STYLE;
    dialog=make(document.body,'dialog','field-journal');
    dialog.setAttribute('aria-label','Field Journal');
    // The board's shortcuts stay quiet while the journal is being read.
    dialog.addEventListener('keydown',event=>event.stopPropagation());
  }
  who=heroes.some(hero=>hero.id===current)?current:'all';
  const paint=focus=>{
    const chosen=who==='all'?heroes:heroes.filter(hero=>hero.id===who);
    dialog.textContent='';
    const head=make(dialog,'div','fj-head');
    make(head,'h2','','Field Journal');
    if(heroes.length){
      const label=make(head,'label','','Whose');
      const pick=make(label,'select');
      for(const [id,name] of [['all','All my characters'],...heroes.map(hero=>[hero.id,hero.name])]){
        const option=make(pick,'option','',name);option.value=id;option.selected=id===who;
      }
      pick.addEventListener('change',()=>{who=pick.value;paint('select');});
    }
    const close=make(head,'button','','Close');close.type='button';close.addEventListener('click',()=>dialog.close());
    const tabs=make(dialog,'div','fj-tabs');tabs.setAttribute('role','tablist');
    for(const [id,title] of TABS){
      const button=make(tabs,'button','',title);button.type='button';button.setAttribute('role','tab');
      button.setAttribute('aria-selected',String(id===tab));
      button.addEventListener('click',()=>{tab=id;paint('[aria-selected=true]');});
    }
    const body=make(dialog,'div','fj-body');body.setAttribute('role','tabpanel');
    PAGES[tab](body,combineJournals(chosen.map(hero=>hero.journal)),chosen);
    if(!heroes.length)make(body,'p','fj-note','Make or import a character and their journal starts here.');
    if(focus)dialog.querySelector(focus)?.focus();
  };
  paint();
  if(!dialog.open)dialog.showModal();
}
