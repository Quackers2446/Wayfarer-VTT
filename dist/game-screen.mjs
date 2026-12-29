import {audioControls} from './audio-engine.mjs';
import {choosableDiceStyles,readDiceStyle} from './dice-styles.mjs';
import {diceInWorld} from './dice-stage.mjs';
import { tavernGamesPanel } from "./tavern-games-view.mjs";
import {canEndTurn, canTakeTurn, sharedTurnGroup, actorIsUp, concentrationRemaining, currentActor, listedInOrder, movementBudget, movementGroup, moveLeft, needsDeathSave, isSpectralSummon} from "./combat.mjs";
import {escape} from "./format.mjs";
import {xpProgress} from './campaign-progression.mjs';
import {icon} from "./icons.mjs";
import {mapControls, mapHint, mapViewport} from "./map-camera.mjs";
import {actorPartyId, ensureParties, isPlayerCharacter, partyLabel} from "./parties.mjs";
import {hideDistanceLeft} from './stealth-engine.mjs';
import {TURN_ACTION_MS,TURN_START_MS} from './turn-clock.mjs';

function button(label, symbol, action, extra = "") {
  return `<button class="game-button" type="button" data-play="${action}" ${extra} ${extra.includes('aria-label=') ? '' : 'aria-label="'+escape(label)+'"'}>${symbol ? icon(symbol,17) : ""}<span class="game-button-label">${escape(label)}</span></button>`;
}

function diceStyleControls() {
  const selected=readDiceStyle();
  const choices=[...choosableDiceStyles(),{id:'class',name:'Match class',primary:{highlight:'#8b539f',shade:'#315243',edge:'#dac98d'}}];
  return `<details class="game-dice-settings">
    <summary class="game-button"><span class="game-button-label">Dice style</span>${icon("down",15)}</summary>
    <fieldset class="dice-style-grid" aria-label="Dice style">
      ${choices.map(({id,name,primary})=>`<label class="dice-style-choice">
        <input type="radio" name="dice-style" value="${id}"${id===selected?' checked':''}>
        <span class="dice-style-swatch" aria-hidden="true"
          style="--die-light:${primary.highlight};--die-dark:${primary.shade};--die-edge:${primary.edge}"></span>
        <span>${escape(name)}</span>
      </label>`).join('')}
    </fieldset>
    <label class="dice-world"><input type="checkbox" name="dice-world"${diceInWorld()?' checked':''}> <span>Throw dice onto the map</span></label>
    ${button("Preview roll","dice","dice-preview")}
  </details>`;
}

function portraits(party, selected, inCombat, controllers, controller, players, movers, parties, levelReady = new Set(), travel = null, bout = false) {
  const names = new Map(players.map(({id,username}) => [id,username]));
  const multi = (parties?.length || 0) > 1;
  if (!party.length) return '<a class="game-link" href="#play">Add a party member</a>';
  const groups = multi
    ? (parties || []).map(group => ({...group, members: party.filter(character => actorPartyId(character) === group.id)})).filter(group => group.members.length)
    : [{id: 'all', name: '', members: party}];
  return groups.map(group => `${group.name ? `<h3 class="game-party-group">${escape(group.name)}</h3>` : ""}${group.members.map((character, index) => {
    const name = escape(character.name);
    const id = escape(character.id);
    const initials = character.name.split(/\s+/).slice(0,2).map((word) => word[0]).join("");
    const hp = Math.max(0, Math.min(character.hp,character.maxHp));
    const allyNpc = Boolean(character.kennelAlly);
    // A summoned weapon is a spell, not a character: no face, no hit points, nothing to claim.
    const conjured=isSpectralSummon(character);
    const summon=Boolean(character.summonOwnTurn) || conjured;
    const owner = controllers?.[summon ? character.summoner : character.id];
    const mine = owner === controller;
    const selectable=!allyNpc&&!character.pocketed&&(!owner||mine)&&actorIsUp(character)&&(!inCombat||movers.includes(character));
    const selectedHere=character.id===selected?.id;
    // Heroes only: allies, companions and conjured weapons earn nothing.
    const xp=allyNpc||summon||!character.level ? null : xpProgress(character.level,character.xp);
    const xpText=xp ? xp.have.toLocaleString("en-US")+(xp.next==null ? "" : " / "+xp.next.toLocaleString("en-US"))+" XP" : "";
    const hint=allyNpc?'Pack ally — acts automatically.':selectable?'Click to select. Double-click to open sheet.':'Double-click to open sheet.';
    const claimable = !allyNpc && !summon && controllers && (!owner || mine);
    const claimState = allyNpc ? "" : owner ? (mine ? "game-character-mine" : "game-character-claimed") : (controllers ? "game-character-unclaimed" : "");
    return `<div class="game-character ${character.id === selected?.id ? "game-character-current" : ""} ${claimState}">
      <button type="button" class="game-portrait" id="game-portrait-${id}" data-play="party-portrait" data-id="${id}"
        aria-label="${selectable?'Select':'Inspect'} ${name}" aria-pressed="${selectedHere}" aria-keyshortcuts="Shift+Enter"
        title="${escape(character.name+' · '+hint+(conjured ? '' : ' · '+character.hp+'/'+character.maxHp+' HP')+(xp ? ' · '+xpText : '')+(allyNpc ? ' · Ally (AI)' : conjured ? ' · Conjured weapon' : summon ? ' · Summoned companion' : owner ? ' · '+(mine ? 'Your character' : names.get(owner) ?? 'Claimed') : controllers ? ' · Unclaimed — tap Claim to play' : ''))}">
        <span class="game-avatar palette-${index%4}" aria-hidden="true">
          ${conjured ? icon('sword',22) : `<span data-token-initial>${escape(initials)}</span><canvas data-creature-portrait="${id}" hidden></canvas>`}
        </span>
        <span class="game-character-info"><strong>${name}</strong>${conjured ? '' : `<small>${character.hp} / ${character.maxHp} HP${character.tempHp ? " · +" + character.tempHp : ""}</small>
          <progress max="${character.maxHp}" value="${hp}" aria-label="${name} hit points"></progress>`}
          ${xp ? `<progress class="game-xp" max="1" value="${xp.part.toFixed(4)}" aria-label="${name} experience, ${xpText}"></progress>` : ""}
          ${allyNpc
            ? `<small>Ally (AI)</small>`
            : summon
            ? `<small>${conjured ? "Conjured weapon" : "Summoned companion"}</small>`
            : owner
            ? `<small>${mine ? "Your character" : escape(names.get(owner) ?? "Claimed")}</small>`
            : (controllers ? `<small>Unclaimed</small>` : "")}
          ${multi && !bout ? `<small class="game-party-tag">${escape(partyLabel(actorPartyId(character)))}</small>` : ""}
        </span>
      </button>
      ${levelReady.has(character.id) ? `<button type="button" class="level-up-badge" data-play="level-up" data-id="${id}">Level up</button>` : ""}
      ${selectedHere && !conjured ? button("Sheet","","party-sheet",`data-id="${id}" aria-label="Open ${name}’s sheet"`) : ""}
      ${selectable && !selectedHere
        ? button("Control","", "control-party", `data-id="${id}" aria-label="${inCombat ? "Control " + name : "Control"}"`) : ""}
      ${claimable ? button(mine ? "Release" : "Claim","","claim-party",`data-id="${id}" aria-label="${mine ? "Release" : "Claim"} ${name}"`) : ""}
      ${travel?.has(character.id) ? button(travel.get(character.id) ? "Staying" : "Following","","party-follow",
        `data-id="${id}" aria-pressed="${!travel.get(character.id)}" title="${travel.get(character.id) ? name+' stays put when you move your other characters' : name+' walks along when you move your other characters nearby'}"`) : ""}
    </div>`;
  }).join("")}`).join("");
}

function activityLog(history,mode) {
  const expanded=mode==='expanded',collapsed=mode==='collapsed';
  return `<aside class="game-event-slot" data-log-mode="${mode}" aria-label="Activity log">
    <header class="game-event-header">
      <button type="button" class="event-log-toggle" data-play="event-log-toggle" aria-controls="game-event-body" aria-expanded="${!collapsed}" aria-label="${collapsed ? 'Show activity log' : 'Minimize activity log'}">${icon('book',14)}<span>Activity log</span>${icon('down',12)}</button>
      <button type="button" class="event-log-size" data-play="event-log-expand" aria-controls="game-event-body" aria-pressed="${expanded}" aria-label="${expanded ? 'Compact activity log' : 'Expand activity log'}" title="${expanded ? 'Compact log' : 'Expand log'}">${icon(expanded ? 'minus' : 'fit',15)}</button>
    </header>
    <div id="game-event-body" class="game-event-body" tabindex="0" aria-label="Log history" ${collapsed ? 'hidden' : ''}>
      <div class="game-live-log" ${expanded ? 'hidden' : ''}></div>
      <ol class="game-complete-log" aria-label="Combat log" ${expanded ? '' : 'hidden'}>${history.length ? history.map(line=>'<li>'+escape(line)+'</li>').join('') : '<li>No actions recorded yet.</li>'}</ol>
    </div>
  </aside>`;
}

