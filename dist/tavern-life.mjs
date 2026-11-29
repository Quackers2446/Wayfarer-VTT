import { actorIsUp, d20, distanceFt, heal, incapacitated, lineClear, log, occupies, rollDice } from "./combat.mjs";
import { actorPartyId } from "./parties.mjs";
import { withActionEvent } from "./action-events.mjs";
import { grantInventoryItem, skillModifier, syncRewardSheets } from "./world-interactions.mjs";

const first = "yp-first";
const second = "yp-second";
const contacts = Object.freeze({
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
  torch: {label:"Torch", price:1, cost:"1 cp", weight:1},
  rope: {label:"Hempen rope (50 ft.)", price:100, cost:"1 gp", weight:10},
  potion: {label:"Potion of Healing", price:5000, cost:"50 gp", formula:"2d4+2"},
};
const coins = {pp:1000,gp:100,ep:50,sp:10,cp:1};
export function tavernWallet(actor) {
  return Object.entries(coins).reduce((total,[unit,value]) => total + (actor.currency?.[unit] ?? 0) * value,0);
}

export function payTavern(actor, price, message = "You don’t have enough coin.") {
  let balance = tavernWallet(actor);
  if (balance < price) throw new Error(message);
  balance -= price;
  actor.currency = Object.fromEntries(Object.entries(coins).map(([unit,value]) => {
    const count = Math.floor(balance / value);
    balance %= value;
    return [unit,count];
  }));
}

export function creditTavern(actor, unit, amount) {
  actor.currency ??= {};
  actor.currency[unit] = (Number(actor.currency[unit]) || 0) + amount;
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

const tavernSupplies = ["currency","items","potions","hp"];
export async function tavernSupplyFingerprint(actor) {
  const data = JSON.stringify(tavernSupplies.map(field => actor[field] ?? null));
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(data));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export async function applyReturnedTavernSupplies(campaignActor, hubActor, campaignId) {
  const checkpoint = hubActor.tavernCheckpoint;
  if (checkpoint?.campaignId !== campaignId || !hubActor.tavernUpdate ||
      checkpoint.update === hubActor.tavernUpdate || campaignActor.tavernUpdate === hubActor.tavernUpdate) return false;
  if (await tavernSupplyFingerprint(campaignActor) !== checkpoint.fingerprint) {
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
  const token = battle.actors.find(npc => npc.hubPatron && npc.hubId === place);
  return spec?.floor === map?.id && closeEnough(battle,map,actor,token) ? token : null;
}

export function tavernContacts(battle, map, actor) {
  return Object.keys(contacts).map(id => tavernContact(battle,map,actor,id)).filter(Boolean);
}

const choice = (id,label,detail = "") => ({id,label,detail});
export function tavernConversation(battle,map,actor,place) {
  const token = tavernContact(battle,map,actor,place);
  if (!token) return null;
  const state = tavernState(battle,actor);
  const {tally, bells} = state;
  const classes = actor.classRules?.levels ?? {};
  const trainedInForgeries = Boolean(classes.Rogue || actor.proficientSkills?.includes("investigation"));
  let text, choices;
  switch (place) {
    case "sable":
      text = "Cards or the wheel? Silver on the felt, if you’re in. The house pays what it owes.";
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
        ...(!state.bones ? [choice("bones","Play a round of Delver’s Bones","Stake 1 sp. Both roll 2d6. Winner takes the pot. Ties return your stake.")] : []),
      ];
      if (state.bones) text += " The table still remembers your " + state.bones + ".";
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
      break;
    case "sister-bran":
      text = bells === "names" ? "I set out extra candles after the reading. People stood there until the wax burned down."
        : bells === "quiet" ? "A letter came back. They said you gave them room to grieve. That was kindness."
        : "Set your pack down. A bandage will do where a prayer won't. Afterward, I'll see about a prayer.";
      choices = [choice("treatment","Have Bran dress your wounds","5 sp · restores 1d8 + 3 HP to this character.")];
      break;
  }
  return {place,name:token.name,role:contacts[place].role,text,choices,casino:place==="sable"};
}

export function tavernWellAvailable(battle,map,actor) {
  const state = tavernState(battle,actor);
  const well = battle.features?.find(feature => feature.hubAction === "inspect-well");
  return map?.id === first && state.bells === "listening" && !state.ringing && closeEnough(battle,map,actor,well);
}

export function tavernJournal(battle,actor) {
  const state = tavernState(battle,actor);
  return [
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

export function runTavernChoice(battle,map,actor,place,id,random = Math.random) {
  if (place === "well" ? id !== "bells-listen" || !tavernWellAvailable(battle,map,actor)
    : !tavernConversation(battle,map,actor,place)?.choices.some(entry => entry.id === id)) {
    throw new Error("That option is unavailable. Check the conversation and your distance.");
  }
  const state = tavernState(battle,actor,true);
  const previous = JSON.stringify(tavernSupplies.map(field => actor[field]));
  let result;
  switch (id) {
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
      const roll = d20(skillModifier(actor,skill),{random,label:skill + " check"});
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
    case "tally-report":
      state.tally = "reported";
      creditTavern(actor,"gp",5);
      result = "Cass takes the receipt and pays you 5 gp. The Watch will recover the families’ supplies.";
      break;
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
    case "bells-quiet":
      state.bells = "quiet";
      creditTavern(actor,"gp",3);
      result = "Osric promises to deliver the names quietly. He presses 3 gp into your hand for tracking them down.";
      break;
    case "bones": {
      payTavern(actor,10);
      const player = rollDice("2d6",{random,label:"Your dice"});
      const torvin = rollDice("2d6",{random,label:"Torvin’s dice"});
      if (player.total >= torvin.total) creditTavern(actor,"sp",player.total > torvin.total ? 2 : 1);
      state.bones = player.total > torvin.total ? "win" : player.total === torvin.total ? "tie" : "loss";
      result = "Delver’s Bones. You roll " + player.total + ", Torvin rolls " + torvin.total + ". " +
        {win:"You take the 2 sp pot.",tie:"Your stake is returned.",loss:"Torvin takes the pot."}[state.bones];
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
      result = "Mira sells you " + item.label + " for " + item.cost + ".";
    }
  }
  if (previous !== JSON.stringify(tavernSupplies.map(field => actor[field]))) actor.tavernUpdate = crypto.randomUUID();
  log(battle, result);
  syncRewardSheets(battle);
  return result;
}

export function performTavernChoice(battle,map,actor,place,id,label) {
  const activity = () => runTavernChoice(battle,map,actor,place,id);
  return ["bones","tally-question","tally-forgery","treatment"].includes(id)
    ? withActionEvent(battle,actor,{action:label,kind:"check"},activity) : activity();
}
