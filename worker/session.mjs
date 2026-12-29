import {parleyGraphs,validParleyRecord} from '../dist/adventure-parley-data.mjs';
import {validAdventureDelta,validAdventureLighting,validEncounterDraft} from './adventure-schema.mjs';
import {validPixelArt} from '../dist/pixel-art-schema.mjs';
import {MAX_PARTIES,MAX_PARTY_SIZE,actorPartyId,characterSheetEditors,characterSheetOwner,isPlayerCharacter,partyMembers,partyRosterLimit} from '../dist/parties.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';
import {deathAge,diamondPayment,consumeDiamonds} from '../dist/spell-materials.mjs';
import {DELVE_DISCONNECT_MS,DRIFTWOOD,delveRoster,hubExpeditionKey,hubExpeditionsForParty,sameDelveRoster,WELL_FARE} from '../dist/hub-expeditions.mjs';
import {gatherScene} from '../dist/delve-sites.mjs';
import {addDelveArrivals} from '../dist/delve-arrivals.mjs';
import {delveResult,descentStatus} from '../dist/delve-result.mjs';
import {canDelveDeeper} from '../dist/delve.mjs';
import {commitRoomState,compactRoomSnapshot,sceneFields} from '../dist/room-state.mjs';
import {roomSheetEconomy} from '../dist/shared-character-sheet.mjs';
import {accounts,campaignEarnedXp,databaseQuotaExceeded} from './accounts.mjs';
import {creationLevelCap,levelFromEarnedXp} from '../dist/campaign-progression.mjs';
import {validRuleSet} from './spell-rule-schema.mjs';
import {newRoomOwner,ownerHash,ownsRoom} from './room-owner.mjs';
import {removeFromParty,removePlayer} from '../dist/room-kick.mjs';
import {setGameplayPaused} from '../dist/game-pause.mjs';
import {newPlayerCredential,playerCredentialHash,matchesPlayerCredential} from './player-auth.mjs';
import {
  commandExpiresAt,
  compactAck,
  fingerprintIntent,
  validateCommandEnvelope,
} from './session-commands.mjs';
const api = "/api/sessions";
const sessionId = "[\\da-f]{8}-(?:[\\da-f]{4}-){3}[\\da-f]{12}";
const sessionPath = new RegExp(`^/api/sessions/(${sessionId})(/artwork|/chat|/players|/voice|/live|/delve-join|/kick|/pause|/privacy|/tokens/([\\da-f]{64}))?$`);
const uuid = new RegExp(`^${sessionId}$`);
const chatHistory = 200;
const voiceSignalHistory = 240;
const voiceOnlineMs = 12000;
const voiceMemberStaleMs = 45000;
const voiceSignalAgeMs = 60000;
/** At most one signal/member prune per room on this cadence — never per ICE candidate. */
const voiceCleanupMs = 45000;
const voiceCleanupAt = new Map();
const stunServers = [
  {urls: "stun:stun.cloudflare.com:3478"},
  {urls: "stun:stun.l.google.com:19302"},
  {urls: "stun:stun1.l.google.com:19302"},
];
const tokenIdPattern = /^[\da-f]{64}$/;
const maxMapBytes = 512 * 1024;
// The map column and room state share D1's 2,000,000-byte row limit.
const maxStateBytes = 1280 * 1024;
const saveEnvelopeBytes = 16 * 1024;
const maxImageBytes = 16 * 1024 * 1024;
const maxTokenBytes = 1280 * 1024;
const maxSessionTokenBytes = MAX_PARTIES * MAX_PARTY_SIZE * maxTokenBytes;
const imageTypes = new Set(["image/png","image/jpeg","image/webp"]);
const headers = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const bytes = (text) => new TextEncoder().encode(text).byteLength;

function reply(value, status = 200, extraHeaders = {}) {
  return Response.json(value,{status,headers:{...headers,...extraHeaders}});
}

const fail = (status,message) => reply({message},status);
const missingRemovalTable = error => /no such table: (?:main\.)?session_removed\b/i.test(error?.message ?? '');
/** Rooms keep working before migration 0016 has been applied: no table means nobody has been removed. */
async function wasRemoved(env, session, controller) {
  try {
    return Boolean(await env.DB.prepare("SELECT 1 AS ok FROM session_removed WHERE session_id=? AND controller=?").bind(session, controller).first());
  } catch (error) {
    if (missingRemovalTable(error)) return false;
    throw error;
  }
}
const removedReply = () => reply({code:"removed",message:"The host removed you from this room."},403);
const roomTooLarge = () => reply({
  code:"room_save_too_large",message:"This room’s save exceeds the size limit. The last action was not saved.",
},413);

/** Fan out a live-room event through the RoomSync Durable Object (best-effort). */
async function notifyRoomSync(env, session, kind, extra = {}) {
  try {
    if (!env.ROOM_SYNC || !session) return;
    const id = env.ROOM_SYNC.idFromName(String(session).toLowerCase());
    const stub = env.ROOM_SYNC.get(id);
    await stub.fetch(new Request("https://room-sync/notify?op=notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: String(session).toLowerCase(), kind, ...extra }),
    }));
  } catch (error) {
    console.error("RoomSync notify failed", error);
  }
}

/** Authorize-then-forward voice into RoomSync (signals/presence live in the DO). */
async function forwardVoiceToRoomSync(env, session, body) {
  if (!env.ROOM_SYNC || !session) return null;
  const id = env.ROOM_SYNC.idFromName(String(session).toLowerCase());
  const stub = env.ROOM_SYNC.get(id);
  return stub.fetch(new Request("https://room-sync/voice?op=voice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId: String(session).toLowerCase(), ...body }),
  }));
}

async function readVoiceInboxFromRoomSync(env, session, controller, after) {
  if (!env.ROOM_SYNC || !session) return null;
  const id = env.ROOM_SYNC.idFromName(String(session).toLowerCase());
  const stub = env.ROOM_SYNC.get(id);
  const url = new URL("https://room-sync/voice-inbox?op=voice-inbox");
  url.searchParams.set("session", String(session).toLowerCase());
  url.searchParams.set("controller", controller);
  if (after !== null && after !== undefined) url.searchParams.set("after", String(after));
  return stub.fetch(new Request(url));
}

/** Short-lived TURN credentials are reusable across joins in the same isolate. */
let turnCache = {at: 0, value: null};
let turnUsageCache = {at: 0, gb: null, ok: false};
const TURN_CACHE_MS = 5 * 60 * 1000;
const TURN_USAGE_CACHE_MS = 15 * 60 * 1000;
const TURN_FREE_GB = 1000;
const GiB = 1024 ** 3;

function turnCapGb(env) {
  const raw = Number(env.TURN_USAGE_CAP_GB);
  // Default 750 GiB ≈ 75% of the shared 1,000 GB Realtime free tier.
  return Number.isFinite(raw) && raw > 0 ? Math.min(raw, TURN_FREE_GB) : 750;
}

function stunOnly(reason, extra = {}) {
  return {iceServers: stunServers, turn: false, turnReason: reason, ...extra};
}