function delveReadyRoster(people) {
  const labels = {ready:"Ready",waiting:"Waiting",away:"Away from tavern",along:"Comes along",staying:"Staying behind"};
  return `<ul class="delve-ready-roster" aria-label="Player readiness" aria-live="polite">${people.map(person =>
    `<li data-ready-state="${person.state}"><span class="delve-ready-mark" aria-hidden="true">${person.state === "ready" ? icon("check",14) : person.state === "waiting" ? "○" : "—"}</span>
      <span class="delve-ready-player"><strong>${escape(person.name)}</strong>${person.characters ? `<small>${escape(person.characters)}</small>` : ""}</span>
      <span class="delve-ready-status">${labels[person.state]}</span></li>`).join("")}</ul>`;
}

function delveBoardPanel(conversation,busy){
  const {name,role,text,reply,receipt,supplies,readyPeople,board}=conversation;
  const b=board;
  const diff=(b.step||0)===0?'Matched':(b.step<0?'Easier':'Harder')+' ('+(b.step>0?'+':'')+b.step+')';
  const actionBtn=(id,label,kind='')=>id?`<button type="button" class="delve-board-btn ${kind}" data-play="tavern-choice" data-id="${escape(id)}" data-label="${escape(label)}"${busy?' disabled':''}>${escape(label)}</button>`:'';
  return `<aside class="tavern-conversation delve-board-panel" aria-labelledby="tavern-contact-name">
    <header class="delve-board-header">
      <div class="delve-board-title">
        <p class="delve-board-eyebrow">${escape(role)}</p>
        <h2 id="tavern-contact-name">${escape(name)}</h2>
        <p class="delve-board-sub">Choose a destination and a difficulty, then ready up.</p>
      </div>
      <button type="button" class="game-button" data-play="tavern-close" aria-label="End conversation">${icon("close",16)}</button>
    </header>
    <div class="delve-board-layout">
      <section class="delve-board-main">
        <p class="tavern-dialogue delve-board-pitch">${escape(text)}</p>
        ${b.cliffNote?`<p class="delve-board-cliff" role="note">⚠ ${escape(b.cliffNote)}</p>`:''}
        <div class="delve-board-block">
          <div class="delve-board-block-head"><span class="delve-board-block-label">Destination</span></div>
          <div class="delve-board-dests">
            ${b.themes.map(t=>`<button type="button" class="delve-dest${t.selected?' is-selected':''}${t.locked?' is-sealed':''}${t.id==='crown'?' is-crown':''}" data-play="tavern-choice" data-id="${t.selected||t.locked?'':('delve-theme:'+escape(t.id))}" data-label="${escape(t.name)}"${busy||t.selected||t.locked?' disabled':''} aria-pressed="${t.selected}">
              <span class="delve-dest-name">${escape(t.name)}</span>
              <span class="delve-dest-blurb">${escape(t.blurb)}</span>
              ${t.stamp?`<span class="delve-dest-stamp">★ ${escape(t.stamp)}</span>`:''}
              ${t.locked?`<span class="delve-dest-lock">🔒 ${escape(t.locked)}</span>`:''}
              ${t.selected?'<span class="delve-dest-mark">Chosen</span>':''}
            </button>`).join('')}
          </div>
        </div>
        <div class="delve-board-block">
          <div class="delve-board-block-head">
            <span class="delve-board-block-label">Difficulty</span>
            <span class="delve-board-built">Built for <strong>${b.partySize} level-${b.at}</strong> character${b.partySize===1?'':'s'}${b.partySize>1?` <span class="delve-board-muted">(avg level ${b.average})</span>`:''}</span>
          </div>
          <div class="delve-board-diffs" role="radiogroup" aria-label="Difficulty">
            ${b.difficulties.map(d=>`<button type="button" class="delve-diff${d.selected?' is-selected':''}" data-play="tavern-choice" data-id="${d.selected?'':('delve-step:'+d.step)}" data-label="${escape(d.name)}"${busy||d.selected?' disabled':''} aria-pressed="${d.selected}" title="${escape(d.detail)}">
              <span class="delve-diff-name">${escape(d.name)}</span>
              <span class="delve-diff-detail">${escape(d.detail)}</span>
            </button>`).join('')}
          </div>
        </div>
        ${b.stayChoices.length?`<div class="delve-board-stay"><span class="delve-board-muted">Roster:</span> ${b.stayChoices.map(c=>`<button type="button" class="delve-board-link" data-play="tavern-choice" data-id="${escape(c.id)}" data-label="${escape(c.label)}"${busy?' disabled':''} title="${escape(c.detail)}">${escape(c.label)}</button>`).join('')}</div>`:''}
      </section>
      <aside class="delve-board-side">
        <div class="delve-board-ready-card">
          <div class="delve-board-block-head"><span class="delve-board-block-label">Party</span><span class="delve-board-muted">${escape(supplies?.rests||'')}</span></div>
          ${readyPeople?.length?`<ul class="delve-ready-roster" aria-label="Player readiness" aria-live="polite">${readyPeople.map(person =>
            `<li data-ready-state="${person.state}"><span class="delve-ready-mark" aria-hidden="true">${person.state === "ready" ? icon("check",14) : person.state === "waiting" ? "○" : "—"}</span>
              <span class="delve-ready-player"><strong>${escape(person.name)}</strong>${person.characters ? `<small>${escape(person.characters)}</small>` : ""}</span>
              <span class="delve-ready-status">${ ({ready:"Ready",waiting:"Waiting",away:"Away",along:"Comes along",staying:"Staying"})[person.state]||person.state}</span></li>`).join("")}</ul>`:''}
          ${b.away.length?`<p class="delve-board-note">Away from tavern: ${escape(b.away.join(', '))}</p>`:''}
          ${b.staying.length?`<p class="delve-board-note">Staying behind: ${escape(b.staying.join(', '))}</p>`:''}
          ${b.needsClaim?`<p class="delve-board-note">Claim a character to join the ready check.</p>`:''}
          <div class="delve-board-actions">
            ${actionBtn(b.resume?.id,b.resume?.label,'')}
            ${actionBtn(b.readyAction?.id,b.readyAction?.label,b.readied?'':'is-primary')}
          </div>
          ${reply ? `<p class="tavern-reply" role="status">${escape(reply)}</p>` : ""}
        </div>
        ${supplies?.members?.length?`<details class="delve-board-resources"><summary>Party resources</summary><dl class="delve-board-res-list">${supplies.members.map(member=>`<dt>${escape(member.name)}</dt><dd>${escape(member.detail)}</dd>`).join("")}</dl></details>`:''}
        ${b.record ? `<details class="delve-board-resources"><summary>Trophy wall</summary>
          <dl class="delve-board-res-list">${b.record.places.map(place=>`<dt>${escape(place.name)}</dt><dd>${escape(place.line)}</dd>`).join("")}
          ${b.record.lords.length?`<dt>Lords slain</dt><dd>${escape(b.record.lords.join(", "))}</dd>`:""}</dl></details>` : ""}
        ${receipt ? `<button type="button" class="delve-board-btn" data-play="delve-summary-open">See the last results</button>` : ""}
        ${receipt ? `<details class="delve-board-resources"><summary>Last delve: ${escape(receipt.title)}</summary>
          ${receipt.rows.length ? `<dl class="delve-board-res-list">${receipt.rows.map(row=>`<dt>${escape(row.name)}</dt><dd>${escape(row.summary)}</dd>`).join("")}</dl>` : "<p class=\"delve-board-muted\">No haul recorded.</p>"}</details>` : ""}
      </aside>
    </div>
  </aside>`;
}

function tavernConversationPanel(conversation, busy) {
  if (conversation.board) return delveBoardPanel(conversation, busy);
  const {name,role,text,reply,choices,games,receipt,supplies,readyPeople} = conversation;
  return `<aside class="tavern-conversation${games ? " tavern-casino-panel" : ""}" aria-labelledby="tavern-contact-name">
    <header><div><p>${escape(role)}</p><h2 id="tavern-contact-name">${escape(name)}</h2></div>
      <button type="button" class="game-button" data-play="tavern-close" aria-label="End conversation">${icon("close",16)}</button>
    </header>
    <p class="tavern-dialogue">${escape(text)}</p>
    ${receipt ? `<section class="tavern-delve-receipt" aria-label="Last delve"><strong>${escape(receipt.title)}</strong>
      ${receipt.rows.length ? `<p>Net haul</p><dl>${receipt.rows.map(row=>`<dt>${escape(row.name)}</dt><dd>${escape(row.summary)}</dd>`).join("")}</dl>` : ""}</section>` : ""}
    ${supplies ? `<section class="tavern-delve-receipt" aria-label="Next delve resources"><strong>Next delve resources</strong>
      <p>${escape(supplies.rests)}</p><dl>${supplies.members.map(member=>`<dt>${escape(member.name)}</dt><dd>${escape(member.detail)}</dd>`).join("")}</dl></section>` : ""}
    ${reply ? `<p class="tavern-reply" role="status">${escape(reply)}</p>` : ""}
    ${games ? tavernGamesPanel(games,busy) : ""}
    ${readyPeople?.length ? `<section class="tavern-delve-ready" aria-label="Ready check">${delveReadyRoster(readyPeople)}</section>` : ""}
    ${choices.length ? `<ul>${choices.map(({id,label,detail}) => `<li>
      <button type="button" data-play="tavern-choice" data-id="${escape(id)}" data-label="${escape(label)}" ${busy ? "disabled" : ""}>
        <span>${escape(label)}</span>${detail ? `<small>${escape(detail)}</small>` : ""}
      </button></li>`).join("")}</ul>` : ""}
  </aside>`;
}

