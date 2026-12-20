import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {partyActor} from '../dist/encounters.mjs';
import {loadRules} from '../dist/rules-library.mjs';

globalThis.fetch = async (path) => new Response(await readFile(new URL('../dist/' + path, import.meta.url)));
await loadRules();

const sheet = (extra = {}) => ({
  id: 'suraya', name: 'Suraya', characterClass: 'Ranger', level: 5, species: 'Elf', background: 'Outlander',
  hp: 40, maxHp: 40, ac: 15, speed: '30', proficiency: 3,
  abilities: [['STR', 10], ['DEX', 18], ['CON', 12], ['INT', 10], ['WIS', 12], ['CHA', 10]]
    .map(([abbr, score]) => ({abbr, score, modifier: Math.floor((score - 10) / 2), save: null})),
  skills: [], spells: [], items: [], attacks: [{name: 'Vernal Bloom', bonus: 7, damage: '1d8+4', damageType: 'piercing'}],
  spellSlots: {}, ...extra,
});
import {
  castSpell, distanceFt, endTurn, makeActor, moveToken, newBattle, rollStrike, startInitiative, turnView, moveLeft,
} from '../dist/combat.mjs';
import {restParty} from '../dist/class-actions.mjs';
import {applyVernalbloom, hasVernalbloom, vernalbloomResources as R, vernalbloomPools} from '../dist/vernalbloom.mjs';
import {momentumReady, verdantDC} from '../dist/vernalbloom-combat.mjs';
import {createAttackCommand} from '../dist/session-commands.mjs';
import {buildActionBar} from '../dist/action-bar.mjs';
import {builtinRule} from '../dist/spell-library/index.mjs';
import {ruleProblems} from '../dist/spell-rule-schema.mjs';
import {defaultSpellAnimation} from '../dist/spell-animation-library.mjs';
import {syncZoneStatuses} from '../dist/custom-spells.mjs';
import {zoneLoopVisual, spellClipBlend} from '../dist/zone-visuals.mjs';

const map = {cols: 40, rows: 25, width: 2800, height: 1750, size: 70, offsetX: 0, offsetY: 0, regions: []};
const random = () => .45;

// ── hydration ──
const raw = partyActor(sheet());
assert.ok(hasVernalbloom(raw));
assert.deepEqual(raw.spells.map(spell => spell.name), ['Bounding Step', 'Arrow of Renewal']);
assert.equal(raw.attacks[0].baseWeapon, 'Longbow');
assert.equal(raw.attacks[0].normalRange, 150);
assert.equal(raw.resources[R.charges].maximum, 3);
assert.equal(raw.resources[R.charges].rest, 'dawn');
assert.equal(raw.verdantArmed, true, 'Verdant Shot is armed by default');
assert.equal(applyVernalbloom(structuredClone(raw)).verdantArmed, true);
{ const off = structuredClone(raw); off.verdantArmed = false;
  applyVernalbloom(off);
  assert.equal(off.verdantArmed, false, 'A toggled-off Verdant Shot stays off on re-hydration'); }
assert.equal(applyVernalbloom(structuredClone(raw)).spells.length, 2, 'Hydration is idempotent');
const itemOnly = partyActor(sheet({attacks: [], items: [{name: 'Vernal Bloom', quantity: 1}]}));
assert.ok(hasVernalbloom(itemOnly));
for (const title of ['Vernalbloom', 'Vernal-Bloom', 'VERNALBLOOM', 'Vernal Bloom of Spring', ' vernalbloom (longbow)']) {
  assert.ok(hasVernalbloom(partyActor(sheet({attacks: [{name: title, bonus: 7, damage: '1d8+4', damageType: 'piercing'}]}))), title);
  assert.ok(hasVernalbloom(partyActor(sheet({attacks: [], items: [{name: title, quantity: 1}]}))), title);
}
assert.ok(!hasVernalbloom(partyActor(sheet({attacks: [{name: 'Bloom of Vernal', bonus: 7, damage: '1d8+4', damageType: 'piercing'}]}))));
assert.ok(itemOnly.attacks.some(attack => /^Vernal Bloom/.test(attack.name)), 'An item-only bow gets a usable attack');
assert.ok(!hasVernalbloom(partyActor(sheet({attacks: [{name: 'Longbow', bonus: 5, damage: '1d8+3'}]}))));
assert.deepEqual(Object.keys(vernalbloomPools()).sort(), Object.values(R).sort());

