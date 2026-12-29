// The reckoning at the end of a delve, over the whole screen: what each hero carries out, how far their
// experience has come, the run's best moments, and the pick from a boss's hoard. It keeps its own element so
// the board can redraw underneath without restarting the reveal.
import {coinText,coinValueText} from './coin-purse.mjs';
import {xpThresholds} from './campaign-progression.mjs';
import {delveHeadline} from './delve-result.mjs';
import {FINALES,bossNamed} from './delve-finale-data.mjs';
import {difficultyName,pendingPrizes,placeName,prizeOptions} from './delve-records.mjs';
import {actorPartyId} from './parties.mjs';
import {SITES} from './delve-sites.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const clamp=value=>Math.max(0,Math.min(1,value));

/** Where a total of experience sits between this level and the next, as parts of one. */
export function xpBar(level,before,after){
  const at=Math.min(xpThresholds.length-1,Math.max(1,level));
  const next=xpThresholds[at];
  // A hero set to a level by hand has less experience than it takes to get there: count theirs from nothing.
  const floor=before<xpThresholds[at-1]?0:xpThresholds[at-1];
  const part=xp=>clamp((xp-floor)/(next-floor));
  return {next,from:part(before),to:part(after),ready:level<20&&after>=next};
}

/** A few things worth saying about how it went. */
export function delveMoments(result){
  const moments=[],members=result.members??[];
  const best=members.filter(member=>member.best).sort((a,b)=>b.best.amount-a.best.amount)[0];
  if(best)moments.push(['Biggest blow',best.name+' hit '+best.best.target+' for '+best.best.amount]);
  const slayer=members.filter(member=>member.kills).sort((a,b)=>b.kills-a.kills)[0];
  if(slayer)moments.push(['Most finishers',slayer.name+' put down '+slayer.kills]);
  const worn=members.filter(member=>member.downs).sort((a,b)=>b.downs-a.downs)[0];
  if(worn)moments.push(['Hardest day',worn.name+' went down '+(worn.downs===1?'once':worn.downs===2?'twice':worn.downs+' times')]);
  return moments;
}

const EYEBROW={cleared:'Delve complete',spoils:'Out with the spoils',withdrawn:'Delve abandoned',defeated:'The party fell'};

/**
 * Everything the screen shows, worked out from the saved result. `where` is 'delve' before the party walks
 * home and 'hub' after; prizes are only taken at home, where the characters are kept.
 */
export function summaryModel(battle,result,{where,partyId,mine=()=>true,canLevel=()=>false,taken=()=>null,error=''}){
  // A hero who sat this run out may still have a hoard to pick from: they get a card for that alone.
  const absent=where!=='hub'?[]:battle.actors.filter(actor=>actorPartyId(actor)===partyId&&mine(actor)&&
    !(result.members??[]).some(member=>member.id===actor.id)&&pendingPrizes(battle,partyId,actor.id).length)
    .map(actor=>({id:actor.id,name:actor.name,level:actor.level,absent:true}));
  const heroes=[...(result.members??[]),...absent].map(member=>{
    const actor=battle.actors.find(entry=>entry.id===member.id);
    const own=Boolean(actor)&&mine(actor);
    // Before the party is home the experience is still in the run's purse, so it is added up here.
    const level=Number(member.level)||Number(actor?.level)||1,before=Number(member.xpBefore)||0,gain=Number(member.xp)||0;
    const coins=member.copper>0?coinText(member.currency)||coinValueText(member.copper):'';
    const pending=where==='hub'&&actor?pendingPrizes(battle,actorPartyId(actor),actor.id)[0]:null;
    const bar=xpBar(level,before,before+gain);
    return {id:member.id,name:member.name,absent:Boolean(member.absent),taken:taken(member.id),level,gain,total:before+gain,...bar,
      coins,items:member.items??[],lost:(member.lostCopper||member.lostItems?.length)?
        [member.lostCopper?coinValueText(member.lostCopper):'',...(member.lostItems??[]).map(([name,count])=>name+(count>1?' × '+count:''))].filter(Boolean).join(', '):'',
      fell:Boolean(member.fell),kills:member.kills??0,mine:own,levelUp:where==='hub'&&own&&bar.ready&&canLevel(actor),
      prize:pending?{place:pending.place,title:'From the hoard of '+placeName(pending.place),mine:own,
        options:prizeOptions(actor,pending).map(item=>({name:item.name,
          kind:item.weapon?'+'+item.enhancement+' '+item.baseWeapon:(item.wondrous?'Wondrous':'Protection')+(item.attunement?' · needs attunement':''),
          text:item.description??''}))}:null};
  });
  const site=SITES[result.site],side=Boolean(site?.side);
  return {id:result.id,home:site?.home??'Driftwood Tavern',where,status:result.status,eyebrow:EYEBROW[result.status]??'Delve ended',headline:delveHeadline(result),
    detail:[difficultyName(result.step??0),result.floors>1?'floor '+result.depth+' of '+result.floors:'',
      result.status==='spoils'?'the boss below still waits':''].filter(Boolean).join(' · '),
    lords:(result.lords??[]).map(lord=>({name:lord.name,finale:lord.finale})),
    epitaph:result.status==='cleared'?side?site.done:bossNamed((result.lords??[]).find(lord=>lord.finale)?.name)?.fallen??FINALES[result.theme]?.fallen??'':'',moments:delveMoments(result),
    opened:result.opened==='crown',heroes,error,
    // Said before the walk home, when the tavern has not yet counted it.
    promise:where==='delve'&&result.status==='cleared'&&!side};
}

