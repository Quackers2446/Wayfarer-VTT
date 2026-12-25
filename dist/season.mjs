// The holiday dressing is temporary: it goes up on 1 December and comes down after Twelfth Night.
// `globalThis.wayfarerSeason` ('christmas' or 'none') pins it, for tests and for a look out of season.
export function isChristmas(now = new Date()) {
  const pinned = globalThis.wayfarerSeason;
  if (pinned) return pinned === 'christmas';
  return now.getMonth() === 11 || now.getMonth() === 0 && now.getDate() <= 6;
}
/** The year a December present belongs to; early January still counts as last Christmas. */
export const christmasYear = (now = new Date()) => now.getFullYear() - (now.getMonth() === 0 ? 1 : 0);