/** Monthly Realtime TURN egress in GiB via GraphQL analytics (Account Analytics token). */
async function turnUsageGb(env) {
  const accountId = env.CF_ACCOUNT_ID;
  const apiToken = env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) return {ok: false, gb: null};
  if (turnUsageCache.ok && Date.now() - turnUsageCache.at < TURN_USAGE_CACHE_MS) {
    return {ok: true, gb: turnUsageCache.gb};
  }
  const now = new Date();
  const from = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01T00:00:00Z`;
  const to = now.toISOString();
  try {
    const response = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: {Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json"},
      body: JSON.stringify({
        query: `query TurnEgress($accountId: String!, $from: String!, $to: String!) {
          viewer {
            accounts(filter: {accountTag: $accountId}) {
              callsTurnUsageAdaptiveGroups(
                filter: {date_geq: $from, date_leq: $to}
                limit: 10000
              ) { sum { egressBytes } }
            }
          }
        }`,
        variables: {accountId, from, to},
      }),
    });
    if (!response.ok) return {ok: false, gb: null};
    const body = await response.json();
    const groups = body?.data?.viewer?.accounts?.[0]?.callsTurnUsageAdaptiveGroups;
    if (!Array.isArray(groups) || body?.errors?.length) return {ok: false, gb: null};
    const bytes = groups.reduce((sum, row) => sum + Number(row?.sum?.egressBytes ?? 0), 0);
    if (!Number.isFinite(bytes)) return {ok: false, gb: null};
    const gb = bytes / GiB;
    turnUsageCache = {at: Date.now(), gb, ok: true};
    return {ok: true, gb};
  } catch {
    return {ok: false, gb: null};
  }
}

async function turnIceServers(env) {
  const keyId = env.TURN_KEY_ID, token = env.TURN_KEY_API_TOKEN;
  if (env.TURN_DISABLED === "1" || env.TURN_DISABLED === "true") {
    return stunOnly("disabled");
  }
  if (!keyId || !token) return stunOnly("missing");

  const cap = turnCapGb(env);
  const usage = await turnUsageGb(env);
  if (usage.ok && usage.gb >= cap) {
    return stunOnly("capped", {turnUsageGb: Math.round(usage.gb * 10) / 10, turnCapGb: cap});
  }

  if (turnCache.value?.turn && Date.now() - turnCache.at < TURN_CACHE_MS) {
    return {
      ...turnCache.value,
      ...(usage.ok ? {turnUsageGb: Math.round(usage.gb * 10) / 10, turnCapGb: cap} : {}),
    };
  }
  try {
    const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
      body: JSON.stringify({ttl: 86400}),
    });
    if (!response.ok) return stunOnly("error");
    const body = await response.json();
    const fromCf = Array.isArray(body?.iceServers) ? body.iceServers.filter(Boolean) : [];
    if (!fromCf.length) return stunOnly("error");
    // Keep public STUN as a fast path; Cloudflare TURN covers hard NAT / symmetric cases.
    const urls = new Set(fromCf.flatMap((server) => [].concat(server.urls ?? [])));
    const iceServers = [
      ...stunServers.filter((server) => !urls.has(server.urls)),
      ...fromCf,
    ];
    turnCache = {at: Date.now(), value: {iceServers, turn: true}};
    return {
      iceServers,
      turn: true,
      ...(usage.ok ? {turnUsageGb: Math.round(usage.gb * 10) / 10, turnCapGb: cap} : {}),
    };
  } catch {
    return stunOnly("error");
  }
}

/** Bind voice/player seat to signed-in account or guest HttpOnly credential — never trust a bare controller UUID. */
async function authorizePlayerSeat(request, env, session, controller) {
  if (typeof controller !== "string" || !uuid.test(controller)) return {error: fail(400, "The player ID was invalid.")};
  if (await wasRemoved(env, session, controller)) {
    return {error: removedReply()};
  }
  const account = await accounts.identity(request, env);
  if (account) {
    if (controller !== account.id) return {error: fail(403, "Reload Wayfarer to use your signed-in profile.")};
    return {account, controller};
  }
  if (await env.DB.prepare("SELECT id FROM account_users WHERE id=?").bind(controller).first()) {
    return {error: fail(403, "Sign in to use this player profile.")};
  }
  const presented = await playerCredentialHash(request);
  const auth = await env.DB.prepare("SELECT credential_hash FROM session_player_auth WHERE session_id=? AND controller=?")
    .bind(session, controller).first();
  if (!auth || !matchesPlayerCredential(auth.credential_hash, presented)) {
    return {error: fail(403, "Join the room from this browser before using that player seat.")};
  }
  return {controller};
}
const record = (value) => value && typeof value === "object" && !Array.isArray(value);
const positive = (value) => Number.isFinite(value) && value > 0;
const alignmentShape = (value) => record(value) && positive(value.width) && positive(value.height) &&
  Number.isFinite(value.x) && Number.isFinite(value.y);

function validMap(map) {
  return record(map) && [map.key,map.title,map.module].every((value) => typeof value === "string") &&
    [map.width,map.height,map.size].every(positive) && Number.isFinite(map.offsetX) && Number.isFinite(map.offsetY) &&
    [map.cellWidth,map.cellHeight].every((cell) => cell == null || positive(cell)) &&
    (!map.sourceGrid || alignmentShape(map.sourceGrid) && positive(map.sourceGrid.divisions)) &&
    [map.cols,map.rows].every((value) => Number.isInteger(value) && value > 0) && map.cols*map.rows <= 90000 &&
    (map.floorRows==null || record(map.floorRows) && Object.entries(map.floorRows).every(([row,spans]) =>
      /^\d+$/.test(row) && Number(row)<map.rows && Array.isArray(spans) && spans.length<=map.cols &&
      spans.every(span=>Array.isArray(span) && span.length===2 && span.every(Number.isInteger) &&
        span[0]>=0 && span[0]<=span[1] && span[1]<map.cols))) &&
    Array.isArray(map.regions) && map.regions.every((region) => record(region) && Array.isArray(region.points) &&
      region.points.every((point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)));
}

function validRoom(room) {
  return room==null || record(room) && typeof room.name==='string' && room.name.trim().length>0 && room.name.length<=80 &&
    !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(room.name) &&
    [room.adventure,room.adventureName,room.hubSession].every(value=>value==null || typeof value==='string' && value.length<=160) &&
    (room.kind==null || room.kind==='hub' || room.kind==='campaign') &&
    (room.hubSession==null || uuid.test(room.hubSession)) &&
    (room.expeditionPartyIds==null || Array.isArray(room.expeditionPartyIds) && room.expeditionPartyIds.length>=1 &&
      room.expeditionPartyIds.length<=2 && new Set(room.expeditionPartyIds).size===room.expeditionPartyIds.length &&
      room.expeditionPartyIds.every(id=>typeof id==='string' && /^party-\d{1,8}$/.test(id))) &&
    [room.createdAt,room.updatedAt].every(value=>value==null || Number.isSafeInteger(value) && value>0);
}

const optionalRange=(o,k,min,max)=>o[k]==null || Number.isFinite(o[k]) && o[k]>=min && o[k]<=max;
function validCampAmbushes(ambushes){
  return ambushes==null || record(ambushes) && Object.keys(ambushes).length<=200 && Object.entries(ambushes).every(([key,entry])=>
    key.length<=300 && record(entry) && Array.isArray(entry.foes) && entry.foes.length<=40 && entry.foes.every(id=>typeof id==='string' && id.length<=200) &&
    Array.isArray(entry.cells) && entry.cells.length<=25 && entry.cells.every(cell=>typeof cell==='string' && /^\d{1,6}:\d{1,6}$/.test(cell)) &&
    record(entry.shelter) && Number.isFinite(entry.shelter.altitude));
}
function validRest(rest){return rest==null||record(rest)&&(rest.shortUsed==null||Number.isInteger(rest.shortUsed)&&rest.shortUsed>=0&&rest.shortUsed<=2)&&(rest.encounterProgress==null||record(rest.encounterProgress)&&Object.keys(rest.encounterProgress).length<=200&&Object.values(rest.encounterProgress).every(n=>Number.isFinite(n)&&n>=0&&n<1e9))&&(rest.tableChoices==null||record(rest.tableChoices)&&Object.keys(rest.tableChoices).length<=200&&Object.values(rest.tableChoices).every(id=>typeof id==='string'&&id.length<=300))&&validCampAmbushes(rest.ambushes);}
function validVision(v){return v==null || record(v) && (v.enabled==null || typeof v.enabled==='boolean') && optionalRange(v,'range',0,300) && optionalRange(v,'angle',1,360) && optionalRange(v,'facing',0,360);}
function validWalls(v){return v==null || record(v) && (v.sceneLighting==null || validAdventureLighting(v.sceneLighting)) && (v.encounterDraft==null || validEncounterDraft(v.encounterDraft)) && ['walls','doors'].every(type=>v[type]==null || Array.isArray(v[type]) && v[type].length<=2000 && v[type].every(s=>record(s) && ['x1','y1','x2','y2'].every(k=>Number.isFinite(s[k]) && Math.abs(s[k])<=90000) && (type!=='doors' || typeof s.id==='string' && ['open','closed','locked','secret','window'].includes(s.state))));}
function validFogSettings(v){return v==null || record(v) && ['sharedVision','remember','blockMovement'].every(k=>v[k]==null || typeof v[k]==='boolean') && optionalRange(v,'opacity',0,1) && optionalRange(v,'exploredOpacity',0,1) && optionalRange(v,'softness',0,5);}

// The scenery a floor keeps when the party travels on: the client's own list, so the two cannot drift.
const sceneKeys=new Set(sceneFields);
function validPartySizes(actors,room) {
  const counts = new Map(), limit = partyRosterLimit(room);
  for (const actor of actors) {
    if (!isPlayerCharacter(actor) || actor.replacedBy || actor.removedByHost) continue;
    const party = actorPartyId(actor), count=(counts.get(party) ?? 0)+1;
    if (count > limit) return false;
    counts.set(party,count);
  }
  return true;
}
function validPlayerInspiration(offer,actors) {
  if (offer == null) return true;
  return record(offer) && uuid.test(offer.id) && uuid.test(offer.originSeat) &&
    typeof offer.mapKey === "string" && offer.mapKey.length <= 200 &&
    Number.isSafeInteger(offer.round) && offer.round >= 0 && Number.isSafeInteger(offer.deadline) &&
    Number.isSafeInteger(offer.seed) && offer.seed >= 0 && offer.seed <= 0xffffffff &&
    Array.isArray(offer.answers) && offer.answers.length <= 64 &&
    record(offer.offer) && ["inspiration","empowered"].includes(offer.offer.kind) &&
    actors.some(actor=>actor.id===offer.offer.actorId && actor.side==="party") &&
    record(offer.recipe) && ["strike","spell","class"].includes(offer.recipe.kind) &&
    actors.some(actor=>actor.id===offer.recipe.actorId && actor.side==="party") &&
    bytes(JSON.stringify(offer)) <= 32768;
}

function validState(state) {
  const battle = state?.battle;
  const alignment = state?.alignment;
  const parleys=battle?.parley;
  return record(state) && validAdventureDelta(battle) &&
    (parleys==null || record(parleys) && Object.keys(parleys).length<=32 && Object.entries(parleys).every(([key,entry])=>validParleyRecord(key,entry))) && validRoom(state?.room) && validRest(battle?.rest) && (battle?.spellRules==null || validRuleSet(battle.spellRules)) && (state.currentMap==null || validMap(state.currentMap)) &&
    (state.world==null || state.currentMap && record(state.world) && state.world.version===1 && record(state.world.maps) && Object.keys(state.world.maps).length<=128 && Object.values(state.world.maps).every(scene=>record(scene) && scene.battle==null && scene.actors==null && (scene.map==null || validMap(scene.map)) && (scene.environment==null || record(scene.environment) && Object.keys(scene.environment).every(key=>sceneKeys.has(key)) && validWalls(scene.environment.wallData)))) && record(battle) && Array.isArray(battle.actors) && battle.actors.length <= 500 &&
    battle.actors.every((actor) => record(actor) && typeof actor.id === "string" && typeof actor.name === "string" &&
      validVision(actor.vision) && [actor.hp,actor.maxHp,actor.ac,actor.speed].every(Number.isFinite) && ["party","hostile","neutral"].includes(actor.side) &&
      (actor.partyId == null || actor.side === "party" && typeof actor.partyId === "string" && /^party-\d+$/.test(actor.partyId) && actor.partyId.length <= 16) &&
      [actor.tempHp,actor.successes,actor.failures].every((value) => value == null || Number.isFinite(value)) &&
      (actor.tokenImage == null || actor.side === "party" && typeof actor.tokenImage === "string" && tokenIdPattern.test(actor.tokenImage)) &&
      (actor.pixelArt == null || actor.side === "party" && validPixelArt(actor.pixelArt)) &&
      (actor.initiativeRoll == null || Number.isFinite(actor.initiativeRoll)) &&
      [actor.x,actor.y].every((value) => value == null || Number.isInteger(value)) &&
      [actor.attacks,actor.spells].every(Array.isArray) && record(actor.slots)) &&
    validPartySizes(battle.actors,state.room) && validPlayerInspiration(battle.playerInspiration,battle.actors) &&
    Array.isArray(battle.order) && battle.order.every((id) => typeof id === "string") &&
    (battle.parties==null || Array.isArray(battle.parties) && battle.parties.length<=4 && battle.parties.every(party=>record(party)&&typeof party.id==='string'&&/^party-\d+$/.test(party.id)&&typeof party.name==='string'&&party.name.length>0&&party.name.length<=40)) &&
    (battle.truceVotes==null || record(battle.truceVotes)&&Object.keys(battle.truceVotes).length<=16&&Object.entries(battle.truceVotes).every(([id,vote])=>battle.actors.some(actor=>actor.id===id&&actor.side==='party')&&vote===true)) &&
    (battle.combatKind==null || ['pvp','encounter'].includes(battle.combatKind)) &&
    (battle.controllers==null || record(battle.controllers)&&Object.keys(battle.controllers).length<=MAX_PARTIES*MAX_PARTY_SIZE&&Object.entries(battle.controllers).every(([id,controller])=>battle.actors.some(actor=>actor.id===id&&actor.side==='party')&&typeof controller==='string'&&uuid.test(controller))) &&
    validWalls(battle.wallData) && validFogSettings(battle.fogSettings) &&
    (battle.fogEnabled==null || typeof battle.fogEnabled==='boolean') &&
    (battle.fogMemoryByActor==null || record(battle.fogMemoryByActor) && Object.keys(battle.fogMemoryByActor).length<=500 && Object.entries(battle.fogMemoryByActor).every(([id,m])=>battle.actors.some(a=>a.id===id && a.side==='party') && record(m) && validFogMemory(m))) &&
    (battle.fogMemory == null || validFogMemory(battle.fogMemory)) &&
    (battle.explored == null || Array.isArray(battle.explored) && battle.explored.length <= 4096 &&
      battle.explored.every((key) => typeof key === "string" && /^\d+:\d+$/.test(key))) &&
    Array.isArray(battle.log) && battle.log.every((line) => typeof line === "string") && record(battle.terrain) &&
    Number.isInteger(battle.round) && battle.round >= 0 && Number.isInteger(battle.turn) &&
    (!alignment || alignmentShape(alignment));
}

function validFogMemory(memory) {
  const {cols,rows,data} = memory;
  if (![cols,rows].every((value) => Number.isInteger(value) && value > 0) || cols*rows > 90000 || typeof data !== "string") return false;
  const bytes = Math.ceil(cols*rows/8);
  if (data.length !== Math.ceil(bytes/3)*4 || !/^[\da-z+/]+={0,2}$/i.test(data)) return false;
  try {return atob(data).length === bytes;} catch {return false;}
}

async function boundedBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) return new Blob(chunks);
    size += value.byteLength;
    if (size > limit) {await reader.cancel(); return null;}
    chunks.push(value);
  }
}

const tokenKey = (session,id) => `tokens/${session}/${id}`;

// Pages can share images through D1 when no R2 bucket is configured.
// Chunking keeps each row below D1's limit and bounds download memory.
function imageStore(env) {
  if(env.BUCKET) return env.BUCKET;
  const db=env.DB,chunkSize=512*1024;
  return {
    async put(key,data,{httpMetadata}) {
      if(await db.prepare('SELECT asset_id FROM session_images WHERE asset_key=?').bind(key).first()) return;
      const blob=new Blob([data]),id=crypto.randomUUID(),count=Math.ceil(blob.size/chunkSize);
      try {
        for(let start=0;start<count;start+=4) {
          const statements=[];
          for(let part=start;part<Math.min(count,start+4);part++) statements.push(db.prepare('INSERT INTO session_image_chunks (asset_id,part,body) VALUES (?,?,?)')
            .bind(id,part,await blob.slice(part*chunkSize,(part+1)*chunkSize).arrayBuffer()));
          await db.batch(statements);
        }
        await db.prepare('INSERT INTO session_images (asset_key,asset_id,content_type,chunk_count) VALUES (?,?,?,?) ON CONFLICT (asset_key) DO NOTHING').bind(key,id,httpMetadata.contentType,count).run();
        const stored=await db.prepare('SELECT asset_id FROM session_images WHERE asset_key=?').bind(key).first();
        if(stored.asset_id!==id) await db.prepare('DELETE FROM session_image_chunks WHERE asset_id=?').bind(id).run();
      } catch(error) {await db.prepare('DELETE FROM session_image_chunks WHERE asset_id=?').bind(id).run();throw error;}
    },
    async get(key) {
      const row=await db.prepare('SELECT asset_id,content_type,chunk_count FROM session_images WHERE asset_key=?').bind(key).first();
      if(!row) return null;
      let part=0;
      const body=new ReadableStream({async pull(controller) {
        try {
          if(part>=row.chunk_count) {controller.close();return;}
          const bytes=await db.prepare('SELECT body FROM session_image_chunks WHERE asset_id=? AND part=?').bind(row.asset_id,part++).first('body');
          if(bytes==null) throw new Error('Shared image chunk missing.');
          controller.enqueue(new Uint8Array(bytes));
        } catch(error) {controller.error(error);}
      }});
      return {body,httpMetadata:{contentType:row.content_type}};
    },
    async delete(key) {
      await db.batch([
        db.prepare('DELETE FROM session_image_chunks WHERE asset_id IN (SELECT asset_id FROM session_images WHERE asset_key=?)').bind(key),
        db.prepare('DELETE FROM session_images WHERE asset_key=?').bind(key),
      ]);
    },
  };
}

async function validToken(blob, id) {
  if (!(blob instanceof Blob) || !imageTypes.has(blob.type) || !blob.size || blob.size > maxTokenBytes) return false;
  const data = new Uint8Array(await blob.arrayBuffer());
  const signature = (offset,length) => String.fromCharCode(...data.subarray(offset,offset+length));
  if (blob.type === "image/webp" && (signature(0,4) !== "RIFF" || signature(8,4) !== "WEBP")) return false;
  if (blob.type === "image/png" && (data[0] !== 137 || signature(1,3) !== "PNG")) return false;
  if (blob.type === "image/jpeg" && (data[0] !== 255 || data[1] !== 216 || data[2] !== 255)) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",data));
  return id === Array.from(hash,(byte) => byte.toString(16).padStart(2,"0")).join("");
}

async function sessionToken(request, env, session, id) {
  const key = tokenKey(session,id);
  if (request.method === "GET") {
    const image = await imageStore(env).get(key);
    return image ? new Response(image.body,{headers:{...headers,"Content-Type":image.httpMetadata.contentType}}) : fail(404,"No shared token image.");
  }
  if (request.method !== "PUT") return fail(405,"This action is unavailable.");
  if (!await env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(session).first()) {
    return fail(404,"This session could not be found.");
  }
  const body = await boundedBody(request,maxTokenBytes);
  const blob = body?.slice(0,body.size,request.headers.get("Content-Type") ?? "");
  if (!await validToken(blob,id)) return fail(400,"Choose a valid PNG, JPEG, or WebP token image.");
  await imageStore(env).put(key,await blob.arrayBuffer(),{httpMetadata:{contentType:blob.type}});
  return new Response(null,{status:204,headers});
}

async function announceExpeditionOpened(env,hubId,plan,adventure) {
  for (let attempt=0; attempt<5; attempt++) {
    const hub = await env.DB.prepare("SELECT state,revision,artwork_type FROM game_sessions WHERE id=?").bind(hubId).first();
    if (!hub) return;
    const state = JSON.parse(hub.state), plans = state.battle.story?.hubExpeditions;
    const assigned = plan.partyIds.map(partyId=>plans?.[hubExpeditionKey(adventure,partyId)]);
    if (!assigned.every(entry=>entry?.id===plan.id) || assigned.every(entry=>entry.openedAt)) return;
    const openedAt = Date.now();
    for (const entry of assigned) entry.openedAt ??= openedAt;
    const saved = await env.DB.prepare("UPDATE game_sessions SET state=?,revision=revision+1 WHERE id=? AND revision=?")
      .bind(JSON.stringify(state),hubId,hub.revision).run();
    if (saved.meta?.changes) {
      await notifyRoomSync(env, hubId, "state", {
        revision: hub.revision + 1,
        state,
        hasArtwork: Boolean(hub.artwork_type),
      });
      return;
    }
  }
}

async function create(request, env) {
  const multipart = request.headers.get("Content-Type")?.startsWith("multipart/form-data;");
  const body = await boundedBody(request,maxMapBytes + maxStateBytes + saveEnvelopeBytes + (multipart ? maxImageBytes + maxSessionTokenBytes + 65536 : 0));
  if (!body) return fail(413,"The map or artwork is too large to share.");
  let input, artwork, form;
  try {
    if (multipart) {
      form = await new Response(body,{headers:{"Content-Type":request.headers.get("Content-Type")}}).formData();
      input = JSON.parse(form.get("session"));
      artwork = form.get("artwork");
    } else input = JSON.parse(await body.text());
  } catch {return fail(400,"The session could not be read.");}
  if (!validMap(input?.map) || !validState(input?.state)) return fail(400,"The encounter could not be shared.");
  if(input.state.room) input.state.room={...input.state.room,name:input.state.room.name.trim(),createdAt:Date.now(),updatedAt:Date.now()};
  // Public player identifiers are display/control metadata, never deletion credentials.
  if(input.state.room)delete input.state.room.ownerController;
  const room = input.state.room;
  const account=await accounts.identity(request,env);
  const creator=account?.id ?? (typeof input.controller==='string' && uuid.test(input.controller) ? input.controller : undefined);
  input.state.battle.sheetOwners=Object.fromEntries(input.state.battle.actors.filter(isPlayerCharacter)
    .map(actor=>[actor.id,creator]).filter(([,owner])=>owner));
  delete input.state.battle.sheetEditors;
  // Only whoever opens a room can start it as its DM, and taverns have none.
  if (input.state.battle.dm!==undefined && (room?.kind==="hub" || !creator || input.state.battle.dm!==creator)) delete input.state.battle.dm;
  let id = crypto.randomUUID(), departure;
  if (room?.kind==="hub" && (input.freshHub || input.testHub) && (!account || !accounts.isAdminEmail(env,account.email))) {
    return fail(403, input.testHub ? "Only an admin can create a test tavern." : "Only an admin can create an extra tavern.");
  }
  if (room?.kind==="hub" && account && !input.testHub && !input.freshHub) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("wayfarer:home-tavern:"+account.id)));
    const key = Array.from(digest.slice(0,16),byte=>byte.toString(16).padStart(2,"0")).join("");
    id = [key.slice(0,8),key.slice(8,12),key.slice(12,16),key.slice(16,20),key.slice(20)].join("-");
    const home = await env.DB.prepare("SELECT id,revision FROM game_sessions WHERE id=?").bind(id).first();
    if (home) return reply(home);
    const existing = await env.DB.prepare(`SELECT s.id,s.revision FROM game_sessions s
      WHERE json_extract(s.state,'$.room.kind')='hub' AND
      (EXISTS(SELECT 1 FROM account_rooms ar WHERE ar.room_id=s.id AND ar.user_id=?)
       OR EXISTS(SELECT 1 FROM session_players p WHERE p.session_id=s.id AND p.controller=?))
      ORDER BY COALESCE(json_extract(s.state,'$.room.updatedAt'),0) DESC LIMIT 1`).bind(account.id,account.id).first();
    if (existing) return reply(existing);
  }
  if (input.expeditionId != null) {
    if (typeof input.expeditionId!=='string' || !uuid.test(input.expeditionId) ||
        room?.kind!=='campaign' || !room.hubSession || !room.expeditionPartyIds ||
        !["LMoP","WDMM","Delve"].includes(room.adventure) || input.map.module!==room.adventure || artwork) {
      return fail(400,"The expedition departure is invalid.");
    }
    const seat = await authorizePlayerSeat(request,env,room.hubSession,input.controller);
    if (seat.error) return seat.error;
    const row = await env.DB.prepare("SELECT state FROM game_sessions WHERE id=?").bind(room.hubSession).first();
    if (!row) return fail(404,"The tavern room could not be found.");
    const hub = JSON.parse(row.state);
    const plans = hub.battle.story?.hubExpeditions;
    const plan = plans?.[hubExpeditionKey(room.adventure,room.expeditionPartyIds[0])];
    if (hub.room?.kind!=='hub' || plan?.id!==input.expeditionId ||
        JSON.stringify(plan.partyIds)!==JSON.stringify(room.expeditionPartyIds) ||
        !plan.partyIds.every(party=>plans[hubExpeditionKey(room.adventure,party)]?.id===plan.id)) {
      return fail(409,"The party’s departure changed. Return to the tavern and try again.");
    }
    if (room.adventure==="Delve" && plan.roster) {
      const partyId=plan.partyIds[0],all=delveRoster(hub.battle,partyId,hub.currentMap?.key),staying=plan.staying ?? [];
      if (!Array.isArray(staying)) return fail(400,"The delve roster is invalid.");
      const roster=all.filter(member=>!staying.includes(member.id));
      if (plan.partyIds.length!==1 || new Set(staying).size!==staying.length ||
          staying.some(id=>!all.some(member=>member.id===id && member.controller)) ||
          !sameDelveRoster(plan.roster,roster) || roster.some(entry=>entry.scene!==gatherScene(plan.site,DRIFTWOOD))) {
        return fail(409,"The party changed. Reset the ready check at the delve board.");
      }
    }
    const members = hub.battle.actors.filter(actor=>actor.side==='party' && !actor.dead && plan.partyIds.includes(actor.partyId ?? 'party-1') &&
      (room.adventure!=="Delve" || !plan.staying?.includes(actor.id)));
    const eligible = new Map(members.map(actor=>[actor.id, hub.battle.controllers?.[actor.id]]));
    if (!members.some(actor=>hub.battle.controllers?.[actor.id]===seat.controller)) {
      return fail(403,"Claim a character in this party before departing.");
    }
    if (room.adventure==="WDMM" && (!members.some(actor=>isPlayerCharacter(actor) && actor.id===plan.fare?.actorId &&
        eligible.get(actor.id)===seat.controller) || plan.fare.copper!==WELL_FARE*members.filter(isPlayerCharacter).length)) {
      return fail(403,"The player covering the well fare must open the new expedition.");
    }
    const incoming = input.state.battle.actors.filter(actor=>actor.side==='party');
    if (incoming.length!==eligible.size || new Set(incoming.map(actor=>actor.id)).size!==eligible.size ||
        incoming.some(actor=>!eligible.has(actor.id) || input.state.battle.controllers?.[actor.id]!==eligible.get(actor.id))) {
      return fail(409,"The party roster changed. Reopen the expedition from the tavern.");
    }
    input.state.battle.sheetOwners=Object.fromEntries(members.filter(isPlayerCharacter)
      .map(actor=>[actor.id,characterSheetOwner(hub.battle,actor.id)]).filter(([,owner])=>owner));
    input.state.battle.sheetEditors=Object.fromEntries(members.filter(isPlayerCharacter)
      .map(actor=>[actor.id,characterSheetEditors(hub.battle,actor.id)]).filter(([,editors])=>editors.length));
    id = plan.id;
    departure = {hubId:room.hubSession,plan,adventure:room.adventure};
    const saved = await env.DB.prepare("SELECT revision FROM game_sessions WHERE id=?").bind(id).first();
    if (saved) {
      await announceExpeditionOpened(env,departure.hubId,departure.plan,departure.adventure);
      return reply({id,revision:saved.revision});
    }
  }
  const fullMap = JSON.stringify(input.map);
  const state = JSON.stringify(compactRoomSnapshot(input.state));
  if (bytes(state) > maxStateBytes) return roomTooLarge();
  if (bytes(fullMap) > maxMapBytes) return fail(413,"The map layout is too large to share.");
  const map = storedSessionMap(input.map,input.state,fullMap);
  if (artwork && (!(artwork instanceof Blob) || !imageTypes.has(artwork.type) || artwork.size > maxImageBytes || !artwork.size)) {
    return fail(400,"Choose a PNG, JPEG, or WebP map image up to 16 MB.");
  }
  const tokens = new Map();
  let total = 0;
  const referenced = new Set(input.state.battle.actors.map(({tokenImage}) => tokenImage).filter(Boolean));
  for (const hash of referenced) {
    const blob = form?.get("token-"+hash);
    if (!await validToken(blob,hash)) return fail(400,"One of the character token images could not be shared.");
    total += blob.size;
    if (total > maxSessionTokenBytes) return fail(413,"The party’s token images are too large to share together.");
    tokens.set(hash,blob);
  }
  const owner=await newRoomOwner(request);
  const uploaded = [];
  try {
    if (artwork) {
      await imageStore(env).put(id,await artwork.arrayBuffer(),{httpMetadata:{contentType:artwork.type}});
      uploaded.push(id);
    }
    for (const [hash,blob] of tokens) {
      const key = tokenKey(id,hash);
      await imageStore(env).put(key,await blob.arrayBuffer(),{httpMetadata:{contentType:blob.type}});
      uploaded.push(key);
    }
    const inserted = await env.DB.prepare("INSERT INTO game_sessions (id,map,state,artwork_type,owner_key_hash) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING")
      .bind(id,map,state,artwork?.type ?? null,owner.hash).run();
    if (inserted.meta?.changes === 0) {
      const saved = await env.DB.prepare("SELECT revision FROM game_sessions WHERE id=?").bind(id).first();
      if (departure) await announceExpeditionOpened(env,departure.hubId,departure.plan,departure.adventure);
      return reply({id,revision:saved.revision});
    }
    if(account)await accounts.addRoom(env,account,id,true);
    if(input.private===true)await env.DB.prepare("INSERT OR IGNORE INTO private_rooms(room_id) VALUES (?)").bind(id).run();
  } catch (error) {
    if (!input.expeditionId) await Promise.allSettled(uploaded.map((key) => imageStore(env).delete(key)));
    throw error;
  }
  if (departure) await announceExpeditionOpened(env,departure.hubId,departure.plan,departure.adventure);
  return Response.json({id,revision:0},{status:201,headers:{...headers,"Set-Cookie":owner.cookie}});
}

function storedSessionMap(map,state,serialized){
  if(map.module!=='Delve'||state.currentMap?.module!=='Delve'||map.key!==state.currentMap.key)return serialized;
  return JSON.stringify({id:map.id,key:map.key,title:map.title,module:map.module});
}

async function get(env, id, after) {
  if (after === null) {
    const row = await env.DB.prepare("SELECT map,state,revision,artwork_type FROM game_sessions WHERE id=?").bind(id).first();
    if (!row) return fail(404,"This session could not be found. Check the invitation link.");
    const state=JSON.parse(row.state);return reply({map:state.currentMap ?? JSON.parse(row.map),state,revision:row.revision,hasArtwork:Boolean(row.artwork_type)});
  }
  if (!/^\d+$/.test(after) || !Number.isSafeInteger(Number(after))) return fail(400,"The session revision was invalid.");
  const row = await env.DB.prepare("SELECT CASE WHEN revision>? THEN state END AS state,revision FROM game_sessions WHERE id=?").bind(Number(after),id).first();
  if(!row)return fail(404,'This adventure room was deleted or is no longer available.');
  return row.revision>Number(after) ? reply({state:JSON.parse(row.state),revision:row.revision}) : new Response(null,{status:204,headers});
}

async function freeResurrectionEnabled(env) {
  const row = await env.DB.prepare("SELECT enabled FROM game_settings WHERE key='free-resurrection'").first();
  return row?.enabled === 1;
}

async function gameSettingsRequest(request, env) {
  if (request.method === "GET") return reply({freeResurrection:await freeResurrectionEnabled(env)});
  if (request.method !== "PUT") return fail(405,"This action is unavailable.");
  const account = await accounts.identity(request,env);
  if (!account || !accounts.isAdminEmail(env,account.email)) return fail(403,"Only an admin can change demo settings.");
  const body = await boundedBody(request,1024);
  if (!body) return fail(413,"The game setting is too large.");
  let value;
  try {value=(await new Response(body).json())?.freeResurrection;} catch {return fail(400,"The game setting could not be read.");}
  if (typeof value !== "boolean") return fail(400,"Choose whether free resurrection is on or off.");
  await env.DB.prepare("UPDATE game_settings SET enabled=? WHERE key='free-resurrection'").bind(Number(value)).run();
  return reply({freeResurrection:value});
}

async function linkedResurrectionWasSaved(env,id,original,old,next,controller) {
  const room = original.room;
  const linked = room?.hubSession ? [room.hubSession] : room?.kind==="hub"
    ? hubExpeditionsForParty(original.battle,actorPartyId(old)).map(plan=>plan.id) : [];
  for (const roomId of linked) {
    const prior = await env.DB.prepare("SELECT state FROM game_sessions WHERE id=?").bind(roomId).first();
    if (!prior) continue;
    const state = JSON.parse(prior.state);
    if (room?.hubSession ? state.room?.kind!=="hub" : state.room?.hubSession!==id) continue;
    if (state.battle.controllers?.[next.id]===controller && state.battle.actors.some(actor=>
      actor.id===next.id && !actor.dead && actor.hp>0 && actor.resurrectedAt===next.resurrectedAt)) return true;
  }
  return false;
}

// The spells that may bring a teammate back, mirroring their entries in the spell library.
const revivalSpells={
  'phb|revivify':{level:3,within:60,costCp:30000},
  'phb|raise dead':{level:5,within:10*86400,costCp:50000},
  'phb|resurrection':{level:7,within:100*365*86400,costCp:100000,fullHp:true},
  'phb|true resurrection':{level:9,within:200*365*86400,costCp:2500000,fullHp:true},
};
function validRevivifySave(original,incoming,old,next,seat,command) {
  const intent=command?.intent,revival=revivalSpells[intent?.spell];
  if (intent?.action!=='spell' || !revival || !Array.isArray(intent.targets) || intent.targets.length!==1 ||
      intent.targets[0]!==old.id || !validateCommandEnvelope(command).ok || !Number.isInteger(intent.slot) ||
      intent.slot<revival.level || intent.slot>9 || old.replacedBy || old.dismissed || old.escaped || old.missingVitalParts ||
      old.deathCause==='old age' || old.carriedBy || old.draggedBy || next.hp!==(revival.fullHp ? next.maxHp : 1) ||
      next.x!==old.x || next.y!==old.y || next.sceneKey!==old.sceneKey) return false;
  const previous=original.battle,author=previous.actors.find(actor=>actor.id===intent.actor);
  const caster=incoming.actors.find(actor=>actor.id===intent.actor);
  if (!author || !caster || author.dead || !(author.hp>0) || author.dragging ||
      previous.controllers?.[author.id]!==seat || incoming.controllers?.[author.id]!==seat ||
      previous.controllers?.[old.id]!==incoming.controllers?.[old.id] ||
      !actorPartyId(author) || actorPartyId(author)!==actorPartyId(old) ||
      !author.spells?.some(spell=>spell.reference===intent.spell && spell.edition==='2014' && spell.level===revival.level && spell.prepared!==false)) return false;
  const focus=original.currentMap?.key;
  const scene=author.sceneKey ?? focus;
  const age=deathAge(previous,old);
  const distant=intent.metamagic==='distant';
  const points=author.resources?.['sorcery-points']?.current;
  if(distant && (!(points>0) || caster.resources?.['sorcery-points']?.current!==points-1)) return false;
  const reach=distant ? 6 : 1;
  if ((old.sceneKey ?? focus)!==scene || scene!==focus && !original.world?.maps?.[scene]?.map ||
      ![old.x,old.y,author.x,author.y].every(Number.isInteger) || age<0 || age>revival.within ||
      Math.max(Math.abs(author.x-old.x),Math.abs(author.y-old.y))>reach) return false;
  const pact=intent.slotPool==='pact';
  const previousPool=pact ? author.resources?.pactMagic : author.slots?.[intent.slot];
  const updatedPool=pact ? caster.resources?.pactMagic : caster.slots?.[intent.slot];
  if (pact && previousPool?.slotLevel!==intent.slot || !(previousPool?.current>0) ||
      updatedPool?.current!==previousPool.current-1) return false;
  const expected=structuredClone(author),payment=diamondPayment(expected,revival.costCp);
  if (!payment) return false;
  consumeDiamonds(expected,payment);
  return JSON.stringify(expected.items)===JSON.stringify(caster.items);
}

async function update(request, env, id) {
  const body = await boundedBody(request,maxStateBytes + saveEnvelopeBytes);
  if (!body) return roomTooLarge();
  let input;
  try {input = JSON.parse(await body.text());} catch {return fail(400,"The update could not be read.");}
  if (!Number.isSafeInteger(input?.revision) || input.revision < 0 || !validState(input.state)) {
    return fail(400,"The update was invalid.");
  }
  if (typeof input.controller==='string' && await wasRemoved(env,id,input.controller)) return removedReply();
  if (input.command?.intent?.action === 'undo-move') return fail(400,"Undo Move is no longer available.");
  const metadata=await env.DB.prepare("SELECT revision,artwork_type,json_extract(state,'$.room') AS room,json_extract(map,'$.module') AS adventure,json_extract(state,'$.world.version') AS worldVersion,json_extract(state,'$.currentMap.key') AS currentMapKey,json_extract(state,'$.battle.controllers') AS controllers,json_extract(state,'$.battle.dm') AS dm,json_extract(state,'$.battle.sheetOwners') AS sheetOwners,json_extract(state,'$.battle.story.delveRun.removedCharacters') AS removedDelvers,json_extract(state,'$.battle.sheetEditors') AS sheetEditors,json_extract(state,'$.battle.sheets') AS sheets,json_extract(state,'$.battle.round') AS round,json_extract(state,'$.battle.pausedAt') AS pausedAt,json_extract(state,'$.battle.pausedMs') AS pausedMs,json_extract(state,'$.battle.playerInspiration') AS playerInspiration,json_extract(state,'$.battle.parley') AS parley,json_extract(state,'$.battle.story.delve') AS delve,json_extract(state,'$.battle.story.hubExpeditions') AS expeditions FROM game_sessions WHERE id=?").bind(id).first();
  // Reconcile a stale snapshot before semantic/auth checks: those checks compare
  // against current controllers and would otherwise report a misleading 403.
  // Command retries may keep an older observed revision; honor a matching receipt first.
  if (metadata && metadata.revision !== input.revision) {
    if (input.command != null) {
      const replay = await replayCommandReceipt(env, id, input);
      if (replay) return replay;
    }
    const current=await env.DB.prepare("SELECT state,revision FROM game_sessions WHERE id=?").bind(id).first();
    if (!current) return fail(404,"This session could not be found.");
    return reply({state:JSON.parse(current.state),revision:current.revision},409);
  }
  const incoming = input.state.battle;
  if (metadata?.pausedAt) return fail(423,"The room is paused.");
  if (metadata && (metadata.dm ?? null) !== (incoming.dm ?? null)) {
    // The DM can step down; only the room's creator can take an empty DM's seat.
    const seat = await authorizePlayerSeat(request,env,id,input.controller);
    if (seat.error) return seat.error;
    const owner = await env.DB.prepare("SELECT user_id FROM account_rooms WHERE room_id=? AND role='owner'").bind(id).first();
    const mayTake = !metadata.dm && incoming.dm === seat.controller && input.state.room?.kind !== "hub" && (!owner || owner.user_id === seat.account?.id);
    const mayLeave = metadata.dm === seat.controller && incoming.dm === undefined;
    if (!mayTake && !mayLeave) return fail(403,"Only the room’s creator can be its DM.");
  }
  if (incoming.pausedAt || (incoming.pausedMs ?? 0) !== (metadata?.pausedMs ?? 0)) {
    return fail(400,"Use the room pause control to pause or resume.");
  }
  if (metadata?.removedDelvers) {
    const removed=JSON.parse(metadata.removedDelvers);
    if (incoming.actors.some(actor=>removed.includes(actor.id) && !(actor.removedByHost && actor.dismissed && actor.dead))) {
      return fail(403,"That character was removed from this delve.");
    }
    const run=(incoming.story ??= {}).delveRun ??= {id:metadata.currentMapKey?.replace(/^delve-/,'')};
    run.removedCharacters=removed;
  } else if (incoming.story?.delveRun) delete incoming.story.delveRun.removedCharacters;
  const candidateReplacements = incoming.actors.filter(actor=>actor.replacementFor && incoming.controllers?.[actor.id]);
  const candidateResurrections = incoming.actors.filter(actor=>Number.isSafeInteger(actor.resurrectedAt) && actor.hp>0 && !actor.dead);
  if (candidateReplacements.length || candidateResurrections.length) {
    const prior = await env.DB.prepare("SELECT state,revision FROM game_sessions WHERE id=?").bind(id).first();
    if (!prior) return fail(404,"This session could not be found.");
    if (prior.revision!==input.revision) return reply({state:JSON.parse(prior.state),revision:prior.revision},409);
    const original = JSON.parse(prior.state), previous = original.battle;
    for (const next of candidateResurrections) {
      const old = previous.actors.find(actor=>actor.id===next.id);
      if (!old?.dead) continue;
      if (next.resurrectedAt <= Math.max(old.defeatedAt ?? 0,old.resurrectedAt ?? 0)) {
        return fail(400,"That resurrection is older than the saved death. Reopen the recovery screen.");
      }
      const seat = await authorizePlayerSeat(request,env,id,input.controller);
      if (seat.error) return seat.error;
      if (validRevivifySave(original,incoming,old,next,seat.controller,input.command)) continue;
      if (old.replacedBy || previous.controllers?.[old.id]!==seat.controller ||
          incoming.controllers?.[next.id]!==seat.controller) {
        return fail(403,"Only the player who holds that fallen character’s seat can resurrect them.");
      }
      if (!await freeResurrectionEnabled(env) && !await linkedResurrectionWasSaved(env,id,original,old,next,seat.controller)) {
        return fail(403,"Free resurrection is turned off.");
      }
    }
    for (const next of candidateReplacements) {
      if (previous.actors.some(actor=>actor.id===next.id && actor.replacementFor===next.replacementFor)) continue;
      // Coming back from an arena bout, a replacement who sat it out is no newcomer.
      if (original.bout?.battle.actors.some(actor=>actor.id===next.id && actor.replacementFor===next.replacementFor)) continue;
      const seat = await authorizePlayerSeat(request,env,id,input.controller);
      if (seat.error) return seat.error;
      const old = previous.actors.find(actor=>actor.id===next.replacementFor);
      const corpse = incoming.actors.find(actor=>actor.id===next.replacementFor && actor.dead && actor.replacedBy===next.id);
      let verifiedDeath = old?.dead;
      if (!verifiedDeath && old && original.room?.kind==="hub") {
        for (const plan of hubExpeditionsForParty(previous,actorPartyId(old))) {
          const saved = await env.DB.prepare("SELECT state FROM game_sessions WHERE id=?").bind(plan.id).first();
          const away = saved && JSON.parse(saved.state);
          verifiedDeath = away?.room?.hubSession===id && away.battle.actors.some(actor=>actor.id===old.id && actor.dead && actor.replacedBy===next.id);
          if (verifiedDeath) break;
        }
      }
      if (!verifiedDeath || !corpse || previous.controllers?.[old?.id]!==seat.controller ||
          incoming.controllers?.[next.id]!==seat.controller || incoming.controllers[old.id] ||
          (old.partyId ?? "party-1")!==(next.partyId ?? "party-1")) {
        return fail(403,"Only the player who controlled the fallen character can fill that party seat.");
      }
    }
  }
  const beforeControllers=metadata?.controllers?JSON.parse(metadata.controllers):{},afterControllers=input.state.battle.controllers??{};
  const previousSheets=metadata?.sheets ? JSON.parse(metadata.sheets) : {};
  const nextSheets=incoming.sheets ?? {};
  if (!record(nextSheets)) return fail(400,"The character sheets are invalid.");
  const sheetOwners={...beforeControllers,...(metadata?.sheetOwners ? JSON.parse(metadata.sheetOwners) : {})};
  const previousEditors=metadata?.sheetEditors ? JSON.parse(metadata.sheetEditors) : {};
  const nextEditors=incoming.sheetEditors ?? previousEditors;
  if (!record(nextEditors)) return fail(400,"The sheet sharing settings are invalid.");
  let sheetSeat;
  let roomPlayers;
  for (const actorId of new Set([...Object.keys(previousEditors),...Object.keys(nextEditors)])) {
    const before=previousEditors[actorId] ?? [], after=nextEditors[actorId] ?? [];
    if (JSON.stringify(before)===JSON.stringify(after)) continue;
    if (!Array.isArray(after) || new Set(after).size!==after.length || after.some(id=>typeof id!=="string" || !uuid.test(id))) {
      return fail(400,"Choose players in this room to share the sheet with.");
    }
    sheetSeat ??= await authorizePlayerSeat(request,env,id,input.controller);
    if (sheetSeat.error) return sheetSeat.error;
    const actor=incoming.actors.find(entry=>entry.id===actorId);
    if (sheetOwners[actorId]!==sheetSeat.controller || !isPlayerCharacter(actor) || actor.removedByHost) {
      return fail(403,"Only the character’s owner can change sharing access.");
    }
    // Previously invited editors keep their access even when they are offline.
    const added=after.filter(editor=>!before.includes(editor));
    if (added.length) {
      roomPlayers ??= new Set((await env.DB.prepare("SELECT controller FROM session_players WHERE session_id=?").bind(id).all())
        .results.map(entry=>entry.controller));
      if (added.some(editor=>editor===sheetSeat.controller || !roomPlayers.has(editor))) {
        return fail(400,"Choose other players who have joined this room.");
      }
    }
  }
  for (const actor of incoming.actors.filter(isPlayerCharacter)) {
    if (actor.removedByHost) continue;
    const before=previousSheets[actor.id], next=JSON.stringify(nextSheets[actor.id]);
    if (JSON.stringify(before)===next) continue;
    // Room actions refresh each sheet's copy of the actor's live inventory, gold, and XP.
    if (record(before) && JSON.stringify({...before,...roomSheetEconomy(actor)})===next) continue;
    sheetSeat ??= await authorizePlayerSeat(request,env,id,input.controller);
    if (sheetSeat.error) return sheetSeat.error;
    // Anyone seated in the room may edit; the owner is still remembered for removals and delves.
    sheetOwners[actor.id]??=afterControllers[actor.id] ?? sheetSeat.controller;
  }
  incoming.sheetOwners=sheetOwners;
  if (incoming.sheetEditors || Object.keys(previousEditors).length) {
    incoming.sheetEditors=Object.fromEntries(Object.entries(nextEditors).filter(([,editors])=>Array.isArray(editors) && editors.length));
  }
  if (input.state.room?.kind==='hub' && incoming.story?.delve) {
    const previous=metadata?.delve ? JSON.parse(metadata.delve) : {};
    const expeditions=metadata?.expeditions ? JSON.parse(metadata.expeditions) : {};
    for (const [partyId,readyCheck] of Object.entries(incoming.story.delve)) {
      const staying=readyCheck?.staying ?? [],old=previous[partyId]?.staying ?? [];
      if (!Array.isArray(staying) || staying.length>MAX_PARTY_SIZE || new Set(staying).size!==staying.length) return fail(400,"The delve roster is invalid.");
      const key=hubExpeditionKey('Delve',partyId),plan=incoming.story.hubExpeditions?.[key];
      const planned=plan?.id!==expeditions[key]?.id ? plan?.staying ?? [] : [];
      if(!Array.isArray(planned)||planned.length>MAX_PARTY_SIZE||new Set(planned).size!==planned.length)return fail(400,"The delve roster is invalid.");
      const added=staying.filter(actorId=>!old.includes(actorId));
      const timedOut=planned.filter(actorId=>!old.includes(actorId));
      if (!added.length&&!timedOut.length) continue;
      const seat=await authorizePlayerSeat(request,env,id,input.controller);
      if (seat.error) return seat.error;
      const members=partyMembers(incoming,partyId);
      if (!members.some(actor=>isPlayerCharacter(actor) && !actor.dead && actor.hp>0 && beforeControllers[actor.id]===seat.controller)) {
        return fail(403,"Claim a character in this party before changing its delve roster.");
      }
      for (const actorId of new Set([...added,...timedOut])) {
        const owner=beforeControllers[actorId];
        if (!owner || owner===seat.controller || !members.some(actor=>actor.id===actorId && isPlayerCharacter(actor) && !actor.dead)) {
          return fail(400,"Choose a disconnected character from this party.");
        }
        const online=await env.DB.prepare("SELECT last_seen FROM session_players WHERE session_id=? AND controller=?").bind(id,owner).first();
        if(online&&Date.now()-online.last_seen<(timedOut.includes(actorId)?DELVE_DISCONNECT_MS:60000)){
          return fail(400,"That player can still ready up. Confirm who is staying behind or wait for their seat to time out.");
        }
      }
    }
  }
  const previousParley=metadata?.parley ? JSON.parse(metadata.parley) : {};
  const nextParley=incoming.parley ?? {};
  const changedParley=[...new Set([...Object.keys(previousParley),...Object.keys(nextParley)])].filter(key=>
    JSON.stringify(previousParley[key])!==JSON.stringify(nextParley[key]));
  if (changedParley.length) {
    if (changedParley.length!==1 || metadata?.round>0) return fail(400,"Commit one conversation choice outside combat.");
    const key=changedParley[0],before=previousParley[key],after=nextParley[key];
    const seat=await authorizePlayerSeat(request,env,id,input.controller);
    if (seat.error) return seat.error;
    if (!after || after.speaker!==seat.controller || beforeControllers[after.actorId]!==seat.controller ||
        afterControllers[after.actorId]!==seat.controller) return fail(403,"Claim this character to reply.");
    const speaker=incoming.actors.find(actor=>actor.id===after.actorId);
    const scene=input.state.world?.maps?.[after.sceneKey]?.map ?? input.state.currentMap;
    const graph=parleyGraphs[after.graph];
    if (!isPlayerCharacter(speaker) || speaker.dead || speaker.hp<=0 || actorPartyId(speaker)!==after.partyId ||
        (speaker.sceneKey ?? input.state.currentMap?.key)!==after.sceneKey ||
        scene?.key!==after.sceneKey || scene.module!==graph.module || scene.id!==graph.mapId) {
      return fail(400,"The speaker must be in that scene and party.");
    }
    if (!before) {
      if (after.history.length) return fail(400,"Start the conversation before choosing a reply.");
    } else {
      const changedSpeaker=before.speaker!==after.speaker || before.actorId!==after.actorId;
      const replies=after.history.length-before.history.length;
      if (before.graph!==after.graph || !parleyGraphs[before.graph].nodes[before.node].choices ||
          (replies!==1 && !(replies===0 && changedSpeaker)) ||
          JSON.stringify(before.history)!==JSON.stringify(after.history.slice(0,before.history.length))) {
        return fail(400,"That conversation has already advanced.");
      }
      // Older clients may change the active speaker separately from sending a reply.
      if (!replies) {
        const former=incoming.actors.find(actor=>actor.id===before.actorId);
        if (former && !former.dead && former.hp>0 && (former.sceneKey ?? input.state.currentMap?.key)===before.sceneKey &&
            afterControllers[former.id]===before.speaker) {
          const live=await env.DB.prepare("SELECT last_seen FROM session_players WHERE session_id=? AND controller=?")
            .bind(id,before.speaker).first();
          if (live && live.last_seen>Date.now()-60000) return fail(409,"The current speaker is still present.");
        }
      } else {
        const choice=graph.nodes[before.node].choices.find(entry=>entry.id===after.history.at(-1).choice);
        if (choice?.feePerCharacter) {
          const saved=await env.DB.prepare("SELECT state,revision FROM game_sessions WHERE id=?").bind(id).first();
          if (!saved) return fail(404,"This session could not be found.");
          const state=JSON.parse(saved.state);
          if (saved.revision!==input.revision) return reply({state,revision:saved.revision},409);
          const previous=state.battle.actors.find(actor=>actor.id===speaker.id);
          const fee=choice.feePerCharacter*partyMembers(state.battle,after.partyId).filter(actor=>!actor.dead).length;
          if (!previous || !fee || copperBalance(previous.currency)<fee ||
              copperBalance(speaker.currency)!==copperBalance(previous.currency)-fee) {
            return fail(400,"Pay the full toll from the speaker’s purse.");
          }
        }
      }
    }
  }
  const previousRoll = metadata?.playerInspiration ? JSON.parse(metadata.playerInspiration) : null;
  const nextRoll = incoming.playerInspiration ?? null;
  if (JSON.stringify(previousRoll) !== JSON.stringify(nextRoll)) {
    const seat = await authorizePlayerSeat(request,env,id,input.controller);
    if (seat.error) return seat.error;
    if (nextRoll && (nextRoll.deadline < Date.now()-60000 || nextRoll.deadline > Date.now()+60000 ||
        (beforeControllers[nextRoll.recipe.actorId]!==nextRoll.originSeat))) {
      return fail(400,"This roll does not match the room’s current seats.");
    }
    if (!previousRoll && nextRoll?.originSeat!==seat.controller) {
      return fail(403,"Only the acting player can start that roll.");
    }
    if (previousRoll) {
      if (nextRoll?.id===previousRoll.id) return fail(400,"A pending roll cannot be changed in place.");
      if (previousRoll.deadline>Date.now() && beforeControllers[previousRoll.offer.actorId]!==seat.controller) {
        return fail(403,"Only the player making the roll can answer it.");
      }
    }
  }
  const changedIds=[...new Set([...Object.values(beforeControllers),...Object.values(afterControllers)])].filter(value=>typeof value==='string');
  if(changedIds.length){const protectedIds=await env.DB.prepare('SELECT id FROM account_users WHERE id IN ('+changedIds.map(()=>'?').join(',')+')').bind(...changedIds).all();if(protectedIds.results.length){const account=await accounts.identity(request,env);for(const actorId of new Set([...Object.keys(beforeControllers),...Object.keys(afterControllers)])){if(beforeControllers[actorId]===afterControllers[actorId])continue;if(protectedIds.results.some(row=>(row.id===beforeControllers[actorId]||row.id===afterControllers[actorId])&&row.id!==account?.id))return fail(403,'Only that signed-in player can change their character claim.');}}}
  if(metadata?.worldVersion===1 && input.state.world?.version!==1){const current=await env.DB.prepare('SELECT state,revision FROM game_sessions WHERE id=?').bind(id).first();return reply({state:JSON.parse(current.state),revision:current.revision,message:'Reload this room to use its adventure-wide save.'},409);}
  if(metadata?.round>0 && input.state.currentMap && metadata.currentMapKey && input.state.currentMap.key!==metadata.currentMapKey)return fail(400,'Finish combat before changing maps.');
  if(metadata?.adventure==='Delve'&&input.state.currentMap?.module==='Delve'&&input.state.currentMap.key!==metadata.currentMapKey){
    const row=await env.DB.prepare('SELECT state,revision FROM game_sessions WHERE id=?').bind(id).first();
    const current=JSON.parse(row.state);
    if(row.revision!==input.revision)return reply({state:current,revision:row.revision},409);
    const seat=await authorizePlayerSeat(request,env,id,input.controller);
    if(seat.error)return seat.error;
    const actor=current.battle.actors.find(actor=>isPlayerCharacter(actor)&&actor.hp>0&&!actor.dead&&current.battle.controllers?.[actor.id]===seat.controller);
    const run=current.battle.story?.delveRun,depth=(current.currentMap.delveDepth??1)+1;
    if(!actor||!run||!canDelveDeeper(current.battle,current.currentMap)||incoming.story?.delveRun?.id!==run.id||
      input.state.currentMap.key!==`delve-${run.id}-floor-${depth}`||input.state.currentMap.delveDepth!==depth){
      return fail(409,'The party cannot descend from this floor.');
    }
    const {results}=await env.DB.prepare('SELECT controller AS id,last_seen FROM session_players WHERE session_id=?').bind(id).all();
    const present=new Set(results.filter(player=>Date.now()-player.last_seen<DELVE_DISCONNECT_MS).map(player=>player.id));
    const {waiting}=descentStatus(current.battle,current.currentMap,actor,present);
    waiting.delete(seat.controller);
    if(waiting.size)return fail(409,'The rest of the party must confirm before descending.');
  }
  const storedRoom = metadata?.room ? JSON.parse(metadata.room) : null;
  const lockedAdventure = (typeof storedRoom?.adventure === "string" && storedRoom.adventure) || metadata?.adventure || null;
  const requestedAdventure = typeof input.state.room?.adventure === "string" ? input.state.room.adventure : null;
  if (input.state.currentMap && lockedAdventure && input.state.currentMap.module !== lockedAdventure) {
    // Hub ↔ expedition travel updates room.adventure with the destination module in the same write.
    if (!requestedAdventure || input.state.currentMap.module !== requestedAdventure) {
      return fail(400, "Choose a map from this room’s adventure.");
    }
  }
  if(metadata?.room) {
    const original=JSON.parse(metadata.room);
    input.state.room={...original,...input.state.room,createdAt:original.createdAt,ownerController:original.ownerController,
      hubSession:original.hubSession,expeditionPartyIds:original.expeditionPartyIds};
  }
  if(input.state.room) input.state.room={...input.state.room,name:input.state.room.name.trim(),updatedAt:Date.now()};
  input.state=compactRoomSnapshot(input.state);
  const state = JSON.stringify(input.state);
  if (bytes(state) > maxStateBytes) return roomTooLarge();
  const fullMap=input.state.currentMap ? JSON.stringify(input.state.currentMap) : null;
  if (fullMap && bytes(fullMap) > maxMapBytes) return fail(413,"The map layout is too large to share.");
  const mapPayload=fullMap ? storedSessionMap(input.state.currentMap,input.state,fullMap) : null;

  const command = input.command;
  if (command != null) {
    return commitSessionCommand(env, {
      id,
      input,
      state,
      mapPayload,
      hasArtwork: Boolean(metadata?.artwork_type),
      command,
    });
  }

  const result = mapPayload
    ? await env.DB.prepare("UPDATE game_sessions SET state=?, map=?, revision=revision+1 WHERE id=? AND revision=?")
      .bind(state, mapPayload, id, input.revision).run()
    : await env.DB.prepare("UPDATE game_sessions SET state=?, revision=revision+1 WHERE id=? AND revision=?")
      .bind(state, id, input.revision).run();
  if (result.meta.changes) {
    const revision = input.revision + 1;
    // Hand the committed snapshot to RoomSync so fanout skips a second D1 read.
    await notifyRoomSync(env, id, "state", {
      revision,
      state: input.state,
      hasArtwork: Boolean(metadata?.artwork_type),
    });
    return reply({revision,sheetOwners});
  }
  const current = await env.DB.prepare("SELECT state,revision FROM game_sessions WHERE id=?").bind(id).first();
  if (!current) return fail(404,"This session could not be found.");
  return reply({state:JSON.parse(current.state),revision:current.revision},409);
}

async function joinDelve(request,env,id) {
  if (request.method!=='POST') return fail(405,"This action is unavailable.");
  const body=await boundedBody(request,2048);
  if (!body) return fail(400,"The delve arrival could not be read.");
  let input;
  try { input=JSON.parse(await body.text()); } catch { return fail(400,"The delve arrival could not be read."); }
  for (let attempt=0;attempt<3;attempt++) {
    const row=await env.DB.prepare("SELECT state,revision,artwork_type FROM game_sessions WHERE id=?").bind(id).first();
    if (!row) return fail(404,"This delve could not be found.");
    const state=JSON.parse(row.state),room=state.room,map=state.currentMap;
    if (state.battle.pausedAt) return fail(423,"The room is paused.");
    if (map?.module!=='Delve' || !room?.hubSession || room.expeditionPartyIds?.length!==1 || delveResult(state.battle)) {
      return fail(409,"This delve is no longer open for arrivals.");
    }
    const seat=await authorizePlayerSeat(request,env,room.hubSession,input?.controller);
    if (seat.error) return seat.error;
    if (await wasRemoved(env,id,seat.controller)) return removedReply();
    const hub=await env.DB.prepare("SELECT state,revision FROM game_sessions WHERE id=?").bind(room.hubSession).first();
    const saved=hub && JSON.parse(hub.state);
    const plan=saved?.battle.story?.hubExpeditions?.[hubExpeditionKey('Delve',room.expeditionPartyIds[0])];
    if (plan?.id!==id || !plan.openedAt || !Array.isArray(plan.staying)) return fail(409,"This party’s delve is no longer open for arrivals.");
    let arrivals;
    try { arrivals=addDelveArrivals(state.battle,map,saved.battle,plan,seat.controller,saved.currentMap?.key); }
    catch (error) { return fail(409,error.message); }
    if (!arrivals) {
      return state.battle.actors.some(actor=>plan.staying.includes(actor.id) && state.battle.controllers?.[actor.id]===seat.controller)
        ? reply({revision:row.revision}) : fail(403,"Only characters who stayed behind can join this delve.");
    }
    const next=compactRoomSnapshot(commitRoomState(state,map,state.battle,state.alignment));
    if (!validState(next)) return fail(400,"The arriving characters did not fit this party.");
    const serialized=JSON.stringify(next);
    if (bytes(serialized)>maxStateBytes) return roomTooLarge();
    const result=await env.DB.prepare(`UPDATE game_sessions SET state=?,revision=revision+1 WHERE id=? AND revision=?
      AND EXISTS (SELECT 1 FROM game_sessions WHERE id=? AND revision=?)`)
      .bind(serialized,id,row.revision,room.hubSession,hub.revision).run();
    if (!result.meta.changes) continue;
    await notifyRoomSync(env,id,"state",{revision:row.revision+1,state:next,hasArtwork:Boolean(row.artwork_type)});
    return reply({revision:row.revision+1});
  }
  return fail(409,"The delve changed while you were joining. Try again.");
}

async function readCommandReceipt(env, id, controller, commandId) {
  return env.DB.prepare(
    "SELECT fingerprint, result_revision, ack FROM session_commands WHERE session_id=? AND controller=? AND command_id=?",
  ).bind(id, controller, commandId).first();
}

function parseReceiptAck(existing) {
  try { return JSON.parse(existing.ack); } catch { return { revision: existing.result_revision }; }
}

async function replayCommandReceipt(env, id, input) {
  const command = input.command;
  if (!command || typeof command !== "object") return null;
  const checked = validateCommandEnvelope(command);
  if (checked.error) return null;
  const controller = typeof input.controller === "string" ? input.controller.toLowerCase() : "";
  if (!controller || !uuid.test(controller)) return null;
  const existing = await readCommandReceipt(env, id, controller, command.id);
  if (!existing) return null;
  const fingerprint = await fingerprintIntent(command.intent);
  if (existing.fingerprint !== fingerprint) {
    return fail(400, "That command id was already used with different intent.");
  }
  return reply({ revision: existing.result_revision, ack: parseReceiptAck(existing) });
}

async function commitSessionCommand(env, { id, input, state, mapPayload, hasArtwork, command }) {
  const now = Date.now();
  const checked = validateCommandEnvelope(command, now);
  if (checked.error) return fail(400, checked.error);
  const controller = typeof input.controller === "string" ? input.controller.toLowerCase() : "";
  if (!controller || !uuid.test(controller)) return fail(400, "The player ID was invalid.");

  const fingerprint = await fingerprintIntent(command.intent);
  const expiresAt = commandExpiresAt(command.createdAt);
  const token = crypto.randomUUID();
  const nextRevision = input.revision + 1;
  const resultAck = {revision:nextRevision};
  const ack = compactAck(resultAck);

  // Drop expired receipts opportunistically; does not advance the room revision.
  await env.DB.prepare("DELETE FROM session_commands WHERE expires_at < ?").bind(now).run();

  const update = mapPayload
    ? env.DB.prepare(
      "UPDATE game_sessions SET state=?, map=?, revision=revision+1, command_commit_token=? WHERE id=? AND revision=?",
    ).bind(state, mapPayload, token, id, input.revision)
    : env.DB.prepare(
      "UPDATE game_sessions SET state=?, revision=revision+1, command_commit_token=? WHERE id=? AND revision=?",
    ).bind(state, token, id, input.revision);
  const insert = env.DB.prepare(
    `INSERT INTO session_commands
      (session_id, controller, command_id, fingerprint, result_revision, ack, expires_at)
     SELECT id, ?, ?, ?, revision, ?, ?
     FROM game_sessions
     WHERE id = ? AND revision = ? AND command_commit_token = ?`,
  ).bind(controller, command.id, fingerprint, ack, expiresAt, id, nextRevision, token);

  let results;
  try {
    results = await env.DB.batch([update, insert]);
  } catch {
    const existing = await readCommandReceipt(env, id, controller, command.id);
    if (existing && existing.fingerprint === fingerprint) {
      return reply({ revision: existing.result_revision, ack: parseReceiptAck(existing) });
    }
    if (existing) return fail(400, "That command id was already used with different intent.");
    const current = await env.DB.prepare("SELECT state,revision FROM game_sessions WHERE id=?").bind(id).first();
    if (!current) return fail(404, "This session could not be found.");
    return reply({ state: JSON.parse(current.state), revision: current.revision }, 409);
  }

  const updateChanges = Number(results[0]?.meta?.changes ?? 0);
  const insertChanges = Number(results[1]?.meta?.changes ?? 0);
  if (updateChanges === 1 && insertChanges === 1) {
    await notifyRoomSync(env, id, "state", {
      revision: nextRevision,
      state: input.state,
      hasArtwork,
    });
    return reply({ revision: nextRevision, ack: resultAck, sheetOwners:input.state.battle.sheetOwners });
  }
  if (updateChanges === 0 && insertChanges === 0) {
    const existing = await readCommandReceipt(env, id, controller, command.id);
    if (existing && existing.fingerprint === fingerprint) {
      return reply({ revision: existing.result_revision, ack: parseReceiptAck(existing) });
    }
    const current = await env.DB.prepare("SELECT state,revision FROM game_sessions WHERE id=?").bind(id).first();
    if (!current) return fail(404, "This session could not be found.");
    return reply({ state: JSON.parse(current.state), revision: current.revision }, 409);
  }
  return fail(500, "The command commit did not complete cleanly.");
}

async function sessionLive(request, env, id, url) {
  if (!env.ROOM_SYNC) return fail(503, "Live sync is unavailable on this deployment.");
  if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return fail(400,"Expected a WebSocket upgrade.");
  }
  const controller = url.searchParams.get("controller");
  const seat = await authorizePlayerSeat(request, env, id, controller);
  if (seat.error) return seat.error;
  if (!await env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(id).first()) {
    return fail(404, "This session could not be found.");
  }
  const stub = env.ROOM_SYNC.get(env.ROOM_SYNC.idFromName(id.toLowerCase()));
  const forward = new URL("https://room-sync/live");
  forward.searchParams.set("session", id.toLowerCase());
  forward.searchParams.set("controller", seat.controller);
  return stub.fetch(new Request(forward, request));
}

async function sessionPlayers(request, env, id) {
  if (request.method !== "POST") return fail(405,"This action is unavailable.");
  const raw = await boundedBody(request,512);
  if (!raw) return fail(413,"The username is too long.");
  let input;
  try {input = JSON.parse(await raw.text());} catch {return fail(400,"The player details could not be read.");}
  const account=await accounts.identity(request,env);
  const controller = input?.controller;
  if(account && controller!==account.id)return fail(403,"Reload Wayfarer to use your signed-in profile.");
  if(!account && await env.DB.prepare("SELECT id FROM account_users WHERE id=?").bind(controller??"").first())return fail(403,"Sign in to use this player profile.");
  if (typeof controller !== "string" || !uuid.test(controller)) return fail(400,"The player ID was invalid.");
  const removed = await wasRemoved(env, id, controller);
  if (removed && input.join !== true && input.username === undefined) return removedReply();
  const choosingName = input.username !== undefined || Boolean(account);
  if (removed && !choosingName) return reply({player:null,players:[]});
  const name = typeof input.username === "string" ? input.username.normalize("NFKC").trim() : account?.display_name ?? "";
  if (choosingName && (!name || name.length > 24 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name))) {
    return fail(400,"Enter a username of up to 24 characters.");
  }

  let guestAuthCookie = null;
  if (!account) {
    const existingAuth = await env.DB.prepare("SELECT credential_hash FROM session_player_auth WHERE session_id=? AND controller=?")
      .bind(id, controller).first();
    if (existingAuth) {
      const presented = await playerCredentialHash(request);
      if (!matchesPlayerCredential(existingAuth.credential_hash, presented)) {
        // Probe used to reserve auth without Set-Cookie; reclaim only if this seat never finished joining.
        const seated = await env.DB.prepare("SELECT 1 AS ok FROM session_players WHERE session_id=? AND controller=?")
          .bind(id, controller).first();
        if (seated) {
          return fail(403, "This player seat is already claimed in another browser.");
        }
        const issued = await newPlayerCredential(request);
        guestAuthCookie = issued.cookie;
        await env.DB.prepare("UPDATE session_player_auth SET credential_hash=? WHERE session_id=? AND controller=?")
          .bind(issued.hash, id, controller).run();
      }
    } else if (choosingName) {
      // Issue the seat cookie only when a username is chosen — never on the anonymous probe.
      const issued = await newPlayerCredential(request);
      guestAuthCookie = issued.cookie;
      await env.DB.prepare(`INSERT INTO session_player_auth (session_id,controller,credential_hash)
        SELECT id,?,? FROM game_sessions WHERE id=? ON CONFLICT DO NOTHING`)
        .bind(controller, issued.hash, id).run();
      const claimed = await env.DB.prepare("SELECT credential_hash FROM session_player_auth WHERE session_id=? AND controller=?")
        .bind(id, controller).first();
      if (!claimed || !matchesPlayerCredential(claimed.credential_hash, issued.hash)) {
        return fail(403, "This player seat is already claimed in another browser.");
      }
    }
  }

  const now = Date.now();
  if (choosingName) {
    await env.DB.prepare(`INSERT INTO session_players (session_id,controller,username,username_key,joined_at,last_seen)
      SELECT id,?,?,?,?,? FROM game_sessions WHERE id=? ON CONFLICT DO NOTHING`)
      .bind(controller,name,name.toLowerCase(),now,now,id).run();
  }
  const player = await env.DB.prepare(`UPDATE session_players SET last_seen=MAX(last_seen,?)
    WHERE session_id=? AND controller=? RETURNING username`).bind(now,id,controller).first();
  if (!player) {
    if (!await env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(id).first()) {
      return fail(404,"This session could not be found. Check the invitation link.");
    }
    if (choosingName) {
      // Keep the newly issued cookie so a username retry does not orphan the seat.
      return reply({message:"That username is already taken in this session."}, 409,
        guestAuthCookie ? {"Set-Cookie": guestAuthCookie} : {});
    }
    return reply({player:null,players:[]}, 200, guestAuthCookie ? {"Set-Cookie": guestAuthCookie} : {});
  }
  if (removed) await env.DB.prepare("DELETE FROM session_removed WHERE session_id=? AND controller=?").bind(id,controller).run();
  const {results} = await env.DB.prepare(`SELECT s.controller AS id, s.username, s.last_seen, p.image_id AS photo FROM session_players s
    LEFT JOIN account_photos p ON p.user_id=s.controller
    WHERE s.session_id=? ORDER BY s.joined_at, s.controller`).bind(id).all();
  if(account)await accounts.addRoom(env,account,id);
  const players = results.map(({id,username,last_seen,photo}) => ({id,username,online:now-last_seen<60000,delveOnline:now-last_seen<DELVE_DISCONNECT_MS,...(photo?{photo}:{})}));
  await notifyRoomSync(env, id, "players");
  const host=await canModerateRoom(request,env,id);
  // An expedition from a private tavern is private too.
  const access=host?await env.DB.prepare(`SELECT EXISTS(SELECT 1 FROM private_rooms WHERE room_id=?) AS own,
    EXISTS(SELECT 1 FROM game_sessions s JOIN private_rooms r ON r.room_id=json_extract(s.state,'$.room.hubSession') WHERE s.id=?) AS tavern`)
    .bind(id,id).first():null;
  return reply({player:player.username,players,canKick:host,...(access&&{private:Boolean(access.own),tavernPrivate:Boolean(access.tavern)})}, 200, guestAuthCookie ? {"Set-Cookie": guestAuthCookie} : {});
}

async function removalsReady(env){
  try{await env.DB.prepare("SELECT 1 AS ok FROM session_removed LIMIT 1").first();return true;}
  catch(error){if(missingRemovalTable(error))return false;throw error;}
}

async function canModerateRoom(request,env,id) {
  const room=await env.DB.prepare(`SELECT r.owner_key_hash AS roomHash, own.user_id AS roomOwner,
    hub.owner_key_hash AS hubHash, parent.user_id AS hubOwner
    FROM game_sessions r
    LEFT JOIN account_rooms own ON own.room_id=r.id AND own.role='owner'
    LEFT JOIN game_sessions hub ON hub.id=json_extract(r.state,'$.room.hubSession')
      AND json_extract(r.state,'$.room.kind')='campaign' AND json_extract(r.map,'$.module')='Delve'
      AND json_extract(hub.state,'$.room.kind')='hub'
    LEFT JOIN account_rooms parent ON parent.room_id=hub.id AND parent.role='owner'
    WHERE r.id=?`).bind(id).first();
  if (!room) return false;
  const account=await accounts.identity(request,env);
  if (account && (account.id===room.roomOwner || account.id===room.hubOwner)) return true;
  if ((room.roomOwner || !room.roomHash) && (room.hubOwner || !room.hubHash)) return false;
  const presented=await ownerHash(request);
  return (!room.roomOwner && ownsRoom(room.roomHash,presented)) || (!room.hubOwner && ownsRoom(room.hubHash,presented));
}

async function pauseRoom(request,env,id) {
  if(request.method!=="POST")return fail(405,"This action is unavailable.");
  const raw=await boundedBody(request,1024);
  let input;try{input=raw&&JSON.parse(await raw.text());}catch{return fail(400,"The request could not be read.");}
  if(typeof input?.paused!=="boolean")return fail(400,"Choose whether to pause the room.");
  if(!await canModerateRoom(request,env,id))return fail(403,"Only the host can pause or resume the room.");
  const seat=await authorizePlayerSeat(request,env,id,input.controller);
  if(seat.error)return seat.error;
  for(let attempt=0;attempt<5;attempt++){
    const row=await env.DB.prepare("SELECT state,revision,artwork_type FROM game_sessions WHERE id=?").bind(id).first();
    if(!row)return fail(404,"This room could not be found.");
    const state=JSON.parse(row.state),hasArtwork=Boolean(row.artwork_type);
    if(!setGameplayPaused(state.battle,input.paused))return reply({state,revision:row.revision,hasArtwork});
    const saved=await env.DB.prepare("UPDATE game_sessions SET state=?,revision=revision+1 WHERE id=? AND revision=?")
      .bind(JSON.stringify(state),id,row.revision).run();
    if(!saved.meta?.changes)continue;
    const snapshot={state,revision:row.revision+1,hasArtwork};
    await notifyRoomSync(env,id,"state",snapshot);
    return reply(snapshot);
  }
  return fail(409,"The room changed while pausing. Try again.");
}

// The host decides whether friends can walk in from their Friends page. The invite link works either way.
async function roomPrivacy(request,env,id){
  if(request.method!=="POST")return fail(405,"This action is unavailable.");
  const raw=await boundedBody(request,256);
  let input;try{input=raw&&JSON.parse(await raw.text());}catch{return fail(400,"The request could not be read.");}
  if(typeof input?.private!=="boolean")return fail(400,"Choose whether the room is private.");
  if(!await env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(id).first())return fail(404,"This room could not be found.");
  if(!await canModerateRoom(request,env,id))return fail(403,"Only the host can change who can join.");
  await env.DB.prepare(input.private?"INSERT OR IGNORE INTO private_rooms(room_id) VALUES (?)":"DELETE FROM private_rooms WHERE room_id=?").bind(id).run();
  return reply({private:input.private});
}

/**
 * The host sends someone away. {actorId} takes one character out of its party; {target} removes a player from the room:
 * their characters leave every party and their current seat is dropped. They can join again.
 */
async function kickPlayer(request,env,id){
  if(request.method!=="POST")return fail(405,"This action is unavailable.");
  const raw=await boundedBody(request,1024);
  let input;try{input=raw&&JSON.parse(await raw.text());}catch{return fail(400,"The request could not be read.");}
  const uuidOrNull=value=>typeof value==="string"&&uuid.test(value)?value:null;
  const self=uuidOrNull(input?.controller),target=uuidOrNull(input?.target),actorId=typeof input?.actorId==="string"?input.actorId:null;
  if(!await canModerateRoom(request,env,id))return fail(403,"Only the room or delve host can remove players.");
  const seat=await authorizePlayerSeat(request,env,id,self);
  if(seat.error)return seat.error;
  if(!target&&!actorId)return fail(400,"Choose a player or a character to remove.");
  if(target&&!await removalsReady(env))return fail(503,"Removing players needs the latest database update (migration 0016). Ask the site admin to apply it.");
  if(target&&(target===self||target===seat.account?.id))return fail(400,"You cannot remove yourself from your own room.");
  if(target&&!await env.DB.prepare("SELECT 1 AS ok FROM session_players WHERE session_id=? AND controller=?").bind(id,target).first()) {
    return fail(404,"That player is no longer in this room.");
  }
  let removed=[];
  for(let attempt=0;attempt<5;attempt++){
    const row=await env.DB.prepare("SELECT state,revision,artwork_type FROM game_sessions WHERE id=?").bind(id).first();
    if(!row)return fail(404,"This room could not be found.");
    const state=JSON.parse(row.state),battle=state.battle;
    const options={delve:state.room?.adventure==='Delve'};
    if(actorId&&!target){
      const name=removeFromParty(battle,actorId,options);
      if(!name)return fail(404,"That character is not in this room.");
      removed=[name];
    }else {
      const released=Object.values(battle.controllers ?? {}).includes(target) ||
        Object.values(battle.sheetEditors ?? {}).some(editors=>editors.includes(target));
      removed=removePlayer(battle,target,options);
      if (!released && !removed.length) break;
    }
    if(!removed.length&&!target)return fail(404,"Nothing to remove.");
    const saved=await env.DB.prepare("UPDATE game_sessions SET state=?,revision=revision+1 WHERE id=? AND revision=?")
      .bind(JSON.stringify(state),id,row.revision).run();
    if(saved.meta?.changes){
      await notifyRoomSync(env,id,"state",{revision:row.revision+1,state,hasArtwork:Boolean(row.artwork_type)});
      break;
    }
    if(attempt===4)return fail(409,"The room changed while removing them. Try again.");
  }
  if(target){
    await env.DB.batch([
      env.DB.prepare("INSERT INTO session_removed (session_id,controller,removed_at) VALUES (?,?,?) ON CONFLICT DO NOTHING").bind(id,target,Date.now()),
      env.DB.prepare("DELETE FROM session_players WHERE session_id=? AND controller=?").bind(id,target),
      env.DB.prepare("DELETE FROM session_player_auth WHERE session_id=? AND controller=?").bind(id,target),
      env.DB.prepare("DELETE FROM session_voice WHERE session_id=? AND controller=?").bind(id,target),
    ]);
    await notifyRoomSync(env,id,"players");
  }
  return reply({removed});
}

async function voiceMembers(env, id, now = Date.now()) {
  const {results} = await env.DB.prepare(`SELECT v.controller AS id, p.username, v.muted, v.deafened, v.last_seen AS lastSeen
    FROM session_voice v LEFT JOIN session_players p ON p.session_id=v.session_id AND p.controller=v.controller
    WHERE v.session_id=? ORDER BY v.joined_at, v.controller`).bind(id).all();
  return results.map(({id,username,muted,deafened,lastSeen}) => ({
    id, username: username || "Player", muted: Boolean(muted), deafened: Boolean(deafened),
    lastSeen, online: now - lastSeen < voiceOnlineMs,
  }));
}

/** Age-out + trim voice rows. Throttled so ICE storms cannot scan the signal table thousands of times. */
async function cleanupVoiceSession(env, id, now = Date.now(), { force = false } = {}) {
  const last = voiceCleanupAt.get(id) || 0;
  if (!force && now - last < voiceCleanupMs) return false;
  voiceCleanupAt.set(id, now);
  if (voiceCleanupAt.size > 400) {
    for (const [session, at] of voiceCleanupAt) {
      if (now - at > 5 * 60 * 1000) voiceCleanupAt.delete(session);
    }
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM session_voice WHERE session_id=? AND last_seen < ?").bind(id, now - voiceMemberStaleMs),
    env.DB.prepare("DELETE FROM session_voice_signals WHERE session_id=? AND sent_at < ?").bind(id, now - voiceSignalAgeMs),
    env.DB.prepare(`DELETE FROM session_voice_signals WHERE session_id=? AND sequence <= (
      SELECT sequence FROM session_voice_signals WHERE session_id=? ORDER BY sequence DESC LIMIT 1 OFFSET ?
    )`).bind(id, id, voiceSignalHistory),
  ]);
  return true;
}

async function sessionVoice(request, env, id, url) {
  if (request.method === "GET") {
    const controller = url.searchParams.get("controller");
    const after = url.searchParams.get("after");
    const afterLive = url.searchParams.get("afterLive");
    if (after !== null && (!/^\d+$/.test(after) || !Number.isSafeInteger(Number(after)))) {
      return fail(400, "The voice cursor was invalid.");
    }
    if (afterLive !== null && (!/^\d+$/.test(afterLive) || !Number.isSafeInteger(Number(afterLive)))) {
      return fail(400, "The voice cursor was invalid.");
    }
    const seat = await authorizePlayerSeat(request, env, id, controller);
    if (seat.error) return seat.error;
    if (!await env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(id).first()) {
      return fail(404, "This session could not be found.");
    }
    const membersOnly = after === null && afterLive === null;
    const d1Members = await voiceMembers(env, id);
    if (membersOnly) return reply({members: d1Members, signals: [], after: 0, afterLive: 0});

    // Dual cursors during rollout: D1 and RoomSync sequence spaces are independent.
    let liveSignals = [];
    let liveAfter = afterLive != null ? Number(afterLive) : 0;
    let liveMembers = [];
    if (env.ROOM_SYNC) {
      try {
        const live = await readVoiceInboxFromRoomSync(env, id, seat.controller, afterLive ?? "0");
        if (live?.ok) {
          const body = await live.json();
          liveSignals = body.signals || [];
          liveAfter = body.after ?? liveAfter;
          liveMembers = body.members || [];
        }
      } catch (error) {
        console.error("RoomSync voice inbox failed", error);
      }
    }

    let d1Signals = [];
    let d1After = after != null ? Number(after) : 0;
    if (after !== null) {
      const {results} = await env.DB.prepare(`SELECT sequence AS id, from_controller AS "from", kind, payload, sent_at AS time, signal_id AS signalId
        FROM session_voice_signals WHERE session_id=? AND to_controller=? AND sequence>? ORDER BY sequence LIMIT 80`)
        .bind(id, seat.controller, d1After).all();
      d1Signals = results.map(({payload, ...row}) => {
        try {return {...row, payload: JSON.parse(payload)};} catch {return null;}
      }).filter(Boolean);
      d1After = d1Signals.at(-1)?.id ?? d1After;
    }

    const seen = new Set();
    const signals = [];
    for (const message of [...liveSignals, ...d1Signals]) {
      const key = message.signalId || `id:${message.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      signals.push(message);
    }
    signals.sort((a, b) => (a.time || 0) - (b.time || 0));

    const byId = new Map(d1Members.map((member) => [member.id, member]));
    for (const member of liveMembers) byId.set(member.id, member);
    return reply({
      members: [...byId.values()],
      signals,
      after: d1After,
      afterLive: liveAfter,
    });
  }
  if (request.method !== "POST") return fail(405, "This action is unavailable.");
  const raw = await boundedBody(request, 65536);
  if (!raw) return fail(413, "The voice message is too large.");
  let input;
  try {input = JSON.parse(await raw.text());} catch {return fail(400, "The voice message could not be read.");}
  const seat = await authorizePlayerSeat(request, env, id, input?.controller);
  if (seat.error) return seat.error;
  const controller = seat.controller;
  if (!await env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(id).first()) {
    return fail(404, "This session could not be found.");
  }
  const player = await env.DB.prepare("SELECT username FROM session_players WHERE session_id=? AND controller=?")
    .bind(id, controller).first();
  if (!player) return fail(403, "Join the room before using voice.");
  const now = Date.now();
  const action = input.action;
  if (action === "leave") {
    const registrationId = typeof input.registrationId === "string" && uuid.test(input.registrationId)
      ? input.registrationId.toLowerCase() : "";
    // One batch transaction: clear signals only when presence still matches this registration,
    // then delete that presence. Prevents a rejoin+signal between separate DELETEs from
    // losing the new signal while keeping the player registered.
    const results = registrationId
      ? await env.DB.batch([
        env.DB.prepare(`DELETE FROM session_voice_signals WHERE session_id=? AND (from_controller=? OR to_controller=?)
          AND EXISTS (
            SELECT 1 FROM session_voice WHERE session_id=? AND controller=?
              AND (registration_id IS NULL OR lower(registration_id)=?)
          )`).bind(id, controller, controller, id, controller, registrationId),
        env.DB.prepare(`DELETE FROM session_voice WHERE session_id=? AND controller=? AND (
            registration_id IS NULL OR lower(registration_id)=?
          )`).bind(id, controller, registrationId),
      ])
      : await env.DB.batch([
        env.DB.prepare(
          "DELETE FROM session_voice_signals WHERE session_id=? AND (from_controller=? OR to_controller=?)",
        ).bind(id, controller, controller),
        env.DB.prepare("DELETE FROM session_voice WHERE session_id=? AND controller=?")
          .bind(id, controller),
      ]);
    const removed = Number(results[1]?.meta?.changes) > 0;
    if (!removed) {
      if (env.ROOM_SYNC) {
        try {
          await forwardVoiceToRoomSync(env, id, {
            controller, action: "leave", ...(registrationId ? { registrationId } : {}),
          });
        } catch {}
      }
      return reply({members: await voiceMembers(env, id, now), kept: true});
    }
    await cleanupVoiceSession(env, id, now, { force: true });
    // keepLive: client already left via WebSocket; don't ask RoomSync to drop sibling voice tabs.
    if (input.keepLive === true) {
      return reply({members: await voiceMembers(env, id, now)});
    }
    if (env.ROOM_SYNC) {
      try {
        await forwardVoiceToRoomSync(env, id, {
          controller, action: "leave", ...(registrationId ? { registrationId } : {}),
        });
      } catch {}
    } else {
      await notifyRoomSync(env, id, "voice", { signals: [], after: 0 });
    }
    return reply({members: await voiceMembers(env, id, now)});
  }
  if (action === "ice") {
    const ice = await turnIceServers(env);
    return reply({...ice, members: await voiceMembers(env, id, now)});
  }
  if (!["join", "state", "heartbeat", "signal"].includes(action)) return fail(400, "Unknown voice action.");

  // Signals: prefer RoomSync (zero D1). Fall back to D1 only when the DO binding is absent.
  if (action === "signal") {
    const signal = input.signal;
    const kind = signal?.kind;
    const to = signal?.to;
    const signalId = signal?.signalId;
    const payloadAllowed = kind === "ice" ? signal.payload !== undefined : signal.payload != null;
    if (typeof signalId !== "string" || !uuid.test(signalId) || typeof to !== "string" || !uuid.test(to) ||
        !["offer", "answer", "ice", "bye"].includes(kind) || !payloadAllowed) {
      return fail(400, "The voice signal was invalid.");
    }
    const payload = JSON.stringify(signal.payload);
    if (bytes(payload) > 48000) return fail(413, "The voice signal is too large.");

    if (env.ROOM_SYNC) {
      try {
        const live = await forwardVoiceToRoomSync(env, id, {
          controller, action: "signal", signal, muted: input.muted === true, deafened: input.deafened === true,
        });
        if (live?.ok) return reply({ ok: true });
        if (live?.status === 409) return fail(409, "Join voice before updating it.");
        if (live && !live.ok) {
          const err = await live.json().catch(() => ({}));
          const message = typeof err.message === "string" ? err.message : "";
          // Old RoomSync builds reject /voice with a generic 400 — fall through to D1.
          const unsupported = live.status === 404 || live.status === 405
            || (live.status === 400 && /websocket upgrade|expected a/i.test(message));
          if (!unsupported && live.status >= 400 && live.status < 500) {
            return fail(live.status, message || "The voice signal was invalid.");
          }
          console.error("RoomSync voice signal unsupported or failed; using D1", live.status, message);
        }
      } catch (error) {
        console.error("RoomSync voice signal failed", error);
      }
    }

    // D1 fallback (tests / rollback): touch presence without pruning, store signal, notify sockets.
    const live = await env.DB.prepare(`UPDATE session_voice SET last_seen=? WHERE session_id=? AND controller=? RETURNING controller`)
      .bind(now, id, controller).first();
    if (!live) return fail(409, "Join voice before updating it.");
    const inserted = await env.DB.prepare(`INSERT INTO session_voice_signals (session_id,signal_id,from_controller,to_controller,kind,payload,sent_at)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT (session_id,signal_id) DO NOTHING RETURNING sequence AS id`)
      .bind(id, signalId, controller, to, kind, payload, now).first();
    const sequence = inserted?.id ?? (await env.DB.prepare(
      "SELECT sequence AS id FROM session_voice_signals WHERE session_id=? AND signal_id=?",
    ).bind(id, signalId).first())?.id;
    const delivery = {
      id: sequence,
      from: controller,
      kind,
      payload: signal.payload,
      time: now,
      signalId,
    };
    await notifyRoomSync(env, id, "voice", {
      signals: sequence ? [delivery] : [],
      after: sequence ?? 0,
      to,
    });
    return reply({ ok: true });
  }

  const muted = input.muted === true ? 1 : 0;
  const deafened = input.deafened === true ? 1 : 0;
  const registrationId = typeof input.registrationId === "string" && uuid.test(input.registrationId)
    ? input.registrationId.toLowerCase() : null;
  if (action === "join") {
    await env.DB.prepare(`INSERT INTO session_voice (session_id,controller,muted,deafened,joined_at,last_seen,registration_id)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(session_id,controller) DO UPDATE SET
        muted=excluded.muted, deafened=excluded.deafened, last_seen=excluded.last_seen,
        registration_id=COALESCE(excluded.registration_id, session_voice.registration_id)`)
      .bind(id, controller, muted, deafened, now, now, registrationId).run();
    await cleanupVoiceSession(env, id, now);
  } else if (action === "state") {
    const live = await env.DB.prepare(`UPDATE session_voice SET last_seen=?, muted=?, deafened=?
      WHERE session_id=? AND controller=? RETURNING controller`).bind(now, muted, deafened, id, controller).first();
    if (!live) return fail(409, "Join voice before updating it.");
    await cleanupVoiceSession(env, id, now);
  } else if (action === "heartbeat") {
    const live = await env.DB.prepare(`UPDATE session_voice SET last_seen=? WHERE session_id=? AND controller=? RETURNING controller`)
      .bind(now, id, controller).first();
    if (!live) return fail(409, "Join voice before updating it.");
    await cleanupVoiceSession(env, id, now);
  }

  // Keep DO presence in sync during rollout so WS peers see HTTP joiners.
  if (env.ROOM_SYNC) {
    try {
      await forwardVoiceToRoomSync(env, id, {
        controller, action, muted: muted === 1, deafened: deafened === 1,
        ...(action === "join" && registrationId ? { registrationId } : {}),
      });
    } catch (error) {
      console.error("RoomSync voice presence failed", error);
      await notifyRoomSync(env, id, "voice", { signals: [], after: 0 });
    }
  } else {
    await notifyRoomSync(env, id, "voice", { signals: [], after: 0 });
  }

  const members = await voiceMembers(env, id, now);
  if (action === "join") {
    const ice = await turnIceServers(env);
    return reply({members, ...ice});
  }
  return reply({members});
}

