// A roll held for the DM: what came up, who can react to it, and the DM's say before the game goes on. The card
// sits over the top of the board without covering it, so the DM can look around for as long as they like.
const add = (parent, tag, className, text) => {
  const node = parent.appendChild(document.createElement(tag));
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const die = faces => 1 + Math.floor(Math.random() * faces);
const signed = value => value < 0 ? '− ' + -value : '+ ' + value;
const sum = (hold, values) => hold.dice.reduce((total, entry, index) => total + (entry.sign ?? 1) * values[index], hold.flat);

/** A held roll as it came up, before the DM has touched it. */
export const asRolled = hold => hold.kind === 'd20' ? {mode: hold.mode, dice: [...hold.dice]} :
  {total: hold.total, values: hold.dice.map(entry => entry.value)};

/** What a held d20 comes to under `mode`. `bonus` is what reactions add to the target's AC. */
export function heldD20({dice, modifier = 0, against, label}, mode, bonus = 0) {
  const kept = mode === 'advantage' ? Math.max(...dice) : mode === 'disadvantage' ? Math.min(...dice) : dice[0];
  const total = kept + modifier, attack = against?.ac != null, ac = attack ? against.ac + bonus : undefined;
  const outcome = attack ? kept === 20 ? 'Critical hit' : kept === 1 || total < ac ? 'Miss' : 'Hit' :
    against?.dc != null ? total >= against.dc ? 'Saves' : 'Fails' :
    kept === 20 ? 'Natural 20' : kept === 1 ? 'Natural 1' : '';
  return {kept, total, outcome, versus: attack ? against.name + ' · AC ' + against.ac + (bonus ? ' + ' + bonus : '') :
    against?.dc != null ? 'DC ' + against.dc : label};
}

/**
 * Show a held roll. The DM gets the buttons; everyone else sees the number and that the DM has it. Anyone with a
 * character who can react gets those buttons too. `answer` resolves to the DM's ruling, with `skip` to stop no more
 * this action, or `{cancel: true}`.
 */
export function rollCard(hold, {dm = false, now = asRolled(hold), onChange, onReact, onGiveUp} = {}) {
  const card = add(document.body, 'div', 'dm-roll');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', dm ? 'Your say on this roll' : 'The DM has this roll');
  // Nothing pressed here is meant for the board behind it.
  card.addEventListener('keydown', event => event.stopPropagation());
  let settle;
  const answer = new Promise(resolve => { settle = resolve; });
  const done = value => { card.remove(); settle(value); };
  const button = (parent, text, press, className) => {
    const node = add(parent, 'button', className, text);
    node.type = 'button';
    node.addEventListener('click', press);
    return node;
  };
  const plain = /^[\dd+\- ]+$/.test(hold.label) || hold.label === 'Attack roll';
  add(card, 'p', 'dm-roll-who', [hold.who, hold.action && hold.action !== hold.label ? hold.action : '',
    plain ? '' : hold.label.replace(hold.who + ' · ', '')].filter(Boolean).join(' · ') || 'Roll');
  const big = add(card, 'p', 'dm-roll-total'), detail = add(card, 'p', 'dm-roll-detail');
  const reactions = add(card, 'div', 'dm-roll-reactions');
  // `bonus` is from reactions picked or armed; `own` is whether the viewer's character is the one being hit.
  let bonus = 0, own = false, waiting = [], field, press = () => {};
  const paint = () => {
    if (hold.kind === 'd20') {
      const result = heldD20({...hold, dice: now.dice}, now.mode, bonus);
      big.textContent = result.total;
      // Players are not told what a monster's armour or a save's difficulty is.
      detail.textContent = dm
        ? 'd20 ' + (now.mode === 'normal' ? now.dice[0] : now.dice.join(' and ') + ', keeping ' + result.kept) + (hold.modifier ? ' ' + signed(hold.modifier) : '') +
          (hold.against ? ' · ' + result.versus + ' · ' + result.outcome : result.outcome ? ' · ' + result.outcome : '')
        : own && hold.against?.ac != null ? result.versus + ' · ' + result.outcome : '';
    } else {
      big.textContent = now.total;
      detail.textContent = dm ? (now.total === hold.total ? hold.breakdown : 'Rolled ' + hold.total + ': ' + hold.breakdown) : '';
    }
  };
  const change = next => { now = next; press(); paint(); onChange?.(now); };
  let next;
  if (!dm) {
    add(card, 'p', 'dm-roll-wait', 'The DM is looking at this roll…');
    if (onGiveUp) button(card, 'Go on without the DM', onGiveUp, 'dm-roll-quiet');
  } else {
    const choices = add(card, 'div', 'dm-roll-row');
    if (hold.kind === 'd20') {
      const modes = [['disadvantage', 'Disadvantage'], ['normal', 'Straight'], ['advantage', 'Advantage']]
        .map(([mode, text]) => [mode, button(choices, text, () => { if (mode !== now.mode) change({...now, mode}); })]);
      press = () => { for (const [mode, node] of modes) node.setAttribute('aria-pressed', String(mode === now.mode)); };
      button(choices, 'Roll again', () => change({...now, dice: [die(20), die(20)]}));
    } else {
      field = add(add(choices, 'label', '', 'Make it '), 'input');
      Object.assign(field, {type: 'number', min: 0, max: 9999, step: 1, value: now.total, inputMode: 'numeric'});
      const whole = value => Math.min(9999, Math.max(0, Math.round(value) || 0));
      // A number chosen by hand has no dice of its own.
      const set = total => change({total: whole(total)});
      field.addEventListener('change', () => { if (field.value !== '') set(Number(field.value)); });
      button(choices, 'Half', () => set(Math.floor(now.total / 2)));
      button(choices, 'Double', () => set(now.total * 2));
      button(choices, 'Roll again', () => { const values = hold.dice.map(entry => die(entry.faces)); change({total: Math.max(0, sum(hold, values)), values}); });
      press = () => { field.value = now.total; };
    }
    const ruling = () => {
      if (field && field.value !== '' && Number(field.value) !== now.total) change({total: Math.min(9999, Math.max(0, Math.round(Number(field.value)) || 0))});
      return now;
    };
    next = button(card, 'Next', () => done({...ruling()}), 'dm-roll-next');
    const others = add(card, 'div', 'dm-roll-row');
    button(others, 'Don’t stop again this action', () => done({...ruling(), skip: true}), 'dm-roll-quiet');
    button(others, 'Cancel action', () => done({cancel: true}), 'dm-roll-quiet');
  }
  press();
  paint();
  next?.focus({preventScroll: true});
  let drawn = '';
  return {
    answer,
    close: () => done(null),
    /** A paused game takes no say on a roll: the card stays up, untouchable, until play resumes. */
    paused(on) { if (card.inert !== on) { card.inert = on; card.toggleAttribute('data-paused', on); } },
    setNow(value) { now = value; press(); paint(); },
    /** `mine`: offers for this viewer. `others`: lines about everyone else's. */
    react({mine = [], others = [], ac = 0, target = false} = {}) {
      bonus = ac;
      own = target;
      paint();
      const state = JSON.stringify([mine, others]);
      if (state === drawn) return;
      drawn = state;
      reactions.replaceChildren();
      for (const who of [...new Set(mine.map(offer => offer.actor))]) {
        const row = add(reactions, 'div', 'dm-roll-row'), own = mine.filter(offer => offer.actor === who);
        add(row, 'strong', '', own[0].actorName + ':');
        for (const offer of own) {
          const node = button(row, offer.name, () => onReact?.({pick: offer}), 'dm-roll-react');
          node.setAttribute('aria-pressed', String(Boolean(offer.chosen)));
        }
        const pass = button(row, 'No reaction', () => onReact?.({pass: who}), 'dm-roll-quiet');
        pass.setAttribute('aria-pressed', String(own[0].passed));
      }
      for (const line of others) add(reactions, 'p', 'dm-roll-other', line.text);
      waiting = [...new Set([...mine.filter(offer => !offer.passed && !mine.some(other => other.actor === offer.actor && other.chosen)).map(offer => offer.actorName),
        ...others.filter(line => line.waiting).map(line => line.name)])];
      // The DM is never held up, but is told who has not answered.
      if (next) next.textContent = dm && others.some(line => line.waiting) ? 'Next (' + waiting.join(', ') + ' may react)' : 'Next';
    },
  };
}
