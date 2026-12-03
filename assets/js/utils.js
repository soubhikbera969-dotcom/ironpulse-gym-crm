/* Shared helpers: dates, money, files, identity. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const pad = (n) => String(n).padStart(2, '0');

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const sum = (arr, fn = (x) => x) => arr.reduce((total, item) => total + (Number(fn(item)) || 0), 0);
export const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);

/* ---------- dates ---------- */
export function dateISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const todayISO = () => dateISO(new Date());

export function parseISO(iso) {
  if (!iso) return null;
  if (iso.includes('T')) return new Date(iso);
  return new Date(`${iso}T00:00:00`);
}

export function addDays(input, n) {
  const d = typeof input === 'string' ? parseISO(input) : new Date(input);
  d.setDate(d.getDate() + n);
  return dateISO(d);
}

export function addMonths(input, n) {
  const d = typeof input === 'string' ? parseISO(input) : new Date(input);
  d.setMonth(d.getMonth() + n);
  return dateISO(d);
}

export function daysUntil(iso) {
  if (!iso) return 0;
  const target = parseISO(iso);
  const today = parseISO(todayISO());
  return Math.round((target - today) / 86400000);
}

export function daysBetween(aIso, bIso) {
  return Math.round((parseISO(bIso) - parseISO(aIso)) / 86400000);
}

export function fmtDate(iso, opts = {}) {
  const d = parseISO(iso);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...opts });
}
export function fmtShort(iso) {
  const d = parseISO(iso);
  if (!d) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
export const fmtMonthKey = (key) => {
  const d = new Date(`${key}-01T00:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short' });
};
export const monthKey = (iso) => (iso || '').slice(0, 7);

export function lastMonths(n, from = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(from.getFullYear(), from.getMonth() - i, 1);
    out.push({
      key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`,
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      year: d.getFullYear(),
      month: d.getMonth(),
    });
  }
  return out;
}

export function localStamp(dateISOStr, hours, minutes = 0) {
  const d = parseISO(dateISOStr);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export function fmtClock(timestamp) {
  const d = new Date(timestamp);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function fmtRelative(timestamp) {
  const then = new Date(timestamp).getTime();
  const diff = Math.max(0, Date.now() - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return fmtDate(dateISO(new Date(timestamp)));
}

export function weekdayName(iso) {
  return parseISO(iso).toLocaleDateString('en-US', { weekday: 'long' });
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/* ---------- money / numbers ---------- */
export function fmtMoney(n, currency = '$', decimals = 0) {
  const value = Number(n) || 0;
  return `${currency}${value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

export function fmtCompact(n, currency = '') {
  const value = Number(n) || 0;
  if (Math.abs(value) >= 1000000) return `${currency}${(value / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
  if (Math.abs(value) >= 1000) return `${currency}${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${currency}${value}`;
}

export const fmtNumber = (n) => Number(n || 0).toLocaleString('en-US');
export const fmtPct = (n) => `${Math.round(n)}%`;

/* ---------- identity ---------- */
export function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();
}

export function hashString(str = '') {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

const AVATAR_GRADIENTS = [
  ['#f05a28', '#ffa06b'],
  ['#2563eb', '#60a5fa'],
  ['#7a5af8', '#a78bfa'],
  ['#0e9f6e', '#34d399'],
  ['#d97706', '#fbbf24'],
  ['#db2777', '#f472b6'],
  ['#0891b2', '#22d3ee'],
  ['#64748b', '#94a3b8'],
  ['#9333ea', '#c084fc'],
  ['#0f766e', '#2dd4bf'],
];

export function avatarGradient(name = '') {
  const [a, b] = AVATAR_GRADIENTS[hashString(name) % AVATAR_GRADIENTS.length];
  return { a, b };
}

export const titleCase = (s = '') => s.replace(/\b\w/g, (c) => c.toUpperCase());

/* ---------- files ---------- */
export function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function toCSV(rows) {
  return rows
    .map((row) => row.map((cell) => {
      const s = String(cell ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(','))
    .join('\r\n');
}

export function csvDownload(filename, rows) {
  downloadFile(filename, `\ufeff${toCSV(rows)}`, 'text/csv;charset=utf-8');
}

export function jsonDownload(filename, obj) {
  downloadFile(filename, JSON.stringify(obj, null, 2), 'application/json;charset=utf-8');
}

export function shuffle(arr, rand = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
