import assert from "node:assert/strict";
import { newBattle } from "../dist/combat.mjs";
import {
  applyYpStairPlacements,
  collectYpStairPlacements,
  isYpSharedStairFeature,
  seedYpHubScene,
  syncYpStairsToSiblingTemplates,
  YP_FIRST,
  YP_SECOND,
  YP_STAIR_LANDINGS,
  ypMapByKey,
} from "../dist/hub-quests.mjs";

const memoryStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (memoryStore.has(key) ? memoryStore.get(key) : null),
  setItem: (key, value) => memoryStore.set(key, String(value)),
  removeItem: (key) => memoryStore.delete(key),
};
globalThis.document ??= {
  dispatchEvent() {},
  addEventListener() {},
  removeEventListener() {},
};

const { cacheTemplateLocally, emptyTemplate, readLocalTemplate } = await import("../dist/map-templates.mjs");

const secondBattle = newBattle();
seedYpHubScene(ypMapByKey(YP_SECOND), secondBattle);
const se = secondBattle.features.find((f) => f.stairId === "spiral-se");
const bal = secondBattle.features.find((f) => f.stairId === "balcony-n");
assert.ok(se && bal);
assert.ok(isYpSharedStairFeature(se));
se.x = 27;
se.y = 18;
bal.x = 14;
bal.y = 4;

cacheTemplateLocally("YPHub", YP_SECOND, {
  ...emptyTemplate(),
  features: secondBattle.features.map((f) => structuredClone(f)),
});
cacheTemplateLocally("YPHub", YP_FIRST, {
  ...emptyTemplate(),
  features: YP_STAIR_LANDINGS.map((s) => ({
    id: `YPHub|stairs|${s.id}`,
    stairId: s.id,
    hubAction: "stairs",
    presentAs: "none",
    x: s.x,
    y: s.y,
    kind: "mechanism",
    name: "Stairs",
    state: "hinted",
  })),
});

const synced = await syncYpStairsToSiblingTemplates(YP_SECOND, secondBattle);
assert.ok(synced >= 1, "siblings updated");

const firstTpl = readLocalTemplate("YPHub", YP_FIRST);
assert.equal(firstTpl.features.find((f) => f.stairId === "spiral-se").x, 27);
assert.equal(firstTpl.features.find((f) => f.stairId === "spiral-se").y, 18);
assert.equal(firstTpl.features.find((f) => f.stairId === "balcony-n").x, 14);
assert.equal(firstTpl.features.find((f) => f.stairId === "balcony-n").y, 4);

const live = newBattle();
seedYpHubScene(ypMapByKey(YP_FIRST), live);
applyYpStairPlacements(live, await collectYpStairPlacements());
assert.equal(live.features.find((f) => f.stairId === "spiral-se").x, 27);
assert.equal(live.features.find((f) => f.stairId === "balcony-n").x, 14);

console.log("test-yp-stair-sync: ok");
