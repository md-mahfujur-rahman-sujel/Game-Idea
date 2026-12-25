// The cook-off: a 45 second kitchen. Start dishes on three stoves, take them off while they are
// golden, and serve the guests who want them. Pure rules; the screen is in cookui.js.
export const MATCH = { seconds: 45, stoves: 3, seats: 4, cook: 1.6, perfect: 0.95, burn: 5.4 };

export function newMatch({ dishes, target, strength, level, rival, auto, ratio }) {
  return {
    dishes, target, strength, rival, auto: !!auto, level, score: 0, left: MATCH.seconds, wait: auto ? 0 : 3,
    autoEnd: target * (ratio >= 1 ? 1.05 : 0.55 + 0.4 * ratio),
    combo: 0, best: 0, served: 0, perfects: 0, id: 0,
    stoves: Array.from({ length: MATCH.stoves }, () => null),
    guests: Array.from({ length: MATCH.seats }, (_, i) => ({ dish: null, gap: 0.1 + i * 0.7, t: 0, max: 1 })),
  };
}
export const patience = m => Math.max(7, 13 - m.level * 0.4);
export const rivalScore = m => m.target * (1 - Math.max(0, m.left) / MATCH.seconds);

export function stepMatch(m, dt, random) {
  if (m.wait > 0) { m.wait -= dt; return; }
  m.left -= dt;
  if (m.auto) { m.score = m.autoEnd * (1 - Math.max(0, m.left) / MATCH.seconds); return; }
  m.stoves.forEach((s, i) => {
    if (!s) return;
    s.t += dt;
    if (s.t > MATCH.burn) { m.stoves[i] = null; m.combo = 0; m.note = { id: ++m.id, kind: 'burnt', stove: i }; }
  });
  for (const g of m.guests) {
    if (g.dish) {
      g.t -= dt;
      if (g.t <= 0) { g.dish = null; g.gap = 0.7; m.combo = 0; m.note = { id: ++m.id, kind: 'left' }; }
    } else if ((g.gap -= dt) <= 0) {
      g.dish = m.dishes[Math.floor(random() * m.dishes.length)];
      g.max = g.t = patience(m);
    }
  }
}
export function startDish(m, dish) {
  const i = m.stoves.findIndex(s => !s);
  if (m.auto || m.wait > 0 || i < 0 || !m.dishes.includes(dish)) return -1;
  m.stoves[i] = { dish, t: 0 };
  return i;
}
export function stoveState(s) {
  if (!s) return 'empty';
  return s.t < MATCH.cook ? 'raw' : s.t < MATCH.cook + MATCH.perfect ? 'perfect' : 'ready';
}
// Serves the guest with the least patience left. Taking a dish off early loses nothing: it keeps cooking.
export function serveDish(m, i) {
  const s = m.stoves[i];
  const state = stoveState(s);
  if (state === 'empty' || state === 'raw') return null;
  const guest = m.guests.filter(g => g.dish === s.dish).sort((a, b) => a.t - b.t)[0];
  if (!guest) return { nobody: true };
  const perfect = state === 'perfect';
  const points = Math.round(10 * m.strength * (perfect ? 1.6 : 1) * (1 + Math.min(15, m.combo) * 0.06));
  m.combo++;
  m.best = Math.max(m.best, m.combo);
  m.served++;
  if (perfect) m.perfects++;
  m.score += points;
  m.stoves[i] = null;
  const seat = m.guests.indexOf(guest);
  guest.dish = null;
  guest.gap = 0.35;
  return { points, perfect, seat, combo: m.combo };
}
