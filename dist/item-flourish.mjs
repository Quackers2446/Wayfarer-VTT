// The moment a magic item is put on: its picture and what it does, at the top of the screen for a few seconds.
import {playSound} from './audio-engine.mjs';
import {escape} from './format.mjs';
import {itemArt, itemSVG, RARITY_NAMES} from './item-art.mjs';
import {wondrousCatalog} from './wondrous-items.mjs';

let host, timer;

function close() {
  clearTimeout(timer);
  if (host?.isConnected) host.remove();
  host = null;
}

/** `verb` is what just happened: "Equipped" or "Attuned". Ordinary gear gets no fuss. */
export function flourishItem(item, verb = 'Equipped') {
  const art = item && !item.unidentified ? itemArt(item) : null;
  if (!art?.rarity) return false;
  close();
  const text = item.description ?? wondrousCatalog[item.wondrous]?.description ?? '';
  host = document.createElement('div');
  host.className = 'item-flourish';
  host.dataset.rarity = art.rarity;
  host.style.setProperty('--rarity', art.color);
  host.setAttribute('role', 'status');
  host.innerHTML = `<span class="item-badge is-large" data-rarity="${art.rarity}">${itemSVG(art)}</span>
    <span class="item-flourish-text"><small>${escape(verb + ' · ' + RARITY_NAMES[art.rarity])}</small><strong>${escape(item.name)}</strong>
    ${text ? `<span>${escape(text)}</span>` : ''}</span>`;
  host.addEventListener('click', close);
  // A popover sits above an open sheet as well as the board.
  host.popover = 'manual';
  document.body.append(host);
  host.showPopover?.();
  timer = setTimeout(close, text ? 4500 : 2800);
  void playSound('critical', {volume: .45});
  return true;
}
