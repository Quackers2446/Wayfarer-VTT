import { DESTINATIONS, DIFFICULTIES, delveCheck, delvePlan, delveReadyPeople, delveStayingChoices, delveState, setDelveReady, setDelveStaying, setDelveStep, setDelveTheme } from "./delve.mjs";
import {shortRestsLeft} from './class-actions.mjs';
import { hubExpeditionKey, sameDelveRoster } from "./hub-expeditions.mjs";
import { delveReceipt } from "./delve-result.mjs";
import { clearsOf, delveRecords, delveUnlocked, difficultyName, trophyHeads } from "./delve-records.mjs";
import { CROWN_NEEDS, bossesOf } from "./delve-finale-data.mjs";
import { driftwoodTalk, meelitGreeting, trophyTalk } from "./driftwood-talk.mjs";
import { partsList, partsWorth, sellParts } from "./delve-objects.mjs";
import { addInspiration, actorIsUp, d20, distanceFt, heal, incapacitated, lineClear, log, modifier, occupies, rollDice } from "./combat.mjs";
import { actorPartyId } from "./parties.mjs";
import { recordTale, withActionEvent } from "./action-events.mjs";
import { grantInventoryItem, skillModifier, syncRewardSheets } from "./world-interactions.mjs";
import { buyScrapMeat, MEAT_COST_SP, MEAT_NAME } from "./kennel-wolves.mjs";
import {inventoryKey,itemIdentity,manageMagicItem} from "./magic-inventory.mjs";
import {coinText,coinValueText,creditCoins,rewardCoins} from "./coin-purse.mjs";
import {creelWorth} from "./wilds-fishing.mjs";
import {isChristmas} from "./season.mjs";
import {hadPresent,runSantaChoice,santaTalk} from "./christmas.mjs";
import {MEMORY_ASK,christmasMemory,hasChristmasMemory,meelitMemory} from "./christmas-memories.mjs";

const first = "yp-first";
const second = "yp-second";
const third = "yp-third";
const cellar = "yp-cellar";
const home = "driftwood";
const contacts = Object.freeze({
  roseanne: {role:"Keeper of the Driftwood",floor:home},
  henry: {role:"Lord of the house of Hastings, Neverwinter",floor:home},
  aneirin: {role:"Bard",floor:home},
  gundren: {role:"Master of Wave Echo Cave",floor:home},
  eldeth: {role:"Shield dwarf of Gauntlgrym",floor:home},
  sarith: {role:"Drow, a long way from home",floor:home},
  rook: {role:"Dealer in the Driftwood’s card corner",floor:home},
  "delve-board": {role:"Where delves are planned",floor:home,feature:"delve-board"},
  santa: {role:"A very large, very cheerful visitor",floor:home,seasonal:true},
  comet: {role:"Reindeer, off duty",floor:home,seasonal:true},
  durnan: {role:"Proprietor and former delver",floor:first},
  nella: {role:"Cook",floor:first},
  bram: {role:"Cellar keeper",floor:cellar},
  "cellar-cask": {role:"Cellar stores",floor:cellar,feature:"cellar-cask"},
  threestrings: {role:"Taproom musician",floor:first},
  obaya: {role:"Priest of Waukeen and buyer",floor:second},
  esvele: {role:"House Rosznar",floor:third},
  volo: {role:"Author and raconteur",floor:third},
  cass: {role:"Watch liaison", floor:first},
  mira: {role:"Trail outfitter", floor:first},
  torvin: {role:"Retired delver", floor:first},
  pell: {role:"Patron of expeditions", floor:first},
  lirael: {role:"Keeper of the well vigil", floor:first},
  "sister-bran": {role:"Candlekeeper", floor:second},
  sable: {role:"Dealer at the Gilded Wheel", floor:first},
  osric: {role:"Delvers’ cartographer", floor:second},
});
const merchandise = {
  rations: {label:"Rations (1 day)",price:50,cost:"5 sp",weight:2},
  oil: {label:"Oil (flask)",price:10,cost:"1 sp",weight:1},
  torch: {label:"Torch", price:1, cost:"1 cp", weight:1},
  rope: {label:"Hempen rope (50 ft.)", price:100, cost:"1 gp", weight:10},
  potion: {label:"Potion of Healing", price:5000, cost:"50 gp", formula:"2d4+2"},
};
const coins = {pp:1000,gp:100,ep:50,sp:10,cp:1};
export function tavernWallet(actor) {
  return Object.entries(coins).reduce((total,[unit,value]) => total + (actor.currency?.[unit] ?? 0) * value,0);
}

const spendOrder = ["cp","sp","ep","gp","pp"];
// Change is never handed back as electrum or platinum.
const changeOrder = ["gp","sp","cp"];

/**
 * Pay in coin the way a person would: spend the small coins first, and when a larger coin has to
 * be broken give the change back in gold, silver and copper. Coins that aren't needed stay as
 * they were — paying 1 sp from 10 gp leaves 9 gp 9 sp, not platinum and electrum.
 */
export function payTavern(actor, price, message = "You don’t have enough coin.") {
  if (tavernWallet(actor) < price) throw new Error(message);
  const held = Object.fromEntries(spendOrder.map(unit => [unit,Math.max(0,Math.floor(Number(actor.currency?.[unit]) || 0))]));
  let owed = price;
  for (const unit of spendOrder) {
    const spend = Math.min(held[unit],Math.floor(owed / coins[unit]));
    held[unit] -= spend;
    owed -= spend * coins[unit];
  }
  if (owed > 0) {
    const unit = spendOrder.find(entry => held[entry] > 0 && coins[entry] > owed);
    held[unit] -= 1;
    let change = coins[unit] - owed;
    for (const entry of changeOrder) {
      held[entry] += Math.floor(change / coins[entry]);
      change %= coins[entry];
    }
  }
  actor.currency = {...actor.currency,...held};
}

