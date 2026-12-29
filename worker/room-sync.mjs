/**
 * Hibernating Durable Object that fans out live session events over WebSockets.
 * D1 remains the source of truth; HTTP PUT on the Pages Function writes state,
 * then notifies this object to broadcast.
 */

import { computeStatePatch, STATE_PATCH_PROTOCOL, STATE_PATCH_VERSION, supportsStatePatch } from "./state-patch.mjs";

import {sameTacticalScope, tacticalBytes, tacticalPayload, tacticalScope} from './tactical-relay.mjs';
import { DELVE_DISCONNECT_MS } from "../dist/hub-expeditions.mjs";

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const chatHistory = 200;
const voiceSignalHistory = 240;
const voiceOnlineMs = 12000;
const playerOnlineMs = 60000;
const voiceMemberStaleMs = 45000;
const voiceSignalAgeMs = 60000;
const voiceCleanupMs = 45000;
const voiceInboxByteCap = 256_000;
const voiceInboxPerRecipient = 120;

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export class RoomSync {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this._voiceCleanupAt = 0;
    this._voiceSchemaReady = false;
    /** @type {number|null} Last revision room-broadcast to all live sockets. Join snapshots must not advance this. */
    this._lastBroadcastRevision = null;
    /** @type {{ revision: number, state: object, hasArtwork: boolean }|null} */
    this._broadcastBaseline = null;
    this._tacticalState = null;
    // Keep sockets alive while the DO hibernates — no duration charge for pings.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  ensureVoiceSchema() {
    if (this._voiceSchemaReady) return;
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS voice_presence (
        controller TEXT PRIMARY KEY NOT NULL,
        username TEXT NOT NULL,
        muted INTEGER NOT NULL DEFAULT 0,
        deafened INTEGER NOT NULL DEFAULT 0,
        joined_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL,
        registration_id TEXT
      );
      CREATE TABLE IF NOT EXISTS voice_inbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        signal_id TEXT NOT NULL UNIQUE,
        from_controller TEXT NOT NULL,
        to_controller TEXT NOT NULL,
        kind TEXT NOT NULL,
        payload TEXT NOT NULL,
        negotiation INTEGER,
        sent_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS voice_inbox_to ON voice_inbox(to_controller, id);
      CREATE INDEX IF NOT EXISTS voice_inbox_sent ON voice_inbox(sent_at);
    `);
    // Existing DO SQLite databases created before registration_id need a soft migrate.
    try {
      this.ctx.storage.sql.exec("ALTER TABLE voice_presence ADD COLUMN registration_id TEXT");
    } catch {
      /* column already present */
    }
    this._voiceSchemaReady = true;
  }

  sessionIdFromName() {
    // idFromName(sessionId) — recover from first socket attachment or URL.
    return this._sessionId || null;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("session") || url.pathname.split("/").filter(Boolean).at(-1);
    if (sessionId && uuid.test(sessionId)) this._sessionId = sessionId.toLowerCase();

    if (request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const controller = url.searchParams.get("controller");
      if (!controller || !uuid.test(controller)) {
        return json({ message: "The player ID was invalid." }, 400);
      }
      if (!this._sessionId || !uuid.test(this._sessionId)) {
        return json({ message: "The session ID was invalid." }, 400);
      }
      if (!await this.env.DB.prepare("SELECT id FROM game_sessions WHERE id=?").bind(this._sessionId).first()) {
        return json({ message: "This session could not be found." }, 404);
      }

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({
        controller: controller.toLowerCase(),
        sessionId: this._sessionId,
        tacticalSource: crypto.randomUUID(),
      });

      // Snapshot after accept so the client gets current room state immediately.
      this.ctx.waitUntil(this.sendSnapshot(server));
      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === "POST" && (url.pathname.endsWith("/notify") || url.searchParams.get("op") === "notify")) {
      let body;
      try { body = await request.json(); } catch { return json({ message: "Invalid notify body." }, 400); }
      if (body?.sessionId && uuid.test(body.sessionId)) this._sessionId = body.sessionId.toLowerCase();
      await this.handleNotify(body || {});
      return json({ ok: true });
    }

    // Pages Worker forwards authorized HTTP voice actions here (zero D1 signal writes).
    if (request.method === "POST" && (url.pathname.endsWith("/voice") || url.searchParams.get("op") === "voice")) {
      let body;
      try { body = await request.json(); } catch { return json({ message: "Invalid voice body." }, 400); }
      if (body?.sessionId && uuid.test(body.sessionId)) this._sessionId = body.sessionId.toLowerCase();
      const sessionId = (this._sessionId || "").toLowerCase();
      const controller = typeof body?.controller === "string" ? body.controller.toLowerCase() : "";
      if (!sessionId || !uuid.test(sessionId) || !controller || !uuid.test(controller)) {
        return json({ message: "The voice request was invalid." }, 400);
      }
      const result = await this.handleVoiceMessage(sessionId, controller, body, { http: true });
      if (result?.error) return json({ message: result.error }, result.status || 400);
      return json(result ?? { ok: true });
    }

    if (request.method === "GET" && (url.pathname.endsWith("/voice-inbox") || url.searchParams.get("op") === "voice-inbox")) {
      const sessionId = (url.searchParams.get("session") || this._sessionId || "").toLowerCase();
      const controller = (url.searchParams.get("controller") || "").toLowerCase();
      const after = url.searchParams.get("after");
      if (!sessionId || !uuid.test(sessionId) || !controller || !uuid.test(controller)) {
        return json({ message: "The voice request was invalid." }, 400);
      }
      this._sessionId = sessionId;
      this.ensureVoiceSchema();
      await this.pruneVoiceInbox(Date.now());
      const members = this.listVoiceMembers();
      if (after === null || after === undefined || after === "") {
        return json({ members, signals: [], after: 0 });
      }
      const signals = this.readVoiceInbox(controller, Number(after) || 0);
      return json({ members, signals, after: signals.at(-1)?.id ?? (Number(after) || 0) });
    }

    return json({ message: "Expected a WebSocket upgrade or notify POST." }, 400);
  }

  async webSocketMessage(ws, message) {
    const meta = ws.deserializeAttachment() || {};
    const sessionId = meta.sessionId || this._sessionId;
    const controller = meta.controller;
    if (!sessionId || !controller) {
      ws.close(1008, "Missing seat");
      return;
    }
    this._sessionId = sessionId;

    const raw = typeof message === "string" ? message : new TextDecoder().decode(message);
    if (raw.length > 32768) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      this.send(ws, { type: "error", message: "Invalid JSON." });
      return;
    }

    const type = msg?.type;
    if (type === 'ping' || type === 'intent' || type === 'emote' || type === 'pet' || type === 'tactical-view') {
      if (raw.length > tacticalBytes || new TextEncoder().encode(raw).byteLength > tacticalBytes) return;
      this.handleTactical(ws, msg, meta);
      return;
    }
    if (type === "hello" || type === "heartbeat") {
      await this.touchPlayer(sessionId, controller);
      if (type === "hello") {
        const protocols = Array.isArray(msg.protocols)
          ? msg.protocols.filter((value) => typeof value === "string").slice(0, 8)
          : [];
        ws.serializeAttachment({ ...(ws.deserializeAttachment() || {}), protocols });
      }
      if (msg.voice) await this.touchVoice(sessionId, controller, msg.voice, ws);
      if (type === "hello") {
        // Accept already sends a snapshot; hello must not re-send the full state payload.
        await this.sendSnapshot(ws);
      } else await this.broadcastPlayers(sessionId);
      return;
    }

    if (type === "voice") {
      await this.handleVoiceMessage(sessionId, controller, msg, { ws });
      return;
    }

    if (type === "chat") {
      await this.handleChatMessage(sessionId, controller, msg, ws);
      return;
    }

    this.send(ws, { type: "error", message: "Unknown message type." });
  }

  async webSocketClose(ws) {
    const meta = ws.deserializeAttachment() || {};
    this.clearTacticalIntent(ws, meta);
    if (!meta.voice?.joined) return;
    const controller = meta.controller;
    if (!controller) return;
    // Keep DO presence on disconnect so HTTP heartbeat/signal can continue until
    // explicit leave or stale expiry. Deleting here left the client joined locally
    // while every HTTP voice call returned 409.
    this.ensureVoiceSchema();
    this.broadcastVoiceRoster();
  }

  async webSocketError(ws) {
    this.clearTacticalIntent(ws, ws.deserializeAttachment() || {});
    try { ws.close(1011, "error"); } catch { /* ignore */ }
  }

  send(ws, payload) {
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  broadcast(payload, { except } = {}) {
    const data = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (except && ws === except) continue;
      try { ws.send(data); } catch { /* closed */ }
    }
  }

  sendTactical(payload, meta, except) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && sameTacticalScope(meta, ws.deserializeAttachment())) this.send(ws, payload);
    }
  }

  clearTacticalIntent(ws, meta) {
    if (!meta.tacticalAiming) return;
    this.sendTactical({type:'intent',mode:'clear',source:meta.tacticalSource,roomId:meta.sessionId,
      sceneKey:meta.tactical.sceneKey,partyId:meta.tactical.partyId,actorId:meta.tactical.actorId}, meta, ws);
    meta.tacticalAiming = false;
    ws.serializeAttachment(meta);
  }

  syncTacticalSocket(ws, state, revision, preferred) {
    const meta = ws.deserializeAttachment() || {};
    if (meta.tacticalRevision > revision) return;
    const previous = meta.tactical;
    if (preferred !== undefined) meta.tacticalDisabled = preferred === null;
    const scope = meta.tacticalDisabled ? null : tacticalScope(state, meta.controller, preferred ?? previous?.actorId);
    const changed = JSON.stringify(previous ?? null) !== JSON.stringify(scope);
    if (changed) this.clearTacticalIntent(ws, meta);
    if (previous && (!scope || scope.actorId!==previous.actorId || scope.sceneKey!==previous.sceneKey || scope.partyId!==previous.partyId)) {
      this.sendTactical({type:'tactical-clear',source:meta.tacticalSource,roomId:meta.sessionId,
        sceneKey:previous.sceneKey,partyId:previous.partyId},meta,ws);
    }
    meta.tactical = scope;
    meta.tacticalRevision = revision;
    meta.tacticalSource ??= crypto.randomUUID();
    ws.serializeAttachment(meta);
    if (changed) this.send(ws,{type:'tactical-view',scope,revision,roomId:meta.sessionId});
  }

  handleTactical(ws, msg, meta) {
    if (msg.type === 'intent' && msg.mode === 'clear') {
      this.clearTacticalIntent(ws, meta);
      return;
    }
    if (msg.type === 'tactical-view') {
      const current = this._tacticalState;
      if (meta.tacticalRevision==null) return;
      if (typeof msg.actorId !== 'string' && msg.actorId !== null) return;
      if (meta.tactical?.actorId === msg.actorId || msg.actorId === null && !meta.tactical) return;
      // A cold object can keep relaying the scope stored on each socket. The
      // first explicit viewer change after wake needs the committed roster.
      if (!current) {
        if (msg.actorId === null) {
          this.clearTacticalIntent(ws, meta);
          ws.serializeAttachment({...meta,tactical:null,tacticalDisabled:true});
        } else this.send(ws,{type:'tactical-view',reconnect:true,roomId:meta.sessionId});
        return;
      }
      if (msg.actorId !== null && tacticalScope(current.state,meta.controller,msg.actorId)?.actorId !== msg.actorId) return;
      this.syncTacticalSocket(ws,current.state,current.revision,msg.actorId);
      return;
    }
    const payload = tacticalPayload(msg, meta);
    if (!payload) return;
    const now = Date.now();
    const field = {ping:'lastTacticalPing', emote:'lastEmote'}[msg.type] ?? 'lastTacticalIntent';
    const interval = {ping:400, emote:1000}[msg.type] ?? 115;
    if (this.ctx.getWebSockets().some(socket => {
      const other = socket.deserializeAttachment() || {};
      return other.controller === meta.controller && now - (other[field] ?? 0) < interval;
    })) return;
    meta[field] = now;
    if (msg.type === 'intent') meta.tacticalAiming = true;
    ws.serializeAttachment(meta);
    this.sendTactical(payload,meta,msg.type === 'intent' ? ws : undefined);
  }

  async sendSnapshot(ws) {
    const meta = ws.deserializeAttachment() || {};
    const sessionId = meta.sessionId || this._sessionId;
    if (!sessionId) return;
    // Accept + hello both call this; only the first delivery should ship full state.
    if (meta.snapshotSent) {
      this.send(ws, { type: "players", players: await this.listPlayers(sessionId) });
      return;
    }
    ws.serializeAttachment({ ...meta, snapshotSent: true });
    const row = await this.env.DB.prepare(
      "SELECT state, revision, artwork_type FROM game_sessions WHERE id=?",
    ).bind(sessionId).first();
    if (!row) {
      this.send(ws, { type: "error", message: "This session could not be found." });
      return;
    }
    const state = JSON.parse(row.state);
    if (!this._tacticalState || row.revision >= this._tacticalState.revision) this._tacticalState = {state,revision:row.revision};
    this.syncTacticalSocket(ws,this._tacticalState.state,this._tacticalState.revision);
    this.send(ws, {
      type: "state",
      revision: row.revision,
      state,
      map: state.currentMap,
      hasArtwork: Boolean(row.artwork_type),
    });
    // Per-socket join/reconnect recovery must not mark this revision as room-broadcast.
    // Otherwise a late save notify for the same revision is dropped and peers who
    // still sit on the previous revision never receive it.
    this.send(ws, { type: "players", players: await this.listPlayers(sessionId) });
    this.ensureVoiceSchema();
    this.send(ws, {
      type: "voice",
      members: this.listVoiceMembers(),
      signals: [],
    });
    const chat = await this.recentChat(sessionId, 0);
    if (chat.length) this.send(ws, { type: "chat", messages: chat });
  }

  async handleNotify(body) {
    const sessionId = (body.sessionId || this._sessionId || "").toLowerCase();
    if (!sessionId || !uuid.test(sessionId)) return;
    this._sessionId = sessionId;
    const kind = body.kind || "state";

    if (kind === 'deleted') {
      this._tacticalState = null;
      for (const socket of this.ctx.getWebSockets()) {
        const meta = socket.deserializeAttachment() || {};
        this.clearTacticalIntent(socket,meta);
        socket.serializeAttachment({...meta,tactical:null});
        socket.close(1008,'Room deleted');
      }
      return;
    }
    if (kind === "state" || kind === "all") {
      await this.broadcastCommittedState(sessionId, body, kind);
    }
    if (kind === "players" || kind === "all") {
      this.broadcast({ type: "players", players: await this.listPlayers(sessionId) });
    }
    if (kind === "voice" || kind === "all") {
      const signals = body.signals || [];
      if (signals.length) {
        // Signal fanout only — never run member cleanup / full roster on ICE.
        const to = typeof body.to === "string" ? body.to.toLowerCase() : "";
        const payload = { type: "voice", signals };
        if (to) {
          for (const ws of this.ctx.getWebSockets()) {
            const meta = ws.deserializeAttachment() || {};
            if (meta.controller === to && meta.voice?.joined) this.send(ws, payload);
          }
        } else {
          this.broadcast(payload);
        }
      } else {
        this.ensureVoiceSchema();
        this.broadcast({
          type: "voice",
          members: this.listVoiceMembers(),
          signals: [],
        });
      }
    }
    if (kind === "chat") {
      const messages = body.messages || await this.recentChat(sessionId, body.after ?? 0);
      if (messages.length) this.broadcast({ type: "chat", messages });
    }
  }

  /**
   * Fan out a committed save. Prefer a versioned patch from the in-memory
   * baseline when revisions are consecutive and the update is representable;
   * otherwise send a full snapshot and reseeds the baseline. Join/reconnect
   * still load from D1 via sendSnapshot() and must not advance the baseline.
   */
  async broadcastCommittedState(sessionId, body, kind = "state") {
    const started = Date.now();
    let revision = Number.isSafeInteger(body.revision) ? body.revision : null;
    let state = body.state && typeof body.state === "object" ? body.state : null;
    let hasArtwork = typeof body.hasArtwork === "boolean" ? body.hasArtwork : null;
    let d1Reads = 0;

    // Out-of-order or duplicate notify: keep the newest live revision.
    if (revision != null && this._lastBroadcastRevision != null && revision <= this._lastBroadcastRevision) {
      if (this.env.PERF_LOG === "1") {
        console.log(JSON.stringify({
          perf: "room-sync", sessionId, kind, revision, d1Reads: 0, bytes: 0,
          ms: Date.now() - started, skipped: "stale-revision",
        }));
      }
      return;
    }

    if (!state || revision == null) {
      d1Reads = 1;
      const row = await this.env.DB.prepare(
        "SELECT state, revision, artwork_type FROM game_sessions WHERE id=?",
      ).bind(sessionId).first();
      if (!row) {
        if (this.env.PERF_LOG === "1") {
          console.log(JSON.stringify({
            perf: "room-sync", sessionId, kind, revision: null,
            d1Reads, bytes: 0, ms: Date.now() - started,
          }));
        }
        return;
      }
      revision = row.revision;
      if (this._lastBroadcastRevision != null && revision <= this._lastBroadcastRevision) {
        if (this.env.PERF_LOG === "1") {
          console.log(JSON.stringify({
            perf: "room-sync", sessionId, kind, revision, d1Reads, bytes: 0,
            ms: Date.now() - started, skipped: "stale-revision",
          }));
        }
        return;
      }
      state = typeof row.state === "string" ? JSON.parse(row.state) : row.state;
      if (hasArtwork == null) hasArtwork = Boolean(row.artwork_type);
    }

    hasArtwork = Boolean(hasArtwork);
    const snapshot = {
      type: "state",
      revision,
      state,
      map: state.currentMap,
      hasArtwork,
    };

    let fallback = null;
    let patch = null;
    const baseline = this._broadcastBaseline;
    if (!baseline) fallback = "cold";
    else if (revision !== baseline.revision + 1) fallback = "nonconsecutive";
    else {
      const computed = computeStatePatch(baseline.state, state);
      if (!computed) fallback = "unpatchable";
      else {
        patch = {
          type: "patch",
          version: STATE_PATCH_VERSION,
          protocol: STATE_PATCH_PROTOCOL,
          fromRevision: baseline.revision,
          toRevision: revision,
          hasArtwork,
          ops: computed.ops,
        };
      }
    }

    let patchBytes = 0;
    let snapshotBytes = 0;
    if (this.env.PERF_LOG === "1") {
      snapshotBytes = new TextEncoder().encode(JSON.stringify(snapshot)).length;
      if (patch) patchBytes = new TextEncoder().encode(JSON.stringify(patch)).length;
    }

    if (!this._tacticalState || revision >= this._tacticalState.revision) {
      this._tacticalState = {state,revision};
      for (const socket of this.ctx.getWebSockets()) this.syncTacticalSocket(socket,state,revision);
    }
    if (patch) {
      this.broadcastStateUpdate(snapshot, patch);
    } else {
      this.broadcast(snapshot);
    }

    this._lastBroadcastRevision = revision;
    this._broadcastBaseline = { revision, state: structuredClone(state), hasArtwork };

    if (this.env.PERF_LOG === "1") {
      console.log(JSON.stringify({
        perf: "room-sync", sessionId, kind, revision, d1Reads,
        bytes: patch ? patchBytes : snapshotBytes,
        snapshotBytes, patchBytes: patch ? patchBytes : 0,
        fallback: fallback || undefined,
        ms: Date.now() - started,
      }));
    }
  }

  broadcastStateUpdate(snapshot, patch) {
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() || {};
      if (supportsStatePatch(meta.protocols)) this.send(ws, patch);
      else this.send(ws, snapshot);
    }
  }

  async touchPlayer(sessionId, controller) {
    const now = Date.now();
    await this.env.DB.prepare(
      "UPDATE session_players SET last_seen=MAX(last_seen,?) WHERE session_id=? AND controller=?",
    ).bind(now, sessionId, controller).run();
  }

  async touchVoice(sessionId, controller, voice = {}, ws = null) {
    // Hello/heartbeat path: refresh DO presence without D1 when already joined.
    this.ensureVoiceSchema();
    const now = Date.now();
    const muted = voice.muted === true ? 1 : 0;
    const deafened = voice.deafened === true ? 1 : 0;
    const existing = this.ctx.storage.sql.exec(
      "SELECT controller, username, muted, deafened FROM voice_presence WHERE controller = ?",
      controller,
    ).toArray()[0];
    const socketJoined = Boolean((ws?.deserializeAttachment?.() || {}).voice?.joined);
    const ownsVoice = Boolean(voice.join) || socketJoined;
    // Passive tabs may send voice:{join:false} on the game heartbeat — never let them
    // overwrite mute/deafen or extend presence for a seat they did not join.
    if (!ownsVoice) return;
    if (!existing && !voice.join) return;
    let username = existing?.username || "";
    // Only hit D1 when this seat has no cached display name yet.
    if (!username) {
      const player = await this.env.DB.prepare(
        "SELECT username FROM session_players WHERE session_id=? AND controller=?",
      ).bind(sessionId, controller).first();
      username = player?.username || "Player";
    }
    const prevMuted = Boolean(existing?.muted);
    const prevDeafened = Boolean(existing?.deafened);
    const registrationId = typeof voice.registrationId === "string" && uuid.test(voice.registrationId)
      ? voice.registrationId.toLowerCase() : null;
    this.upsertVoicePresence(controller, {
      username, muted, deafened, lastSeen: now, joinedAt: now,
      registrationId: voice.join ? registrationId : null,
    });
    if (ws) {
      this.markVoiceSocket(ws, { muted: Boolean(muted), deafened: Boolean(deafened), lastSeen: now, username });
      if (!socketJoined) this.replayVoiceInbox(ws, controller, now);
    }
    // Re-announce on first join or mute/deafen changes from a voice-owning socket.
    if (!existing || prevMuted !== Boolean(muted) || prevDeafened !== Boolean(deafened)) {
      this.broadcastVoiceRoster();
    }
  }

  async listPlayers(sessionId) {
    const now = Date.now();
    const { results } = await this.env.DB.prepare(`SELECT s.controller AS id, s.username, s.last_seen, p.image_id AS photo
      FROM session_players s LEFT JOIN account_photos p ON p.user_id=s.controller
      WHERE s.session_id=? ORDER BY s.joined_at, s.controller`).bind(sessionId).all();
    return results.map(({ id, username, last_seen, photo }) => ({
      id,
      username,
      online: now - last_seen < playerOnlineMs,
      delveOnline: now - last_seen < DELVE_DISCONNECT_MS,
      ...(photo ? { photo } : {}),
    }));
  }

  async broadcastPlayers(sessionId) {
    this.broadcast({ type: "players", players: await this.listPlayers(sessionId) });
  }

  voiceSocketCount(controller, except = null) {
    let count = 0;
    for (const ws of this.ctx.getWebSockets()) {
      if (except && ws === except) continue;
      const meta = ws.deserializeAttachment() || {};
      if (meta.controller === controller && meta.voice?.joined) count += 1;
    }
    return count;
  }

  markVoiceSocket(ws, voice) {
    if (!ws) return;
    const meta = ws.deserializeAttachment() || {};
    ws.serializeAttachment({
      ...meta,
      voice: {
        joined: true,
        muted: voice.muted === true,
        deafened: voice.deafened === true,
        lastSeen: voice.lastSeen || Date.now(),
        username: voice.username || meta.voice?.username || "Player",
      },
    });
  }

  clearVoiceSocket(ws) {
    if (!ws) return;
    const meta = ws.deserializeAttachment() || {};
    if (!meta.voice) return;
    const next = { ...meta };
    delete next.voice;
    ws.serializeAttachment(next);
  }

  clearVoiceAttachment(controller) {
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() || {};
      if (meta.controller !== controller || !meta.voice) continue;
      const next = { ...meta };
      delete next.voice;
      ws.serializeAttachment(next);
    }
  }

  upsertVoicePresence(controller, { username, muted, deafened, lastSeen, joinedAt, registrationId = null }) {
    this.ensureVoiceSchema();
    const existing = this.ctx.storage.sql.exec(
      "SELECT joined_at FROM voice_presence WHERE controller = ?",
      controller,
    ).toArray()[0];
    if (existing) {
      if (registrationId) {
        this.ctx.storage.sql.exec(
          "UPDATE voice_presence SET username = ?, muted = ?, deafened = ?, last_seen = ?, registration_id = ? WHERE controller = ?",
          username,
          muted ? 1 : 0,
          deafened ? 1 : 0,
          lastSeen,
          registrationId,
          controller,
        );
      } else {
        this.ctx.storage.sql.exec(
          "UPDATE voice_presence SET username = ?, muted = ?, deafened = ?, last_seen = ? WHERE controller = ?",
          username,
          muted ? 1 : 0,
          deafened ? 1 : 0,
          lastSeen,
          controller,
        );
      }
    } else {
      this.ctx.storage.sql.exec(
        "INSERT INTO voice_presence (controller, username, muted, deafened, joined_at, last_seen, registration_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        controller,
        username,
        muted ? 1 : 0,
        deafened ? 1 : 0,
        joinedAt || lastSeen,
        lastSeen,
        registrationId,
      );
    }
  }

  listVoiceMembers(now = Date.now()) {
    this.ensureVoiceSchema();
    // Drop stale HTTP-only presence on the shared cadence.
    this.ctx.storage.sql.exec(
      "DELETE FROM voice_presence WHERE last_seen < ?",
      now - voiceMemberStaleMs,
    );
    const live = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() || {};
      if (meta.voice?.joined && meta.controller) live.add(meta.controller);
    }
    const rows = this.ctx.storage.sql.exec(
      "SELECT controller AS id, username, muted, deafened, last_seen AS lastSeen FROM voice_presence ORDER BY joined_at, controller",
    ).toArray();
    return rows.map((row) => ({
      id: row.id,
      username: row.username || "Player",
      muted: Boolean(row.muted),
      deafened: Boolean(row.deafened),
      lastSeen: row.lastSeen,
      online: live.has(row.id) || now - row.lastSeen < voiceOnlineMs,
    }));
  }

  broadcastVoiceRoster() {
    this.broadcast({
      type: "voice",
      members: this.listVoiceMembers(),
      signals: [],
    });
  }

  pruneVoiceInbox(now = Date.now(), { force = false } = {}) {
    if (!force && now - this._voiceCleanupAt < voiceCleanupMs) return;
    this._voiceCleanupAt = now;
    this.ensureVoiceSchema();
    this.ctx.storage.sql.exec("DELETE FROM voice_inbox WHERE sent_at < ?", now - voiceSignalAgeMs);
    this.ctx.storage.sql.exec(`DELETE FROM voice_inbox WHERE id <= (
      SELECT id FROM voice_inbox ORDER BY id DESC LIMIT 1 OFFSET ?
    )`, voiceSignalHistory);
    // Cap per-recipient backlog.
    const recipients = this.ctx.storage.sql.exec(
      "SELECT DISTINCT to_controller AS id FROM voice_inbox",
    ).toArray();
    for (const { id } of recipients) {
      this.ctx.storage.sql.exec(`DELETE FROM voice_inbox WHERE to_controller = ? AND id <= (
        SELECT id FROM voice_inbox WHERE to_controller = ? ORDER BY id DESC LIMIT 1 OFFSET ?
      )`, id, id, voiceInboxPerRecipient);
    }
  }

  storeVoiceSignal({ signalId, from, to, kind, payload, negotiation, sentAt }) {
    this.ensureVoiceSchema();
    const encoded = JSON.stringify(payload);
    if (encoded.length > 48000) return null;
    // Bound room inbox bytes roughly by dropping oldest when over cap.
    const sizeRow = this.ctx.storage.sql.exec(
      "SELECT COALESCE(SUM(LENGTH(payload)), 0) AS bytes FROM voice_inbox",
    ).toArray()[0];
    if ((sizeRow?.bytes || 0) + encoded.length > voiceInboxByteCap) {
      this.ctx.storage.sql.exec(
        "DELETE FROM voice_inbox WHERE id IN (SELECT id FROM voice_inbox ORDER BY id ASC LIMIT 40)",
      );
    }
    try {
      this.ctx.storage.sql.exec(
        `INSERT INTO voice_inbox (signal_id, from_controller, to_controller, kind, payload, negotiation, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        signalId,
        from,
        to,
        kind,
        encoded,
        negotiation == null ? null : Number(negotiation),
        sentAt,
      );
    } catch {
      // Duplicate signal_id — return existing row for idempotent delivery.
      const existing = this.ctx.storage.sql.exec(
        "SELECT id FROM voice_inbox WHERE signal_id = ?",
        signalId,
      ).toArray()[0];
      if (!existing) return null;
      return {
        id: existing.id,
        from,
        kind,
        payload,
        time: sentAt,
        signalId,
        ...(negotiation != null ? { negotiation: Number(negotiation) } : {}),
      };
    }
    const row = this.ctx.storage.sql.exec(
      "SELECT id FROM voice_inbox WHERE signal_id = ?",
      signalId,
    ).toArray()[0];
    if (!row) return null;
    return {
      id: row.id,
      from,
      kind,
      payload,
      time: sentAt,
      signalId,
      ...(negotiation != null ? { negotiation: Number(negotiation) } : {}),
    };
  }

  readVoiceInbox(controller, after = 0, now = Date.now()) {
    this.ensureVoiceSchema();
    const rows = this.ctx.storage.sql.exec(
      `SELECT id, from_controller AS "from", kind, payload, negotiation, sent_at AS time, signal_id AS signalId
       FROM voice_inbox WHERE to_controller = ? AND id > ? AND sent_at >= ? ORDER BY id LIMIT 80`,
      controller,
      after,
      now - voiceSignalAgeMs,
    ).toArray();
    return rows.map((row) => {
      let payload;
      try { payload = JSON.parse(row.payload); } catch { return null; }
      return {
        id: row.id,
        from: row.from,
        kind: row.kind,
        payload,
        time: row.time,
        signalId: row.signalId,
        ...(row.negotiation != null ? { negotiation: row.negotiation } : {}),
      };
    }).filter(Boolean);
  }

  replayVoiceInbox(ws, controller, now) {
    let after = 0;
    while (true) {
      const signals = this.readVoiceInbox(controller, after, now);
      if (!signals.length || !this.send(ws, { type: "voice", signals })) return;
      if (signals.length < 80) return;
      after = signals.at(-1).id;
    }
  }

  deliverVoiceSignal(to, delivery) {
    let delivered = false;
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() || {};
      // Game-only tabs must not count as delivery — otherwise ICE skips the inbox.
      if (meta.controller !== to || !meta.voice?.joined) continue;
      if (this.send(ws, { type: "voice", signals: [delivery] })) delivered = true;
    }
    return delivered;
  }

  async handleVoiceMessage(sessionId, controller, msg, { http = false, ws = null } = {}) {
    const action = msg.action;
    const now = Date.now();
    this.ensureVoiceSchema();

    if (action === "leave") {
      const registrationId = typeof msg.registrationId === "string" && uuid.test(msg.registrationId)
        ? msg.registrationId.toLowerCase() : "";
      if (ws && !http) {
        this.clearVoiceSocket(ws);
        if (this.voiceSocketCount(controller) > 0) {
          this.broadcastVoiceRoster();
          return undefined;
        }
      } else if (http) {
        // HTTP leave must not wipe sibling voice tabs still connected on this seat.
        if (this.voiceSocketCount(controller) > 0) {
          return { members: this.listVoiceMembers(now) };
        }
      }
      // Atomic registration match in DELETE — same race as D1 leave.
      if (registrationId) {
        this.ctx.storage.sql.exec(
          `DELETE FROM voice_presence WHERE controller = ? AND (
            registration_id IS NULL OR lower(registration_id) = ?
          )`,
          controller,
          registrationId,
        );
      } else {
        this.ctx.storage.sql.exec("DELETE FROM voice_presence WHERE controller = ?", controller);
      }
      const removed = Number(
        this.ctx.storage.sql.exec("SELECT changes() AS n").toArray()[0]?.n || 0,
      );
      if (!removed) {
        return http ? { members: this.listVoiceMembers(now), kept: true } : undefined;
      }
      this.clearVoiceAttachment(controller);
      this.ctx.storage.sql.exec(
        "DELETE FROM voice_inbox WHERE from_controller = ? OR to_controller = ?",
        controller,
        controller,
      );
      this.pruneVoiceInbox(now, { force: true });
      this.broadcastVoiceRoster();
      return http ? { members: this.listVoiceMembers(now) } : undefined;
    }

    if (action === "join" || action === "state" || action === "heartbeat") {
      const muted = msg.muted === true;
      const deafened = msg.deafened === true;
      const registrationId = typeof msg.registrationId === "string" && uuid.test(msg.registrationId)
        ? msg.registrationId.toLowerCase() : null;
      const live = this.ctx.storage.sql.exec(
        "SELECT controller, username FROM voice_presence WHERE controller = ?",
        controller,
      ).toArray()[0];
      if (action !== "join" && !live) {
        if (http) return { error: "Join voice before updating it.", status: 409 };
        return undefined;
      }
      let username = live?.username || "";
      // Cache username after first join — sticky hello join flags must not re-query D1.
      if (!username) {
        const player = await this.env.DB.prepare(
          "SELECT username FROM session_players WHERE session_id=? AND controller=?",
        ).bind(sessionId, controller).first();
        if (!player) {
          if (http) return { error: "Join the room before using voice.", status: 403 };
          return undefined;
        }
        username = player.username || "Player";
      }
      this.upsertVoicePresence(controller, {
        username, muted, deafened, lastSeen: now, joinedAt: now,
        registrationId: action === "join" ? registrationId : null,
      });
      const socketJoined = Boolean((ws?.deserializeAttachment?.() || {}).voice?.joined);
      if (ws && (action === "join" || socketJoined)) {
        this.markVoiceSocket(ws, { muted, deafened, lastSeen: now, username });
        if (!socketJoined) this.replayVoiceInbox(ws, controller, now);
      }
      if (action !== "heartbeat") {
        this.pruneVoiceInbox(now);
        this.broadcastVoiceRoster();
      }
      return http ? { members: this.listVoiceMembers(now) } : undefined;
    }

    if (action === "signal") {
      const signal = msg.signal;
      const kind = signal?.kind;
      const to = typeof signal?.to === "string" ? signal.to.toLowerCase() : "";
      const signalId = signal?.signalId;
      const payloadAllowed = kind === "ice" ? signal.payload !== undefined : signal.payload != null;
      if (typeof signalId !== "string" || !uuid.test(signalId) || !to || !uuid.test(to) ||
          !["offer", "answer", "ice", "bye"].includes(kind) || !payloadAllowed) {
        if (http) return { error: "The voice signal was invalid.", status: 400 };
        return undefined;
      }
      const joined = this.ctx.storage.sql.exec(
        "SELECT controller FROM voice_presence WHERE controller = ?",
        controller,
      ).toArray()[0];
      if (!joined) {
        if (http) return { error: "Join voice before updating it.", status: 409 };
        return undefined;
      }
      // Soft presence touch for offer/answer only — ICE stays insert-only.
      if (kind !== "ice") {
        this.ctx.storage.sql.exec(
          "UPDATE voice_presence SET last_seen = ? WHERE controller = ?",
          now,
          controller,
        );
      }
      const negotiationId = typeof signal.negotiationId === "string" ? signal.negotiationId
        : (signal.payload && typeof signal.payload === "object" && typeof signal.payload.negotiationId === "string"
          ? signal.payload.negotiationId : null);
      const negotiation = negotiationId ?? (Number.isFinite(signal.negotiation) ? signal.negotiation
        : (signal.payload && typeof signal.payload === "object" && Number.isFinite(signal.payload.negotiation)
          ? signal.payload.negotiation : null));
      const delivery = {
        from: controller,
        kind,
        payload: signal.payload,
        time: now,
        signalId,
        ...(negotiation != null ? { negotiation } : {}),
        ...(negotiationId ? { negotiationId } : {}),
      };
      const delivered = this.deliverVoiceSignal(to, delivery);
      // Inbox is for replay/HTTP catch-up. Skip live ICE when the target socket got it.
      const needsReplay = http || !delivered || kind === "offer" || kind === "answer" || kind === "bye";
      if (needsReplay) {
        this.pruneVoiceInbox(now);
        const stored = this.storeVoiceSignal({
          signalId,
          from: controller,
          to,
          kind,
          payload: signal.payload,
          negotiation,
          sentAt: now,
        });
        if (stored && !delivered) this.deliverVoiceSignal(to, stored);
      }
      // Small ack for HTTP — roster lives on presence/inbox GET.
      return http ? { ok: true } : undefined;
    }

    if (http) return { error: "Unknown voice action.", status: 400 };
    return undefined;
  }

  async recentChat(sessionId, after = 0) {
    const { results } = await this.env.DB.prepare(`
      SELECT c.sequence AS id, c.message_id AS messageId, c.author, c.body, c.sent_at AS time,
        c.profile_id AS profileId, p.image_id AS photo FROM session_chat c
      LEFT JOIN account_photos p ON p.user_id=c.profile_id
      WHERE c.session_id=? AND c.sequence>? ORDER BY c.sequence DESC LIMIT ?
    `).bind(sessionId, Number(after) || 0, chatHistory).all();
    return results.reverse().map(({ profileId, photo, ...message }) =>
      photo ? { ...message, profileId, photo } : message);
  }

  async handleChatMessage(sessionId, controller, msg, ws) {
    const message = typeof msg.body === "string" ? msg.body.trim() : "";
    const alias = typeof msg.alias === "string" ? msg.alias.trim() : "";
    const messageId = msg.messageId;
    if (!message || message.length > 500 || typeof messageId !== "string" || !uuid.test(messageId)) {
      this.send(ws, { type: "error", message: "Enter a chat message up to 500 characters." });
      return;
    }
    const row = await this.env.DB.prepare("SELECT state FROM game_sessions WHERE id=?").bind(sessionId).first();
    if (!row) return;
    const { battle } = JSON.parse(row.state);
    const character = battle.actors.find((actor) => actor.side === "party" && battle.controllers?.[actor.id] === controller);
    const player = await this.env.DB.prepare(
      "SELECT username FROM session_players WHERE session_id=? AND controller=?",
    ).bind(sessionId, controller).first();
    const author = character?.name?.slice(0, 80) || player?.username || alias || "Guest " + controller.slice(0, 4).toUpperCase();
    const now = Date.now();
    await this.env.DB.batch([
      this.env.DB.prepare(`INSERT INTO session_chat (session_id,message_id,author,body,sent_at,profile_id)
        VALUES (?,?,?,?,?,?) ON CONFLICT (session_id,message_id) DO NOTHING`)
        .bind(sessionId, messageId, author, message, now, character ? null : null),
      this.env.DB.prepare(`DELETE FROM session_chat WHERE session_id=? AND sequence <= (
        SELECT sequence FROM session_chat WHERE session_id=? ORDER BY sequence DESC LIMIT 1 OFFSET ?
      )`).bind(sessionId, sessionId, chatHistory),
    ]);
    const inserted = await this.env.DB.prepare(
      "SELECT sequence AS id, message_id AS messageId, author, body, sent_at AS time FROM session_chat WHERE session_id=? AND message_id=?",
    ).bind(sessionId, messageId).first();
    if (inserted) this.broadcast({ type: "chat", messages: [inserted] });
  }
}

export default {
  async fetch() {
    return new Response("wayfarer-room-sync: use ROOM_SYNC Durable Object binding", { status: 200 });
  },
};
