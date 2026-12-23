/** Immutable shared-turn command intents and fingerprints (Phase 4). */

export const COMMAND_FORMAT = 1;
export const COMMAND_RETRY_MS = 120_000;
export const COMMAND_SKEW_MS = 60_000;

export function sortedStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(sortedStringify).join(",")}]`;
  const keys = Object.keys(value).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${keys.map((key) => `${JSON.stringify(key)}:${sortedStringify(value[key])}`).join(",")}}`;
}

export function normalizeGrid(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}

export function encodeCommandIntent(intent) {
  return sortedStringify(intent);
}

export async function fingerprintIntent(intent) {
  const encoded = encodeCommandIntent(intent);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(encoded));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function commandExpiresAt(createdAt) {
  return createdAt + COMMAND_RETRY_MS + COMMAND_SKEW_MS;
}

export function parseCommandId(commandId) {
  if (typeof commandId !== "string") return null;
  const split = commandId.indexOf(":");
  if (split <= 0) return null;
  const createdAt = Number(commandId.slice(0, split));
  const id = commandId.slice(split + 1);
  if (!Number.isSafeInteger(createdAt) || createdAt <= 0 || !id) return null;
  return { createdAt, id };
}

export function createCommandId(createdAt = Date.now()) {
  return `${createdAt}:${crypto.randomUUID()}`;
}

/** Movement intent — exclude observed revision and recomputed path. */
export function moveCommandIntent({ actor, x, y, step = false, createdAt }) {
  const intent = {
    format: COMMAND_FORMAT,
    action: "move",
    actor,
    createdAt,
    x: normalizeGrid(x),
    y: normalizeGrid(y),
  };
  if (step) intent.step = true;
  return intent;
}

export function createMoveCommand(actorId, x, y, { step = false, createdAt = Date.now() } = {}) {
  const intent = moveCommandIntent({ actor: actorId, x, y, step, createdAt });
  return {
    id: createCommandId(createdAt),
    createdAt,
    intent,
  };
}

function compactParams(params = {}) {
  const out = {};
  for (const key of Object.keys(params).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const value = params[key];
    if (value == null || value === false) continue;
    if (typeof value === "number" && !Number.isFinite(value)) continue;
    out[key] = value;
  }
  return out;
}

/** Attack / spell / end-turn intents — exclude rolls, observed revision, and recomputed paths. */
export function actionCommandIntent(action, actorId, params = {}, createdAt = Date.now()) {
  return {
    format: COMMAND_FORMAT,
    action,
    actor: actorId,
    createdAt,
    ...compactParams(params),
  };
}

export function createActionCommand(action, actorId, params = {}, createdAt = Date.now()) {
  const intent = actionCommandIntent(action, actorId, params, createdAt);
  return { id: createCommandId(createdAt), createdAt, intent };
}

export function createAttackCommand(actorId, { target, x, y, weapon, mode, cover, stun, verdant, focusedAim, bonusStrike, kiFueled, maneuver } = {}, createdAt = Date.now()) {
  return createActionCommand("attack", actorId, {
    target,
    x: normalizeGrid(x),
    y: normalizeGrid(y),
    weapon: typeof weapon === "string" ? weapon : weapon?.name || weapon?.id || undefined,
    mode,
    cover: normalizeGrid(cover),
    stun: stun ? true : undefined,
    verdant: verdant ? true : undefined,
    focusedAim: normalizeGrid(focusedAim) || undefined,
    maneuver,
    bonusStrike: bonusStrike ? true : undefined,
    kiFueled: kiFueled ? true : undefined,
  }, createdAt);
}

export function createSpellCommand(actorId, {
  spell, slot, slotPool, target, targets, x, y, endX, endY, points, form, damageType, secondaryTarget,chaosType,cureCondition,equipment,illusion,beast,wish,summonForm,summonType,keepTemp, focusedAim, weapon, metamagic, transmuteType, carefulTargets, heightenedTarget, empoweredExtra, seekingExtra,
} = {}, createdAt = Date.now()) {
  const targetIds = [...new Set([target, ...(targets || [])].filter(Boolean).map(String))].sort();
  return createActionCommand("spell", actorId, {
    spell,
    slot: normalizeGrid(slot) || undefined,
    slotPool:slotPool==='pact' ? slotPool : undefined,
    targets: targetIds.length ? targetIds : undefined,
    x: normalizeGrid(x),
    y: normalizeGrid(y),
    endX: normalizeGrid(endX),
    endY: normalizeGrid(endY),
    points: points?.length ? points.map(point => normalizeGrid(point.x) + ':' + normalizeGrid(point.y)) : undefined,
    form,
    damageType,secondaryTarget,chaosType,cureCondition,equipment,illusion,beast,wish,summonForm,summonType,
    metamagic,
    empoweredExtra:empoweredExtra ? true : undefined,
    seekingExtra:seekingExtra ? true : undefined,
    transmuteType,
    heightenedTarget:heightenedTarget || undefined,
    carefulTargets:carefulTargets?.length ? [...new Set(carefulTargets)].sort() : undefined,
    keepTemp: keepTemp ? true : undefined,
    focusedAim: normalizeGrid(focusedAim) || undefined,
    weapon: typeof weapon === "string" ? weapon : weapon?.name || undefined,
  }, createdAt);
}

export function createEndTurnCommand(actorId, createdAt = Date.now()) {
  return createActionCommand("end-turn", actorId, {}, createdAt);
}

export function validateCommandEnvelope(command, now = Date.now()) {
  if (!command || typeof command !== "object") return { error: "The command was invalid." };
  const parsed = parseCommandId(command.id);
  if (!parsed) return { error: "The command id was invalid." };
  if (!Number.isSafeInteger(command.createdAt) || command.createdAt !== parsed.createdAt) {
    return { error: "The command timestamp did not match its id." };
  }
  if (command.createdAt > now + COMMAND_SKEW_MS) return { error: "The command timestamp is too far in the future." };
  if (now >= commandExpiresAt(command.createdAt)) return { error: "The command has expired." };
  if (!command.intent || typeof command.intent !== "object") return { error: "The command intent was invalid." };
  if (command.intent.format !== COMMAND_FORMAT) return { error: "Unsupported command format." };
  if (command.intent.createdAt !== command.createdAt) return { error: "The command intent timestamp was invalid." };
  if (typeof command.intent.action !== "string" || !command.intent.action) return { error: "The command action was invalid." };
  if (typeof command.intent.actor !== "string" || !command.intent.actor) return { error: "The command actor was invalid." };
  return { ok: true, parsed };
}

export function compactAck(ack) {
  const text = typeof ack === "string" ? ack : JSON.stringify(ack);
  if (text.length <= 256) return text;
  return JSON.stringify({ revision: ack?.revision ?? null });
}

/** Prefer the highest-revision committed snapshot among conflict, pending, and local. */
export function pickNewestSnapshot(...snapshots) {
  return snapshots
    .filter((entry) => entry?.state != null && Number.isSafeInteger(entry.revision))
    .reduce((best, entry) => (!best || entry.revision > best.revision ? entry : best), null);
}