function characterRecoveryPanel(recovery, stranded, withdraw, status, busy, hub) {
  const returnButton = withdraw ? button("Return to the tavern","home","recovery-return",
    `data-id="${escape(withdraw.id)}"${busy ? " disabled" : ""}`) : "";
  if (stranded) return `<aside class="game-defeated" aria-labelledby="downed-title"><div class="game-defeated-card">
    <h2 id="downed-title">${escape(stranded.name)} is down</h2>
    <p>${hub ? "Tavern staff can tend to your wounds." : stranded.stable ? "You’re stable. Take time to recover before moving." : "Roll a death save to find out whether you stabilize."}</p>
    ${status ? `<p role="status">${escape(status)}</p>` : ""}
    <div class="game-defeated-actions">
      <button type="button" class="game-button" data-play="recover-stranded" data-id="${escape(stranded.id)}" ${busy ? "disabled" : ""}>${hub ? "Get help from the staff" : stranded.stable ? "Wait to recover" : "Roll death save"}</button>
      ${returnButton}
    </div>
  </div></aside>`;
  if (!recovery || recovery.dismissed) return (returnButton || recovery) ? `<div class="game-recovery-reopen play-action-row">
    ${returnButton}${recovery ? button("Replace fallen character",null,"show-recovery") : ""}
  </div>` : "";
  const {fallen,choices,wiped,draftedReplacement,freeResurrection}=recovery;
  return `<aside class="game-defeated" aria-labelledby="fallen-title"><div class="game-defeated-card">
    <h2 id="fallen-title">${escape(fallen.name)} died</h2>
    <p>${wiped ? "Your party can regroup at the tavern or rally at the adventure entrance." : "Your party can keep playing while you choose another character."}</p>
    ${status ? `<p role="status">${escape(status)}</p>` : ""}
    ${choices.length ? `<form id="character-recovery-form">
      <input id="recovery-fallen" type="hidden" value="${escape(fallen.id)}">
      <label for="recovery-character">Choose a saved character</label>
      <select id="recovery-character" required><option value="">Select a character</option>${choices.map(record=>`<option value="${escape(record.id)}" ${record.id===draftedReplacement ? "selected" : ""}>${escape(record.name)}</option>`).join("")}</select>
      <button type="submit" class="game-button game-defeated-retry" ${busy ? "disabled" : ""}>Rejoin party</button>
    </form>` : '<p>No available saved characters.</p>'}
    <div class="game-defeated-actions">
      ${freeResurrection ? `<button type="button" class="game-button game-defeated-retry" data-play="recovery-resurrect" data-id="${escape(fallen.id)}" ${busy ? "disabled" : ""}>Resurrect free</button>` : ""}
      <button type="button" class="game-button" data-play="recovery-create" data-id="${escape(fallen.id)}" ${busy ? "disabled" : ""}>Create a character</button>
      ${returnButton}
      <button type="button" class="game-button" data-play="continue-defeated">View the board</button>
    </div>
  </div></aside>`;
}

function sharedTurnPhase(battle, actor) {
  if (!actor || !battle.round) return "";
  if (battle.classReaction?.actor === actor.id) return "acting";
  if (battle.movement?.actor === actor.id) return "acting";
  if (battle.sharedEnded?.[actor.id]) return "done";
  if (canTakeTurn(battle, actor) && actorIsUp(actor)) return "ready";
  return "";
}

export function renderLootNotice(roll,busy=false) {
  if (roll.recipients) {
    const names=roll.recipients.map(({name,quantity})=>name+(roll.quantity>1 ? ` × ${quantity}` : '')).join(', ');
    return `<div class="game-loot-roll game-loot-awarded" role="status">${icon('check',18)}
      <p><strong>${escape(roll.name)}</strong><small>Received by ${escape(names)}</small></p>
    </div>`;
  }
  return `<div class="game-loot-roll" role="status">
    <p><strong>${escape(roll.name)}</strong>
      <small>${roll.mine ? "You’re in the roll" : "From " + escape(roll.source)} · ${escape(roll.claimants)}</small></p>
    ${roll.canPass ? `<button type="button" class="game-button" data-play="loot-pass" data-id="${escape(roll.id)}"${busy ? " disabled" : ""}>Pass</button>` : ""}
    ${roll.canJoin ? `<button type="button" class="game-button" data-play="loot-join" data-id="${escape(roll.id)}"${busy ? " disabled" : ""}>${icon("check",16)}<span>Me too</span></button>` : ""}
    <i class="game-loot-timer" aria-hidden="true" style="animation-duration:${roll.total}ms;animation-delay:-${roll.total - roll.left}ms"></i>
  </div>`;
}

/** Up, down and land, on the board beside whoever is flying. */
function flightControl({id, name, height, ceiling, up}, off) {
  const press = (play, label, title, face, disabled) => `<button type="button" class="game-button" data-play="altitude-${play}" data-id="${escape(id)}" aria-label="${label}" title="${title}"${disabled ? " disabled" : ""}>${face}</button>`;
  return `<div class="game-flight" role="group" aria-label="${escape(name)}'s flying height">
    ${press("up", "Fly up 5 feet", "Fly up 5 ft (R)", "<span aria-hidden=\"true\">▲</span> Up", off || !up)}
    <p role="status"><strong>${height ? height + " ft up" : "On ground"}</strong><small>${ceiling == null ? "open sky" : height && height + 5 > ceiling ? "at the ceiling" : "ceiling " + ceiling + " ft"}</small></p>
    ${press("down", "Fly down 5 feet", "Fly down 5 ft (F)", "<span aria-hidden=\"true\">▼</span> Down", off || !height)}
    ${height ? press("land", "Land", "Land", "Land", off) : ""}
  </div>`;
}

/** The PvP card: a challenge to answer, a bout under way, or its result. */
function renderBout(bout, busy) {
  const off = busy ? " disabled" : "";
  const press = (play, label, extra = "") => `<button type="button" class="game-button${extra}" data-play="${play}"${off}>${label}</button>`;
  if (bout.inBout && bout.over) return `<div class="game-delve-call game-bout-result" role="alertdialog" aria-label="Bout result">
    <p><strong>${bout.winner ? (bout.winner === 1 ? "Blue side" : "Red side") + " wins!" : "The bout is a draw"}</strong>
      <small>${bout.winner && bout.stakes?.[3 - bout.winner] ? (bout.winner === 1 ? "Blue" : "Red") + " takes " + (bout.winner === 1 ? "Red" : "Blue") + "’s " + bout.stakes[3 - bout.winner] + " gp on the way out. " : ""}Everyone goes back as they came in.</small></p>
    <div class="game-delve-call-actions">${bout.canLeave ? press("bout-return", "Return to " + escape(bout.back ?? "the room"), " game-truce-accept") : "<small>Waiting for the fighters to head back.</small>"}</div>
  </div>`;
  if (bout.inBout) return `<div class="game-bout" role="group" aria-label="PvP bout">
    <p><strong>${escape(bout.arena)}</strong><small>Blue ${bout.counts[1].up} of ${bout.counts[1].of} · Red ${bout.counts[2].up} of ${bout.counts[2].of} standing${bout.stakes?.[1] || bout.stakes?.[2] ? " · Bets: Blue " + bout.stakes[1] + " gp, Red " + bout.stakes[2] + " gp" : ""}</small></p>
    ${bout.canYield ? press("bout-yield", bout.armed ? "Really yield?" + (bout.forfeit ? " (lose " + bout.forfeit + " gp)" : "") : "Yield") : ""}
  </div>`;
  if (bout.mine) return `<div class="game-delve-call" role="region" aria-label="Your challenge">
    <p role="status"><strong>Challenge sent</strong><small>${escape(bout.bet)}</small><small>${bout.waiting ? "Waiting for " + escape(bout.waiting) + "." : "Starting…"}</small></p>
    <div class="game-delve-call-actions">${press("bout-decline", "Call it off")}</div>
  </div>`;
  return `<div class="game-delve-call" role="alertdialog" aria-label="PvP challenge">
    <p><strong>${escape(bout.challenger)} calls a PvP bout</strong>
      <small>${escape(bout.arena)} · Blue: ${escape(bout.blue)} · Red: ${escape(bout.red)}</small><small>${escape(bout.bet)}</small></p>
    ${bout.rows}
    <div class="game-delve-call-actions">${bout.accepted ? "<small>Waiting for the others.</small>" : bout.changed ? press("bout-counter", "Send back with this bet", " game-truce-accept") : press("bout-accept", "Accept", ` game-truce-accept" data-id="${escape(bout.id)}`)}
      ${press("bout-decline", bout.accepted ? "Back out" : "Decline")}</div>
  </div>`;
}