export function creditTavern(actor, amount, random) {
  const paid = rewardCoins(amount,random);
  creditCoins(actor.currency ??= {},paid);
  return paid;
}

function tavernState(battle, actor, create = false) {
  const party = actorPartyId(actor);
  if (!party) return {};
  if (!create) return battle.story?.tavern?.[party] ?? {};
  battle.story ??= {visited:[],rescued:false};
  battle.story.tavern ??= {};
  return battle.story.tavern[party] ??= {};
}

function closeEnough(battle, map, actor, target) {
  return map?.module === "YPHub" && !battle.round && actor?.side === "party" &&
    actorIsUp(actor) && !incapacitated(actor) && occupies(actor) && target && occupies(target) &&
    distanceFt(actor,target) <= 10 && lineClear(battle,actor,target,map,{vision:true});
}

export const hasTavernConversation = place => Object.hasOwn(contacts,place);

// Supplies are account-wide goods. The linked expedition has a separate checkpoint for returning HP.
const tavernSupplies = ["currency","items","potions"];
const legacyTavernSupplies = [...tavernSupplies,"hp"];
export async function tavernSupplyFingerprint(actor, fields = tavernSupplies) {
  const data = JSON.stringify(fields.map(field => actor[field] ?? null));
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(data));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export async function applyReturnedTavernSupplies(campaignActor, hubActor, campaignId) {
  const checkpoint = hubActor.tavernCheckpoint;
  if (checkpoint?.campaignId !== campaignId || !hubActor.tavernUpdate ||
      checkpoint.update === hubActor.tavernUpdate || campaignActor.tavernUpdate === hubActor.tavernUpdate) return false;
  // Items and gold already travel through the character record (character-sync.mjs): the owner's
  // client merges the tavern's purchases into the expedition when it next opens it.
  if (campaignActor.economyBase && hubActor.economyBase) return false;
  // Checkpoints written before HP became room-local also hashed HP.
  const [current, legacy] = await Promise.all([tavernSupplyFingerprint(campaignActor), tavernSupplyFingerprint(campaignActor,legacyTavernSupplies)]);
  if (checkpoint.fingerprint !== current && checkpoint.fingerprint !== legacy) {
    throw new Error("This character’s supplies changed in the expedition. Finish their other session before taking more supplies from the tavern.");
  }
  for (const field of tavernSupplies) {
    if (hubActor[field] === undefined) delete campaignActor[field];
    else campaignActor[field] = structuredClone(hubActor[field]);
  }
  campaignActor.tavernUpdate = hubActor.tavernUpdate;
  return true;
}

export function tavernContact(battle, map, actor, place) {
  const spec = contacts[place];
  if (!spec || spec.floor !== map?.id || spec.seasonal && !isChristmas()) return null;
  const target = spec.feature
    ? battle.features?.find(feature => feature.hubAction === spec.feature)
    : battle.actors.find(npc => npc.hubId === place && (npc.sceneKey ?? map.key) === map.key);
  if (spec.feature === "cellar-cask" && tavernState(battle,actor).cask !== "open") return null;
  return closeEnough(battle,map,actor,target) ? target : null;
}

export function tavernContacts(battle, map, actor) {
  return Object.keys(contacts).map(id => tavernContact(battle,map,actor,id)).filter(contact => contact?.hubId);
}

const leads = {
  threestrings: {
    title:"A Harper Debt", label:"Agree to carry the debt to Skullport",
    clue:"Threestrings asks you to deliver three moonstones to Cal’al Claddani at the Flagon and the Dragon in Skullport. Ask for Felrax at Dalagor’s Fortress if you need a safe place.",
  },
  obaya: {
    title:"Magic for Obaya", label:"Record what Obaya is buying",
    clue:"Obaya Uday will pay in platinum for unwanted magic items or spellbooks brought back from Undermountain. Rarity and the strongest spell in a book set her prices.",
  },
  esvele: {
    title:"The Rosznar Signet",label:"Promise to look for Kressando",
    clue:"Esvele wants news of Kressando, who vanished on an errand to Skullport. Look for a platinum signet bearing a white diving falcon on blue.",
  },
  volo: {
    title:"Throne of the Coronal",label:"Write down the story of the alabaster throne",
    clue:"Volo asks you to bring back word of an alabaster throne lost when the elven city of Aelinthaldaar fell. He suspects the Melairkyn dwarves took it into their halls.",
  },
};

const choice = (id,label,detail = "") => ({id,label,detail});
// Fish caught in the vale and not yet sold or eaten.
const creelOf = (battle,actor) => battle.story?.wilds?.bags?.[actor.id]?.fish ?? [];

