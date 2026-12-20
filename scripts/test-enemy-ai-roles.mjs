import assert from 'node:assert/strict';
import {
  applyDamage, currentActor, endInitiative, endTurn, joinInitiative, keyAt, makeActor, newBattle, occupies,
  opportunity, resolveOpportunity, startInitiative, threatensOpportunity,
} from '../dist/combat.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {monsterRechargeActions} from '../dist/encounters.mjs';
import {registerAdventureScene} from '../dist/adventure-library/index.mjs';
import {customZoneTriggers} from '../dist/custom-spells.mjs';
import {drawGrid} from '../dist/grid-view.mjs';
import {scheduleDelayedFireEffect} from '../dist/adventure-effects.mjs';
import {shouldPlayCombatVictory} from '../dist/combat-victory.mjs';
import {
  AI_ROLES, checkMorale, chooseEnemyTile, chooseRechargeAim, classifyEnemyRole, fleeTowardExit, moraleEligible, moraleTrigger,
  parseRecharge, pendingHazardTelegraphs, readyRechargeAbility, rechargeAbilityCells, resolveHazardTelegraphs, rollEnemyRecharges,
  scheduleHazardTelegraph, scoreAoeAim, scoreAoeCells, scoreAoePlacement, scoreEnemyTile, syncRechargeCue, useRechargeAbility,
  visibleHazardTelegraphs,
} from '../dist/enemy-ai-roles.mjs';

const map = {
  module: 'training', key: 'ai-yard', title: 'AI yard',
  cols: 12, rows: 8, size: 70, offsetX: 0, offsetY: 0, width: 840, height: 560,
  regions: [
    {id: 'arena', entry: {name: 'Arena'}, points: [[0, 0], [630, 0], [630, 560], [0, 560]]},
    {id: 'exit', entry: {name: 'Exit'}, points: [[700, 0], [840, 0], [840, 140], [700, 140]]},
  ],
};
const wide = {...map, cols: 30, rows: 8, width: 2100, height: 560, regions: []};
const open = () => ({manual: true, walls: [], doors: []});
const actor = (id, side, x, y, extra = {}) => makeActor({
  id, name: id, side, x, y, hp: 20, maxHp: 20, ac: 14, initiative: 1, speed: 30,
  attacks: [{name: 'Club', bonus: 4, damage: '1d4+2', type: 'bludgeoning', reach: 5}],
  ...extra,
});

// --- Classification ---
assert.equal(classifyEnemyRole(actor('gob', 'hostile', 1, 1, {
  nimbleEscape: true, dex: 16, speed: 30,
  attacks: [
    {name: 'Scimitar', bonus: 4, damage: '1d6+2', type: 'slashing', reach: 5},
    {name: 'Shortbow', bonus: 4, damage: '1d6+2', type: 'piercing', normalRange: 80, longRange: 320},
  ],
})), AI_ROLES.skirmisher);

assert.equal(classifyEnemyRole(actor('mage', 'hostile', 1, 1, {
  hp: 18, maxHp: 18, ac: 12, spells: [{name: 'Fire Bolt'}], spellcasting: true,
  attacks: [{name: 'Fire Bolt', bonus: 5, damage: '1d10', type: 'fire', normalRange: 120, longRange: 120}],
})), AI_ROLES.artillery);

assert.equal(classifyEnemyRole(actor('ogre', 'hostile', 1, 1, {
  hp: 59, maxHp: 59, strength: 19, creatureSize: 'L', swings: 2,
  multiattack: [{name: 'Greatclub'}, {name: 'Greatclub'}],
  attacks: [{name: 'Greatclub', bonus: 6, damage: '2d8+4', type: 'bludgeoning', reach: 5}],
})), AI_ROLES.brute);

assert.equal(classifyEnemyRole(actor('boss', 'hostile', 1, 1, {
  packLeader: true, traits: [{name: 'Leadership'}],
  spells: [{name: 'Cure Wounds'}],
})), AI_ROLES.support);

assert.equal(classifyEnemyRole(actor('forced', 'hostile', 1, 1, {aiRole: 'artillery', nimbleEscape: true})),
  AI_ROLES.artillery, 'Blueprint aiRole overrides auto-detection');

assert.equal(parseRecharge('5-6').min, 5);
assert.equal(parseRecharge(6).min, 6);

// --- Enemy groups spread attacks across reachable opponents ---
{
  const wounded = actor('wounded', 'party', 3, 3, {
    initiative: 20, hp: 40, maxHp: 100, concentration: {name: 'Bless', expires: 600},
  });
  const others = [actor('fighter', 'party', 4, 5, {hp: 100, maxHp: 100}),
    actor('ranger', 'party', 6, 5, {hp: 100, maxHp: 100})];
  const shooters = [1, 2, 3].map(n => actor('shooter-' + n, 'hostile', 7 + n, 2, {
    initiative: 10 - n, swings: 2,
    attacks: [{name: 'Shortbow', bonus: 8, damage: '1d4', type: 'piercing', normalRange: 80}],
  }));
  const battle = {...newBattle(), actors: [wounded, ...others, ...shooters], wallData: open()};
  startInitiative(battle, () => 0.5, null, map);
  for (const hero of [wounded, ...others]) endTurn(battle, () => 0.5, hero);
  runEnemyTurns(battle, map, () => 0.5);
  const attacks = battle.actionEvents.filter(event => event.kind === 'attack');
  assert.deepEqual(attacks.map(event => event.targetActor),
    [wounded.id, wounded.id, others[1].id, others[1].id, others[0].id, others[0].id],
    'Each monster stays with its target through multiattack, then the next monster picks a different hero');
}

for (const aiLegacyApproach of [false, true]) {
  const wounded = actor('front-line', 'party', 4, 2, {initiative: 20, hp: 50, maxHp: 100});
  const other = actor('nearby-hero', 'party', 4, 6, {hp: 100, maxHp: 100});
  const first = actor('first', 'hostile', 3, 2, {initiative: 10, ac: 20});
  const second = actor('second', 'hostile', 7, 3, {initiative: 8, aiLegacyApproach});
  const battle = {...newBattle(), actors: [wounded, other, first, second], wallData: open()};
  startInitiative(battle, () => 0.5, null, map);
  endTurn(battle, () => 0.5, wounded);
  endTurn(battle, () => 0.5, other);
  runEnemyTurns(battle, map, () => 0.5);
  const attacks = battle.actionEvents.filter(event => event.kind === 'attack');
  assert.deepEqual(attacks.map(event => event.targetActor), [wounded.id, other.id],
    'Melee enemies closing distance take reachable paths toward different heroes');
}

