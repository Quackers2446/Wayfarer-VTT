// The DM's controls, shown at the top of the board. Only the DM's screen gets the buttons; players
// get one line saying whose move it is.
import {escape} from './format.mjs';

const button=(label,play,{id,pressed,disabled}={})=>'<button type="button" class="game-button" data-play="'+play+'"'+
  (id===undefined?'':' data-id="'+escape(id)+'"')+(pressed===undefined?'':' aria-pressed="'+pressed+'"')+(disabled?' disabled':'')+'>'+escape(label)+'</button>';

const hitPoints=(actor,amount,busy)=>'<div class="dm-form dm-hp">'+
  '<p><strong>HP '+escape(actor.hp)+' / '+escape(actor.maxHp)+'</strong>'+(actor.tempHp?' +'+escape(actor.tempHp)+' temporary':'')+(actor.dead?' · defeated':'')+'</p>'+
  '<label>Amount <input id="dm-hp" type="number" inputmode="numeric" min="0" max="9999" value="'+escape(amount)+'"></label>'+
  '<div class="dm-row">'+[['dm-damage','Damage'],['dm-heal','Heal'],['dm-set-hp','Set HP'],['dm-max-hp','Set max']]
    .map(([play,label])=>button(label,play,{id:actor.id,disabled:busy||play==='dm-damage'&&actor.dead})).join('')+'</div></div>';

export function renderDmPanel({open,turn,abilities,tool,monsters,pick,side,unseen,moving,selected,amount,typing,paced,fighting,canStart,busy,table}){
  // In table mode the score sheet at the side does the rest; what is left here is putting creatures down.
  if(table && tool!=='place')return '';
  if(!open)return '<div class="dm-panel dm-panel-closed">'+button('DM tools','dm-panel')+'</div>';
  const header='<header><strong>You’re the DM</strong>'+button('Hide','dm-panel')+'</header>';
  const play=turn?'<p role="status"><strong>'+escape(turn)+'’s turn.</strong> Move and attack with the bar below, then End turn.</p>'+
    (abilities.length?'<div class="dm-row">'+abilities.map(ability=>button(ability.name,'dm-ability',{id:ability.id,disabled:busy})).join('')+'</div>':''):'';
  const tools=table ? '<div class="dm-row">'+button('Done adding','dm-tool',{id:'place'})+'</div>' : '<div class="dm-row">'+button('Add monsters','dm-tool',{id:'place',pressed:tool==='place'})+
    button('Move anything','dm-tool',{id:'move',pressed:tool==='move'})+
    (fighting?button('End fight','end-initiative',{disabled:busy}):button('Start fight','start',{disabled:busy||!canStart}))+
    button('Stop on rolls','dm-pace',{pressed:paced,disabled:busy})+
    button('Type rolls','manual-dice',{pressed:typing})+
    button('Table mode','table-mode',{disabled:busy||fighting})+'</div>';
  const place=tool==='place'?'<div class="dm-form">'+
    '<label>Creature <input id="dm-monster" list="dm-monsters" autocomplete="off" value="'+escape(pick)+'" placeholder="Goblin"></label>'+
    '<datalist id="dm-monsters">'+monsters.map(name=>'<option value="'+escape(name)+'">').join('')+'</datalist>'+
    '<label>Side <select id="dm-side">'+[['hostile','Monster'],['party','Ally you run'],['neutral','Bystander']]
      .map(([value,label])=>'<option value="'+value+'"'+(side===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
    '<label class="dm-check"><input type="checkbox" id="dm-unseen"'+(unseen?' checked':'')+'> Hidden from players</label>'+
    '<p>Click the map to place it. Click again for another.</p></div>':'';
  const move=tool==='move'?'<p role="status">'+(moving?'Now click where '+escape(moving)+' should go.':'Click the creature you want to move.')+'</p>':'';
  const chosen=selected?'<div class="dm-row dm-selected"><span>'+escape(selected.name)+(selected.unrevealed?' (hidden)':'')+'</span>'+
    button(selected.unrevealed?'Reveal':'Hide','dm-reveal',{id:selected.id,disabled:busy})+
    button('Remove','dm-remove',{id:selected.id,disabled:busy})+'</div>'+hitPoints(selected,amount,busy):'';
  return '<section class="dm-panel" aria-label="DM controls">'+header+play+tools+place+(table ? '' : move+chosen)+'</section>';
}

export const renderDmNotice=name=>'<div class="dm-panel dm-notice" role="status"><p>The DM is playing '+escape(name)+'.</p></div>';
