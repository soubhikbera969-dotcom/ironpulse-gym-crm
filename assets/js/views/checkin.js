/* Front desk check-in terminal. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import { pageHead, avatar, badge, toast, progressBar } from '../ui.js';
import {
  fmtClock, esc, daysUntil, fmtPct, clamp,
} from '../utils.js';
import { openRenewModal, expiryBadge } from './shared.js';

const ui = { q: '' };

function matchMembers(q) {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  return store.getState().members
    .filter((m) => [m.name, m.email, m.phone, m.id].join(' ').toLowerCase().includes(needle))
    .slice(0, 6);
}

function resultsHTML() {
  const list = matchMembers(ui.q);
  if (!ui.q.trim()) {
    return `<div class="empty" style="padding:26px 10px">
      <div class="empty-ic">${icon('search', 22)}</div>
      <h3>Find a member</h3>
      <p>Type a name, email or phone number to check them in. Expired memberships are blocked automatically.</p>
    </div>`;
  }
  if (!list.length) {
    return `<div class="empty" style="padding:26px 10px"><h3>No match</h3><p>No member found for “${esc(ui.q)}”.</p>
      <a class="btn btn-outline btn-sm" href="#/members?add=1">${icon('userPlus', 14)} Add as new member</a></div>`;
  }
  return `<div class="result-list">${list.map((m) => {
    const plan = store.planById(m.planId);
    const already = store.checkedInToday(m.id);
    const blocked = m.status !== 'active';
    return `<div class="result-row">
      ${avatar(m.name)}
      <div class="rr-main">
        <div class="rr-name">${esc(m.name)} ${badge(m.status[0].toUpperCase() + m.status.slice(1), m.status === 'active' ? 'green' : m.status === 'frozen' ? 'blue' : 'red', false)}</div>
        <div class="rr-sub">${esc(plan?.name || '—')} · ${already ? 'Checked in today' : esc(m.email)}</div>
      </div>
      ${already
        ? `<span class="badge b-green">${icon('check', 12)} In today</span>`
        : blocked
          ? `<button class="btn btn-outline btn-sm" data-renew="${m.id}">${icon('refresh', 14)} Renew</button>`
          : `<button class="btn btn-primary btn-sm" data-checkin="${m.id}">${icon('scan', 14)} Check in</button>`}
    </div>`;
  }).join('')}</div>`;
}

export default {
  title: 'Front Desk',
  render(root) {
    const s = store.getState();
    const today = store.todayCheckins();
    const inside = store.currentlyInGym();
    const capacity = s.settings.capacity || 180;
    const fill = clamp(Math.round((inside / capacity) * 100), 0, 100);
    const peak = (() => {
      const buckets = {};
      today.forEach((c) => {
        const h = new Date(c.at).getHours();
        buckets[h] = (buckets[h] || 0) + 1;
      });
      const top = Object.entries(buckets).sort((a, b) => b[1] - a[1])[0];
      return top ? `${top[0]}:00` : '—';
    })();

    root.innerHTML = `
      ${pageHead({
        title: 'Front desk',
        sub: 'Fast member check-in with automatic membership validation.',
        actions: `<a class="btn btn-outline" href="#/members?add=1">${icon('userPlus', 15)} New member</a>`,
      })}

      <div class="grid grid-kpi" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:18px">
        <div class="kpi"><div class="kpi-top"><span class="kpi-label">Check-ins today</span><span class="kpi-icon t-green">${icon('scan', 17)}</span></div><div class="kpi-value">${today.length}</div><div class="kpi-foot">Across all access methods</div></div>
        <div class="kpi"><div class="kpi-top"><span class="kpi-label">In the gym now</span><span class="kpi-icon t-orange">${icon('activity', 17)}</span></div><div class="kpi-value">${inside}</div><div class="kpi-foot">${fmtPct(fill)} of ${capacity} capacity</div></div>
        <div class="kpi"><div class="kpi-top"><span class="kpi-label">Peak hour</span><span class="kpi-icon t-violet">${icon('clock', 17)}</span></div><div class="kpi-value">${peak}</div><div class="kpi-foot">Busiest check-in window</div></div>
        <div class="kpi"><div class="kpi-top"><span class="kpi-label">Floor utilisation</span><span class="kpi-icon t-blue">${icon('target', 17)}</span></div><div class="kpi-value">${fmtPct(fill)}</div><div class="kpi-foot">${progressBar(fill, fill > 85 ? 'red' : fill > 60 ? 'amber' : 'green')}</div></div>
      </div>

      <div class="checkin-grid">
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">Member check-in</div><div class="card-sub">Scan fob or search manually · ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</div></div>
          </div>
          <div class="card-body">
            <div class="scanner">
              <div class="scan-ring">${icon('scan', 30)}</div>
              <div class="scan-input">
                <input id="checkinSearch" type="search" placeholder="Search member name or scan…" value="${esc(ui.q)}" autocomplete="off" />
                <button class="scan-btn" tabindex="-1" aria-label="Search">${icon('search', 17)}</button>
              </div>
            </div>
            <div id="checkResults">${resultsHTML()}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div><div class="card-title">Today's arrivals</div><div class="card-sub">${today.length} check-in${today.length === 1 ? '' : 's'} · live feed</div></div>
            <span class="badge b-green"><span class="dot"></span>Live</span>
          </div>
          <div class="card-body" style="padding-top:4px">
            <div class="live-feed">
              ${today.length ? `<div class="list">${today.slice(0, 14).map((c) => {
                const m = store.memberById(c.memberId);
                if (!m) return '';
                return `<div class="list-item">
                  <span class="feed-time">${fmtClock(c.at)}</span>
                  ${avatar(m.name, 'avatar-sm')}
                  <div class="li-main">
                    <div class="li-title">${esc(m.name)}</div>
                    <div class="li-sub">${esc(store.planById(m.planId)?.name || '—')} · ${esc(c.method)}</div>
                  </div>
                </div>`;
              }).join('')}</div>` : '<div class="empty" style="padding:30px"><p>No check-ins yet today.</p></div>'}
            </div>
          </div>
        </div>
      </div>
    `;

    const input = root.querySelector('#checkinSearch');
    if (!ui.q) setTimeout(() => input?.focus(), 80);

    const paint = () => {
      root.querySelector('#checkResults').innerHTML = resultsHTML();
    };

    root.oninput = (e) => {
      if (e.target.id === 'checkinSearch') {
        ui.q = e.target.value;
        paint();
        // keep focus stable because only the results pane is repainted
        input.focus();
        input.setSelectionRange(ui.q.length, ui.q.length);
      }
    };
    root.onclick = (e) => {
      const check = e.target.closest('[data-checkin]');
      if (check) {
        const id = check.dataset.checkin;
        const result = store.checkInMember(id, 'Front desk');
        if (result.ok) {
          ui.q = '';
          input.value = '';
          toast(`${store.memberName(store.memberById(id))} checked in`, 'success');
        } else {
          toast(result.reason, 'error');
        }
        return;
      }
      const renew = e.target.closest('[data-renew]');
      if (renew) openRenewModal(renew.dataset.renew);
    };
  },
};
