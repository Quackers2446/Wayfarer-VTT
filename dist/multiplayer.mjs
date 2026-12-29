import {profilePortrait} from "./profile-photo.mjs";
import {sessionCode, sessionHash, rememberedHubSession} from "./session-codes.mjs";
export {sessionCode, sessionHash, rememberedHubSession};
import {compactRoomSnapshot} from "./room-state.mjs";
import {defaultSpawn, spawnMarkers} from "./spawn-points.mjs";
import {escape} from "./format.mjs";
import {privacyToggle} from "./adventure-rooms.mjs";
import {perfBytes, perfCount, perfEnabled, perfSample} from "./perf.mjs";
import {DEFAULT_PARTY_ID, actorPartyId, ensureParties, partyFull, partyLabel, partyMembers, partyRosterLimit, removedFromDelve} from "./parties.mjs";

const api = "/api/sessions";
const recentKey = "wayfarer-last-session-v1";
const usernameKey = "wayfarer-username-v1";

export const inviteURL = (id) => new URL(sessionHash(id),location.href).href;
export const sheetInviteURL = (id,actorId) => new URL(sessionHash(id)+"/sheet/"+encodeURIComponent(actorId),location.href).href;
export function sheetInviteActor(input) {
  const match=/\/sheet\/([^/]+)$/.exec(input ?? "");
  try {return match ? decodeURIComponent(match[1]) : "";} catch {return "";}
}
export const artworkURL = (id) => `${api}/${id}/artwork`;

export function recentSession(id) {
  try {
    if (id) localStorage.setItem(recentKey,id);
    return sessionCode(localStorage.getItem(recentKey));
  } catch {return "";}
}

export function rememberedUsername(username) {
  try {
    if (username) localStorage.setItem(usernameKey,username);
    return localStorage.getItem(usernameKey) ?? "";
  } catch {return "";}
}

async function request(path, init, acceptConflict = false) {
  // FormData session creates (tokens/art) need more headroom than JSON polls.
  const ms = init?.body instanceof FormData ? 25000 : 15000;
  let response;
  try {
    response = await fetch(path, { ...init, cache: "no-store", signal: AbortSignal.timeout(ms) });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || /signal timed out|aborted|timeout/i.test(error?.message || "");
    const next = new Error(timedOut
      ? "The shared session timed out. Check your connection and try again."
      : (error?.message || "The shared session could not be reached."));
    next.status = 0;
    next.cause = error;
    throw next;
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if ((!response.ok && !(acceptConflict && response.status === 409)) || !data) {
    const error = new Error(data?.message ?? (response.status >= 500
      ? "The room server had a problem. Try again in a minute."
      : "The shared session could not be reached. Check the link and try again."));
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

/** Retry a transient failure for reads and writes with a stable server-side identity. */
export async function retryRoomRequest(send) {
  for (let attempt=0;;attempt++) {
    try { return await send(); }
    catch (error) {
      const transient=[0,408,502,503,504].includes(error?.status) ||
        error?.status==null && (['AbortError','TimeoutError','NetworkError'].includes(error?.name) ||
          error?.name==='TypeError' && /failed to fetch|load failed|networkerror|network request failed/i.test(error.message));
      if (!transient || error.code==='database-quota') throw error;
      if (attempt>=2) {
        if (error.status>0) throw error;
        throw Object.assign(new Error('The room connection was interrupted. Check your connection and try again.',{cause:error}),{status:error.status ?? 0});
      }
      await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
    }
  }
}

export function createSession(map, state, artwork, tokens, controller, expeditionId, hubOptions = false) {
  const options = hubOptions && typeof hubOptions === "object" ? hubOptions : { testHub: Boolean(hubOptions) };
  const payload = JSON.stringify({
    map,
    state:compactRoomSnapshot(state),
    controller,
    expeditionId,
    testHub: Boolean(options.testHub),
    freshHub: Boolean(options.freshHub),
    private: Boolean(options.private),
  });
  const init={method:"POST",body:payload,headers:{"Content-Type":"application/json"}};
  if (artwork || tokens.size) {
    const body = new FormData();
    body.set("session",payload);
    if (artwork) body.set("artwork",artwork);
    for (const [id,blob] of tokens) body.set("token-"+id,blob);
    init.body=body;
    delete init.headers;
  }
  const send=()=>request(api,init);
  return expeditionId ? retryRoomRequest(send) : send();
}

export function characterLevelLimit(controller,campaign) {
  const params = new URLSearchParams({controller});
  if (campaign) params.set("campaign",campaign);
  return request("/api/character-level-limit?"+params);
}

export const listRooms = controller => request("/api/rooms?controller="+encodeURIComponent(controller));

export const setRoomPrivacy=(id,hidden)=>request(`${api}/${id}/privacy`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({private:hidden})});

export const deleteRoom=(id,revision)=>request(`${api}/${id}`,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision})});

