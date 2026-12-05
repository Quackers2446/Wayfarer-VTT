import {playSound} from './audio-engine.mjs';
import {escape} from "./format.mjs";

/** Brief center cue when a local player's combat turn becomes ready. */

const DURATION_MS = 2400;
let host;
let hideTimer;
let wasActive = false;

function reducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ensureHost() {
  if (host?.isConnected) return host;
  host = document.createElement("div");
  host.className = "combat-turn-hud";
  host.hidden = true;
  host.setAttribute("aria-live", "assertive");
  host.setAttribute("aria-atomic", "true");
  document.body.append(host);
  return host;
}

function dismiss({ immediate = false } = {}) {
  clearTimeout(hideTimer);
  hideTimer = 0;
  if (!host?.isConnected) return;
  const banner = host.querySelector(".combat-turn-cue");
  if (!banner) {
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  if (immediate || reducedMotion()) {
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  banner.classList.add("is-leaving");
  setTimeout(() => {
    if (!host) return;
    host.hidden = true;
    host.replaceChildren();
  }, 280);
}

/**
 * Show a turn-start cue once when local control becomes ready.
 * Pass `active: false` while nobody you control can act.
 */
export function announceCombatTurn(active, {
  title = "Your turn",
  detail = "",
  duration = DURATION_MS,
} = {}) {
  if (!active) {
    wasActive = false;
    return false;
  }
  if (wasActive) return false;
  wasActive = true;
  void playSound('turn');

  const layer = ensureHost();
  clearTimeout(hideTimer);
  layer.replaceChildren();
  layer.hidden = false;

  const banner = document.createElement("div");
  banner.className = "combat-turn-cue" + (reducedMotion() ? " is-settled" : "");
  banner.innerHTML = `
    <p class="combat-turn-kicker">Combat</p>
    <strong class="combat-turn-title">${escape(title)}</strong>
    ${detail ? `<p class="combat-turn-detail">${escape(detail)}</p>` : ""}`;
  layer.append(banner);

  const settle = () => banner.classList.add("is-settled");
  if (reducedMotion()) settle();
  else banner.addEventListener("animationend", settle, { once: true });

  hideTimer = setTimeout(() => dismiss(), Math.max(1000, duration));
  return true;
}

export function clearCombatTurnCue() {
  dismiss({ immediate: true });
  wasActive = false;
}