{
  const front = actor('front', 'party', 4, 2, {initiative: 20, hp: 60, maxHp: 100});
  const hidden = actor('behind-wall', 'party', 7, 2, {hp: 100, maxHp: 100});
  const first = actor('archer', 'hostile', 1, 2, {initiative: 10,
    attacks: [{name: 'Bow', bonus: 8, damage: '1d4', normalRange: 80}],
  });
  const second = actor('second-archer', 'hostile', 3, 2, {initiative: 8, attacks: first.attacks});
  const battle = {...newBattle(), actors: [front, hidden, first, second],
    wallData: {...open(), walls: [{x1: 6, y1: 0, x2: 6, y2: map.rows}]}};
  startInitiative(battle, () => 0.5, null, map);
  endTurn(battle, () => 0.5, front);
  endTurn(battle, () => 0.5, hidden);
  runEnemyTurns(battle, map, () => 0.5);
  const targets = () => battle.actionEvents.filter(event => event.kind === 'attack').map(event => event.targetActor);
  assert.deepEqual(targets(), [front.id, front.id], 'Both enemies can attack the only reachable hero');

  battle.wallData = open();
  assert.equal(battle.round, 2);
  endTurn(battle, () => 0.5, front);
  endTurn(battle, () => 0.5, hidden);
  runEnemyTurns(battle, map, () => 0.5);
  assert.deepEqual(targets(), [front.id, front.id, hidden.id, front.id],
    'A new round starts with the hero the enemies have left alone, and they still split up');
}

// --- Skirmisher cover-seeking ---
{
  const hero = actor('hero', 'party', 1, 3, {initiative: 20, hp: 40, maxHp: 40});
  const goblin = actor('goblin', 'hostile', 8, 3, {
    initiative: 10, nimbleEscape: true, dex: 16, speed: 30, packTactics: true,
    attacks: [
      {name: 'Scimitar', bonus: 4, damage: '1d6+2', type: 'slashing', reach: 5},
      {name: 'Shortbow', bonus: 4, damage: '1d6+2', type: 'piercing', normalRange: 80, longRange: 320},
    ],
  });
  // Large ally provides soft cover toward the northern firing lane.
  const blocker = actor('blocker', 'party', 4, 2, {creatureSize: 'L', hp: 40, maxHp: 40});
  const battle = {...newBattle(), actors: [hero, goblin, blocker], wallData: open(), terrain: {}};
  const weapons = goblin.attacks;
  const openTile = scoreEnemyTile(battle, map, goblin, {x: 7, y: 5, cost: 5}, [hero], weapons, AI_ROLES.skirmisher);
  const coverTile = scoreEnemyTile(battle, map, goblin, {x: 7, y: 2, cost: 5}, [hero], weapons, AI_ROLES.skirmisher);
  assert.ok(coverTile > openTile, 'Skirmisher prefers the tile with more cover from the party');
  const choice = chooseEnemyTile(battle, map, goblin, [hero], weapons, {role: AI_ROLES.skirmisher, allowDash: true});
  assert.ok(choice, 'Skirmisher finds a scored destination');
}

// --- Caster AoE ally-avoidance + concentration protection ---
{
  const caster = actor('caster', 'hostile', 4, 3, {
    initiative: 15, hp: 8, maxHp: 22, ac: 12, concentration: {name: 'Bless', expires: 60},
    spellcasting: true, spells: [{name: 'Fireball'}],
    attacks: [{name: 'Fire Bolt', bonus: 5, damage: '1d10', type: 'fire', normalRange: 120, longRange: 120}],
  });
  const ally = actor('ally', 'hostile', 5, 3, {initiative: 5});
  const pc1 = actor('pc1', 'party', 4, 5, {initiative: 20, hp: 30, maxHp: 30});
  const pc2 = actor('pc2', 'party', 5, 5, {initiative: 18, hp: 30, maxHp: 30});
  const battle = {...newBattle(), actors: [caster, ally, pc1, pc2], wallData: open(), terrain: {}};
  const aim = scoreAoePlacement(battle, map, caster, 10, {side: 'hostile'});
  assert.ok(aim.pcs >= 1, 'AoE finds party members');
  assert.ok(aim.score === 2 * aim.pcs - 3 * aim.allies);
  // A blast centered on the ally cluster should score worse than one on the PCs.
  const onAlly = scoreAoeAim(battle, {x: 5, y: 3}, 5, {side: 'hostile'});
  const onParty = scoreAoeAim(battle, {x: 4, y: 5}, 5, {side: 'hostile'});
  assert.ok(onParty.score > onAlly.score, 'Caster AoE prefers party clusters over ally clusters');

  const near = scoreEnemyTile(battle, map, caster, {x: 4, y: 4, cost: 5}, [pc1, pc2], caster.attacks, AI_ROLES.artillery);
  const far = scoreEnemyTile(battle, map, caster, {x: 1, y: 1, cost: 25}, [pc1, pc2], caster.attacks, AI_ROLES.artillery);
  assert.ok(far > near, 'Injured concentrating caster prefers distance');
}

// --- Brute chokepoint holding ---
{
  const brute = actor('brute', 'hostile', 3, 3, {
    initiative: 8, hp: 60, maxHp: 60, strength: 18, creatureSize: 'L', swings: 2,
    attacks: [{name: 'Greatclub', bonus: 6, damage: '2d8+4', type: 'bludgeoning', reach: 5}],
  });
  const wizard = actor('wizard', 'party', 3, 4, {
    initiative: 20, hp: 18, maxHp: 18, ac: 12, concentration: {name: 'Shield', expires: 12},
    spells: [{name: 'Magic Missile'}],
  });
  const battle = {...newBattle(), actors: [brute, wizard], wallData: open(), terrain: {
    [keyAt(2, 2)]: 'wall', [keyAt(2, 3)]: 'wall', [keyAt(2, 4)]: 'wall',
    [keyAt(4, 2)]: 'wall', [keyAt(4, 3)]: 'wall', [keyAt(4, 4)]: 'wall',
  }};
  const choke = scoreEnemyTile(battle, map, brute, {x: 3, y: 3, cost: 0}, [wizard], brute.attacks, AI_ROLES.brute);
  const openFloor = scoreEnemyTile(battle, map, brute, {x: 8, y: 6, cost: 40}, [wizard], brute.attacks, AI_ROLES.brute);
  assert.ok(choke > openFloor, 'Brute prefers the chokepoint beside the squishy caster');
}

