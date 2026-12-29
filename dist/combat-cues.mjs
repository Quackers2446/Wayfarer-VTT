import {presentActionEvent} from './action-events.mjs';
import {createDamageEffects} from './damage-effects.mjs';
import {createBoardPixels} from './pvfx-board.mjs';
import {keyAt} from "./combat.mjs";
import {escape} from "./format.mjs";
import {icon} from './icons.mjs';
import {tokenRadius} from "./actor-space.mjs";
import {cellCenter} from "./map-grid.mjs";
import {createDiceTheatre} from "./dice-theatre.mjs";
import {fogOfWarEnabled} from "./game-settings.mjs";
import {waitsForImpact} from './health-presentation.mjs';
import {createSpellVisuals} from './spell-visuals.mjs';
import {createZoneVisuals} from './zone-visuals.mjs';
import {boardProjection} from './board-views.mjs';

export const movementEvent=event=>(event.kind==='move'||event.kind==='jump'||event.kind==='forced-move') || /^Moved /.test(event.action ?? '');
export const showsInActivity=event=>!event.explorationMovement ||
  Boolean(event.outcome || event.messages?.length || event.rolls?.length || event.saves?.length || event.healthChanges?.length);
export const cueDuration=event=>event.healthChanges?.some(change=>!change.before.dead && change.after.dead) ? (event.healthChanges.some(change=>change.side==='party' && change.after.dead)?6500:4800) : movementEvent(event) ? 0 : event.outcome ? event.side==='party' ? event.outcome==='Critical hit' ? 5000 : 4200 : 3200 : event.rolls?.length ? event.side==='party' ? 3600 : 2600 : 1800;

/** Backlog depth → stagger / motion soft-gate / cue & FX compression. Depth 1 stays readable; deeper stacks overlap hard. */
export function resolvePace(depth){
  const n=Math.max(1,depth|0);
  if(n<=1) return {stagger:380,motionScale:1,cueScale:1,revealAfter:null,fxScale:1,maxInFlight:1};
  if(n===2) return {stagger:200,motionScale:0.32,cueScale:0.7,revealAfter:160,fxScale:0.82,maxInFlight:3};
  if(n<=4) return {stagger:110,motionScale:0.1,cueScale:0.52,revealAfter:70,fxScale:0.68,maxInFlight:4};
  return {stagger:65,motionScale:0,cueScale:0.38,revealAfter:35,fxScale:0.55,maxInFlight:5};
}
// Monsters play one thing at a time, at about the pace of a player's own turn.
const monsterPace={motionScale:1,cueScale:1,revealAfter:null,fxScale:1,maxInFlight:1,impactLead:180};
// The breath after a monster's walk, between its own strikes, and before the next monster goes.
const AFTER_WALK=250,BETWEEN_STRIKES=500,BETWEEN_MONSTERS=900;
const visibleAt = (sight, event, fogEnabled=fogOfWarEnabled) => !fogEnabled || event.side === "party" || sight.has(keyAt(event.x,event.y));

function visibleEvent(event,sight,fogEnabled) {
  const visible=visibleAt(sight,event,fogEnabled);
  if (!visible && !event.outcome) return null;
  if (visible) return {...event,visible};
  // An attack from fog may be shown without revealing the attacker or weapon.
  return {...event,name:"Unseen enemy",action:"Attack",visible:false,messages:[],
    rolls:(event.rolls ?? []).map(roll=>({...roll,label:"Attack roll"})),impacts:(event.impacts??[]).filter(impact=>sight.has(keyAt(impact.x,impact.y))),visual:null,visualPoint:null};
}

