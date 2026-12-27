/**
 * Versioned room-state patches for co-op fanout (state-patch-v1).
 * RoomSync computes ops from its in-memory baseline; clients apply them only
 * when fromRevision matches the local revision.
 */

export const STATE_PATCH_PROTOCOL = "state-patch-v1";
export const STATE_PATCH_VERSION = 1;

const ACTOR_FIELDS = [
  "x", "y", "hp", "maxHp", "tempHp", "dead", "prone", "stable", "successes", "failures",
  "conditions", "resources", "concentration", "altitude", "absoluteAltitude", "altitudeFt", "absoluteAltitudeFt", "lifted", "onDeck", "dragging",
  "carrying", "initiativeRoll", "defeatedAt", "defeatedElapsed", "resurrectedAt", "pocketed", "replacedBy", "replacementFor",
  "kennelAlly", "awareness", "handLight", "spellLights", "partyId", "tokenImage", "marker", "sceneKey", "smiteWindow", "arcaneRecoveryReady", "relentlessUses", "maneuverReactions",
  "enemyTarget", "huntedAt", "slots", "agathys", "tempExpires", "mocked", "dodging", "disengaged", "reactionUsed", "steadyAim",
  "rechargeActions", "rechargeRolledAt", "rechargeReady",
  "artificerWorkshop", "efaWorkshop", "efaDrainedRank", "efaElixirChoices", "windingPath", "flashOfGeniusArmed", "homunculusInfusionReady",
  "chronalShiftArmed", "masteryOfDeathArmed", "hitDiceSpent", "hitDiceReady", "items", "currency", "stash", "journal", "combatFumble", "xp", "wingedFlight",
  "turnStart", "actedCombat", "leftFight", "guardedFrom", "arcaneWard", "divineStrikeTurn", "divineFuryTurn", "traitSneakTurn", "traitMartialTurn",
  "traitSurpriseTurn", "guidedStrikeArmed", "relentlessSpent", "sneakTurn", "colossusTurn",
];

const BATTLE_FIELDS = [
  "round", "turn", "order", "movement", "spent", "classReaction", "enemyInspiration", "playerInspiration", "earlyMovement",
  "sharedEnded", "sharedTurns", "turnClock", "controllers", "sheetEditors", "log", "truceVotes", "fogEnabled",
  "elapsed", "boutId", "boutResult", "boutYield", "action", "attacksMade", "cast", "dash", "bonusUsed", "martialAttack", "kiAction", "flurry",
  "actionSurged", "deathRolled", "beastMultiattack", "astralOnly",
  "showDmArtwork", "authoredLighting", "rest", "story", "flags", "parley", "kennelAggro", "sceneProps", "wallRevision", "parties", "markers", "lootRolls", "spellRules", "spellZones", "surfaces", "fogMemory", "fogMemoryByActor", "explored",
];

const ROOM_FIELDS = ["updatedAt"];
const TOP_LEVEL_SET = new Set(["alignment", "artworkMapKey", "currentMap"]);

function same(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function sameState(a,b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value,index)=>sameState(value,b[index]));
  }
  const keys = Object.keys(a).filter(key=>a[key]!==undefined);
  return keys.length === Object.keys(b).filter(key=>b[key]!==undefined).length &&
    keys.every(key=>Object.hasOwn(b,key) && sameState(a[key],b[key]));
}

function clone(value) {
  return value == null ? value : structuredClone(value);
}

function actorRef(id) {
  return { id };
}

function ensureBattleEvents(battle) {
  if (Array.isArray(battle.actionEvents)) return battle.actionEvents;
  if (Array.isArray(battle.monsterEvents)) return battle.monsterEvents;
  return [];
}

function diffActionEvents(baseEvents, nextEvents) {
  const base = Array.isArray(baseEvents) ? baseEvents : [];
  const next = Array.isArray(nextEvents) ? nextEvents : [];
  if (same(base, next)) return [];

  const baseById = new Map(base.map((event) => [event.id, event]));
  const nextIds = new Set(next.map((event) => event.id));
  const trimBefore = next.length ? next[0].id : (base.length ? (base.at(-1).id + 1) : undefined);

  for (const event of base) {
    if (trimBefore != null && event.id < trimBefore) continue;
    const match = next.find((entry) => entry.id === event.id);
    if (!match || !same(match, event)) return null;
  }
  for (const event of next) {
    if (baseById.has(event.id) && !same(baseById.get(event.id), event)) return null;
    if (!baseById.has(event.id) && trimBefore != null && event.id < trimBefore) return null;
  }

  const values = next.filter((event) => !baseById.has(event.id));
  const ops = [];
  if (trimBefore != null && base.length && trimBefore > base[0].id) {
    ops.push({
      op: "append",
      path: ["battle", "actionEvents"],
      values,
      trimBefore,
    });
  } else if (values.length) {
    ops.push({
      op: "append",
      path: ["battle", "actionEvents"],
      values,
    });
  } else if (!next.length && base.length) {
    ops.push({
      op: "append",
      path: ["battle", "actionEvents"],
      values: [],
      trimBefore: (base.at(-1)?.id ?? 0) + 1,
    });
  } else if (!same(base, next)) {
    return null;
  }
  return ops;
}

