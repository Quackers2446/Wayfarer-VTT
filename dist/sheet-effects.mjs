import {activeConditionNames, conditionTable} from './conditions.mjs';
import {escape, plural} from './format.mjs';
import {conditionIcon, icon} from './icons.mjs';

function remainingTime(seconds, inCombat) {
  if (inCombat && seconds <= 60) return plural(Math.ceil(seconds / 6), 'round') + ' left';
  if (seconds < 60) return Math.ceil(seconds) + ' sec left';
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return minutes + ' min left';
  return Math.floor(minutes / 60) + ' hr' + (minutes % 60 ? ' ' + (minutes % 60) + ' min' : '') + ' left';
}

export function activeSheetEffects(battle, actor) {
  const elapsed = battle.elapsed ?? 0;
  const active = effect => effect.expires == null || effect.expires > elapsed;
  const conditions = (actor.conditions ?? []).filter(active);
  const byName = new Map(conditions.map(effect => [effect.name, effect]));
  const effects = new Map(activeConditionNames({...actor,conditions}).map(name => {
    const effect = byName.get(name);
    return [name, {name, expires:effect?.expires, until:effect?.until,
      description:effect?.statusOnly ? '' : conditionTable[name]?.summary}];
  }));

  if (actor.agathys > 0 && actor.tempHp > 0 && active({expires:actor.tempExpires})) {
    const name = 'Armor of Agathys';
    effects.set(name, {name, symbol:'shield', expires:actor.tempExpires,
      description:`Deals ${actor.agathys} cold damage to creatures that hit you in melee while its temporary HP lasts.`});
  }
  if (actor.aid > 0 && active({expires:actor.aidExpires}) && !effects.has('Aid')) {
    effects.set('Aid', {name:'Aid', symbol:'heart', expires:actor.aidExpires,
      description:`+${actor.aid} maximum HP`});
  }

  const concentration = actor.concentration;
  for (const light of (actor.spellLights ?? []).filter(active)) {
    const name = light.concentration ? concentration?.name ?? 'Magical light' : 'Light';
    if ((effects.get(name)?.expires ?? 0) > light.expires) continue;
    effects.set(name, {name, symbol:'sparkles', expires:light.expires,
      description:`Bright to ${light.bright} ft · dim to ${light.dim} ft`});
  }
  if (concentration?.name && active(concentration)) {
    const {name, expires} = concentration;
    effects.set(name, {name, symbol:'target', expires, ...effects.get(name), concentrating:true});
  }

  return [...effects.values()].map(({expires, until, ...effect}) => ({
    ...effect,
    remaining:until ? `Until ${until.actor === actor.id ? 'your' : 'the'} turn ${until.when === 'start' ? 'starts' : 'ends'}` :
      Number.isFinite(expires) ? remainingTime(expires - elapsed, battle.round) : '',
  }));
}

export function sheetEffectsPanel(effects = []) {
  if (!effects.length) return '';
  return `<section class="sheet-box sheet-effects" aria-labelledby="sheet-effects-heading">
    <header class="sheet-box-heading"><h2 id="sheet-effects-heading">Active effects</h2></header>
    <ul>${effects.map(({name, symbol, description, concentrating, remaining}) => `<li>
      <span class="sheet-effect-icon">${symbol ? icon(symbol,18) : conditionIcon(name,18)}</span>
      <div class="sheet-effect-body"><strong>${escape(name)}</strong>
        ${concentrating || remaining ? `<small>${escape([concentrating ? 'Concentrating' : '', remaining].filter(Boolean).join(' · '))}</small>` : ''}
        ${description ? `<span>${escape(description)}</span>` : ''}</div>
    </li>`).join('')}</ul>
  </section>`;
}