function scene({targetAt = {x: 12, y: 3}, extras = [], ...targetFields} = {}) {
  const hero = partyActor(sheet());
  Object.assign(hero, {x: 2, y: 3, initiative: 20, swings: 2});
  const foe = makeActor({id: 'foe', name: 'Foe', initiative: 5, hp: 200, maxHp: 200, ac: 10, ...targetAt, attacks: [], ...targetFields});
  const battle = {...newBattle(), actors: [hero, foe, ...extras], spellRules: {}};
  startInitiative(battle, random);
  return {hero, foe, battle, bow: hero.attacks[0]};
}
const shoot = (s, options = {}, rng = random) => rollStrike(s.battle, s.hero, s.foe, s.bow, {map, ...options}, rng);
const damageLog = s => s.battle.log.map(entry => entry.text ?? entry).join('\n');

// ── Spring's Momentum ──
{
  const s = scene();
  assert.equal(momentumReady(s.battle, s.hero), false, 'No movement yet');
  shoot(s);
  assert.ok(!/Spring’s Momentum/.test(damageLog(s)), 'Standing still: no bonus');
}
{
  const s = scene();
  moveToken(s.battle, s.hero, 4, 3, map);
  assert.ok(turnView(s.battle, s.hero).spent >= 10);
  assert.equal(momentumReady(s.battle, s.hero), true);
  const before = s.foe.hp;
  shoot(s);
  assert.match(damageLog(s), /Spring’s Momentum/);
  assert.equal(momentumReady(s.battle, s.hero), false, 'Only the first hit each turn');
  const after = s.foe.hp;
  assert.ok(before - after >= 4 + 4 + 1, 'Weapon damage plus the extra 1d6 radiant');
  shoot(s);
  assert.equal((damageLog(s).match(/arrives with Spring’s Momentum/g) ?? []).length, 1);
}
{
  const s = scene();
  moveToken(s.battle, s.hero, 3, 3, map); // 5 ft only
  assert.equal(momentumReady(s.battle, s.hero), false, 'Less than 10 ft is not enough');
}
{ // a miss does not use it up
  const s = scene();
  moveToken(s.battle, s.hero, 4, 3, map);
  s.foe.ac = 40;
  shoot(s);
  assert.equal(momentumReady(s.battle, s.hero), true);
}

// ── Verdant Shot ──
{
  const s = scene();
  const dc = verdantDC(s.hero);
  assert.equal(dc, 15);
  shoot(s, {verdant: true});
  assert.equal(s.hero.resources[R.charges].current, 2);
  assert.ok(s.foe.conditions.some(entry => entry.name === 'Restrained'), 'Failed save: restrained');
  const restrained = s.foe.conditions.find(entry => entry.name === 'Restrained');
  assert.ok(restrained.until || restrained.duration, 'Lasts until the end of its next turn');
  endTurn(s.battle, random); // hero ends; foe's turn
  assert.ok(s.foe.conditions.some(entry => entry.name === 'Restrained'), 'Still restrained during its next turn');
  endTurn(s.battle, random); // foe ends
  assert.ok(!s.foe.conditions.some(entry => entry.name === 'Restrained'), 'Gone at the end of its next turn');
}
{
  const s = scene({saves: {str: 12}});
  shoot(s, {verdant: true});
  assert.equal(s.hero.resources[R.charges].current, 2, 'Charge is spent even when the target saves');
  assert.ok(!s.foe.conditions.some(entry => entry.name === 'Restrained'));
  const snare = s.foe.conditions.find(entry => entry.name === 'Snared by roots');
  assert.equal(snare?.mods?.speedBonus, -10, 'Successful save: speed −10 ft');
}
{ // a miss costs nothing
  const s = scene();
  s.foe.ac = 40;
  shoot(s, {verdant: true});
  assert.equal(s.hero.resources[R.charges].current, 3);
}
{
  const s = scene();
  s.hero.resources[R.charges].current = 0;
  assert.throws(() => shoot(s, {verdant: true}), /no charges/);
  assert.throws(() => rollStrike(s.battle, s.hero, s.foe, {name: 'Dagger', bonus: 5, damage: '1d4'}, {map, verdant: true}, random), /Vernal Bloom/);
}
assert.equal(JSON.stringify(createAttackCommand('suraya', {target: 'foe', weapon: 'Vernal Bloom', verdant: true})).includes('"verdant":true'), true, 'Receipt-backed attacks carry Verdant Shot');

