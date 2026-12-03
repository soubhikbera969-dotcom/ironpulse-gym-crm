/* Shared view utilities: option builders, expiry badges, renewal & ticket modals. */

import * as store from '../store.js';
import {
  esc, fmtDate, fmtMoney, daysUntil, todayISO, addDays,
} from '../utils.js';
import { icon } from '../icons.js';
import {
  badge, toast, openModal, conditionBadge,
} from '../ui.js';

export const planOptions = (selected = '') => store.getState().plans.map((p) => `
  <option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)} — ${fmtMoney(p.price)} / ${p.durationDays === 1 ? 'day' : `${p.durationDays} days`}</option>
`).join('');

export const trainerOptions = (selected = '', includeEmpty = true) => `
  ${includeEmpty ? `<option value="">Unassigned</option>` : ''}
  ${store.getState().trainers.map((t) => `<option value="${t.id}" ${t.id === selected ? 'selected' : ''}>${esc(t.name)} — ${esc(t.specialty)}</option>`).join('')}
`;

export const memberOptions = (selected = '') => store.getState().members
  .slice()
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((m) => `<option value="${m.id}" ${m.id === selected ? 'selected' : ''}>${esc(m.name)} · ${m.status}</option>`)
  .join('');

export const staffOptions = (selected = '') => `
  <option value="">Unassigned</option>
  ${store.getState().staff.map((s) => `
  <option value="${esc(s.name)} (${esc(s.role)})" ${selected === `${s.name} (${s.role})` ? 'selected' : ''}>${esc(s.name)} — ${esc(s.role)}</option>
`).join('')}`;

export const zoneOptions = (selected = '') => `
  <option value="">No zone</option>
  ${store.getState().zones.map((z) => `
  <option value="${z.id}" ${z.id === selected ? 'selected' : ''}>${esc(z.name)}</option>
`).join('')}`;

export const equipmentOptions = (selected = '') => store.getState().equipment.map((e) => `
  <option value="${e.id}" ${e.id === selected ? 'selected' : ''}>${esc(e.name)} — ${esc(e.brand)}</option>
`).join('');

export const facilityOptions = (selected = '') => store.getState().facilityAssets.map((a) => `
  <option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)} — ${esc(store.zoneById(a.zoneId)?.name || '')}</option>
`).join('');

export function expiryBadge(member) {
  if (!member) return '';
  if (member.status === 'expired') {
    const d = Math.abs(daysUntil(member.expiresAt));
    return badge(`${d}d overdue`, 'red');
  }
  if (member.status === 'frozen') return badge('Frozen', 'blue');
  const d = daysUntil(member.expiresAt);
  if (d < 0) return badge(`${Math.abs(d)}d overdue`, 'red');
  if (d <= 7) return badge(`${d}d left`, 'amber');
  return badge(fmtDate(member.expiresAt, { year: undefined }), 'slate', false);
}

export function serviceBadge(iso) {
  const d = daysUntil(iso);
  if (d < 0) return badge(`${Math.abs(d)}d overdue`, 'red');
  if (d === 0) return badge('Due today', 'amber');
  if (d <= 7) return badge(`In ${d}d`, 'amber');
  return badge(fmtDate(iso, { year: undefined }), 'slate', false);
}

export function conditionCell(condition) {
  return conditionBadge(condition);
}

/* ---------------- renew membership modal ---------------- */
export function openRenewModal(memberId) {
  const member = store.memberById(memberId);
  if (!member) return;
  const plans = store.getState().plans;
  const currentPlan = store.planById(member.planId);
  const content = `
    <form id="renewForm">
      <div class="form-grid">
        <div class="field full">
          <label>Member</label>
          <input class="input" value="${esc(member.name)} · ${esc(member.email)}" disabled />
        </div>
        <div class="field">
          <label>Membership plan <span class="req">*</span></label>
          <select class="select w-full" name="planId" id="renewPlan">${planOptions(member.planId)}</select>
        </div>
        <div class="field">
          <label>Payment method</label>
          <select class="select w-full" name="method">
            <option>Card</option><option>ACH</option><option>Cash</option>
          </select>
        </div>
        <div class="field full">
          <div class="alert-banner" style="margin:0" id="renewPreview"></div>
        </div>
        <div class="field full">
          <span class="help">Renewing extends from the current expiry date when the membership is still active, otherwise it starts today. A paid invoice is created automatically.</span>
        </div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} Renew membership</button>
      </div>
    </form>`;

  openModal({
    title: 'Renew membership',
    subtitle: `${member.name} · current plan ${currentPlan?.name || '—'}`,
    content,
    onMount: (el, close) => {
      const select = el.querySelector('#renewPlan');
      const preview = el.querySelector('#renewPreview');
      const update = () => {
        const plan = store.planById(select.value);
        if (!plan) return;
        const base = daysUntil(member.expiresAt) > 0 ? member.expiresAt : todayISO();
        preview.innerHTML = `
          ${icon('info', 15)}
          <span>New expiry: <b>${fmtDate(addDays(base, plan.durationDays))}</b> &nbsp;·&nbsp; Charge today: <b>${fmtMoney(plan.price, store.currency())}</b> for ${esc(plan.name)}</span>`;
      };
      select.addEventListener('change', update);
      update();

      el.querySelector('#renewForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const planId = select.value;
        const method = el.querySelector('[name="method"]').value;
        const result = store.renewMembership(member.id, planId, { method });
        close();
        if (result) toast(`${member.name} renewed on ${result.member ? store.planById(result.member.planId)?.name : 'plan'}`, 'success');
      });
    },
  });
}