export function gameScreen({
  map, battle, roomName, saveStatus, selected, party, category, actions, tacticalTools, status,
  logOpen, logHistory=battle.log, eventLogMode="compact", eventLogPlacement="separate", toolsOpen, showTools=true, storyOpen, storyContent, rescueAvailable, hubActions=[], canAct, controllers, controller,hotbar,resourceControls,
  destination, adventureName, hasToken, canEmote=false, tableOpen, tableContent, shared, partyOpen=false,partyContent='',restOpen=false,restContent='',resumeCamp=null,chatOpen=false, visibleInitiative, players = [],busy=false,actionPanelOpen=false,nearbyActions=0,hubActionsOpen=false,
  defeated=false, recovery=null, stranded=null, withdraw=null, pvpLeave=false, flee=null, truceVoted=false, truce=null, turnAlerts=false, lootRolls=[], darkness=null, stuck=null, fixture=null, quest=null, delveCall=null, delveExit=null, boons=null, boss=null, monsterSprites=null, dungeonView=null, firstPerson=null, uiSkin=null,
  compact=false, actionsSheetOpen=true, aiming=false, aimMessage="", tavernConversation=null, parleyContent="", endingTurn=null,
  bout=null, boutContent="",
  flight=null, dmPanel="", dmTurns="", manualDice=false, yourTurn=false, yourReadyIds=[], shopOpen=false, shopContent="", lockerContent="", chronicle="", levelReady=[], travel=null, canPause=false, vale=false, worldMap=false,
}) {
  const paused = Boolean(battle.pausedAt);
  const active = battle.round > 0;
  const storyActions = tavernConversation ? [] : hubActions;
  const turn = currentActor(battle);
  const movers = movementGroup(battle);
  const readyMine = new Set(yourReadyIds);
  const reacting=Boolean(battle.classReaction);
  const actingActor = battle.classReaction
    ? battle.actors.find((entry) => entry.id === battle.classReaction.actor)
    : battle.movement
      ? battle.actors.find((entry) => entry.id === battle.movement.actor)
      : null;
  const selectedActor = battle.actors.find(actor=>actor.id===selected?.id);
  const sneaking = selectedActor?.side === 'party' ? hideDistanceLeft(selectedActor) : null;
  const selectedPhase = sharedTurnPhase(battle, selectedActor);
  const selectedCanTakeTurn = canTakeTurn(battle,selectedActor);
  const endingSelectedTurn = Boolean(selectedActor && endingTurn === selectedActor.id);
  const movingEarly = active && selected && !selectedCanTakeTurn && !reacting && !yourTurn && selectedPhase !== "acting";
  // A monster the viewer is running themselves gets the same controls as a character.
  const enemyTurn = active && selected?.side === "hostile" && dmTurns !== "mine";
  const phaseLabel = paused ? "Paused" : !active ? "Exploring"
    : yourTurn ? `Your turn · Round ${battle.round}`
    : (battle.combatKind === "pvp" ? "PvP · Round " : "Combat · Round ") + battle.round;
  const turnLabel = reacting ? `Acting · ${actingActor?.name ?? "Reaction"}`
    : selectedPhase === "acting" ? `Acting · ${selected?.name ?? "Move"}`
    : selectedPhase === "done" ? "Done"
    : enemyTurn ? dmTurns ? "The DM’s turn" : "Enemy turn · game controlled"
    : selectedPhase === "ready" || yourTurn ? (sharedTurnGroup(battle).length > 1 ? "Ready · shared" : "Ready")
    : movingEarly ? "Waiting for next turn"
    : active ? (sharedTurnGroup(battle).length > 1 ? "Shared turn" : "Current turn")
    : "Selected character";
  const online = players.filter((player) => player.online).length;
  const remaining = selected && active ? moveLeft(battle,selected) : 0;
  const total = selected && active ? movementBudget(battle,selected) : 0;
  const parties = ensureParties(battle);
  const multiParty = parties.length > 1;
  const toolsVisible = showTools && toolsOpen;
  const selectedOwner = selected && controllers ? controllers[selected.id] : undefined;
  const selectedMine = Boolean(selected && controller && selectedOwner === controller);
  const selectedClaimable = Boolean(shared && isPlayerCharacter(selected) && !selected.dead && controllers && !selected.summonOwnTurn && !isSpectralSummon(selected) && (!selectedOwner || selectedMine));
  const menuActions = [
    button(shared ? "Session" : "Multiplayer","users","game-table",`aria-pressed="${tableOpen}"${shared ?
      ` data-online="${online}" aria-label="Session" aria-description="${online} ${online === 1 ? "player" : "players"} online"` : ""}`),
    // Sides and rests are fixed while a bout is on.
    battle.boutId ? "" : button("Party","users","game-party",`aria-pressed="${partyOpen}"`),
    battle.boutId ? "" : button("Rest","heart","game-rest",`aria-expanded="${restOpen}"`),
    button("Story","book","game-story",`aria-pressed="${storyOpen}"`),
    button("Field Journal","book","field-journal",'title="Creatures met, fish caught, pets and records"'),
    delveExit ? button(delveExit.label,"home","delve-exit",busy ? "disabled" : "") : "",
    delveExit?.deeper ? button("Go deeper","move","delve-deeper",(busy ? "disabled " : "") + `title="${escape(delveExit.deeper.rest)}"`) : "",
    eventLogPlacement === "chat" ? "" : button("Activity log","book","game-log",`aria-pressed="${logOpen}"`),
    showTools ? button("Tools","map","game-tools",`aria-pressed="${toolsOpen}"`) : "",
    dungeonView === null ? "" : button(dungeonView ? "Switch to 2D" : "Switch to 2.5D","map","dungeon-view"),
    firstPerson === null ? "" : button(firstPerson ? "Switch to map view" : "Switch to first person","eye","first-person",'title="Shortcut: V"'),
    uiSkin === null ? "" : button(uiSkin === "carved" ? "Switch to plain look" : "Switch to carved look","sparkles","ui-skin",'title="A trial skin for the hotbar, buttons and cards, on your screen only"'),
    button("Keyboard shortcuts","hand","keybinds",'title="Set your own keys for moves and attacks"'),
    button(manualDice ? "Dice: I type my rolls" : "Dice: rolled by the game","sparkles","manual-dice",`aria-pressed="${manualDice}" title="Roll real dice and type the numbers, on your screen only"`),
    button("Hide UI for a picture","eye","hide-ui",'title="Just the board. Escape or H brings it back"'),
    // Only the tile board stands monsters up, so only there is there a choice to make.
    monsterSprites === null ? "" : button(monsterSprites ? "Monsters: sprites" : "Monsters: tokens","eye","monster-style",`aria-pressed="${monsterSprites}" title="How monsters look on your screen"`),
    shared ? button(turnAlerts ? "Turn alerts on" : "Turn alerts off","flag","turn-alerts",`aria-pressed="${turnAlerts}" title="Get a silent notification when it is your turn and this tab is in the background"`) : "",
  ].filter(Boolean).join("");
  const chatLabel = eventLogPlacement === "chat" ? "Chat & log" : "Chat";
  return `<section class="game-screen ${active ? "game-combat" : ""}${defeated ? " game-defeated-active" : ""}${compact ? " game-compact" : ""}${actionsSheetOpen ? " game-actions-open" : ""}${aiming ? " game-aiming" : ""}${chatOpen || logOpen && (!compact || eventLogMode === "expanded") ? " game-social-open" : ""}${paused ? " game-paused" : ""}" aria-label="Wayfarer game">
    <header class="game-top">
      <div class="game-location">
        <a href="#play" class="game-button game-exit" aria-label="${shared ? "Rooms" : "Setup"}">${icon("home",16)}<span>${shared ? "Rooms" : "Setup"}</span></a>
        <span class="game-top-divider"></span>
        <div><h1>${escape(roomName || map.title)}</h1>${roomName || adventureName ? `<p>${escape(roomName ? map.title : adventureName)}</p>` : ""}</div>
      </div>
      <div class="game-top-right">
        ${shared ? `<span class="game-save-status" role="status">${escape(saveStatus || 'Saved')}</span>` : ''}
        ${manualDice ? '<button type="button" class="game-button game-typing-rolls" data-play="manual-dice" title="Let the game roll the dice again">Typing rolls ✕</button>' : ''}
        <span class="game-phase${yourTurn && !paused ? " is-your-turn" : ""}" aria-live="polite"><i></i>${escape(phaseLabel)}</span>
        ${canPause ? `<button type="button" class="game-button game-pause-toggle" data-play="game-pause" aria-label="${paused ? "Resume game" : "Pause game"}" title="${paused ? "Resume game" : "Pause game"}"><span aria-hidden="true">${paused ? "▶" : "Ⅱ"}</span><span class="game-button-label">${paused ? "Resume" : "Pause"}</span></button>` : ""}
        ${shared ? `<div class="game-voice-slot"></div>` : ""}
        ${worldMap ? button("Map","map","world-map",'id="game-world-map" title="The world map"') : ""}
        ${vale ? button("Journal","book","vale-journal",'id="game-vale-journal" title="The field journal of Glasswater Vale"') : ""}
        ${button(chatLabel,"chat","game-chat",`id="game-chat-toggle" aria-pressed="${chatOpen}" title="${escape(chatLabel)}"`)}
        <details class="game-top-menu">
          <summary class="game-button" id="game-menu-toggle"><span class="game-button-label">Menu</span>${icon("down",15)}</summary>
          <div class="game-top-menu-panel">
            <div class="game-menu-actions">${menuActions}</div>
            ${diceStyleControls()}
            <details class="game-audio">
              <summary class="game-button"><span class="game-button-label">Game audio</span>${icon("down",15)}</summary>
              ${audioControls()}
            </details>
          </div>
        </details>
      </div>
    </header>
    <div class="game-middle">
      <aside class="game-party" aria-label="Party">
        <h2>${multiParty ? "Parties" : "Party"}</h2>
        <div class="game-roster">${portraits(party,selected,active,controllers,controller,players,movers,parties,new Set(levelReady),travel,Boolean(battle.boutId))}</div>${battle.boutId ? "" : '<button type="button" class="game-party-add game-button" data-play="game-party" aria-label="Add characters to party">+ Add</button>'}
      </aside>
      <div class="game-stage">
        ${shared ? `<div class="game-voice-channel-slot"></div>` : ""}
        ${active ? `<div class="game-initiative" aria-label="Initiative order">${battle.order.filter((id) => !visibleInitiative || visibleInitiative.has(id)).map((id) => {
          const actor = battle.actors.find((entry) => entry.id === id);
          // Slain foes are left out, as are coffins and anvils, which never take a turn.
          if (!listedInOrder(actor)) return "";
          const yours = readyMine.has(actor.id);
          const phase = sharedTurnPhase(battle, actor);
          const phaseMark = phase === "ready" ? " · Ready" : phase === "acting" ? " · Acting" : phase === "done" ? " · Done" : "";
          const reactionMark = battle.classReaction?.actor === actor.id ? " · reaction pending" : "";
          return `<span class="game-turn ${actor.id === turn?.id ? "game-turn-current" : movers.includes(actor) ? "game-turn-shared" : ""}${yours ? " game-turn-yours" : ""}${phase ? ` game-turn-${phase}` : ""} ${actor.side === "hostile" ? "game-turn-hostile" : ""}"
            title="${escape(actor.name)}${yours ? " · your turn" : ""}${phaseMark}${reactionMark}" data-turn-phase="${phase || "idle"}"><span class="game-turn-portrait" aria-hidden="true">
              <span data-token-initial>${escape(actor.marker ?? actor.name.charAt(0))}</span>
              <canvas data-creature-portrait="${escape(actor.id)}" hidden></canvas>
            </span><small>${actor.initiativeRoll}</small></span>`;
        }).join("")}</div>` : ""}
        ${mapViewport(map,true)}
        <div class="combat-cues" aria-live="polite" aria-atomic="true"></div>
        ${flight ? flightControl(flight, busy || paused) : ""}
        <div class="game-board-meta">
          <div><div class="tactical-readout" hidden></div>
            <div class="tactical-controls">
              <button type="button" class="button outline small" data-play="tactical-inspect" hidden>Inspect</button>
              <button type="button" class="button primary small" data-play="tactical-confirm" hidden>Confirm</button>
            </div>
            <div class="tactical-ping-menu" role="group" aria-label="Tactical ping" hidden>
              <button type="button" class="button outline small" data-play="tactical-ping" data-kind="move">Move here</button>
              <button type="button" class="button outline small" data-play="tactical-ping" data-kind="target">Focus target</button>
              <button type="button" class="button outline small" data-play="tactical-ping" data-kind="alert">Danger / Wait</button>
              <button type="button" class="button outline small" data-play="tactical-ping-cancel">Cancel</button>
            </div>
            <p id="game-move-preview" class="game-move-preview">${escape(canAct && destination || '')}</p><p id="game-map-status" role="status">${escape(status)}</p>${mapHint()}
            ${canEmote ? '<button type="button" class="game-button emote-button" data-play="emote-toggle" aria-haspopup="true" aria-expanded="false" title="Show an emote over your character">Emote</button>' : ''}</div>
          ${mapControls(hasToken, `<button type="button" class="map-button" data-play="hide-ui" title="Hide the UI for a picture (H)" aria-label="Hide the UI for a picture" aria-keyshortcuts="H">${icon("eye",16)}</button>`)}
        </div>
        ${storyOpen ? `<aside class="game-flyout story-flyout" aria-label="Story journal">${storyContent}</aside>` : ""}
        ${shopOpen ? `<aside class="game-flyout shop-flyout" aria-label="Shop">${shopContent}</aside>` : ""}
        ${lockerContent ? `<aside class="game-flyout shop-flyout locker-flyout" aria-label="Your chest">${lockerContent}</aside>` : ""}
        ${chronicle || ""}
        ${tavernConversation && !shopOpen ? tavernConversationPanel(tavernConversation,busy) : ""}
        ${parleyContent}
        ${restOpen ? `<aside class="game-flyout rest-flyout" aria-label="Party rest">${restContent}</aside>` : ""}
        ${toolsVisible ? `<aside class="game-flyout tools-flyout" aria-label="Table tools">${tacticalTools}</aside>` : ""}
        ${partyOpen ? `<aside class="game-flyout tools-flyout party-flyout" aria-label="Party management">${partyContent}</aside>` : ""}
        ${boutContent ? `<aside class="game-flyout tools-flyout party-flyout bout-flyout" aria-label="PvP bout">${boutContent}</aside>` : ""}
        ${tableOpen ? `<aside class="game-flyout tools-flyout session-panel" aria-label="Multiplayer">${tableContent}</aside>` : ""}
      </div>
      <div class="game-social-dock" aria-label="Messages and activity">
        <div class="game-activity-home" data-activity-placement="${eventLogPlacement}">${activityLog(logHistory,eventLogMode)}</div>
        <div class="game-chat-slot"></div>
      </div>
    </div>
    ${compact && aiming && aimMessage && !actionsSheetOpen ? `<div class="game-aim-banner" role="status" aria-live="polite">
      <p>${escape(aimMessage)}</p>
      <div class="game-aim-actions">
        <button type="button" class="game-button" data-play="actions-back" aria-label="Back to actions">${icon("plus",15)}<span>Actions</span></button>
        <button type="button" class="game-button" data-play="hotbar-cancel" aria-label="Cancel action">${icon("close",15)}<span>Cancel</span></button>
      </div>
    </div>` : ""}
    ${dmPanel}
    ${truce || lootRolls.length || darkness || stuck || fixture || quest || delveCall || boons || boss || bout || delveExit?.notice || delveExit?.deeper?.called ? `<div class="game-notices">
    ${bout ? renderBout(bout, busy) : ""}
    ${boss ? `<div class="game-boss${boss.finale ? " is-finale" : ""}" role="group" aria-label="${escape(boss.title)}">
      <p><strong>${escape(boss.name)}</strong><small>${escape(boss.title)}${boss.rallied ? " · rallied" : ""}</small></p>
      <div class="game-boss-track" role="progressbar" aria-label="${escape(boss.name)} hit points" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.ceil(boss.fraction*100)}"><i style="width:${(boss.fraction*100).toFixed(1)}%"></i></div>
      ${boss.hint ? `<p class="game-boss-hint">${escape(boss.hint)}</p>` : ""}
    </div>` : ""}
    ${boons ? `<div class="game-boons" role="region" aria-label="A boon on the stairs">
      <p><strong>${escape(boons.name)}, take one boon for this floor</strong>${boons.left ? `<small> · ${boons.left} more to choose after</small>` : ""}</p>
      <div class="game-boons-row">${boons.offers.map(offer=>`<button type="button" class="game-boon" data-play="delve-boon" data-actor="${escape(boons.actorId)}" data-id="${escape(offer.id)}"${busy ? " disabled" : ""}><i aria-hidden="true">${escape(offer.icon)}</i><strong>${escape(offer.name)}</strong><span>${escape(offer.text)}</span></button>`).join("")}</div>
    </div>` : ""}
    ${quest ? `<div class="game-quest" role="region" aria-label="${escape(quest.shards)}">
      <p role="status"><strong>${escape(quest.open ? quest.gate + ' is open' : quest.shards + ' ' + quest.have + ' of ' + quest.need)}</strong>
        <span class="game-quest-shards" aria-hidden="true">${Array.from({length:quest.need},(_,i)=>i<quest.have?'◆':'◇').join('')}</span></p>
      ${quest.fighting ? "" : `<div class="game-quest-leads">${quest.leads.map(lead=>`<button type="button" class="game-button" data-play="quest-look" data-id="${escape(lead.id)}" title="Look ${escape(lead.dir)}, about ${lead.ft} ft"><span>${escape(lead.name)}</span><small>${lead.ft} ft</small></button>`).join('')}<button type="button" class="game-button" data-play="quest-look" data-id="back" title="Look back at your character"><span>Back to me</span></button></div>`}
    </div>` : ""}
    ${delveExit?.deeper?.called ? `<div class="game-delve-call" role="region" aria-label="Delve floor vote">
      <p role="status"><strong>Go deeper?</strong><small>${escape(delveExit.deeper.rest)}</small>${delveExit.deeper.waiting ? `<small>Waiting for ${escape(delveExit.deeper.waiting)}.</small>` : ""}</p>
      ${!delveExit.deeper.voted || !delveExit.deeper.waiting ? button("Agree to go deeper","move","delve-deeper",busy ? "disabled" : "") : ""}
    </div>` : ""}
    ${delveExit?.notice ? `<div class="game-delve-call" role="region" aria-label="Delve return">
      <p role="status"><strong>${escape(delveExit.notice)}</strong>${delveExit.waiting ? `<small>Waiting for ${escape(delveExit.waiting)}.</small>` : ""}</p>
      <div class="game-delve-call-actions">
        ${delveExit.ended || !delveExit.voted || !delveExit.waiting ? button(delveExit.ended || !delveExit.waiting ? "Return to Driftwood" : "Agree to return", "home", "delve-exit", busy ? "disabled" : "") : ""}
        ${!delveExit.ended ? button("Keep delving", "close", "delve-exit-cancel", busy ? "disabled" : "") : ""}
      </div>
    </div>` : ""}
    ${delveCall ? `<div class="game-delve-call" role="alertdialog" aria-label="Delve ready check">
      <p><strong>Delve ${escape(delveCall.place)}?</strong>
        <small>${escape(delveCall.difficulty)} · ${escape(delveCall.partyLabel ?? ('level '+delveCall.level))}${delveCall.partySize>1 && delveCall.avgLevel!==delveCall.level ? ` (avg level ${delveCall.avgLevel}, party of ${delveCall.partySize})` : ''} · asked by ${escape(delveCall.by)}</small></p>
      ${delveReadyRoster(delveCall.people)}
      <div class="game-delve-call-actions">
        ${delveCall.canVote ? `<button type="button" class="game-button game-truce-accept" data-play="delve-vote" data-id="${delveCall.ready ? "delve-unready" : "delve-ready"}"${busy ? " disabled" : ""}>${icon(delveCall.ready ? "close" : "check",16)}<span>${delveCall.ready ? "Withdraw" : "Ready"}</span></button>`
          : `<small>${delveCall.people.some(person => person.state === "away") ? "Everyone must be back in the tavern." : "Claim a character to answer."}</small>`}
        <button type="button" class="game-button" data-play="delve-snooze" data-id="${escape(delveCall.key)}">Not now</button>
        <button type="button" class="game-button" data-play="delve-cancel"${busy ? " disabled" : ""}>Call it off</button>
      </div>
    </div>` : ""}
    ${fixture ? `<div class="game-darkness game-fixture" role="status">
      <p><strong>${escape(fixture.title)}</strong>
        <small>${escape(fixture.text)}</small>
        ${fixture.view ? '<small class="game-fixture-view"><span class="map-hint-mouse">Press <kbd>V</kbd> to see the view</span><span class="map-hint-touch">Tap the eye button to see the view</span></small>' : ''}</p>
      ${fixture.actions.map(action => `<button type="button" class="game-button game-darkness-light" data-play="fixture-use" data-id="${escape(action.id)}"${busy || action.disabled ? " disabled" : ""}><span>${escape(action.label)}</span></button>`).join("")}
      ${fixture.fixed ? "" : `<button type="button" class="game-button game-darkness-close" data-play="dismiss-fixture" data-id="${escape(fixture.seat)}" aria-label="Close">${icon("close",14)}</button>`}
    </div>` : ""}
    ${stuck ? `<div class="game-darkness game-stuck" role="status">
      <p><strong>${escape(stuck.name)}'s ${escape(stuck.weapon)} is ${stuck.held ? "stuck to" : "still on"} ${escape(stuck.bearer)}'s shield</strong>
        <small>${escape(stuck.hint)}</small></p>
      ${stuck.actions.map(action => `<button type="button" class="game-button game-darkness-light" data-play="hotbar-select" data-id="${action.id}"${busy || action.disabled ? " disabled" : ""}>${icon("hand",16)}<span>${action.label}</span></button>`).join("")}
    </div>` : ""}
    ${darkness ? `<div class="game-darkness" role="status">
      <p><strong>It's pitch dark for ${escape(darkness.name)}</strong>
        <small>${escape(darkness.hint)}</small></p>
      ${darkness.actions.map(action => `<button type="button" class="game-button game-darkness-light" data-play="manage-light" data-id="${action.id}"${busy || darkness.waiting ? " disabled" : ""}>${icon("flame",16)}<span>${action.label}</span></button>`).join("")}
      <button type="button" class="game-button game-darkness-close" data-play="dismiss-darkness" data-id="${escape(darkness.seat)}" aria-label="Hide darkness notice">${icon("close",14)}</button>
    </div>` : ""}
    ${lootRolls.map(roll=>renderLootNotice(roll,busy)).join("")}
    ${truce ? `<div class="game-truce" role="alertdialog" aria-label="Truce offered">
      <span class="game-truce-flag" aria-hidden="true">🏳</span>
      <p><strong>${escape(truce.offered)} ${truce.plural ? "offer" : "offers"} a truce</strong>
        <small>${truce.answer ? "The fight ends if everyone agrees." : "Waiting on " + escape(truce.waiting)}</small></p>
      ${truce.answer ? `<button type="button" class="game-button game-truce-accept" data-play="truce-accept"${busy ? " disabled" : ""}>${icon("check",16)}<span>Accept truce</span></button>
        <button type="button" class="game-button" data-play="truce-decline"${busy ? " disabled" : ""}>${icon("sword",16)}<span>Keep fighting</span></button>`
      : truce.withdraw ? `<button type="button" class="game-button" data-play="truce-decline"${busy ? " disabled" : ""}>${icon("close",16)}<span>Withdraw</span></button>` : ""}
    </div>` : ""}
    </div>` : ""}
    <footer class="game-hud" aria-busy="${busy}"${paused ? " inert" : ""}>
      <div class="game-hud-top">
        <div class="game-active">
          <span class="game-label${yourTurn || selectedPhase === "ready" ? " is-your-turn" : ""}${selectedPhase === "acting" ? " is-acting" : ""}${selectedPhase === "done" ? " is-done" : ""}" data-turn-phase="${selectedPhase || (active ? "idle" : "explore")}">${escape(turnLabel)}</span>
          <strong>${escape(selected?.name ?? "Choose a party member")}</strong>
          ${sneaking===null ? '' : `<span class="game-label" title="Distance before a fresh Hide check. Your current Hide also expires after one in-game minute.">Hidden · ${sneaking} ft left</span>`}
          ${(() => {
            const conc = selected ? concentrationRemaining(battle, selected) : null;
            if (!conc) return "";
            const left = conc.rounds > 0 ? ` · ${conc.rounds} round${conc.rounds === 1 ? "" : "s"} left` : " · expiring";
            return `<span class="game-label">Concentrating · ${escape(conc.name)}${left}</span>`;
          })()}
        </div>
        ${selectedClaimable ? `<button type="button" class="game-button game-claim-cta${selectedMine ? "" : " game-claim-cta-ready"}" data-play="claim-party" data-id="${escape(selected.id)}" aria-label="${selectedMine ? "Release" : "Claim"} ${escape(selected.name)}">${icon("users",16)}<span>${selectedMine ? "Release" : "Claim"}</span></button>` : ""}
        ${enemyTurn ? "" : `<div class="game-move" ${active ? 'aria-label="Movement budget"' : ""}>
          ${active ? `<span><strong>${remaining} ft</strong> left / ${total} ft</span>
          <progress value="${Math.min(Math.max(1,total), remaining)}" max="${Math.max(1,total)}" aria-label="Movement remaining"></progress>` :
            '<strong>Free movement</strong>'}
        </div>`}
        ${nearbyActions && !hubActionsOpen ? `<button type="button" class="game-button game-nearby" data-play="hub-actions-open" aria-label="Show nearby actions">${icon("flag",16)}<span>Nearby${nearbyActions > 1 ? " · " + nearbyActions : ""}</span></button>` : ""}
        ${resumeCamp && !restOpen && !shopOpen && !lockerContent ? button(resumeCamp.atCamp ? `${resumeCamp.remaining?'Resume':'Finish'} ${resumeCamp.long?'long':'short'} rest` : 'Interrupted rest','heart','game-rest', 'data-resume-rest') : ''}
        ${!enemyTurn && !movingEarly && (!compact || actionsSheetOpen) ? resourceControls : ''}
        ${compact && canAct && !battle.movement && !movingEarly && !reacting && selected?.hp>0 && !actionsSheetOpen && !shopOpen && !lockerContent && !restOpen
          ? `<button type="button" class="game-button game-actions-toggle" data-play="actions-open" aria-expanded="false">${icon("plus",16)}<span>Actions</span></button>` : ""}
        ${pvpLeave ? `<button class="game-button game-leave-combat" type="button" data-play="leave-combat" aria-label="${truceVoted ? 'Truce offered' : battle.boutId ? 'Offer a draw' : 'Leave combat'}" title="${battle.boutId ? 'The bout is drawn when every fighter agrees' : 'PvP ends when every player in the scrap agrees'}" ${busy || battle.movement || reacting ? "disabled" : ""}>${icon("users",17)}<span>${truceVoted ? "Truce offered…" : battle.boutId ? "Offer a draw" : "Leave combat"}</span></button>` : flee ? `<button class="game-button game-leave-combat${flee.blocked ? " game-leave-blocked" : ""}" type="button" data-play="leave-combat" aria-label="Leave combat" title="${escape(flee.blocked ?? 'Nothing can follow you: slip out of the fight')}" ${busy || battle.movement || reacting ? "disabled" : ""}>${icon("footprints",17)}<span>Leave combat</span></button>` : ""}
        ${selectedCanTakeTurn && !enemyTurn && !reacting ? `${canAct ? `<div class="game-turn-timer" data-turn-timer="${escape(selectedActor.id)}" role="timer" aria-label="Turn time remaining" title="Action or movement adds ${TURN_ACTION_MS/1000} seconds, up to ${TURN_START_MS/1000} seconds remaining" hidden>${icon('clock',15)}<span></span></div>` : ''}
          <button class="game-button game-end-turn" type="button" data-play="end" data-id="${escape(selectedActor.id)}" aria-label="${endingSelectedTurn ? 'Ending turn' : 'End turn for ' + escape(selectedActor.name)}" aria-keyshortcuts="Space" title="${needsDeathSave(battle,selectedActor) ? 'Roll the death save first' : 'End turn for ' + escape(selectedActor.name) + ' (Space)'}" ${battle.movement || !canAct || endingSelectedTurn || !canEndTurn(battle,selectedActor) ? "disabled" : ""}>${icon("check",17)}<span>${endingSelectedTurn ? 'Ending turn…' : 'End turn'}</span><kbd aria-hidden="true">Space</kbd></button>` : ""}
      </div>
      <div class="game-hud-body">
        ${canAct && !battle.movement && !movingEarly && !reacting && selected?.hp>0 && actionsSheetOpen ? `
          <div class="game-actions-sheet" aria-label="Character actions">
            ${compact ? `<header class="game-actions-sheet-head">
              <strong>${escape(selected?.name ?? "Actions")}</strong>
              <button type="button" class="game-button" data-play="actions-close" aria-label="Close actions">${icon("close",15)}<span>Close</span></button>
            </header>` : ""}
            ${hotbar}
          </div>` : ""}
        <div class="game-action-content"${actionPanelOpen && (rescueAvailable || storyActions.length || actions?.trim?.()) ? ' role="region" aria-label="Selected action controls"' : ' hidden'}>
          ${rescueAvailable || storyActions.length ? `<div class="hub-action-stack">
            <div class="hub-action-heading"><span>Nearby</span><button type="button" class="hub-action-dismiss" data-play="hub-actions-hide" aria-label="Hide nearby actions" title="Hide nearby actions">${icon("close",14)}</button></div>
          ${
            (rescueAvailable ? button("Free Sildar","users","rescue-sildar") : "") +
            storyActions.map((entry) => button(entry.label, "flag", "hub-action", `data-id="${escape(entry.id)}"${busy ? ' disabled' : ''}`)).join("")
          }</div>` : ""}
          ${actions}
        </div>
      </div>
    </footer>
    ${characterRecoveryPanel(recovery,stranded,withdraw,status,busy,map.module==="YPHub")}
    ${defeated ? `<div class="game-defeated" role="dialog" aria-modal="true" aria-labelledby="game-defeated-title">
      <div class="game-defeated-card">
        <h2 id="game-defeated-title">Defeated</h2>
        <p>The party can no longer continue.</p>
        <div class="game-defeated-actions">
          <button type="button" class="game-button game-defeated-retry" data-play="try-again">Try again</button>
          <button type="button" class="game-button" data-play="continue-defeated">Continue</button>
        </div>
      </div>
    </div>` : ""}
  </section>`;
}