function setOp(path, value) {
  return { op: "set", path, value: clone(value) };
}

function removeOp(path) {
  return { op: "remove", path };
}

function diffRoom(baseRoom, nextRoom, ops) {
  if (same(baseRoom, nextRoom)) return true;
  if (!baseRoom || !nextRoom || typeof baseRoom !== "object" || typeof nextRoom !== "object") return false;
  for (const key of new Set([...Object.keys(baseRoom), ...Object.keys(nextRoom)])) {
    if (same(baseRoom[key], nextRoom[key])) continue;
    if (!ROOM_FIELDS.includes(key)) return false;
    if (nextRoom[key] === undefined) ops.push(removeOp(["room", key]));
    else ops.push(setOp(["room", key], nextRoom[key]));
  }
  return true;
}

function diffWorld(baseWorld, nextWorld, ops) {
  if (same(baseWorld, nextWorld)) return true;
  if (!baseWorld || !nextWorld) return false;
  if (baseWorld.version !== nextWorld.version) return false;
  const baseMaps = baseWorld.maps ?? {};
  const nextMaps = nextWorld.maps ?? {};
  const baseKeys = Object.keys(baseMaps);
  const nextKeys = Object.keys(nextMaps);
  if (baseKeys.length !== nextKeys.length) return false;
  for (const key of baseKeys) {
    if (!Object.prototype.hasOwnProperty.call(nextMaps, key)) return false;
  }
  for (const key of nextKeys) {
    if (same(baseMaps[key], nextMaps[key])) continue;
    ops.push(setOp(["world", "maps", key], nextMaps[key]));
  }
  for (const key of new Set([...Object.keys(baseWorld), ...Object.keys(nextWorld)])) {
    if (key === "maps" || key === "version") continue;
    if (!same(baseWorld[key], nextWorld[key])) return false;
  }
  return true;
}

/**
 * @returns {{ version: number, ops: object[] } | null}
 */
export function computeStatePatch(baseState, nextState) {
  if (!baseState || !nextState || typeof baseState !== "object" || typeof nextState !== "object") return null;

  const ops = [];

  if (!diffRoom(baseState.room, nextState.room, ops)) return null;
  if (!diffWorld(baseState.world, nextState.world, ops)) return null;

  if (baseState.currentMap?.key !== nextState.currentMap?.key) return null;
  if (!same(baseState.currentMap, nextState.currentMap)) {
    ops.push(setOp(["currentMap"], nextState.currentMap));
  }

  for (const key of Object.keys({ ...baseState, ...nextState })) {
    if (key === "battle" || key === "room" || key === "world" || key === "currentMap") continue;
    if (same(baseState[key], nextState[key])) continue;
    if (!TOP_LEVEL_SET.has(key)) return null;
    if (nextState[key] === undefined) ops.push(removeOp([key]));
    else ops.push(setOp([key], nextState[key]));
  }

  const baseBattle = baseState.battle;
  const nextBattle = nextState.battle;
  if (!baseBattle || !nextBattle) return null;

  const baseActors = Array.isArray(baseBattle.actors) ? baseBattle.actors : [];
  const nextActors = Array.isArray(nextBattle.actors) ? nextBattle.actors : [];
  if (baseActors.length !== nextActors.length) return null;
  const nextById = new Map(nextActors.map((actor) => [actor.id, actor]));
  for (const actor of baseActors) {
    if (!nextById.has(actor.id)) return null;
  }

  for (const baseActor of baseActors) {
    const nextActor = nextById.get(baseActor.id);
    for (const key of new Set([...Object.keys(baseActor), ...Object.keys(nextActor)])) {
      if (key === "id") continue;
      if (!ACTOR_FIELDS.includes(key)) {
        if (!same(baseActor[key], nextActor[key])) return null;
        continue;
      }
      if (same(baseActor[key], nextActor[key])) continue;
      if (nextActor[key] === undefined) ops.push(removeOp(["battle", "actors", actorRef(baseActor.id), key]));
      else ops.push(setOp(["battle", "actors", actorRef(baseActor.id), key], nextActor[key]));
    }
  }

  for (const key of new Set([...Object.keys(baseBattle), ...Object.keys(nextBattle)])) {
    if (key === "actors" || key === "actionEvents" || key === "monsterEvents") continue;
    if (!BATTLE_FIELDS.includes(key)) {
      if (!same(baseBattle[key], nextBattle[key])) return null;
      continue;
    }
    if (same(baseBattle[key], nextBattle[key])) continue;
    if (nextBattle[key] === undefined) ops.push(removeOp(["battle", key]));
    else ops.push(setOp(["battle", key], nextBattle[key]));
  }

  const eventOps = diffActionEvents(ensureBattleEvents(baseBattle), ensureBattleEvents(nextBattle));
  if (!eventOps) return null;
  ops.push(...eventOps);

  const trial = clone(baseState);
  if (!applyStatePatch(trial, { version: STATE_PATCH_VERSION, ops })) return null;
  // Turn transitions can delete and re-add fields in a different property order.
  if (!sameState(trial, nextState)) return null;
  return { version: STATE_PATCH_VERSION, ops };
}

