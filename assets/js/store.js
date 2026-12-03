/* Data layer: local persistence, selectors and mutations. */

import {
  todayISO, addDays, daysUntil, monthKey, lastMonths,
  sum, uid, clamp, addMonths,
} from './utils.js';

const STORAGE_KEY = 'ironpulse.crm.v1';
const REMOTE_STATE = '/api/state';
const VERSION = 4;

/* ------------------------------------------------------------------ */
/* starter dataset — empty until the owner adds real records           */
/* ------------------------------------------------------------------ */
function emptyState() {
  const plans = [
    {
      id: 'p_day', name: 'Day Pass', price: 15, durationDays: 1, type: 'day',
      color: '#94a3b8', tagline: 'Flexible single-day access',
      perks: ['Full gym floor access', 'Locker room & showers', 'Valid for one calendar day'],
    },
    {
      id: 'p_essential', name: 'Essential', price: 49, durationDays: 30, type: 'recurring',
      color: '#2563eb', tagline: 'Everything you need to train',
      perks: ['Unlimited gym access', 'Locker room & towel service', '2 group classes / week', 'Fitness assessment'],
    },
    {
      id: 'p_performance', name: 'Performance', price: 79, durationDays: 30, type: 'recurring',
      color: '#f05a28', tagline: 'Most popular for committed athletes',
      perks: ['Unlimited gym access', 'Unlimited group classes', '1 PT session / month', 'Sauna & recovery lounge', 'Guest pass each month'],
      popular: true,
    },
    {
      id: 'p_elite', name: 'Elite Annual', price: 790, durationDays: 365, type: 'recurring',
      color: '#7a5af8', tagline: 'Best value — two months free',
      perks: ['Everything in Performance', 'Priority class booking', '2 PT sessions / month', 'Nutrition check-ins', 'Freeze up to 30 days'],
    },
  ];

  return {
    version: VERSION,
    updatedAt: 0,
    settings: {
      gymName: 'IronPulse Fitness',
      owner: 'Gym Owner',
      ownerRole: 'Owner · Manager',
      email: '',
      phone: '',
      address: '',
      currency: '$',
      timezone: 'America/New_York',
      founded: new Date().getFullYear(),
      capacity: 180,
    },
    plans,
    trainers: [],
    members: [],
    payments: [],
    checkins: [],
    equipment: [],
    zones: [],
    facilityAssets: [],
    tickets: [],
    classes: [],
    staff: [],
  };
}

/* ------------------------------------------------------------------ */
/* persistence                                                         */
/* ------------------------------------------------------------------ */
let state = load();
let remoteEnabled = true;
let remoteTimer = null;
let dirty = false;

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === VERSION && Array.isArray(parsed.members)) {
        parsed.updatedAt = Number(parsed.updatedAt) || 0;
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load saved CRM data, reseeding.', err);
  }
  const seeded = emptyState();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded)); } catch { /* private mode */ }
  return seeded;
}

export function getState() {
  return state;
}

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function persist() {
  state.updatedAt = Date.now();
  dirty = true;
  writeLocal();
  scheduleRemoteSave();
}

function writeLocal() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full / blocked */ }
}

/* ---------------------------------------------------------------- */
/* disk persistence via the local app server (desktop builds)        */
/* ---------------------------------------------------------------- */
function scheduleRemoteSave() {
  if (!remoteEnabled) return;
  if (remoteTimer) clearTimeout(remoteTimer);
  remoteTimer = setTimeout(pushRemote, 250);
}

function pushRemote() {
  remoteTimer = null;
  if (!remoteEnabled) return;
  const stamp = state.updatedAt;
  try {
    fetch(REMOTE_STATE, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state),
    }).then((res) => {
      if (res.ok && state.updatedAt === stamp) dirty = false;
    }).catch(() => { /* server unavailable — localStorage still holds the data */ });
  } catch { /* noop */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (!remoteEnabled || !dirty) return;
    if (remoteTimer) { clearTimeout(remoteTimer); remoteTimer = null; }
    try {
      fetch(REMOTE_STATE, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state),
        keepalive: true,
      }).catch(() => {});
    } catch { /* noop */ }
  });

  /* Keep other open tabs in step when one of them saves. */
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY || !e.newValue || dirty) return;
    try {
      const remote = JSON.parse(e.newValue);
      if (!remote || remote.version !== VERSION || !Array.isArray(remote.members)) return;
      if ((Number(remote.updatedAt) || 0) <= (state.updatedAt || 0)) return;
      state = { ...emptyState(), ...remote, version: VERSION };
      emit();
    } catch { /* ignore malformed cross-tab payloads */ }
  });
}