function syncCompleteLog(liveOl, nextOl) {
  const liveKeys = [...liveOl.children].map((li) => li.textContent);
  const nextKeys = [...nextOl.children].map((li) => li.textContent);
  if (liveKeys.length === nextKeys.length && liveKeys.every((key, i) => key === nextKeys[i])) return;

  let removed = -1;
  for (let drop = 0; drop <= liveKeys.length; drop++) {
    const kept = liveKeys.length - drop;
    if (kept > nextKeys.length) continue;
    if (liveKeys.slice(drop).every((key, i) => key === nextKeys[i])) {
      removed = drop;
      break;
    }
  }
  if (removed < 0) {
    liveOl.replaceChildren(...[...nextOl.children].map((li) => li.cloneNode(true)));
    return;
  }
  for (let i = 0; i < removed; i++) liveOl.firstElementChild?.remove();
  for (let i = liveOl.childElementCount; i < nextKeys.length; i++) {
    liveOl.append(nextOl.children[i].cloneNode(true));
  }
}

function patchActivityHome(liveHome, nextHome) {
  if (liveHome.dataset.activityPlacement !== nextHome.dataset.activityPlacement) {
    liveHome.dataset.activityPlacement = nextHome.dataset.activityPlacement;
  }
  const liveSlot = liveHome.querySelector(".game-event-slot");
  const nextSlot = nextHome.querySelector(".game-event-slot");
  if (!liveSlot || !nextSlot) {
    const liveLog = liveHome.querySelector(".game-live-log");
    liveHome.replaceChildren(...nextHome.childNodes);
    if (liveLog) {
      const slot = liveHome.querySelector(".game-live-log");
      if (slot) slot.replaceWith(liveLog);
    }
    return;
  }
  if (liveSlot.dataset.logMode !== nextSlot.dataset.logMode) {
    const liveLog = liveSlot.querySelector(".game-live-log");
    liveSlot.replaceWith(nextSlot);
    if (liveLog) {
      const slot = nextSlot.querySelector(".game-live-log");
      if (slot) slot.replaceWith(liveLog);
    }
    return;
  }

  const liveHeader = liveSlot.querySelector(".game-event-header");
  const nextHeader = nextSlot.querySelector(".game-event-header");
  if (liveHeader && nextHeader) liveHeader.replaceWith(nextHeader);

  const liveBody = liveSlot.querySelector(".game-event-body");
  const nextBody = nextSlot.querySelector(".game-event-body");
  if (!liveBody || !nextBody) return;
  liveBody.hidden = nextBody.hidden;
  liveBody.toggleAttribute("hidden", nextBody.hasAttribute("hidden"));

  const liveLog = liveBody.querySelector(".game-live-log");
  const nextLog = nextBody.querySelector(".game-live-log");
  if (liveLog && nextLog) {
    liveLog.hidden = nextLog.hidden;
    liveLog.toggleAttribute("hidden", nextLog.hasAttribute("hidden"));
  }

  const liveOl = liveBody.querySelector(".game-complete-log");
  const nextOl = nextBody.querySelector(".game-complete-log");
  if (liveOl && nextOl) {
    liveOl.hidden = nextOl.hidden;
    liveOl.toggleAttribute("hidden", nextOl.hasAttribute("hidden"));
    syncCompleteLog(liveOl, nextOl);
  }
}

