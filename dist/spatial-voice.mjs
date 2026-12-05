import {subscribeVolume,voiceVolume} from './audio-engine.mjs';
import {escape} from "./format.mjs";
import {icon} from "./icons.mjs";
import {profilePortrait} from "./profile-photo.mjs";
import {readVoice, postVoice} from "./multiplayer.mjs";
import {mapLineClear} from "./map-walls.mjs";
import {
  MAX_RANGE_FT, FEET_PER_SQUARE, feetBetween, proximityGain, proximityGainWithWalls,
  voiceBlockedByWalls, voiceEnclosure, echoWetGain,
} from "./spatial-voice-math.mjs";

const FALLBACK_ICE = [
  {urls: "stun:stun.cloudflare.com:3478"},
  {urls: "stun:stun.l.google.com:19302"},
  {urls: "stun:stun1.l.google.com:19302"},
];
const ONLINE_MS = 12000;
const POLL_MS = 2500;
const HIDDEN_POLL_MS = 8000;
const ICE_REFRESH_MS = 50 * 60 * 1000;
const GAIN_TIME_CONSTANT = 0.08;
const SPEAK_THRESHOLD = 0.018;
const SPEAK_HOLD_MS = 450;
const LINK_RETRY_MS = 4500;
const LINK_RETRY_COOLDOWN_MS = 12000;
const RECOVER_BASE_MS = 8000;
const RECOVER_MAX_MS = 60000;

