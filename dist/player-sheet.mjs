// A player's own sheet at a real table, made for a phone: what they can do and roll, and the hit points,
// slots and uses they tick off as they go. It reads and writes the room, so the DM's tracker moves with it.
// Everything shown comes from room state that other people can write, so all of it is escaped.
import {tokenPortrait} from './character-token.mjs';
import {escape} from './format.mjs';
import {icon} from './icons.mjs';
import {formatEntries,ruleKey} from './rules-library.mjs';
import {CONDITIONS,changeHp,conditionsOf,currentEntry,deathSave,initiativeBonus,nextEntry,offerInitiative,setTableMode,toggleCondition} from './table-mode.mjs';
import {setDash,takeBack,turnMoves} from './turn-move.mjs';

export const SKILLS=[['Acrobatics','dex'],['Animal Handling','wis'],['Arcana','int'],['Athletics','str'],['Deception','cha'],
  ['History','int'],['Insight','wis'],['Intimidation','cha'],['Investigation','int'],['Medicine','wis'],['Nature','int'],
  ['Perception','wis'],['Performance','cha'],['Persuasion','cha'],['Religion','int'],['Sleight of Hand','dex'],
  ['Stealth','dex'],['Survival','wis']];
const ABILITIES=[['str','Strength'],['dex','Dexterity'],['con','Constitution'],['int','Intelligence'],['wis','Wisdom'],['cha','Charisma']];
const TABS=[['stats','Skills','dice'],['actions','Actions','sword'],['spells','Spells','sparkles'],['features','Features','book'],['gear','Gear','database']];

const number=value=>Number.isFinite(value) ? value : null;
const signed=value=>number(value)===null ? '—' : value<0 ? '−'+-value : '+'+value;

/** Every ability, save and skill with the number to add to the die, and whether training is in it. */
export function sheetNumbers(actor,sheet){
  const listed=new Map((sheet?.abilities ?? []).map(entry=>[String(entry.abbr).toLowerCase(),entry]));
  const proficiency=number(actor.proficiency) ?? number(sheet?.proficiency);
  const abilities=ABILITIES.map(([key,label])=>{
    const entry=listed.get(key),score=number(entry?.score);
    const modifier=number(actor.ability?.[key]) ?? number(entry?.modifier) ?? (score===null ? null : Math.floor((score-10)/2));
    const save=number(actor.saves?.[key]) ?? number(entry?.save) ?? modifier;
    return {key,label,score,modifier,save,trained:save!==null && modifier!==null && save>modifier};
  });
  const modifiers=Object.fromEntries(abilities.map(entry=>[entry.key,entry.modifier]));
  const own=new Map((sheet?.skills ?? []).map(skill=>[ruleKey(skill.name),skill]));
  const skills=SKILLS.map(([name,ability])=>{
    const skill=own.get(ruleKey(name)),base=modifiers[ability];
    const bonus=number(skill?.bonus) ?? number(skill?.base) ?? number(actor.skillBonuses?.[ruleKey(name)]) ?? base;
    const extra=bonus===null || base===null ? 0 : bonus-base;
    return {name,ability,bonus,trained:extra>0,expert:Boolean(proficiency && extra>=proficiency*2)};
  });
  const perception=skills.find(skill=>skill.name==='Perception').bonus;
  return {abilities,skills,proficiency,
    passive:number(sheet?.passivePerception) ?? (perception===null ? null : 10+perception),
    spellDC:number(actor.spellDC) ?? number(sheet?.spellDC),spellAttack:number(actor.spellAttack) ?? number(sheet?.spellAttack)};
}

// A room that was never in table mode has nowhere to keep death saves and conditions.
const tracked=battle=>{if(!battle.tracker)setTableMode(battle,false);};

export function spend(battle,id,kind,key,step){
  const actor=battle.actors.find(entry=>entry.id===id);
  const pool=kind==='slot' ? actor?.slots?.[key] : actor?.resources?.[key];
  if(!pool || !Number.isFinite(pool.current))return;
  pool.current=Math.max(0,Math.min(Number(pool.maximum) || 0,pool.current+step));
}

/**
 * `api`: act(change, onError) saves to the room; claim(id); bring(characterId); available(); spell(spell);
 * about(item); feat(name); fullSheet(id); avatar(actor, initials) and paint(host) draw the
 * character's picture as the rest of the game does.
 */