function patchBoardMeta(liveMeta, nextMeta) {
  if (!liveMeta || !nextMeta) return false;
  const livePreview = liveMeta.querySelector("#game-move-preview");
  const nextPreview = nextMeta.querySelector("#game-move-preview");
  if (livePreview && nextPreview) livePreview.textContent = nextPreview.textContent;
  const liveStatus = liveMeta.querySelector("#game-map-status");
  const nextStatus = nextMeta.querySelector("#game-map-status");
  if (liveStatus && nextStatus) liveStatus.textContent = nextStatus.textContent;
  const liveHint = liveMeta.querySelector(".map-hint");
  const nextHint = nextMeta.querySelector(".map-hint");
  if (liveHint && nextHint && liveHint.outerHTML !== nextHint.outerHTML) liveHint.replaceWith(nextHint);
  // Claiming or releasing a character happens without a full redraw.
  const liveEmote = liveMeta.querySelector(".emote-button");
  const nextEmote = nextMeta.querySelector(".emote-button");
  if (!nextEmote) liveEmote?.remove();
  else if (!liveEmote) liveStatus?.parentElement.append(nextEmote);

  const liveControls = liveMeta.querySelector(".map-controls");
  const nextControls = nextMeta.querySelector(".map-controls");
  if (liveControls && nextControls) {
    for (const nextButton of nextControls.querySelectorAll("[data-camera]")) {
      const liveButton = liveControls.querySelector(`[data-camera="${nextButton.dataset.camera}"]`);
      if (liveButton) liveButton.disabled = nextButton.disabled;
    }
  } else if (nextControls && !liveControls) {
    liveMeta.append(nextControls);
  }
  return true;
}