// --- Persistent-zone avoidance ---
{
  const skirm = actor('skirm', 'hostile', 2, 2, {nimbleEscape: true, dex: 16});
  const hero = actor('target', 'party', 6, 2);
  const battle = {...newBattle(), actors: [skirm, hero], wallData: open(), terrain: {},
    spellZones: [{id: 'moon', name: 'Moonbeam', cells: [keyAt(3, 2), keyAt(4, 2)], difficult: true}]};
  const inBeam = scoreEnemyTile(battle, map, skirm, {x: 3, y: 2, cost: 5}, [hero], skirm.attacks, AI_ROLES.skirmisher);
  const clear = scoreEnemyTile(battle, map, skirm, {x: 2, y: 3, cost: 5}, [hero], skirm.attacks, AI_ROLES.skirmisher);
  assert.ok(clear > inBeam, 'Hostiles avoid ending in Moonbeam / persistent zones');
}

// --- Morale triggers ---
{
  const leader = actor('leader', 'hostile', 1, 1, {packLeader: true, aiMoraleGroup: 'band', intelligence: 10});
  const grunt = actor('grunt', 'hostile', 2, 1, {aiMoraleGroup: 'band', intelligence: 8, hp: 4, maxHp: 12});
  const hero = actor('pc', 'party', 5, 5, {initiative: 20});
  const battle = {...newBattle(), actors: [leader, grunt, hero], wallData: open(), terrain: {}};
  assert.equal(moraleEligible(grunt, battle), true);
  assert.equal(moraleEligible(actor('skel', 'hostile', 0, 0, {
    creatureType: 'undead', mindless: true, intelligence: 3,
  }), battle), false);
  assert.equal(moraleEligible(actor('wight', 'hostile', 0, 0, {
    creatureType: 'undead', intelligence: 10,
  }), battle), true, 'Intelligent undead can test morale');
  assert.equal(moraleTrigger(battle, grunt), null);
  leader.hp = 0; leader.dead = true; leader.side = 'hostile';
  assert.equal(moraleTrigger(battle, grunt), 'leader');
  grunt.moraleResolved = false;
  const broke = checkMorale(battle, map, grunt, () => 0.01);
  assert.ok(broke?.outcome === 'surrender' || broke?.outcome === 'flee', 'Failed morale breaks the hostile');
  assert.ok(grunt.surrendered || grunt.fleeing, 'Morale outcome mutates the actor');
}

// Half-group bloodied path
{
  const a = actor('a', 'hostile', 1, 1, {aiMoraleGroup: 'pack', intelligence: 10, hp: 2, maxHp: 10});
  const b = actor('b', 'hostile', 2, 1, {aiMoraleGroup: 'pack', intelligence: 10, hp: 0, maxHp: 10, dead: true});
  const c = actor('c', 'hostile', 3, 1, {aiMoraleGroup: 'pack', intelligence: 10, hp: 0, maxHp: 10, dead: true});
  const battle = {...newBattle(), actors: [a, b, c], wallData: open()};
  assert.equal(moraleTrigger(battle, a), 'bloodied');
}

// --- Recharge on the correct turn ---
{
  const dragon = actor('dragon', 'hostile', 4, 3, {
    initiative: 12, hp: 50, maxHp: 50,
    rechargeActions: [{name: 'Fire Breath', recharge: '5-6', ready: false, radius: 15, damage: '2d6', type: 'fire'}],
    attacks: [{name: 'Bite', bonus: 6, damage: '1d10+4', type: 'piercing', reach: 5}],
  });
  const pc = actor('meal', 'party', 4, 5, {initiative: 20, hp: 40, maxHp: 40});
  const battle = {...newBattle(), actors: [dragon, pc], wallData: open(), terrain: {}};
  startInitiative(battle, () => 0.5, null, map);
  // Force the dragon's turn.
  while (currentActor(battle) !== dragon) endTurn(battle, () => 0.5, currentActor(battle));
  assert.equal(currentActor(battle), dragon);
  const recovered = rollEnemyRecharges(battle, dragon, () => 0.9); // high roll → 6
  assert.equal(recovered.length, 1);
  assert.equal(dragon.rechargeActions[0].ready, true);
  syncRechargeCue(dragon);
  assert.deepEqual(dragon.rechargeReady, ['Fire Breath']);
  const used = useRechargeAbility(battle, map, dragon, [pc], () => 0.5);
  assert.ok(used?.ability?.name === 'Fire Breath');
  assert.equal(dragon.rechargeActions[0].ready, false);
  assert.ok(pc.hp < 40, 'Recharge breath deals damage on the dragon’s turn');
}

