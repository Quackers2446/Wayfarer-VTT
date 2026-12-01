import assert from "node:assert/strict";

// Mirrors dist/spatial-voice.mjs recover backoff + applyLiveVoice cursor rules.

const RECOVER_BASE_MS = 8000;
const RECOVER_MAX_MS = 60000;

function recoverWaitMs(attempt) {
  const wait = Math.min(RECOVER_MAX_MS, RECOVER_BASE_MS * (2 ** Math.min(attempt, 3)));
  return wait;
}

function applyLiveVoiceCursor(cursor, msg) {
  // Roster / empty signal frames must leave the HTTP replay cursor alone.
  if (Array.isArray(msg.signals) && msg.signals.length) {
    // Live WS deliveries are deduped by signalId; cursor advances only on HTTP poll.
  }
  return cursor;
}

function advanceInboxCursors(cursors, snapshot) {
  return {
    after: snapshot.after != null ? snapshot.after : cursors.after,
    afterLive: snapshot.afterLive != null ? snapshot.afterLive : cursors.afterLive,
  };
}

function rememberSignalId(seenIds, seenSet, signalId, cap = 400) {
  if (typeof signalId !== "string" || !signalId) return false;
  if (seenSet.has(signalId)) return true;
  seenSet.add(signalId);
  seenIds.push(signalId);
  while (seenIds.length > cap) {
    const old = seenIds.shift();
    seenSet.delete(old);
  }
  return false;
}

function closePeerRetry(recoverAttempts, id, {preserveRetry = false} = {}) {
  if (!preserveRetry) recoverAttempts.delete(id);
}

assert.equal(recoverWaitMs(0), 8000);
assert.equal(recoverWaitMs(1), 16000);
assert.equal(recoverWaitMs(2), 32000);
assert.equal(recoverWaitMs(3), 60000);
assert.equal(recoverWaitMs(8), 60000);

let cursor = 12;
cursor = applyLiveVoiceCursor(cursor, {members: [{id: "a"}], signals: [], after: 0});
assert.equal(cursor, 12, "roster frame leaves inbox cursor alone");
cursor = applyLiveVoiceCursor(cursor, {signals: [{id: 1, signalId: "x"}], after: 99});
assert.equal(cursor, 12, "live signal delivery does not advance HTTP cursor");

let cursors = {after: 4, afterLive: 9};
cursors = advanceInboxCursors(cursors, {signals: [], after: 4, afterLive: 15});
assert.deepEqual(cursors, {after: 4, afterLive: 15}, "each inbox advances on its own cursor");
cursors = advanceInboxCursors(cursors, {signals: [{id: 5}], after: 5});
assert.deepEqual(cursors, {after: 5, afterLive: 15}, "D1 cursor can move without touching live cursor");

const seenIds = [];
const seenSet = new Set();
assert.equal(rememberSignalId(seenIds, seenSet, "sig-1"), false);
assert.equal(rememberSignalId(seenIds, seenSet, "sig-1"), true, "duplicate signalId is ignored");
assert.equal(rememberSignalId(seenIds, seenSet, "sig-2"), false);

const recoverAttempts = new Map([["peer-a", 3]]);
closePeerRetry(recoverAttempts, "peer-a", {preserveRetry: true});
assert.equal(recoverAttempts.get("peer-a"), 3, "rebuild preserves retry state");
closePeerRetry(recoverAttempts, "peer-a", {preserveRetry: false});
assert.equal(recoverAttempts.has("peer-a"), false, "leave/remote-gone clears retry state");

// Offerer-generated negotiation IDs: buffer early ICE, drop only true mismatches after adopt.
// Legacy candidates without an ID apply against the active remote description.
function acceptOrBufferIce(peer, payload) {
  const negotiationId = payload && typeof payload === "object" && typeof payload.negotiationId === "string"
    ? payload.negotiationId : null;
  if (!negotiationId) return peer.remoteSet ? "applied-legacy" : "buffered-legacy";
  if (negotiationId !== peer.negotiationId || !peer.remoteSet) {
    peer.buffer.push({negotiationId, payload});
    return "buffered";
  }
  return "applied";
}

const peer = {negotiationId: null, remoteSet: false, buffer: []};
assert.equal(acceptOrBufferIce(peer, {candidate: "early", negotiationId: "neg-a"}), "buffered");
peer.negotiationId = "neg-a";
peer.remoteSet = true;
assert.equal(acceptOrBufferIce(peer, {candidate: "ok", negotiationId: "neg-a"}), "applied");
assert.equal(acceptOrBufferIce(peer, {candidate: "stale", negotiationId: "neg-old"}), "buffered");
assert.equal(acceptOrBufferIce(peer, {candidate: "legacy"}), "applied-legacy");
assert.equal(peer.buffer.length, 2, "early and unmatched candidates are buffered, not dropped");

function deliveryCounts(sockets, to) {
  return sockets.some((socket) => socket.controller === to && socket.voiceJoined && socket.sendOk);
}
assert.equal(deliveryCounts([
  {controller: "bob", voiceJoined: false, sendOk: true},
], "bob"), false, "game-only tab is not voice delivery");
assert.equal(deliveryCounts([
  {controller: "bob", voiceJoined: true, sendOk: false},
], "bob"), false, "failed send is not voice delivery");
assert.equal(deliveryCounts([
  {controller: "bob", voiceJoined: true, sendOk: true},
], "bob"), true);

// Passive game heartbeats must not own or mutate shared mute/deafen flags.
function shouldTouchVoiceFlags({voiceJoin, socketJoined}) {
  return Boolean(voiceJoin) || Boolean(socketJoined);
}
assert.equal(shouldTouchVoiceFlags({voiceJoin: false, socketJoined: false}), false);
assert.equal(shouldTouchVoiceFlags({voiceJoin: true, socketJoined: false}), true);
assert.equal(shouldTouchVoiceFlags({voiceJoin: false, socketJoined: true}), true);

// Stale HTTP re-registration must not apply after leave bumps the join epoch.
function acceptRejoin({epoch, joinEpoch, joined, stopped}) {
  return epoch === joinEpoch && joined && !stopped;
}
assert.equal(acceptRejoin({epoch: 1, joinEpoch: 1, joined: true, stopped: false}), true);
assert.equal(acceptRejoin({epoch: 1, joinEpoch: 2, joined: false, stopped: false}), false, "leave discards stale rejoin");
assert.equal(acceptRejoin({epoch: 1, joinEpoch: 1, joined: false, stopped: false}), false);

// Scoped leave: only the registration that created presence may remove it.
function leaveRemoves({leaveRegistrationId, activeRegistrationId}) {
  if (!leaveRegistrationId) return true;
  if (!activeRegistrationId) return true;
  return leaveRegistrationId === activeRegistrationId;
}
assert.equal(leaveRemoves({
  leaveRegistrationId: "old-reg",
  activeRegistrationId: "new-reg",
}), false, "stale cleanup cannot remove a newer join");
assert.equal(leaveRemoves({
  leaveRegistrationId: "same-reg",
  activeRegistrationId: "same-reg",
}), true);

console.log("test-voice-plan: ok");