function heroCard(hero,index,busy){
  let row=0;
  const line=(html,cls='')=>`<li class="${cls}" style="--i:${row++}">${html}</li>`;
  const loot=[
    hero.coins?line('<span>Coin</span><b>'+escape(hero.coins)+'</b>'):'',
    ...hero.items.map(([name,count])=>line('<span>'+escape(name)+'</span><b>'+(count>1?'× '+count:'')+'</b>')),
    hero.lost?line('<span>Left behind: '+escape(hero.lost)+'</span>','is-lost'):'',
  ].join('')||line('<span class="delve-summary-none">No loot this time.</span>');
  const prize=hero.prize?`<div class="delve-prize">
      <p><strong>${escape(hero.prize.title)}</strong><small>${hero.prize.mine?'Take one. It is yours to keep.':'Waiting for their player to choose.'}</small></p>
      ${hero.prize.options.map((option,i)=>`<button type="button" class="delve-prize-option" data-summary="prize" data-actor="${escape(hero.id)}" data-place="${escape(hero.prize.place)}" data-index="${i}"${!hero.prize.mine||busy?' disabled':''}>
        <strong>${escape(option.name)}</strong><em>${escape(option.kind)}</em><span>${escape(option.text)}</span></button>`).join('')}
    </div>`:'';
  const head=`<header>
      <span class="delve-hero-face" aria-hidden="true"><b>${escape(hero.name.slice(0,1))}</b><canvas data-summary-face="${escape(hero.id)}" hidden></canvas></span>
      <div><h3>${escape(hero.name)}</h3><small>Level ${hero.level}${hero.kills?' · '+hero.kills+' finished off':''}${hero.fell?' · fell':''}</small></div>
    </header>`;
  const got=hero.taken?`<p class="delve-prize-taken" role="status">Taken: <strong>${escape(hero.taken)}</strong></p>`:'';
  if(hero.absent)return `<article class="delve-hero" style="--hero:${index}">${head}${got}${prize}</article>`;
  return `<article class="delve-hero${hero.fell?' is-fallen':''}" style="--hero:${index}">
    ${head}
    <div class="delve-xp">
      <p><span>+${hero.gain} XP</span><small>${hero.total} / ${hero.next}</small></p>
      <div class="delve-xp-track" role="progressbar" aria-label="${escape(hero.name)} experience" aria-valuemin="0" aria-valuemax="${hero.next}" aria-valuenow="${Math.min(hero.total,hero.next)}">
        <i style="--from:${(hero.from*100).toFixed(1)}%;--to:${(hero.to*100).toFixed(1)}%"></i></div>
      ${hero.ready?`<p class="delve-xp-ready">★ Enough for level ${hero.level+1}</p>`:''}
      ${hero.levelUp?`<button type="button" class="delve-summary-button is-small" data-summary="level" data-actor="${escape(hero.id)}">Level up</button>`:''}
    </div>
    <ul class="delve-loot-list">${loot}</ul>
    ${got}${prize}
  </article>`;
}