export const readSession = (id, after) => request(`${api}/${id}${after == null ? "" : "?after=" + after}`);

export const pauseSession = (id,controller,paused) => request(`${api}/${id}/pause`,{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({controller,paused}),
});

/** Host only: {target} removes a player's current seat, {actorId} takes one character out of its party. */
export const kickFromRoom = (id,controller,who) => request(`${api}/${id}/kick`,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({controller,...who}),
});

export const joinDelve = (id,controller) => request(`${api}/${id}/delve-join`,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({controller}),
});

export function writeSession(id, revision, state, controller, command) {
  state=compactRoomSnapshot(state);
  const body = JSON.stringify(command
    ? {revision,state,controller,command:{id:command.id,createdAt:command.createdAt,intent:command.intent}}
    : {revision,state,controller});
  if (perfEnabled()) {
    const bytes = new TextEncoder().encode(body).length;
    perfCount("saves");
    perfBytes("saveBytes", bytes);
    perfSample("saveBytes", bytes);
  }
  const send=()=>request(`${api}/${id}`,{method:"PUT",headers:{"Content-Type":"application/json"},body},true);
  return ['hub-depart','delve-ready','end-turn'].includes(command?.intent?.action) ? retryRoomRequest(send) : send();
}

export function syncSessionPlayers(id, controller, username, {join} = {}) {
  return request(`${api}/${id}/players`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({controller,username,join})});
}

export const readChat = (id, after) => request(`${api}/${id}/chat${after == null ? "" : "?after=" + after}`);

