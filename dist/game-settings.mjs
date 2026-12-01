// Fog of war setting. Exploration memory and line-of-sight sight rules
// reveal explored areas and conceal unexplored rooms and obscured tokens.
export const fogOfWarEnabled = true;

async function requestGameSettings(options = {}) {
  const response = await fetch("/api/game-settings",{...options,cache:"no-store",signal:AbortSignal.timeout(8000)});
  const data = await response.json().catch(()=>null);
  if (!response.ok || typeof data?.freeResurrection !== "boolean") {
    throw new Error(data?.message ?? "Demo settings are temporarily unavailable.");
  }
  return data;
}

export const readGameSettings = () => requestGameSettings();
export const saveFreeResurrection = freeResurrection => requestGameSettings({
  method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({freeResurrection}),
});
