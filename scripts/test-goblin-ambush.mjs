import assert from "node:assert/strict";
import { condition, makeActor, newBattle } from "../dist/combat.mjs";
import { visionData } from "../dist/dynamic-fog.mjs";
import { touchesArea } from "../dist/actor-space.mjs";
import {
  AMBUSH_PERCEPTION_DC,
  AMBUSH_RANGED_FT,
  AMBUSH_TRIGGER_FT,
  GOBLIN_STEALTH_BONUS,
  ambushHoldingFire,
  ambushStory,
  checkGoblinAmbush,
  isGoblinAmbush,
  refreshAmbushCleared,
  seedGoblinAmbush,
  triboarAmbushMap,
} from "../dist/goblin-ambush.mjs";

const map = structuredClone(triboarAmbushMap);
assert.equal(isGoblinAmbush(map), true);
assert.equal(map.title, "Triboar Trail", "pre-ambush title does not spoil the ambush");
assert.ok(map.cols === 20 && map.rows === 20);
assert.equal(AMBUSH_TRIGGER_FT, 5, "ambush springs at the cart, not from afar");
assert.equal(GOBLIN_STEALTH_BONUS, 6);
assert.equal(AMBUSH_RANGED_FT, 30);

const battle = newBattle();
battle.wallData = { manual: true, walls: [], doors: [] };
const hero = makeActor({
  name: "Scout", side: "party", hp: 12, maxHp: 12, ac: 14, initiative: 2,
  x: 9, y: 16, ability: { wis: 1 }, skillBonuses: { perception: 1 },
  passivePerception: 11,
});
battle.actors.push(hero);
seedGoblinAmbush(map, battle);

assert.equal(ambushStory(battle).seeded, true);
assert.ok(battle.features.some((feature) => /cart/i.test(feature.name)));
const goblins = battle.actors.filter((actor) => actor.ambushGoblin);
assert.equal(goblins.length, 4, "four ambush goblins");
assert.equal(goblins.filter((goblin) => goblin.ambushRole === "melee").length, 2);
assert.equal(goblins.filter((goblin) => goblin.ambushRole === "ranged").length, 2);
assert.ok(goblins.every((goblin) => condition(goblin, "Hidden")), "goblins start hidden");
assert.ok(goblins.every((goblin) => ambushHoldingFire(battle, goblin)), "holding fire before cart");

// Far from cart — low perception does not notice or spring.
assert.equal(checkGoblinAmbush(battle, map, hero, () => 0), null);
assert.equal(ambushStory(battle).noticed, false);
assert.equal(ambushStory(battle).sprung, false);

// Reach the cart — Stealth check (high roll) surprises low passive.
hero.x = 9; hero.y = 6;
const surprise = checkGoblinAmbush(battle, map, hero, () => 0.99);
assert.ok(surprise, "reaching the cart springs the ambush");
assert.equal(surprise.engage, true);
assert.equal(surprise.surprise, true);
assert.ok(surprise.stealthTotal >= 20, "high Stealth total from +6 and high d20");
assert.match(surprise.status, /^Surprise!/, "the status leads with surprise");
assert.doesNotMatch(surprise.status, /Stealth|passive|turn|scimitar|shortbow/i,
  "the status keeps the rules mechanics out of the player message");
assert.doesNotMatch(surprise.toast.entries.join(" "), /Stealth|passive|turn|scimitar|shortbow/i,
  "the toast only says the goblins are springing an ambush");
assert.equal(ambushStory(battle).sprung, true);
assert.match(map.title, /Goblin Ambush/i, "title names the ambush only after it springs");
assert.ok(goblins.every((goblin) => !condition(goblin, "Hidden")), "goblins revealed at the cart");
assert.ok(goblins.every((goblin) => !ambushHoldingFire(battle, goblin)), "no longer holding fire");
assert.ok(battle.round, "combat started at the cart");
const sight = visionData(battle, map).all;
assert.ok(goblins.every((goblin) => touchesArea(goblin, sight)), "revealed goblins are visible on the board");
assert.ok(hero.conditions?.some((effect) => effect.name === "Surprised"), "low passive is surprised");
assert.equal(goblins.filter((goblin) => goblin.ambushRole === "melee").length, 2);
assert.equal(goblins.filter((goblin) => goblin.ambushRole === "ranged").length, 2);
// Goblins stay on seed seats when combat starts — they close on their turns.
assert.deepEqual(
  surprise.seats,
  [
    { id: goblins[0].id, x: 5, y: 5 },
    { id: goblins[1].id, x: 4, y: 7 },
    { id: goblins[2].id, x: 14, y: 5 },
    { id: goblins[3].id, x: 15, y: 7 },
  ],
  "ambush does not teleport goblins on spring",
);
assert.ok(goblins.every((goblin, i) => goblin.x === surprise.seats[i].x && goblin.y === surprise.seats[i].y));

// High passive far from the cart: notice only — still Hidden, no combat.
const spotted = newBattle();
spotted.wallData = { manual: true, walls: [], doors: [] };
const hawk = makeActor({
  name: "Hawk", side: "party", hp: 12, maxHp: 12, ac: 14, initiative: 2,
  x: 9, y: 14, passivePerception: AMBUSH_PERCEPTION_DC,
});
spotted.actors.push(hawk);
seedGoblinAmbush(map, spotted);
const notice = checkGoblinAmbush(spotted, map, hawk, () => 0);
assert.ok(notice, "high passive spots the ambush");
assert.equal(notice.engage, false, "spotting does not start combat");
assert.equal(ambushStory(spotted).noticed, true);
assert.equal(ambushStory(spotted).sprung, false);
const spottedGoblins = spotted.actors.filter((actor) => actor.ambushGoblin);
assert.ok(spottedGoblins.every((goblin) => condition(goblin, "Hidden")), "noticed goblins stay hidden");
assert.equal(spotted.round, 0, "combat has not started");

// Reach the cart after spotting — LMoP: noticing the ambush means no surprise.
hawk.x = 9; hawk.y = 6;
const fight = checkGoblinAmbush(spotted, map, hawk, () => 0.99);
assert.ok(fight, "cart still springs the ambush after a spot");
assert.equal(fight.engage, true);
assert.equal(fight.surprise, false, "spotting the ambush prevents surprise");
assert.ok(!hawk.conditions?.some((effect) => effect.name === "Surprised"));
assert.doesNotMatch(fight.toast.entries.join(" "), /Stealth|passive|turn|scimitar|shortbow/i,
  "a spotted ambush toast stays short too");
assert.equal(ambushStory(spotted).sprung, true);

for (const goblin of battle.actors.filter((actor) => actor.ambushGoblin)) {
  goblin.hp = 0;
  goblin.dead = true;
}
assert.equal(refreshAmbushCleared(battle, map), true);
assert.equal(ambushStory(battle).cleared, true);

console.log("test-goblin-ambush: ok");
