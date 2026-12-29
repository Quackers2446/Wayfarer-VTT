/** Live WebSocket channel for a shared room. Falls back to HTTP polls when disconnected. */

import { perfBytes, perfCount, perfEnabled, perfSample } from "./perf.mjs";
import { STATE_PATCH_PROTOCOL } from "./state-patch.mjs";

const api = "/api/sessions";

export function sessionLiveUrl(sessionId, controller) {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const query = new URLSearchParams({ controller });
  return `${proto}//${location.host}${api}/${sessionId}/live?${query}`;
}

/**
 * @param {{
 *   sessionId: string,
 *   controller: string,
 *   onState?: (msg: object) => void,
 *   onPatch?: (msg: object) => void,
 *   onPlayers?: (players: object[]) => void,
 *   onVoice?: (msg: object) => void,
 *   onChat?: (messages: object[]) => void,
 *   onTactical?: (msg: object) => void,
 *   onStatus?: (status: 'connecting'|'open'|'closed'|'error') => void,
 * }} options
 */
export function connectSessionLive(options) {
  const {
    sessionId,
    controller,
    onState,
    onPatch,
    onPlayers,
    onVoice,
    onChat,
    onTactical,
    onStatus,
  } = options;

  let socket = null;
  let stopped = false;
  let reconnectTimer = 0;
  let heartbeatTimer = 0;
  let attempt = 0;
  let lastVoice = null;

  function status(value) {
    try { onStatus?.(value); } catch { /* ignore */ }
  }

  function clearTimers() {
    clearTimeout(reconnectTimer);
    clearInterval(heartbeatTimer);
    reconnectTimer = 0;
    heartbeatTimer = 0;
  }

  function send(msg) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  function scheduleReconnect() {
    if (stopped) return;
    const delay = Math.min(15000, 800 * (2 ** Math.min(attempt, 4)));
    attempt += 1;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, delay);
  }

  function handleMessage(event) {
    let bytes = 0;
    if (perfEnabled()) {
      perfCount("wsMessages");
      if (typeof event.data === "string") {
        bytes = new TextEncoder().encode(event.data).length;
        perfBytes("wsBytes", bytes);
        perfSample("wsBytes", bytes);
      }
    }
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "state") {
      if (bytes) perfSample("stateBytes", bytes);
      perfCount("wsState");
      onState?.(msg);
    }
    else if (msg.type === "patch") {
      if (bytes) perfSample("patchBytes", bytes);
      perfCount("wsPatch");
      onPatch?.(msg);
    }
    else if (msg.type === "players") onPlayers?.(msg.players || []);
    else if (msg.type === "voice") onVoice?.(msg);
    else if (msg.type === "chat") onChat?.(msg.messages || []);
    else if (["ping","intent","emote","pet","tactical-view","tactical-clear"].includes(msg.type)) onTactical?.(msg);
  }

  function connect() {
    if (stopped) return;
    clearTimers();
    status("connecting");
    try {
      socket = new WebSocket(sessionLiveUrl(sessionId, controller));
    } catch {
      status("error");
      scheduleReconnect();
      return;
    }

    socket.addEventListener("open", () => {
      attempt = 0;
      status("open");
      send({ type: "hello", protocols: [STATE_PATCH_PROTOCOL], voice: lastVoice || undefined });
      heartbeatTimer = setInterval(() => {
        // App-level heartbeat (auto ping/pong also keeps hibernation happy).
        if (socket?.readyState === WebSocket.OPEN) {
          try { socket.send("ping"); } catch { /* ignore */ }
          send({ type: "heartbeat", voice: lastVoice || undefined });
        }
      }, 20000);
    });

    socket.addEventListener("message", (event) => {
      if (event.data === "pong") return;
      handleMessage(event);
    });

    socket.addEventListener("close", () => {
      clearInterval(heartbeatTimer);
      heartbeatTimer = 0;
      status("closed");
      if (!stopped) scheduleReconnect();
    });

    socket.addEventListener("error", () => {
      status("error");
      try { socket?.close(); } catch { /* ignore */ }
    });
  }

  connect();

  return {
    get connected() {
      return socket?.readyState === WebSocket.OPEN;
    },
    send,
    setVoiceState(voice) {
      lastVoice = voice;
    },
    sendVoice(action, extra = {}) {
      if (action === "leave") {
        lastVoice = null;
      } else {
        // Keep join sticky so a socket reconnect hello can restore DO presence.
        lastVoice = {
          muted: extra.muted === true,
          deafened: extra.deafened === true,
          join: action === "join" || Boolean(lastVoice?.join) || extra.join === true,
          ...(typeof extra.registrationId === "string" ? { registrationId: extra.registrationId }
            : (lastVoice?.registrationId ? { registrationId: lastVoice.registrationId } : {})),
        };
      }
      return send({ type: "voice", action, ...extra });
    },
    sendChat(message) {
      return send({ type: "chat", ...message });
    },
    close() {
      stopped = true;
      clearTimers();
      try { socket?.close(); } catch { /* ignore */ }
      socket = null;
      status("closed");
    },
  };
}
