"use strict";
// Toutes les coordonnées sont en points logiques Electron, y compris sur écran Retina.
const valid = b => b && [b.x,b.y,b.width,b.height].every(Number.isFinite) && b.width > 0 && b.height > 0;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
function place(bounds, area, minimum = 960) {
  const saved = valid(bounds);
  const limit = Math.min(area.width, Math.floor(area.height * 16 / 9));
  const width = Math.max(minimum, Math.min(saved ? bounds.width : 1280, limit));
  const height = Math.round(width * 9 / 16);
  const x = saved ? bounds.x : area.x + Math.round((area.width - width) / 2);
  const y = saved ? bounds.y : area.y + Math.round((area.height - height) / 2);
  return {
    x: clamp(x, area.x, area.x + area.width - width),
    y: clamp(y, area.y, area.y + area.height - height),
    width, height,
  };
}
function restore(bounds, displays, primary) {
  let best = primary, largest = 0;
  if (valid(bounds)) {
    for (const display of displays) {
      const a = display.workArea;
      const w = Math.min(a.x + a.width, bounds.x + bounds.width) - Math.max(a.x, bounds.x);
      const h = Math.min(a.y + a.height, bounds.y + bounds.height) - Math.max(a.y, bounds.y);
      if (w >= 80 && h >= 80 && w * h > largest) {
        largest = w * h;
        best = display;
      }
    }
  }
  return place(largest ? bounds : null, best.workArea);
}
function target(displays, id) {
  const order = displays.slice().sort((a,b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y || a.id - b.id);
  const index = order.findIndex(d => d.id === id);
  return index < 0 || order.length < 2 ? null : order[(index + 1) % order.length];
}
module.exports = { place, restore, target };
