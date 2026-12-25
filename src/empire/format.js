// 1234 -> 1.23K, then M B T, then aa, ab ... so numbers stay readable forever.
const NAMES = ['', 'K', 'M', 'B', 'T'];

export function fmt(n, digits = 3) {
  if (!Number.isFinite(n)) return '∞';
  const sign = n < 0 ? '−' : '';
  let v = Math.abs(n);
  if (v < 1000) return sign + (v >= 100 || Number.isInteger(v) ? String(Math.floor(v)) : v.toFixed(v < 10 ? (digits > 2 ? 2 : 1) : 1).replace(/\.?0+$/, ''));
  let tier = Math.floor(Math.log10(v) / 3 + 1e-12);
  v /= 1000 ** tier;
  if (v >= 1000) { v /= 1000; tier++; }
  if (v < 1) { v *= 1000; tier--; }
  const text = v >= 100 ? Math.floor(v).toString() : v >= 10 ? (Math.floor(v * 10) / 10).toFixed(1) : (Math.floor(v * 100) / 100).toFixed(2);
  return sign + text + suffix(tier);
}
function suffix(tier) {
  if (tier < NAMES.length) return NAMES[tier];
  const k = tier - NAMES.length;
  return String.fromCharCode(97 + Math.floor(k / 26) % 26) + String.fromCharCode(97 + k % 26);
}
export const money = n => `$${fmt(n)}`;

export function clock(seconds) {
  const t = Math.max(0, Math.ceil(seconds));
  if (t < 60) return `${t}s`;
  if (t < 3600) return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  if (t < 86400) return `${Math.floor(t / 3600)}h ${Math.floor(t % 3600 / 60)}m`;
  return `${Math.floor(t / 86400)}d ${Math.floor(t % 86400 / 3600)}h`;
}
