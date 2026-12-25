// Draw a token dot by dot, mark the parts that move, and watch it walk and swing before saving it.
import {PIXEL_ART_SIZE as SIZE, PIXEL_ART_CHARS as CHARS, cleanPixelArt} from './pixel-art-schema.mjs';
import {TOKEN_PARTS, TOKEN_POSES, TOKEN_TEMPLATES, templateFor, composePixelArt, guessParts, pixelateImage} from './pixel-art.mjs';
import {gearFor, composeToken} from './pixel-gear.mjs';
import {paintDrawing} from './pixel/art.mjs';
import {PARTY_DRAWINGS} from './pixel-party.mjs';
import {currentLookDrawing} from './pixel-current-look.mjs';
import {petDrawing} from './pixel/pet-art.mjs';

const CELL = 12;
const draftKey = actor => 'wayfarer.tokenDraft.' + (actor.gameActorId?.replace(/^party:/, '') ?? actor.id);
const TOOLS = [['pencil', 'Pencil', 'B'], ['eraser', 'Eraser', 'E'], ['fill', 'Fill', 'G'], ['pick', 'Pick colour', 'I']];
const ownDrawing = actor => PARTY_DRAWINGS[String(actor?.name ?? '').toLowerCase().match(/\b(pebbly|meelit|azuros)\b/)?.[1]];
const WEAPONS = [['mine', 'What I have equipped'], ['sword', 'Sword'], ['dagger', 'Dagger'], ['staff', 'Staff'], ['bow', 'Bow'],
  ['greataxe', 'Greataxe'], ['sword+shield', 'Sword and shield'], ['none', 'Nothing']];

// Starting shapes for a pet, when the editor is used to hatch one.
const PET_STARTS = [['tavern-cat', 'Cat'], ['hound', 'Hound'], ['magpie', 'Bird'], ['glow-moth', 'Moth'], ['faerie-dragon', 'Little dragon'], ['red-wyrmling', 'Wyrmling']];
const blankDrawing = () => ({v: 1, palette: ['#171320', '#f4f1ea', '#d9853b', '#c9372f', '#e8bd4a', '#7fae3e', '#5fb0d8', '#9b56a8'],
  pixels: '.'.repeat(SIZE * SIZE), parts: '.'.repeat(SIZE * SIZE), hand: [22, 23], belt: [11, 24]});

