/* Membership plans and renewals. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, badge, avatar, toast, openModal, confirmDialog,
} from '../ui.js';
import {
  fmtMoney, fmtDate, fmtNumber, esc, daysUntil, csvDownload, todayISO,
} from '../utils.js';
import { planOptions, openRenewModal, expiryBadge } from './shared.js';

function openPlanForm(planId = null) {
  const plan = planId ? store.planById(planId) : null;
  const content = `
    <form id="planForm">
      <div class="form-grid">
        <div class="field full"><label>Plan name <span class="req">*</span></label><input class="input" name="name" required value="${esc(plan?.name || '')}" placeholder="e.g. Performance" /></div>
        <div class="field"><label>Price <span class="req">*</span></label><input class="input" type="number" min="0" step="1" name="price" required value="${plan?.price ?? 79}" /></div>
        <div class="field"><label>Duration (days) <span class="req">*</span></label><input class="input" type="number" min="1" step="1" name="durationDays" required value="${plan?.durationDays ?? 30}" /></div>
        <div class="field">
          <label>Billing type</label>
          <select class="select w-full" name="type">
            <option value="recurring" ${plan?.type !== 'day' ? 'selected' : ''}>Recurring membership</option>
            <option value="day" ${plan?.type === 'day' ? 'selected' : ''}>Single visit / day pass</option>
          </select>
        </div>
        <div class="field"><label>Accent colour</label><input class="input" type="color" name="color" value="${esc(plan?.color || '#0e9f6e')}" style="height:36px;padding:4px" /></div>
        <div class="field full"><label>Tagline</label><input class="input" name="tagline" value="${esc(plan?.tagline || '')}" placeholder="Short value proposition" /></div>
        <div class="field full"><label>Perks (one per line)</label><textarea class="textarea" name="perks" placeholder="Unlimited gym access&#10;Locker room access&#10;2 guest passes">${esc((plan?.perks || []).join('\n'))}</textarea></div>
        <div class="field full">
          <label class="check"><input type="checkbox" name="popular" ${plan?.popular ? 'checked' : ''} /> Mark as most popular</label>
        </div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} ${plan ? 'Save plan' : 'Create plan'}</button>
      </div>
    </form>`;

  openModal({
    title: plan ? 'Edit membership plan' : 'New membership plan',
    subtitle: plan ? `${plan.name} · ${fmtMoney(plan.price, store.currency())}` : 'Define pricing, duration and benefits.',
    content,
    size: 'lg',
    onMount: (el, close) => {
      el.querySelector('#planForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('Plan name is required.', 'error'); return; }
        const perks = String(fd.get('perks') || '').split('\n').map((p) => p.trim()).filter(Boolean);
        const data = {
          name,
          price: Number(fd.get('price')) || 0,
          durationDays: Math.max(1, Number(fd.get('durationDays')) || 30),
          type: fd.get('type'),
          color: fd.get('color'),
          tagline: String(fd.get('tagline') || ''),
          perks,
          popular: fd.get('popular') === 'on',
        };
        if (plan) {
          store.mutate((s) => {
            const target = s.plans.find((p) => p.id === plan.id);
            if (target) Object.assign(target, data);
          });
          toast('Plan updated', 'success');
        } else {
          const id = store.nextId('p', store.getState().plans);
          store.mutate((s) => s.plans.push({ id, ...data }));
          toast(`${name} plan created`, 'success');
        }
        close();
      });
    },
  });
}

export default {
  title: 'Memberships',
  render(root) {
    const s = store.getState();
    const cur = store.currency();
    const stats = store.memberStats();
    const planCards = s.plans.map((p) => {
      const count = store.membersOnPlan(p.id).length;
      const mrr = count * store.monthlyValue(p);
      return `
        <div class="card plan-card">
          <div class="accent-bar" style="background:${p.color}"></div>
          ${p.popular ? '<span class="popular-tag">Popular</span>' : ''}
          <div class="plan-name"><span class="pdot" style="background:${p.color};width:9px;height:9px;border-radius:3px;display:inline-block"></span>${esc(p.name)}</div>
          <div class="plan-price">${fmtMoney(p.price, cur)} <span>/ ${p.durationDays === 1 ? 'day' : `${p.durationDays} days`}</span></div>
          <div class="plan-meta">
            <span><b>${count}</b> active</span>
            <span><b>${fmtMoney(mrr, cur)}</b> MRR</span>
          </div>
          <ul class="perks">
            ${(p.perks || []).map((perk) => `<li>${icon('check', 13)}${esc(perk)}</li>`).join('')}
          </ul>
          <div class="flex gap-8 mt-16">
            <button class="btn btn-outline btn-sm grow" data-action="edit-plan" data-id="${p.id}">${icon('edit', 14)} Edit plan</button>
            <a class="btn btn-ghost btn-sm" href="#/members" title="View members on plan">${icon('users', 14)} ${count}</a>
          </div>
        </div>`;
    }).join('');

    const expiring = store.activeMembers()
      .filter((m) => daysUntil(m.expiresAt) <= 30)
      .sort((a, b) => daysUntil(a.expiresAt) - daysUntil(b.expiresAt));
    const overdue = store.overdueMembers();
    const renewalRows = [...expiring, ...overdue].slice(0, 14);

    root.innerHTML = `
      ${pageHead({
        title: 'Memberships',
        sub: 'Plans, pricing and the renewal pipeline for every active member.',
        actions: `
          <button class="btn btn-outline" data-action="export-plans">${icon('download', 15)} Export</button>
          <button class="btn btn-primary" data-action="add-plan">${icon('plus', 15)} New plan</button>`,
      })}

      <div class="stat-strip">
        <span class="strip-item"><b>${s.plans.length}</b> plans</span>
        <span class="strip-item"><b>${stats.active}</b> active members</span>
        <span class="strip-item"><b>${fmtMoney(stats.mrr, cur)}</b> monthly recurring</span>
        <span class="strip-item"><span class="dot" style="background:var(--amber)"></span><b>${stats.expiring7}</b> expiring in 7 days</span>
        <span class="strip-item"><span class="dot" style="background:var(--red)"></span><b>${overdue.length}</b> lapsed</span>
      </div>

      <div class="grid grid-4 mb-20">${planCards}</div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Renewal pipeline</div>
            <div class="card-sub">Expiring within 30 days and recently lapsed memberships</div>
          </div>
          <span class="badge b-amber">${expiring.length} expiring</span>
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Member</th><th>Plan</th><th>Status</th><th>Expiry</th><th>Days</th><th style="text-align:right">Action</th></tr></thead>
              <tbody>
                ${renewalRows.length ? renewalRows.map((m) => {
                  const plan = store.planById(m.planId);
                  const d = daysUntil(m.expiresAt);
                  return `<tr class="clickable" data-open="${m.id}">
                    <td><div class="member-cell">${avatar(m.name, 'avatar-sm')}<div><div class="cell-name">${esc(m.name)}</div><div class="cell-sub">${esc(m.email)}</div></div></div></td>
                    <td><span class="plan-pill"><span class="pdot" style="background:${plan?.color || '#999'}"></span>${esc(plan?.name || '—')}</span></td>
                    <td>${badge(m.status[0].toUpperCase() + m.status.slice(1), m.status === 'active' ? 'green' : 'red')}</td>
                    <td>${expiryBadge(m)}</td>
                    <td class="muted">${d >= 0 ? `${d} left` : `${Math.abs(d)} overdue`}</td>
                    <td style="text-align:right">
                      <button class="btn btn-primary btn-xs" data-renew="${m.id}">${icon('refresh', 12)} Renew</button>
                    </td>
                  </tr>`;
                }).join('') : '<tr><td colspan="6"><div class="empty" style="padding:30px"><p>No renewals due in the next 30 days.</p></div></td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    root.onclick = (e) => {
      const planBtn = e.target.closest('[data-action="edit-plan"]');
      if (planBtn) { openPlanForm(planBtn.dataset.id); return; }
      if (e.target.closest('[data-action="add-plan"]')) { openPlanForm(); return; }
      if (e.target.closest('[data-action="export-plans"]')) {
        const rows = [['Plan', 'Price', 'Duration (days)', 'Active members', 'MRR']];
        s.plans.forEach((p) => {
          const count = store.membersOnPlan(p.id).length;
          rows.push([p.name, p.price, p.durationDays, count, count * store.monthlyValue(p)]);
        });
        csvDownload(`ironpulse-plans-${todayISO()}.csv`, rows);
        toast('Plan report exported', 'success');
        return;
      }
      const renewBtn = e.target.closest('[data-renew]');
      if (renewBtn) { e.stopPropagation(); openRenewModal(renewBtn.dataset.renew); return; }
      const row = e.target.closest('[data-open]');
      if (row) { window.location.hash = `#/members?member=${row.dataset.open}`; }
    };
  },
};
