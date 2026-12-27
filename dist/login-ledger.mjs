// The Ledger's window: the month's calendar, one claim a day, and handing rewards to a character.
// What may be claimed is the server's word (worker/ledger.mjs); this only shows it and asks.
import {accountState,accountLedger,accountCharacters,refreshLedger,claimLedgerDay,collectLedgerReward,changeLedger} from './account-client.mjs';
import {BIG_DAYS,GRAND_DAYS,STREAK_MARKS} from './login-calendar.mjs';
import {choiceOptions,ledgerCosmetics,ledgerItems,monthPlan,rewardName} from './login-rewards.mjs';
import {ledgerIcon} from './login-ledger-art.mjs';
// The effects and sound engines are large and only this window's celebrations need them here.
const effects=()=>import('./pvfx.mjs');
const burstOn=(...args)=>void effects().then(fx=>fx.burstOn(...args)).catch(()=>{});
const preload=ids=>void effects().then(fx=>fx.preload(ids)).catch(()=>{});
const playSound=(...args)=>void import('./audio-engine.mjs').then(sound=>sound.playSound(...args)).catch(()=>{});

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
let dialog=null,page=null,preview=false,target=null,picked=null,busy=false,message='',recipient='',timer=0;

const ITEM_ICONS={torch:'torch',rations:'rations',oil:'oil',arrows:'arrows',bolts:'bolts',rope:'rope',kit:'kit',potion:'potion'};
function art(reward){
  if(reward.kind==='item')return ledgerIcon(ITEM_ICONS[reward.item]);
  if(reward.kind==='cosmetic'){const cosmetic=ledgerCosmetics[reward.id];return ledgerIcon(cosmetic.slot,cosmetic.color??cosmetic.colors?.[0]);}
  return ledgerIcon(reward.kind);
}

/** Whether a day or a waiting reward calls for the player. A new day counts even before it is fetched. */
const calling=ledger=>Boolean(ledger&&(ledger.canClaim||Date.now()>=ledger.nextAt||ledger.inbox.length));

/** The button in the page's top bar, or nothing for a guest. */
export function ledgerButton(){
  const ledger=accountLedger();
  if(!ledger)return '';
  const waiting=calling(ledger);
  return `<button type="button" class="button outline ledger-open" data-ledger="open" aria-label="The Ledger${waiting ? ', something to claim' : ''}">
    ${ledgerIcon('title')}<span>Ledger</span>${waiting ? '<i class="ledger-dot" aria-hidden="true"></i>' : ''}</button>`;
}

const monthName=month=>new Date(month+'-15T12:00:00Z').toLocaleDateString(undefined,{month:'long',year:'numeric',timeZone:'UTC'});
function wait(ledger){
  const minutes=Math.max(1,Math.ceil((ledger.nextAt-Date.now())/60000));
  return minutes>=60 ? Math.floor(minutes/60)+' h '+(minutes%60)+' min' : minutes+' min';
}

/** The day the big button would claim: the one picked on the grid, else today, else nothing. */
function aimed(ledger){
  if(target&&(ledger.missed.includes(target)||target===ledger.day&&ledger.canClaim))return target;
  return ledger.canClaim ? ledger.day : null;
}

