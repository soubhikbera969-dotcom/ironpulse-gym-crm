/* Maintenance work-order board. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, kpiCard, badge, toast, confirmDialog, openModal,
  priorityTone, ticketStatusTone, ticketStatusLabel,
} from '../ui.js';
import {
  fmtDate, fmtRelative, esc, todayISO, daysUntil, monthKey, sum,
} from '../utils.js';
import { openTicketModal } from './shared.js';

const ui = { priority: 'all', q: '' };
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

const COLUMNS = [
  { key: 'open', label: 'Open', tone: 'blue' },
  { key: 'in-progress', label: 'In progress', tone: 'amber' },
  { key: 'resolved', label: 'Resolved', tone: 'green' },
];

function filteredTickets() {
  const q = ui.q.trim().toLowerCase();
  return store.getState().tickets.filter((t) => {
    if (ui.priority !== 'all' && t.priority !== ui.priority) return false;
    if (!q) return true;
    return [t.title, t.assetName, t.assignee, t.description].join(' ').toLowerCase().includes(q);
  });
}

function ticketCard(t) {
  return `
    <div class="ticket" data-ticket="${t.id}">
      <div class="ticket-top">
        <div class="ticket-title">${esc(t.title)}</div>
        <span class="priority ${t.priority}" title="${t.priority} priority"></span>
      </div>
      <div class="ticket-sub">${icon(t.assetType === 'equipment' ? 'dumbbell' : 'building', 11)} ${esc(t.assetName)}</div>
      <div class="ticket-foot" style="border-top:none;padding-top:8px;margin-top:6px">
        <span class="ticket-meta">${icon('user', 11)} ${esc(t.assignee.split('(')[0].trim())}</span>
        <div class="flex gap-4">
          ${t.status === 'open' ? `<button class="btn btn-outline btn-xs" data-taction="start" data-id="${t.id}">Start</button>` : ''}
          ${t.status !== 'resolved' ? `<button class="btn btn-success-soft btn-xs" data-taction="resolve" data-id="${t.id}">${icon('check', 11)} Resolve</button>` : `<button class="btn btn-ghost btn-xs" data-taction="reopen" data-id="${t.id}">Reopen</button>`}
        </div>
      </div>
      <div class="ticket-meta" style="margin-top:6px">${icon('clock', 11)} ${t.status === 'resolved' ? `resolved ${fmtRelative(t.resolvedAt)}` : `reported ${fmtRelative(t.reportedAt)}`}${t.priority === 'high' && t.status !== 'resolved' ? ` · ${badge('High priority', 'red', false)}` : ''}</div>
    </div>`;
}

function openTicketDetail(ticketId) {
  const t = store.ticketById(ticketId);
  if (!t) return;
  const content = `
    <div class="flex between center wrap gap-10">
      <div class="flex gap-6 wrap">${badge(ticketStatusLabel[t.status], ticketStatusTone[t.status])}${badge(`${t.priority} priority`, priorityTone[t.priority])}</div>
      <span class="muted small">${esc(t.id.toUpperCase())}</span>
    </div>
    <h3 style="font-size:18px;margin-top:14px">${esc(t.title)}</h3>
    <p style="font-size:13px;color:var(--text-2);margin-top:8px;line-height:1.6">${esc(t.description || 'No description provided.')}</p>
    <div class="section-title">Work order</div>
    <div class="info-grid">
      <div class="info-cell"><div class="ic-label">Asset</div><div class="ic-val">${esc(t.assetName)}</div></div>
      <div class="info-cell"><div class="ic-label">Type</div><div class="ic-val">${t.assetType === 'equipment' ? 'Gym equipment' : 'Facility'}</div></div>
      <div class="info-cell"><div class="ic-label">Assignee</div><div class="ic-val">${esc(t.assignee)}</div></div>
      <div class="info-cell"><div class="ic-label">Reported</div><div class="ic-val">${fmtDate(t.reportedAt.slice(0, 10))}</div></div>
      ${t.resolvedAt ? `<div class="info-cell" style="grid-column:1/-1"><div class="ic-label">Resolved</div><div class="ic-val">${fmtDate(t.resolvedAt.slice(0, 10))} · ${fmtRelative(t.resolvedAt)}</div></div>` : ''}
    </div>
    <div class="flex gap-8 wrap mt-20">
      ${t.status === 'open' ? `<button class="btn btn-outline btn-sm" data-mact="start">${icon('activity', 14)} Start work</button>` : ''}
      ${t.status !== 'resolved' ? `<button class="btn btn-primary btn-sm" data-mact="resolve">${icon('check', 14)} Mark resolved</button>` : `<button class="btn btn-outline btn-sm" data-mact="reopen">Reopen</button>`}
      <button class="btn btn-danger-soft btn-sm" data-mact="delete" style="margin-left:auto">${icon('trash', 14)} Delete</button>
    </div>`;

  openModal({
    title: 'Work order',
    subtitle: t.assetName,
    content,
    onMount: (el, close) => {
      el.querySelectorAll('[data-mact]').forEach((btn) => btn.addEventListener('click', async () => {
        const act = btn.dataset.mact;
        if (act === 'start') { store.setTicketStatus(t.id, 'in-progress'); close(); toast('Work order started', 'info'); }
        if (act === 'resolve') { store.setTicketStatus(t.id, 'resolved'); close(); toast('Work order resolved', 'success'); }
        if (act === 'reopen') { store.setTicketStatus(t.id, 'open'); close(); toast('Work order reopened', 'info'); }
        if (act === 'delete') {
          const ok = await confirmDialog({ title: 'Delete work order?', message: `Remove “${t.title}” from the board?`, confirmText: 'Delete' });
          if (ok) {
            store.mutate((s) => { s.tickets = s.tickets.filter((x) => x.id !== t.id); });
            close();
            toast('Work order deleted', 'info');
          }
        }
      }));
    },
  });
}

export default {
  title: 'Maintenance',
  render(root, params = new URLSearchParams()) {
    const openNew = params.get('new') === '1';
    if (openNew) window.history.replaceState(null, '', '#/maintenance');

    const s = store.getState();
    const stats = store.ticketStats();
    const resolved = s.tickets.filter((t) => t.status === 'resolved');
    const resolvedThisMonth = resolved.filter((t) => t.resolvedAt && monthKey(t.resolvedAt) === monthKey(todayISO())).length;
    const avgHours = resolved.length
      ? Math.round(sum(resolved, (t) => (new Date(t.resolvedAt).getTime() - new Date(t.reportedAt).getTime()) / 3600000) / resolved.length)
      : 0;
    const avgLabel = avgHours >= 48 ? `${(avgHours / 24).toFixed(1)}d` : `${avgHours}h`;

    const tickets = filteredTickets();

    root.innerHTML = `
      ${pageHead({
        title: 'Maintenance',
        sub: 'Work orders for equipment and facility issues — from report to resolution.',
        actions: `<button class="btn btn-primary" data-action="new-ticket">${icon('plus', 15)} New work order</button>`,
      })}

      <div class="grid grid-kpi" style="grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:18px">
        ${kpiCard({ label: 'Open', value: stats.open, iconName: 'alert', tone: 'blue', sub: 'awaiting pickup' })}
        ${kpiCard({ label: 'In progress', value: stats.inProgress, iconName: 'activity', tone: 'amber', sub: 'being worked on' })}
        ${kpiCard({ label: 'High priority', value: stats.high, iconName: 'zap', tone: 'red', sub: 'escalate first' })}
        ${kpiCard({ label: 'Resolved this month', value: resolvedThisMonth, iconName: 'checkCircle', tone: 'green', sub: `${resolved.length} all time` })}
        ${kpiCard({ label: 'Avg. resolution', value: avgLabel, iconName: 'clock', tone: 'violet', sub: 'report → resolved' })}
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="toolbar" style="border-radius:var(--radius);border-bottom:none">
          <div class="search-inline">
            <span class="search-ic">${icon('search', 15)}</span>
            <input id="ticketSearch" type="search" placeholder="Search work orders…" value="${esc(ui.q)}" autocomplete="off" />
          </div>
          <select class="select" id="ticketPriority">
            <option value="all">All priorities</option>
            <option value="high" ${ui.priority === 'high' ? 'selected' : ''}>High</option>
            <option value="medium" ${ui.priority === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="low" ${ui.priority === 'low' ? 'selected' : ''}>Low</option>
          </select>
          <span class="grow"></span>
          <span class="muted small" id="ticketCount">${tickets.length} work order${tickets.length === 1 ? '' : 's'}</span>
        </div>
      </div>

      <div class="kanban" id="kanban">
        ${COLUMNS.map((col) => {
          const items = tickets
            .filter((t) => t.status === col.key)
            .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.reportedAt.localeCompare(a.reportedAt));
          return `
            <div class="kanban-col">
              <div class="kanban-head">
                <span class="badge b-${col.tone}">${col.label}</span>
                <span class="cnt">${items.length}</span>
              </div>
              <div data-col="${col.key}">
                ${items.length ? items.map(ticketCard).join('') : `<div class="kanban-empty">No tickets in ${col.label.toLowerCase()}.</div>`}
              </div>
            </div>`;
        }).join('')}
      </div>
    `;

    root.oninput = (e) => {
      if (e.target.id === 'ticketSearch') {
        ui.q = e.target.value;
        renderBoardOnly(root);
      }
    };
    root.onchange = (e) => {
      if (e.target.id === 'ticketPriority') {
        ui.priority = e.target.value;
        renderBoardOnly(root);
      }
    };
    root.onclick = (e) => {
      if (e.target.closest('[data-action="new-ticket"]')) { openTicketModal(); return; }
      const actBtn = e.target.closest('[data-taction]');
      if (actBtn) {
        e.stopPropagation();
        const id = actBtn.dataset.id;
        const act = actBtn.dataset.taction;
        if (act === 'start') { store.setTicketStatus(id, 'in-progress'); toast('Work order started', 'info'); }
        if (act === 'resolve') { store.setTicketStatus(id, 'resolved'); toast('Work order resolved', 'success'); }
        if (act === 'reopen') { store.setTicketStatus(id, 'open'); toast('Work order reopened', 'info'); }
        return;
      }
      const card = e.target.closest('[data-ticket]');
      if (card) openTicketDetail(card.dataset.ticket);
    };

    if (openNew) openTicketModal();
  },
};

function renderBoardOnly(root) {
  const kanban = root.querySelector('#kanban');
  if (!kanban) return;
  const tickets = filteredTickets();
  kanban.innerHTML = COLUMNS.map((col) => {
    const items = tickets
      .filter((t) => t.status === col.key)
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.reportedAt.localeCompare(a.reportedAt));
    return `
      <div class="kanban-col">
        <div class="kanban-head">
          <span class="badge b-${col.tone}">${col.label}</span>
          <span class="cnt">${items.length}</span>
        </div>
        <div data-col="${col.key}">
          ${items.length ? items.map(ticketCard).join('') : `<div class="kanban-empty">No tickets in ${col.label.toLowerCase()}.</div>`}
        </div>
      </div>`;
  }).join('');
  const count = root.querySelector('#ticketCount');
  if (count) count.textContent = `${tickets.length} work order${tickets.length === 1 ? '' : 's'}`;
}