// --- Recharge parsing + saving throws ---
{
  const [breath] = monsterRechargeActions([{
    name: 'Fire Breath {@recharge 5}',
    entries: ['{@actSave dex} {@dc 15}, each creature in a 30-foot cone. ' +
      '{@actSaveFail} 14 ({@damage 4d6}) fire damage. {@actSaveSuccess} Half damage.'],
  }]);
  assert.equal(breath.recharge, '5-6');
  assert.equal(breath.damage, '4d6');
  assert.equal(breath.save, 'dex');
  assert.equal(breath.dc, 15);
  assert.equal(breath.half, true);
  assert.equal(breath.radius, 30);
  const [noHalf]=monsterRechargeActions([{
    name:'Breath {@recharge 5}',
    entries:['{@actSave dex} {@dc 15}, each creature in a 30-foot cone. '+
      '{@actSaveFail} 14 ({@damage 4d6}) fire damage. {@actSaveSuccess} No damage.'],
  }]);
  assert.equal(noHalf.half,undefined,'The save-success tag alone does not imply half damage');
  const [tagged] = monsterRechargeActions([{
    name: 'Acid Breath {@recharge 5}',
    entries: ['Each creature in a 60-foot {@variantrule Cone [Area of Effect]|XPHB|Cone} makes a {@actSave dex} {@dc 15} save.'],
  }]);
  assert.equal(tagged.radius, 60, 'Parses 5etools variant-rule cone tags');
  const [legacyBreath] = monsterRechargeActions([{
    name: 'Fire Breath (Recharge 5–6)',
    entries: ['Each creature in a 60-foot cone must make a {@dc 21} Dexterity saving throw, taking ' +
      '63 ({@damage 18d6}) fire damage on a failed save, or half as much damage on a successful one.'],
  }]);
  assert.equal(legacyBreath.save, 'dex');
  assert.equal(legacyBreath.dc, 21);
  assert.equal(legacyBreath.half, true);
  assert.equal(legacyBreath.recharge, '5-6');
  const [roar] = monsterRechargeActions([{
    name: 'Frightful Presence {@recharge 5}',
    entries: ['Each creature of the dragon’s choice within 120 feet must succeed on a DC 15 Wisdom saving throw.'],
  }]);
  assert.equal(readyRechargeAbility(actor('roarer', 'hostile', 1, 1, {
    rechargeActions: [roar], attacks: [],
  })), null, 'Unsupported passive recharge abilities do not consume the turn');

  const makeSavingDragon = () => actor('saving-dragon', 'hostile', 4, 3, {
    rechargeActions: [{name: 'Acid Spray', ready: true, radius: 15, damage: 20, type: 'acid',
      save: 'dex', dc: 15, half: true}],
    attacks: [],
  });
  const openTarget = () => actor('saved-pc', 'party', 4, 5, {initiative: 20, hp: 40, maxHp: 40});
  const savedBattle = {...newBattle(), actors: [makeSavingDragon(), openTarget()], wallData: open(), terrain: {}};
  const dragonA = savedBattle.actors[0], targetA = savedBattle.actors[1];
  useRechargeAbility(savedBattle, map, dragonA, [targetA], () => 0.90);
  assert.equal(targetA.hp, 30, 'Successful save halves recharge damage');

  const criticalBattle = {...newBattle(), actors: [makeSavingDragon(), openTarget()], wallData: open(), terrain: {}};
  const [criticalDragon, criticalTarget] = criticalBattle.actors;
  useRechargeAbility(criticalBattle, map, criticalDragon, [criticalTarget], () => 0.99);
  assert.equal(criticalTarget.hp, 40, 'A natural 20 negates monster recharge damage');

  const failedBattle = {...newBattle(), actors: [makeSavingDragon(), openTarget()], wallData: open(), terrain: {}};
  const dragonB = failedBattle.actors[0], targetB = failedBattle.actors[1];
  useRechargeAbility(failedBattle, map, dragonB, [targetB], () => 0.0);
  assert.equal(targetB.hp, 20, 'Failed save takes full recharge damage');

  const evasion = {edition:'2014', traits:['Evasion']};
  const dragonC = makeSavingDragon();
  const dodges = {...openTarget(),id:'dodges',classRules:evasion,saves:{dex:20}};
  const clips = {...openTarget(),id:'clips',x:5,classRules:evasion};
  const evasionBattle = {...newBattle(),actors:[dragonC,dodges,clips],wallData:open()};
  useRechargeAbility(evasionBattle,map,dragonC,[dodges,clips],()=>.05);
  assert.deepEqual([dodges.hp,clips.hp],[40,30],'Evasion negates a successful save and halves a failed save against monster breath');
}

// --- Cone geometry, range, walls, and save semantics ---
{
  const [cone] = monsterRechargeActions([{
    name: 'Fire Breath {@recharge 5}',
    entries: ['The dragon exhales fire in a 60-foot cone. Each creature in that area must make a ' +
      'DC 21 Dexterity saving throw, taking 63 ({@damage 18d6}) fire damage on a failed save, or half ' +
      'as much damage on a successful one.'],
  }]);
  assert.equal(cone.shape, 'cone');
  assert.equal(cone.length, 60);
  assert.equal(cone.radius, 60);
  assert.equal(cone.range, undefined);

  const dragon = actor('dragon', 'hostile', 1, 4, {rechargeActions: [{...cone, ready: true}], attacks: []});
  const near = actor('near', 'party', 5, 4, {initiative: 20, hp: 40, maxHp: 40});
  const far = actor('far', 'party', 24, 4, {initiative: 18, hp: 40, maxHp: 40});
  const battle = {...newBattle(), actors: [dragon, near, far], wallData: open(), terrain: {}};
  const aim = chooseRechargeAim(battle, wide, dragon, [near, far], cone);
  assert.ok(aim, 'Cone finds a direction with party targets');
  const cells = rechargeAbilityCells(battle, wide, dragon, aim, cone);
  assert.ok(cells.has(keyAt(near.x, near.y)), 'Cone covers the nearby target');
  assert.equal(cells.has(keyAt(far.x, far.y)), false, 'A 60-foot cone cannot reach a 115-foot target');
  useRechargeAbility(battle, wide, dragon, [near, far], () => 0.5);
  assert.equal(far.hp, 40, 'Distant target is outside the cone');

  const wallBattle = {...newBattle(), actors: [
    actor('wall-dragon', 'hostile', 1, 4, {rechargeActions: [{...cone, ready: true}], attacks: []}),
    actor('behind-wall', 'party', 7, 4, {initiative: 20, hp: 40, maxHp: 40}),
  ], wallData: open(), terrain: {[keyAt(4, 4)]: 'wall'}};
  const blocked = rechargeAbilityCells(wallBattle, wide, wallBattle.actors[0], {x: 7, y: 4}, cone);
  assert.equal(blocked.has(keyAt(7, 4)), false, 'Walls clip a breath cone');

  const poison = {...cone, name: 'Poison Breath', ready: true, shape: 'cone', length: 30, radius: 30,
    damage: 20, type: 'poison', save: 'con', dc: 15, half: false};
  const savingDragon = actor('poison-dragon', 'hostile', 1, 4, {rechargeActions: [poison], attacks: []});
  const savedPc = actor('saved-pc', 'party', 5, 4, {initiative: 20, hp: 40, maxHp: 40});
  const saveBattle = {...newBattle(), actors: [savingDragon, savedPc], wallData: open(), terrain: {}};
  useRechargeAbility(saveBattle, wide, savingDragon, [savedPc], () => 0.99);
  assert.equal(savedPc.hp, 40, 'A successful save avoids damage when the stat block has no half-on-save clause');

  const [burst] = monsterRechargeActions([{
    name: 'Flame Burst {@recharge 5}',
    entries: ['The dragon creates a 20-foot-radius sphere of fire at a point it can see within 120 feet. ' +
      'Each creature in that area must make a DC 15 Dexterity saving throw, taking 21 ({@damage 6d6}) fire damage.'],
  }]);
  assert.equal(burst.shape, 'radius');
  assert.equal(burst.radius, 20);
  assert.equal(burst.range, 120);
}

