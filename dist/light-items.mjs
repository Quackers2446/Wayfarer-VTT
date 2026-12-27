// Which carried things give light. On its own so a character sheet can ask without the combat engine.
export const torch=/^torch(?:\s*\(|$)/i;
// Plain "Lantern" plus the PHB hooded/bullseye forms (and "Lantern, hooded" catalogue order).
export const lantern=/^(?:(?:hooded|bullseye|oil)\s+)?lantern(?:,\s*(?:hooded|bullseye))?(?:\s*\(|$)/i;
export const oil=/^oil(?:\b|$)/i;
export const held=(actor,test)=>actor.items?.find(item=>test.test(item.name)&&(item.quantity??1)>0&&!item.unidentified);
export const isTorchItem=item=>Boolean(item&&torch.test(item.name)&&(item.quantity??1)>0&&!item.unidentified);
export const isLanternItem=item=>Boolean(item&&lantern.test(item.name)&&(item.quantity??1)>0&&!item.unidentified);
export const canLightTorch=actor=>Boolean(actor&&held(actor,torch));
export const canLightLantern=actor=>Boolean(actor&&held(actor,lantern)&&held(actor,oil));
/** Inventory-row action for a light source, or "" when the item cannot be lit from the sheet. */
export function lightActionForItem(actor,item){
  if(isTorchItem(item)&&canLightTorch(actor))return 'torch';
  if(isLanternItem(item)&&canLightLantern(actor))return 'lantern';
  return '';
}