/** Move `node` only when it is not already after `anchor`. Never call this on sticky hosts. */
function placeAfter(anchor, node) {
  if (!anchor || !node || node.previousElementSibling === anchor) return;
  anchor.after(node);
}

function patchStage(liveStage, nextStage) {
  const board = liveStage.querySelector(":scope > .board-frame");
  if (!board || !nextStage.querySelector(":scope > .board-frame")) return false;
  // Board and cue layer stay put — only neighbors are inserted/updated around them.
  const cues = liveStage.querySelector(":scope > .combat-cues");

  const nextVoice = nextStage.querySelector(":scope > .game-voice-channel-slot");
  const liveVoice = liveStage.querySelector(":scope > .game-voice-channel-slot");
  if (nextVoice && !liveVoice) board.before(nextVoice);
  else if (!nextVoice) liveVoice?.remove();

  const nextInit = nextStage.querySelector(":scope > .game-initiative");
  const liveInit = liveStage.querySelector(":scope > .game-initiative");
  if (nextInit && liveInit) liveInit.replaceWith(nextInit);
  else if (nextInit) board.before(nextInit);
  else liveInit?.remove();

  if (!cues) {
    const nextCues = nextStage.querySelector(":scope > .combat-cues");
    if (nextCues) board.after(nextCues);
  }

  const liveCues = liveStage.querySelector(":scope > .combat-cues");
  const liveMeta = liveStage.querySelector(":scope > .game-board-meta");
  const nextMeta = nextStage.querySelector(":scope > .game-board-meta");
  if (liveMeta && nextMeta) {
    patchBoardMeta(liveMeta, nextMeta);
    placeAfter(liveCues || board, liveMeta);
  } else if (nextMeta) {
    placeAfter(liveCues || board, nextMeta);
  }

  const liveFlight=liveStage.querySelector(':scope > .game-flight'), nextFlight=nextStage.querySelector(':scope > .game-flight');
  if (liveFlight && nextFlight) {
    // Keep the keyboard on the button it was on while the height changes under it.
    const focused=liveFlight.contains(document.activeElement) && document.activeElement.dataset.play;
    liveFlight.replaceWith(nextFlight);
    if (focused) nextFlight.querySelector(`[data-play="${focused}"]`)?.focus({preventScroll:true});
  } else if (nextFlight) placeAfter(liveStage.querySelector(':scope > .game-board-meta') || board, nextFlight);
  else liveFlight?.remove();

  const liveParley=liveStage.querySelector(':scope > .game-parley details');
  const nextParley=nextStage.querySelector(':scope > .game-parley details');
  if (liveParley && nextParley) nextParley.open=liveParley.open;
  const liveRest=liveStage.querySelector(':scope > .rest-flyout');
  const nextRest=nextStage.querySelector(':scope > .rest-flyout');
  const liveCamp=liveRest?.querySelector('[data-camp]'),nextCamp=nextRest?.querySelector('[data-camp]');
  if (liveCamp && nextCamp && liveCamp.dataset.camp===nextCamp.dataset.camp) {
    const liveRisk=liveCamp.querySelector('.rest-risk-details'),nextRisk=nextCamp.querySelector('.rest-risk-details');
    if (liveRisk && nextRisk) nextRisk.open=liveRisk.open;
  }
  const restComparable = node => {
    if (!node) return node;
    const copy = node.cloneNode(true);
    copy.removeAttribute("style");
    copy.removeAttribute("data-floating-panel");
    for (const control of copy.querySelectorAll("[data-panel-move],[data-panel-reset],[data-panel-resize]")) control.remove();
    return copy;
  };
  const keepRest=liveRest && nextRest && restComparable(liveRest).isEqualNode(restComparable(nextRest));
  if (keepRest) nextRest.remove();
  // Storing one thing redraws the chest; the list stays where it was being read.
  const lockerScroll=liveStage.querySelector(':scope > .locker-flyout')?.scrollTop;
  for (const flyout of liveStage.querySelectorAll(":scope > .game-flyout, :scope > .tavern-conversation, :scope > .game-parley, :scope > .session-chronicle")) {
    if (keepRest && flyout===liveRest) continue;
    flyout.remove();
  }
  for (const flyout of [...nextStage.querySelectorAll(":scope > .game-flyout, :scope > .tavern-conversation, :scope > .game-parley, :scope > .session-chronicle")]) {
    liveStage.append(flyout);
  }
  const lockerFlyout=liveStage.querySelector(':scope > .locker-flyout');
  if (lockerFlyout && lockerScroll) lockerFlyout.scrollTop=lockerScroll;
  return true;
}

