// Number formatting for big incremental values: 1,234 -> 1.23K ... then aa, ab, ...
const SUFFIX = ['', 'K', 'M', 'B', 'T'];

export function fmt(n) {
  if (!Number.isFinite(n)) return '∞';
  if (n < 0) return '-' + fmt(-n);
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1).replace(/\.0$/, '') : Math.floor(n).toString();
  let tier = Math.floor(Math.log10(n) / 3);
  const scaled = n / 10 ** (tier * 3);
  const s = scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
  let suf;
  if (tier < SUFFIX.length) suf = SUFFIX[tier];
  else {
    tier -= SUFFIX.length;
    suf = String.fromCharCode(97 + Math.floor(tier / 26)) + String.fromCharCode(97 + (tier % 26));
  }
  return s + suf;
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}
