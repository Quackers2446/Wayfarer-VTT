import assert from 'node:assert/strict';
import {makeActor, newBattle, startInitiative, currentActor, endTurn, canTakeTurn, deathSave, finishDeathSaveTurn} from '../dist/combat.mjs';
import {enemyTurnPending, runEnemyTurns} from '../dist/enemy-turn.mjs';

const map = {cols: 40, rows: 20, width: 2800, height: 1400, size: 70, offsetX: 0, offsetY: 0, regions: []};

function fixture({interleaved=false}={}) {
  const hero = makeActor({
    name: 'Dying', side: 'party', partyId: 'party-1', resolveDeath: true,
    hp: 0, maxHp: 20, x: 2, y: 2, initiative: 20, dex: 14,
  });
  const ally = makeActor({
    name: 'Far Ally', side: 'party', partyId: 'party-1', resolveDeath: true,
    hp: 20, maxHp: 20, x: 30, y: 2, initiative: 15, dex: 12,
  });
  const foe = makeActor({name: 'Goblin', side: 'hostile', hp: 7, maxHp: 7, x: 3, y: 2, initiative: interleaved ? 17 : 5});
  const battle = {...newBattle(), actors: [hero, ally, foe]};
  startInitiative(battle, () => .5);
  return {battle, hero, ally, foe};
}

// Final death save used to leave a dead PC on the cursor with no way to End turn.
{
  const {battle, hero, ally} = fixture();
  assert.equal(currentActor(battle), hero);
  // Force a killing death save (natural 1 → two failures; start near the limit).
  hero.failures = 2;
  deathSave(battle, hero, () => 0.01); // kept 1
  assert.equal(hero.dead, true, 'failed death save marks the character dead');
  assert.equal(finishDeathSaveTurn(battle, hero), true, 'a lethal save finishes the turn automatically');
  assert.equal(currentActor(battle), ally, 'initiative advances to the living ally');
  assert.equal(canTakeTurn(battle, ally), true);
}

// A normal failed death save also finishes the turn; only a natural 20 leaves it open.
{
  const {battle, hero, ally} = fixture();
  deathSave(battle, hero, () => .5); // 11 → success, still at 0 HP
  assert.equal(hero.successes, 1);
  assert.equal(finishDeathSaveTurn(battle, hero), true, 'a still-downed character ends their turn');
  assert.equal(currentActor(battle), ally);

  const {battle: stableBattle, hero: stable} = fixture();
  stable.successes = 2;
  deathSave(stableBattle, stable, () => .5); // third success → stable at 0 HP
  assert.equal(stable.stable, true);
  assert.equal(finishDeathSaveTurn(stableBattle, stable), true, 'stabilizing still uses the turn');

  const {battle: revivedBattle, hero: revived} = fixture();
  deathSave(revivedBattle, revived, () => .99); // natural 20 → 1 HP
  assert.equal(revived.hp, 1, 'a natural 20 restores 1 HP');
  assert.equal(finishDeathSaveTurn(revivedBattle, revived), false, 'a revived character keeps their turn');
  assert.equal(currentActor(revivedBattle), revived);
}

// Reload-style stale state: dead lead already on the cursor, living ally far away.
{
  const {battle, hero, ally, foe} = fixture();
  hero.dead = true;
  hero.hp = 0;
  assert.equal(currentActor(battle), hero);
  assert.equal(enemyTurnPending(battle), true);
  const message = runEnemyTurns(battle, map, () => .5);
  assert.notEqual(currentActor(battle), hero, 'runEnemyTurns skips the dead cursor');
  assert.ok(
    currentActor(battle) === ally || currentActor(battle) === foe || !battle.round,
    'combat reaches the living ally, an enemy, or ends'
  );
  assert.ok(message === '' || typeof message === 'string');
}

// Dead initiative lead with a living shared-turn ally still pending.
{
  const {battle, hero, ally, foe} = fixture();
  hero.dead = true;
  hero.hp = 0;
  assert.equal(canTakeTurn(battle, ally), true, 'living ally can still act while lead is dead');
  endTurn(battle, () => .5, ally);
  assert.equal(currentActor(battle), foe, 'finishing the living ally advances past the dead lead');
}

// The cursor may stay on the finished lead while an interleaved ally still has a turn.
for (const [roll,failures,successes] of [[.5,0,0],[.5,0,2],[.01,2,0]]) {
  const {battle,hero,ally,foe}=fixture({interleaved:true});
  hero.conditions=[{name:'Unconscious',expires:60}];
  hero.failures=failures;
  hero.successes=successes;
  deathSave(battle,hero,()=>roll);
  assert.equal(finishDeathSaveTurn(battle,hero),true);
  assert.equal(finishDeathSaveTurn(battle,hero),false,'a second attempt to finish the save is harmless');
  assert.equal(currentActor(battle),hero);
  assert.equal(canTakeTurn(battle,ally),true);
  assert.equal(enemyTurnPending(battle),false,'the finished lead must not trigger another automatic turn');
  const saved=JSON.parse(JSON.stringify(battle));
  runEnemyTurns(saved,map,()=>.5);
  assert.equal(saved.order[saved.turn],hero.id,'reloading does not skip a pending ally or run the foe early');
  endTurn(saved,()=>.5,saved.actors.find(actor=>actor.id===ally.id));
  assert.equal(saved.order[saved.turn],foe.id,'the ally ends normally after the death save');
}

// A shared party member can roll and finish their death save before the lead.
for (const [roll,failures] of [[.5,0],[.01,2]]) {
  const {battle,hero,ally,foe}=fixture();
  hero.hp=20;
  ally.hp=0;
  ally.failures=failures;
  deathSave(battle,ally,()=>roll);
  assert.equal(finishDeathSaveTurn(battle,ally),true);
  assert.equal(battle.sharedEnded[ally.id],true);
  assert.equal(battle.deathRolled,false,'the lead did not roll a death save');
  assert.equal(canTakeTurn(battle,hero),true);
  endTurn(battle,()=>.5,hero);
  assert.equal(currentActor(battle),foe);
}

console.log('Dead initiative cursor skip and shared-turn advance verified.');