function groupActions(events, sight,fogEnabled) {
  const cues = [];
  for (const raw of events) {
    const event=visibleEvent(raw,sight,fogEnabled);
    if (!event) continue;
    if (event.kind === "initiative" && event.side !== "party") continue;
    const visible=event.visible;
    const previous = cues.at(-1);
    if (event.kind === "initiative" && previous?.kind === "initiative") {
      const named=entry=>(entry.rolls ?? []).map(roll=>({...roll,diceActor:entry.actor,label:entry.name+" · Initiative"}));
      cues[cues.length-1]={...previous,name:"Party",action:"Initiative",rolls:[...(previous.partyInitiative ? previous.rolls : named(previous)),...named(event)],
        partyInitiative:true,partyEvents:[...(previous.partyEvents ?? [previous]),event]};
      continue;
    }
    const related = visible && previous && previous.actor === event.actor && !event.reaction && !previous.outcome &&
      !previous.rolls?.length && /^(Moved |Dash|Disengage|Stood up)/.test(previous.action);
    const context = related ? [...previous.context,previous.action] : [];
    if (related) cues.pop();
    cues.push({...event,context,visible});
  }
  return cues;
}

const CRIT_WORDS = {
  slashing: "CLEAVE!",
  piercing: "IMPALE!",
  bludgeoning: "CRUSH!",
  fire: "BLAZE!",
  cold: "SHATTER!",
  lightning: "CRACK!",
  thunder: "BOOM!",
  acid: "BURN!",
  poison: "TOXIC!",
  necrotic: "WITHER!",
  radiant: "FLARE!",
  force: "BLAST!",
  psychic: "MIND!",
};

const HIT_WORDS = {
  slashing: "SLASH",
  piercing: "STAB",
  bludgeoning: "SMASH",
  fire: "SCORCH",
  cold: "CHILL",
  lightning: "ZAP",
  thunder: "BOOM",
  acid: "HISS",
  poison: "VENOM",
  necrotic: "DRAIN",
  radiant: "FLARE",
  force: "BLAST",
  psychic: "MIND",
};

function eventDamageType(event) {
  return event.type || event.impacts?.find(impact => impact.type && !impact.healing)?.type || "";
}

/** Comic impact words only when the outcome has a clear punch — never for quiet casts/abilities. */
function impactWord(event) {
  const type = eventDamageType(event);
  if (event.outcome === "Critical hit") return CRIT_WORDS[type] ?? "CRIT!";
  if (event.outcome === "Miss") return event.blocked ? "BLOCKED" : "";
  if (event.outcome === "Hit") return HIT_WORDS[type] ?? "";
  if (event.kind === "heal" || event.impacts?.some(impact => impact.healing)) return "HEAL";
  if (event.kind === "fall") return "THUD";
  return "";
}

function cueText(event) {
  const {context, outcome, reaction, damage, type, target} = event;
  const result = outcome === "Critical hit" ? "critical" : outcome === "Hit" ? "hit" : outcome === "Miss" ? "miss" : "";
  const name = event.visible ? event.name : "Unseen enemy";
  const action = event.visible ? event.action : "Attack";
  const detail = [];
  if (damage) {
    detail.push(damage.damage + (type ? " " + type : "") + " damage");
    if (damage.absorbed) detail.push(damage.absorbed + " absorbed by temporary HP");
    if (damage.defeated) detail.push("Defeated");
    else if (damage.unconscious) detail.push("Unconscious");
  }
  if (event.prone) detail.push("Knocked prone");
  const word=impactWord(event);
  const messages=event.visible ? (event.messages ?? []).filter(message=>!message.includes(" · "+event.action+" vs ")).slice(-2) : [];
  return `${word ? `<div class="combat-impact" aria-hidden="true">${word}</div>` : ""}<div class="combat-cue-heading"><strong>${escape(name)}</strong>
    <button type="button" class="cue-dismiss" aria-label="Dismiss action message">×</button>
    ${outcome ? `<span class="combat-cue-result ${result}">${escape(outcome)}</span>` : ""}</div>
    ${reaction ? `<div class="combat-cue-reaction">${icon('sword',13)}Opportunity attack</div>` : ""}
    <div class="combat-cue-action">${escape(action)}${target ? `<span> vs ${escape(target)}</span>` : ""}</div>
    ${event.roll != null ? `<div class="combat-cue-roll">d20 ${escape(event.roll)} = <strong>${escape(event.total)}</strong></div>` : ""}
    ${!event.roll && event.rolls?.length ? `<div class="combat-cue-roll">${event.rolls.slice(0,3).map(roll=>escape(roll.label)+" · "+escape(roll.breakdown)+" = <strong>"+escape(roll.total)+"</strong>").join("<br>")}</div>` : ""}
    ${detail.length ? `<div class="combat-cue-detail">${escape(detail.join(" · "))}</div>` : ""}
    ${context.length ? `<div class="combat-cue-note">${escape(context.join(" · "))}</div>` : ""}
    ${messages.map(message=>'<div class="combat-cue-note">'+escape(message)+"</div>").join("")}`;
}

