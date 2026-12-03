/* Shared UI primitives: modals, toasts, badges, page headers. */

import { esc, initials, avatarGradient } from './utils.js';
import { icon } from './icons.js';

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */
export function toast(message, type = 'success', timeout = 3600) {
  const root = document.getElementById('toasts');
  if (!root) return;
  const icons = { success: 'checkCircle', error: 'alert', info: 'info' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `
    <span class="t-ic">${icon(icons[type] || 'info', 18)}</span>
    <span>${esc(message)}</span>
    <button class="t-x" aria-label="Dismiss">${icon('x', 14)}</button>
  `;
  root.appendChild(el);
  const remove = () => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 220);
  };
  const timer = setTimeout(remove, timeout);
  el.querySelector('.t-x').addEventListener('click', () => { clearTimeout(timer); remove(); });
}

/* ------------------------------------------------------------------ */
/* Modals                                                              */
/* ------------------------------------------------------------------ */
let openCount = 0;
let escHandler = null;

export function openModal({ title = '', subtitle = '', content = '', footer = '', size = 'md', drawer = false, onMount = null }) {
  const root = document.getElementById('modalRoot');
  const overlay = document.createElement('div');
  overlay.className = `modal-overlay${drawer ? ' drawer-overlay' : ''}`;
  const sizeClass = size === 'sm' ? 'modal-sm' : size === 'lg' ? 'modal-lg' : size === 'xl' ? 'modal-xl' : '';
  overlay.innerHTML = `
    <div class="modal ${sizeClass} ${drawer ? 'drawer' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <div><h3>${esc(title)}</h3>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
        <button class="modal-close" data-close aria-label="Close dialog">${icon('x', 16)}</button>
      </div>
      <div class="modal-body">${content}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    </div>
  `;
  root.appendChild(overlay);
  openCount += 1;
  document.body.style.overflow = 'hidden';

  const close = () => {
    if (!overlay.isConnected) return;
    overlay.remove();
    openCount = Math.max(0, openCount - 1);
    if (openCount === 0) {
      document.body.style.overflow = '';
      if (escHandler) { document.removeEventListener('keydown', escHandler); escHandler = null; }
    }
  };

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', close));

  if (!escHandler) {
    escHandler = (e) => {
      if (e.key === 'Escape') {
        const last = root.querySelector('.modal-overlay:last-child');
        if (last) {
          last.remove();
          openCount = Math.max(0, openCount - 1);
          if (openCount === 0) { document.body.style.overflow = ''; document.removeEventListener('keydown', escHandler); escHandler = null; }
        }
      }
    };
    document.addEventListener('keydown', escHandler);
  }

  const modalEl = overlay.querySelector('.modal');
  if (onMount) onMount(modalEl, close);
  if (!drawer) {
    const first = modalEl.querySelector('input:not([type="hidden"]), select, textarea');
    if (first) setTimeout(() => first.focus(), 60);
  }
  return { el: modalEl, overlay, close };
}

export function closeModal() {
  const root = document.getElementById('modalRoot');
  const last = root.lastElementChild;
  if (last) last.remove();
  openCount = Math.max(0, openCount - 1);
  if (openCount === 0) {
    document.body.style.overflow = '';
    if (escHandler) { document.removeEventListener('keydown', escHandler); escHandler = null; }
  }
}

export function closeAllModals() {
  const root = document.getElementById('modalRoot');
  if (root) root.innerHTML = '';
  openCount = 0;
  document.body.style.overflow = '';
  if (escHandler) { document.removeEventListener('keydown', escHandler); escHandler = null; }
}

export function confirmDialog({ title = 'Are you sure?', message = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = true }) {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      modal.close();
    };
    const modal = openModal({
      title,
      size: 'sm',
      content: `<p style="font-size:13.5px;color:var(--text-2);line-height:1.6">${esc(message)}</p>`,
      footer: `
        <button class="btn btn-outline" data-close>${esc(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmOk">${esc(confirmText)}</button>
      `,
      onMount: (el) => {
        el.querySelector('#confirmOk').addEventListener('click', () => settle(true));
        el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => settle(false)));
      },
    });
    modal.overlay.addEventListener('click', (e) => {
      if (e.target === modal.overlay) settle(false);
    });
  });
}