// What this party has done, for the people who like to bring it up at Christmas.
function toldAbout(battle,actor,state) {
  const party = actorPartyId(actor), quest = party && (battle.story?.hubParties?.[party] ?? battle.story?.hub);
  return {heads:Object.values(trophyHeads(battle)),tally:state.tally,bells:state.bells,cask:state.cask,leads:state.leads ?? {},
    home:Boolean(quest?.homecoming),present:hadPresent(actor)};
}
// `remembering` is true while this player's open conversation is about Christmases past.
export function tavernConversation(battle,map,actor,place,scope,remembering = false) {
  const token = tavernContact(battle,map,actor,place);
  if (!token) return null;
  const state = tavernState(battle,actor);
  const {tally, bells} = state;
  const classes = actor.classRules?.levels ?? {};
  const trainedInForgeries = Boolean(classes.Rogue || actor.proficientSkills?.includes("investigation"));
  let text, choices, receipt, supplies, readyPeople, board;
  switch (place) {
    case "delve-board":
      ({text, choices, receipt, supplies, readyPeople, board} = delveBoard(battle,actor,scope));
      break;
    case "santa":
      ({text, choices} = santaTalk(battle,actor));
      break;
    case "comet":
      text = actor.patted ? "Comet remembers you and leans, heavily, into your shoulder." : "Comet smells of snow and pine. One antler has a paper chain caught on it.";
      choices = [choice("comet-pat","Scratch behind the antlers"),choice("comet-bells","Jingle the harness bells")];
      break;
    case "roseanne":
    case "henry":
    case "gundren":
    case "eldeth":
    case "sarith":
    case "aneirin": {
      const talk = driftwoodTalk[place], greeting = meelitGreeting(place,actor);
      const asked = greeting ? undefined : actor.tavernTopics?.[place];
      const wall = trophyTalk(place,Object.values(trophyHeads(battle)));
      const topics = {...talk.topics,...(wall && {wall}),...greeting?.topics};
      text = greeting?.opening ?? topics[asked]?.[1] ?? talk.opening(battle);
      choices = Object.entries(topics).filter(([id]) => id !== asked).map(([id,[label]]) => choice("ask:"+id,label));
      if (place === "aneirin") choices.unshift(choice("request-song","Ask for a tune"));
      if (place === "roseanne") {
        const fish = creelOf(battle,actor);
        if (fish.length) choices.unshift(choice("sell-fish","Sell her your fish for the pot · "+coinValueText(creelWorth(fish)),fish.length+" in your creel from Glasswater"));
        const worth = partsWorth(actor);
        if (worth) choices.unshift(choice("sell-parts","Sell her what you brought back · "+coinValueText(worth),partsList(actor)));
        choices.push(choice("buy-rations","Buy a packed supper","5 sp · one day of rations"));
      }
      break;
    }
    case "durnan":
      text = "Need a meal, a job, or a word about that hole in my floor? Ask while I've got a hand free.";
      choices = [
        choice("well-rope","Ask how the well works"),
        choice("well-history","Ask who built Undermountain"),
        choice("well-advice","Ask what to bring below"),
        choice("durnan-board","Ask about work aboveground"),
        choice("quartermaster","Browse the quartermaster’s stores","Buy and sell at the listed prices"),
        choice("buy-rations","Buy a packed meal","5 sp · one day of rations"),
        choice("buy-oil","Buy lamp oil","1 sp"),
        choice("buy-scrap","Buy scrap meat",MEAT_COST_SP + " sp · useful for calming beasts"),
      ];
      break;
    case "nella":
      text = state.cask === "done" ? "There’s ale in the stew again. You can tell because Bram’s stopped coming upstairs to apologize."
        : state.cask === "patched" ? "Bram sent up word you stopped the leak. Come get what I owe you."
        : "Bram’s best cask is leaking down there. I need the ale for the stew, and he won’t admit how much has gone.";
      choices = !state.cask ? [choice("cask-start","Offer to check the cellar cask")]
        : state.cask === "patched" ? [choice("cask-coin","Take 5 sp for the work"),choice("cask-supplies","Take a packed meal and scraps")] : [];
      choices.push(choice("buy-rations","Buy a packed meal","5 sp · one day of rations"));
      break;
    case "bram":
      text = ["patched","done"].includes(state.cask) ? "She's holding. Go tell Nella before she salts the stew out of spite."
        : "The cask with two chalk stripes is losing ale. Take the center aisle south. You'll smell it.";
      choices = !state.cask ? [choice("cask-start","Offer to look at the leak")] : [];
      break;
    case "cellar-cask":
      text = "Ale beads up along a split stave, just above the floor. The wood is sound enough to hold a wedge.";
      choices = [choice("cask-repair","Tap a wedge into the split","Dexterity DC 10. You can still brace it with spare wood if the wedge slips.")];
      break;
    case "threestrings":
    case "obaya":
    case "esvele":
    case "volo": {
      const lead = leads[place];
      text = state.leads?.[place] ? lead.clue : {
        threestrings:"There's a tune I only play for people going to Skullport. It ends at a tavern where someone did a friend of mine a kindness.",
        obaya:"My patron in Chult sent me for magic. Bring me something you can spare from the dungeon and I’ll tell you what it’s worth.",
        esvele:"My brother has gone quiet. I don't want a procession or a family investigation. I want someone to notice what everyone else walks past.",
        volo:"Ever heard of an elven throne that walked away before a city vanished? Neither had I, until a dwarf refused to sell me his grandfather’s notes.",
      }[place];
      choices = state.leads?.[place] ? [] : [choice("record-lead",lead.label,"Add it to your party’s journal.")];
      break;
    }
    case "sable":
    case "rook":
      text = place === "rook" ? "Cards or the wheel? Mme Roseanne lets me keep the corner so long as nobody bets the furniture. Silver on the felt, if you’re in."
        : "Cards or the wheel? Silver on the felt, if you’re in. The house pays what it owes.";
      choices = [];
      break;
    case "cass":
      text = tally === "reported" ? "Mira paid what she owed. Pell paid more. The Watch calls that a good afternoon."
        : tally === "settled" ? "I heard a debt was paid over supper. If Pell asks, I never heard a thing."
        : tally ? "Someone scraped a line out of the delvers’ supply ledger. Mira and Pell each have half the story."
        : "A shipment paid for by the families of missing delvers never arrived. The ledger says Mira collected it. She swears she never saw it.";
      choices = !tally ? [choice("tally-start","Offer to look into the missing shipment")]
        : tally === "open" && state.receipt ? [choice("tally-report","Give Cass the receipt","Make the evidence public. Cass pays 5 gp.")]
        : [];
      break;
    case "mira":
      text = tally === "settled" ? "There's a lantern burning for every family you helped. I’d have lost the stall without you."
        : tally === "reported" ? "A Watch clerk is counting my stock. At least the families are finally getting their supplies."
        : "Torch, rope, tonic. Out here I sell all three. Below, I want someone who knows when to use each.";
      choices = tally === "open" && !state.mira ? [choice("tally-mira","Ask who collected the shipment")] : [];
      choices.push(...Object.entries(merchandise).map(([id,item]) => choice("buy-"+id,"Buy "+item.label,item.cost)));
      break;
    case "pell":
      text = tally === "reported" ? "I take it you've heard the Watch's version. The families deserved better than either of us gave them."
        : tally === "settled" ? "A private apology was harder than writing that cheque. I suppose that's why I owed them one."
        : "I used to buy expeditions by the dozen. Funny thing about buying a hero. No one tells you what it costs to bring them back.";
      choices = tally === "open" && state.mira && !state.receipt ? [
        choice("tally-question","Challenge Pell’s account","Persuasion DC 12. You get one chance to press him."),
        ...(trainedInForgeries ? [choice("tally-forgery","Look for a forged entry","Investigation DC 10.")] : []),
        ...(state.torvin ? [choice("tally-proof","Repeat exactly what Torvin saw")] : []),
      ].filter(entry => !state.pellPressed || !["tally-question","tally-forgery"].includes(entry.id))
        : tally === "open" && state.receipt ? [choice("tally-settle","Have Pell repay the families privately","Keep the receipt out of Watch records. Mira throws in a healing potion.")] : [];
      break;
    case "torvin":
      text = state.torvin ? "Bills, witnesses, apologies. That’s harder work than anything down a hole."
        : "I used to take a copper into every ruin. First thing I'd do was mark the way home. Last thing I'd do was count who made it.";
      choices = [
        ...(tally === "open" && state.mira && !state.torvin ? [choice("tally-witness","Ask what he saw by the loading door")] : []),
        ...(!actor.tavernBones ? [choice("bones","Play a round of Delver’s Bones","Stake 1 sp. Both roll 2d6. Winner takes the pot. Ties return your stake.")] : []),
      ];
      if (actor.tavernBones) text += " The table still remembers your " + actor.tavernBones + ".";
      break;
    case "lirael":
      text = bells === "names" ? "I read the names at the rim. For once, the families could give the silence a name of its own."
        : bells === "quiet" ? "Osric left a candle where the names should be. That was your choice. I won't undo it."
        : "Someone rings three bells under the well after midnight. Durnan says it's the hoist. It rings when the hoist is tied.";
      choices = !bells ? [choice("bells-start","Volunteer to trace the three bells")]
        : bells === "heard" ? [choice("bells-finish","Let Lirael read the names aloud","Give the watchers a public vigil.")] : [];
      break;
    case "osric":
      text = bells === "quiet" ? "I left the names with the families, as promised. I kept the margin blank for anyone still out there."
        : bells === "names" ? "You could hear them saying the names all the way up here."
        : "Everyone wants my maps to show where the gold is. I mark which ladders still hold a man's weight.";
      choices = bells === "listening" && state.ringing ? [choice("bells-read","Show Osric the scored bell marks")]
        : bells === "heard" ? [choice("bells-quiet","Send the list privately to the families","Keep the vigil out of the taproom.")] : [];
      if (bells === "listening" && !state.ringing) text += " If you hear that ringing, put an ear to the winch by the well before you come back.";
      choices.push(choice("osric-route","Ask how he marks a safe route"));
      break;
    case "sister-bran":
      text = bells === "names" ? "I set out extra candles after the reading. People stood there until the wax burned down."
        : bells === "quiet" ? "A letter came back. They said you gave them room to grieve. That was kindness."
        : "Set your pack down. A bandage will do where a prayer won't. Afterward, I'll see about a prayer.";
      choices = [choice("bran-candles","Ask who the candles are for")];
      if (actor.hp < actor.maxHp) choices.push(choice("treatment","Have Bran dress your wounds","5 sp · restores 1d8 + 3 HP to this character."));
      break;
  }
  if (place === "obaya") {
    for (const item of actor.items ?? []) {
      if (!item || (item.quantity ?? 1) <= 0) continue;
      const key = inventoryKey(item);
      if (item.unidentified) choices.push(choice("identify:"+key,"Ask Obaya to identify a find",itemIdentity(item)));
      else if (item.attunement && item.attunedBy !== actor.id) choices.push(choice("attune:"+key,"Attune to "+item.name,"Uses one of three attunement slots"));
    }
  }
  const inSeason = isChristmas() && hasChristmasMemory(place), telling = inSeason && remembering;
  if (telling) {
    text = meelitMemory(place,actor) ?? christmasMemory(place,toldAbout(battle,actor,state));
    choices = [choice("christmas-done","Wish "+token.name+" a merry Christmas"),...choices];
  } else if (inSeason) choices = [choice("ask:christmas",MEMORY_ASK,"Only while the decorations are up"),...choices];
  return {remembering:telling,place,name:token.name,role:contacts[place].role,text,choices,receipt,supplies,readyPeople,board,casino:place==="sable"||place==="rook"};
}