function squares(ledger,plan){
  const out=[];
  for(let day=1;day<=ledger.daysInMonth;day++){
    const rewards=plan.days[day],claimed=ledger.claimed.includes(day),today=day===ledger.day,missed=ledger.missed.includes(day);
    const open=missed||today&&ledger.canClaim;
    const state=claimed ? 'claimed' : today ? 'today' : missed ? 'missed' : day<ledger.day ? 'gone' : 'ahead';
    const label=rewards.map(rewardName).join(' and ');
    const words=claimed ? 'claimed' : today ? 'today' : missed ? 'missed, can be made up' : day<ledger.day ? 'missed' : 'to come';
    out.push(`<li class="ledger-day is-${state}${BIG_DAYS.includes(day) ? ' is-big' : ''}${aimed(ledger)===day ? ' is-aimed' : ''}" data-day="${day}">
      <button type="button" ${open ? `data-ledger="aim" data-day="${day}"` : 'aria-disabled="true"'} title="${escape(label)}" aria-label="Day ${day}: ${escape(label)}, ${words}">
        <b>${day}</b>${rewards.map(art).join('')}
        <small>${escape(rewards.length>1 ? label.split(' and ')[0]+' +' : label)}</small>
        ${claimed ? `<span class="ledger-stamp">${ledgerIcon('stamp')}</span>` : ''}${missed ? '<em>Make up</em>' : ''}
      </button></li>`);
  }
  return out.join('');
}

function claimBar(ledger,plan){
  const day=aimed(ledger);
  if(!day)return `<div class="ledger-claim"><button type="button" class="ledger-claim-button" disabled>Today is claimed</button>
    <p>The next day opens in ${wait(ledger)}.</p></div>`;
  const options=choiceOptions(ledger.month,day),fixed=plan.days[day].filter(reward=>reward.kind!=='choice');
  const need=options&&picked===null;
  return `<div class="ledger-claim">
    ${options ? `<fieldset class="ledger-choice"><legend>${fixed.length ? rewardName(fixed[0])+', and one of these' : 'Choose one'}</legend>
      ${options.map((reward,index)=>`<button type="button" data-ledger="pick" data-option="${index}" aria-pressed="${picked===index}">${art(reward)}<span>${escape(rewardName(reward))}</span></button>`).join('')}</fieldset>` : ''}
    <button type="button" class="ledger-claim-button" data-ledger="claim" data-day="${day}" ${need||busy ? 'disabled' : ''}>
      ${busy ? 'Claiming…' : need ? 'Choose a reward above' : (day===ledger.day ? 'Claim day ' : 'Make up day ')+day}</button>
    ${options ? '' : `<p>${escape(plan.days[day].map(rewardName).join(' and '))}</p>`}
  </div>`;
}

function inbox(ledger){
  if(!ledger.inbox.length)return '';
  const characters=accountCharacters();
  if(!characters.some(character=>character.id===recipient))recipient=characters[0]?.id ?? '';
  const chosen=characters.find(character=>character.id===recipient),level=Math.max(1,Number(chosen?.level)||1);
  return `<section class="ledger-inbox" aria-label="Waiting to be collected">
    <h3>Waiting for a character (${ledger.inbox.length})</h3>
    ${characters.length ? `<div class="ledger-give"><label>Give to <select data-ledger-field="recipient">${characters.map(character=>
        `<option value="${escape(character.id)}" ${character.id===recipient ? 'selected' : ''}>${escape(character.name)}, level ${Number(character.level)||1}</option>`).join('')}</select></label>
      <button type="button" class="button primary" data-ledger="collect-all" ${busy ? 'disabled' : ''}>Give all</button></div>`
      : '<p>These wait until you have a character. <a href="#characters" data-ledger="close">Make one</a>.</p>'}
    <ul>${ledger.inbox.map(reward=>`<li>${art(reward)}<span>${escape(reward.kind==='coin' ? coinText(reward.cp*level) : reward.name)}</span>
      ${characters.length ? `<button type="button" data-ledger="collect" data-id="${escape(reward.id)}" ${busy ? 'disabled' : ''}>Give</button>` : ''}</li>`).join('')}</ul>
  </section>`;
}
const coinText=cp=>[[Math.floor(cp/100),'gp'],[Math.floor(cp%100/10),'sp'],[cp%10,'cp']].filter(([amount])=>amount).map(([amount,unit])=>amount+' '+unit).join(' ');

