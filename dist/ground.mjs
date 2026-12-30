// What each country has painted on its ground, for choosing a way across it: made roads are the easy going,
// sand and ploughed fields the heavier. The maps lay it down themselves, so nothing extra travels with a room.
const painted=new Map();
export function paintGround(key,{road=[],soft=[]}){painted.set(key,{road:new Set(road),soft:new Set(soft)});}
export const paintedGround=key=>painted.get(key);