const signed = step => step > 0 ? "+" + step : String(step);
const levelsFrom = step => Math.abs(step) + (Math.abs(step) === 1 ? " level " : " levels ") + (step < 0 ? "below" : "above") + " your party";
function delveBoard(battle,actor,scope) {
  const partyId = actorPartyId(actor), plan = delvePlan(battle,partyId);
  const check = delveCheck(battle,actor,scope);
  const {members,staying,roster,step,theme,ready,away} = check;
  // The names read mid-sentence: "the Underdark", "the Count's Keep".
  const where = id => DESTINATIONS[id].name.replace(/^The /,"the ");
  if (plan) {
    const departing=delveCheck(battle,actor,{...scope,staying:plan.staying ?? []});
    if (plan.roster && !plan.openedAt && !sameDelveRoster(plan.roster,departing.roster)) return {
      text: "The party changed before the floor opened. Start a fresh ready check for the current party.",
      choices: [choice("delve-reset","Reset ready check")],
    };
  }
  const levels = roster.map(entry=>entry.level);
  const average = Math.round(levels.reduce((sum,level) => sum+level,0)/(levels.length || 1));
  const difficulty = DIFFICULTIES.find(entry => entry.step === step);
  const name = member => member.name;
  const receipt = delveReceipt(delveState(battle,partyId).lastResult);
  const pitch = {
    keep:"Three floors, a lord on each, and something worse at the bottom. Leave after any lord with what you have won.",
    underdark:"Three floors of caverns black but for the fungus. A torch shows the way — and shows you. Something at the bottom is listening.",
    forge:"Three floors of dwarf-cut halls, lava and fire vents. Whoever holds the last hoard is not sharing it.",
    frost:"One great frozen cavern, yours to roam. Win three rime shards from whatever you find out there, and the lord’s gate opens.",
    crystal:"Caves of living crystal round one vast shaft. Win three singing shards from the side caves, and the seal on the heart of it opens.",
    hold:"Three floors of the old stories: goblin warrens, an orc war forge, and the vaults beneath. A warlord, a watching eye or a green dragon waits at the bottom.",
    crown:"Three floors through the places you have cleared, with their masters sent back, and the Hollow King beneath them all.",
  }[theme];
  const open = plan ? "An open delve waits in " + where(plan.theme ?? "keep").replace("'","’") + ". Planning a new one replaces it." : "";
  const at = Math.max(1,average+step);
  let text = (open ? open + " " : DESTINATIONS[theme].name + ". ") + pitch;
  // Fifth level is where characters jump in power, so a floor built across it is a cliff.
  const cliff = average < 5 && average + step >= 5;
  const cliffNote = cliff ? "Fifth level is a big jump in power." : "";
  if (away.length) text += " Return to Driftwood before departing: " + away.map(name).join(", ") + ".";
  if (staying.length) text += " Staying at the tavern: " + staying.map(name).join(", ") + ".";
  const needsClaim = scope?.shared && !battle.controllers?.[actor.id];
  if (needsClaim) text += " Claim a character to join the ready check.";
  const readied = ready.includes(actor.id);
  const held=battle.controllers?.[actor.id];
  const joining=plan?.openedAt && plan.staying?.some(id=>id===actor.id || held && battle.controllers?.[id]===held);
  const restCount=shortRestsLeft(battle,partyId);
  const supplies={rests:`${restCount} / 2 short rests left`,members:members.map(member=>({name:member.name,
    detail:[`${member.hp} / ${member.maxHp} HP`,
      ...Object.entries(member.slots ?? {}).filter(([,pool])=>pool.maximum>0).map(([rank,pool])=>`Level ${rank} slots ${pool.current ?? 0}/${pool.maximum}`),
      ...Object.entries(member.resources ?? {}).filter(([,pool])=>pool.maximum>0&&!pool.unlimited).map(([key,pool])=>`${pool.name ?? key} ${pool.current ?? 0}/${pool.maximum}`),
    ].join(' · ')}))};
  const canReady = !away.length && !needsClaim && members.some(member=>member.id===actor.id);
  const choices = [
    ...(plan && !needsClaim ? [choice("delve-rejoin",joining ? "Join active delve" : "Resume delve")] : []),
    ...(canReady ? [readied ? choice("delve-unready","Withdraw ready vote")
      : choice("delve-ready",plan || receipt && !ready.length ? "Ready for a new delve" : "Ready to delve","Each player readies the characters they control")] : []),
    ...delveStayingChoices(battle,actor,scope).map(member=>choice(
      (member.staying ? 'delve-include:' : 'delve-stay:')+member.id,
      member.staying ? `Include ${member.name} again` : `Leave ${member.name} at the tavern`,
      member.staying ? 'Everyone confirms the updated roster' : "Disconnected · can join this delve later")),
    ...Object.keys(DESTINATIONS).filter(id => id !== theme && delveUnlocked(battle,partyId,id)).map(id =>
      choice("delve-theme:"+id,"Delve "+where(id).replace("'","’")+" instead")),
    ...DIFFICULTIES.filter(entry => entry.step !== step).map(entry =>
      choice("delve-step:"+entry.step,"Make it "+entry.name,entry.step ? levelsFrom(entry.step) : "Matched to your party")),
  ];
  const board = {
    theme, step, at, average, partySize: levels.length, cliffNote, open: Boolean(plan), joining,
    record: delveRecordView(battle,partyId),
    themes: Object.entries(DESTINATIONS).map(([id,t])=>({id,name:t.name,
      ...(!delveUnlocked(battle,partyId,id) && {locked:`Sealed · ${CROWN_NEEDS.filter(need=>clearsOf(battle,partyId,need)).length} of ${CROWN_NEEDS.length} cleared`}),
      ...(clearsOf(battle,partyId,id) && {stamp:"Cleared · "+difficultyName(delveRecords(battle,partyId).places[id].best)}),
      blurb:{
      crown:delveUnlocked(battle,partyId,'crown')?"The last delve. The Hollow King waits under the others.":"Clear the Keep, Underdark and Forge to break the seal.",
      keep:"Stone halls and a lord’s hoard.",
      underdark:"Dark caverns, spores, and chasms.",
      forge:"Lava, fire vents, and old fires.",
      frost:"Open snowfields. Roam, then storm the gate.",
      crystal:"Crystal caves and dragons. Roam, then break the seal.",
      hold:"Goblins, orcs, cubes and dragons.",
    }[id],selected:id===theme})),
    difficulties: DIFFICULTIES.map(entry=>({step:entry.step,name:entry.name,selected:entry.step===step,
      detail:entry.step ? levelsFrom(entry.step) : "Matched to your party"})),
    canReady, readied, needsClaim, away: away.map(name), staying: staying.map(name),
    resume: plan && !needsClaim ? {id:"delve-rejoin",label: joining ? "Join active delve" : "Resume delve"} : null,
    readyAction: canReady ? (readied ? {id:"delve-unready",label:"Withdraw"} : {id:"delve-ready",label: plan || receipt && !ready.length ? "Ready for a new delve" : "Ready up"}) : null,
    stayChoices: delveStayingChoices(battle,actor,scope).map(member=>({
      id:(member.staying ? 'delve-include:' : 'delve-stay:')+member.id,
      label: member.staying ? `Include ${member.name}` : `Leave ${member.name} behind`,
      detail: member.staying ? 'Everyone confirms' : "Disconnected · can join later",
    })),
  };
  return {text,choices,receipt,supplies,readyPeople:delveReadyPeople(battle,check,scope?.players),board};
}

