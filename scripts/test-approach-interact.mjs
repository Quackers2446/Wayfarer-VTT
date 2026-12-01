/**
 * approachForInteract: walk into door/object reach (combat + exploration), mirror strike approach.
 */
import assert from "node:assert/strict";
import {
  approachForInteract, distanceFt, makeActor, moveLeft, newBattle, startInitiative,
} from "../dist/combat.mjs";
import { addDoor, doorWithinReach } from "../dist/map-walls.mjs";

const map = { cols: 20, rows: 12, width: 1400, height: 840, size: 70, offsetX: 0, offsetY: 0, regions: [] };

{
  // Exploration: walk to a distant door, then within reach.
  const battle = newBattle();
  battle.wallData = { manual: true, walls: [], doors: [] };
  const door = addDoor(battle.wallData, 8, 3, 8, 4, "closed");
  const hero = makeActor({
    name: "Hero", side: "party", hp: 20, maxHp: 20, x: 2, y: 3, speed: 30,
  });
  battle.actors.push(hero);
  assert.ok(!doorWithinReach(hero, door, 5));
  assert.equal(approachForInteract(battle, hero, map, (who) => doorWithinReach(who, door, 5)), true);
  assert.ok(doorWithinReach(hero, door, 5), "exploration approaches into door reach");
}

{
  // Already in reach — no-op.
  const battle = newBattle();
  battle.wallData = { manual: true, walls: [], doors: [] };
  const door = addDoor(battle.wallData, 4, 3, 4, 4, "closed");
  const hero = makeActor({
    name: "Hero", side: "party", hp: 20, maxHp: 20, x: 3, y: 3, speed: 30,
  });
  battle.actors.push(hero);
  assert.ok(doorWithinReach(hero, door, 5));
  assert.equal(approachForInteract(battle, hero, map, (who) => doorWithinReach(who, door, 5)), false);
  assert.equal(hero.x, 3);
}

{
  // Combat: spend movement to approach a loot square.
  const hero = makeActor({
    name: "Hero", side: "party", initiative: 20, hp: 40, x: 1, y: 2, speed: 30,
  });
  const foe = makeActor({
    name: "Goblin", initiative: 5, hp: 7, maxHp: 7, x: 10, y: 10, ac: 10, attacks: [],
  });
  const battle = { ...newBattle(), actors: [hero, foe] };
  startInitiative(battle, () => 0.5);
  const chest = { x: 5, y: 2 };
  const inReach = (who) => distanceFt(who, chest) <= 5;
  assert.ok(!inReach(hero));
  assert.equal(approachForInteract(battle, hero, map, inReach), true);
  assert.ok(inReach(hero));
  assert.ok(moveLeft(battle, hero) < 30);
}

{
  // Unreachable within combat budget.
  const hero = makeActor({
    name: "Hero", side: "party", initiative: 20, hp: 40, x: 1, y: 1, speed: 30,
  });
  const foe = makeActor({
    name: "Goblin", initiative: 5, hp: 7, maxHp: 7, x: 18, y: 10, ac: 10, attacks: [],
  });
  const battle = { ...newBattle(), actors: [hero, foe] };
  startInitiative(battle, () => 0.5);
  const far = { x: 18, y: 1 };
  assert.throws(
    () => approachForInteract(battle, hero, map, (who) => distanceFt(who, far) <= 5),
    /movement|path|reach/i,
  );
}

console.log("approachForInteract: exploration door approach, in-reach no-op, combat approach, unreachable verified.");
