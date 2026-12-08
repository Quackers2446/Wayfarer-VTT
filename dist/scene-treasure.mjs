import {ruleKey} from './rules-library.mjs';

const coins=/\b(\d[\d,]*(?:\.\d+)?)\s*(cp|sp|ep|gp|pp)\b/gi;
const copper={cp:1,sp:10,ep:50,gp:100,pp:1000};
const itemTag=/\{@item\s+([^|}]+)(?:\|([^|}]*))?(?:\|([^}]+))?\}/gi;
const countWords='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const countAtStart=new RegExp(`^(a|an|${countWords.join('|')}|\\d[\\d,]*)\\s+(.+)$`,'i');
const countBeforeTag=new RegExp(`(?:^|\\s)(a|an|${countWords.join('|')}|\\d[\\d,]*)\\s+(?:[a-z'-]+\\s+){0,2}$`,'i');
const placement=/\b(?:chest|cache|coffer|pouch|sack|crate|box|coffin|sarcophagus|trunk|cupboard|shelf|shelves|nests?|pedestal|hidden|buried|stored|rests? (?:on|in|inside|atop)|lies (?:on|inside|beneath|atop)|lying (?:on|in)|on the table)\b|^Inside (?:is|are)\b/i;
const hidden=/\b(?:search(?:es|ed|ing)?|hidden|concealed|secret|buried|false bottom)\b/i;
const guarded=/^(?:But\s+)?(?:if|unless|once|after|when|until)\b|\b(?:if|unless|once|after|when|until)\b.*\b(?:open\w*|unlock\w*|wear\w*|sit\w*|remove\w*|defeat\w*|kill\w*|dispel\w*|destroy\w*|break\w*|touch\w*|rescu\w*|return\w*|appear\w*|fall\w*|reveal\w*|disarm\w*)\b|\b(?:clutches?|pried|locked|randomly|roll percentile)\b/i;
const carried=/\b(?:carries|carry|wears?|wearing|wields?|tucked into (?:its|her|his|their)|on (?:its|her|his|their) person)\b/i;
const purseOwner=/^(?:The|Each|Some)\s+(?:[a-z-]+\s+){0,2}(?:guards?|bandits?|goblins?|bugbears?|brigands?|thugs?|cultists?|merchants?|vendors?)\s+(?:has|have|keeps?|owns?)\b/i;
const deceased=/\b(?:corpse|skeleton|dead|inanimate mummy)\b/i;
const appraisal='worth|valued at|sell(?:s|ing)? for|(?:can be )?sold for|costs?|priced at|fetches';
const valueCue=new RegExp(`(?:\\b(?:${appraisal})\\s+|\\(\\s*(?:worth\\s+)?)(\\d[\\d,]*(?:\\.\\d+)?)\\s*(cp|sp|ep|gp|pp)\\b`,'i');
const valuePrefix=new RegExp(`\\b(?:${appraisal})\\s+(?:about |up to |at least )?$`,'i');
const includesLoot=/\b(?:yields?\s+(?:the following\s*:\s*)?|contain(?:s|ing)?\s+|hold(?:s|ing)?\s+|filled with\s+|finds?\s+|inside (?:is|are)\s+|on (?:the|a) (?:table|shelf|shelves|bench) (?:is|are)\s+)(?=(?:a|an|the|\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b|\{@item)/i;
const commonSupplies=['Backpack','Disguise Kit','Pouch','Tinderbox','Wineskin'];
const catalogFallback=new Map(commonSupplies.map(name=>[ruleKey(name),{name,source:'PHB'}]));

const quantityOf=word=>Number(word?.replaceAll(',','')) || Math.max(1,countWords.indexOf(word?.toLowerCase())+1);
const numberOf=text=>Number(text.replaceAll(',',''));

export function treasureEquipment(records=[]) {
  const result=new Map(catalogFallback);
  for (const record of records) {
    if (!record?.name || !record.source || record.rarity && record.rarity!=='none') continue;
    const key=ruleKey(record.name);
    if (!result.has(key) || record.source==='PHB') result.set(key,record);
  }
  return result;
}

// Split lists without splitting 5etools tags, prices in parentheses, or grouped digits.
function lootEntries(text) {
  return text.split(/(\{@[^}]+\}|\([^()]*\)|\d+(?:,\d{3})+|[,;]|\band\b(?=\s+(?:a|an|the|\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b))/gi)
    .reduce((entries,part)=>{
      if (/^[,;]$|^and$/i.test(part)) entries.push('');
      else entries[entries.length-1]+=part;
      return entries;
    },['']).map(text=>text.trim().replace(/^(?:and|as well as|plus)\s+/i,''));
}

function nonCurrency(text) {
  return [...text.matchAll(coins)].filter(match=>{
    const before=text.slice(0,match.index);
    return before.lastIndexOf('(')>before.lastIndexOf(')') ||
      valuePrefix.test(before);
  });
}

function pricedItem(text) {
  const value=text.match(valueCue);
  if (!value) return {};
  const valueCp=numberOf(value[1])*copper[value[2].toLowerCase()];
  return Number.isSafeInteger(valueCp) && valueCp>=0 ? {valueCp} : {};
}

function collectItem(items,item) {
  if (!Number.isSafeInteger(item.quantity) || item.quantity<1) return;
  const key=(item.reference ?? ruleKey(item.name))+'|'+(item.valueCp ?? '');
  const previous=items.get(key);
  items.set(key,previous ? {...previous,quantity:previous.quantity+item.quantity} : item);
}

function untaggedItem(entry,explicitList,equipment) {
  const valuation=entry.match(valueCue);
  const words=entry.slice(0,valuation?.index ?? entry.length)
    .replace(/\s*\([^()]*\).*$/,'').replace(/\s+(?:rests?|lies?|lying|is lying|are lying|hangs?|is tucked|similar to|topped with)\b.*$/i,'')
    .replace(/(?:\s+is)?[.!?]?\s*$/i,'').trim();
  const match=words.match(countAtStart);
  if (!match || !/^[\p{L}\d’' -]+$/u.test(match[2])) return null;
  const [,count,name]=match;
  if (name.split(/\s+/).length>13 || /\b(?:cp|sp|ep|gp|pp|coins?|totaling|trinket table|containing|broken|ruined|empty|destroyed|there is|were|will|stands)\b/i.test(name) ||
      /^(?:worthless|battered|rusty|tattered|assorted|broken|old|tiny|large)$/i.test(name)) return null;
  const key=ruleKey(name.replace(/^(?:wooden|ordinary)\s+/i,''));
  const known=equipment.get(key) ?? equipment.get(key.replace(/s$/,'')) ?? equipment.get(key.replace(/es$/,''));
  if (!valuation && !known && !explicitList) return null;
  // Plain nouns after an explicit loot-list introduction are kept as written.
  return {name:known?.name ?? name,quantity:quantityOf(count),...pricedItem(entry),
    ...(known ? {reference:known.source.toLowerCase()+'|'+known.name.toLowerCase()} : {})};
}

/** Extract one physical stash from a sentence. Report gated or ambiguous loot for authoring. */
export function treasureMention(text,{explicit=false,equipment=catalogFallback}={}) {
  const body=text.replace(/\{@b (?:Treasure|Loot)\}\s*[:.]?\s*/gi,'').trim();
  if (!body) return {};
  const linked=[...body.matchAll(itemTag)];
  const amounts=[...body.matchAll(coins)];
  const intro=body.match(includesLoot);
  const located=placement.test(body);
  const listsTreasure=Boolean(intro) && (explicit || located || hidden.test(body) || /\b(?:treasure|loot|stash|cache)\b/i.test(body));
  const allowUntaggedNouns=listsTreasure && (explicit || /\b(?:search|treasure|loot|yields?)\b/i.test(body));
  if (!explicit && !listsTreasure && !(located && (linked.length || amounts.length))) return {};
  const hold=reason=>({unresolved:{detail:body,reason}});
  if (guarded.test(body) || /\{@(?:chance|table)\b|^The [\w -]+ is (?:an? )?\{@item|\bcalled an? \{@item|^The (?:first|second|third) (?:holds?|contains?)\b|\b(?:offers?|rewards?)\b/i.test(body)) {
    return linked.length || amounts.length || explicit ? hold('Requires an encounter, interaction, or roll') : {};
  }
  if ((carried.test(body) || purseOwner.test(body)) && !deceased.test(body)) return linked.length || amounts.length ? hold('Carried by a creature') : {};
  if (/\{@dice\b/i.test(body)) return hold('Requires a roll');

  const values=new Set(nonCurrency(body).map(match=>match.index));
  const lootCurrency={};
  for (const match of amounts) {
    if (values.has(match.index)) continue;
    const amount=numberOf(match[1]),unit=match[2].toLowerCase();
    if (Number.isSafeInteger(amount) && amount>0) lootCurrency[unit]=(lootCurrency[unit] ?? 0)+amount;
  }
  const contents=intro && !linked.some(match=>match.index<intro.index) ? body.slice(intro.index+intro[0].length) : body;
  const items=new Map();
  for (const entry of lootEntries(contents)) {
    const tags=[...entry.matchAll(itemTag)];
    if (!tags.length) {
      const item=untaggedItem(entry,allowUntaggedNouns,equipment);
      if (item) collectItem(items,item);
      continue;
    }
    for (const [index,match] of tags.entries()) {
      const [tag,name,source,display]=match;
      const from=index ? tags[index-1].index+tags[index-1][0].length : 0;
      const before=entry.slice(from,match.index);
      const after=entry.slice(match.index+tag.length,tags[index+1]?.index);
      if (/\b(?:see|broken|destroyed|ruined|empty|no)\s+(?:(?:a|an|the)\s+)?$/i.test(before) ||
          /\b(?:riddled with|pierced by)\b/i.test(before) || /^\s*(?:is empty|with a snapped|is broken|has been destroyed)\b/i.test(after)) continue;
      collectItem(items,{name:display || name,reference:(source || 'DMG').toLowerCase()+'|'+name.toLowerCase(),
        quantity:quantityOf(before.match(countBeforeTag)?.[1]),...pricedItem(after)});
    }
  }
  const hasCoins=Object.keys(lootCurrency).length>0;
  if (!items.size && !hasCoins) return explicit && (linked.length || amounts.length || intro) ? hold('Check the available contents') : {};
  const inventory=[...items.values()];
  const name=inventory.length===1 && !hasCoins ? inventory[0].name : inventory.length ? 'Treasure' : 'Coins';
  return {marker:{type:'treasure',name,detail:body,items:inventory,...(hasCoins ? {lootCurrency} : {}),hidden:hidden.test(body)}};
}