// --- Interrupted turns cannot reroll recharge ---
{
  const dragon = actor('recharging', 'hostile', 4, 4, {
    rechargeActions: [{name: 'Fire Breath', recharge: '5-6', ready: false, radius: 15, damage: '2d6', type: 'fire'}],
    attacks: [],
  });
  const battle = {...newBattle(), actors: [dragon], wallData: open(), terrain: {}, round: 3, turn: 2};
  assert.deepEqual(rollEnemyRecharges(battle, dragon, () => 0), []);
  assert.equal(dragon.rechargeActions[0].ready, false);
  assert.deepEqual(rollEnemyRecharges(battle, dragon, () => 0.99), [],
    'Resuming the same initiative slot after a reaction cannot reroll recharge');
  assert.equal(dragon.rechargeActions[0].ready, false);
  battle.round = 4;
  assert.equal(rollEnemyRecharges(battle, dragon, () => 0.99).length, 1, 'The next round rolls again');
}

// --- Melee pursuit when no reachable tile can strike yet ---
{
  const brute = actor('pursuer', 'hostile', 1, 4, {
    initiative: 5, hp: 60, maxHp: 60, strength: 18, creatureSize: 'L', swings: 2,
    attacks: [{name: 'Greatclub', bonus: 6, damage: '2d8+4', type: 'bludgeoning', reach: 5}],
  });
  const runner = actor('runner', 'party', 24, 4, {initiative: 20, hp: 30, maxHp: 30});
  const battle = {...newBattle(), actors: [brute, runner], wallData: open(), terrain: {}};
  const stay = scoreEnemyTile(battle, wide, brute, brute, [runner], brute.attacks, AI_ROLES.brute);
  const close = scoreEnemyTile(battle, wide, brute, {x: 8, y: 4, cost: 35}, [runner], brute.attacks, AI_ROLES.brute);
  assert.ok(close > stay, 'Closing distance scores above standing still before reaching reach');
  const choice = chooseEnemyTile(battle, wide, brute, [runner], brute.attacks, {role: AI_ROLES.brute, allowDash: true});
  assert.ok(choice && choice.x > brute.x && choice.cost > 0, 'Brute pursues instead of Dodging in place');
}

// --- Cover scoring uses the enemy's cover, not the target's ---
{
  const monster = actor('cover-shooter', 'hostile', 1, 3, {
    hp: 40, maxHp: 40,
    attacks: [{name: 'Longbow', bonus: 5, damage: '1d8+3', type: 'piercing', normalRange: 150, longRange: 600}],
  });
  const pc = actor('cover-pc', 'party', 9, 5, {hp: 40, maxHp: 40});
  const openBattle = {...newBattle(), actors: [monster, pc], wallData: open(), terrain: {}};
  const shield = actor('cover-shield', 'party', 6, 5, {hp: 40, maxHp: 40});
  const coveredBattle = {...newBattle(), actors: [monster, pc, shield], wallData: open(), terrain: {}};
  const openScore = scoreEnemyTile(openBattle, wide, monster, {x: 1, y: 3, cost: 0}, [pc], monster.attacks, AI_ROLES.artillery);
  const coveredScore = scoreEnemyTile(coveredBattle, wide, monster, {x: 1, y: 3, cost: 0}, [pc], monster.attacks, AI_ROLES.artillery);
  assert.ok(coveredScore < openScore, 'A target behind half cover must not improve the enemy safety score');
}

// --- Reaching an exit ends an escape even without an alarm ---
{
  const hero = actor('hero', 'party', 1, 1, {initiative: 20});
  const runner = actor('runner', 'hostile', 10, 0, {initiative: 5, hp: 10, maxHp: 10});
  const battle = {...newBattle(), actors: [hero, runner], wallData: open(), terrain: {}};
  runner.fleeing = true;
  runner.alarmOnExit = false;
  assert.equal(fleeTowardExit(battle, wide, runner), true);
  assert.equal(runner.escaped, true, 'A fleeing creature on an exit still leaves the fight');
  assert.equal(runner.fleeing, false);
  assert.equal(battle.flags?.alarm_raised, undefined, 'alarmOnExit false suppresses the alarm flag');
  assert.equal(shouldPlayCombatVictory(1, battle), true, 'Only escaped hostiles counts as a cleared encounter');
}

// --- Hazard resolution respects party scope and floors ---
{
  const legacy = actor('legacy', 'party', 3, 3, {initiative: 20, hp: 30, maxHp: 30});
  const rival = actor('rival', 'party', 3, 3, {initiative: 19, hp: 30, maxHp: 30, partyId: 'party-2'});
  const upstairs = actor('upstairs', 'party', 3, 3, {initiative: 18, hp: 30, maxHp: 30, partyId: 'party-2', sceneKey: 'cellar'});
  const foe = actor('foe', 'hostile', 3, 3, {initiative: 5, hp: 30, maxHp: 30});
  const battle = {...newBattle(), actors: [legacy, rival, upstairs, foe], wallData: open(), terrain: {}};
  scheduleHazardTelegraph(battle, {
    id: 'party-burst', name: 'Party Burst', cells: [keyAt(3, 3)], resolveRound: 1, resolveTurn: 0,
    damage: 10, type: 'fire', sceneKey: map.key, partyId: 'party-2',
  });
  resolveHazardTelegraphs(battle, map, () => 0.5, {round: 1, turn: 0});
  assert.equal(legacy.hp, 30, 'Legacy PCs belong to party-1 and stay out of a party-2 hazard');
  assert.equal(rival.hp, 20, 'The owning party is hit');
  assert.equal(upstairs.hp, 30, 'Creatures on another floor are not hit');
  assert.equal(foe.hp, 20, 'Hostiles on the scene are hit');
}

// --- Authored delayed hazards have a production scheduler ---
{
  const ritualist = actor('ritualist', 'hostile', 4, 4, {initiative: 10});
  const battle = {...newBattle(), actors: [ritualist], wallData: open(), terrain: {}, round: 2, turn: 1};
  const entry = scheduleDelayedFireEffect(battle, map, {
    name: 'Ritual Burst', dc: 13, delay: 2,
    zone: {radius: 10, duration: 6, effects: [{save: 'dex', damage: [{formula: '2d6', type: 'fire'}]}]},
  }, ritualist, {partyId: 'party-1'});
  assert.equal(entry.resolveRound, 4);
  assert.equal(entry.partyId, 'party-1');
  assert.ok(entry.cells.includes(keyAt(4, 4)), 'Telegraph footprint covers the radius');
  assert.equal(battle.hazardTelegraphs.length, 1);
}