export function sendChat(id, message) {
  return request(`${api}/${id}/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(message)});
}

export function readVoice(id, controller, after, afterLive) {
  const query = new URLSearchParams({controller});
  if (after != null) query.set("after", String(after));
  if (afterLive != null) query.set("afterLive", String(afterLive));
  return request(`${api}/${id}/voice?${query}`);
}

export function postVoice(id, body) {
  return request(`${api}/${id}/voice`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
}

export function joinPanel() {
  const recent = recentSession();
  return `<section class="play-panel session-join" aria-label="Multiplayer">
    <form id="session-join-form" class="session-inline">
      <label class="play-field">Join a room<input id="session-invite" placeholder="Paste an invite link or code" autocomplete="off" required></label>
      <button class="button outline small" type="submit">Join room</button>
      ${recent ? `<a class="button outline small" href="${sessionHash(recent)}">Resume last room</a>` : ""}
    </form>
    <p id="session-join-error" role="status"></p>
  </section>`;
}

function sessionPlayers(players, battle, controller, voiceMembers = [], canKick = false) {
  const claims = new Map();
  for (const actor of battle.actors.filter((entry) => entry.side === "party" && battle.controllers?.[entry.id])) {
    const owner = battle.controllers[actor.id];
    const list = claims.get(owner) ?? [];
    list.push(actor.name);
    claims.set(owner, list);
  }
  const voice = new Map(voiceMembers.map((member) => [member.id, member]));
  const online = players.filter((player) => player.online).length;
  const inVoice = voiceMembers.filter((member) => member.online);
  const claimLabel = (id) => {
    const names = claims.get(id);
    if (!names?.length) return "No character claimed";
    return names.join(", ");
  };
  return `<section class="session-players" aria-label="Players">
    <h3>Players <span>${online} online</span></h3>
    ${inVoice.length ? `<div class="session-voice-now" aria-label="In voice"><strong>In voice</strong><ul>${inVoice.map((member) => {
      const player = players.find((entry) => entry.id === member.id) || member;
      const names = claims.get(member.id);
      const flags = member.deafened ? "Deafened" : member.muted ? "Muted" : "Listening";
      return `<li>${profilePortrait(player, "room-profile-avatar")}<span><strong>${escape(names?.[0] || player.username || member.username || "Player")}</strong><small>${escape(flags)}</small></span></li>`;
    }).join("")}</ul></div>` : ""}
    <ul>${players.map((player) => {
      const channel = voice.get(player.id);
      const voiceLabel = channel
        ? (channel.deafened ? "Deafened" : channel.muted ? "Muted" : "In voice")
        : "";
      return `<li>
      <div class="session-player-name">${!claims.has(player.id)?profilePortrait(player,"room-profile-avatar"):""}<span><strong>${escape(player.username)}${player.id === controller ? " (you)" : ""}</strong>
        <small>${escape(claimLabel(player.id))}${voiceLabel ? " · " + voiceLabel : ""}</small></span></div>
      <span class="session-presence${player.online ? " online" : ""}${channel ? " in-voice" : ""}">${player.online ? "Online" : "Away"}</span>
      ${canKick && player.id !== controller ? `<button type="button" class="button outline small session-kick" data-play="kick-player" data-id="${escape(player.id)}" aria-label="Remove ${escape(player.username)} from the room">Remove</button>` : ""}
    </li>`;
    }).join("")}</ul>
  </section>`;
}

export function tablePanel(table, characters, battle, message, needsSignIn, controller) {
  if (!table) return `<h2>Multiplayer</h2><p>Invite friends into the same dungeon. Claim a party member, or open Party to start a rival group on the shared map.</p>
    <button type="button" class="game-button" data-play="host-session">Start shared session</button><p role="status">${escape(message)}</p>`;
  ensureParties(battle);
  const room = table.state?.room, limit = partyRosterLimit(room);
  const options = characters.filter((character) => !removedFromDelve(battle,"party:"+character.id) &&
    !battle.actors.some(({id}) => id === "party:"+character.id));
  const openParty = battle.parties.find(party => !partyFull(battle, party.id, room)) ?? battle.parties[0];
  const allFull = battle.parties.every(party => partyFull(battle, party.id, room));
  const partyOptions = battle.parties.map(party =>
    `<option value="${escape(party.id)}" ${party.id === (openParty?.id || DEFAULT_PARTY_ID) ? "selected" : ""}>${escape(party.name)} · ${partyMembers(battle, party.id).length}/${limit}</option>`).join("");
  return `<h2>${escape(table.state?.room?.name || "Adventure room")}</h2>
    <p class="session-connection" role="status">${escape(message || (table.online ? "Connected" : "Reconnecting…"))}</p>
    <label class="play-field" for="session-link">Invite link</label>
    <div class="session-inline"><input id="session-link" type="url" readonly value="${escape(inviteURL(table.id))}">
      <button type="button" class="game-button" data-play="copy-session">Copy link</button></div>
    ${table.canKick ? `<div class="session-privacy">${table.tavernPrivate ? "" : privacyToggle(table.id,table.private,table.state?.room?.name)}
      <p class="session-voice-hint">${table.tavernPrivate ? "The tavern is private, so this room is too." : table.private ? "Friends can’t join from their Friends page. Anyone you send the link to still can." : "Friends of anyone here can join from their Friends page."}</p></div>` : ""}
    <p class="session-voice-hint">Proximity voice uses each claimed token’s position on the map. Join from Menu → Voice (or the mic control) when you are ready to talk.</p>
    ${sessionPlayers(table.players,battle,controller,table.voice?.members ?? [],table.canKick)}
    <p>Progress saves automatically. Share the invite link, then tap Claim under a party portrait (or in Menu → Party) to play as that character.</p>
    <div class="session-parties">${battle.parties.map(party =>
      `<p><strong>${escape(party.name)}</strong> · ${partyMembers(battle, party.id).map(actor => {
        return escape(actor.name) + (table.canKick ? ` <button type="button" class="session-kick-character" data-play="kick-character" data-id="${escape(actor.id)}" aria-label="Remove ${escape(actor.name)} from the party" title="Remove from the party">✕</button>` : "");
      }).join(", ") || "empty"}</p>`).join("")}</div>
    ${allFull ? "<p>Every party is full. Claim an available portrait to play.</p>" : `<form id="session-party-form" class="session-inline">
      ${options.length ? `<label class="play-field">Your character<select id="session-character">${options.map(({id,name}) =>
        `<option value="${escape(id)}">${escape(name)}</option>`).join("")}</select></label>
      <label class="play-field">Party<select id="session-party">${partyOptions}</select></label>
      ${(() => {
        const spawns = spawnMarkers(battle);
        if (!spawns.length) return "";
        const arrival = defaultSpawn(battle);
        const label = arrival ? `${arrival.name} (default)` : "Default entrance";
        return `<label class="play-field">Spawn point<select id="session-spawn"><option value="">${escape(label)}</option>${spawns.map((marker) =>
          `<option value="${escape(marker.id)}">${escape(marker.name)}</option>`).join("")}</select></label>`;
      })()}
      <button class="game-button" type="submit">Add to party</button>` : '<a href="#characters" class="game-link">Import a character</a>'}
    </form>
    ${options.length && battle.round ? "<p>New characters roll initiative and join this encounter.</p>" : ""}`}`;
}