export function createCombatCues({skipDice = false} = {}) {
  const feed=document.createElement("div");
  feed.className="game-event-feed";
  feed.setAttribute("role","log");
  feed.setAttribute("aria-label","Action messages");
  const dice=createDiceTheatre(undefined,{actorForStyle:id=>view?.battle?.actors?.find(actor=>actor.id===id)});
  let scope;
  let cursor = 0;
  let queue = [];
  let isRolling = false;
  let reactionHold = false;
  let inFlight = 0;
  let generation = 0;
  let nextSlot = 0;
  let wakeTimer = 0;
  let chatRollId = 0;
  let view;
  const spellVisuals=createSpellVisuals(()=>view);
  const zoneVisuals=createZoneVisuals(()=>view);
  const damageEffects=createDamageEffects(()=>view, notifySettled);
  const pixels=createBoardPixels(()=>view,{onSettled:notifySettled,onBoard:()=>zoneVisuals.sync(view?.battle??null)});
  const activeCues = [];
  const impactAnimations = new Set();
  const pendingMonsters = new Set();
  // Walks already kicked up while their save was still out, so the saved copy does not puff again.
  const walked = new Map();
  const walkKey = event => {
    const end=event.path?.at(-1) ?? event;
    return [event.actor,event.kind,event.from?.x,event.from?.y,end.x,end.y].join();
  };
  const alreadyWalked = event => {
    const key=walkKey(event),at=walked.get(key);
    walked.delete(key);
    return at!==undefined && performance.now()-at<5000;
  };

  // Dice already rolled in front of the table, while the DM held them, are not thrown a second time.
  const unshown = event => event.rolls?.some(roll => roll.shown) ? {...event,rolls:event.rolls.filter(roll => !roll.shown)} : event;
  const hasDice = event => Boolean(event?.rolls?.some(roll => roll.dice?.length && !roll.shown) && (event.kind !== "initiative" || event.side === "party"));
  const backlogDepth = () => queue.length + inFlight + (isRolling ? 1 : 0);
  const settled = () => !queue.length && !isRolling && !inFlight && !spellVisuals.active && !damageEffects.active && !pixels.active && !impactAnimations.size;
  const pacedMonster = event => view?.paceMonsters && event?.side==='hostile' && event.visible && !event.reaction;
  const paceFor = event => pacedMonster(event) ? monsterPace : resolvePace(backlogDepth());
  // A monster's walk is a turn of its own in the queue, so nothing of the next one starts over it.
  const monsterStep = event => view?.paceMonsters && view.motion?.release && view.battle?.round && event.side==='hostile' &&
    (event.kind==='move' || event.kind==='jump') && visibleAt(view.sight,event,view.fogEnabled);
  function notifySettled() {
    if (!settled()) return;
    // What changed shows once the blows that changed it have landed.
    pixels.state();
    view?.motion?.releaseAll?.();
    view?.onSettled?.();
  }
  function walk(step) {
    pendingMonsters.add(step.id);
    view.motion.release(step.actor);
    pixels.moved(step);
    const cycle=generation;
    inFlight++;
    setTimeout(() => {
      if (cycle !== generation) return;
      pendingMonsters.delete(step.id);
      nextSlot=performance.now()+AFTER_WALK;
      releaseFlight();
    }, view.motion.remaining(step.actor) ?? 0);
  }
  function scheduleProcess(delay=0) {
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(() => { wakeTimer = 0; processQueue(); }, Math.max(0, delay));
  }
  function reactionAvailable(event) {
    if (!view?.canOfferReaction || reactionHold) return false;
    try { return Boolean(view.canOfferReaction(event)); } catch { return false; }
  }
  function animateDice(event) {
    return !skipDice && dice.enabled && hasDice(event) &&
      ((!event.compactDice && (event.kind === 'chat-roll' || view?.fullDice?.(event) !== false)) || reactionAvailable(event));
  }

  function appendFeed(events, isPending=()=>false) {
    if (!events.length) return;
    const scroller=feed.closest('.game-event-body');
    const following=scroller && scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop<24;
    for (const event of events) {
      if (!showsInActivity(event)) continue;
      // Held news waits for the wheel or the cards to finish; another browser's clock may differ, so never longer.
      const wait=event.holdMs ? Math.min(event.holdMs,event.time+event.holdMs-Date.now()) : 0;
      if(wait>0) {
        const cycle=generation, {holdMs,...now}=event;
        setTimeout(()=>{if(cycle===generation) appendFeed([now]);},wait);
        continue;
      }
      const visible=visibleEvent(event,view.sight,view.fogEnabled);
      if(!visible) continue;
      if(movementEvent(event)) for(const line of feed.children) if(line.dataset.kind==='move' && line.dataset.actor===event.actor) line.remove();
      const item=Array.from(feed.children).find(item=>item.dataset.event===String(event.id)) ?? document.createElement("div");
      item.className="game-event-line";
      item.dataset.event=String(event.id);
      item.dataset.kind=movementEvent(event) ? 'move' : event.kind ?? '';item.dataset.actor=event.actor;
      const heading=document.createElement("strong"),message=document.createElement("span");
      heading.textContent=visible.name+" · "+visible.action;
      const rolls=(visible.rolls ?? []).map(roll=>roll.breakdown+" = "+roll.total).join(" · ");
      message.textContent=isPending(event) && (waitsForImpact(visible) || hasDice(visible)) ?
        (rolls && !animateDice(visible) ? rolls : "Resolving…") : [visible.outcome,rolls,
        visible.messages?.at(-1) ?? (visible.damage ? visible.damage.damage+" damage" : "")].filter(Boolean).join(" · ");
      item.replaceChildren(heading,message);if(!item.parentElement) feed.append(item);
    }
    while(feed.childElementCount>48) feed.firstElementChild.remove();
    if(following) scroller.scrollTop=scroller.scrollHeight;
  }

  function dismissCue(cue) {
    const index = activeCues.indexOf(cue);
    if (index !== -1) activeCues.splice(index, 1);
    clearTimeout(cue.timer);
    cue.impacts.forEach(({element}) => element.remove());
    cue.impacts = [];
    cue.element.remove();
    place();
  }

  function placeImpacts(origin) {
    if (!activeCues.some(cue=>cue.impacts.length)) return;
    const projection = boardProjection(view.grid, view.map);
    const byActor = new Map();
    for (const cue of activeCues) {
      for (const entry of cue.impacts) {
        const key = entry.impact.actor ?? `${entry.impact.x}:${entry.impact.y}`;
        const list = byActor.get(key) ?? [];
        list.push({...entry, revealedAt: cue.revealedAt});
        byActor.set(key, list);
      }
    }
    for (const entries of byActor.values()) {
      const numbers = entries.filter(({impact}) => !impact.deathBanner);
      const deaths = entries.filter(({impact}) => impact.deathBanner);
      numbers.forEach(({element, impact, revealedAt}, index) => {
        const [x, y] = cellCenter(view.map, impact);
        // Vertical lane above the token — no sideways scatter into neighboring cues.
        const stack = index * 26;
        const aboveToken = tokenRadius(view.map, impact) * projection.scaleY + 8;
        const at = projection.point(x, y);
        element.style.left = (at.x - origin.left) + "px";
        element.style.top = (at.y - origin.top - aboveToken - stack) + "px";
        element.style.zIndex = String(5 + index);
        if (element.parentElement !== view.layer) {
          element.style.animationDelay = (revealedAt - performance.now()) + "ms";
          view.layer.append(element);
        }
      });
      // Death banners sit in a reserved band above the number stack so they never cover floats.
      const numberBand = numbers.length ? (numbers.length - 1) * 26 + 36 : 0;
      deaths.forEach(({element, impact, revealedAt}, index) => {
        const [x, y] = cellCenter(view.map, impact);
        const aboveToken = tokenRadius(view.map, impact) * projection.scaleY + 8;
        const at = projection.point(x, y);
        element.style.left = (at.x - origin.left) + "px";
        element.style.top = (at.y - origin.top - aboveToken - numberBand - index * 52) + "px";
        element.style.zIndex = String(8 + index);
        if (element.parentElement !== view.layer) {
          element.style.animationDelay = (revealedAt - performance.now()) + "ms";
          view.layer.append(element);
        }
      });
    }
  }

  function place() {
    spellVisuals.place();
    zoneVisuals.place();
    damageEffects.place();
    pixels.place();
    if (!view?.layer.isConnected || !activeCues.length) return;
    const board = view.frame.getBoundingClientRect();
    const origin = view.layer.getBoundingClientRect();
    const gap = 8;
    // Predictable action rail: stack along the board's right edge (newest on top).
    // Keeps messages off token damage/death floats and avoids scatter-dodge placement.
    const railMax = Math.min(238, Math.max(160, board.width * 0.34));
    let cursorY = board.top + gap;
    const ordered = [...activeCues].sort((a, b) => b.revealedAt - a.revealedAt)
      .map(({element})=>({bubble:element,width:Math.min(element.offsetWidth || railMax,railMax),height:element.offsetHeight || 80}));

    for (const {bubble,width,height} of ordered) {
      const left = board.right - width - gap;
      // Prefer hiding overflow over collapsing messages onto the same spot.
      if (cursorY + height > board.bottom - gap) {
        bubble.style.visibility = "hidden";
        continue;
      }
      bubble.style.visibility = "";
      bubble.style.left = left - origin.left + "px";
      bubble.style.top = cursorY - origin.top + "px";
      bubble.style.width = width + "px";
      if (typeof bubble.style.removeProperty === "function") bubble.style.removeProperty("--cue-tip");
      else delete bubble.style["--cue-tip"];
      cursorY += height + gap;
    }

    placeImpacts(origin);
  }

  function reveal(event, pace=resolvePace(1)) {
    if(!event || !view) return;
    pendingMonsters.delete(event.id);
    for(const entry of event.partyEvents??[event])presentActionEvent(entry,'reveal');
    view.onReveal?.(event);
    const revealedAt = performance.now();
    appendFeed(event.partyEvents ?? [event]);

    const bubble = document.createElement("div");
    bubble.className = "combat-cue";
    bubble.innerHTML = cueText(event);
    bubble.dataset.side = event.side ?? "hostile";
    bubble.dataset.outcome = event.outcome ?? event.kind ?? "action";
    bubble.dataset.eventId = String(event.id);
    bubble.dataset.layout = "rail";

    const visibleImpacts=(event.impacts??[]).filter(impact=>!view.fogEnabled||view.sight.has(keyAt(impact.x,impact.y)));
    // Cinematic boards keep the damage particles; pixel boards draw the blow in the board's own dots.
    if(!pixels.replaces())damageEffects.play(visibleImpacts);
    pixels.hits(event,visibleImpacts);
    const impacts = visibleImpacts.map(impact => {
        const element = document.createElement("div");
        element.className = "token-impact-number" + (impact.healing ? " healing" : "") + (impact.critical ? " critical" : "");
        element.textContent = (impact.healing ? "+" : "−") + impact.amount +
          (impact.absorbed ? " · absorbed " + impact.absorbed : "") +
          (impact.defeated ? " · Defeated" : "");
        return {element, impact};
      });

    for(const death of event.healthChanges ?? []){
      if(death.before.dead || !death.after.dead || view.fogEnabled && death.side!=='party' && !view.sight.has(keyAt(death.x,death.y)))continue;
      const element=document.createElement('div');element.className='token-death-cue'+(death.side==='party'?' party-fallen':'');
      const label=document.createElement('strong'),name=document.createElement('span');label.textContent=death.side==='party'?'FALLEN':'DEFEATED';name.textContent=death.name; element.append(label,name);
      impacts.push({element,impact:{actor:death.actor,x:death.x,y:death.y,creatureSize:death.creatureSize??event.impacts?.find(impact=>impact.actor===death.actor)?.creatureSize,deathBanner:true}});
    }
    const cue = {
      id: event.id,
      event,
      element: bubble,
      impacts,
      revealedAt,
      timer: null
    };

    bubble.addEventListener('click', ev => {
      if (ev.target.closest('.cue-dismiss')) {
        ev.stopPropagation();
        dismissCue(cue);
      }
    });

    view.layer.append(bubble);
    bubble.animate(
      [{opacity:0,transform:"translateY(12px) scale(.92)"},{opacity:1,transform:"translateY(0) scale(1)"}],
      {duration:matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : Math.min(260,160+100*pace.cueScale),easing:"cubic-bezier(.16,1,.3,1)"}
    );

    activeCues.push(cue);
    cue.timer = setTimeout(() => dismissCue(cue), Math.max(500, cueDuration(event) * pace.cueScale));
    place();
    for (const {element} of impacts) {
      for (const animation of element.getAnimations?.() ?? []) {
        if (!animation.finished) continue;
        impactAnimations.add(animation);
        const done = () => {
          if (impactAnimations.delete(animation)) notifySettled();
        };
        animation.finished.then(done,done);
      }
    }
  }

  function releaseFlight() {
    inFlight = Math.max(0, inFlight - 1);
    processQueue();
  }

  function resolveOne(event) {
    const pace = paceFor(event);
    const cycle = generation;
    const earliestImpact = performance.now() + (pace.impactLead ?? 0);
    let settled = false;
    const finish = () => {
      if (settled || cycle !== generation) return;
      settled = true;
      reveal(event, pace);
      if (pacedMonster(event)) nextSlot=Math.max(nextSlot,performance.now()+
        (queue[0]?.actor===event.actor ? BETWEEN_STRIKES : BETWEEN_MONSTERS));
      releaseFlight();
    };
    // Keep health and impact feedback behind its animation even in overlapping turns.
    const landed = () => {
      if (cycle !== generation) return;
      if (settled) notifySettled();
      else {
        const wait=earliestImpact-performance.now();
        if(wait>12)setTimeout(finish,wait);
        else finish();
      }
    };
    const strike = event.kind==='attack' || event.kind==='spell';
    const blow = pixels.lead(event, {rate: pace.fxScale});
    // Pixel effects stand in for any clip, and a swing or a spell (clip or not) waits for its blow to land.
    const replaced = pixels.replaces(event);
    if (replaced && strike && blow > 12) setTimeout(landed, blow);
    else if (replaced && event.visual) landed();
    else spellVisuals.play(event, landed, {durationScale: pace.fxScale});
    if (!waitsForImpact(event) && pace.revealAfter != null && !settled) setTimeout(finish, pace.revealAfter);
  }

  function launchResolve(batch) {
    for(const event of batch){
      view?.onStart?.(event);
      for(const entry of event.partyEvents??[event])presentActionEvent(entry,'start');
    }
    if (!batch.length) { processQueue(); return; }
    const pace = resolvePace(queue.length + inFlight + batch.length);
    nextSlot = performance.now() + pace.stagger;
    scheduleProcess(pace.stagger);
    const cycle = generation;
    inFlight += batch.length;
    batch.forEach((event, index) => {
      const offset = index * Math.min(70, Math.round(pace.stagger * 0.45));
      if (offset) setTimeout(() => { if (cycle === generation) resolveOne(event); }, offset);
      else resolveOne(event);
    });
  }

  function processQueue() {
    if (!view || !queue.length) {
      notifySettled();
      return;
    }
    if (isRolling) {
      if (!reactionHold && queue.some(animateDice)) dice.expedite();
      return;
    }

    const next = queue[0];
    if (next.step) {
      // Let whatever is playing land first; releaseFlight comes back here.
      if (inFlight) return;
      const wait = nextSlot - performance.now();
      if (wait > 12) scheduleProcess(wait);
      else walk(queue.shift());
      return;
    }
    const pace = paceFor(next);
    if (inFlight >= pace.maxInFlight) return;

    const slotWait = Math.max(0, nextSlot - performance.now());
    const motion = Math.max(view.motion?.remaining(next.actor) ?? 0, view.motion?.remaining(next.targetActor) ?? 0);
    const wait = Math.max(slotWait, motion * pace.motionScale);
    if (wait > 12) {
      scheduleProcess(wait);
      return;
    }

    // Keep reaction rolls interactive, even during a crowded enemy turn.
    if (!animateDice(next)) {
      launchResolve([queue.shift()]);
      return;
    }

    // Batch simultaneous attacks from the same actor in this cycle (e.g. multiattack)
    const batch = [queue.shift()];
    while (queue.length > 0 && queue[0].actor === batch[0].actor && animateDice(queue[0]) && batch.length < 4) {
      batch.push(queue.shift());
    }

    isRolling = true;
    const hasMore = queue.some(animateDice);
    const offerEvent = batch.length === 1 ? batch[0] : {
      ...batch[0],
      action: batch.map(e => e.action).join(" & "),
      rolls: batch.flatMap(e => (e.rolls ?? []).map(r => ({
        ...r,
        label: (batch.length > 1 ? e.action + " · " : "") + (r.label || "Roll")
      }))),
      partyEvents: batch,
      healthChanges: batch.flatMap(e => e.healthChanges ?? []),
      impacts: batch.flatMap(e => e.impacts ?? []),
    };
    const reaction = reactionAvailable(offerEvent) ? {batch, event: offerEvent} : null;
    const cycle = generation;
    const finishRoll = () => {
      if (cycle !== generation) return;
      reactionHold = false;
      isRolling = false;
      launchResolve(batch);
    };
    const onReaction = (event, offer) => {
      reactionHold = true;
      view.onReactionPause?.(event, {
        resume: () => { if (!dice.isPlaying) return; dice.resume(); },
        showChoices: html => dice.showReactionChoices(html),
        batch: offer.batch,
      });
    };

    dice.play(unshown(offerEvent), finishRoll, hasMore, {reaction, onReaction});
  }

  function reset() {
    view?.motion?.releaseAll?.();
    generation++;
    clearTimeout(wakeTimer);
    wakeTimer = 0;
    spellVisuals.stop();
    zoneVisuals.reset();
    damageEffects.reset();
    pixels.reset();
    impactAnimations.clear();
    pendingMonsters.clear();
    walked.clear();
    queue = [];
    isRolling = false;
    reactionHold = false;
    inFlight = 0;
    nextSlot = 0;
    while (activeCues.length) {
      const cue = activeCues.pop();
      clearTimeout(cue.timer);
      cue.impacts.forEach(({element}) => element.remove());
      cue.element.remove();
    }
    dice.stop();
    feed.replaceChildren();feed.remove();
    scope = undefined;
    cursor = 0;
  }

  return {
    sync(nextScope, events, viewport) {
      const latest = events.at(-1)?.id ?? 0;
      if (scope !== nextScope || latest < cursor) {
        reset();
        scope = nextScope;
        cursor = latest;
      }
      view = viewport;
      pixels.scope(nextScope);
      spellVisuals.place();
      if (view) view.skipZone = pixels.coversZone;
      zoneVisuals.sync(view?.battle ?? null);
      damageEffects.place();
      pixels.place();
      if (!view) {
        reset();
        cursor = latest;
        return;
      }
      if(view.feed && feed.parentElement!==view.feed) view.feed.append(feed);
      const allowed=view.acceptEvent ?? (()=>true);
      if(!feed.childElementCount && latest===cursor) appendFeed(events.filter(allowed));
      if (latest > cursor) {
        const fresh=events.filter(event=>event.id>cursor && allowed(event));
        // Tales are only read, never acted out on the board.
        const grouped=groupActions(fresh.filter(event=>!movementEvent(event) && event.kind!=='tale'),view.sight,view.fogEnabled);
        const hostileRolls=grouped.filter(event=>event.side==='hostile' && hasDice(event));
        if (hostileRolls.length>=4) for (const event of hostileRolls) event.compactDice=true;
        const presented = grouped.flatMap(event => event.partyEvents ?? [event]);
        const queued=new Set(presented.map(entry=>entry.id));
        const immediate=fresh.filter(event=>!queued.has(event.id));
        const byId=new Map(presented.map(event=>[event.id,event]));
        appendFeed(fresh.map(event=>byId.get(event.id) ?? event),event=>queued.has(event.id));
        for(const event of immediate) view.onReveal?.(event);
        for(const event of immediate) if(movementEvent(event) && !monsterStep(event) && !alreadyWalked(event)) pixels.moved(event);
        const wasIdle = !queue.length && !inFlight && !isRolling;
        for(const event of grouped)if(pacedMonster(event))pendingMonsters.add(event.id);
        const steps=fresh.filter(monsterStep).map(event=>({...event,step:true,visible:true}));
        for(const step of steps)pendingMonsters.add(step.id);
        queue.push(...[...grouped,...steps].sort((a,b)=>a.id-b.id));
        // Walks do not count against the backlog: each is already in the log and only needs showing.
        const dropped=queue.splice(0,Math.max(0,queue.length-16-queue.filter(event=>event.step).length));
        appendFeed(dropped.filter(event=>!event.step).flatMap(event=>event.partyEvents ?? [event]));
        for(const event of dropped) {
          pendingMonsters.delete(event.id);
          if(event.step)view.motion.release(event.actor);
          else view.onReveal?.(event);
        }
        cursor = latest;
        // A new burst after the queue drains should not inherit the previous stagger slot.
        if (wasIdle) nextSlot = 0;
        if (dice.isPlaying && !reactionHold && !dice.isReactionPaused && queue.some(animateDice)) {
          dice.expedite();
        }
        processQueue();
      }
      if (activeCues.length) {
        for (const cue of activeCues) {
          if (cue.element.parentElement !== view.layer) {
            const word = cue.element.querySelector('.combat-impact');
            if (word) word.style.animationDelay = (cue.revealedAt - performance.now()) + 'ms';
            view.layer.append(cue.element);
          }
        }
        place();
      }
      notifySettled();
    },
    /** Chat rolls use their own IDs so they never advance the committed combat cursor. */
    ingestChatRoll(event) {
      if (!event) return null;
      const entry = { ...event, id:'chat:'+(event.id ?? ++chatRollId), kind:'chat-roll', side:'party' };
      if (!view) {
        if (animateDice(entry)) dice.play(entry, () => {});
        return entry;
      }
      appendFeed([entry], () => true);
      queue.push(...groupActions([entry], view.sight, view.fogEnabled));
      processQueue();
      return entry;
    },
    place,
    /** Dice for a roll the DM is holding; null when this screen has dice turned off. */
    showDice(event) {
      return skipDice || !dice.enabled ? null : dice.show(event);
    },
    hasSummonAnimation:zoneVisuals.hasSummonAnimation,
    zoneView(sight, visibleActors) {
      if (!view) return;
      view.zoneSight = sight;
      view.zoneVisibleActors = visibleActors;
    },
    /** Which creatures and markers the board is showing, for the pixel effects. */
    pixelSight(actors, markers) {
      pixels.sight(actors, markers);
      if (settled()) pixels.refresh();
    },
    /** Tokens that have just set off ahead of their save: the dust goes up with the feet. */
    walkStarted(events) {
      for(const event of events) {
        const key=walkKey(event),now=performance.now();
        // A save that is tried again walks the same way; the first puff stands for it.
        if(now-(walked.get(key) ?? -Infinity)<5000) continue;
        walked.set(key,now);
        pixels.moved(event);
      }
    },
    previewDice(actor) {
      if (dice.isPlaying || !settled()) return;
      dice.play({
        actor, name:"Dice", action:"Preview", side:"party",
        rolls:[{dice:[{faces:20,value:16},{faces:12,value:8},{faces:8,value:5}],total:29,breakdown:"16 + 8 + 5"}],
      },undefined,false,{preview:true});
    },
    aimPreview(preview) { zoneVisuals.aimPreview(preview); },
    reset,
    get monsterActionsPending() {return pendingMonsters.size>0;},
    get diceEnabled() {return !skipDice && dice.enabled;},
    toggleDice:() => dice.toggle(),
  };
}
