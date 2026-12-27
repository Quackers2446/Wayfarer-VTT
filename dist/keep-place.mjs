// Redrawing a form with innerHTML closes the boxes the reader had open and moves the page whenever text
// above grows or the page gets shorter. Call keepPlace before the redraw and the function it returns after,
// so that whatever was just used stays where it was on screen.

const CONTROLS = '[data-build-choice],[data-package],[data-build],[data-score],[data-spell-tab],[data-spell-tag],' +
  '[data-spell-clear-filters],[data-choice-search],[data-choice-sort],[data-builder-action],summary';
const SECTIONS = '[data-choice-id],.builder-choice,.builder-origin';

const identity = element => {
  if (element.tagName === 'SUMMARY') return 'summary ' + identity(element.parentElement);
  const data = [...element.attributes]
    .filter(a => a.name.startsWith('data-') && a.name !== 'data-loaded' && a.name !== 'data-loading')
    .map(a => a.name + '=' + a.value);
  const value = element.matches('input[type=checkbox],input[type=radio]') ? element.value : '';
  const title = element.tagName === 'DETAILS' ? element.querySelector(':scope>summary')?.textContent.trim() : '';
  return [element.tagName, element.tagName === 'DETAILS' || !data.length ? element.className : '', ...data, value, title].join('|');
};

// How to find the same element again once the old one has been thrown away.
const finder = (root, selector, element) => {
  const id = identity(element);
  const same = () => [...root.querySelectorAll(selector)].filter(other => identity(other) === id);
  const nth = same().indexOf(element);
  return () => same()[nth];
};

const scrollerOf = element => {
  for (let node = element.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement)
    if (node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  return document.scrollingElement;
};

// A tick box can be drawn by its label, so the label is what the reader sees.
const seen = element => element.matches('input') ? element.closest('label') ?? element : element;

export function keepPlace(root, used, layoutSelector) {
  const layout = root.querySelector(layoutSelector);
  if (!layout) return () => {};
  const height = layout.offsetHeight;
  const scroller = scrollerOf(layout);
  const scroll = scroller.scrollTop;

  const anchors = [];
  if (used?.isConnected && root.contains(used)) {
    const control = used.closest(CONTROLS) ?? used.closest('label')?.querySelector(CONTROLS);
    for (const [selector, element] of [[CONTROLS, control], [SECTIONS, used.closest(SECTIONS)]])
      if (element) anchors.push({find: finder(root, selector, element), top: seen(element).getBoundingClientRect().top});
  }
  const open = [...root.querySelectorAll('details[open]')].map(details => ({
    find: finder(root, 'details', details),
    // Text that was fetched on demand is carried over, so the box does not reopen empty and grow a moment later.
    loaded: details.dataset.loaded,
    html: details.dataset.loaded || details.matches('.builder-spell-details') ? details.innerHTML : null
  }));
  return () => {
    const next = root.querySelector(layoutSelector);
    if (!next) return;
    // Hold the old height while scrolling back, or a shorter page would pull the view up.
    next.style.minHeight = height + 'px';
    for (const {find, html, loaded} of open) {
      const details = find();
      if (!details) continue;
      if (html !== null && !details.dataset.loaded) {
        details.innerHTML = html;
        if (loaded) details.dataset.loaded = loaded;
      }
      details.open = true;
    }
    scroller.scrollTop = scroll;
    for (const {find, top} of anchors) {
      const element = find();
      if (!element) continue;
      scroller.scrollTop += seen(element).getBoundingClientRect().top - top;
      break;
    }
    // Then keep only as much extra room as the current view needs.
    const want = scroller.scrollTop;
    next.style.minHeight = '';
    const short = want - (scroller.scrollHeight - scroller.clientHeight);
    if (short > 0) next.style.minHeight = next.offsetHeight + short + 'px';
    scroller.scrollTop = want;
  };
}