// --- Surrendered / escaped creatures release the initiative cursor ---
{
  const hero = actor('hero', 'party', 1, 1, {initiative: 20});
  const surrendered = actor('surrendered', 'hostile', 3, 1, {initiative: 10});
  const remaining = actor('remaining', 'hostile', 5, 1, {initiative: 5});
  const battle = {...newBattle(), actors: [hero, surrendered, remaining], wallData: open(), terrain: {}};
  startInitiative(battle, () => 0.5, null, map);
  assert.equal(currentActor(battle), hero);
  surrendered.side = 'neutral';
  surrendered.surrendered = true;
  endTurn(battle, () => 0.5, hero);
  assert.equal(currentActor(battle), remaining, 'Neutral surrender skips its initiative slot');

  remaining.escaped = true;
  endTurn(battle, () => 0.5, remaining);
  assert.equal(currentActor(battle), hero, 'Escaped hostiles are skipped on round wrap');
  assert.equal(battle.round, 2);
}

// --- Authored hazard resolves on scheduled initiative count ---
{
  const hero = actor('victim', 'party', 3, 3, {initiative: 20, hp: 30, maxHp: 30});
  const foe = actor('cultist', 'hostile', 8, 6, {initiative: 5, hp: 10, maxHp: 10});
  const battle = {...newBattle(), actors: [hero, foe], wallData: open(), terrain: {}};
  startInitiative(battle, () => 0.5, null, map);
  assert.equal(battle.round, 1);
  scheduleHazardTelegraph(battle, {
    id: 'ritual-burst', name: 'Ritual Burst', cells: [keyAt(3, 3), keyAt(3, 4)],
    resolveRound: 2, resolveTurn: 0, damage: '3d6', type: 'fire', sceneKey: map.key, partyId: 'party-1',
    combatId: battle.combatId,
  });
  assert.equal(pendingHazardTelegraphs(battle, {round: 1, turn: 0}).length, 0);
  assert.equal(visibleHazardTelegraphs(battle, {sceneKey: map.key}).length, 0,'Unscoped viewers cannot see party hazards');
  assert.equal(visibleHazardTelegraphs(battle, {sceneKey: map.key, partyId: 'party-1'}).length, 1);
  assert.equal(visibleHazardTelegraphs(battle, {sceneKey: map.key, partyId: 'party-2'}).length, 0,
    'Lair telegraphs stay inside the owning party scope');
  assert.equal(resolveHazardTelegraphs(battle, map, () => 0.5, {round: 1, turn: 0}).length, 0);
  // Advance to round 2.
  while (battle.round < 2) endTurn(battle, () => 0.5, currentActor(battle));
  const erupted = resolveHazardTelegraphs(battle, map, () => 0.5, {round: battle.round, turn: battle.turn});
  assert.equal(erupted.length, 1);
  assert.ok(hero.hp < 30, 'Scheduled lair hazard damages creatures in its footprint');
  assert.equal((battle.hazardTelegraphs ?? []).length, 0);
}

// --- Full turn smoke: role-aware movement still ends the hostile turn cleanly ---
{
  const hero = actor('rowan', 'party', 2, 2, {
    initiative: 20, hp: 40, maxHp: 40,
    attacks: [{name: 'Longsword', bonus: 5, damage: '1d8+3', type: 'slashing', reach: 5}],
  });
  const guard = actor('guard', 'hostile', 6, 2, {
    initiative: 5, hp: 11, maxHp: 11, ac: 13,
    attacks: [{name: 'Spear', bonus: 3, damage: '1d6+1', type: 'piercing', reach: 5}],
  });
  const battle = {...newBattle(), actors: [hero, guard], wallData: open(), terrain: {}};
  startInitiative(battle, () => 0.5, null, map);
  endTurn(battle, () => 0.5, hero);
  assert.equal(currentActor(battle), guard);
  const note = runEnemyTurns(battle, map, () => 0.5);
  assert.ok(typeof note === 'string');
  assert.notEqual(currentActor(battle)?.side, 'hostile');
}


// Use the same 5etools line markup as the 2024 Adult Black Dragon.
{
  const [acid]=monsterRechargeActions([{
    name:'Acid Breath {@recharge 5}',
    entries:['{@actSave dex} {@dc 18}, each creature in a 60-foot-long, 5-foot-wide '+
      '{@variantrule Line [Area of Effect]|XPHB|Line}. {@actSaveFail} 54 ({@damage 12d8}) Acid damage. '+
      '{@actSaveSuccess} Half damage.'],
  }]);
  assert.deepEqual([acid.shape,acid.length,acid.width],['line',60,5]);
  const dragon=actor('black-dragon','hostile',2,3,{rechargeActions:[acid]});
  const inLine=actor('in-line','party',11,3,{hp:100,maxHp:100,saves:{dex:-20}});
  const beyondLine=actor('beyond','party',15,3,{hp:100,maxHp:100,saves:{dex:-20}});
  const battle={...newBattle(),actors:[dragon,inLine,beyondLine],wallData:open()};
  assert.ok(useRechargeAbility(battle,wide,dragon,[inLine,beyondLine],()=>0.5));
  assert.equal(inLine.hp,40,'An imported 2024 line reaches a target 45 feet away');
  assert.equal(beyondLine.hp,100,'The same line stops at 60 feet');
}

// A placed effect has two distinct lines of effect and cannot use an illegal centre.
{
  const caster=actor('caster','hostile',1,1);
  const target=actor('target','party',5,5);
  const center={x:5,y:1};
  const burst={shape:'radius',range:30,radius:20,damage:10,ready:true};
  const battle={...newBattle(),actors:[caster,target],wallData:{...open(),walls:[{x1:3,y1:2,x2:3,y2:6}]}};
  assert.ok(rechargeAbilityCells(battle,wide,caster,center,burst).has(keyAt(5,5)),
    'A placed burst reaches around a wall when its centre has a clear path to the target');
  assert.equal(rechargeAbilityCells(battle,wide,caster,{x:22,y:1},burst).size,0);
  battle.terrain[keyAt(5,1)]='wall';
  assert.equal(rechargeAbilityCells(battle,wide,caster,center,burst).size,0);
  caster.rechargeActions=[{...burst,aim:{x:22,y:1,cells:new Set([keyAt(5,5)])}}];
  assert.equal(useRechargeAbility(battle,wide,caster,[target],()=>0.5),null);
  assert.equal(caster.rechargeActions[0].ready,true,'An invalid authored aim cannot spend the recharge');
}