/** UUID for Chromium + Firefox (randomUUID or getRandomValues fallback). */
function newRegistrationId() {
  try {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  } catch { /* fall through */ }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function gridPos(actor, motion) {
  if (!actor || actor.x == null || actor.y == null) return null;
  const animated = motion?.get?.(actor.id);
  return animated && Number.isFinite(animated.x) && Number.isFinite(animated.y)
    ? {x: animated.x, y: animated.y}
    : {x: actor.x, y: actor.y};
}

function claimedActors(battle, controllerId) {
  if (!battle?.controllers || !controllerId) return [];
  return battle.actors.filter((actor) =>
    actor.side === "party" &&
    battle.controllers[actor.id] === controllerId &&
    actor.x != null &&
    actor.y != null
  );
}

function actorForController(battle, controllerId, preferredId = "") {
  const owned = claimedActors(battle, controllerId);
  if (!owned.length) return null;
  return owned.find((actor) => actor.id === preferredId) ?? owned[0];
}

function stopStream(stream) {
  for (const track of stream?.getTracks?.() ?? []) track.stop();
}

function rmsLevel(analyser, data) {
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const v = (data[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / data.length);
}

export function createSpatialVoice(sessionId, controller) {
  const root = document.createElement("div");
  root.className = "game-voice";
  root.setAttribute("aria-label", "Spatial voice");

  const channel = document.createElement("div");
  channel.className = "game-voice-channel";
  channel.setAttribute("aria-label", "Voice channel");

  const speakingHud = document.createElement("div");
  speakingHud.className = "voice-speaking-hud";
  speakingHud.setAttribute("aria-live", "polite");
  speakingHud.setAttribute("aria-label", "Who is speaking");

  const voicePosKey = "wayfarer-voice-widget-pos-v1";
  const voiceHideKey = "wayfarer-voice-widget-hidden-v1";
  let drag = null;
  // Never auto-open the floating channel on room join — Join lives in the top bar.
  let channelHidden = true;
  try {
    // Only restore an explicit "shown" preference; default stays hidden.
    if (localStorage.getItem(voiceHideKey) === "0") channelHidden = false;
  } catch {}

  function setChannelHidden(hidden) {
    channelHidden = !!hidden;
    try {localStorage.setItem(voiceHideKey, channelHidden ? "1" : "0");} catch {}
    channel.hidden = channelHidden;
  }

  function readSavedPos() {
    try {
      const raw = JSON.parse(localStorage.getItem(voicePosKey) || "null");
      if (raw && Number.isFinite(raw.left) && Number.isFinite(raw.top)) return raw;
    } catch {}
    return null;
  }

  function applyChannelPos(pos = readSavedPos()) {
    if (drag) return;
    if (!pos) {
      // Default: tucked under the top-right chrome, not over the board center.
      channel.style.left = "";
      channel.style.top = "8px";
      channel.style.right = "8px";
      channel.removeAttribute("data-dragged");
      return;
    }
    channel.dataset.dragged = "1";
    channel.style.right = "auto";
    channel.style.left = `${pos.left}px`;
    channel.style.top = `${pos.top}px`;
  }

  function clampChannelPos(left, top) {
    const slot = channel.parentElement;
    if (!slot) return {left, top};
    const maxLeft = Math.max(0, slot.clientWidth - channel.offsetWidth);
    const maxTop = Math.max(0, slot.clientHeight - channel.offsetHeight);
    return {
      left: Math.min(Math.max(0, left), maxLeft),
      top: Math.min(Math.max(0, top), maxTop),
    };
  }

  function bindChannelDrag() {
    const head = channel.querySelector(".voice-channel-head");
    if (!head || head.dataset.dragBound) return;
    head.dataset.dragBound = "1";
    head.addEventListener("pointerdown", (event) => {
      if (event.button != null && event.button !== 0) return;
      if (event.target.closest("button, a, input, select, textarea, [data-voice]")) return;
      const slot = channel.parentElement;
      if (!slot) return;
      const rect = channel.getBoundingClientRect();
      const slotRect = slot.getBoundingClientRect();
      drag = {
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
        slotLeft: slotRect.left,
        slotTop: slotRect.top,
      };
      channel.classList.add("is-dragging");
      channel.dataset.dragged = "1";
      channel.style.right = "auto";
      channel.style.left = `${rect.left - slotRect.left}px`;
      channel.style.top = `${rect.top - slotRect.top}px`;
      try {head.setPointerCapture(event.pointerId);} catch {}
      event.preventDefault();
    });
    const move = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const next = clampChannelPos(
        event.clientX - drag.slotLeft - drag.offsetX,
        event.clientY - drag.slotTop - drag.offsetY,
      );
      channel.style.left = `${next.left}px`;
      channel.style.top = `${next.top}px`;
    };
    const end = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const next = clampChannelPos(
        event.clientX - drag.slotLeft - drag.offsetX,
        event.clientY - drag.slotTop - drag.offsetY,
      );
      channel.style.left = `${next.left}px`;
      channel.style.top = `${next.top}px`;
      try {localStorage.setItem(voicePosKey, JSON.stringify(next));} catch {}
      channel.classList.remove("is-dragging");
      drag = null;
    };
    head.addEventListener("pointermove", move);
    head.addEventListener("pointerup", end);
    head.addEventListener("pointercancel", end);
  }

  const peers = new Map();
  const speakingUntil = new Map();
  let joined = false;
  let muted = false;
  let deafened = false;
  let members = [];
  let status = "";
  let turnReady = null;
  let turnReason = "";
  let cursor = 0;
  let liveCursor = 0;
  let timer;
  let pollBusy = false;
  let stopped = false;
  let joinEpoch = 0;
  let joining = false;
  let localStream;
  let localMeter;
  let audioCtx;
  let masterGain;
  let roomConvolver;
  let roomWetGain;
  let iceServers = FALLBACK_ICE;
  let iceFetchedAt = 0;
  let iceRefreshPromise = null;
  const seenSignalIds = [];
  const seenSignalSet = new Set();
  let battleRef = null;
  let mapRef = null;
  let motionRef = null;
  let playersRef = [];
  let selectedId = "";
  let spatialRaf;
  let speakKey = "";

  function updateVoiceVolume(){
    if(masterGain&&audioCtx)masterGain.gain.setTargetAtTime(deafened?0:voiceVolume(),audioCtx.currentTime,.025);
  }
  const unsubscribeVolume=subscribeVolume(updateVoiceVolume);

  function makeRoomImpulse(ctx) {
    // Short, soft noise tail — reads as a small room, not a hall.
    const seconds = 0.28;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, 2.8);
        data[i] = (Math.random() * 2 - 1) * env * (channel ? 0.85 : 1);
      }
    }
    return impulse;
  }

  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new AudioContext();
      masterGain = audioCtx.createGain();
      masterGain.connect(audioCtx.destination);
      updateVoiceVolume();
      roomConvolver = audioCtx.createConvolver();
      roomConvolver.buffer = makeRoomImpulse(audioCtx);
      roomWetGain = audioCtx.createGain();
      roomWetGain.gain.value = 0;
      roomConvolver.connect(roomWetGain);
      roomWetGain.connect(masterGain);
    }
    if (audioCtx.state === "suspended") void audioCtx.resume();
    return audioCtx;
  }

  function setRoomEcho(enclosure) {
    if (!roomWetGain || !audioCtx) return;
    const wet = echoWetGain(enclosure);
    try {
      roomWetGain.gain.cancelScheduledValues(audioCtx.currentTime);
      roomWetGain.gain.setTargetAtTime(wet, audioCtx.currentTime, GAIN_TIME_CONSTANT);
    } catch {
      roomWetGain.gain.value = wet;
    }
  }

  function makeMeter(stream) {
    ensureAudio();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.55;
    source.connect(analyser);
    return {source, analyser, data: new Uint8Array(analyser.frequencyBinCount)};
  }

  function disposeMeter(meter) {
    try {meter?.source?.disconnect();} catch {}
  }

  function applyDeafGain() {
    updateVoiceVolume();
  }

  function applyMuteTracks() {
    for (const track of localStream?.getAudioTracks() ?? []) track.enabled = joined && !muted && !deafened;
  }

  function playerOf(id) {
    return playersRef.find((player) => player.id === id)
      ?? members.find((member) => member.id === id)
      ?? {id, username: "Player"};
  }

  function identityFor(id) {
    const player = playerOf(id);
    const preferred = id === controller ? selectedId : "";
    const actor = actorForController(battleRef, id, preferred);
    if (actor) {
      return {
        id,
        label: actor.name,
        kind: "character",
        tokenImage: actor.tokenImage || "",
        initials: (actor.marker || actor.name || "?").toString().charAt(0).toUpperCase(),
      };
    }
    return {
      id,
      label: player.username || "Player",
      kind: "profile",
      photo: player.photo || "",
      initials: (player.username || "?").trim().charAt(0).toUpperCase(),
    };
  }

  function avatarMarkup(identity, className = "voice-avatar") {
    if (identity.kind === "character" && identity.tokenImage && sessionId) {
      return `<span class="${className}" aria-hidden="true"><img src="/api/sessions/${sessionId}/tokens/${identity.tokenImage}" alt="" decoding="async"></span>`;
    }
    if (identity.kind === "profile" && identity.photo) {
      return profilePortrait({id: identity.id, photo: identity.photo, username: identity.label}, className);
    }
    return `<span class="${className}" aria-hidden="true">${escape(identity.initials || "?")}</span>`;
  }

  function stateBadges(member) {
    const bits = [];
    if (member.deafened) bits.push(`<span class="voice-badge" title="Deafened">${icon("deafOff", 12)}</span>`);
    else if (member.muted) bits.push(`<span class="voice-badge" title="Muted">${icon("micOff", 12)}</span>`);
    return bits.join("");
  }

  function isSpeaking(id) {
    return (speakingUntil.get(id) ?? 0) > Date.now();
  }

  function noteSpeaking(id, active) {
    if (active) speakingUntil.set(id, Date.now() + SPEAK_HOLD_MS);
  }

  function sampleSpeaking() {
    const now = Date.now();
    if (joined && localMeter && localStream && !muted && !deafened) {
      noteSpeaking(controller, rmsLevel(localMeter.analyser, localMeter.data) >= SPEAK_THRESHOLD);
    } else {
      speakingUntil.delete(controller);
    }
    for (const [id, peer] of peers) {
      if (!peer.meter) continue;
      const member = members.find((entry) => entry.id === id);
      if (member?.muted || member?.deafened) {
        speakingUntil.delete(id);
        continue;
      }
      noteSpeaking(id, rmsLevel(peer.meter.analyser, peer.meter.data) >= SPEAK_THRESHOLD);
    }
    for (const [id, until] of [...speakingUntil]) {
      if (until <= now) speakingUntil.delete(id);
    }
  }

  function speakingList() {
    return [...speakingUntil.keys()]
      .filter((id) => {
        if (!isSpeaking(id)) return false;
        if (id === controller) return joined;
        if (!members.some((member) => member.id === id && member.online)) return false;
        // Hide "is talking" chips when the peer is too far or behind a wall.
        return !peers.get(id)?.outOfRange;
      })
      .sort((a, b) => (a === controller ? 0 : 1) - (b === controller ? 0 : 1) || a.localeCompare(b));
  }

  function paintSpeaking() {
    const active = speakingList();
    const key = active.join("|") + ":" + members.map((m) => `${m.id}:${m.muted}:${m.deafened}`).join(",");
    for (const node of document.querySelectorAll("[data-voice-member]")) {
      node.classList.toggle("is-speaking", isSpeaking(node.dataset.voiceMember));
    }
    if (key === speakKey) return;
    speakKey = key;
    speakingHud.innerHTML = active.map((id) => {
      const identity = identityFor(id);
      return `<div class="voice-speaking-chip is-speaking" data-speaker="${escape(id)}">
        ${avatarMarkup(identity, "voice-avatar voice-avatar-lg")}
        <span class="voice-speaking-name">${escape(identity.label)}${id === controller ? " (you)" : ""}</span>
      </div>`;
    }).join("");
    speakingHud.hidden = !active.length;
  }

  function peerLinkState(peer) {
    if (!peer || peer.closed) return "missing";
    const connection = peer.pc.connectionState;
    const ice = peer.pc.iceConnectionState;
    if (connection === "connected" || connection === "completed" || ice === "connected" || ice === "completed") {
      return peer.stream?.getAudioTracks?.().some((track) => track.readyState === "live") ? "linked" : "connecting";
    }
    if (connection === "failed" || ice === "failed" || connection === "closed") return "failed";
    return "connecting";
  }

  function memberSubtitle(member, flags) {
    const identity = identityFor(member.id);
    if (member.id === controller) {
      if (flags.deafened) return "Deafened";
      if (flags.muted) return "Muted";
      return identity.kind === "character" ? (playerOf(member.id).username || "Player") : "Connected";
    }
    const peer = peers.get(member.id);
    const link = peerLinkState(peer);
    if (link === "linked") {
      if (flags.deafened) return "Deafened";
      if (flags.muted) return "Muted";
      if (peer?.outOfRange) return "Too far to hear";
      if (peer?.walled) return "Muffled";
      return identity.kind === "character" ? (playerOf(member.id).username || "Player") : "Connected";
    }
    if (link === "failed") return "Audio link failed";
    return "Connecting audio…";
  }

  function memberRow(member) {
    const identity = identityFor(member.id);
    const self = member.id === controller;
    const flags = self ? {muted, deafened} : member;
    const subtitle = memberSubtitle(member, flags);
    const link = self ? "linked" : peerLinkState(peers.get(member.id));
    return `<li class="voice-channel-row${isSpeaking(member.id) ? " is-speaking" : ""}${link === "linked" ? " is-linked" : link === "failed" ? " is-link-failed" : " is-linking"}" data-voice-member="${escape(member.id)}" title="${escape(identity.label)}">
      ${avatarMarkup(identity, "voice-avatar")}
      <span class="voice-channel-meta">
        <strong>${escape(identity.label)}${self ? " (you)" : ""}</strong>
        <small>${escape(subtitle)}</small>
      </span>
      ${stateBadges(flags)}
    </li>`;
  }

  function renderChannel(online) {
    channel.hidden = channelHidden;
    if (channelHidden) {
      channel.innerHTML = "";
      return;
    }
    const empty = !online.length;
    channel.innerHTML = `<div class="voice-channel ${joined ? "is-live" : ""}">
      <header class="voice-channel-head" title="Drag to move">
        <span class="voice-channel-title">${icon("headphones", 14)} Voice</span>
        <span class="voice-channel-head-end">
          <span class="voice-channel-count">${empty ? "Empty" : online.length + (online.length === 1 ? " connected" : " connected")}</span>
          <button type="button" class="voice-channel-close" data-voice="hide-channel" aria-label="Hide voice panel" title="Hide voice panel">${icon("close", 14)}</button>
        </span>
      </header>
      ${empty
        ? `<p class="voice-channel-empty">No one is in proximity voice. Join to talk with players near your token.</p>`
        : `<ul class="voice-channel-list">${online.map(memberRow).join("")}</ul>`}
      <div class="voice-channel-actions">
        ${joined ? `
          <button type="button" class="game-button" data-voice="mute" aria-pressed="${muted || deafened}" title="${muted || deafened ? "Unmute" : "Mute"}">${icon(muted || deafened ? "micOff" : "mic", 15)}<span>${muted || deafened ? "Unmute" : "Mute"}</span></button>
          <button type="button" class="game-button" data-voice="deafen" aria-pressed="${deafened}" title="${deafened ? "Undeafen" : "Deafen"}">${icon(deafened ? "deafOff" : "headphones", 15)}<span>${deafened ? "Undeafen" : "Deafen"}</span></button>
          <button type="button" class="game-button" data-voice="leave" title="Leave voice">${icon("phoneOff", 15)}<span>Leave</span></button>
        ` : `
          <button type="button" class="game-button game-voice-join" data-voice="join" ${joining ? "disabled" : ""} title="Join proximity voice">${icon("mic", 15)}<span>${joining ? "Joining…" : "Join voice"}</span></button>
        `}
      </div>
      ${status ? `<p class="voice-channel-status" role="status">${escape(status)}</p>` : ""}
      ${turnReady === false ? `<p class="voice-channel-status voice-channel-warn">${
        turnReason === "capped"
          ? "Voice relay is paused this month to stay within Cloudflare’s free allowance. Same-network calls may still work."
          : turnReason === "disabled"
            ? "Voice relay is turned off."
            : "Relay (TURN) isn’t configured — friends on other networks may not connect."
      }</p>` : ""}
    </div>`;
    bindChannelDrag();
    applyChannelPos();
  }

  function render() {
    const online = members.filter((member) => member.online);
    const showChannelBtn = channelHidden
      ? `<button type="button" class="game-button" data-voice="show-channel" aria-label="Show voice panel" title="Show voice panel">${icon("headphones", 16)}<span class="game-button-label">Voice</span></button>`
      : "";
    if (!joined) {
      // Always keep a Join entry in the bar so mobile (and hidden-panel) users can find voice.
      root.innerHTML = `<div class="game-voice-bar">
        <button type="button" class="game-button game-voice-join" data-voice="join" ${joining ? "disabled" : ""} aria-label="${joining ? "Joining voice" : "Join proximity voice"}" title="Join proximity voice">${icon("mic", 16)}<span class="game-button-label">${joining ? "Joining…" : "Join voice"}</span></button>
        ${showChannelBtn}
      </div>`;
    } else {
      root.innerHTML = `<div class="game-voice-bar game-voice-live" title="You’re in proximity voice">
        <span class="game-voice-live-label">${icon("headphones", 14)} In voice</span>
        <button type="button" class="game-button" data-voice="mute" aria-pressed="${muted || deafened}" aria-label="${muted || deafened ? "Unmute" : "Mute"}" title="${muted || deafened ? "Unmute" : "Mute"}">${icon(muted || deafened ? "micOff" : "mic", 16)}</button>
        <button type="button" class="game-button" data-voice="deafen" aria-pressed="${deafened}" aria-label="${deafened ? "Undeafen" : "Deafen"}" title="${deafened ? "Undeafen" : "Deafen"}">${icon(deafened ? "deafOff" : "headphones", 16)}</button>
        <button type="button" class="game-button" data-voice="leave" aria-label="Leave voice" title="Leave voice">${icon("phoneOff", 16)}</button>
        ${showChannelBtn}
      </div>`;
    }
    renderChannel(online);
    paintSpeaking();
  }

  function openVoicePanel() {
    setChannelHidden(false);
    render();
    void poll();
    try {
      channel.scrollIntoView?.({block: "nearest", inline: "nearest"});
    } catch {}
  }

  let liveChannel = null;
  let livePollPaused = false;
  let activeRegistrationId = "";

  async function rejoinHttpVoice(epoch) {
    const registrationId = newRegistrationId();
    const result = await postVoice(sessionId, {
      controller, action: "join", muted, deafened, registrationId,
    });
    // Leave (or a newer join) may have completed while this request was in flight.
    if (epoch !== joinEpoch || !joined || stopped) {
      // Scoped leave: only removes this registrationId, never a newer join's seat.
      try {await postVoice(sessionId, {controller, action: "leave", registrationId});} catch {}
      return null;
    }
    activeRegistrationId = registrationId;
    liveChannel?.setVoiceState?.({ muted, deafened, join: true, registrationId });
    liveChannel?.sendVoice?.("join", { muted, deafened, registrationId });
    return result;
  }

  async function withVoiceRegistration(action) {
    const epoch = joinEpoch;
    try {
      return await action();
    } catch (error) {
      // RoomSync may have aged out presence after the live socket dropped.
      if (epoch !== joinEpoch || !joined || stopped || error.status !== 409) throw error;
      const restored = await rejoinHttpVoice(epoch);
      if (restored == null || epoch !== joinEpoch || !joined || stopped) {
        const stale = new Error("Voice registration cancelled.");
        stale.status = 409;
        throw stale;
      }
      return action();
    }
  }

  async function signal(to, kind, payload) {
    const signal = {to, kind, payload, signalId: crypto.randomUUID()};
    if (liveChannel?.connected && liveChannel.sendVoice("signal", { signal, muted, deafened })) return;
    await withVoiceRegistration(() =>
      postVoice(sessionId, { controller, action: "signal", signal }));
  }

  async function publishState() {
    if (!joined) return;
    liveChannel?.setVoiceState?.({
      muted, deafened, join: true,
      ...(activeRegistrationId ? { registrationId: activeRegistrationId } : {}),
    });
    if (liveChannel?.connected && liveChannel.sendVoice("state", { muted, deafened })) return;
    await withVoiceRegistration(() =>
      postVoice(sessionId, {controller, action: "state", muted, deafened}));
  }

  function rememberSignalId(signalId) {
    if (typeof signalId !== "string" || !signalId) return false;
    if (seenSignalSet.has(signalId)) return true;
    seenSignalSet.add(signalId);
    seenSignalIds.push(signalId);
    while (seenSignalIds.length > 400) {
      const old = seenSignalIds.shift();
      seenSignalSet.delete(old);
    }
    return false;
  }

  function clearSignalMemory() {
    seenSignalIds.length = 0;
    seenSignalSet.clear();
  }

  function applyLiveVoice(msg) {
    if (!msg || stopped) return;
    // Roster frames must not move the HTTP replay cursor — only ordered inbox polls do.
    if (Array.isArray(msg.members)) syncMembers(msg.members);
    if (joined && Array.isArray(msg.signals) && msg.signals.length) {
      for (const message of msg.signals) void handleSignal(message);
    }
    ensureFrame();
  }

  function attachLive(live) {
    liveChannel = live || null;
    livePollPaused = Boolean(live?.connected);
    // Only voice-joined tabs publish voice on the game hello/heartbeat.
    if (joined) {
      live?.setVoiceState?.({
        muted, deafened, join: true,
        ...(activeRegistrationId ? { registrationId: activeRegistrationId } : {}),
      });
    } else live?.setVoiceState?.(null);
  }

  function closePeer(id, {preserveRetry = false} = {}) {
    const peer = peers.get(id);
    if (!peer) return;
    peer.closed = true;
    try {peer.pc.close();} catch {}
    disposeMeter(peer.meter);
    peer.source?.disconnect();
    peer.panner?.disconnect();
    peer.gain?.disconnect();
    try {peer.gain?.disconnect(roomConvolver);} catch {}
    releaseRemoteAudio(peer);
    peers.delete(id);
    speakingUntil.delete(id);
    signalQueues.delete(id);
    if (!preserveRetry) {
      recoverCooldown.delete(id);
      recoverAttempts.delete(id);
    }
  }

  function setPeerGain(peer, target) {
    if (!peer.gain || !audioCtx) return;
    const value = deafened ? 0 : target;
    try {
      peer.gain.gain.cancelScheduledValues(audioCtx.currentTime);
      peer.gain.gain.setTargetAtTime(value, audioCtx.currentTime, GAIN_TIME_CONSTANT);
    } catch {
      peer.gain.gain.value = value;
    }
  }

  function releaseRemoteAudio(peer) {
    if (!peer) return;
    try {peer.audioEl?.pause();} catch {}
    if (peer.audioEl) {
      try {peer.audioEl.srcObject = null;} catch {}
      peer.audioEl.remove();
    }
    peer.audioEl = null;
  }

  function attachRemote(id, stream) {
    const peer = peers.get(id);
    if (!peer || !stream) return;
    ensureAudio();
    disposeMeter(peer.meter);
    peer.source?.disconnect();
    peer.panner?.disconnect();
    peer.gain?.disconnect();
    try {peer.gain?.disconnect(roomConvolver);} catch {}
    releaseRemoteAudio(peer);
    // Chromium often won't decode remote WebRTC audio into Web Audio unless the
    // stream also has an HTMLMediaElement sink. Keep it silent; spatial gain plays it.
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.setAttribute("playsinline", "");
    audioEl.volume = 0;
    audioEl.srcObject = stream;
    audioEl.style.display = "none";
    document.body.appendChild(audioEl);
    void audioEl.play().catch(() => {});
    const source = audioCtx.createMediaStreamSource(stream);
    const panner = audioCtx.createPanner();
    panner.panningModel = "HRTF";
    // Proximity gain owns loudness vs feet; keep panner rolloff light so HRTF doesn't crush volume by ~30 ft.
    panner.distanceModel = "linear";
    panner.refDistance = 1;
    panner.maxDistance = MAX_RANGE_FT / FEET_PER_SQUARE;
    panner.rolloffFactor = 0.2;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    source.connect(panner);
    panner.connect(gain);
    gain.connect(masterGain);
    if (roomConvolver) gain.connect(roomConvolver);
    peer.audioEl = audioEl;
    peer.source = source;
    peer.panner = panner;
    peer.gain = gain;
    peer.stream = stream;
    peer.meter = makeMeter(stream);
    updateSpatial();
  }

  const signalQueues = new Map();
  const recoverCooldown = new Map();
  const recoverAttempts = new Map();

  function bufferIce(peer, negotiationId, candidate) {
    const key = negotiationId || "";
    let list = peer.iceByNeg.get(key);
    if (!list) {
      list = [];
      peer.iceByNeg.set(key, list);
    }
    list.push(candidate);
  }

  async function flushIce(peer, negotiationId = peer.negotiationId) {
    if (!peer?.remoteSet || !peer.pc.remoteDescription) return;
    const key = negotiationId || "";
    const pending = peer.iceByNeg.get(key) || [];
    peer.iceByNeg.delete(key);
    for (const candidate of pending) {
      try {await peer.pc.addIceCandidate(candidate);} catch (error) {
        if (!peer.ignoreOffer) console.warn("ICE candidate rejected", error);
      }
    }
  }

  function beginNegotiation(peer) {
    peer.negotiationId = crypto.randomUUID();
    peer.remoteSet = false;
    peer.iceByNeg.clear();
    return peer.negotiationId;
  }

  function descriptionWithNeg(desc, negotiationId) {
    return {type: desc.type, sdp: desc.sdp, negotiationId};
  }

  function parseDescription(payload) {
    if (!payload || typeof payload !== "object") return {desc: payload, negotiationId: null};
    const {negotiationId = null, negotiation: _legacy, ...desc} = payload;
    return {
      desc,
      negotiationId: typeof negotiationId === "string" && negotiationId ? negotiationId : null,
    };
  }

  function makePeer(id) {
    if (id === controller) return null;
    if (peers.has(id)) return peers.get(id);
    const pc = new RTCPeerConnection({iceServers});
    const peer = {
      pc,
      polite: controller < id,
      makingOffer: false,
      ignoreOffer: false,
      remoteSet: false,
      iceByNeg: new Map(),
      negotiationId: null,
      reconnecting: false,
      closed: false,
      born: Date.now(),
      lastOfferAt: 0,
    };
    peers.set(id, peer);
    if (localStream) for (const track of localStream.getTracks()) pc.addTrack(track, localStream);
    pc.onnegotiationneeded = () => {
      if (peer.closed || peers.get(id) !== peer || !joined || stopped) return;
      // Impolite peer drives offers; polite waits and answers (perfect negotiation).
      if (peer.polite || peer.negotiationId || peer.makingOffer || peer.reconnecting) return;
      void renegotiate(id).catch(() => {});
    };
    pc.onicecandidate = (event) => {
      if (peer.closed || !peer.negotiationId) return;
      const negotiationId = peer.negotiationId;
      // null candidate marks end-of-candidates; still forward so the remote can complete checks
      const payload = event.candidate
        ? {...event.candidate.toJSON(), negotiationId}
        : {candidate: null, negotiationId};
      void signal(id, "ice", payload).catch(() => {});
    };
    pc.ontrack = (event) => {
      attachRemote(id, event.streams[0] ?? new MediaStream([event.track]));
      render();
    };
    pc.onconnectionstatechange = () => {
      if (peer.closed || peers.get(id) !== peer) return;
      const state = pc.connectionState;
      if (state === "failed") void recoverPeer(id).catch(() => {});
      else if (state === "connected" || state === "completed") {
        recoverAttempts.delete(id);
        recoverCooldown.delete(id);
        if (status === "Voice reconnecting…" || status === "Connecting audio…") {
          status = "";
        }
        render();
      } else if (state === "closed") closePeer(id);
      else render();
    };
    pc.oniceconnectionstatechange = () => {
      if (peer.closed || peers.get(id) !== peer) return;
      if (pc.iceConnectionState === "failed") void recoverPeer(id).catch(() => {});
      else render();
    };
    return peer;
  }

  async function maintainPeerLinks() {
    if (!joined || stopped) return;
    const now = Date.now();
    let linking = false;
    let failed = false;
    for (const [id, peer] of peers) {
      if (peer.closed) continue;
      const link = peerLinkState(peer);
      if (link === "linked") continue;
      if (link === "failed") {
        failed = true;
        void recoverPeer(id).catch(() => {});
        continue;
      }
      linking = true;
      // Stuck in "new"/"connecting" never reaches "failed" if the first offer was missed.
      if (peer.polite) continue;
      if (now - peer.born < LINK_RETRY_MS) continue;
      if (now - peer.lastOfferAt < LINK_RETRY_COOLDOWN_MS) continue;
      peer.lastOfferAt = now;
      void renegotiate(id, {iceRestart: Boolean(peer.pc.remoteDescription)}).catch(() => {});
    }
    const nextStatus = failed ? "Voice reconnecting…" : linking ? "Connecting audio…" : "";
    if (nextStatus !== status && (nextStatus || status === "Connecting audio…" || status === "Voice reconnecting…")) {
      status = nextStatus;
      render();
    }
  }

  async function recoverPeer(id) {
    const peer = peers.get(id);
    if (!peer || peer.reconnecting || peer.makingOffer || peer.closed || !joined || stopped) return;
    const attempt = recoverAttempts.get(id) || 0;
    const wait = Math.min(RECOVER_MAX_MS, RECOVER_BASE_MS * (2 ** Math.min(attempt, 3)));
    const jittered = Math.floor(wait * (0.75 + Math.random() * 0.5));
    const last = recoverCooldown.get(id) ?? 0;
    if (Date.now() - last < jittered) return;
    recoverCooldown.set(id, Date.now());
    recoverAttempts.set(id, attempt + 1);
    peer.reconnecting = true;
    status = "Voice reconnecting…";
    render();
    try {
      // Reuse cached TURN unless credentials are stale — forced refresh on every fail burns quota.
      await refreshIce(false);
      if (!joined || stopped || peers.get(id) !== peer || peer.closed) return;
      // Prefer ICE restart in-place; tear down only if restart isn't possible.
      const canRestart = peer.pc.remoteDescription && peer.pc.signalingState === "stable";
      if (canRestart && !peer.polite) {
        try {
          peer.makingOffer = true;
          const negotiationId = beginNegotiation(peer);
          const offer = await peer.pc.createOffer({iceRestart: true});
          if (peers.get(id) !== peer || peer.closed) return;
          await peer.pc.setLocalDescription(offer);
          await signal(id, "offer", descriptionWithNeg(peer.pc.localDescription, negotiationId));
          return;
        } catch {
          // fall through to full rebuild
        } finally {
          peer.makingOffer = false;
        }
      } else if (canRestart && peer.polite) {
        // Impolite peer drives the restart; wait for their offer.
        return;
      }
      // Keep retry backoff across rebuild so a flaky peer cannot storm offers.
      closePeer(id, {preserveRetry: true});
      if (!joined || stopped) return;
      if (controller > id) await renegotiate(id);
      else makePeer(id);
    } finally {
      const next = peers.get(id);
      if (next) next.reconnecting = false;
    }
  }

  async function refreshIce(force = false) {
    if (!force && iceFetchedAt && Date.now() - iceFetchedAt < ICE_REFRESH_MS) return;
    if (iceRefreshPromise) return iceRefreshPromise;
    iceRefreshPromise = (async () => {
      try {
        const result = await postVoice(sessionId, {controller, action: "ice"});
        if (Array.isArray(result.iceServers) && result.iceServers.length) {
          iceServers = result.iceServers;
          iceFetchedAt = Date.now();
          if (result.turn != null) {
            turnReady = result.turn !== false;
            turnReason = result.turnReason || "";
          }
          for (const peer of peers.values()) {
            try {peer.pc.setConfiguration({iceServers});} catch {}
          }
        }
      } catch {
        /* keep prior ICE */
      } finally {
        iceRefreshPromise = null;
      }
    })();
    return iceRefreshPromise;
  }

  function iceCandidateFromPayload(payload) {
    if (payload == null) return null;
    if (typeof payload === "object" && ("negotiationId" in payload || "negotiation" in payload)) {
      if (payload.candidate === null && Object.keys(payload).every((key) =>
        key === "candidate" || key === "negotiationId" || key === "negotiation")) return null;
      const {negotiationId: _id, negotiation: _neg, ...candidate} = payload;
      if (candidate.candidate == null && candidate.sdpMid == null && candidate.sdpMLineIndex == null) {
        return null;
      }
      return candidate;
    }
    return payload;
  }

  function iceNegotiationIdFromPayload(payload) {
    if (payload && typeof payload === "object" && typeof payload.negotiationId === "string" && payload.negotiationId) {
      return payload.negotiationId;
    }
    return null;
  }

  async function renegotiate(id, {iceRestart = false} = {}) {
    let peer = makePeer(id);
    if (!peer || peer.polite || peer.closed || peer.makingOffer) return;
    try {
      peer.makingOffer = true;
      peer.lastOfferAt = Date.now();
      // Unanswered prior offer leaves us stuck in have-local-offer; roll back or rebuild.
      if (peer.pc.signalingState === "have-local-offer") {
        try {
          await peer.pc.setLocalDescription({type: "rollback"});
          peer.remoteSet = false;
          peer.iceByNeg.clear();
        } catch {
          closePeer(id, {preserveRetry: true});
          if (!joined || stopped) return;
          peer = makePeer(id);
          if (!peer || peer.polite || peer.closed) return;
          peer.makingOffer = true;
          peer.lastOfferAt = Date.now();
        }
      }
      const negotiationId = beginNegotiation(peer);
      const offer = await peer.pc.createOffer(iceRestart ? {iceRestart: true} : undefined);
      if (peer.closed || peers.get(id) !== peer) return;
      if (peer.pc.signalingState !== "stable" && peer.pc.signalingState !== "have-local-offer") return;
      await peer.pc.setLocalDescription(offer);
      await signal(id, "offer", descriptionWithNeg(peer.pc.localDescription, negotiationId));
    } finally {
      if (peer) peer.makingOffer = false;
    }
  }

  async function handleSignalBody(message) {
    const from = message.from;
    if (!from || from === controller) return;
    const peer = makePeer(from);
    if (!peer || peer.closed) return;
    const {kind, payload} = message;
    try {
      if (kind === "offer") {
        const offerCollision = peer.makingOffer || peer.pc.signalingState !== "stable";
        peer.ignoreOffer = !peer.polite && offerCollision;
        if (peer.ignoreOffer) return;
        const {desc, negotiationId} = parseDescription(payload);
        // Adopt the offerer's ID so rebuilds on either side stay aligned.
        peer.negotiationId = negotiationId || peer.negotiationId || crypto.randomUUID();
        for (const key of [...peer.iceByNeg.keys()]) {
          if (key && key !== peer.negotiationId) peer.iceByNeg.delete(key);
        }
        await peer.pc.setRemoteDescription(desc);
        peer.remoteSet = true;
        await flushIce(peer, peer.negotiationId);
        await flushIce(peer, ""); // legacy candidates that arrived before negotiation IDs
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        await signal(from, "answer", descriptionWithNeg(peer.pc.localDescription, peer.negotiationId));
      } else if (kind === "answer") {
        if (peer.pc.signalingState !== "have-local-offer") return;
        const {desc, negotiationId} = parseDescription(payload);
        if (negotiationId && peer.negotiationId && negotiationId !== peer.negotiationId) return;
        await peer.pc.setRemoteDescription(desc);
        peer.remoteSet = true;
        await flushIce(peer, peer.negotiationId);
        await flushIce(peer, "");
      } else if (kind === "ice") {
        if (peer.ignoreOffer) return;
        const negotiationId = iceNegotiationIdFromPayload(payload);
        const candidate = iceCandidateFromPayload(payload);
        // Legacy peers omit negotiationId — apply against the active remote description.
        if (!negotiationId) {
          if (peer.remoteSet && peer.pc.remoteDescription) {
            try {await peer.pc.addIceCandidate(candidate);} catch (error) {
              if (!peer.ignoreOffer) throw error;
            }
          } else {
            bufferIce(peer, "", candidate);
          }
          return;
        }
        // Buffer early / unmatched IDs; never drop candidates that arrive before their offer.
        if (negotiationId !== peer.negotiationId || !peer.remoteSet || !peer.pc.remoteDescription) {
          bufferIce(peer, negotiationId, candidate);
          if (negotiationId === peer.negotiationId && peer.remoteSet) {
            await flushIce(peer, negotiationId);
          }
          return;
        }
        try {await peer.pc.addIceCandidate(candidate);} catch (error) {
          if (!peer.ignoreOffer) throw error;
        }
      } else if (kind === "bye") {
        closePeer(from);
      }
    } catch (error) {
      status = error.message || "Voice signaling failed.";
      render();
    }
  }

  async function handleSignal(message) {
    const from = message.from;
    if (!from || from === controller) return;
    if (rememberSignalId(message.signalId)) return;
    const prev = signalQueues.get(from) ?? Promise.resolve();
    const next = prev.then(() => handleSignalBody(message), () => handleSignalBody(message));
    signalQueues.set(from, next.catch(() => {}));
    await next;
  }

  function syncMembers(list) {
    const now = Date.now();
    members = (list ?? []).map((member) => ({
      ...member,
      online: member.online ?? (now - (member.lastSeen ?? 0) < ONLINE_MS),
    }));
    const live = new Set(members.filter((member) => member.online && member.id !== controller).map((member) => member.id));
    for (const id of peers.keys()) if (!live.has(id)) closePeer(id);
    if (joined) {
      for (const id of live) {
        if (!peers.has(id) && controller > id) void renegotiate(id).catch(() => {});
        else makePeer(id);
      }
      void maintainPeerLinks();
    }
    render();
  }

  function updateSpatial() {
    if (!joined || !audioCtx) return;
    if (battleRef) battleRef._voiceSelected = selectedId;
    const listenerActor = actorForController(battleRef, controller, selectedId);
    const listener = gridPos(listenerActor, motionRef);
    const listenerNode = audioCtx.listener;
    if (listener && listenerNode.positionX) {
      listenerNode.positionX.value = listener.x;
      listenerNode.positionY.value = 0;
      listenerNode.positionZ.value = listener.y;
      listenerNode.forwardX.value = 0;
      listenerNode.forwardY.value = 0;
      listenerNode.forwardZ.value = -1;
      listenerNode.upX.value = 0;
      listenerNode.upY.value = 1;
      listenerNode.upZ.value = 0;
    } else if (listener && listenerNode.setPosition) {
      listenerNode.setPosition(listener.x, 0, listener.y);
    }
    let echoMix = 0;
    let echoSamples = 0;
    for (const [id, peer] of peers) {
      if (!peer.panner || !peer.gain) continue;
      const remoteActor = actorForController(battleRef, id);
      const pos = gridPos(remoteActor, motionRef);
      const distance = feetBetween(listener, pos);
      const walled = Boolean(listener && pos && voiceBlockedByWalls(mapRef, battleRef, listener, pos, mapLineClear));
      // No token for either side → full-volume table voice (avoids a silent "connected" call).
      // Both tokens placed → proximity falloff; walls/closed doors muffle instead of muting.
      if (!listener || !pos) setPeerGain(peer, 1);
      else setPeerGain(peer, proximityGainWithWalls(distance, walled));
      peer.outOfRange = Boolean(listener && pos && proximityGain(distance) <= 0);
      peer.walled = walled;
      if (listener && pos) {
        echoMix += voiceEnclosure(mapRef, battleRef, listener, pos, mapLineClear);
        echoSamples += 1;
      }
      if (!pos) continue;
      if (peer.panner.positionX) {
        peer.panner.positionX.value = pos.x;
        peer.panner.positionY.value = 0;
        peer.panner.positionZ.value = pos.y;
      } else if (peer.panner.setPosition) {
        peer.panner.setPosition(pos.x, 0, pos.y);
      }
    }
    // Soft room ring from how enclosed you (and the speaker) are — open maps stay dry.
    if (echoSamples) setRoomEcho(echoMix / echoSamples);
    else setRoomEcho(listener ? voiceEnclosure(mapRef, battleRef, listener, null, mapLineClear) : 0);
  }

  function tickFrame() {
    spatialRaf = undefined;
    sampleSpeaking();
    updateSpatial();
    paintSpeaking();
    if ((joined || members.some((member) => member.online)) && !stopped) {
      spatialRaf = requestAnimationFrame(tickFrame);
    }
  }

  function ensureFrame() {
    if (!spatialRaf && !stopped) spatialRaf = requestAnimationFrame(tickFrame);
  }

  function mountSpeakingHud() {
    const stage = document.querySelector(".game-stage");
    if (stage && speakingHud.parentElement !== stage) stage.appendChild(speakingHud);
  }

  async function poll() {
    if (stopped || pollBusy) return;
    clearTimeout(timer);
    // Prefer the room live socket for members/signals/heartbeat while it is up.
    if (liveChannel?.connected) {
      livePollPaused = true;
      if (joined) {
        liveChannel.setVoiceState?.({
          muted, deafened, join: true,
          ...(activeRegistrationId ? { registrationId: activeRegistrationId } : {}),
        });
        liveChannel.sendVoice("heartbeat", { muted, deafened });
        if (Date.now() - iceFetchedAt > ICE_REFRESH_MS) void refreshIce(true);
      }
      ensureFrame();
      if (!stopped) timer = setTimeout(poll, document.hidden ? HIDDEN_POLL_MS : 8000);
      return;
    }
    livePollPaused = false;
    if (!joined && channelHidden) return;
    pollBusy = true;
    let retryDelay = 0;
    try {
      const snapshot = await readVoice(
        sessionId,
        controller,
        joined ? cursor : undefined,
        joined ? liveCursor : undefined,
      );
      if (stopped) return;
      syncMembers(snapshot.members);
      if (joined) {
        for (const message of snapshot.signals ?? []) await handleSignal(message);
        if (snapshot.after != null) cursor = snapshot.after;
        if (snapshot.afterLive != null) liveCursor = snapshot.afterLive;
        try {
          await withVoiceRegistration(() =>
            postVoice(sessionId, {controller, action: "heartbeat", muted, deafened}));
        } catch {
          /* next poll retries */
        }
        if (Date.now() - iceFetchedAt > ICE_REFRESH_MS) void refreshIce(true);
      }
      ensureFrame();
    } catch (error) {
      if (error.code === "database-quota") retryDelay = 60000;
      if (joined) status = error.message || "Voice reconnecting…";
      render();
    } finally {
      pollBusy = false;
      if (!stopped) timer = setTimeout(poll, retryDelay || (document.hidden ? HIDDEN_POLL_MS : (joined ? POLL_MS : 2500)));
    }
  }

  async function join() {
    if (joined || joining || stopped) return;
    const epoch = ++joinEpoch;
    joining = true;
    status = "Requesting microphone…";
    render();
    let stream = null;
    try {
      ensureAudio();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (stopped || epoch !== joinEpoch) {
        stopStream(stream);
        return;
      }
      // HTTP join still fetches TURN/ICE; live channel takes over signaling after that.
      const registrationId = newRegistrationId();
      const result = await postVoice(sessionId, {
        controller, action: "join", muted: false, deafened: false, registrationId,
      });
      if (stopped || epoch !== joinEpoch) {
        stopStream(stream);
        try {await postVoice(sessionId, {controller, action: "leave", registrationId});} catch {}
        return;
      }
      activeRegistrationId = registrationId;
      liveChannel?.setVoiceState?.({ muted: false, deafened: false, join: true, registrationId });
      liveChannel?.sendVoice?.("join", { muted: false, deafened: false, registrationId });
      localStream = stream;
      stream = null;
      disposeMeter(localMeter);
      localMeter = makeMeter(localStream);
      if (Array.isArray(result.iceServers) && result.iceServers.length) {
        iceServers = result.iceServers;
        iceFetchedAt = Date.now();
      }
      // Always start a fresh signal cursor so a prior leave/rejoin cannot skip offers.
      cursor = 0;
      liveCursor = 0;
      clearSignalMemory();
      recoverAttempts.clear();
      recoverCooldown.clear();
      joined = true;
      muted = false;
      deafened = false;
      turnReady = result.turn !== false;
      turnReason = result.turnReason || "";
      status = result.members?.some((member) => member.id !== controller && (member.online ?? true))
        ? "Connecting audio…"
        : "";
      syncMembers(result.members);
      applyMuteTracks();
      applyDeafGain();
      ensureFrame();
      void poll();
    } catch (error) {
      stopStream(stream);
      if (localStream && epoch === joinEpoch) {
        stopStream(localStream);
        localStream = null;
      }
      if (epoch === joinEpoch) {
        joined = false;
        status = error.name === "NotAllowedError"
          ? "Microphone permission denied."
          : (error.message || "Could not join voice.");
        render();
      }
    } finally {
      if (epoch === joinEpoch) joining = false;
      if (epoch === joinEpoch && !joined) render();
    }
  }

  async function leave() {
    joinEpoch += 1;
    joining = false;
    const wasJoined = joined;
    const registrationId = activeRegistrationId;
    joined = false;
    activeRegistrationId = "";
    cursor = 0;
    liveCursor = 0;
    clearSignalMemory();
    recoverAttempts.clear();
    recoverCooldown.clear();
    for (const id of [...peers.keys()]) {
      void signal(id, "bye", {}).catch(() => {});
      closePeer(id);
    }
    disposeMeter(localMeter);
    localMeter = null;
    stopStream(localStream);
    localStream = null;
    speakingUntil.clear();
    if (wasJoined) {
      const leaveBody = {
        controller,
        action: "leave",
        ...(registrationId ? { registrationId } : {}),
      };
      // Prefer the live socket leave so sibling voice tabs are not wiped by HTTP.
      const viaLive = Boolean(liveChannel?.connected && liveChannel.sendVoice("leave", {
        ...(registrationId ? { registrationId } : {}),
      }));
      if (!viaLive) {
        try {await postVoice(sessionId, leaveBody);} catch {}
      } else {
        // Clear D1 fallback presence without asking RoomSync to drop other live voice tabs.
        try {await postVoice(sessionId, {...leaveBody, keepLive: true});} catch {}
      }
    }
    status = "";
    speakKey = "";
    speakingHud.innerHTML = "";
    speakingHud.hidden = true;
    render();
  }

  function onVoiceClick(event) {
    const action = event.target.closest("[data-voice]")?.dataset.voice;
    if (!action) return;
    event.preventDefault();
    if (action === "join") void join();
    else if (action === "leave") void leave();
    else if (action === "hide-channel") {
      setChannelHidden(true);
      render();
    } else if (action === "show-channel") {
      openVoicePanel();
    } else if (action === "mute") {
      muted = !(muted || deafened) ? true : false;
      if (!muted) deafened = false;
      applyMuteTracks();
      applyDeafGain();
      void publishState();
      render();
    } else if (action === "deafen") {
      deafened = !deafened;
      if (deafened) muted = true;
      applyMuteTracks();
      applyDeafGain();
      updateSpatial();
      void publishState();
      render();
    }
  }
  root.addEventListener("click", onVoiceClick);
  channel.addEventListener("click", onVoiceClick);

  render();
  timer = setTimeout(poll, 1200);

  return {
    element: root,
    get isJoined() {return joined;},
    get members() {return members;},
    openPanel: openVoicePanel,
    attachLive,
    applyLiveVoice,
    mount(slot) {
      if (slot && root.parentElement !== slot) slot.replaceChildren(root);
      const channelSlot = document.querySelector(".game-voice-channel-slot");
      if (channelSlot && channel.parentElement !== channelSlot) channelSlot.replaceChildren(channel);
      applyChannelPos();
      mountSpeakingHud();
      render();
    },
    syncPositions({battle, map, tokenPositions, selected} = {}) {
      // Motion path only — no DOM rebuild (giant maps were paying 60fps voice HTML).
      battleRef = battle ?? battleRef;
      mapRef = map ?? mapRef;
      motionRef = tokenPositions ?? motionRef;
      if (selected) selectedId = selected;
      updateSpatial();
      ensureFrame();
    },
    sync({battle, map, players, tokenPositions, selected} = {}) {
      battleRef = battle ?? battleRef;
      mapRef = map ?? mapRef;
      playersRef = players ?? playersRef;
      motionRef = tokenPositions ?? motionRef;
      if (selected) selectedId = selected;
      const channelSlot = document.querySelector(".game-voice-channel-slot");
      if (channelSlot && channel.parentElement !== channelSlot) channelSlot.replaceChildren(channel);
      applyChannelPos();
      mountSpeakingHud();
      updateSpatial();
      speakKey = "";
      render();
      ensureFrame();
    },
    async destroy() {
      unsubscribeVolume();
      stopped = true;
      joinEpoch += 1;
      clearTimeout(timer);
      cancelAnimationFrame(spatialRaf);
      await leave();
      speakingHud.remove();
      channel.remove();
      try {await audioCtx?.close();} catch {}
      audioCtx = null;
      root.remove();
    },
  };
}