/* Load the saved workspace from the server's data file on startup. */
export async function hydrate() {
  if (!remoteEnabled) return;
  try {
    const res = await fetch(REMOTE_STATE, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (res.status === 404 || res.status === 204) { pushRemote(); return; }
    if (!res.ok) { remoteEnabled = false; return; }
    const type = res.headers.get('content-type') || '';
    if (!type.includes('application/json')) { remoteEnabled = false; return; }
    const remote = await res.json();
    if (!remote || !Array.isArray(remote.members)) { remoteEnabled = false; return; }

    if ((state.updatedAt || 0) > (Number(remote.updatedAt) || 0)) {
      pushRemote();
      return;
    }
    state = { ...emptyState(), ...remote, version: VERSION };
    dirty = false;
    writeLocal();
    emit();
  } catch {
    remoteEnabled = false;
  }
}

function emit() {
  listeners.forEach((fn) => {
    try { fn(state); } catch (err) { console.error(err); }
  });
}

export function save() {
  persist();
}

export function mutate(fn) {
  const result = fn(state);
  persist();
  emit();
  return result;
}

export function clearData() {
  state = emptyState();
  persist();
  emit();
}

export function exportBackup() {
  return JSON.stringify(state, null, 2);
}

export function importBackup(json) {
  const parsed = typeof json === 'string' ? JSON.parse(json) : json;
  if (!parsed || !Array.isArray(parsed.members) || !Array.isArray(parsed.payments)) {
    throw new Error('Backup file is not a valid IronPulse export.');
  }
  state = { ...emptyState(), ...parsed, version: VERSION };
  persist();
  emit();
}

/* ------------------------------------------------------------------ */
/* selectors                                                           */
/* ------------------------------------------------------------------ */
export const planById = (id) => state.plans.find((p) => p.id === id) || null;
export const trainerById = (id) => state.trainers.find((t) => t.id === id) || null;
export const memberById = (id) => state.members.find((m) => m.id === id) || null;
export const zoneById = (id) => state.zones.find((z) => z.id === id) || null;
export const classById = (id) => state.classes.find((c) => c.id === id) || null;
export const paymentById = (id) => state.payments.find((p) => p.id === id) || null;
export const facilityAssetById = (id) => state.facilityAssets.find((a) => a.id === id) || null;
export const ticketById = (id) => state.tickets.find((t) => t.id === id) || null;
export const equipmentById = (id) => state.equipment.find((e) => e.id === id) || null;

export const memberName = (m) => (m ? `${m.firstName} ${m.lastName}` : 'Unknown member');
export const currency = () => state.settings.currency || '$';

export function planColor(planId) {
  return planById(planId)?.color || '#64748b';
}

export function monthlyValue(plan) {
  if (!plan || plan.type === 'day') return 0;
  if (plan.durationDays <= 31) return plan.price;
  return Math.round(plan.price / (plan.durationDays / 30));
}

export function activeMembers() {
  return state.members.filter((m) => m.status === 'active');
}

export function membersOnPlan(planId) {
  return state.members.filter((m) => m.planId === planId && m.status === 'active');
}

export function checkinsForMember(memberId) {
  return state.checkins.filter((c) => c.memberId === memberId).sort((a, b) => b.at.localeCompare(a.at));
}

export function checkedInToday(memberId) {
  return state.checkins.some((c) => c.memberId === memberId && c.at.slice(0, 10) === todayISO());
}

export function todayCheckins() {
  return state.checkins
    .filter((c) => c.at.slice(0, 10) === todayISO())
    .sort((a, b) => b.at.localeCompare(a.at));
}

export function currentlyInGym() {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  const ids = new Set(
    state.checkins
      .filter((c) => new Date(c.at).getTime() >= cutoff)
      .map((c) => c.memberId),
  );
  return ids.size;
}

export function expiringMembers(days = 7) {
  return activeMembers()
    .filter((m) => {
      const left = daysUntil(m.expiresAt);
      return left >= 0 && left <= days;
    })
    .sort((a, b) => daysUntil(a.expiresAt) - daysUntil(b.expiresAt));
}

export function overdueMembers() {
  return state.members
    .filter((m) => m.status !== 'active' && daysUntil(m.expiresAt) < 0)
    .sort((a, b) => daysUntil(a.expiresAt) - daysUntil(b.expiresAt));
}

export function equipmentStats() {
  const total = state.equipment.length;
  const operational = state.equipment.filter((e) => e.status === 'operational').length;
  const maintenance = state.equipment.filter((e) => e.status === 'maintenance').length;
  const outOfService = state.equipment.filter((e) => e.status === 'out-of-service').length;
  const serviceDue = state.equipment.filter((e) => daysUntil(e.nextService) <= 7).length;
  const warrantyExpiring = state.equipment.filter((e) => {
    const left = daysUntil(e.warrantyUntil);
    return left >= 0 && left <= 60;
  }).length;
  return {
    total, operational, maintenance, outOfService, serviceDue, warrantyExpiring,
    uptimePct: total ? Math.round((operational / total) * 100) : 0,
  };
}

export function ticketStats() {
  const open = state.tickets.filter((t) => t.status === 'open').length;
  const inProgress = state.tickets.filter((t) => t.status === 'in-progress').length;
  const resolved = state.tickets.filter((t) => t.status === 'resolved').length;
  const high = state.tickets.filter((t) => t.status !== 'resolved' && t.priority === 'high').length;
  return { open, inProgress, resolved, high, active: open + inProgress };
}

export function paidPayments() {
  return state.payments.filter((p) => p.status === 'paid');
}

export function revenueForMonth(key) {
  return sum(paidPayments().filter((p) => monthKey(p.date) === key), (p) => p.amount);
}

export function revenueSeries(months = 12) {
  return lastMonths(months).map((m) => ({ ...m, value: revenueForMonth(m.key) }));
}

export function collectedThisMonth() {
  return revenueForMonth(monthKey(todayISO()));
}

export function pendingAmount() {
  return sum(state.payments.filter((p) => p.status === 'pending'), (p) => p.amount);
}

export function refundedAmount() {
  return sum(state.payments.filter((p) => p.status === 'refunded'), (p) => p.amount);
}

export function planDistribution() {
  return state.plans.map((p) => ({
    id: p.id,
    label: p.name,
    value: membersOnPlan(p.id).length,
    color: p.color,
  })).filter((d) => d.value > 0);
}

export function membershipGrowth(months = 12) {
  const series = lastMonths(months);
  return series.map((m) => {
    const cutoff = `${m.key}-31`;
    const total = state.members.filter((mem) => mem.joinedAt <= cutoff).length;
    const newSignups = state.members.filter((mem) => monthKey(mem.joinedAt) === m.key).length;
    return { ...m, total, newSignups };
  });
}

export function classBookingsToday() {
  const dayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  return state.classes.filter((c) => c.day === dayName);
}

export function classAttendanceRate() {
  if (!state.classes.length) return 0;
  const booked = sum(state.classes, (c) => c.bookings.length);
  const capacity = sum(state.classes, (c) => c.capacity);
  return capacity ? Math.round((booked / capacity) * 100) : 0;
}

export function checkinHeatByWeekday() {
  const buckets = Array.from({ length: 7 }, () => 0);
  state.checkins.forEach((c) => {
    const d = new Date(c.at);
    buckets[d.getDay()] += 1;
  });
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.map((idx) => ({ label: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][idx], value: buckets[idx] }));
}