/** `pet` draws a creature that carries nothing: pet starting shapes, no weapons, and Hatch instead of Save. */
export function pixelTokenEditorMarkup(actor, {pet = false} = {}) {
  const button = (attributes, label) => `<button type="button" class="button outline small" ${attributes}>${label}</button>`;
  return `<div class="token-editor" data-mode="draw">
    <div class="token-modes">
      ${button('data-mode-pick="draw" aria-pressed="true"', '1 · Draw')}
      ${button('data-mode-pick="parts" aria-pressed="false"', '2 · Mark what moves')}
    </div>
    <div class="token-layout">
      <div class="token-stage">
        <canvas class="token-board" width="${SIZE * CELL}" height="${SIZE * CELL}" tabindex="0" aria-label="Your drawing"></canvas>
        <p class="token-hint"></p>
      </div>
      <div class="token-side">
        <div class="token-draw">
          <div class="token-row">${TOOLS.map(([id, name, key]) => button(`data-tool="${id}" title="${name} (${key})"`, name)).join('')}</div>
          <div class="token-palette" role="group" aria-label="Colours"></div>
          <div class="token-row">
            <label class="token-color">Change this colour <input type="color" data-recolor></label>
            <label class="token-color">Add a colour <input type="color" data-add value="#4f9a4a"></label>
          </div>
        </div>
        <div class="token-parts">
          <div class="token-row">${TOKEN_PARTS.map(part => `<button type="button" class="button outline small" data-part="${part.code}">
            <span class="token-dot" style="--dot:${part.color}"></span>${part.name}</button>`).join('')}</div>
          <div class="token-row">${pet ? '' : button('data-tool="hand"', 'Place hand') + button('data-tool="belt"', 'Place belt')}
            <label class="token-color"><input type="checkbox" data-wide checked> Wide brush</label>
            ${button('data-guess', 'Guess for me')}</div>
        </div>
        <div class="token-row">${button('data-undo title="Undo (Ctrl or ⌘ Z)"', 'Undo')}${button('data-redo', 'Redo')}
          ${button('data-flip', 'Flip')}${[['left', '←', -1, 0], ['up', '↑', 0, -1], ['down', '↓', 0, 1], ['right', '→', 1, 0]]
            .map(([name, arrow, x, y]) => button(`data-nudge="${x},${y}" aria-label="Move ${name}"`, arrow)).join('')}</div>
        <fieldset class="token-preview"><legend>How it moves</legend>
          <div class="token-poses">${['idle', 'walk', 'attack'].map(pose => `<figure><canvas data-pose="${pose}" width="52" height="42"></canvas>
            <figcaption>${{idle: 'Standing', walk: 'Walking', attack: 'Attacking'}[pose]}</figcaption></figure>`).join('')}</div>
          <div class="token-row"${pet ? ' hidden' : ''}><label class="token-color">Carrying <select data-weapon>${WEAPONS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label>
            <label class="token-color"><input type="checkbox" data-in-hand checked> In a fight</label></div>
        </fieldset>
        <div class="token-row token-start"><span>Start over from</span>
          ${pet ? button('data-template="blank"', 'Blank') + PET_STARTS.map(([id, name]) => button(`data-template="${id}"`, name)).join('') : `
          ${button('data-template="current" hidden', 'How I look now')}
          ${ownDrawing(actor) ? button('data-template="mine"', ownDrawing(actor).name) : ''}
          ${TOKEN_TEMPLATES.map(template => button(`data-template="${template.id}"`, template.name)).join('')}`}
          ${button('data-picture', 'A picture…')}<input type="file" accept="image/*" hidden data-file></div>
      </div>
    </div>
    <p class="sprite-status" role="status"></p>
    <div class="sprite-footer">${button('data-back', pet ? 'Not yet' : 'Back to sprites')}<button type="button" class="button primary" data-save>${pet ? 'Hatch' : 'Save token'}</button></div>
  </div>`;
}

