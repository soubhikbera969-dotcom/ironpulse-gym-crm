/* Reports and analytics. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import { pageHead, kpiCard, badge, progressBar } from '../ui.js';
import {
  fmtMoney, fmtCompact, fmtNumber, fmtPct, esc, csvDownload, todayISO, sum,
} from '../utils.js';
import { areaChart, barChart, donutChart, legend } from '../charts.js';

export default {
  title: 'Reports',
  render(root) {
    const s = store.getState();
    const cur = store.currency();
    const k = store.kpis();
    const rev = store.revenueSeries(12);
    const revenueTotal = rev.reduce((acc, m) => acc + m.value, 0);
    const avgMonthly = Math.round(revenueTotal / 12);
    const growth = store.membershipGrowth(12);
    const newSignups = growth.reduce((acc, m) => acc + m.newSignups, 0);
    const dist = store.planDistribution();
    const heat = store.checkinHeatByWeekday();
    const classes = s.classes
      .map((c) => ({
        name: c.name,
        day: c.day,
        trainer: store.trainerById(c.trainerId)?.name || 'Staff',
        booked: c.bookings.length,
        capacity: c.capacity,
        pct: Math.round((c.bookings.length / c.capacity) * 100),
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 6);
    const retention = s.members.length ? Math.round((k.active / s.members.length) * 100) : 0;
    const eq = store.equipmentStats();
    const eqStatus = [
      { label: 'Operational', value: eq.operational, color: 'var(--green)' },
      { label: 'In maintenance', value: eq.maintenance, color: 'var(--amber)' },
      { label: 'Out of service', value: eq.outOfService, color: 'var(--red)' },
    ];
    const conditions = ['Excellent', 'Good', 'Fair', 'Poor'].map((c) => ({
      label: c,
      value: s.equipment.filter((e) => e.condition === c).length,
    }));

    root.innerHTML = `
      ${pageHead({
        title: 'Reports',
        sub: 'Business intelligence across revenue, membership, attendance and assets.',
        actions: `<button class="btn btn-outline" data-action="export">${icon('download', 15)} Export summary</button>`,
      })}

      <div class="grid grid-kpi">
        ${kpiCard({ label: 'Revenue (12 mo)', value: fmtMoney(revenueTotal, cur), iconName: 'billing', tone: 'green', sub: 'collected' })}
        ${kpiCard({ label: 'Avg. monthly revenue', value: fmtMoney(avgMonthly, cur), iconName: 'trendUp', tone: 'blue', sub: 'trailing year' })}
        ${kpiCard({ label: 'Active members', value: k.active, iconName: 'users', tone: 'orange', sub: `${retention}% of database` })}
        ${kpiCard({ label: 'New signups', value: newSignups, iconName: 'userPlus', tone: 'violet', sub: 'last 12 months' })}
        ${kpiCard({ label: 'Class fill rate', value: `${k.classAttendance}%`, iconName: 'calendar', tone: 'amber', sub: 'booked vs capacity' })}
        ${kpiCard({ label: 'Equipment uptime', value: `${eq.uptimePct}%`, iconName: 'dumbbell', tone: eq.uptimePct >= 85 ? 'green' : 'amber', sub: `${eq.total} assets` })}
      </div>

      <div class="dash-grid">
        <div class="card span-2">
          <div class="card-head">
            <div><div class="card-title">Revenue performance</div><div class="card-sub">Monthly collected payments</div></div>
            <span class="badge b-green">${fmtMoney(revenueTotal, cur)} total</span>
          </div>
          <div class="card-body">
            ${areaChart({
              labels: rev.map((m) => m.label), values: rev.map((m) => m.value),
              height: 232, color: '#0e9f6e',
              axisFormat: (v) => fmtCompact(v, cur), format: (v) => fmtMoney(v, cur),
            })}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><div class="card-title">Plan distribution</div><div class="card-sub">Active members by plan</div></div></div>
          <div class="card-body">
            <div class="flex center gap-12" style="flex-direction:column">
              ${donutChart({ data: dist, size: 160, thickness: 20, centerTitle: String(k.active), centerSub: 'active' })}
              ${legend(dist)}
            </div>
          </div>
        </div>

        <div class="card span-2">
          <div class="card-head">
            <div><div class="card-title">Membership growth</div><div class="card-sub">Cumulative members and new signups</div></div>
            <span class="badge b-blue">+${newSignups} in 12 months</span>
          </div>
          <div class="card-body">
            ${areaChart({
              labels: growth.map((m) => m.label), values: growth.map((m) => m.total),
              height: 216, color: '#7a5af8',
              format: (v) => `${v} members`,
            })}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><div class="card-title">Check-ins by weekday</div><div class="card-sub">All recorded visits</div></div></div>
          <div class="card-body">
            ${barChart({
              labels: heat.map((h) => h.label), values: heat.map((h) => h.value),
              height: 190, color: '#2563eb',
              format: (v) => `${v} visits`,
            })}
          </div>
        </div>

        <div class="card span-2">
          <div class="card-head">
            <div><div class="card-title">Class popularity</div><div class="card-sub">Top sessions by fill rate</div></div>
            <a class="link-more" href="#/classes">Schedule ${icon('arrowRight', 13)}</a>
          </div>
          <div class="card-body">
            ${classes.map((c) => `
              <div style="margin-bottom:13px">
                <div class="flex between center mb-4" style="margin-bottom:5px">
                  <span class="small"><b>${esc(c.name)}</b> <span class="muted">· ${esc(c.day)} · ${esc(c.trainer)}</span></span>
                  <span class="small muted">${c.booked}/${c.capacity} · ${c.pct}%</span>
                </div>
                ${progressBar(c.pct, c.pct >= 90 ? 'red' : c.pct >= 60 ? 'amber' : 'green')}
              </div>`).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><div><div class="card-title">Equipment health</div><div class="card-sub">Fleet status and condition</div></div></div>
          <div class="card-body">
            ${eqStatus.map((row) => `
              <div class="flex between center mb-4" style="margin-bottom:6px"><span class="small">${row.label}</span><span class="small strong">${row.value}</span></div>
              <div class="mb-12">${progressBar(eq.total ? Math.round((row.value / eq.total) * 100) : 0, row.label === 'Operational' ? 'green' : row.label === 'In maintenance' ? 'amber' : 'red')}</div>
            `).join('')}
            <div class="section-title" style="margin-top:6px">Condition</div>
            <div class="amenities">${conditions.map((c) => `<span class="chip">${c.label}: <b style="margin-left:2px">${c.value}</b></span>`).join('')}</div>
          </div>
        </div>

        <div class="card span-3">
          <div class="card-head"><div><div class="card-title">Operational snapshot</div><div class="card-sub">Key health indicators across the club</div></div></div>
          <div class="card-body">
            <div class="grid grid-4">
              <div class="info-cell" style="border-radius:12px;border:1px solid var(--border)"><div class="ic-label">Member retention</div><div class="ic-val">${retention}% active</div></div>
              <div class="info-cell" style="border-radius:12px;border:1px solid var(--border)"><div class="ic-label">Expiring in 30 days</div><div class="ic-val">${store.expiringMembers(30).length} members</div></div>
              <div class="info-cell" style="border-radius:12px;border:1px solid var(--border)"><div class="ic-label">Open work orders</div><div class="ic-val">${store.ticketStats().active} active</div></div>
              <div class="info-cell" style="border-radius:12px;border:1px solid var(--border)"><div class="ic-label">Inspections due (7 days)</div><div class="ic-val">${s.facilityAssets.filter((a) => { const d = Math.round((new Date(`${a.nextInspection}T00:00:00`) - new Date()) / 86400000); return d >= 0 && d <= 7; }).length} assets</div></div>
            </div>
          </div>
        </div>
      </div>
    `;

    root.onclick = (e) => {
      if (!e.target.closest('[data-action="export"]')) return;
      const rows = [['Report', 'Value']];
      rows.push(['Revenue (12 months)', revenueTotal]);
      rows.push(['Avg monthly revenue', avgMonthly]);
      rows.push(['Active members', k.active]);
      rows.push(['Total members', s.members.length]);
      rows.push(['Retention %', retention]);
      rows.push(['New signups (12 months)', newSignups]);
      rows.push(['Class fill %', k.classAttendance]);
      rows.push(['Equipment uptime %', eq.uptimePct]);
      rows.push(['Open work orders', store.ticketStats().active]);
      rows.push([]);
      rows.push(['Month', 'Revenue', 'Members', 'New signups']);
      rev.forEach((m, i) => rows.push([m.key, m.value, growth[i]?.total || '', growth[i]?.newSignups || '']));
      csvDownload(`ironpulse-report-${todayISO()}.csv`, rows);
    };
  },
};