async function sessionChat(request, env, id, after) {
  if (request.method === "GET") {
    if (after !== null && (!/^\d+$/.test(after) || !Number.isSafeInteger(Number(after)))) {
      return fail(400,"The chat position was invalid.");
    }
    const {results} = await env.DB.prepare(`
      SELECT c.sequence AS id, c.message_id AS messageId, c.author, c.body, c.sent_at AS time,
        c.profile_id AS profileId, p.image_id AS photo FROM session_chat c
      LEFT JOIN account_photos p ON p.user_id=c.profile_id
      WHERE c.session_id=? AND c.sequence>? ORDER BY c.sequence DESC LIMIT ?
    `).bind(id,Number(after),chatHistory).all();
    if (!results.length && after !== null) return new Response(null,{status:204,headers});
    if (!results.length && !await env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(id).first()) {
      return fail(404,"This session could not be found.");
    }
    return reply({messages:results.reverse().map(({profileId,photo,...message})=>photo?{...message,profileId,photo}:message)});
  }
  if (request.method !== "POST") return fail(405,"This action is unavailable.");
  const raw = await boundedBody(request,8192);
  if (!raw) return fail(413,"The chat message is too large.");
  let input;
  try {input = JSON.parse(await raw.text());} catch {return fail(400,"The chat message could not be read.");}
  const message = typeof input?.body === "string" ? input.body.trim() : "";
  const alias = typeof input?.alias === "string" ? input.alias.trim() : "";
  if (!message || message.length > 500 || typeof input.messageId !== "string" || !uuid.test(input.messageId) ||
      typeof input.sender !== "string" || !uuid.test(input.sender) || alias.length > 40) {
    return fail(400,"Enter a chat message up to 500 characters.");
  }
  const row = await env.DB.prepare("SELECT state FROM game_sessions WHERE id=?").bind(id).first();
  if (!row) return fail(404,"This session could not be found.");
  const account=await accounts.identity(request,env);
  if(account && input.sender!==account.id || !account && await env.DB.prepare("SELECT id FROM account_users WHERE id=?").bind(input.sender).first())return fail(403,"Sign in to send messages as this player.");
  const {battle} = JSON.parse(row.state);
  const character = battle.actors.find((actor) => actor.side === "party" && battle.controllers?.[actor.id] === input.sender);
  const player = await env.DB.prepare("SELECT username FROM session_players WHERE session_id=? AND controller=?")
    .bind(id,input.sender).first();
  const author = character?.name.slice(0,80) || player?.username || alias || "Guest " + input.sender.slice(0,4).toUpperCase();
  const sentAt = Date.now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO session_chat (session_id,message_id,author,body,sent_at,profile_id)
      VALUES (?,?,?,?,?,?) ON CONFLICT (session_id,message_id) DO NOTHING`).bind(id,input.messageId,author,message,sentAt,character?null:account?.id??null),
    env.DB.prepare(`DELETE FROM session_chat WHERE session_id=? AND sequence <= (
      SELECT sequence FROM session_chat WHERE session_id=? ORDER BY sequence DESC LIMIT 1 OFFSET ?
    )`).bind(id,id,chatHistory),
  ]);
  const inserted = await env.DB.prepare(
    "SELECT sequence AS id, message_id AS messageId, author, body, sent_at AS time, profile_id AS profileId FROM session_chat WHERE session_id=? AND message_id=?",
  ).bind(id, input.messageId).first();
  if (inserted) await notifyRoomSync(env, id, "chat", { messages: [inserted] });
  return new Response(null,{status:204,headers});
}

async function removeRoom(request,env,id){
  const presented=await ownerHash(request);
  const account=await accounts.identity(request,env),linkedOwner=await accounts.roomOwner(env,id);
  if(linkedOwner?linkedOwner.user_id!==account?.id:!presented)return fail(403,'Deletion requires the room creator’s account or private browser credential.');
  const body=await boundedBody(request,2048);
  let input;try{input=body&&JSON.parse(await body.text());}catch{return fail(400,'The deletion request was invalid.');}
  if(!Number.isSafeInteger(input?.revision)||input.revision<0)return fail(400,'The deletion request was invalid.');
  const room=await env.DB.prepare('SELECT revision,owner_key_hash FROM game_sessions WHERE id=?').bind(id).first();
  if(!room)return fail(404,'This room has already been deleted.');
  // No controller ID, public owner value, first-member fallback, or state edit can prove ownership.
  if(!linkedOwner&&!ownsRoom(room.owner_key_hash,presented))return fail(403,'This browser does not hold the private creator credential for this room. Legacy rooms without a credential cannot be deleted.');
  const live='EXISTS (SELECT 1 FROM game_sessions WHERE id=? AND revision=?)';
  const statements=[
    env.DB.prepare(`DELETE FROM account_rooms WHERE room_id=? AND ${live}`).bind(id,id,input.revision),
    env.DB.prepare(`DELETE FROM session_chat WHERE session_id=? AND ${live}`).bind(id,id,input.revision),
    env.DB.prepare(`DELETE FROM session_voice_signals WHERE session_id=? AND ${live}`).bind(id,id,input.revision),
    env.DB.prepare(`DELETE FROM session_voice WHERE session_id=? AND ${live}`).bind(id,id,input.revision),
    env.DB.prepare(`DELETE FROM session_player_auth WHERE session_id=? AND ${live}`).bind(id,id,input.revision),
    env.DB.prepare(`DELETE FROM session_players WHERE session_id=? AND ${live}`).bind(id,id,input.revision),
    env.DB.prepare(`DELETE FROM session_commands WHERE session_id=? AND ${live}`).bind(id,id,input.revision),
  ];
  if(!env.BUCKET)statements.push(
    env.DB.prepare(`DELETE FROM session_image_chunks WHERE asset_id IN (SELECT asset_id FROM session_images WHERE asset_key=? OR asset_key LIKE ?) AND ${live}`).bind(id,id+'/%',id,input.revision),
    env.DB.prepare(`DELETE FROM session_images WHERE (asset_key=? OR asset_key LIKE ?) AND ${live}`).bind(id,id+'/%',id,input.revision),
  );
  statements.push(env.DB.prepare('DELETE FROM game_sessions WHERE id=? AND revision=?').bind(id,input.revision));
  const results=await env.DB.batch(statements);
  if(!results.at(-1).meta.changes)return fail(409,'The room changed while you were confirming deletion. Review it and try again.');
  await notifyRoomSync(env,id,'deleted');
  if(env.BUCKET){let cursor;do{const page=await env.BUCKET.list({prefix:id,...(cursor?{cursor}:{})});if(page.objects.length)await env.BUCKET.delete(page.objects.map(o=>o.key));cursor=page.truncated?page.cursor:null;}while(cursor);}
  return new Response(null,{status:204,headers});
}

async function characterLevelLimit(request,env,url) {
  if(request.method!=="GET")return fail(405,"This action is unavailable.");
  const account=await accounts.identity(request,env);
  const controller=account?.id ?? url.searchParams.get("controller");
  const scope=url.searchParams.get("campaign");
  if (!controller || !uuid.test(controller) || scope && !uuid.test(scope)) return fail(400,"The player or campaign ID was invalid.");
  if (!account && await env.DB.prepare("SELECT id FROM account_users WHERE id=?").bind(controller).first()) return fail(403,"Sign in to use your campaign progress.");
  const highestLevel=levelFromEarnedXp(await campaignEarnedXp(env,controller,scope));
  const uncapped=Boolean(account && accounts.isAdminEmail(env,account.email));
  return reply({highestLevel,maxLevel:uncapped ? 20 : creationLevelCap(highestLevel),...(uncapped ? {uncapped:true} : {})});
}

async function listRooms(request,env,url) {
  const presented=await ownerHash(request);
  if(request.method!=='GET') return fail(405,'This action is unavailable.');
  const account=await accounts.identity(request,env);
  const controller=account?.id??url.searchParams.get('controller');
  if(!account&&await env.DB.prepare("SELECT id FROM account_users WHERE id=?").bind(controller??"").first())return fail(403,"Sign in to view your account’s rooms.");
  if(!controller || !uuid.test(controller)) return fail(400,'The player ID was invalid.');
  const {results}=await env.DB.prepare(`SELECT s.id,
    json_extract(s.state,'$.room') AS room,
    COALESCE(json_extract(s.state,'$.currentMap.title'),json_extract(s.map,'$.title')) AS mapName,
    COALESCE(json_extract(s.state,'$.currentMap.key'),json_extract(s.map,'$.key')) AS mapKey,
    json_extract(s.map,'$.module') AS adventure,
    json_extract(s.state,'$.battle.round') AS round,
    (SELECT json_group_array(json_extract(value,'$.name')) FROM json_each(s.state,'$.battle.actors')
      WHERE json_extract(value,'$.side')='party') AS party,
    s.owner_key_hash AS ownerKeyHash,
    (SELECT user_id FROM account_rooms WHERE room_id=s.id AND role='owner') AS accountOwner,
    EXISTS(SELECT 1 FROM private_rooms WHERE room_id=s.id) AS private,
    p.joined_at AS joinedAt,p.last_seen AS lastVisited
    FROM game_sessions s LEFT JOIN session_players p ON p.session_id=s.id AND p.controller=?
    WHERE p.controller=? OR EXISTS(SELECT 1 FROM account_rooms ar WHERE ar.room_id=s.id AND ar.user_id=?) ORDER BY COALESCE(json_extract(s.state,'$.room.updatedAt'),p.last_seen) DESC LIMIT 100`)
    .bind(controller,controller,account?.id??'').all();
  return reply({rooms:results.map(row=>{
    const room=row.room ? JSON.parse(row.room) : {};
    const kind=room.kind==='hub'?'hub':'campaign';
    return {id:row.id,canDelete:row.accountOwner?row.accountOwner===account?.id:ownsRoom(row.ownerKeyHash,presented),name:room.name || row.mapName,adventure:room.adventure || row.adventure,
      adventureName:room.adventureName || row.adventure,mapName:row.mapName,mapKey:row.mapKey,kind,
      hubSession:typeof room.hubSession==='string'?room.hubSession:null,
      party:JSON.parse(row.party || '[]'),round:row.round,private:Boolean(row.private),createdAt:room.createdAt || row.joinedAt,
      updatedAt:room.updatedAt || row.lastVisited,lastVisited:row.lastVisited};
  })});
}

export async function sessionRequest(request, env) {
  try {
    const url = new URL(request.url);
    if(url.pathname.startsWith("/api/auth/")||url.pathname.startsWith("/api/account"))return await accounts.route(request,env,{ownerHash,ownsRoom,validToken,boundedBody});
    const match = sessionPath.exec(url.pathname);
    if (url.pathname !== api && url.pathname !== "/api/rooms" && url.pathname !== "/api/character-level-limit" && url.pathname !== "/api/game-settings" && !match) return fail(404,"Session endpoint not found.");
    if (request.method !== "GET" && request.headers.get("Origin") !== url.origin) return fail(403,"Open Wayfarer to update this session.");
    // Closed beta: every game/API action needs an approved Google account.
    if (accounts.closedBeta(env)) {
      const gate = await accounts.requireApproved(request, env);
      if (gate.error) return gate.error;
    }
    if(url.pathname==="/api/rooms") return await listRooms(request,env,url);
    if(url.pathname==="/api/game-settings") return await gameSettingsRequest(request,env);
    if(url.pathname==="/api/character-level-limit") return await characterLevelLimit(request,env,url);
    if (!match && request.method === "POST") {
      return await create(request,env);
    }
    // The unlisted, randomly generated session ID is the guest's invitation and access credential.
    if (match?.[3]) return await sessionToken(request,env,match[1],match[3]);
    if (match?.[2] === "/live") return await sessionLive(request, env, match[1], url);
    if (match?.[2] === "/players") return await sessionPlayers(request,env,match[1]);
    if (match?.[2] === "/voice") return await sessionVoice(request,env,match[1],url);
    if (match?.[2] === "/delve-join") return await joinDelve(request,env,match[1]);
    if (match?.[2] === "/kick") return await kickPlayer(request,env,match[1]);
    if (match?.[2] === "/pause") return await pauseRoom(request,env,match[1]);
    if (match?.[2] === "/privacy") return await roomPrivacy(request,env,match[1]);
    if (match?.[2] === "/chat") return await sessionChat(request,env,match[1],url.searchParams.get("after"));
    if (match?.[2] && request.method === "GET") {
      const id = match[1];
      const row = await env.DB.prepare("SELECT artwork_type FROM game_sessions WHERE id=?").bind(id).first();
      const artwork = row?.artwork_type && await imageStore(env).get(id);
      return artwork ? new Response(artwork.body,{headers:{...headers,"Content-Type":row.artwork_type}}) : fail(404,"No shared map artwork.");
    }
    if (match && !match[2] && request.method === "GET") return await get(env,match[1],url.searchParams.get("after"));
    if (match && !match[2] && request.method === "DELETE") return await removeRoom(request,env,match[1]);
    if (match && !match[2] && request.method === "PUT") return await update(request,env,match[1]);
    return fail(405,"This action is unavailable.");
  } catch (error) {
    if (databaseQuotaExceeded(error)) {
      return reply({
        message: "Wayfarer’s database has reached its daily limit. Shared rooms will be available after the quota resets at 00:00 UTC.",
        code: "database-quota",
        closedBeta: accounts.closedBeta(env),
      },503,{"Retry-After":"60"});
    }
    console.error("Wayfarer multiplayer request failed",error);
    return fail(503,"The room server had a problem. Try again in a minute.");
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) return sessionRequest(request, env);
    // The desktop app downloads a copy of this server for offline play. During a closed beta, only members may.
    if ((pathname === "/desktop-server.mjs" || pathname === "/desktop-migrations.json") && accounts.closedBeta(env)) {
      const gate = await accounts.requireApproved(request, env);
      if (gate.error) return gate.error;
    }
    return env.ASSETS.fetch(request);
  },
};