export function createPlayerSheet(api,{open:startOpen=false}={}){
  let host=null,model=null,drawn='',open=startOpen,tab='stats',viewing='',amount='',rolled='',query='',preparedOnly=false,error='',ask='',adding=false,busy=false;
  // Room for the sheet beside the board, as on a computer or a tablet on its side.
  const wide=globalThis.matchMedia?.('(min-width: 980px) and (min-height: 500px)');
  wide?.addEventListener?.('change',()=>{drawn='';render();});
  const unfolded=new Set();

  function mount(){
    if(host?.isConnected)return;
    host=Object.assign(document.createElement('div'),{className:'ps-root'});
    host.addEventListener('click',click);
    host.addEventListener('input',input);
    host.addEventListener('change',changed);
    // Nothing typed here is meant for the board behind it.
    host.addEventListener('keydown',event=>event.stopPropagation());
    // toggle does not bubble, so it is caught on the way down.
    host.addEventListener('toggle',event=>{
      const key=event.target.dataset?.key;
      if(key)unfolded[event.target.open ? 'add' : 'delete'](key);
    },true);
    document.body.append(host);
    drawn='';
  }

  function close(){
    host?.remove();host=null;model=null;
    document.body.classList.remove('ps-open','ps-docked');
  }

  const mine=()=>model.heroes.filter(({actor})=>model.battle.controllers?.[actor.id]===model.mine);
  const shownHero=()=>{
    const own=mine();
    if(model.dm)return model.heroes.find(({actor})=>actor.id===viewing);
    return own.find(({actor})=>actor.id===viewing) ?? own[0];
  };

  const button=(label,act,{id,value,pressed,disabled,kind='outline'}={})=>'<button type="button" class="button small '+kind+'" data-ps="'+act+'"'+
    (id===undefined ? '' : ' data-id="'+escape(id)+'"')+(value===undefined ? '' : ' data-value="'+escape(value)+'"')+
    (pressed===undefined ? '' : ' aria-pressed="'+pressed+'"')+(disabled ? ' disabled' : '')+'>'+label+'</button>';
  const box=(title,body,{aside='',kind=''}={})=>'<section class="sheet-box '+kind+'">'+(title ? '<header class="sheet-box-heading"><h2>'+title+'</h2>'+aside+'</header>' : '')+body+'</section>';
  const pad=body=>'<div class="ps-pad">'+body+'</div>';
  const fold=(key,summary,body,kind='')=>'<details class="ps-fold '+kind+'" data-key="'+escape(key)+'"'+(unfolded.has(key) ? ' open' : '')+'><summary>'+summary+'</summary><div class="ps-text">'+body+'</div></details>';
  const pips=(kind,key,label,pool,note='')=>{
    const maximum=Number(pool.maximum) || 0,current=Number(pool.current) || 0;
    return '<div class="ps-pool"><span><strong>'+escape(label)+'</strong>'+(note ? '<small>'+escape(note)+'</small>' : '')+'</span>'+
      '<span class="ps-count">'+button('−','spend',{id:key,value:kind+':-1',disabled:current<=0,kind:'outline ps-round'})+
      '<b>'+escape(current)+' / '+escape(maximum)+'</b>'+button('+','spend',{id:key,value:kind+':1',disabled:current>=maximum,kind:'outline ps-round'})+'</span></div>';
  };
  const restNote=pool=>pool.rest==='short' ? 'back on a short rest' : pool.rest==='dawn' ? 'back at dawn' : pool.rest ? 'back on a long rest' : '';

  // Whose turn it is, or, before a fight, somewhere to send the number just rolled.
  function turnCard({actor}){
    const {battle}=model,tracker=battle.tracker;
    if(!tracker?.on)return '';
    if(tracker.round){
      const up=battle.actors.find(entry=>entry.id===currentEntry(battle)?.id),after=nextEntry(battle)?.id;
      const yours=up?.id===actor.id,listed=tracker.list.some(entry=>entry.id===actor.id);
      return '<section class="sheet-box ps-turn'+(yours ? ' ps-yours' : '')+'" role="status">'+icon(yours ? 'sword' : 'users',20)+'<p><b>'+(yours ? 'Your turn!' :
          up?.side==='party' ? escape(up.name)+'’s turn' : 'The DM’s turn')+'</b><span>Round '+escape(tracker.round)+
        (yours || !listed ? '' : after===actor.id ? ' · you’re next' : '')+(listed ? '' : ' · ask the DM to add you')+'</span></p>'+(yours ? moving(actor) : '')+'</section>';
    }
    const sent=tracker.init?.[actor.id];
    return box('Your initiative',pad('<p class="ps-muted">Roll a d20, add '+signed(initiativeBonus(actor))+', and send the total.</p>'+
      '<div class="ps-row"><input class="ps-amount" type="number" inputmode="numeric" min="-20" max="60" placeholder="'+escape(sent ?? '0')+'" aria-label="Your initiative total" data-field="initiative" value="'+escape(rolled)+'">'+
      button(icon('dice',15)+' Send to the DM','initiative',{kind:'primary'})+'</div>'+
      (sent===undefined ? '' : '<p role="status">Sent: <b>'+escape(sent)+'</b>. The DM starts the fight.</p>')));
  }

  // Walking is done on the board itself; the sheet keeps count and gets out of the way. Beside the board, the
  // banner over the map has these, so they are not said twice.
  function moving({id}){
    const {battle,map,dm}=model,state=!dm && !wide?.matches && map ? turnMoves(battle,map,id) : null;
    if(!state)return '';
    return '<div class="ps-move">'+(state.held ? '<span>You can’t move while '+escape(state.held.toLowerCase())+'.</span>'
      : '<span>'+icon('footprints',16)+' <b>'+escape(state.left)+' ft</b> of '+escape(state.budget)+' ft left</span>'+
        '<div class="ps-row">'+button(icon('map',15)+' Move on the map','close',{kind:'primary'})+
        button('Dash','dash',{pressed:state.dash,disabled:!state.speed})+(state.from ? button('Take it back','take-back') : '')+'</div>')+'</div>';
  }

  function vitals({actor,sheet,ac},numbers){
    const saves=model.battle.tracker?.saves?.[actor.id] ?? {s:0,f:0};
    const max=Number(actor.maxHp) || 0,hp=Number(actor.hp) || 0,low=max>0 && hp/max<=.25;
    const marks=(kind,count)=>[1,2,3].map(n=>button(n<=count ? (kind==='success' ? '✓' : '✗') : '·','death',
      {value:kind+':'+(n===count ? n-1 : n),kind:'outline ps-round ps-'+kind})).join('');
    const conditions=conditionsOf(model.battle,actor.id);
    const speed=[number(actor.speed)===null ? '—' : actor.speed+' ft',actor.swimSpeed>0 ? 'swim '+actor.swimSpeed : '',actor.flySpeed>0 ? 'fly '+actor.flySpeed : ''].filter(Boolean).join(', ');
    const stats=[['Armor class',number(ac) ?? '—','shield'],['Initiative',signed(initiativeBonus(actor)),'dice'],['Speed',speed,'footprints'],
      ['Proficiency',signed(numbers.proficiency),'award'],['Passive perception',numbers.passive ?? '—','eye'],
      ...(numbers.spellDC===null ? [] : [['Spell save DC',numbers.spellDC,'sparkles']]),
      ...(numbers.spellAttack===null ? [] : [['Spell attack',signed(numbers.spellAttack),'sparkles']])];
    return '<section class="sheet-vitals" aria-label="Combat stats"><div class="sheet-vital health"><div class="vital-label">'+icon('heart',17)+' Hit points</div>'+
        '<div class="health-values"><div><strong>'+escape(actor.hp)+'</strong><span> / '+escape(actor.maxHp)+'</span></div>'+
          (actor.tempHp>0 ? '<span class="hp-temp">'+escape(actor.tempHp)+' temp HP</span>' : '')+'</div>'+
        '<meter class="health-meter'+(low ? ' health-low' : '')+'" min="0" max="'+max+'" value="'+Math.max(0,Math.min(hp,max))+'" aria-label="Hit points remaining"></meter>'+
        '<div class="ps-row"><input class="ps-amount" type="number" inputmode="numeric" min="0" max="9999" placeholder="0" aria-label="Hit points" data-field="amount" value="'+escape(amount)+'">'+
          button('Damage','damage',{kind:'outline ps-harm'})+button(icon('heart',14)+' Heal','heal',{kind:'outline ps-help'})+button('Temp','temp')+'</div>'+
        (ask ? '<p class="ps-ask" role="alert">'+escape(ask)+' '+button('OK','asked')+'</p>' : '')+
        (actor.hp<=0 ? '<div class="ps-row ps-deaths"><span>Death saves</span><span>'+marks('success',saves.s)+'</span><span>'+marks('failure',saves.f)+'</span></div>' : '')+
        '<div class="ps-row">'+conditions.map(name=>button(escape(name)+' '+icon('close',12),'condition-off',{value:name,kind:'outline ps-chip'})).join('')+
          '<select aria-label="Add a condition" data-field="condition"><option value="">+ Condition</option>'+
          CONDITIONS.filter(name=>!conditions.includes(name)).map(name=>'<option>'+name+'</option>').join('')+'</select></div></div>'+
      stats.map(([label,value,symbol])=>'<div class="sheet-vital"><div class="vital-label">'+icon(symbol,17)+' '+label+'</div><strong>'+escape(value)+'</strong></div>').join('')+'</section>';
  }

  function statsTab({sheet},numbers){
    const rules=sheet?.rulesDetails ?? {};
    const list=value=>Array.isArray(value) ? value.join(', ') : '';
    const facts=[['Languages',list(rules.languages)],['Tools',list(rules.tools)],['Armor',list(rules.armor)],['Weapons',list(rules.weapons)],
      ['Resistances',list(rules.resistances)],['Darkvision',rules.darkvision ? rules.darkvision+' ft' : '']].filter(([,value])=>value);
    return box('Ability scores','<dl class="sheet-abilities">'+numbers.abilities.map(entry=>
        '<div><dt>'+entry.label+'</dt><dd><strong>'+signed(entry.modifier)+'</strong><span>'+(entry.score===null ? '' : 'Score '+escape(entry.score))+'</span>'+
        '<span class="ps-save'+(entry.trained ? ' ps-trained' : '')+'">save '+signed(entry.save)+'</span></dd></div>').join('')+'</dl>')+
      box('Skills','<dl class="modifier-list skill-list">'+numbers.skills.map(skill=>
        '<div><dt><i class="ps-mark" aria-label="'+(skill.expert ? 'Expertise' : skill.trained ? 'Proficient' : 'Untrained')+'">'+(skill.expert ? '◆' : skill.trained ? '●' : '○')+'</i> '+
        skill.name+' <small>'+skill.ability+'</small></dt><dd>'+signed(skill.bonus)+'</dd></div>').join('')+'</dl>')+
      (facts.length ? box('Also',pad(facts.map(([label,value])=>'<p><strong>'+label+'</strong> '+escape(value)+'</p>').join(''))) : '');
  }

  function actionsTab({actor}){
    const reach=attack=>attack.normalRange ? attack.normalRange+(attack.longRange ? '/'+attack.longRange : '')+' ft' :
      (attack.reach ?? 5)+' ft reach'+(attack.thrown ? ', thrown '+attack.thrown.normalRange+'/'+attack.thrown.longRange : '');
    const pools=Object.entries(actor.resources ?? {}).filter(([key])=>key!=='pactMagic');
    const dice=Object.entries(actor.hitDice ?? {}).map(([die,count])=>count+'d'+die).join(' + ');
    return box('Attacks',(actor.attacks ?? []).length ? '<ul class="attack-list">'+actor.attacks.map(attack=>
        '<li><div class="attack-list-item-header"><h3>'+icon(attack.normalRange ? 'bow' : 'sword',15)+' '+escape(attack.name)+'</h3></div>'+
        '<dl><div><dt>To hit</dt><dd>'+signed(number(attack.bonus))+'</dd></div><div><dt>Damage</dt><dd>'+escape(attack.damage || '—')+' '+escape(attack.type ?? '')+'</dd></div>'+
        '<div><dt>Range</dt><dd>'+escape(reach(attack))+'</dd></div></dl>'+(attack.note ? '<p class="ps-muted">'+escape(attack.note)+'</p>' : '')+'</li>').join('')+'</ul>'
        : pad('<p>No attacks on the sheet.</p>'))+
      (pools.length ? box('Limited uses',pad(pools.map(([key,pool])=>pool.unlimited ? '<p><strong>'+escape(pool.name)+'</strong> unlimited</p>' :
        pips('resource',key,pool.name,pool,restNote(pool))).join(''))) : '')+
      (dice ? box('Hit dice',pad('<p>'+escape(dice)+'</p>')) : '');
  }

  function spellRow(spell,index){
    const info=api.spell(spell);
    const facts=info.facts.filter(([label])=>label!=='Level').map(([label,value])=>'<p><strong>'+escape(label)+'</strong> '+escape(value)+'</p>').join('');
    const concentration=info.facts.some(([label,value])=>label==='Duration' && /^Concentration/.test(value));
    return fold('spell:'+(spell.reference || spell.name)+':'+index,
      '<span>'+escape(spell.name)+'</span>'+(concentration ? '<i title="Concentration">C</i>' : '')+(spell.level>0 && spell.prepared ? '<em>Prepared</em>' : ''),
      (spell.note ? '<p><em>'+escape(spell.note)+'</em></p>' : '')+facts+
      (info.html || '<p class="ps-muted">The full text isn’t in this room yet. It arrives when the DM, with their 5etools archive attached, has the room open.</p>'),
      spell.level>0 && !spell.prepared ? 'ps-unready' : '');
  }

  function spellsTab({actor},numbers){
    const all=(actor.spells ?? []).map((spell,index)=>({spell,index}));
    const slots=Object.entries(actor.slots ?? {}).filter(([,pool])=>Number(pool.maximum)>0),pact=actor.resources?.pactMagic;
    const filter=all.some(({spell})=>spell.level>0 && spell.prepared) && all.some(({spell})=>spell.level>0 && !spell.prepared);
    const wanted=all.filter(({spell})=>String(spell.name).toLowerCase().includes(query.trim().toLowerCase()) &&
      (!preparedOnly || !filter || !spell.level || spell.prepared));
    const levels=[...new Set(wanted.map(({spell})=>Number(spell.level) || 0))].sort((a,b)=>a-b);
    const casting=[numbers.spellDC===null ? '' : 'Save DC <b>'+escape(numbers.spellDC)+'</b>',numbers.spellAttack===null ? '' : 'Spell attack <b>'+signed(numbers.spellAttack)+'</b>'].filter(Boolean).join(' · ');
    return (slots.length || pact ? box('Spell slots',pad(slots.map(([level,pool])=>pips('slot',level,'Level '+level,pool)).join('')+
        (pact ? pips('resource','pactMagic','Pact slots, level '+pact.slotLevel,pact,'back on a short rest') : '')),{aside:casting ? '<span class="ps-casting">'+casting+'</span>' : ''}) : '')+
      (all.length ? '<div class="ps-row ps-filters"><input type="search" placeholder="Find a spell" aria-label="Find a spell" data-field="query" value="'+escape(query)+'">'+
        (filter ? button('Prepared only','prepared',{pressed:preparedOnly}) : '')+'</div>' : box('',pad('<p>No spells on the sheet.</p>')))+
      levels.map(level=>box(level ? 'Level '+level : 'Cantrips',pad(
        wanted.filter(({spell})=>(Number(spell.level) || 0)===level).map(({spell,index})=>spellRow(spell,index)).join('')))).join('');
  }

  function featuresTab({actor,sheet}){
    const rules=sheet?.rulesDetails ?? {};
    const group=(title,rows)=>rows.length ? box(title,pad(rows.join(''))) : '';
    const row=(key,name,note,body)=>fold(key,'<span>'+escape(name)+'</span>'+(note ? '<em>'+escape(note)+'</em>' : ''),body);
    const html=group('Class features',(rules.classDetails?.features ?? []).map((feature,i)=>
        row('class:'+i,feature.name,'Level '+feature.level,formatEntries(feature.entries))))+
      group('Species and origin',[...(rules.speciesNotes ?? []).map((note,i)=>row('species:'+i,note.name,'',formatEntries(note.description))),
        ...(rules.features ?? []).map((feature,i)=>row('origin:'+i,feature.name,'',formatEntries(feature.entries)))])+
      group('Homebrew',(sheet?.homebrewFeatures ?? []).map((feature,i)=>row('homebrew:'+i,feature.name,'',formatEntries(feature.description ?? ''))))+
      group('Feats',(actor.feats ?? []).map((name,i)=>{
        const text=api.feat(name);
        return text ? row('feat:'+i,name,'',formatEntries(text)) : '<p>'+escape(name)+'</p>';
      }));
    return html || box('',pad('<p>No features recorded on this sheet.</p>'));
  }

  function gearTab({actor}){
    const coins=['pp','gp','ep','sp','cp'].filter(unit=>actor.currency?.[unit]>0).map(unit=>actor.currency[unit]+' '+unit).join(' · ');
    const items=(actor.items ?? []).map((item,i)=>{
      const name=item.name+(item.quantity>1 ? ' × '+item.quantity : ''),about=api.about(item);
      return about ? fold('item:'+i,'<span>'+escape(name)+'</span>',formatEntries(about)) : '<p>'+escape(name)+'</p>';
    });
    return box('Coins',pad('<p>'+escape(coins || 'None')+'</p>'))+box('Carried',pad(items.join('') || '<p>Nothing recorded.</p>'));
  }

  const header=(avatar,title,about,actions)=>'<header class="sheet-hero">'+avatar+'<div><h1>'+title+'</h1>'+(about ? '<p>'+about+'</p>' : '')+'</div>'+
    '<div class="ps-actions">'+actions+'</div></header>';

  function chooser(){
    const own=mine(),free=model.heroes.filter(({actor})=>!model.battle.controllers?.[actor.id]);
    const others=adding || !own.length ? api.available() : [];
    const rows=free.map(({actor})=>'<li><strong>'+escape(actor.name)+'</strong>'+button('That’s me','claim',{id:actor.id,kind:'primary',disabled:busy})+'</li>').join('');
    return header('<span class="sheet-avatar" aria-hidden="true">'+icon('users',26)+'</span>','Who are you playing?','',button(icon('map',15)+' View map','close'))+
      '<div class="ps-body">'+(error ? '<p class="ps-ask" role="alert">'+escape(error)+'</p>' : '')+
      box('In the party',pad(rows ? '<ul class="ps-pick">'+rows+'</ul>' : '<p>'+(model.heroes.length ? 'Everyone here is taken.' : 'Nobody has joined yet.')+'</p>'))+
      box('Bring your own character',pad(others.length ? '<ul class="ps-pick">'+others.map(entry=>
          '<li><span><strong>'+escape(entry.name)+'</strong><small>'+escape(entry.meta)+'</small></span>'+button('Bring','bring',{id:entry.id,disabled:busy})+'</li>').join('')+'</ul>'
        : '<p>No other characters in your library. Make or import one on the <a href="#characters">Characters page</a>, then open your link again.</p>'))+'</div>';
  }

  function sheetHtml(hero){
    const {actor,sheet}=hero,numbers=sheetNumbers(actor,sheet),own=mine();
    const about=[actor.level ?? sheet?.level ? 'Level '+(sheet?.level ?? actor.level) : '',sheet?.species,sheet?.characterClass].filter(Boolean).map(escape).join(' · ');
    const body={stats:statsTab,actions:actionsTab,spells:spellsTab,features:featuresTab,gear:gearTab}[tab](hero,numbers);
    const initials=String(actor.name).trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('');
    const avatar='<span class="sheet-avatar" aria-hidden="true">'+(api.avatar?.(actor,initials) ?? tokenPortrait(initials))+'</span>';
    return header(avatar,escape(actor.name),about,button(icon(model.dm ? 'close' : 'map',15)+(model.dm ? ' Close' : ' View map'),'close')+button(icon('edit',15)+' Edit','full',{id:actor.id}))+
      '<div class="ps-body" data-scroll>'+
      (!model.dm && own.length>1 ? '<div class="ps-row">'+own.map(entry=>button(escape(entry.actor.name),'view',{id:entry.actor.id,pressed:entry.actor.id===actor.id})).join('')+'</div>' : '')+
      (error ? '<p class="ps-ask" role="alert">'+escape(error)+'</p>' : '')+
      turnCard(hero)+vitals(hero,numbers)+
      '<nav class="sheet-nav" aria-label="Character sheet sections">'+TABS.map(([key,label,symbol])=>'<button type="button" class="sheet-tab" data-ps="tab" data-value="'+key+'"'+
        (tab===key ? ' aria-current="page"' : '')+'>'+icon(symbol,16)+'<span>'+label+'</span></button>').join('')+'</nav>'+
      '<div class="ps-panel">'+body+'</div>'+
      (!model.dm && model.heroes.length>own.length ? '<div class="ps-row ps-switch">'+button(icon('users',15)+' Play someone else','switch',{id:actor.id})+'</div>' : '')+'</div>';
  }

  function render(){
    if(!model || !host)return;
    const hero=shownHero(),show=open && (!model.dm || hero);
    let html;
    if(show)html=adding || !hero ? chooser() : sheetHtml(hero);
    else html=model.dm ? '' : button(icon('sheet',17)+' My sheet','show',{kind:'primary ps-fab'});
    // Beside the board where there is room, over the whole screen where there is not.
    document.body.classList.toggle('ps-open',Boolean(show && !wide?.matches));
    document.body.classList.toggle('ps-docked',Boolean(show && wide?.matches));
    if(show)html='<article class="character-sheet ps-sheet">'+html+'</article>';
    if(html===drawn)return void api.paint?.(host);
    drawn=html;
    const active=host.contains(document.activeElement) ? document.activeElement : null;
    const field=active?.dataset.field,caret=active && ['text','search'].includes(active.type) ? active.selectionStart : null;
    const scroll=host.querySelector('[data-scroll]')?.scrollTop ?? 0;
    host.innerHTML=html;
    const body=host.querySelector('[data-scroll]');
    if(body)body.scrollTop=scroll;
    api.paint?.(host);
    if(field){
      const again=host.querySelector('[data-field="'+field+'"]');
      again?.focus({preventScroll:true});
      if(again && caret!==null)again.setSelectionRange(caret,caret);
    }
  }

  async function change(run){
    error='';
    const ok=await api.act(battle=>{tracked(battle);run(battle);},message=>{error=message;});
    render();
    return ok;
  }

  async function click(event){
    const target=event.target.closest('[data-ps]');
    if(!target || !model)return;
    event.preventDefault();
    const {ps:act,id,value}=target.dataset,hero=shownHero(),who=hero?.actor.id;
    if(act==='show' || act==='close'){open=act==='show';adding=false;render();}
    else if(act==='tab'){tab=value;render();}
    else if(act==='view'){viewing=id;render();}
    else if(act==='switch'){adding=true;render();}
    else if(act==='full')api.fullSheet(id);
    else if(act==='dash'){
      const on=!turnMoves(model.battle,model.map,who)?.dash;
      await change(battle=>setDash(battle,model.map,who,on));
    }else if(act==='take-back'){await change(battle=>takeBack(battle,model.map,who));}
    else if(act==='prepared'){preparedOnly=!preparedOnly;render();}
    else if(act==='asked'){ask='';render();}
    else if(act==='initiative'){
      const total=Number(rolled);
      if(rolled==='' || !Number.isSafeInteger(total) || total<-20 || total>60){error='Type your initiative total first.';return render();}
      if(await change(battle=>offerInitiative(battle,who,total))){rolled='';drawn='';render();}
    }
    else if(act==='claim' || act==='bring'){
      busy=true;error='';render();
      try{
        viewing=act==='claim' ? await api.claim(id) : await api.bring(id);
        adding=false;
      }catch(failure){error=failure.message;}
      busy=false;render();
    }else if(['damage','heal','temp'].includes(act)){
      const by=Number(amount);
      if(!amount || !Number.isSafeInteger(by) || by<0){error='Type a number first.';return render();}
      let dc=null;
      if(await change(battle=>{dc=changeHp(battle,who,act,by);})){
        amount='';
        ask=dc ? 'You are concentrating: make a DC '+dc+' Constitution save.' : '';
        drawn='';render();
      }
    }else if(act==='spend'){
      const [kind,step]=value.split(':');
      await change(battle=>spend(battle,who,kind,id,Number(step)));
    }else if(act==='condition-off')await change(battle=>toggleCondition(battle,who,value,false));
    else if(act==='death'){
      const [kind,count]=value.split(':');
      await change(battle=>deathSave(battle,who,kind,Number(count)));
    }
  }

  function input(event){
    const {field}=event.target.dataset;
    if(field==='amount')amount=event.target.value;
    else if(field==='initiative')rolled=event.target.value;
    else if(field==='query'){query=event.target.value;render();}
  }

  async function changed(event){
    if(event.target.dataset.field!=='condition' || !event.target.value)return;
    const name=event.target.value,who=shownHero()?.actor.id;
    drawn='';
    await change(battle=>toggleCondition(battle,who,name,true));
  }

  return {
    /** next: {battle, map, heroes: [{actor, sheet, ac}], mine, dm}, or null away from a room that has sheets. */
    sync(next){
      if(!next){close();return;}
      mount();
      model=next;
      render();
    },
    /** The DM looks over one character's sheet. */
    show(id){viewing=id;open=true;adding=false;drawn='';render();},
    get open(){return open;},
  };
}
