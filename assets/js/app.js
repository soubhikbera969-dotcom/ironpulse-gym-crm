/* App shell: sidebar, topbar, routing, theme, notifications. */

import { icon } from './icons.js';
import * as store from './store.js';
import { memberName, expiringMembers, ticketStats, equipmentStats } from './store.js';
import { daysUntil, fmtDate, esc, initials, avatarGradient } from './utils.js';
import { toast, closeAllModals } from './ui.js';

import dashboard from './views/dashboard.js';
import checkin from './views/checkin.js';
import members from './views/members.js';
import plans from './views/plans.js';
import classes from './views/classes.js';
import trainers from './views/trainers.js';
import equipment from './views/equipment.js';
import facility from './views/facility.js';
import maintenance from './views/maintenance.js';
import billing from './views/billing.js';
import reports from './views/reports.js';
import settings from './views/settings.js';

const ROUTES = {
  dashboard: { label: 'Dashboard', icon: 'dashboard', view: dashboard },
  checkin: { label: 'Front Desk', icon: 'scan', view: checkin },
  members: { label: 'Members', icon: 'users', view: members },
  plans: { label: 'Memberships', icon: 'card', view: plans },
  classes: { label: 'Classes', icon: 'calendar', view: classes },
  trainers: { label: 'Trainers & Staff', icon: 'userCheck', view: trainers },
  equipment: { label: 'Equipment', icon: 'dumbbell', view: equipment },
  facility: { label: 'Facility', icon: 'building', view: facility },
  maintenance: { label: 'Maintenance', icon: 'wrench', view: maintenance },
  billing: { label: 'Billing', icon: 'billing', view: billing },
  reports: { label: 'Reports', icon: 'chart', view: reports },
  settings: { label: 'Settings', icon: 'settings', view: settings },
};

const NAV_GROUPS = [
  { label: 'Overview', items: ['dashboard'] },
  { label: 'Front Desk', items: ['checkin', 'members', 'plans'] },
  { label: 'Operations', items: ['classes', 'trainers', 'equipment', 'facility', 'maintenance'] },
  { label: 'Business', items: ['billing', 'reports', 'settings'] },
];

let lastRoute = null;

/* ---------------- theme ---------------- */
const THEME_KEY = 'ironpulse.theme';

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* noop */ }
  const btn = document.getElementById('themeBtn');
  if (btn) btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 17);
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch { /* noop */ }
  applyTheme(saved || 'light');
}

/* ---------------- sidebar ---------------- */
function renderSidebar(active) {
  const s = store.getState();
  const stats = store.memberStats();
  const tk = ticketStats();
  const eq = equipmentStats();
  const counts = {
    members: stats.active,
    maintenance: tk.active,
  };
  const dangerCounts = { maintenance: tk.high > 0 };

  const nav = NAV_GROUPS.map((group) => `
    <div class="nav-label">${group.label}</div>
    ${group.items.map((key) => {
      const route = ROUTES[key];
      const count = counts[key];
      const cls = dangerCounts[key] ? 'danger' : '';
      return `<a class="nav-item ${key === active ? 'active' : ''}" href="#/${key}" data-nav="${key}">
        <span class="nav-icon">${icon(route.icon, 18)}</span>
        <span>${route.label}</span>
        ${count ? `<span class="nav-count ${cls}">${count}</span>` : ''}
      </a>`;
    }).join('')}
  `).join('');

  const owner = s.settings.owner || 'Owner';
  const brandName = s.settings.gymName || 'IronPulse';
  document.getElementById('sidebar').innerHTML = `
    <div class="brand">
      <div class="brand-mark">${icon('zap', 21)}</div>
      <div class="brand-text">
        <b>${esc(brandName)}</b>
        <span>Gym Operations CRM</span>
      </div>
    </div>
    <div class="nav-scroll">${nav}</div>
    <div class="sidebar-foot">
      <div class="uptime-card">
        <div class="uc-top"><span class="uc-dot"></span>${eq.uptimePct}% fleet uptime</div>
        <p>${eq.serviceDue} asset${eq.serviceDue === 1 ? '' : 's'} due for service · ${tk.active} open work order${tk.active === 1 ? '' : 's'}.</p>
        <a class="uc-link" href="#/maintenance">Open maintenance ${icon('arrowRight', 12)}</a>
      </div>
    </div>`;

  document.getElementById('userName').textContent = owner;
  document.getElementById('userRole') && (document.getElementById('userRole').textContent = s.settings.ownerRole || 'Owner');
  const roleEl = document.querySelector('.user-role');
  if (roleEl) roleEl.textContent = s.settings.ownerRole || 'Owner';
  const userAv = document.getElementById('userAvatar');
  if (userAv) {
    const { a, b } = avatarGradient(owner);
    userAv.style.setProperty('--av-a', a);
    userAv.style.setProperty('--av-b', b);
    userAv.textContent = initials(owner);
  }
}

