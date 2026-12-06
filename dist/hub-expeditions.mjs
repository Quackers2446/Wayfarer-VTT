export const WELL_FARE = 100;

export function hubExpeditionKey(adventure, partyId) {
  return adventure === "WDMM" ? "WDMM:" + partyId : partyId;
}

export function hubExpeditionsForParty(battle, partyId) {
  const plans = battle.story?.hubExpeditions;
  return ["LMoP","WDMM"].map(adventure => plans?.[hubExpeditionKey(adventure,partyId)]).filter(plan => plan?.id);
}