// Damage follows the actual footprint, and a high save modifier cannot override automatic failure.
{
  const caster=actor('dragon','hostile',1,4,{rechargeActions:[{
    name:'Fire Breath',ready:true,shape:'cone',length:30,aim:{x:7,y:4},damage:10,save:'dex',dc:14,
  }]});
  const stunned=actor('stunned','party',4,4,{saves:{dex:30},conditions:[{name:'Stunned',expires:60}]});
  const ally=actor('ally','hostile',3,4);
  const hero=actor('hero','party',5,5,{saves:{dex:30}});
  const upper=actor('upstairs','party',4,4,{sceneKey:'elsewhere'});
  const battle={...newBattle(),actors:[caster,stunned,ally,hero,upper],wallData:open()};
  assert.deepEqual(scoreAoeCells(battle,new Set([keyAt(3,4),keyAt(4,4)]),{ignore:caster.id}),
    {pcs:2,allies:1,score:1});
  assert.ok(useRechargeAbility(battle,wide,caster,[stunned,hero],()=>0.5));
  assert.equal(stunned.hp,10,'A stunned PC automatically fails the Dexterity save');
  assert.equal(hero.hp,20,'A successful save with no half damage avoids all damage');
  assert.equal(ally.hp,10,'A creature caught inside the same cone is hit');
  assert.equal(upper.hp,20,'The same grid position on another floor is unaffected');
}

// Advance a turn whose only route to the target initially leads away from it.
{
  const maze={...wide,cols:40,rows:26,width:2800,height:1820};
  const enemy=actor('detour','hostile',9,13,{aiRole:'brute'});
  const hero=actor('hero','party',24,13);
  const battle={...newBattle(),round:1,order:[enemy.id,hero.id],actors:[enemy,hero],wallData:open()};
  for (let x=2;x<=10;x++) {
    battle.terrain[keyAt(x,12)]='wall';
    battle.terrain[keyAt(x,14)]='wall';
  }
  battle.terrain[keyAt(10,13)]='wall';
  runEnemyTurns(battle,maze,()=>0.5);
  assert.ok(enemy.x<9,'The brute rounds the wall even though the legal route initially leads away');
  assert.equal(currentActor(battle),hero);
}

// A creature that did not originate from a placed room must still leave its current room.
{
  const runner=actor('room-runner','hostile',4,4,{fleeing:true,alarmOnExit:false,speed:5});
  const hero=actor('hero','party',2,6);
  const battle={...newBattle(),round:1,order:[runner.id,hero.id],actors:[runner,hero],wallData:open()};
  runEnemyTurns(battle,map,()=>0.5);
  assert.equal(runner.escaped,undefined,'Starting inside an ordinary room does not count as reaching an exit');
  assert.equal(runner.fleeFromRegion,'arena');
  assert.ok(runner.x!==4 || runner.y!==4);
}

// Distant exits and opportunity interruptions use the same live movement path.
{
  const yard={...map,cols:50,rows:50,width:3500,height:3500,regions:[]};
  const hero=actor('hero','party',17,17);
  const runner=actor('long-flight','hostile',25,25,{fleeing:true,alarmOnExit:false});
  const battle={...newBattle(),round:1,order:[runner.id,hero.id],actors:[runner,hero],wallData:open()};
  runEnemyTurns(battle,yard,()=>0.5);
  assert.ok(runner.x!==25 || runner.y!==25,'A distant exit still causes progress on the first turn');
  assert.equal(runner.escaped,undefined);
  for (let round=0;round<5 && !runner.escaped;round++) {
    endTurn(battle,()=>0.5,hero);
    runEnemyTurns(battle,yard,()=>0.5);
    if (opportunity(battle)) {
      resolveOpportunity(battle,null,()=>0.5,yard);
      runEnemyTurns(battle,yard,()=>0.5);
    }
  }
  assert.equal(runner.escaped,true);
  assert.equal(battle.flags?.alarm_raised,undefined);
  assert.equal(occupies(runner),false,'Previously saved escape coordinates do not block the board');
  const dx=runner.x===yard.cols-1 ? -1 : 1;
  const from={x:runner.x+dx,y:runner.y};
  assert.equal(threatensOpportunity(battle,hero,runner,from,{x:from.x+dx,y:from.y},yard),false);
  endInitiative(battle);
  const guard=actor('new-guard','hostile',6,6);
  battle.actors.push(guard);
  startInitiative(battle,()=>0.5,null,yard);
  joinInitiative(battle,runner,()=>0.5);
  assert.ok(!battle.order.includes(runner.id),'An escaped enemy cannot roll or join fresh initiative');
}

{
  const hero=actor('hero','party',2,4,{initiative:0});
  const monster=actor('recharger','hostile',1,4,{fleeing:true,alarmOnExit:false,initiative:20,
    rechargeActions:[{name:'Breath',recharge:'5-6',ready:false,damage:10}]});
  const battle={...newBattle(),actors:[monster,hero],wallData:open()};
  startInitiative(battle,()=>0.5,null,wide);
  runEnemyTurns(battle,wide,()=>0.15);
  assert.ok(opportunity(battle),'A player opportunity attack interrupts the hostile turn');
  resolveOpportunity(battle,null,()=>0.5,wide);
  runEnemyTurns(battle,wide,()=>0.99);
  assert.equal(battle.log.filter(line=>line.includes('rolls recharge')).length,1);
  assert.equal(monster.escaped,true);
  assert.equal(monster.rechargeActions[0].ready,false);
  endInitiative(battle);
  // In a later encounter the same creature is encountered again at the same slot.
  monster.escaped=false;
  monster.fleeing=false;
  startInitiative(battle,()=>0.5,null,wide);
  assert.equal(currentActor(battle),monster);
  assert.equal(rollEnemyRecharges(battle,monster,()=>0.99).length,1);
  battle.turn++;
  monster.rechargeActions[0].ready=false;
  assert.equal(rollEnemyRecharges(battle,monster,()=>0.99).length,0,'Moving the initiative index does not grant a reroll');
}