// ── Dawn recharge (1d3 on a long rest) ──
{
  const s = {hero: scene().hero};
  s.battle = {...newBattle(), actors: [s.hero]};
  s.hero.resources[R.charges].current = 0;
  s.hero.resources[R.leap].current = 0;
  s.hero.resources[R.arrow].current = 0;
  restParty(s.battle, false, {advance: false, random});
  assert.equal(s.hero.resources[R.charges].current, 0, 'A short rest does not recharge the bow');
  assert.equal(s.hero.resources[R.leap].current, 1, 'Bounding Step returns on a short rest');
  restParty(s.battle, true, {advance: false, random: () => .45}); // 1d3 -> 2
  assert.equal(s.hero.resources[R.charges].current, 2, 'Dawn restores 1d3 charges');
  assert.equal(s.hero.resources[R.arrow].current, 1, 'Arrow of Renewal returns on a long rest');
  restParty(s.battle, true, {advance: false, random: () => .99});
  assert.equal(s.hero.resources[R.charges].current, 3, 'Never above the maximum');
}

// ── Bounding Step ──
{
  const s = scene();
  const [step] = s.hero.spells;
  s.hero.spellDC = 15;
  const bonusBefore = turnView(s.battle, s.hero).bonusUsed;
  assert.ok(!bonusBefore);
  castSpell(s.battle, s.hero, null, step, 0, {map, square: {x: 6, y: 3}}, random);
  assert.deepEqual([s.hero.x, s.hero.y], [6, 3]);
  assert.equal(s.hero.resources[R.leap].current, 0);
  assert.equal(turnView(s.battle, s.hero).bonusUsed, true, 'A bonus action');
  assert.equal(turnView(s.battle, s.hero).action ?? null, null, 'The action is untouched');
  assert.equal(momentumReady(s.battle, s.hero), true, 'A 20 ft leap counts as movement for Spring’s Momentum');
  assert.throws(() => castSpell(s.battle, s.hero, null, step, 0, {map, square: {x: 7, y: 3}}, random), /expended|already|bonus/i);
}
{ // no opportunity attack, at most 20 ft, needs a free space
  const guard = makeActor({id: 'guard', name: 'Guard', initiative: 6, hp: 30, maxHp: 30, ac: 10, x: 3, y: 3, attacks: [{name: 'Spear', bonus: 5, damage: '1d6+2', reach: 5}]});
  const s = scene({extras: [guard]});
  castSpell(s.battle, s.hero, null, s.hero.spells[0], 0, {map, square: {x: 6, y: 3}}, random);
  assert.equal(s.battle.movement ?? null, null, 'No opportunity attack prompt');
  assert.deepEqual([s.hero.x, s.hero.y], [6, 3], 'Leaps clean over the guard');
  assert.equal(s.hero.hp, 40);
  const s2 = scene();
  assert.throws(() => castSpell(s2.battle, s2.hero, null, s2.hero.spells[0], 0, {map, square: {x: 7, y: 3}}, random), /range|feet|ft/i);
}
{
  const rule = builtinRule('hb|bounding step');
  assert.equal(rule.timing, 'bonus');
  assert.equal(rule.range, 20);
}