function looks(ledger){
  const owned=ledger.cosmetics.map(id=>ledgerCosmetics[id]).filter(Boolean);
  const titles=[...owned.filter(entry=>entry.slot==='title'),...ledger.badges];
  const frames=owned.filter(entry=>entry.slot==='frame'),dice=owned.filter(entry=>entry.slot==='dice');
  if(!titles.length&&!frames.length&&!dice.length)return '';
  const characters=accountCharacters();
  return `<details class="ledger-looks"><summary>Your collection (${titles.length+frames.length+dice.length})</summary>
    ${titles.length ? `<label>Title <select data-ledger-field="title"><option value="">None</option>${titles.map(entry=>
      `<option value="${escape(entry.id)}" ${ledger.title===entry.id ? 'selected' : ''}>${escape(entry.name)}</option>`).join('')}</select></label>` : ''}
    ${frames.length&&characters.length ? characters.map(character=>`<label>${escape(character.name)}’s token frame
      <select data-ledger-field="frame" data-id="${escape(character.id)}"><option value="">Plain</option>${frames.map(entry=>
        `<option value="${entry.id}" ${character.frame===entry.id ? 'selected' : ''}>${escape(entry.name)}</option>`).join('')}</select></label>`).join('') : ''}
    ${dice.length ? `<p>${dice.map(entry=>escape(entry.name)).join(', ')}: pick them under Dice style in a game.</p>` : ''}
  </details>`;
}

function body(){
  const ledger=accountLedger();
  if(!ledger)return '<p>Sign in to keep a Ledger.</p>';
  if(preview&&accountState().betaAdmin)return nextMonth(ledger);
  const plan=monthPlan(ledger.month),grand=plan.grand.map(rewardName).join(' and the ');
  const next=STREAK_MARKS.find(mark=>mark>ledger.streak);
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const movable=ledger.zoneSaved&&zone&&zone!==ledger.zone&&!(ledger.zoneChangeFrom>Date.now());
  const worn=ledger.badges.find(badge=>badge.id===ledger.title)?.name ?? ledgerCosmetics[ledger.title]?.name;
  return `<header class="ledger-head">
      <div><h2 id="ledger-title">The Ledger</h2><p>${escape(plan.theme)} · ${escape(monthName(ledger.month))}${worn ? ' · '+escape(worn) : ''}</p></div>
      <button type="button" class="ledger-close" data-ledger="close" aria-label="Close the Ledger">✕</button>
    </header>
    ${claimBar(ledger,plan)}
    <p class="ledger-message" role="status">${escape(message)}</p>
    <div class="ledger-tally">
      <p><b>${ledger.streak}</b> day streak${next ? `<small>Bonus at ${next}</small>` : ''}</p>
      <p><b>${ledger.grand.have} / ${GRAND_DAYS}</b> this month<progress max="${GRAND_DAYS}" value="${Math.min(GRAND_DAYS,ledger.grand.have)}"></progress>
        <small>${ledger.grand.won ? 'Grand prize won' : 'Grand prize: '+escape(grand)}</small></p>
    </div>
    ${inbox(ledger)}
    <ol class="ledger-grid">${squares(ledger,plan)}</ol>
    <p class="ledger-note">Miss a day and you can make it up within six days, once a week. Days 7, 14, 21 and 28 are big days.</p>
    ${looks(ledger)}
    <footer class="ledger-foot"><span>A new day starts at midnight, ${escape(ledger.zone.replace(/_/g,' '))} time.</span>
      ${movable ? `<button type="button" data-ledger="zone">Use ${escape(zone.replace(/_/g,' '))}</button>` : ''}
      ${accountState().betaAdmin ? '<button type="button" data-ledger="preview">Admin: preview next month</button><button type="button" data-ledger="reset">Admin: start my calendar over</button>' : ''}
    </footer>`;
}