export function checkinsByHourToday() {
  const hours = Array.from({ length: 15 }, (_, i) => i + 6);
  const counts = hours.map((h) => state.checkins.filter((c) => {
    if (c.at.slice(0, 10) !== todayISO()) return false;
    return new Date(c.at).getHours() === h;
  }).length);
  return hours.map((h, i) => ({ label: `${h}`, value: counts[i] }));
}

export function trainerMemberCount(trainerId) {
  return state.members.filter((m) => m.trainerId === trainerId && m.status === 'active').length;
}

export function trainerMembers(trainerId) {
  return state.members.filter((m) => m.trainerId === trainerId);
}

export function recentActivity(limit = 6) {
  const items = [];
  state.checkins.slice(-40).forEach((c) => {
    const m = memberById(c.memberId);
    if (!m) return;
    items.push({
      at: c.at, tone: 'green', icon: 'scan',
      title: `${memberName(m)} checked in`,
      sub: `${c.method} · ${zoneById('z1')?.name || 'Front desk'}`,
    });
  });
  state.payments.slice(-40).forEach((p) => {
    const m = memberById(p.memberId);
    if (!m || p.status !== 'paid') return;
    items.push({
      at: `${p.date}T12:00:00`, tone: 'blue', icon: 'billing',
      title: `Payment received — ${currency()}${p.amount}`,
      sub: `${memberName(m)} · ${p.invoice}`,
    });
  });
  state.tickets.slice(-20).forEach((t) => {
    items.push({
      at: t.reportedAt, tone: t.priority === 'high' ? 'red' : 'amber', icon: 'wrench',
      title: `Work order: ${t.title}`,
      sub: `${t.assetName} · ${t.assignee}`,
    });
  });
  state.members.slice(-12).forEach((m) => {
    items.push({
      at: `${m.joinedAt}T09:00:00`, tone: 'violet', icon: 'userPlus',
      title: `${memberName(m)} joined the gym`,
      sub: `${planById(m.planId)?.name || 'Membership'} · ${m.email}`,
    });
  });
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export function memberStats() {
  return {
    total: state.members.length,
    active: activeMembers().length,
    frozen: state.members.filter((m) => m.status === 'frozen').length,
    expired: state.members.filter((m) => m.status === 'expired').length,
    expiredLapsed: state.members.filter((m) => m.status === 'expired').length,
    newThisMonth: state.members.filter((m) => monthKey(m.joinedAt) === monthKey(todayISO())).length,
    mrr: sum(activeMembers(), (m) => monthlyValue(planById(m.planId))),
    expiring7: expiringMembers(7).length,
  };
}

export function kpis() {
  const ms = memberStats();
  const eq = equipmentStats();
  const tk = ticketStats();
  const series = revenueSeries(2);
  const thisMonth = series[series.length - 1]?.value || 0;
  const lastMonth = series[series.length - 2]?.value || 0;
  const revenueDelta = lastMonth ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : 0;
  return {
    ...eq,
    ...tk,
    ...ms,
    todayCheckins: todayCheckins().length,
    currentlyIn: currentlyInGym(),
    collectedThisMonth: thisMonth,
    lastMonthRevenue: lastMonth,
    revenueDelta,
    pending: pendingAmount(),
    todayClasses: classBookingsToday().length,
    classAttendance: classAttendanceRate(),
  };
}

export function nextInvoiceNo() {
  const max = state.payments.reduce((acc, p) => {
    const n = Number(String(p.invoice || '').replace(/\D/g, '')) || 0;
    return Math.max(acc, n);
  }, 3041);
  return `INV-${max + 1}`;
}

/* ------------------------------------------------------------------ */
/* actions                                                             */
/* ------------------------------------------------------------------ */
export function addPayment(partial) {
  const payment = {
    id: uid('pay'),
    invoice: nextInvoiceNo(),
    status: 'paid',
    method: 'Card',
    date: todayISO(),
    ...partial,
  };
  mutate((s) => s.payments.push(payment));
  return payment;
}

export function renewMembership(memberId, planId, opts = {}) {
  return mutate((s) => {
    const member = s.members.find((m) => m.id === memberId);
    const plan = s.plans.find((p) => p.id === planId);
    if (!member || !plan) return null;
    const base = daysUntil(member.expiresAt) > 0 ? member.expiresAt : todayISO();
    member.planId = planId;
    member.expiresAt = addDays(base, plan.durationDays);
    member.status = 'active';
    const payment = {
      id: uid('pay'),
      invoice: nextInvoiceNo(),
      memberId,
      planId,
      amount: plan.price,
      date: todayISO(),
      method: opts.method || 'Card',
      status: 'paid',
      note: `Renewed — ${plan.name}`,
    };
    s.payments.push(payment);
    return { member, payment };
  });
}

export function checkInMember(memberId, method = 'Front desk') {
  const member = memberById(memberId);
  if (!member) return { ok: false, reason: 'Member not found.' };
  if (member.status === 'expired') return { ok: false, reason: 'Membership expired — renew before check-in.' };
  if (member.status === 'frozen') return { ok: false, reason: 'Membership is frozen — reactivate to check in.' };
  if (checkedInToday(memberId)) return { ok: false, reason: 'Already checked in today.' };
  const record = { id: uid('ci'), memberId, at: new Date().toISOString(), method };
  mutate((s) => s.checkins.push(record));
  return { ok: true, record };
}

export function logEquipmentService(equipmentId, { date, tech, cost, notes, intervalDays = 90 }) {
  return mutate((s) => {
    const eq = s.equipment.find((e) => e.id === equipmentId);
    if (!eq) return null;
    const service = { date: date || todayISO(), tech: tech || 'Ryan Cole', type: 'Service', cost: Number(cost) || 0, notes: notes || '' };
    eq.serviceHistory = eq.serviceHistory || [];
    eq.serviceHistory.unshift(service);
    eq.lastServiced = service.date;
    eq.nextService = addDays(service.date, intervalDays);
    if (eq.status === 'maintenance') eq.status = 'operational';
    return service;
  });
}

export function createTicket({ title, assetType, assetId, priority, assignee, description }) {
  const assetName = assetType === 'equipment'
    ? (equipmentById(assetId)?.name || 'Unassigned asset')
    : (facilityAssetById(assetId)?.name || 'Unassigned facility');
  const ticket = {
    id: uid('tk'),
    title,
    assetType,
    assetId,
    assetName,
    priority: priority || 'medium',
    status: 'open',
    assignee: assignee || 'Unassigned',
    description: description || '',
    reportedAt: new Date().toISOString(),
    resolvedAt: null,
  };
  mutate((s) => s.tickets.push(ticket));
  return ticket;
}

export function setTicketStatus(ticketId, status) {
  return mutate((s) => {
    const ticket = s.tickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    ticket.status = status;
    ticket.resolvedAt = status === 'resolved' ? new Date().toISOString() : null;
    if (status === 'resolved') {
      if (ticket.assetType === 'equipment') {
        const eq = s.equipment.find((e) => e.id === ticket.assetId);
        if (eq) eq.status = 'operational';
      }
      if (ticket.assetType === 'facility') {
        const fa = s.facilityAssets.find((a) => a.id === ticket.assetId);
        if (fa) fa.status = 'operational';
      }
    }
    return ticket;
  });
}

export function bookMember(classId, memberId) {
  return mutate((s) => {
    const cls = s.classes.find((c) => c.id === classId);
    if (!cls) return { ok: false, reason: 'Class not found.' };
    if (cls.bookings.includes(memberId)) return { ok: false, reason: 'Already booked into this class.' };
    if (cls.bookings.length >= cls.capacity) return { ok: false, reason: 'Class is full.' };
    cls.bookings.push(memberId);
    return { ok: true };
  });
}

export function cancelBooking(classId, memberId) {
  return mutate((s) => {
    const cls = s.classes.find((c) => c.id === classId);
    if (!cls) return false;
    cls.bookings = cls.bookings.filter((id) => id !== memberId);
    return true;
  });
}

export function deleteMember(memberId) {
  return mutate((s) => {
    s.members = s.members.filter((m) => m.id !== memberId);
    s.payments = s.payments.filter((p) => p.memberId !== memberId);
    s.checkins = s.checkins.filter((c) => c.memberId !== memberId);
    s.classes.forEach((c) => { c.bookings = c.bookings.filter((id) => id !== memberId); });
  });
}

export function nextId(prefix, collection) {
  const max = collection.reduce((acc, item) => {
    const n = Number(String(item.id).replace(/\D/g, '')) || 0;
    return Math.max(acc, n);
  }, 0);
  return `${prefix}${max + 1}`;
}

export { addMonths, clamp };
