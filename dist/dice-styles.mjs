import {ledgerCosmetics} from './login-rewards.mjs';

const preferenceKey = 'wayfarer-dice-style-v1';
let preference;

function material([highlight, shade, edge, ink]) {
  return {highlight, shade, edge, ink};
}

function style(id, name, pattern, roughness, primary, secondary) {
  return {id, name, pattern, roughness, primary:material(primary), secondary:material(secondary)};
}

export const diceStyles = [
  style('classic','Classic','plain',.33,['#a92b45','#661527','#e4b67c','#fff0ce'],['#277b78','#103f49','#b6e2cd','#fff0ce']),
  style('glass','Glass','crystal',.17,['#719fb4','#184457','#c5f2ff','#effdff'],['#608ba8','#2b3561','#c4defe','#f1f7ff']),
  style('amethyst','Amethyst','gem',.22,['#8b539f','#35194d','#dfadf9','#fff0ff'],['#6a4eab','#30205c','#bcb0ff','#f9f2ff']),
  style('ruby','Ruby','gem',.22,['#c14856','#5e0c23','#faaa97','#fff1dc'],['#a93e39','#54171e','#f5b784','#fff0d1']),
  style('emerald','Emerald','gem',.22,['#2fb476','#0b4a33','#a8f5cf','#f0fff7'],['#6f9e2a','#2f430c','#dcf59a','#fbffe8']),
  style('sapphire','Sapphire','gem',.22,['#3c6fe0','#132a68','#a9c8ff','#eef4ff'],['#2597bd','#0b3f55','#a5e8ff','#effbff']),
  style('topaz','Topaz','gem',.22,['#e0992a','#6d3f08','#ffe0a0','#fff8e6'],['#d96e38','#62260e','#ffc9a0','#fff4ea']),
  style('diamond','Clear crystal','crystal',.12,['#cfe0f5','#66789a','#ffffff','#ffffff'],['#e6d5f0','#7d6a90','#ffffff','#ffffff']),
  style('wildwood','Wildwood','wood',.48,['#5e8254','#203d2c','#cbaf73','#fff0cd'],['#6f7440','#3b492a','#dac981','#fff4d3']),
  style('arcane','Arcane','rune',.27,['#435eae','#202747','#96c4ff','#eef5ff'],['#7562a9','#342950','#d2b9ff','#f9eeff']),
  style('sunforged','Sunforged','sun',.3,['#bb904f','#694222','#ffe1a3','#fff5db'],['#a37c43','#54462d','#f5da9a','#fff5da']),
  style('shadowsteel','Shadowsteel','steel',.32,['#61707b','#23292f','#bccdd0','#f3fbfc'],['#527075','#20383e','#a0c5c4','#f3fbfb']),
];

/** Dice earned from the Ledger, one set for each month's theme. */
const ledgerDice = Object.values(ledgerCosmetics).filter(entry => entry.slot === 'dice')
  .map(entry => style(entry.id,entry.name,entry.pattern,.24,entry.colors,entry.colors));
const byId = new Map([...diceStyles,...ledgerDice].map(entry => [entry.id,entry]));
/** The styles this player may pick: the free ones and whatever the Ledger has handed out. */
export function choosableDiceStyles() {
  let owned = [];
  try { owned = JSON.parse(localStorage.getItem('wayfarer-ledger-cosmetics-v1')) ?? []; } catch { /* None yet. */ }
  return [...diceStyles,...ledgerDice.filter(entry => owned.includes(entry.id))];
}
const classStyles = {
  artificer:'glass', barbarian:'ruby', bard:'amethyst', cleric:'sunforged', druid:'wildwood',
  fighter:'ruby', monk:'shadowsteel', paladin:'sunforged', ranger:'wildwood', rogue:'shadowsteel',
  sorcerer:'amethyst', warlock:'arcane', wizard:'arcane',
};

export function readDiceStyle() {
  if (preference) return preference;
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved === 'class' || byId.has(saved)) return saved;
  } catch { /* Storage may be unavailable. */ }
  return 'classic';
}

export function saveDiceStyle(id) {
  if (id !== 'class' && !byId.has(id)) return;
  preference = id;
  try { localStorage.setItem(preferenceKey,id); } catch { /* The current roll can still be previewed. */ }
}

export function resolveDiceStyle(id, actor) {
  if (id !== 'class') return byId.has(id) ? id : 'classic';
  const levels = Object.entries(actor?.classRules?.levels ?? {});
  const mainClass = levels.reduce((best, entry) => Number(entry[1]) > Number(best[1]) ? entry : best,['',0])[0];
  const name = String(mainClass || actor?.characterClass || '').trim().toLowerCase().split(/\W/,1)[0];
  return Object.hasOwn(classStyles,name) ? classStyles[name] : 'classic';
}

export function diceMaterial(id, group) {
  const entry = byId.get(id) ?? byId.get('classic');
  return group > 0 ? entry.secondary : entry.primary;
}

export function diceFinish(id) {
  return byId.get(id) ?? byId.get('classic');
}