/** How many of a place's final lords this party has put down, where there is more than one to meet. */
function lordsBeaten(records,place) {
  const all=bossesOf(place);
  return all.length>1 ? ` · ${all.filter(boss=>records.lords[boss.boss]).length} of ${all.length} final lords beaten` : "";
}

/** The party's trophy wall, as the board lists it. */
function delveRecordView(battle,partyId) {
  const records=delveRecords(battle,partyId);
  if(!records)return null;
  const places=Object.entries(records.places).filter(([,place])=>place.runs).map(([id,place])=>({
    name:DESTINATIONS[id]?.name ?? id,
    line:(place.clears ? `Cleared ${place.clears===1?"once":place.clears+" times"}, hardest ${difficultyName(place.best)}`
      : `Not yet cleared · reached floor ${place.deepest}`)+lordsBeaten(records,id),
  }));
  const lords=Object.entries(records.lords).map(([name,count])=>count>1?name+" × "+count:name);
  return places.length ? {places,lords} : null;
}

function runDelveChoice(battle,actor,id,random,scope) {
  if (id === "delve-rejoin") return "You head back down.";
  if (id.startsWith('delve-stay:') || id.startsWith('delve-include:')) {
    const stay=id.startsWith('delve-stay:');
    setDelveStaying(battle,actor,id.slice(id.indexOf(':')+1),stay,scope);
    return "Roster updated. Everyone must ready again.";
  }
  if (id === "delve-reset") {
    delete battle.story.hubExpeditions[hubExpeditionKey("Delve",actorPartyId(actor))];
    return "The ready check has been reset.";
  }
  if (id.startsWith("delve-theme:")) {
    setDelveTheme(battle,actor,id.slice(12));
    return "";
  }
  if (id.startsWith("delve-step:")) {
    setDelveStep(battle,actor,Number(id.slice(11)));
    return "";
  }
  const plan = setDelveReady(battle,actor,id === "delve-ready",random,scope);
  if (plan) return "Everyone is ready. The floor opens.";
  // The board itself already says who it is waiting for.
  return "";
}

