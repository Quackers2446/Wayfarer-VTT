// Room codes and links. On their own so the list of saved rooms doesn't need the room engine.
const sessionPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const hubKey = "wayfarer-hub-session-v1";

export function sessionCode(input) {
  const value = String(input ?? "").trim().split(/(?:#|^)game\//).at(-1).split("/sheet/")[0];
  return sessionPattern.test(value) ? value.toLowerCase() : "";
}

export const sessionHash = (id) => "#game/" + id;

/** Last Yawning Portal hub session for this browser (separate from campaign rooms). */
export function rememberedHubSession(id) {
  try {
    if (id === null) localStorage.removeItem(hubKey);
    else if (id) localStorage.setItem(hubKey, id);
    return sessionCode(localStorage.getItem(hubKey));
  } catch { return ""; }
}
