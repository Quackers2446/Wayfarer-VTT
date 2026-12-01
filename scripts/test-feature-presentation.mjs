import assert from "node:assert/strict";
import {
  normalizeFeature,
  inferPresentAs,
  featureProximityEvents,
  markerFromFeature,
} from "../dist/room-features.mjs";
import { newBattle, makeActor } from "../dist/combat.mjs";

{
  const bag = normalizeFeature({
    id: "t1", kind: "treasure", name: "Pouch", state: "revealed",
    items: [{ name: "Gem", quantity: 1 }],
  });
  assert.equal(inferPresentAs(bag), "bag");
  assert.equal(bag.presentAsResolved, "bag");

  const chest = normalizeFeature({
    id: "t2", kind: "treasure", name: "Chest", state: "revealed",
    items: [{ name: "Coin", quantity: 12 }, { name: "Ring", quantity: 1 }],
  });
  assert.equal(inferPresentAs(chest), "chest");

  const currency = normalizeFeature({
    id: "t3", kind: "treasure", name: "Coins", state: "revealed",
    lootCurrency: { gp: 10 },
  });
  assert.equal(inferPresentAs(currency), "chest");
}

{
  const trap = normalizeFeature({ id: "trap1", kind: "trap", name: "Snare", state: "hidden" });
  assert.equal(inferPresentAs(trap), "trapMark");
  const board = markerFromFeature(trap);
  assert.equal(board.presentAs, "trapMark");
  assert.equal(board.hidden, true);
}

{
  const lore = normalizeFeature({
    id: "well", kind: "lore", name: "Well", state: "hinted",
    radiusFt: 25, proximityMessage: "A deep well.",
  });
  assert.equal(inferPresentAs(lore), "none");
  assert.equal(lore.radiusFt, 25);
}

{
  const battle = newBattle();
  battle.features = [
    normalizeFeature({
      id: "board", kind: "object", name: "Quest board", state: "hinted",
      x: 5, y: 5, proximityFt: 10, proximityMessage: "Notices flutter.",
      presentAs: "prop", hubAction: "read-board",
    }),
    normalizeFeature({
      id: "well", kind: "lore", name: "The well", state: "hinted",
      x: 20, y: 20, radiusFt: 25, proximityMessage: "A black shaft.",
      presentAs: "none",
    }),
  ];
  const hero = makeActor({ id: "party:a", name: "Hero", side: "party", x: 5, y: 5, hp: 10, maxHp: 10 });
  const first = featureProximityEvents(battle, hero, { mapKey: "hub" });
  assert.equal(first.length, 1, "enter board proximity once");
  assert.equal(first[0].entries[0], "Notices flutter.");
  assert.equal(featureProximityEvents(battle, hero, { mapKey: "hub" }).length, 0, "no spam while still inside");

  hero.x = 8; hero.y = 8;
  assert.equal(featureProximityEvents(battle, hero, { mapKey: "hub" }).length, 0, "left board range clears inside set");

  hero.x = 5; hero.y = 5;
  assert.equal(featureProximityEvents(battle, hero, { mapKey: "hub" }).length, 1, "re-enter fires again");

  hero.x = 20; hero.y = 20;
  const area = featureProximityEvents(battle, hero, { mapKey: "hub" });
  assert.ok(area.some((e) => e.featureId === "well"), "area radius toast on enter");
}

{
  const forced = normalizeFeature({
    id: "bag-force", kind: "treasure", name: "Sack", state: "revealed",
    presentAs: "bag",
    items: [{ name: "A", quantity: 3 }, { name: "B", quantity: 2 }],
  });
  assert.equal(forced.presentAs, "bag");
  assert.equal(inferPresentAs(forced), "bag");
}

console.log("test-feature-presentation: ok");