/* ---------------- notifications ---------------- */
function buildNotifications() {
  const items = [];
  expiringMembers(7).slice(0, 3).forEach((m) => {
    const d = daysUntil(m.expiresAt);
    items.push({
      tone: 'amber', icon: 'card', href: '#/members',
      title: `${memberName(m)} expires ${d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`}`,
      sub: `${store.planById(m.planId)?.name || 'Membership'} · ${fmtDate(m.expiresAt)}`,
    });
  });
  store.getState().tickets.filter((t) => t.status !== 'resolved' && t.priority === 'high').slice(0, 3).forEach((t) => {
    items.push({
      tone: 'red', icon: 'wrench', href: '#/maintenance',
      title: t.title, sub: `${t.assetName} · ${t.assignee}`,
    });
  });
  const due = store.getState().equipment.filter((e) => daysUntil(e.nextService) <= 0 && e.status !== 'out-of-service').slice(0, 2);
  due.forEach((e) => {
    items.push({
      tone: 'amber', icon: 'dumbbell', href: '#/equipment',
      title: `${e.name} service overdue`, sub: `Was due ${fmtDate(e.nextService)}`,
    });
  });
  return items.slice(0, 6);
}

function renderNotifications() {
  const pop = document.getElementById('notifPop');
  const items = buildNotifications();
  const dot = document.getElementById('notifDot');
  if (dot) dot.hidden = items.length === 0;
  pop.innerHTML = `
    <div class="notif-head"><span>Notifications</span><span class="muted">${items.length} item${items.length === 1 ? '' : 's'}</span></div>
    ${items.length ? items.map((n) => `
      <div class="notif-item" data-href="${n.href}">
        <span class="ni-ic t-${n.tone}">${icon(n.icon, 15)}</span>
        <div><b>${esc(n.title)}</b><span>${esc(n.sub)}</span></div>
      </div>`).join('') : '<div class="notif-empty">You\'re all caught up. No alerts right now.</div>'}
  `;
}

/* ---------------- routing ---------------- */
function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const key = ROUTES[path] ? path : 'dashboard';
  return { key, params: new URLSearchParams(qs || '') };
}

function renderRoute() {
  const { key, params } = parseHash();
  const route = ROUTES[key];
  const viewEl = document.getElementById('view');

  if (lastRoute !== null && lastRoute !== key) closeAllModals();

  const active = document.activeElement;
  const insideView = active && active !== document.body && viewEl.contains(active);
  const focusId = insideView && active.id ? active.id : null;
  let selStart = null;
  try { selStart = insideView && typeof active.selectionStart === 'number' ? active.selectionStart : null; } catch { selStart = null; }

  viewEl.innerHTML = '';
  try {
    route.view.render(viewEl, params);
  } catch (err) {
    console.error('View failed to render:', err);
    viewEl.innerHTML = `<div class="card pad"><div class="empty">
      <div class="empty-ic">${icon('alert', 24)}</div>
      <h3>Something went wrong</h3>
      <p>${esc(err.message)}</p>
      <a class="btn btn-outline" href="#/dashboard">Back to dashboard</a>
    </div></div>`;
  }

  renderSidebar(key);
  const crumb = document.getElementById('crumbPage');
  if (crumb) crumb.textContent = route.label;
  const crumbRoot = document.getElementById('crumbRoot');
  if (crumbRoot) crumbRoot.textContent = store.getState().settings.gymName || 'IronPulse';
  document.title = `${route.label} · ${store.getState().settings.gymName || 'IronPulse'}`;

  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) {
      el.focus();
      try { if (selStart != null) el.setSelectionRange(selStart, selStart); } catch { /* not a text input */ }
    }
  }

  if (lastRoute !== key) window.scrollTo(0, 0);
  lastRoute = key;

  if (window.innerWidth <= 820) document.getElementById('sidebar')?.classList.remove('open');
}

/* ---------------- init ---------------- */
function init() {
  initTheme();
  if (!window.location.hash) window.history.replaceState(null, '', '#/dashboard');

  const themeBtn = document.getElementById('themeBtn');
  themeBtn.addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  const notifBtn = document.getElementById('notifBtn');
  const notifPop = document.getElementById('notifPop');
  document.getElementById('notifIcon').innerHTML = icon('bell', 17);
  notifBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (notifPop.hidden) {
      renderNotifications();
      notifPop.hidden = false;
    } else {
      notifPop.hidden = true;
    }
  });
  notifPop.addEventListener('click', (e) => {
    const item = e.target.closest('[data-href]');
    if (item) {
      notifPop.hidden = true;
      window.location.hash = item.dataset.href.replace(/^#/, '');
    }
  });
  document.addEventListener('click', (e) => {
    if (!notifPop.hidden && !notifPop.contains(e.target) && !notifBtn.contains(e.target)) notifPop.hidden = true;
  });
  renderNotifications();

  const searchForm = document.getElementById('globalSearchForm');
  const searchInput = document.getElementById('globalSearch');
  document.getElementById('searchIc').innerHTML = icon('search', 16);
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (q) {
      window.location.hash = `#/members?q=${encodeURIComponent(q)}`;
      searchInput.value = '';
      searchInput.blur();
    }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  });

  document.getElementById('burgerBtn').innerHTML = icon('menu', 19);
  document.getElementById('burgerBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });
  document.getElementById('sidebarScrim').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
  });

  document.getElementById('userChip').addEventListener('click', () => {
    window.location.hash = '#/settings';
  });
  document.getElementById('userChip').style.cursor = 'pointer';
  document.getElementById('userChip').title = 'Open settings';

  window.addEventListener('hashchange', renderRoute);
  store.subscribe(() => renderRoute());
  store.hydrate();

  renderRoute();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
