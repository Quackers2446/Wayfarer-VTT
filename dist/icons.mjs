const paths = {
  sword:'<path d="m14 3 7-1-1 7L9 20l-5-5L14 3zm-6 9 4 4M3 22l4-4M2 15l7 7"/>',
  // Drawn bow: limbs + one pulled string (no resting chord) + arrow.
  bow: '<path d="M7 3c7-.8 12 4.5 13 9"/><path d="M7 21c7 .8 12-4.5 13-9"/><path d="M7 3 4.8 12 7 21"/><path d="M5.2 12H19"/><path d="M16.2 9.6 21 12l-4.8 2.4"/>',
  // Open hand (interact / use) — four fingers + separate thumb, no fused pinky.
  hand: '<path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-1.35-5.45-3.5l-1.1-2.4a2 2 0 0 1 3.5-1.9L10 14"/><path d="M14 14v-2"/>',
  // Closed fist — knuckles + slender thumb branching from the left palm edge.
  fist: '<path d="M8 11V8.2a1.35 1.35 0 0 1 2.7 0"/><path d="M10.7 10V7.2a1.35 1.35 0 0 1 2.7 0v2.8"/><path d="M13.4 9.5V7.6a1.35 1.35 0 0 1 2.7 0V11"/><path d="M16.1 10V9.1a1.35 1.35 0 0 1 2.7 0v4.1a5 5 0 0 1-5 5h-.85A5 5 0 0 1 8 13.2V11.6"/><path d="M8 11.6c-1.25.1-2 0.9-2 1.95 0 .9.6 1.55 1.55 1.7"/>',
  flame:'<path d="M13 2c2 7-4 7-1 11 2-1 3-3 3-5 7 7 6 14-3 14-8 0-11-7-5-13-1 5 0 5 1 6-2-7 5-8 5-13z"/>',
  potion:'<path d="M9 2h6m-5 0v6L4 17c-2 3 1 5 3 5h10c2 0 5-2 3-5l-6-9V2M6 14h12M8 18h3"/>',
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/>',
  book: '<path d="M12 7a5 5 0 0 0-5-5H3v17h5a4 4 0 0 1 4 3 4 4 0 0 1 4-3h5V2h-4a5 5 0 0 0-5 5zm0 0v15"/>',
  chat: '<path d="M20 5H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3v4l5-4h8a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2ZM7 10h10M7 13h7"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  file: '<path d="M6 2h8l4 4v16H6zM14 2v5h4M9 12h6m-6 4h6"/>',
  sheet: '<path d="M6 2h8l4 4v16H6zM14 2v5h4M6 10h12M6 16h12m-6-6v12"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6z"/>',
  shield: '<path d="m12 2 8 4v6c0 5-8 10-8 10s-8-5-8-10V6z"/>',
  shieldCheck: '<path d="m12 2 8 4v6c0 5-8 10-8 10s-8-5-8-10V6zM9 12l2 2 4-4"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6zm6-3v15m6-12v15"/>',
  fit: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/><rect x="7" y="8" width="10" height="8" rx="1"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  mountain: '<path d="m2 19 8-12 4 6 2-3 6 9H2zm6-9 2 2 2-2"/>',
  // Arc leap for Jump — reads distinctly from footprints Move.
  jump: '<path d="M4 18c4-9 12-9 16 0"/><path d="M5 18h2M17 18h2"/><path d="m14 7 3-3 3 3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-1.5 1.5m2.5 6a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5"/>',
  flag: '<path d="M4 22V3m0 1c5-4 10 4 16 0v11c-6 4-11-4-16 0"/>',
  // Staggered shoe soles (heel + ball) — reads as footprints, not blobs.
  footprints: '<path d="M7.2 4.2c1.7-.2 3.1 1.1 3.1 2.9 0 1.2-.6 2.2-1.4 2.6-.6.3-1.3.2-1.8-.2C6.3 8.8 5.6 7.5 5.8 6c.1-1 .6-1.7 1.4-1.8z"/><path d="M5.6 11.2c1.1-.15 2.2.55 2.55 1.7.45 1.5-.35 3.1-1.7 3.55-1.1.35-2.25-.25-2.65-1.35-.5-1.4.2-2.95 1.45-3.5.1-.05.2-.1.35-.4z"/><path d="M16.5 8.2c1.7-.2 3.1 1.1 3.1 2.9 0 1.2-.6 2.2-1.4 2.6-.6.3-1.3.2-1.8-.2-.8-.7-1.5-2-1.3-3.5.1-1 .6-1.7 1.4-1.8z"/><path d="M14.9 15.2c1.1-.15 2.2.55 2.55 1.7.45 1.5-.35 3.1-1.7 3.55-1.1.35-2.25-.25-2.65-1.35-.5-1.4.2-2.95 1.45-3.5.1-.05.2-.1.35-.4z"/>',
  // Simple hung door + knob for open/close hover.
  door: '<path d="M6 21V5a2 2 0 0 1 2-2h9v18"/><path d="M4 21h16"/><circle cx="14" cy="12" r="1"/>',
  doorEnter: '<path d="M10 7V4h10v16H10v-3M3 12h12m-4-4 4 4-4 4"/>',
  doorExit: '<path d="M13 7V4H4v16h9v-3M9 12h12m-4-4 4 4-4 4"/>',
  award: '<circle cx="12" cy="8" r="5"/><path d="m9 12-2 9 5-3 5 3-2-9"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.4"/>',
  sparkles: '<path d="M12 2l1.7 6.3L20 10l-6.3 1.7L12 18l-1.7-6.3L4 10l6.3-1.7L12 2zM19 13l.8 3.2L23 17l-3.2.8L19 21l-.8-3.2L15 17l3.2-.8L19 13z"/>',
  dice: '<path d="m12 2 9 6v9l-9 5-9-5V8zm0 0L3 17m9-15 9 15M3 17h18M3 8l9 14 9-14"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  mic: '<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3m-4 0h8"/>',
  micOff: '<path d="m2 2 20 20M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.8-1"/><path d="M19 11a7 7 0 0 1-9.8 6.4M5.1 15A7 7 0 0 1 5 11M12 18v3m-4 0h8"/>',
  headphones: '<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><path d="M21 16a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 16a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
  deafOff: '<path d="M3 14v-3a9 9 0 0 1 18 0v3"/><path d="M21 16a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 16a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3zM2 2l20 20"/>',
  phoneOff: '<path d="M10.7 5.1A15 15 0 0 1 19 13.4M15.4 2.2A19 19 0 0 1 21.8 8.7M2 2l20 20M6.4 6.4a15 15 0 0 0 11.2 11.2l1.4-1.4a1.7 1.7 0 0 0-.4-2.7l-2.3-1a1.7 1.7 0 0 0-2 .5l-.7.8a1 1 0 0 1-1.1.3 11.4 11.4 0 0 1-3.4-3.4 1 1 0 0 1 .3-1.1l.8-.7a1.7 1.7 0 0 0 .5-2l-1-2.3a1.7 1.7 0 0 0-2.7-.4z"/>',
};
export function icon(name, size = 19) {
  return '<svg class="icon" aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] ?? paths.file) + '</svg>';
}

/** CSS cursor using an action glyph (hotspot near top-left of the icon). */
export function iconCursor(name, { color = "#e8d48a", size = 28, hotspot = 4 } = {}) {
  const body = paths[name] ?? paths.file;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspot} ${hotspot}, crosshair`;
}