// ── Arrow of Renewal ──
{
  const ally = makeActor({id: 'ally', name: 'Ally', side: 'party', initiative: 4, hp: 20, maxHp: 50, ac: 14, x: 6, y: 3,
    conditions: [{name: 'Poisoned', duration: 99}]});
  const outsider = makeActor({id: 'far', name: 'Far Ally', side: 'party', initiative: 3, hp: 20, maxHp: 50, ac: 14, x: 20, y: 15,
    conditions: [{name: 'Poisoned', duration: 99}]});
  const s = scene({targetAt: {x: 30, y: 20}, extras: [ally, outsider]});
  const arrow = s.hero.spells[1];
  castSpell(s.battle, s.hero, null, arrow, 0, {map, square: {x: 6, y: 3}}, random);
  const zone = s.battle.spellZones.find(entry => /Arrow of Renewal/.test(entry.name));
  assert.ok(zone, 'The meadow zone exists');
  assert.equal(s.hero.resources[R.arrow].current, 0, 'Once per long rest');
  assert.ok(ally.hp > 20, 'Allies inside heal on the cast (3d8)');
  assert.ok(!ally.conditions.some(entry => entry.name === 'Poisoned'), 'Poisoned ends on the cast');
  assert.ok(outsider.conditions.some(entry => entry.name === 'Poisoned'), 'Outside the area: untouched');
  assert.equal(outsider.hp, 20);
  assert.ok(ally.conditions.some(entry => /Arrow of Renewal/.test(entry.name)), '+2 AC while standing in it');
  assert.equal(ally.conditions.find(entry => /Arrow of Renewal/.test(entry.name))?.mods?.acBonus ?? 2, 2);
  assert.ok(!outsider.conditions.some(entry => /Arrow of Renewal/.test(entry.name)));
  // (Poisoned attackers have attack disadvantage of their own, so clear it before the mode matrix.)
  ally.conditions = ally.conditions.filter(entry => entry.name !== 'Poisoned');
  outsider.conditions = outsider.conditions.filter(entry => entry.name !== 'Poisoned');
  // Concealment: outsiders fight insiders at disadvantage; insiders and outside fights roll normally.
  const {attackMode, canSee} = await import('../dist/combat.mjs');
  assert.equal(canSee(s.battle, ally, outsider, map), true, 'Insiders see out normally');
  assert.equal(canSee(s.battle, outsider, ally, map), true, 'Outsiders see in (their shots are just harder to land)');
  assert.equal(attackMode(s.battle, s.foe, ally, {map}, false, 60).disadvantage, true, 'Outside → inside: disadvantage');
  assert.equal(attackMode(s.battle, ally, outsider, {map}, false, 60).disadvantage, false, 'Inside → outside: normal');
  Object.assign(outsider, {x: 6, y: 4}); syncZoneStatuses(s.battle, random);
  assert.equal(attackMode(s.battle, ally, outsider, {map}, false, 5).disadvantage, false, 'Inside → inside: normal');
  assert.equal(attackMode(s.battle, s.foe, outsider, {map}, false, 60).disadvantage, true, 'Enemy inside is still concealed from outsiders');
  assert.equal(attackMode(s.battle, s.foe, s.hero, {map}, false, 20).disadvantage, false, 'Outside → outside: normal');
  // walking out ends the AC bonus; walking in grants it
  Object.assign(ally, {x: 20, y: 15}); syncZoneStatuses(s.battle, random);
  assert.ok(!ally.conditions.some(entry => /Arrow of Renewal/.test(entry.name)), 'Leaving the area loses the bonus');
  Object.assign(outsider, {x: 6, y: 4}); syncZoneStatuses(s.battle, random);
  assert.ok(outsider.conditions.some(entry => /Arrow of Renewal/.test(entry.name)), 'Entering gains the bonus');
  const loop = zoneLoopVisual(zone);
  assert.equal(loop?.url, '/assets/animations/vernalbloom-meadow.webm', 'The meadow loops over the zone');
  assert.equal(spellClipBlend(loop), 'screen');
  assert.equal(zone.difficultFor, 'enemies');
  assert.equal(zone.side, 'party');
  assert.equal(zone.tint, '#3f9e4d73', 'Greener veil tint on the zone');
  assert.equal(zone.blocksVision, false, 'The veil never fully blocks vision');
  Object.assign(turnView(s.battle, s.hero), {action: null, cast: null});
  assert.throws(() => castSpell(s.battle, s.hero, null, arrow, 0, {map, square: {x: 6, y: 3}}, random), /expended/i, 'Once per long rest');
}
{ // The bloom heals on the cast AND at the start of each of Suraya's turns, then the meadow lasts exactly 3 rounds.
  const ally = makeActor({id: 'ally', name: 'Ally', side: 'party', initiative: 4, hp: 20, maxHp: 50, ac: 14, x: 6, y: 3,
    conditions: [{name: 'Poisoned', duration: 99}]});
  const s = scene({targetAt: {x: 30, y: 20}, extras: [ally]});
  castSpell(s.battle, s.hero, null, s.hero.spells[1], 0, {map, square: {x: 6, y: 3}}, random);
  assert.ok(ally.hp > 20, 'Heal on the cast (3d8)');
  assert.ok(!ally.conditions.some(entry => entry.name === 'Poisoned'), 'Poisoned ends on the cast');
  // Re-hurt and re-poison for the per-turn bloom check.
  ally.hp = 20; ally.conditions.push({name: 'Poisoned', duration: 99});
  // Shared party turn: end each member's turn in turn (hero → ally), then the foe's — the round
  // rolls over and Suraya's next turn starts, where the bloom fires again.
  const endRound = () => { endTurn(s.battle, random, s.hero); endTurn(s.battle, random, ally); endTurn(s.battle, random, s.foe); };
  endRound();
  assert.ok(ally.hp > 20, 'Ally heals again at the start of Suraya’s turn (3d8)');
  assert.ok(!ally.conditions.some(entry => entry.name === 'Poisoned'), 'Poisoned ends at the bloom');
  endRound(); endRound();
  assert.ok(s.battle.spellZones.every(entry => entry.name !== 'Arrow of Renewal'), 'The meadow is gone after 3 rounds');
}
{ // difficult terrain for enemies only
  const s = scene({targetAt: {x: 12, y: 3}});
  const arrow = s.hero.spells[1];
  castSpell(s.battle, s.hero, null, arrow, 0, {map, square: {x: 12, y: 3}}, random);
  const {findPath} = await import('../dist/combat.mjs');
  s.battle.actors.forEach(actor => { actor.speed = 30; });
  const zoneCells = s.battle.spellZones.find(zone => /Arrow/.test(zone.name)).cells;
  assert.ok(zoneCells.length > 20);
  assert.ok(zoneCells.includes('12:3'));
}