/* ---------------- work order / ticket modal ---------------- */
export function openTicketModal({ assetType = 'equipment', assetId = '', title = '' } = {}) {
  const content = `
    <form id="ticketForm">
      <div class="form-grid">
        <div class="field full">
          <label>Issue title <span class="req">*</span></label>
          <input class="input" name="title" required placeholder="e.g. Treadmill belt slipping" value="${esc(title)}" />
        </div>
        <div class="field">
          <label>Asset type</label>
          <select class="select w-full" name="assetType" id="ticketAssetType">
            <option value="equipment" ${assetType === 'equipment' ? 'selected' : ''}>Gym equipment</option>
            <option value="facility" ${assetType === 'facility' ? 'selected' : ''}>Facility / building</option>
          </select>
        </div>
        <div class="field">
          <label>Asset</label>
          <select class="select w-full" name="assetId" id="ticketAsset">${
            assetType === 'facility' ? facilityOptions(assetId) : equipmentOptions(assetId)
          }</select>
        </div>
        <div class="field">
          <label>Priority</label>
          <select class="select w-full" name="priority">
            <option value="high">High — unsafe / blocks members</option>
            <option value="medium" selected>Medium</option>
            <option value="low">Low — cosmetic / can wait</option>
          </select>
        </div>
        <div class="field">
          <label>Assign to</label>
          <select class="select w-full" name="assignee">${staffOptions('Ryan Cole (Equipment Technician)')}</select>
        </div>
        <div class="field full">
          <label>Description</label>
          <textarea class="textarea" name="description" placeholder="What's wrong, when it started, anything already tried…"></textarea>
        </div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('wrench', 15)} Create work order</button>
      </div>
    </form>`;

  openModal({
    title: 'New work order',
    subtitle: 'Track a repair or facility issue through to resolution.',
    content,
    onMount: (el, close) => {
      const typeSel = el.querySelector('#ticketAssetType');
      const assetSel = el.querySelector('#ticketAsset');
      typeSel.addEventListener('change', () => {
        assetSel.innerHTML = typeSel.value === 'facility' ? facilityOptions() : equipmentOptions();
      });
      el.querySelector('#ticketForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        store.createTicket({
          title: fd.get('title'),
          assetType: fd.get('assetType'),
          assetId: fd.get('assetId'),
          priority: fd.get('priority'),
          assignee: fd.get('assignee'),
          description: fd.get('description'),
        });
        close();
        toast('Work order created', 'success');
      });
    },
  });
}

/* ---------------- simple equipment service modal ---------------- */
export function openServiceModal(equipmentId) {
  const eq = store.equipmentById(equipmentId);
  if (!eq) return;
  const content = `
    <form id="serviceForm">
      <div class="form-grid">
        <div class="field full">
          <label>Asset</label>
          <input class="input" value="${esc(eq.name)} · ${esc(eq.brand)} ${esc(eq.model)}" disabled />
        </div>
        <div class="field">
          <label>Service date</label>
          <input class="input" type="date" name="date" value="${todayISO()}" />
        </div>
        <div class="field">
          <label>Technician</label>
          <input class="input" name="tech" value="Ryan Cole" />
        </div>
        <div class="field">
          <label>Cost</label>
          <input class="input" type="number" name="cost" min="0" step="1" value="0" />
        </div>
        <div class="field">
          <label>Next service in</label>
          <select class="select w-full" name="interval">
            <option value="30">30 days</option>
            <option value="60">60 days</option>
            <option value="90" selected>90 days</option>
            <option value="180">6 months</option>
          </select>
        </div>
        <div class="field full">
          <label>Service notes</label>
          <textarea class="textarea" name="notes" placeholder="Work performed, parts replaced…"></textarea>
        </div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} Log service</button>
      </div>
    </form>`;

  openModal({
    title: 'Log equipment service',
    subtitle: `${eq.name} · ${eq.status === 'maintenance' ? 'will be returned to service' : 'scheduled maintenance'}`,
    content,
    onMount: (el, close) => {
      el.querySelector('#serviceForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        store.logEquipmentService(eq.id, {
          date: fd.get('date'),
          tech: fd.get('tech'),
          cost: fd.get('cost'),
          notes: fd.get('notes'),
          intervalDays: Number(fd.get('interval')),
        });
        close();
        toast(`Service logged for ${eq.name}`, 'success');
      });
    },
  });
}