function pathStep(node, step) {
  if (step && typeof step === "object" && Object.prototype.hasOwnProperty.call(step, "id")) {
    if (!Array.isArray(node)) return { ok: false };
    const index = node.findIndex((entry) => entry && entry.id === step.id);
    if (index < 0) return { ok: false };
    return { ok: true, parent: node, key: index, value: node[index] };
  }
  if (node == null || typeof node !== "object") return { ok: false };
  return { ok: true, parent: node, key: step, value: node[step] };
}

function resolveParent(root, path) {
  let node = root;
  for (let i = 0; i < path.length - 1; i++) {
    const step = pathStep(node, path[i]);
    if (!step.ok) return null;
    node = step.value;
  }
  return pathStep(node, path[path.length - 1]);
}

/**
 * Apply patch ops in place. Returns the mutated root, or null on failure.
 */
export function applyStatePatch(root, patch) {
  if (!root || !patch || patch.version !== STATE_PATCH_VERSION || !Array.isArray(patch.ops)) return null;
  for (const entry of patch.ops) {
    if (!entry || !Array.isArray(entry.path) || !entry.path.length) return null;
    if (entry.op === "set") {
      let target = resolveParent(root, entry.path);
      if (!target?.ok) {
        // Create missing object parents for room/world paths seeded by older snapshots.
        if (!createPath(root, entry.path)) return null;
        target = resolveParent(root, entry.path);
        if (!target?.ok) return null;
      }
      target.parent[target.key] = clone(entry.value);
      continue;
    }
    if (entry.op === "remove") {
      const target = resolveParent(root, entry.path);
      if (!target?.ok) return null;
      if (Array.isArray(target.parent) && typeof target.key === "number") target.parent.splice(target.key, 1);
      else delete target.parent[target.key];
      continue;
    }
    if (entry.op === "append") {
      const target = resolveParent(root, entry.path);
      let list;
      if (!target?.ok || target.value == null) {
        if (entry.path.length === 2 && entry.path[0] === "battle" && entry.path[1] === "actionEvents") {
          root.battle ??= {};
          list = root.battle.actionEvents = [];
        } else return null;
      } else {
        if (!Array.isArray(target.value)) return null;
        list = target.value;
      }
      if (Number.isSafeInteger(entry.trimBefore)) {
        while (list.length && list[0].id < entry.trimBefore) list.shift();
      }
      const seen = new Set(list.map((event) => event.id));
      for (const value of entry.values ?? []) {
        if (!value || !Number.isSafeInteger(value.id) || seen.has(value.id)) continue;
        list.push(clone(value));
        seen.add(value.id);
      }
      continue;
    }
    return null;
  }
  return root;
}

function createPath(root, path) {
  let node = root;
  for (let i = 0; i < path.length - 1; i++) {
    const step = path[i];
    if (step && typeof step === "object") return false;
    if (node[step] == null || typeof node[step] !== "object") {
      if (path[i + 1] === "maps") node[step] = { version: 1, maps: {} };
      else node[step] = {};
    }
    node = node[step];
  }
  return true;
}

export function supportsStatePatch(protocols) {
  return Array.isArray(protocols) && protocols.includes(STATE_PATCH_PROTOCOL);
}