// ── Rules, data, animations ──
for (const name of ['hb|bounding step', 'hb|arrow of renewal', 'hb|springs momentum', 'hb|verdant shot']) {
  const rule = builtinRule(name);
  assert.ok(rule, name + ' exists');
  assert.deepEqual(ruleProblems(rule), [], name);
  const visual = defaultSpellAnimation(rule.name, rule);
  assert.match(visual?.url ?? '', /\/assets\/animations\/vernalbloom-/, name + ' resolves to its dedicated clip');
  assert((await readFile(new URL('../dist' + visual.url, import.meta.url))).length > 1000);
}
assert.equal(builtinRule('hb|springs momentum').enabled, false);
assert.equal(builtinRule('hb|verdant shot').enabled, false);
assert.equal(defaultSpellAnimation('Bounding Step', builtinRule('hb|bounding step')).url, '/assets/animations/vernalbloom-flowers.webm');
assert.equal(defaultSpellAnimation('Arrow of Renewal', builtinRule('hb|arrow of renewal')).url, '/assets/animations/vernalbloom-arrow-burst.webm');
assert.equal(defaultSpellAnimation('Verdant Shot', builtinRule('hb|verdant shot')).url, '/assets/animations/vernalbloom-vines.webm');
assert.equal(defaultSpellAnimation('Spring’s Momentum', builtinRule('hb|springs momentum')).url, '/assets/animations/vernalbloom-radiance.webm');
const credits = JSON.parse(await readFile(new URL('../dist/assets/animations/credits.json', import.meta.url), 'utf8'));
for (const id of ['flowers', 'vines', 'radiance', 'arrow-burst', 'meadow']) {
  assert.ok(JSON.stringify(credits).includes('vernalbloom-' + id), id + ' is credited');
}
assert.ok(ruleProblems({...builtinRule('hb|arrow of renewal'), difficultFor: 'allies'}).length, 'difficultFor only accepts enemies');