/* ------------------------------------------------------------------ */
/* Blocks                                                              */
/* ------------------------------------------------------------------ */
export function pageHead({ title, sub = '', actions = '', eyebrow = '' }) {
  return `
    <div class="page-head">
      <div>
        ${eyebrow ? `<div class="eyebrow">${esc(eyebrow)}</div>` : ''}
        <h1>${esc(title)}</h1>
        ${sub ? `<p class="sub">${sub}</p>` : ''}
      </div>
      ${actions ? `<div class="page-actions">${actions}</div>` : ''}
    </div>`;
}

export function kpiCard({ label, value, sub = '', iconName = 'activity', tone = 'orange', trend = null, id = '' }) {
  const trendHtml = trend
    ? `<span class="trend ${trend.dir || 'up'}">${icon(trend.dir === 'down' ? 'arrowDown' : trend.dir === 'up' ? 'arrowUp' : 'activity', 11)}${esc(trend.text)}</span>`
    : '';
  return `
    <div class="kpi" ${id ? `id="${id}"` : ''}>
      <div class="kpi-top">
        <span class="kpi-label">${esc(label)}</span>
        <span class="kpi-icon t-${tone}">${icon(iconName, 17)}</span>
      </div>
      <div class="kpi-value">${value}</div>
      <div class="kpi-foot">${trendHtml}${sub ? `<span>${sub}</span>` : ''}</div>
    </div>`;
}

export function badge(text, tone = 'slate', withDot = true) {
  return `<span class="badge b-${tone}">${withDot ? '<span class="dot"></span>' : ''}${esc(text)}</span>`;
}

export function avatar(name, cls = '') {
  const { a, b } = avatarGradient(name);
  return `<span class="avatar ${cls}" style="--av-a:${a};--av-b:${b}">${esc(initials(name))}</span>`;
}

export function progressBar(percent, tone = '') {
  return `<div class="progress ${tone}"><i style="width:${Math.max(0, Math.min(100, percent))}%"></i></div>`;
}

export function emptyState({ iconName = 'inbox', title = 'Nothing here yet', text = '', action = '' }) {
  return `
    <div class="empty">
      <div class="empty-ic">${icon(iconName, 24)}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${action}
    </div>`;
}

export function infoRow(label, value) {
  return `<div class="mini-row"><span class="mr-l muted">${esc(label)}</span><span class="mr-r">${value}</span></div>`;
}

/* status mapping helpers */
export const memberStatusTone = { active: 'green', frozen: 'blue', expired: 'red' };
export const equipmentStatusTone = { operational: 'green', maintenance: 'amber', 'out-of-service': 'red' };
export const equipmentStatusLabel = { operational: 'Operational', maintenance: 'In maintenance', 'out-of-service': 'Out of service' };
export const ticketStatusTone = { open: 'blue', 'in-progress': 'amber', resolved: 'green' };
export const ticketStatusLabel = { open: 'Open', 'in-progress': 'In progress', resolved: 'Resolved' };
export const paymentStatusTone = { paid: 'green', pending: 'amber', refunded: 'violet' };
export const conditionTone = { Excellent: 'green', Good: 'green', Fair: 'amber', Poor: 'red' };
export const priorityTone = { high: 'red', medium: 'amber', low: 'slate' };

export function memberStatusBadge(status) {
  return badge(status[0].toUpperCase() + status.slice(1), memberStatusTone[status] || 'slate');
}

export function equipmentStatusBadge(status) {
  return badge(equipmentStatusLabel[status] || status, equipmentStatusTone[status] || 'slate');
}

export function ticketStatusBadge(status) {
  return badge(ticketStatusLabel[status] || status, ticketStatusTone[status] || 'slate');
}

export function paymentStatusBadge(status) {
  return badge(status[0].toUpperCase() + status.slice(1), paymentStatusTone[status] || 'slate');
}

export function conditionBadge(condition) {
  return badge(condition, conditionTone[condition] || 'slate');
}
