/* Dashboard overview. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import { pageHead, kpiCard, badge, avatar, toast } from '../ui.js';
import { areaChart, barChart, donutChart, legend } from '../charts.js';
import {
  fmtMoney, fmtCompact, fmtDate, esc, daysUntil,
} from '../utils.js';
import { openRenewModal, expiryBadge } from './shared.js';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function revenueCard() {
  const series = store.revenueSeries(12);
  const total = series.reduce((acc, m) => acc + m.value, 0);
  const cur = store.currency();
  return `
    <div class="card span-2">
      <div class="card-head">
        <div>
          <div class="card-title">Revenue overview</div>
          <div class="card-sub">Collected payments · last 12 months</div>
        </div>
        <div class="flex center gap-12">
          <div class="right">
            <div class="num-font strong" style="font-size:19px">${fmtMoney(total, cur)}</div>
            <div class="small muted">12-month total</div>
          </div>
          <a class="link-more" href="#/billing">Billing ${icon('arrowRight', 13)}</a>
        </div>
      </div>
      <div class="card-body">
        ${areaChart({
          labels: series.map((m) => m.label),
          values: series.map((m) => m.value),
          height: 236,
          color: '#f05a28',
          axisFormat: (v) => fmtCompact(v, cur),
          format: (v) => fmtMoney(v, cur),
        })}
      </div>
    </div>`;
}

function mixCard() {
  const dist = store.planDistribution();
  const total = dist.reduce((acc, d) => acc + d.value, 0);
  return `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Membership mix</div>
          <div class="card-sub">Active members by plan</div>
        </div>
      </div>
      <div class="card-body">
        <div class="flex center gap-16 wrap">
          <div style="flex-shrink:0">${donutChart({
            data: dist, size: 168, thickness: 20,
            centerTitle: String(total), centerSub: 'active',
          })}</div>
          <div class="grow" style="min-width:150px">
            ${dist.map((d) => `
              <div class="mini-row">
                <span class="mr-l"><span class="legend-dot" style="background:${d.color}"></span>${esc(d.label)}</span>
                <span class="mr-r">${d.value}</span>
              </div>`).join('')}
          </div>
        </div>
      </div>
    </div>`;
}

function checkinsCard() {
  const hours = store.checkinsByHourToday();
  const today = store.todayCheckins();
  return `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Today's traffic</div>
          <div class="card-sub">Check-ins by hour · ${today.length} total</div>
        </div>
        <a class="link-more" href="#/checkin">Front desk ${icon('arrowRight', 13)}</a>
      </div>
      <div class="card-body">
        ${barChart({
          labels: hours.map((h) => h.label),
          values: hours.map((h) => h.value),
          height: 190,
          color: '#7a5af8',
          format: (v) => `${v} check-in${v === 1 ? '' : 's'}`,
        })}
      </div>
    </div>`;
}

function equipmentCard() {
  const eq = store.equipmentStats();
  const rows = [
    { label: 'Operational', value: eq.operational, tone: 'green', color: 'var(--green)' },
    { label: 'In maintenance', value: eq.maintenance, tone: 'amber', color: 'var(--amber)' },
    { label: 'Out of service', value: eq.outOfService, tone: 'red', color: 'var(--red)' },
  ];
  return `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Equipment health</div>
          <div class="card-sub">${eq.operational} of ${eq.total} assets operational</div>
        </div>
        <span class="badge ${eq.uptimePct >= 85 ? 'b-green' : eq.uptimePct >= 70 ? 'b-amber' : 'b-red'}">${eq.uptimePct}% uptime</span>
      </div>
      <div class="card-body">
        <div class="flex center gap-8 mb-16">
          <div style="flex:1">${`
            <div class="progress" style="height:9px;display:flex;gap:2px;background:var(--surface-3)">
              <i style="width:${(eq.operational / eq.total) * 100}%;background:var(--green);border-radius:99px 0 0 99px"></i>
              <i style="width:${(eq.maintenance / eq.total) * 100}%;background:var(--amber);border-radius:0"></i>
              <i style="width:${(eq.outOfService / eq.total) * 100}%;background:var(--red);border-radius:0 99px 99px 0"></i>
            </div>`}
          </div>
        </div>
        ${rows.map((r) => `
          <div class="mini-row">
            <span class="mr-l"><span class="condition-dot" style="background:${r.color}"></span>${r.label}</span>
            <span class="mr-r">${r.value}</span>
          </div>`).join('')}
        <div class="mini-row">
          <span class="mr-l muted">Service due (7 days)</span>
          <span class="mr-r" style="color:${eq.serviceDue ? 'var(--amber)' : 'inherit'}">${eq.serviceDue}</span>
        </div>
        <a class="btn btn-outline btn-sm btn-block mt-16" href="#/equipment">${icon('dumbbell', 15)} Manage equipment</a>
      </div>
    </div>`;
}

function ticketsCard() {
  const tickets = store.getState().tickets
    .filter((t) => t.status !== 'resolved')
    .sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority]))
    .slice(0, 4);
  return `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Open work orders</div>
          <div class="card-sub">${store.ticketStats().active} active · ${store.ticketStats().high} high priority</div>
        </div>
        <a class="link-more" href="#/maintenance">Board ${icon('arrowRight', 13)}</a>
      </div>
      <div class="card-body">
        ${tickets.length ? `<div class="list">${tickets.map((t) => `
          <div class="list-item">
            <span class="priority ${t.priority}" style="margin-left:2px"></span>
            <div class="li-main">
              <div class="li-title">${esc(t.title)}</div>
              <div class="li-sub">${esc(t.assetName)} · ${t.status === 'in-progress' ? 'In progress' : 'Open'}</div>
            </div>
            ${t.priority === 'high' ? badge('High', 'red', false) : badge(t.priority, 'slate', false)}
          </div>`).join('')}</div>`
          : '<div class="empty" style="padding:24px"><p>No open work orders. Nice work.</p></div>'}
      </div>
    </div>`;
}

function expiringCard() {
  const list = store.expiringMembers(14).slice(0, 6);
  return `
    <div class="card span-2">
      <div class="card-head">
        <div>
          <div class="card-title">Renewals due</div>
          <div class="card-sub">Memberships expiring within 14 days</div>
        </div>
        <a class="link-more" href="#/plans">All renewals ${icon('arrowRight', 13)}</a>
      </div>
      <div class="card-body" style="padding:0">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Member</th><th>Plan</th><th>Expires</th><th style="text-align:right">Action</th></tr></thead>
            <tbody>
              ${list.length ? list.map((m) => {
                const plan = store.planById(m.planId);
                return `<tr>
                  <td><div class="member-cell">${avatar(m.name, 'avatar-sm')}<div><div class="cell-name">${esc(m.name)}</div><div class="cell-sub">${esc(m.email)}</div></div></div></td>
                  <td><span class="plan-pill"><span class="pdot" style="background:${plan?.color || '#999'}"></span>${esc(plan?.name || '—')}</span></td>
                  <td>${expiryBadge(m)}</td>
                  <td style="text-align:right"><button class="btn btn-outline btn-xs" data-renew="${m.id}">${icon('refresh', 13)} Renew</button></td>
                </tr>`;
              }).join('') : `<tr><td colspan="4"><div class="empty" style="padding:26px"><p>No memberships expiring in the next two weeks.</p></div></td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
}

function classesCard() {
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const list = store.getState().classes.filter((c) => c.day === today);
  return `
    <div class="card">
      <div class="card-head">
        <div>
          <div class="card-title">Today's classes</div>
          <div class="card-sub">${today} · ${list.length} session${list.length === 1 ? '' : 's'}</div>
        </div>
        <a class="link-more" href="#/classes">Schedule ${icon('arrowRight', 13)}</a>
      </div>
      <div class="card-body">
        ${list.length ? `<div class="list">${list.map((c) => {
          const trainer = store.trainerById(c.trainerId);
          const fill = Math.round((c.bookings.length / c.capacity) * 100);
          return `<div class="list-item">
            <span class="li-icon t-orange" style="background:var(--brand-soft);color:var(--brand);font-size:11px;font-weight:700">${esc(c.time)}</span>
            <div class="li-main">
              <div class="li-title">${esc(c.name)}</div>
              <div class="li-sub">${esc(trainer?.name || 'Staff')} · ${esc(c.room)} · ${c.bookings.length}/${c.capacity}</div>
              <div class="mt-8">${`<div class="progress"><i style="width:${fill}%;background:${fill > 90 ? 'var(--red)' : 'var(--brand)'}"></i></div>`}</div>
            </div>
          </div>`;
        }).join('')}</div>` : '<div class="empty" style="padding:30px"><p>No classes scheduled today.</p></div>'}
      </div>
    </div>`;
}

function activityCard() {
  const items = store.recentActivity(6);
  return `
    <div class="card span-3">
      <div class="card-head">
        <div>
          <div class="card-title">Latest activity</div>
          <div class="card-sub">Check-ins, payments, work orders and sign-ups</div>
        </div>
      </div>
      <div class="card-body">
        <div class="timeline">
          ${items.map((a) => `
            <div class="tl-item ${a.tone}">
              <div class="tl-title">${esc(a.title)}</div>
              <div class="tl-sub">${esc(a.sub)} · ${new Date(a.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
            </div>`).join('')}
        </div>
      </div>
    </div>`;
}

export default {
  title: 'Dashboard',
  render(root) {
    const k = store.kpis();
    const cur = store.currency();
    const ownerFirst = (store.getState().settings.owner || 'there').split(' ')[0];
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    root.innerHTML = `
      ${pageHead({
        eyebrow: today,
        title: `${greeting()}, ${ownerFirst}`,
        sub: `Here's what's happening at ${esc(store.getState().settings.gymName)} today.`,
        actions: `
          <a class="btn btn-outline" href="#/reports">${icon('chart', 15)} Reports</a>
          <a class="btn btn-outline" href="#/members?add=1">${icon('userPlus', 15)} Add member</a>
          <a class="btn btn-primary" href="#/checkin">${icon('scan', 15)} New check-in</a>
        `,
      })}

      ${k.high > 0 || k.expiring7 > 0 ? `
        <div class="alert-banner ${k.high > 0 ? 'danger' : ''}">
          ${icon(k.high > 0 ? 'alert' : 'clock', 16)}
          <span>${k.high > 0 ? `<b>${k.high} high-priority work order${k.high === 1 ? '' : 's'}</b> need attention.` : ''}
          ${k.high > 0 && k.expiring7 > 0 ? ' ' : ''}
          ${k.expiring7 > 0 ? `<b>${k.expiring7} membership${k.expiring7 === 1 ? '' : 's'}</b> expire within 7 days.` : ''}</span>
          <a class="ab-link" href="${k.high > 0 ? '#/maintenance' : '#/plans'}">Review</a>
        </div>` : ''}

      <div class="grid grid-kpi">
        ${kpiCard({
          label: 'Active members', value: k.active, iconName: 'users', tone: 'orange',
          sub: `${k.total} total · ${k.frozen} frozen`,
          trend: k.newThisMonth ? { dir: 'up', text: `+${k.newThisMonth} new` } : null,
        })}
        ${kpiCard({
          label: 'Monthly recurring revenue', value: fmtMoney(k.mrr, cur), iconName: 'trendUp', tone: 'green',
          sub: `from ${k.active} active plans`,
        })}
        ${kpiCard({
          label: 'Revenue this month', value: fmtMoney(k.collectedThisMonth, cur), iconName: 'billing', tone: 'blue',
          sub: 'vs. last month',
          trend: { dir: k.revenueDelta >= 0 ? 'up' : 'down', text: `${k.revenueDelta >= 0 ? '+' : ''}${k.revenueDelta}%` },
        })}
        ${kpiCard({
          label: 'Check-ins today', value: k.todayCheckins, iconName: 'scan', tone: 'violet',
          sub: `${k.currentlyIn} in the gym now`,
        })}
        ${kpiCard({
          label: 'Expiring this week', value: k.expiring7, iconName: 'card', tone: 'amber',
          sub: 'renewals to action',
        })}
        ${kpiCard({
          label: 'Equipment uptime', value: `${k.uptimePct}%`, iconName: 'dumbbell',
          tone: k.uptimePct >= 85 ? 'green' : 'amber',
          sub: `${k.outOfService} out of service · ${k.serviceDue} service due`,
        })}
      </div>

      <div class="dash-grid">
        ${revenueCard()}
        ${mixCard()}
        ${checkinsCard()}
        ${equipmentCard()}
        ${ticketsCard()}
        ${expiringCard()}
        ${classesCard()}
        ${activityCard()}
      </div>
    `;

    root.onclick = (e) => {
      const btn = e.target.closest('[data-renew]');
      if (btn) {
        e.preventDefault();
        openRenewModal(btn.dataset.renew);
      }
    };
  },
};