/** For the admin: next month's page as players will first see it. Nothing on it can be claimed. */
function nextMonth(ledger){
  const [year,month]=ledger.month.split('-').map(Number);
  const next=new Date(Date.UTC(year,month,1)).toISOString().slice(0,7),plan=monthPlan(next);
  const page={month:next,day:0,claimed:[],missed:[],canClaim:false,daysInMonth:new Date(Date.UTC(year,month+1,0)).getUTCDate()};
  return `<header class="ledger-head"><div><h2 id="ledger-title">Preview</h2><p>${escape(plan.theme)} · ${escape(monthName(next))}</p></div>
      <button type="button" class="ledger-close" data-ledger="close" aria-label="Close the Ledger">✕</button></header>
    <ol class="ledger-grid">${squares(page,plan)}</ol>
    <p class="ledger-note">Grand prize: ${escape(plan.grand.map(rewardName).join(' and the '))}.</p>
    <footer class="ledger-foot"><button type="button" data-ledger="preview">Back to this month</button></footer>`;
}

function paint(){
  if(!dialog?.open)return;
  const scroll=dialog.scrollTop,focused=dialog.contains(document.activeElement) ? document.activeElement : null;
  const again=focused?.dataset.ledger ? `[data-ledger="${focused.dataset.ledger}"]`+
    ['day','option','id'].map(key=>focused.dataset[key]===undefined ? '' : `[data-${key}="${focused.dataset[key]}"]`).join('') : null;
  // Only the page is redrawn: effects playing over the window are its siblings and carry on.
  page.innerHTML=body();
  dialog.scrollTop=scroll;
  (again&&dialog.querySelector(again)||(focused ? dialog.querySelector('.ledger-claim-button:not(:disabled),.ledger-close') : null))?.focus({preventScroll:true});
}

export function openLedger(){
  if(!dialog){
    dialog=document.createElement('dialog');dialog.className='ledger-dialog';dialog.setAttribute('aria-labelledby','ledger-title');
    document.body.append(dialog);
    page=dialog.appendChild(document.createElement('div'));
    dialog.addEventListener('close',()=>{clearInterval(timer);message='';});
    dialog.addEventListener('change',changed);
  }
  target=picked=null;message='';preview=false;
  // A sheet still loading draws nothing, so fetch the claim's effects before the button is pressed.
  preload(['ui/chest-open','ui/loot-beam','ui/level-up','ui/star-burst-pickup','explosions/firework-burst']);
  if(!dialog.open){
    dialog.showModal();
    // The countdown to midnight, and the day itself once it turns.
    timer=setInterval(()=>{const ledger=accountLedger();if(ledger&&Date.now()>=ledger.nextAt)void refresh();else if(ledger&&!ledger.canClaim&&!busy)paint();},60000);
  }
  paint();
  dialog.scrollTop=0;
  dialog.querySelector('.ledger-claim-button:not(:disabled),.ledger-close')?.focus({preventScroll:true});
  const ledger=accountLedger();
  if(ledger&&Date.now()>=ledger.nextAt)void refresh();
}
const refresh=()=>refreshLedger().then(paint).catch(error=>{message=error.message;paint();});

/** Runs one request with the buttons held, and says what went wrong. */
async function act(work){
  if(busy)return;
  busy=true;message='';paint();
  let after;
  try{after=await work();}
  catch(error){message=error.message;}
  busy=false;paint();
  after?.();
}

const claim=day=>act(async()=>{
  const result=await claimLedgerDay(day,picked===null ? undefined : picked);
  target=picked=null;
  message=result.repeat ? 'That day was already claimed.' : 'You received '+result.rewards.map(reward=>reward.name).join(', ')+'.';
  const big=!result.repeat&&(BIG_DAYS.includes(day)||result.rewards.some(reward=>/^(grand|streak)/.test(reward.id.split(':')[1])));
  return result.repeat ? undefined : ()=>celebrate(day,big);
});