export function tavernWellAvailable(battle,map,actor) {
  const state = tavernState(battle,actor);
  const well = battle.features?.find(feature => feature.hubAction === "inspect-well");
  return map?.id === first && state.bells === "listening" && !state.ringing && closeEnough(battle,map,actor,well);
}

export function tavernJournal(battle,actor) {
  const state = tavernState(battle,actor);
  return [
    {title:"A Leaky Cask",text:{
      open:"Find the double-chalked cask down the cellar’s center aisle.",
      patched:"Return to Nella Copperpot in the kitchen.",
      done:"You repaired the cellar cask and collected Nella’s thanks.",
    }[state.cask]},
    ...(state.wellBrief ? [{title:"The Well into Undermountain",text:"Durnan’s winch lowers one delver at a time, 140 feet. Set aside 1 gp each way. The Dungeon Level is intended for level 5 adventurers."}] : []),
    ...Object.entries(leads).filter(([id])=>state.leads?.[id]).map(([,lead])=>({title:lead.title,text:lead.clue})),
    {title:"The Missing Tally", text:{
      open: state.receipt ? "Bring the receipt to Cass, or ask Pell to make amends privately."
        : state.mira ? "Question Pell. Torvin may have seen something at the loading door."
        : "Ask Mira about the missing supplies.",
      reported:"Cass took the receipt, and the Watch recovered the families’ supplies.",
      settled:"Pell paid back the families privately. Mira offered a potion in thanks.",
    }[state.tally]},
    {title:"Three Bells Below",text:{
      listening:state.ringing ? "Take the marks from the winch to Osric upstairs." : "Listen by the well’s winch on the common-room floor.",
      heard:"Choose whether Lirael reads the names at the well or Osric takes the list privately to the families.",
      names:"Lirael read the names at a public vigil.",
      quiet:"Osric delivered the names privately to the families.",
    }[state.bells]},
  ].filter(entry => entry.text);
}