export function mountPixelTokenEditor(root, actor, {onSave, onBack, pet = false}) {
  const find = selector => root.querySelector(selector);
  const board = find('.token-board'), context = board.getContext('2d'), message = find('.sprite-status');
  let drawing, tool = 'pencil', part = 'h', color = 0, mode = 'draw', stroke = null, busy = false;
  const past = [], future = [];

  const copy = value => ({palette: [...value.palette], pixels: [...value.pixels], parts: [...value.parts], hand: [...value.hand], belt: [...value.belt]});
  const data = () => ({v: 1, palette: drawing.palette, pixels: drawing.pixels.join(''), parts: drawing.parts.join(''), hand: drawing.hand, belt: drawing.belt});
  const saved = cleanPixelArt(actor.pixelArt);
  let draft;
  try { draft = cleanPixelArt(JSON.parse(localStorage.getItem(draftKey(actor)))); } catch { /* no draft to restore */ }
  const mine = ownDrawing(actor);
  drawing = copy(draft ?? saved ?? mine?.drawing ?? (pet ? blankDrawing() : templateFor(actor)));
  color = Math.min(1, drawing.palette.length - 1);
  // With nothing drawn yet, begin from how the hero looks now rather than from a stock figure.
  let current;
  if (!pet) currentLookDrawing(actor).then(look => {
    current = look;
    if (!look) return;
    find('[data-template="current"]').hidden = false;
    if (!draft && !saved && !mine && !past.length) { drawing = copy(look); color = Math.min(1, drawing.palette.length - 1); refresh(); }
  });
  if (draft && JSON.stringify(draft) !== JSON.stringify(saved)) message.textContent = 'Picked up where you left off. This drawing is not saved yet.';

  const keepDraft = () => {
    try {
      if (cleanPixelArt(data())) localStorage.setItem(draftKey(actor), JSON.stringify(data()));
      else localStorage.removeItem(draftKey(actor));
    } catch { /* drawing still works without a saved draft */ }
  };
  const remember = () => {
    past.push(copy(drawing));
    if (past.length > 60) past.shift();
    future.length = 0;
  };

  function paintBoard() {
    const side = SIZE * CELL;
    context.clearRect(0, 0, side, side);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x, value = drawing.pixels[i];
      context.fillStyle = value === '.' ? (x + y) % 2 ? '#8f9388' : '#9b9f94' : drawing.palette[CHARS.indexOf(value)];
      context.fillRect(x * CELL, y * CELL, CELL, CELL);
      if (mode === 'parts' && value !== '.') {
        context.fillStyle = TOKEN_PARTS.find(entry => entry.code === (drawing.parts[i] === '.' ? 'b' : drawing.parts[i])).color + 'b8';
        context.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }
    context.fillStyle = '#00000022';
    for (let i = 1; i < SIZE; i++) { context.fillRect(i * CELL, 0, 1, side); context.fillRect(0, i * CELL, side, 1); }
    // The floor the token stands on.
    context.fillStyle = '#ffffff70';
    context.fillRect(0, (SIZE - 2) * CELL, side, 2);
    if (mode !== 'parts') return;
    for (const [at, label] of [[drawing.hand, 'H'], [drawing.belt, 'B']]) {
      const x = at[0] * CELL, y = at[1] * CELL;
      context.fillStyle = '#111'; context.fillRect(x - 2, y - 2, CELL + 4, CELL + 4);
      context.fillStyle = '#fff'; context.fillRect(x, y, CELL, CELL);
      context.fillStyle = '#111'; context.font = 'bold 10px sans-serif'; context.textAlign = 'center';
      context.fillText(label, x + CELL / 2, y + CELL - 2);
    }
  }

  function refresh() {
    root.dataset.mode = mode;
    for (const button of root.querySelectorAll('[data-mode-pick]')) button.setAttribute('aria-pressed', String(button.dataset.modePick === mode));
    for (const button of root.querySelectorAll('[data-tool]')) button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
    for (const button of root.querySelectorAll('[data-part]')) button.setAttribute('aria-pressed', String(tool === 'part' && button.dataset.part === part));
    find('.token-palette').innerHTML = drawing.palette.map((value, i) =>
      `<button type="button" data-color="${i}" style="--color:${value}" aria-label="Colour ${value}" aria-pressed="${i === color}"></button>`).join('');
    find('[data-recolor]').value = drawing.palette[color];
    find('[data-add]').disabled = drawing.palette.length >= CHARS.length;
    find('[data-undo]').disabled = !past.length;
    find('[data-redo]').disabled = !future.length;
    find('[data-save]').disabled = busy || !cleanPixelArt(data());
    find('.token-hint').textContent = mode === 'draw' ? 'Draw facing right, feet on the white line.' :
      'Pick a part, then paint over it. Weapons go where the H and B squares are.';
    paintBoard();
  }

  const carried = () => {
    if (pet) return null;
    const choice = find('[data-weapon]').value;
    if (choice === 'mine') return gearFor({...actor, side: 'party', wildShape: null});
    if (choice === 'none') return null;
    return choice === 'sword+shield' ? {main: 'sword', off: 'shield'} : {main: choice};
  };
  const frameCanvas = document.createElement('canvas'), tokenCanvas = document.createElement('canvas');
  function animate() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = reduced ? 0 : performance.now() / 1000;
    const art = cleanPixelArt(data()), inHand = !pet && find('[data-in-hand]').checked;
    for (const canvas of root.querySelectorAll('[data-pose]')) {
      const c = canvas.getContext('2d');
      c.clearRect(0, 0, canvas.width, canvas.height);
      if (!art) continue;
      let pose = canvas.dataset.pose;
      // The swing is one frame, so show it between moments of standing.
      if (pose === 'attack' && !reduced && Math.floor(tick * 2.5) % 2) pose = 'idle';
      const frame = Math.floor(tick * (pose === 'walk' ? 8 : 4)) % TOKEN_POSES[pose];
      const {cells, hand, belt, lift} = composePixelArt(art, pose, frame);
      composeToken(tokenCanvas, paintDrawing(frameCanvas, cells), carried(), {hand, belt, shield: /\bpebbly\b/i.test(actor.name) ? 'spiral' : undefined}, {inHand, attacking: pose === 'attack'});
      c.drawImage(tokenCanvas, Math.round((canvas.width - tokenCanvas.width) / 2), canvas.height - tokenCanvas.height - (reduced ? 0 : lift));
    }
  }

  const cellAt = event => {
    const rect = board.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * SIZE), y = Math.floor((event.clientY - rect.top) / rect.height * SIZE);
    return x >= 0 && y >= 0 && x < SIZE && y < SIZE ? [x, y] : null;
  };
  function apply([x, y]) {
    const i = y * SIZE + x;
    if (tool === 'hand' || tool === 'belt') drawing[tool] = [x, y];
    else if (tool === 'part') {
      const reach = find('[data-wide]').checked ? 1 : 0;
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        const at = (y + dy) * SIZE + x + dx;
        if (x + dx >= 0 && x + dx < SIZE && y + dy >= 0 && y + dy < SIZE && drawing.pixels[at] !== '.') drawing.parts[at] = part;
      }
    } else if (tool === 'eraser') drawing.pixels[i] = drawing.parts[i] = '.';
    else if (tool === 'pencil') {
      // A new dot joins whatever part is beside it.
      if (drawing.parts[i] === '.') drawing.parts[i] = [i - 1, i + 1, i - SIZE, i + SIZE]
        .map(at => drawing.parts[at]).find(value => value && value !== '.') ?? '.';
      drawing.pixels[i] = CHARS[color];
    } else if (tool === 'pick') {
      if (drawing.pixels[i] !== '.') { color = CHARS.indexOf(drawing.pixels[i]); tool = 'pencil'; }
    } else if (tool === 'fill') {
      const from = drawing.pixels[i], to = CHARS[color];
      if (from === to) return;
      const queue = [i];
      drawing.pixels[i] = to;
      while (queue.length) {
        const at = queue.pop(), ax = at % SIZE;
        for (const next of [ax ? at - 1 : -1, ax < SIZE - 1 ? at + 1 : -1, at - SIZE, at + SIZE]) {
          if (next < 0 || next >= SIZE * SIZE || drawing.pixels[next] !== from) continue;
          drawing.pixels[next] = to;
          queue.push(next);
        }
      }
    }
  }
  board.addEventListener('pointerdown', event => {
    const at = cellAt(event);
    if (!at || event.button) return;
    event.preventDefault();
    board.focus({preventScroll: true});
    board.setPointerCapture(event.pointerId);
    if (tool !== 'pick') remember();
    stroke = at;
    apply(at);
    refresh();
  });
  board.addEventListener('pointermove', event => {
    const at = stroke && cellAt(event);
    if (!at || tool === 'fill' || tool === 'pick') return;
    // Join the dots a fast drag skips over.
    const steps = Math.max(Math.abs(at[0] - stroke[0]), Math.abs(at[1] - stroke[1]));
    for (let step = 1; step <= steps; step++) apply(stroke.map((from, k) => Math.round(from + (at[k] - from) * step / steps)));
    stroke = at;
    paintBoard();
  });
  for (const type of ['pointerup', 'pointercancel']) board.addEventListener(type, () => {
    if (!stroke) return;
    stroke = null;
    keepDraft();
    refresh();
  });

  const step = (from, to) => {
    if (!from.length) return;
    to.push(copy(drawing));
    drawing = from.pop();
    color = Math.min(color, drawing.palette.length - 1);
    keepDraft();
    refresh();
  };
  const change = edit => { remember(); edit(); keepDraft(); refresh(); };
  const shift = (dx, dy, mirror = false) => change(() => {
    const before = copy(drawing);
    drawing.pixels.fill('.');
    drawing.parts.fill('.');
    const move = ([x, y]) => [Math.max(0, Math.min(SIZE - 1, (mirror ? SIZE - 1 - x : x) + dx)), Math.max(0, Math.min(SIZE - 1, y + dy))];
    before.pixels.forEach((value, i) => {
      const x = (mirror ? SIZE - 1 - i % SIZE : i % SIZE) + dx, y = Math.floor(i / SIZE) + dy;
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
      drawing.pixels[y * SIZE + x] = value;
      drawing.parts[y * SIZE + x] = before.parts[i];
    });
    drawing.hand = move(before.hand);
    drawing.belt = move(before.belt);
  });
  const replace = next => change(() => { drawing = copy(next); color = Math.min(1, drawing.palette.length - 1); });

  root.addEventListener('click', async event => {
    const target = event.target.closest('button');
    if (!target || busy) return;
    const {dataset} = target;
    if (dataset.modePick) {
      mode = dataset.modePick;
      tool = mode === 'parts' ? 'part' : 'pencil';
      refresh();
    } else if (dataset.tool) { tool = dataset.tool; refresh(); }
    else if (dataset.part) { tool = 'part'; part = dataset.part; refresh(); }
    else if (dataset.color) { color = Number(dataset.color); if (tool !== 'fill') tool = 'pencil'; refresh(); }
    else if ('undo' in dataset) step(past, future);
    else if ('redo' in dataset) step(future, past);
    else if ('flip' in dataset) shift(0, 0, true);
    else if (dataset.nudge) shift(...dataset.nudge.split(',').map(Number));
    else if ('guess' in dataset) change(() => {
      const guess = guessParts(drawing.pixels.join(''));
      Object.assign(drawing, {parts: [...guess.parts], hand: guess.hand, belt: guess.belt});
    });
    else if (pet && dataset.template) replace(dataset.template === 'blank' ? blankDrawing() : petDrawing(dataset.template));
    else if (dataset.template) replace(dataset.template === 'mine' ? mine.drawing : dataset.template === 'current' ? current : TOKEN_TEMPLATES.find(template => template.id === dataset.template).make());
    else if ('picture' in dataset) find('[data-file]').click();
    else if ('back' in dataset) onBack();
    else if ('save' in dataset) {
      const result = cleanPixelArt(data());
      if (!result) return;
      busy = true;
      target.disabled = true;
      message.textContent = pet ? 'Hatching…' : 'Saving your token…';
      try {
        const key = draftKey(actor);
        await onSave(result);
        try { localStorage.removeItem(key); } catch { /* nothing to clear */ }
      } catch (error) {
        message.textContent = error.message;
      } finally {
        busy = false;
        target.disabled = false;
      }
    }
  });
  let recoloring = false;
  root.addEventListener('input', event => {
    if (!event.target.matches('[data-recolor]')) return;
    if (!recoloring) { remember(); recoloring = true; }
    drawing.palette[color] = event.target.value;
    // Leave the colour window open: repaint the drawing and the swatch only.
    find(`[data-color="${color}"]`).style.setProperty('--color', event.target.value);
    paintBoard();
  });
  root.addEventListener('change', async event => {
    const target = event.target;
    if (target.matches('[data-recolor]')) { recoloring = false; keepDraft(); refresh(); }
    else if (target.matches('[data-add]')) change(() => { color = drawing.palette.push(target.value) - 1; tool = 'pencil'; });
    else if (target.matches('[data-file]') && target.files[0]) {
      try {
        const bitmap = await createImageBitmap(target.files[0]);
        const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const c = canvas.getContext('2d', {willReadFrequently: true});
        c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const next = pixelateImage(c.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        if (!next) throw Error();
        replace(next);
        message.textContent = 'Turned into dots. Tidy it up, check which way it faces, then mark what moves.';
      } catch {
        message.textContent = 'That picture could not be read. Try a PNG or JPEG with a plain background.';
      }
      target.value = '';
    }
  });
  root.addEventListener('keydown', event => {
    if (event.target.matches('input,select')) return;
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === 'z') event.shiftKey ? step(future, past) : step(past, future);
    else if ((event.metaKey || event.ctrlKey) && key === 'y') step(future, past);
    else if (!event.metaKey && !event.ctrlKey && mode === 'draw' && TOOLS.some(entry => entry[2].toLowerCase() === key)) {
      tool = TOOLS.find(entry => entry[2].toLowerCase() === key)[0];
      refresh();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });

  refresh();
  animate();
  const timer = setInterval(() => root.isConnected && root.closest('dialog')?.open !== false ? animate() : clearInterval(timer), 90);
}