function celebrate(day,big){
  const square=dialog.querySelector(`.ledger-day[data-day="${day}"]`);
  square?.classList.add('just-claimed');
  burstOn(square,'ui/chest-open',{scale:2});
  burstOn(square,'ui/loot-beam',{scale:2,at:[.5,.8]});
  playSound('coins');
  if(!big)return;
  const head=dialog.querySelector('.ledger-claim');
  burstOn(head,'explosions/firework-burst',{scale:3,at:[.2,.5]});
  burstOn(head,'explosions/firework-burst',{scale:3,at:[.8,.3]});
  burstOn(square,'ui/level-up',{scale:2});
}

const collect=ids=>act(async()=>{
  const character=accountCharacters().find(entry=>entry.id===recipient);
  let given=0;
  for(const id of ids){await collectLedgerReward(id,recipient);given++;}
  message=(given===1 ? 'Given' : given+' rewards given')+' to '+character.name+'.';
  return ()=>{playSound('coins');burstOn(dialog.querySelector('.ledger-message'),'ui/star-burst-pickup',{scale:2,at:[.5,0]});};
});

function changed(event){
  const field=event.target.dataset.ledgerField,value=event.target.value;
  if(field==='recipient'){recipient=value;paint();}
  if(field==='title')void act(()=>changeLedger('title',{id:value||null}).then(()=>undefined));
  // The frame is kept on the character, which the desk saves like any other change to it.
  if(field==='frame')document.dispatchEvent(new CustomEvent('wayfarer:ledger-frame',{detail:{characterId:event.target.dataset.id,frame:value||null}}));
}

document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-ledger]');
  if(!button)return;
  const action=button.dataset.ledger;
  if(action==='open'){event.preventDefault();openLedger();return;}
  if(!dialog?.contains(button))return;
  if(action==='close'){dialog.close();return;}
  if(action==='preview'){preview=!preview;paint();dialog.scrollTop=0;dialog.querySelector('.ledger-close')?.focus({preventScroll:true});}
  if(action==='aim'){target=Number(button.dataset.day);picked=null;paint();dialog.scrollTop=0;dialog.querySelector('.ledger-claim button:not(:disabled)')?.focus({preventScroll:true});}
  if(action==='pick'){picked=Number(button.dataset.option);paint();}
  if(action==='claim')void claim(Number(button.dataset.day));
  if(action==='collect')void collect([button.dataset.id]);
  if(action==='collect-all')void collect(accountLedger().inbox.map(reward=>reward.id));
  if(action==='zone')void act(()=>changeLedger('zone',{zone:Intl.DateTimeFormat().resolvedOptions().timeZone}).then(()=>undefined));
  if(action==='reset'&&confirm('Start your calendar over? Rewards still waiting are thrown away.'))void act(()=>changeLedger('reset').then(()=>undefined));
});

/** Opens the Ledger once a day, on a desk page only, never over a game or another window. */
function greet(){
  const ledger=accountLedger(),account=accountState();
  if(!ledger||!account.user||!account.ready||account.conflicts.length)return;
  if(Date.now()>=ledger.nextAt){void refreshLedger().catch(()=>{});return;}
  const page=location.hash.slice(1).split('/')[0];
  if(!ledger.canClaim||!['','overview','play'].includes(page)||document.querySelector('dialog[open]'))return;
  const key='wayfarer-ledger-shown-'+account.user.id;
  try{
    if(localStorage.getItem(key)===ledger.today)return;
    localStorage.setItem(key,ledger.today);
  }catch{return;}
  openLedger();
}

/** Keeps the top bar's button and dot current. */
function mark(){
  for(const slot of document.querySelectorAll('.ledger-slot')){
    const markup=ledgerButton();
    if(slot.dataset.markup===markup)continue;
    slot.dataset.markup=markup;slot.innerHTML=markup;
  }
}
let queued=0;
function look(){clearTimeout(queued);queued=setTimeout(()=>{mark();if(dialog?.open){if(!busy)paint();}else greet();},250);}
document.addEventListener('wayfarer:account-status',look);
addEventListener('hashchange',look);
addEventListener('focus',look);
look();
