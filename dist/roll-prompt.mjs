// Asks for the number on the dice in the middle of an action, for tables that roll their own.
const add = (parent, tag, className, text) => {
  const node = parent.appendChild(document.createElement(tag));
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

/** Resolves to {total} (null: roll that one), {rest: true}, or null when the action is called off. */
export function askRoll({who, action, label, count, faces, bonus, critical, rerollLow}, game) {
  const dialog = add(document.body, 'dialog', 'roll-prompt'), most = count * faces;
  dialog.setAttribute('aria-label', 'Type your roll');
  const form = add(dialog, 'form');
  add(form, 'p', 'roll-prompt-who', [who, action].filter(Boolean).join(' · ') || 'Dice');
  add(form, 'h2', '', 'Roll ' + (count > 1 ? count : '') + 'd' + faces);
  const notes = [
    label && !/^[\dd+\- ]+$/.test(label) ? label : '',
    bonus ? (bonus > 0 ? '+' : '') + bonus + ' is added for you' : '',
    critical ? 'Critical hit: the dice are already doubled' : '',
    rerollLow ? 'Great Weapon Fighting: reroll ' + (rerollLow > 1 ? '1s and ' + rerollLow + 's' : '1s') + ' once' : '',
  ].filter(Boolean);
  for (const note of notes) add(form, 'p', 'roll-prompt-note', note);
  const field = add(form, 'label', '', count > 1 ? 'Total of the dice, ' + count + ' to ' + most : 'Number on the die, 1 to ' + faces);
  const input = add(field, 'input');
  Object.assign(input, {type: 'number', min: count, max: most, step: 1, required: true, inputMode: 'numeric', autocomplete: 'off'});
  add(form, 'button', 'roll-prompt-use', 'Use this roll').type = 'submit';
  const others = add(form, 'div', 'roll-prompt-others');
  return new Promise(resolve => {
    let answer = null;
    const done = value => { answer = value; dialog.close(); };
    for (const [text, value] of [['Roll it for me', {total: null}], ['Roll the rest for me', {rest: true}], ['Cancel action', null]]) {
      const button = add(others, 'button', '', text);
      button.type = 'button';
      button.addEventListener('click', () => done(value));
    }
    form.addEventListener('submit', event => { event.preventDefault(); event.stopPropagation(); done({total: Number(input.value)}); });
    // The prompt covers the screen's own Pause button, so whoever may pause gets one here.
    let watch;
    if (game) {
      const held = [...form.querySelectorAll('input, button')];
      const toggle = add(others, 'button', '', '');
      toggle.type = 'button';
      toggle.addEventListener('click', () => game.toggle());
      const show = () => {
        const on = game.paused();
        toggle.textContent = on ? 'Resume game' : 'Pause game';
        for (const node of held) node.disabled = on;
      };
      show();
      watch = setInterval(show, 200);
    }
    // Nothing typed here is meant for the board behind it.
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => { clearInterval(watch); dialog.remove(); resolve(answer); });
    dialog.showModal();
    input.focus();
  });
}