export function runTavernChoice(battle,map,actor,place,id,random = Math.random,scope) {
  if (place === "well" ? id !== "bells-listen" || !tavernWellAvailable(battle,map,actor)
    : !tavernConversation(battle,map,actor,place,scope)?.choices.some(entry => entry.id === id)) {
    throw new Error("That option is unavailable. Check the conversation and your distance.");
  }
  const state = tavernState(battle,actor,true);
  const previous = JSON.stringify(tavernSupplies.map(field => actor[field]));
  let result;
  if (place === "roseanne") state.metRoseanne = true;
  if (place === "delve-board") return runDelveChoice(battle,actor,id,random,scope);
  if (id === "ask:christmas") {
    // Personal memories stay in the player's own dialogue.
    if (meelitMemory(place,actor)) return "";
    const words = christmasMemory(place,toldAbout(battle,actor,state));
    // Somebody who doesn't speak is described, not quoted.
    log(battle, words.startsWith("“") ? (battle.actors.find(npc => npc.hubId === place)?.name ?? place) + ": " + words : words);
    return "";
  }
  if (place === "santa") {
    const {text,changed,log:line} = runSantaChoice(battle,actor,id,random);
    for (const changedActor of changed) changedActor.tavernUpdate = crypto.randomUUID();
    if (line || text) {
      log(battle, line ?? actor.name + " · Santa — " + text);
      recordTale(battle, actor, "Santa", line ?? text);
    }
    syncRewardSheets(battle);
    return text;
  }
  if (place === "comet") {
    if (id === "comet-pat") {
      actor.patted = true;
      return "Comet’s hind leg starts going like a dog’s.";
    }
    return "Every head in the tavern turns to the roof. Comet looks pleased with themself.";
  }
  if (id === "request-song") return "Aneirin tunes a string, winks, and plays.";
  if (id.startsWith("ask:")) {
    const topic = id.slice(4), greeting = meelitGreeting(place,actor);
    const [, words] = greeting?.topics[topic] ?? driftwoodTalk[place].topics[topic] ?? trophyTalk(place,Object.values(trophyHeads(battle)));
    // Keep personal replies in the player's dialogue.
    if (greeting) return words;
    (actor.tavernTopics ??= {})[place] = topic;
    log(battle, (battle.actors.find(npc => npc.hubId === place)?.name ?? place) + ": " + words);
    return "";
  }
  if (id === "quartermaster") return "The ledger is open.";
  if (id.startsWith("identify:") || id.startsWith("attune:")) {
    const action = id.startsWith("identify:") ? "identify" : "attune";
    const key = id.slice(action.length+1);
    const item = manageMagicItem(actor,key,action,{atSage:true});
    result = action === "identify" ? "Obaya names it: "+item.name+"." : actor.name+" attunes to "+item.name+".";
    if (previous !== JSON.stringify(tavernSupplies.map(field => actor[field]))) actor.tavernUpdate = crypto.randomUUID();
    log(battle, actor.name + " · Obaya — " + result);
    if (action === "identify") recordTale(battle, actor, "Identified", result);
    syncRewardSheets(battle);
    return result;
  }
  switch (id) {
    case "well-rope":
      state.wellBrief = true;
      result = "The winch carries one person at a time. It’s 140 feet and about a minute to the bottom. Bring a light. Meet me at the rim with one gold piece per delver, and keep one for the bucket when you want me to pull you up.";
      break;
    case "well-history":
      result = "Halaster Blackcloak came here with seven apprentices. They say he found the dwarves’ old mithral workings and never stopped digging. I came back with enough gold to build this place over the shaft. Some days I wonder if I ever really left it.";
      break;
    case "well-advice":
      state.wellBrief = true;
      result = "Bring a second light, chalk, and a plan for hauling out your wounded. The first level is work for a seasoned party. Speak to Osric and Obaya upstairs, and ask the fellow with the three-string lute about Skullport.";
      break;
    case "osric-route":
      result = "Mark stairs in pairs: one stroke for the landing you're on, one for the landing you're headed to. If you find two marks pointing back at each other, someone tried both ways and couldn't get out.";
      break;
    case "bran-candles":
      result = "Each taper is for someone whose companions came back without them. I add another for anyone the others can only describe. A name still gets a candle if we learn it later.";
      break;
    case "durnan-board":
      result = "Cass can point you to the noticeboard outside. Gundren Rockseeker and Sildar Hallwinter disappeared on the Triboar Trail. If you’re looking for something aboveground, start there.";
      break;
    case "buy-scrap":
      result = buyScrapMeat(battle,actor).status;
      break;
    case "sell-parts": {
      const list = partsList(actor), paid = sellParts(actor,undefined,random);
      result = "Roseanne counts "+list+" into a ledger for the Guild and pays "+actor.name+" "+coinText(paid)+". “Don’t tell me how you got them.”";
      break;
    }
    case "sell-fish": {
      const fish = creelOf(battle,actor), count = fish.length, copper = creelWorth(fish);
      if (!count) throw Error("Your creel is empty.");
      battle.story.wilds.bags[actor.id].fish = [];
      creditCoins(actor.currency ??= {},rewardCoins(copper,random));
      result = "Roseanne weighs "+(count > 1 ? count+" fish" : "the fish")+" and pays "+actor.name+" "+coinValueText(copper)+". “The kitchen thanks you.”";
      break;
    }
    case "record-lead":
      (state.leads ??= {})[place] = true;
      result = leads[place].clue;
      break;
    case "cask-start":
      state.cask = "open";
      result = "Follow the center aisle down the cellar. Look for two chalk stripes on a cask to the west.";
      break;
    case "cask-repair": {
      const roll = d20(modifier(actor.dex) ?? 0,{actor,check:true,random,label:"Dexterity check"});
      addInspiration(actor,roll,random);
      state.cask = "patched";
      result = roll.total >= 10
        ? "The wedge bites and the leak stops. Return to Nella in the kitchen."
        : "The wedge slips. You brace the stave with a spare offcut until the ale stops running. Return to Nella in the kitchen.";
      break;
    }
    case "cask-coin":
    case "cask-supplies":
      state.cask = "done";
      if (id === "cask-coin") {
        const paid = creditTavern(actor,50,random);
        result = "Nella counts out "+coinText(paid)+" and sends a ladleful of stew down to Bram.";
      } else {
        grantInventoryItem(actor,{name:"Rations (1 day)",quantity:1,weight:2});
        grantInventoryItem(actor,{name:MEAT_NAME,quantity:1,weight:1});
        result = "Nella wraps a day’s rations and a bundle of scraps. The scraps are for the beasts, she says.";
      }
      break;
    case "tally-start":
      state.tally = "open";
      result = "Cass lends you the ledger. Ask Mira about the missing shipment.";
      break;
    case "tally-mira":
      state.mira = true;
      result = "Mira shows you an empty crate bearing Pell’s seal. Torvin was drinking by the loading door.";
      break;
    case "tally-witness":
      state.torvin = true;
      result = "Torvin saw Pell divert the wagon to a private buyer. He remembers the buyer’s red gloves.";
      break;
    case "tally-forgery":
    case "tally-question": {
      const [skill,dc] = id === "tally-forgery" ? ["Investigation",10] : ["Persuasion",12];
      const roll = d20(skillModifier(actor,skill),{actor,check:true,random,label:skill + " check"});
      addInspiration(actor,roll,random);
      state.pellPressed = true;
      if (roll.total >= dc) state.receipt = true;
      result = skill + " " + roll.total + " vs DC " + dc + ". " + (state.receipt
        ? "Pell hands over the receipt. He says he’s ready to repay the families."
        : "Pell won't admit to the sale. Torvin may be willing to name a witness.");
      break;
    }
    case "tally-proof":
      state.receipt = true;
      result = "At the mention of the red gloves, Pell slides the receipt out of his coat.";
      break;
    case "tally-report": {
      state.tally = "reported";
      const paid = creditTavern(actor,500,random);
      result = "Cass takes the receipt and pays you "+coinText(paid)+". The Watch will recover the families’ supplies.";
      break;
    }
    case "tally-settle":
      state.tally = "settled";
      grantInventoryItem(actor,{name:"Potion of Healing",formula:"2d4+2",quantity:1});
      result = "Pell repays the families. Mira gives you a Potion of Healing before the first wagon goes out.";
      break;
    case "bells-start":
      state.bells = "listening";
      result = "Lirael asks you to listen at the winch. The usual hoist signal is only one bell.";
      break;
    case "bells-listen":
      state.ringing = true;
      result = "You hear three notes and find small scored marks on the winch. Osric upstairs may recognize them.";
      break;
    case "bells-read":
      state.bells = "heard";
      result = "Osric recognizes the old delvers’ signal. He finds a list of names tucked into a map he bought from a hawker.";
      break;
    case "bells-finish":
      state.bells = "names";
      grantInventoryItem(actor,{name:"Healer's Kit",quantity:1,weight:3});
      result = "Lirael reads the names at the well. Afterwards, Bran sends you a healer’s kit.";
      break;
    case "bells-quiet": {
      state.bells = "quiet";
      const paid = creditTavern(actor,300,random);
      result = "Osric promises to deliver the names quietly. He presses "+coinText(paid)+" into your hand for tracking them down.";
      break;
    }
    case "bones": {
      payTavern(actor,10);
      const player = rollDice("2d6",{random,label:"Your dice"});
      const torvin = rollDice("2d6",{random,label:"Torvin’s dice"});
      const paid = player.total >= torvin.total ? creditTavern(actor,player.total > torvin.total ? 20 : 10,random) : {};
      actor.tavernBones = player.total > torvin.total ? "win" : player.total === torvin.total ? "tie" : "loss";
      result = "Delver’s Bones. You roll " + player.total + ", Torvin rolls " + torvin.total + ". " +
        {win:"You take the pot of "+coinText(paid)+".",tie:"Your stake is returned.",loss:"Torvin takes the pot."}[actor.tavernBones];
      break;
    }
    case "treatment": {
      if (actor.hp >= actor.maxHp) throw new Error("Bran checks you over. You’re already at full health.");
      payTavern(actor,50);
      const roll = rollDice("1d8+3",{random,label:"Bran’s treatment"});
      const restored = heal(actor,roll.total);
      result = "Bran dresses your wounds. You regain " + restored + " HP for 5 sp.";
      break;
    }
    default: {
      const item = merchandise[id.slice(4)];
      payTavern(actor,item.price);
      grantInventoryItem(actor,{name:item.label,weight:item.weight,formula:item.formula,quantity:1});
      result = "You buy " + item.label + " for " + item.cost + ".";
    }
  }
  if (previous !== JSON.stringify(tavernSupplies.map(field => actor[field]))) actor.tavernUpdate = crypto.randomUUID();
  const who = tavernContact(battle, map, actor, place)?.name || place;
  log(battle, actor.name + " · " + who + " — " + result);
  syncRewardSheets(battle);
  return result;
}

export function performTavernChoice(battle,map,actor,place,id,label,random = Math.random,scope) {
  const activity = () => runTavernChoice(battle,map,actor,place,id,random,scope);
  return ["bones","tally-question","tally-forgery","treatment","cask-repair"].includes(id)
    ? withActionEvent(battle,actor,{action:label,kind:"check"},activity) : activity();
}