// Schedule through the real Adventure Engine trigger, then exercise both outcomes and the zone.
{
  const trial={...map,module:'monster-ai-review',key:'delayed-hazard'};
  registerAdventureScene({version:1,module:trial.module,scene:trial.key,props:[],triggers:[{
    id:'ritual',once:true,scope:'party',when:{event:'onRoundStart',round:1},do:[{
      type:'fireEffect',name:'Ritual Burst',delay:1,dc:12,
      effects:[{save:'dex',onSave:'none',damage:[{formula:'5',type:'fire'},{formula:'4',type:'cold'}]}],
      zone:{radius:10,duration:12,effects:[{trigger:'start',damage:[{formula:'2',type:'fire'}]}]},
    }],
  }]});
  const saved=actor('strong-save','party',5,5,{initiative:20,saves:{dex:30}});
  const failed=actor('failed-save','party',6,5,{initiative:19,saves:{dex:-30},resist:['cold']});
  const rival=actor('rival-party','party',5,4,{initiative:18,partyId:'party-2',saves:{dex:-30}});
  const foe=actor('ritualist','hostile',10,6,{initiative:0});
  const battle={...newBattle(),actors:[saved,failed,rival,foe],wallData:open()};
  startInitiative(battle,()=>0.5,null,trial);
  assert.equal(battle.hazardTelegraphs[0]?.combatId,battle.combatId);
  assert.equal(pendingHazardTelegraphs(battle).length,0);
  const first=battle.combatId;
  endInitiative(battle);
  assert.equal(battle.hazardTelegraphs.length,0,'Ending combat removes pending telegraphs');
  delete battle.sceneProps;
  startInitiative(battle,()=>0.5,null,trial);
  assert.notEqual(battle.combatId,first);
  assert.equal(battle.hazardTelegraphs.length,1,'The new encounter owns its own hazard');
  while (battle.round<2) endTurn(battle,()=>0.5,currentActor(battle));
  runEnemyTurns(battle,trial,()=>0.5);
  assert.equal(saved.hp,20,'An authored successful save prevents both damage components');
  assert.equal(failed.hp,13,'Failure takes both damage components using resistance');
  assert.equal(rival.hp,20,'A rival is outside the authored party scope');
  const zone=battle.spellZones.find(entry=>entry.name==='Ritual Burst');
  assert.ok(zone,'The authored environment zone begins at the delayed activation');
  customZoneTriggers(battle,failed,'start',undefined,()=>0.5,{onlyZone:zone});
  customZoneTriggers(battle,rival,'start',undefined,()=>0.5,{onlyZone:zone});
  assert.equal(failed.hp,11,'The new zone runs its authored start-of-turn effect');
  assert.equal(rival.hp,20,'The ongoing zone inherits the party scope');
}

// Reinforcements can change the index of the scheduled initiative slot.
{
  const hero=actor('hero','party',3,3,{initiative:20});
  const foe=actor('foe','hostile',9,3,{initiative:10});
  const reserve=actor('reserve','hostile',10,4,{initiative:15});
  const battle={...newBattle(),actors:[hero,foe,reserve],round:1,turn:0,
    combatId:'initiative-shift',order:[hero.id,foe.id],wallData:open()};
  hero.initiativeRoll=30;
  foe.initiativeRoll=20;
  scheduleHazardTelegraph(battle,{cells:[keyAt(3,3)],resolveRound:2,resolveTurn:1,sceneKey:map.key});
  joinInitiative(battle,reserve,()=>0.5);
  assert.deepEqual(battle.order,[hero.id,reserve.id,foe.id]);
  assert.equal(pendingHazardTelegraphs(battle,{round:2,turn:1}).length,0);
  assert.equal(pendingHazardTelegraphs(battle,{round:2,turn:2}).length,1);
}

// The actual renderer enforces the same scope and visible-cell subset.
{
  const battle={...newBattle(),round:1,combatId:'qa-combat'};
  const tint='#abcdef';
  scheduleHazardTelegraph(battle,{id:'scope',cells:['4:4','5:4'],sceneKey:map.key,partyId:'party-2',
    resolveRound:2,resolveTurn:0,tint});
  const trace=partyId=>{
    const painted=[];
    const context=new Proxy({fillRect(...bounds){if (this.fillStyle===tint) painted.push(bounds);}},
      {get(object,key){return key in object ? object[key] : ()=>{};}});
    const canvas={getContext:()=>context};
    drawGrid(canvas,{x:0,y:0,width:map.width,height:map.height,mapWidth:map.width,mapHeight:map.height,ratio:1},
      map,battle,{overlay:'none',partyId,tacticalSight:new Set(['5:4'])});
    return painted;
  };
  assert.deepEqual(trace(null),[]);
  assert.deepEqual(trace('party-1'),[]);
  assert.deepEqual(trace('party-2'),[[350,280,70,70]]);
  battle.combatId='next-combat';
  assert.deepEqual(trace('party-2'),[],'Stale encounter footprints are hidden before cleanup');
}

// A spectral spiritual weapon is not a valid target; enemies attack the real party.
{
  const hero = actor('hero', 'party', 2, 3, {initiative: 20, hp: 40, maxHp: 40});
  const weapon = actor('spiritual-weapon', 'party', 8, 3, {
    initiative: 19, hp: 1000, maxHp: 1000, ac: 40, summoner: hero.id,
    spectralWeapon: true, untargetable: true, speed: 20,
    attacks: [{name: 'Spectral Weapon', bonus: 7, damage: '1d8+3', type: 'force', reach: 5}],
  });
  const goblin = actor('goblin', 'hostile', 7, 3, {
    initiative: 10, nimbleEscape: true, dex: 16, speed: 30,
    attacks: [{name: 'Scimitar', bonus: 4, damage: '1d6+2', type: 'slashing', reach: 5}],
  });
  const battle = {...newBattle(), actors: [hero, weapon, goblin], wallData: open()};
  startInitiative(battle, () => .5, null, map);
  battle.turn = battle.order.indexOf(goblin.id);
  runEnemyTurns(battle, map, () => .5);
  assert.equal(weapon.hp, 1000, 'the enemy does not attack the spiritual weapon');
  assert.ok(goblin.x < 7, 'the enemy moves toward the real party member instead');
}

// A lone spectral weapon must not keep the encounter running after the party is down.
{
  const hero = actor('hero', 'party', 2, 3, {initiative: 20, hp: 0, maxHp: 40});
  // Older saves predate the spectral flags; the summonSpell reference still identifies it.
  const weapon = actor('spiritual-weapon', 'party', 8, 3, {
    initiative: 19, hp: 1000, maxHp: 1000, ac: 40, summoner: hero.id,
    summonSpell: 'phb|spiritual weapon', speed: 20,
    attacks: [{name: 'Spectral Weapon', bonus: 7, damage: '1d8+3', type: 'force', reach: 5}],
  });
  const goblin = actor('goblin', 'hostile', 7, 3, {
    initiative: 10, nimbleEscape: true, dex: 16, speed: 30,
    attacks: [{name: 'Scimitar', bonus: 4, damage: '1d6+2', type: 'slashing', reach: 5}],
  });
  const battle = {...newBattle(), actors: [hero, weapon, goblin], wallData: open()};
  startInitiative(battle, () => .5, null, map);
  battle.turn = battle.order.indexOf(goblin.id);
  runEnemyTurns(battle, map, () => .5);
  assert.equal(battle.round, 0, 'a lone spectral weapon does not keep the encounter running');
  assert.equal(weapon.hp, 1000, 'the enemy still does not attack the spiritual weapon');
}

console.log('test-enemy-ai-roles: ok');
