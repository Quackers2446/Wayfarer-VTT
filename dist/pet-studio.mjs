// The hatching: draw what comes out of the egg in the token editor, name it, and choose what it does.
import {escape} from './format.mjs';
import {icon} from './icons.mjs';
import {BREATH_ELEMENTS, GIFTS, petName} from './pets.mjs';
import {pixelTokenEditorMarkup, mountPixelTokenEditor} from './pixel-token-editor.mjs';

const title = word => word[0].toUpperCase() + word.slice(1);

/** `onHatch` gets {name, art, gift, element, floats}; what it throws is shown, and the drawing stays. */
export function openPetStudio({egg, owner, onHatch}) {
  if (document.querySelector('dialog.pet-studio[open]')) return;
  // The drawing is kept as a draft under the egg, so closing this loses nothing.
  const who = {id: egg, name: ''};
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog-wide dialog-token pet-studio';
  dialog.setAttribute('aria-labelledby', 'pet-studio-title');
  const choice = ([id, gift]) => `<label class="pet-gift"><input type="radio" name="gift" value="${id}">
    <span><b>${escape(gift.name)}</b><small>${escape(gift.perk)}</small></span></label>`;
  const group = (legend, fights) => `<fieldset><legend>${legend}</legend>${Object.entries(GIFTS).filter(([, gift]) => Boolean(gift.fights) === fights).map(choice).join('')}</fieldset>`;
  dialog.innerHTML = `<header class="dialog-header">
      <span class="dialog-icon" aria-hidden="true">${icon('heart', 23)}</span>
      <div><h2 id="pet-studio-title">${escape(owner)}’s egg is hatching</h2><p>Draw what comes out, name it and choose what it can do.</p></div>
      <div class="dialog-header-actions"><button class="icon-button" type="button" data-close aria-label="Close">${icon('close', 21)}</button></div>
    </header>
    <div class="dialog-content">
      ${pixelTokenEditorMarkup(who, {pet: true})}
      <div class="pet-fields">
      <label class="pet-name">Its name <input type="text" maxlength="24" autocomplete="off" data-name></label>
      <div class="pet-gifts">${group('Helps you explore', false)}${group('Fights beside you', true)}</div>
      <div class="pet-extras">
        <label data-breath hidden>Its breath <select data-element>${BREATH_ELEMENTS.map(id => `<option value="${id}">${title(id)}</option>`).join('')}</select></label>
        <label><input type="checkbox" data-floats> It flies</label>
      </div>
      </div>
    </div>`;
  const find = selector => dialog.querySelector(selector);
  // Draw first; name it and choose its knack just above the Hatch button.
  find('.token-editor .sprite-status').before(find('.pet-fields'));
  const chosen = () => find('[name="gift"]:checked')?.value;
  dialog.addEventListener('change', () => { find('[data-breath]').hidden = chosen() !== 'breath'; });
  find('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), {once: true});
  // Keys pressed here are for this window, not for the board behind it.
  dialog.addEventListener('keydown', event => event.stopPropagation());
  document.body.append(dialog);
  mountPixelTokenEditor(find('.token-editor'), who, {
    pet: true,
    onBack: () => dialog.close(),
    onSave: async art => {
      const name = petName(find('[data-name]').value), gift = chosen();
      if (!name) { find('[data-name]').focus(); throw Error('Give your pet a name first.'); }
      if (!gift) { find('[name="gift"]').focus(); throw Error('Choose what your pet can do first.'); }
      await onHatch({name, art, gift, element: find('[data-element]').value, floats: find('[data-floats]').checked});
      dialog.close();
    },
  });
  dialog.showModal();
}