export function summaryMarkup(model,busy=false){
  const waiting=model.heroes.some(hero=>hero.prize?.mine);
  return `<div class="delve-summary-card is-${escape(model.status)}">
    <header class="delve-summary-head">
      <p class="delve-summary-eyebrow">${escape(model.eyebrow)}</p>
      <h2 id="delve-summary-title">${escape(model.headline)}</h2>
      <p class="delve-summary-detail">${escape(model.detail)}</p>
      ${model.epitaph?'<p class="delve-summary-epitaph">'+escape(model.epitaph)+'</p>':''}
      ${model.lords.length?`<ul class="delve-summary-lords" aria-label="Lords slain">${model.lords.map(lord=>`<li class="${lord.finale?'is-finale':''}">☠ ${escape(lord.name)}</li>`).join('')}</ul>`:''}
    </header>
    ${model.opened?'<p class="delve-summary-opened" role="status"><strong>The Hollow Crown is open.</strong> Three trophies on one wall have woken something. Find it at the delve board.</p>':''}
    ${model.moments.length?`<dl class="delve-summary-moments">${model.moments.map(([name,text])=>`<div><dt>${escape(name)}</dt><dd>${escape(text)}</dd></div>`).join('')}</dl>`:''}
    <div class="delve-summary-heroes">${model.heroes.map((hero,i)=>heroCard(hero,i,busy)).join('')}</div>
    ${model.error?'<p class="delve-summary-error" role="alert">'+escape(model.error)+'</p>':''}
    ${model.promise?'<p class="delve-summary-promise">Head back out: the boss’s hoard may hold something for each of you.</p>':''}
    <footer>
      ${model.where==='delve'?`<button type="button" class="delve-summary-button is-primary" data-summary="home"${busy?' disabled':''}>Return to ${escape(model.home)}</button>
        <button type="button" class="delve-summary-button" data-summary="close">Look around first</button>`
      :`<button type="button" class="delve-summary-button is-primary" data-summary="close">${waiting?'Choose later':model.home==='Driftwood Tavern'?'Back to the tavern':'Carry on'}</button>`}
    </footer>
  </div>`;
}

let element=null,shown='',opened='',handlers={};

function act(event){
  const button=event.target.closest?.('[data-summary]');
  if(!button||button.disabled)return;
  const {summary,actor,place,index}=button.dataset;
  if(summary==='prize')handlers.prize?.(actor,place,Number(index));
  else handlers[summary]?.(actor);
}

// Portraits are drawn when their art has arrived, which may be a redraw or two after the card.
function paintFaces(){
  for(const canvas of element.querySelectorAll('canvas[data-summary-face]')){
    if(!handlers.face?.(canvas,canvas.dataset.summaryFace))continue;
    canvas.hidden=false;
    canvas.previousElementSibling.hidden=true;
  }
}

/** Show the screen for this model, or take it down. Redraws only when something on it has changed. */
export function syncSummary(model,next={},busy=false){
  handlers=next;
  if(!model){
    element?.remove();element=null;shown='';opened='';
    return;
  }
  const fresh=opened!==model.id+model.where;
  if(!element){
    element=document.createElement('div');
    element.className='delve-summary';element.tabIndex=-1;
    element.setAttribute('role','dialog');element.setAttribute('aria-modal','true');element.setAttribute('aria-labelledby','delve-summary-title');
    element.addEventListener('click',act);
    // Keys pressed here are not orders to the characters underneath.
    element.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Escape')handlers.close?.();
    });
    document.body.append(element);
  }
  const markup=summaryMarkup(model,busy);
  if(markup===shown&&!fresh){paintFaces();return;}
  const top=element.scrollTop;
  element.classList.toggle('is-fresh',fresh);
  element.innerHTML=markup;
  element.scrollTop=fresh?0:top;
  shown=markup;opened=model.id+model.where;
  paintFaces();
  if(fresh)element.querySelector('.delve-summary-button.is-primary')?.focus({preventScroll:true});
}
