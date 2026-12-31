const icons = {
  formula: '<path d="M4 20c2.3 0 3-1.2 3.6-4l2.3-10c.5-2.1 2.6-3.6 5.1-2M5 10h8m0 4 6 6m0-6-6 6"/>',
  camera:
    '<path d="M3 7h3l2-3h8l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
  fullscreen: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  exit: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  tune: '<path d="M3 5h10m4 0h4M3 12h3m4 0h11M3 19h9m4 0h5"/><circle cx="15" cy="5" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="19" r="2"/>',
  palette:
    '<path d="M12 2a10 10 0 0 0 0 20c2.5 0 2.4-2.3 1.7-3.6-.9-1.9.6-3.5 2.4-3.5H18c2.4 0 4-1.8 4-4.2C22 6 17.3 2 12 2Z"/><path stroke-width="3" d="M7 13h0m2-5h0m5-1h0m4 3h0"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  minus: '<path d="M4 12h16"/>',
  reset: '<path d="M3.5 4v5.5H9m-5.4 0a8.6 8.6 0 1 1 .1 5.3"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  play: '<path fill="currentColor" d="M6 4q0-2 2-1l13 8q1 1 0 2L8 21q-2 1-2-1Z" stroke="none"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8 0V5"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  mouse: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
  move: '<path d="M12 2v20m-10-10h20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3"/>',
}
export function icon(name) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    icons[name] +
    '</svg>'
  )
}
