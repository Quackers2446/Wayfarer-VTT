/**
 * Hibernating Durable Object that fans out live session events over WebSockets.
 * D1 remains the source of truth; HTTP PUT on the Pages Function writes state,
 * then notifies this object to broadcast.
 */

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const chatHistory = 200;
const voiceSignalHistory = 240;
const voiceOnlineMs = 12000;
const playerOnlineMs = 60000;

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export class RoomSync {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    // Keep sockets alive while the DO hibernates — no duration charge for pings.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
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

    let msg;
    try {
      msg = typeof message === "string" ? JSON.parse(message) : JSON.parse(new TextDecoder().decode(message));
    } catch {
      this.send(ws, { type: "error", message: "Invalid JSON." });
      return;
    }

    const type = msg?.type;
    if (type === "hello" || type === "heartbeat") {
      await this.touchPlayer(sessionId, controller);
      if (msg.voice) await this.touchVoice(sessionId, controller, msg.voice);
      if (type === "hello") {
        // Accept already sends a snapshot; hello must not re-send the full state payload.
        await this.sendSnapshot(ws);
      } else await this.broadcastPlayers(sessionId);
      return;
    }

    if (type === "voice") {
      await this.handleVoiceMessage(sessionId, controller, msg);
      return;
    }

    if (type === "chat") {
      await this.handleChatMessage(sessionId, controller, msg, ws);
      return;
    }

    this.send(ws, { type: "error", message: "Unknown message type." });
  }

  async webSocketClose(ws) {
    // Presence ages out via last_seen; no forced leave on disconnect.
  }

  async webSocketError(ws) {
    try { ws.close(1011, "error"); } catch { /* ignore */ }
  }

  send(ws, payload) {
    try { ws.send(JSON.stringify(payload)); } catch { /* closed */ }
  }

  broadcast(payload, { except } = {}) {
    const data = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (except && ws === except) continue;
      try { ws.send(data); } catch { /* closed */ }
    }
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
    this.send(ws, {
      type: "state",
      revision: row.revision,
      state,
      map: state.currentMap,
      hasArtwork: Boolean(row.artwork_type),
    });
    this.send(ws, { type: "players", players: await this.listPlayers(sessionId) });
    this.send(ws, {
      type: "voice",
      members: await this.voiceMembers(sessionId),
      signals: [],
      after: 0,
    });
    const chat = await this.recentChat(sessionId, 0);
    if (chat.length) this.send(ws, { type: "chat", messages: chat });
  }

  async handleNotify(body) {
    const sessionId = (body.sessionId || this._sessionId || "").toLowerCase();
    if (!sessionId || !uuid.test(sessionId)) return;
    this._sessionId = sessionId;
    const kind = body.kind || "state";

    if (kind === "state" || kind === "all") {
      const row = await this.env.DB.prepare(
        "SELECT state, revision, artwork_type FROM game_sessions WHERE id=?",
      ).bind(sessionId).first();
      if (row) {
        const state = JSON.parse(row.state);
        this.broadcast({
          type: "state",
          revision: row.revision,
          state,
          map: state.currentMap,
          hasArtwork: Boolean(row.artwork_type),
        });
      }
    }
    if (kind === "players" || kind === "all") {
      this.broadcast({ type: "players", players: await this.listPlayers(sessionId) });
    }
    if (kind === "voice" || kind === "all") {
      this.broadcast({
        type: "voice",
        members: await this.voiceMembers(sessionId),
        signals: body.signals || [],
        after: body.after ?? 0,
      });
    }
    if (kind === "chat") {
      const messages = body.messages || await this.recentChat(sessionId, body.after ?? 0);
      if (messages.length) this.broadcast({ type: "chat", messages });
    }
  }

  async touchPlayer(sessionId, controller) {
    const now = Date.now();
    await this.env.DB.prepare(
      "UPDATE session_players SET last_seen=MAX(last_seen,?) WHERE session_id=? AND controller=?",
    ).bind(now, sessionId, controller).run();
  }

  async touchVoice(sessionId, controller, voice = {}) {
    const now = Date.now();
    const muted = voice.muted === true ? 1 : 0;
    const deafened = voice.deafened === true ? 1 : 0;
    const live = await this.env.DB.prepare(
      "UPDATE session_voice SET last_seen=?, muted=?, deafened=? WHERE session_id=? AND controller=? RETURNING controller",
    ).bind(now, muted, deafened, sessionId, controller).first();
    if (!live && voice.join) {
      await this.env.DB.prepare(`INSERT INTO session_voice (session_id,controller,muted,deafened,joined_at,last_seen)
        VALUES (?,?,?,?,?,?) ON CONFLICT(session_id,controller) DO UPDATE SET muted=excluded.muted, deafened=excluded.deafened, last_seen=excluded.last_seen`)
        .bind(sessionId, controller, muted, deafened, now, now).run();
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
      ...(photo ? { photo } : {}),
    }));
  }

  async broadcastPlayers(sessionId) {
    this.broadcast({ type: "players", players: await this.listPlayers(sessionId) });
  }

  async voiceMembers(sessionId, now = Date.now()) {
    await this.env.DB.prepare(
      "DELETE FROM session_voice WHERE session_id=? AND last_seen < ?",
    ).bind(sessionId, now - 45000).run();
    const { results } = await this.env.DB.prepare(`SELECT v.controller AS id, p.username, v.muted, v.deafened, v.last_seen AS lastSeen
      FROM session_voice v LEFT JOIN session_players p ON p.session_id=v.session_id AND p.controller=v.controller
      WHERE v.session_id=? ORDER BY v.joined_at, v.controller`).bind(sessionId).all();
    return results.map(({ id, username, muted, deafened, lastSeen }) => ({
      id,
      username: username || "Player",
      muted: Boolean(muted),
      deafened: Boolean(deafened),
      lastSeen,
      online: now - lastSeen < voiceOnlineMs,
    }));
  }

  async handleVoiceMessage(sessionId, controller, msg) {
    const action = msg.action;
    const now = Date.now();
    if (action === "leave") {
      await this.env.DB.batch([
        this.env.DB.prepare("DELETE FROM session_voice WHERE session_id=? AND controller=?").bind(sessionId, controller),
        this.env.DB.prepare("DELETE FROM session_voice_signals WHERE session_id=? AND (from_controller=? OR to_controller=?)")
          .bind(sessionId, controller, controller),
      ]);
      this.broadcast({ type: "voice", members: await this.voiceMembers(sessionId, now), signals: [], after: 0 });
      return;
    }
    if (action === "join" || action === "state" || action === "heartbeat") {
      await this.touchVoice(sessionId, controller, { ...msg, join: action === "join" });
      this.broadcast({ type: "voice", members: await this.voiceMembers(sessionId, now), signals: [], after: 0 });
      return;
    }
    if (action === "signal") {
      const signal = msg.signal;
      const kind = signal?.kind;
      const to = signal?.to;
      const signalId = signal?.signalId;
      const payloadAllowed = kind === "ice" ? signal.payload !== undefined : signal.payload != null;
      if (typeof signalId !== "string" || !uuid.test(signalId) || typeof to !== "string" || !uuid.test(to) ||
          !["offer", "answer", "ice", "bye"].includes(kind) || !payloadAllowed) {
        return;
      }
      const payload = JSON.stringify(signal.payload);
      if (payload.length > 48000) return;
      await this.touchVoice(sessionId, controller, msg);
      await this.env.DB.batch([
        this.env.DB.prepare(`INSERT INTO session_voice_signals (session_id,signal_id,from_controller,to_controller,kind,payload,sent_at)
          VALUES (?,?,?,?,?,?,?) ON CONFLICT (session_id,signal_id) DO NOTHING`)
          .bind(sessionId, signalId, controller, to, kind, payload, now),
        this.env.DB.prepare(`DELETE FROM session_voice_signals WHERE session_id=? AND sequence <= (
          SELECT sequence FROM session_voice_signals WHERE session_id=? ORDER BY sequence DESC LIMIT 1 OFFSET ?
        )`).bind(sessionId, sessionId, voiceSignalHistory),
        this.env.DB.prepare("DELETE FROM session_voice_signals WHERE session_id=? AND sent_at < ?").bind(sessionId, now - 60000),
      ]);
      // Deliver only to the target socket(s); also refresh members for everyone.
      const delivery = {
        id: undefined,
        from: controller,
        kind,
        payload: signal.payload,
        time: now,
        signalId,
      };
      // Look up sequence id for cursor continuity.
      const row = await this.env.DB.prepare(
        "SELECT sequence AS id FROM session_voice_signals WHERE session_id=? AND signal_id=?",
      ).bind(sessionId, signalId).first();
      if (row) delivery.id = row.id;

      for (const ws of this.ctx.getWebSockets()) {
        const meta = ws.deserializeAttachment() || {};
        if (meta.controller === to) {
          this.send(ws, {
            type: "voice",
            members: await this.voiceMembers(sessionId, now),
            signals: [delivery],
            after: delivery.id ?? 0,
          });
        }
      }
      // Refresh membership for others without replaying the signal.
      this.broadcast({
        type: "voice",
        members: await this.voiceMembers(sessionId, now),
        signals: [],
        after: 0,
      });
    }
  }

  async recentChat(sessionId, after = 0) {
    const { results } = await this.env.DB.prepare(`
      SELECT c.sequence AS id, c.author, c.body, c.sent_at AS time,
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
      "SELECT sequence AS id, author, body, sent_at AS time FROM session_chat WHERE session_id=? AND message_id=?",
    ).bind(sessionId, messageId).first();
    if (inserted) this.broadcast({ type: "chat", messages: [inserted] });
  }
}

export default {
  async fetch() {
    return new Response("wayfarer-room-sync: use ROOM_SYNC Durable Object binding", { status: 200 });
  },
};