function patchDock(liveDock, nextDock) {
  liveDock.className = nextDock.className;
  const chatSlot = liveDock.querySelector(".game-chat-slot");
  const liveHome = liveDock.querySelector(".game-activity-home");
  const nextHome = nextDock.querySelector(".game-activity-home");
  if (liveHome && nextHome) {
    patchActivityHome(liveHome, nextHome);
    // Keep the chat slot still — move the activity home if order drifted.
    if (chatSlot && liveHome.nextElementSibling !== chatSlot) chatSlot.before(liveHome);
  } else if (nextHome) {
    if (chatSlot) chatSlot.before(nextHome);
    else liveDock.prepend(nextHome);
  } else {
    liveHome?.remove();
  }
  if (!chatSlot) {
    const nextChat = nextDock.querySelector(".game-chat-slot");
    if (nextChat) liveDock.append(nextChat);
  }
}

export function patchGameScreen(element, source) {
  const live = element.querySelector(".game-screen");
  const next = source.querySelector(".game-screen");
  if (!live || !next) return false;
  const liveTop = live.querySelector(".game-top");
  const nextTop = next.querySelector(".game-top");
  const liveMiddle = live.querySelector(".game-middle");
  const nextMiddle = next.querySelector(".game-middle");
  if (!liveTop || !nextTop || !liveMiddle || !nextMiddle) return false;
  live.className = next.className;

  // Keep the mounted voice button and native disclosures connected during updates.
  const liveLocation = liveTop.querySelector(".game-location");
  const nextLocation = nextTop.querySelector(".game-location");
  if (liveLocation && nextLocation) liveLocation.replaceWith(nextLocation);

  const liveRight = liveTop.querySelector(".game-top-right");
  const nextRight = nextTop.querySelector(".game-top-right");
  if (liveRight && nextRight) {
    const liveSave = liveRight.querySelector(".game-save-status");
    const nextSave = nextRight.querySelector(".game-save-status");
    if (liveSave && nextSave) liveSave.textContent = nextSave.textContent;
    else if (nextSave && !liveSave) liveRight.prepend(nextSave);
    else if (!nextSave) liveSave?.remove();

    const liveTyping = liveRight.querySelector(".game-typing-rolls"), nextTyping = nextRight.querySelector(".game-typing-rolls");
    if (nextTyping && !liveTyping) liveRight.prepend(nextTyping);
    else if (!nextTyping) liveTyping?.remove();

    const livePhase = liveRight.querySelector(".game-phase");
    const nextPhase = nextRight.querySelector(".game-phase");
    if (livePhase && nextPhase) {
      livePhase.className = nextPhase.className;
      livePhase.innerHTML = nextPhase.innerHTML;
    } else if (nextPhase && !livePhase) {
      const anchor = liveRight.querySelector(".game-save-status");
      if (anchor) anchor.after(nextPhase);
      else liveRight.prepend(nextPhase);
    } else if (!nextPhase) livePhase?.remove();

    const voiceSlot = liveRight.querySelector(".game-voice-slot");
    const nextVoiceSlot = nextRight.querySelector(".game-voice-slot");
    const liveChat = liveRight.querySelector("#game-chat-toggle");
    const nextChat = nextRight.querySelector("#game-chat-toggle");
    const livePause = liveRight.querySelector(".game-pause-toggle");
    const nextPause = nextRight.querySelector(".game-pause-toggle");
    if (nextPause && livePause && livePause.outerHTML !== nextPause.outerHTML) livePause.replaceWith(nextPause);
    else if (nextPause && !livePause) liveRight.querySelector(".game-phase")?.after(nextPause);
    else if (!nextPause) livePause?.remove();
    if (nextVoiceSlot && !voiceSlot) liveChat.before(nextVoiceSlot);
    else if (!nextVoiceSlot) voiceSlot?.remove();
    if (liveChat.outerHTML !== nextChat.outerHTML) liveChat.replaceWith(nextChat);
    const liveMap = liveRight.querySelector("#game-world-map"), nextMap = nextRight.querySelector("#game-world-map");
    if (nextMap && !liveMap) (liveRight.querySelector("#game-vale-journal") ?? liveRight.querySelector("#game-chat-toggle")).before(nextMap);
    else if (!nextMap) liveMap?.remove();
    const liveJournal = liveRight.querySelector("#game-vale-journal"), nextJournal = nextRight.querySelector("#game-vale-journal");
    if (nextJournal && !liveJournal) liveRight.querySelector("#game-chat-toggle").before(nextJournal);
    else if (!nextJournal) liveJournal?.remove();

    const menuActions = liveRight.querySelector(".game-menu-actions");
    const nextActions = nextRight.querySelector(".game-menu-actions");
    if (menuActions.innerHTML !== nextActions.innerHTML) {
      const focusedAction = menuActions.contains(document.activeElement) && document.activeElement.dataset.play;
      menuActions.replaceWith(nextActions);
      if (focusedAction) {
        const target = nextActions.querySelector(`[data-play="${CSS.escape(focusedAction)}"]`) ?? liveRight.querySelector("#game-menu-toggle");
        target.focus({preventScroll:true});
      }
    }
  }

  const liveParty = liveMiddle.querySelector(".game-party");
  const nextParty = nextMiddle.querySelector(".game-party");
  if (liveParty && nextParty) {
    liveParty.className = nextParty.className;
    liveParty.replaceChildren(...nextParty.childNodes);
  }

  const liveStage = liveMiddle.querySelector(".game-stage");
  const nextStage = nextMiddle.querySelector(".game-stage");
  if (!liveStage || !nextStage || !patchStage(liveStage, nextStage)) return false;

  const liveDock = liveMiddle.querySelector(".game-social-dock");
  const nextDock = nextMiddle.querySelector(".game-social-dock");
  if (liveDock && nextDock) patchDock(liveDock, nextDock);

  // HUD, aim banner, recovery, and defeated panels are stateless markup.
  for (const child of [...live.children]) {
    if (child !== liveTop && child !== liveMiddle) child.remove();
  }
  for (const child of [...next.children]) {
    if (!child.matches(".game-top, .game-middle")) live.append(child);
  }
  return true;
}