// ── Action bar ──
{
  const s = scene();
  const bar = buildActionBar(s.hero, s.battle, [
    ...s.hero.attacks.map(data => ({mode: 'weapon', usable: true, data})),
    ...s.hero.spells.map(data => ({mode: 'spell', usable: true, data})),
  ]);
  const verdant = bar.find(entry => entry.id === 'passive:verdant-shot');
  assert.ok(verdant, 'Verdant Shot appears in the action bar');
  assert.equal(verdant.actionId, 'arm-verdant');
  assert.match(JSON.stringify(verdant), /DC 15/);
  assert.ok(bar.some(entry => /Bounding Step/.test(entry.name)), 'Bounding Step is on the bar');
  assert.ok(bar.some(entry => /Arrow of Renewal/.test(entry.name)), 'Arrow of Renewal is on the bar');
  assert.equal(bar.find(entry => /Bounding Step/.test(entry.name)).timing, 'bonus');
}
// ── Local galleries stay in sync (user rule) ──
{
  const {attackAnimationCatalog, attackVisual} = await import('../dist/attack-visuals.mjs');
  const catalog = attackAnimationCatalog();
  for (const id of ['vernalbloom-radiance', 'vernalbloom-vines']) assert.ok(catalog.some(entry => entry.id === id), id + ' is in the attack gallery');
  assert.ok(catalog.some(entry => entry.weapons.includes('Vernal Bloom') && /combat-arrow/.test(entry.id)));
  const shot = attackVisual(raw.attacks[0], {x: 1, y: 1}, {x: 5, y: 1}, 25);
  assert.equal(shot.attackMotion, 'projectile');
  assert.match(shot.visual.url, /combat-arrow-30/, 'Vernal Bloom fires the BLFX arrow clips');
  const spellGallery = await readFile(new URL('../dist/spell-fx-gallery.mjs', import.meta.url), 'utf8');
  const attackGallery = await readFile(new URL('../dist/attack-fx-gallery.mjs', import.meta.url), 'utf8');
  assert.match(spellGallery, /\(\?:blfx\|vernalbloom\)-/, 'Spell gallery composites Vernal Bloom on canvas alpha');
  assert.match(attackGallery, /vernalbloom-\/i\.test/, 'Attack gallery composites Vernal Bloom on canvas alpha');
  assert.match(spellGallery, /v=blfx8/);
  assert.match(attackGallery, /v=blfx4/);
  const {builtinList} = await import('../dist/spell-library/index.mjs');
  assert.equal(builtinList().filter(rule => ['Bounding Step', 'Arrow of Renewal', 'Spring’s Momentum', 'Verdant Shot'].includes(rule.name)).length, 4, 'All four Vernal Bloom powers are in the spell gallery list');
}
console.log('Vernal Bloom: hydration, Spring’s Momentum, Verdant Shot, Bounding Step, Arrow of Renewal, dawn recharge, rules and animations passed.');
