/* Members directory, profiles, edit/add forms. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, avatar, badge, toast, confirmDialog, openModal,
  memberStatusBadge, paymentStatusBadge, progressBar,
} from '../ui.js';
import {
  fmtMoney, fmtDate, fmtShort, fmtClock, esc, daysUntil, todayISO, monthKey,
  csvDownload, addDays,
} from '../utils.js';
import { planOptions, trainerOptions, expiryBadge, openRenewModal } from './shared.js';

const ui = { q: '', status: 'all', plan: 'all', trainer: 'all' };

const statuses = ['active', 'frozen', 'expired'];

function lastVisitMap() {
  const map = new Map();
  store.getState().checkins.forEach((c) => {
    const prev = map.get(c.memberId);
    if (!prev || c.at > prev) map.set(c.memberId, c.at);
  });
  return map;
}

function filteredMembers() {
  const q = ui.q.trim().toLowerCase();
  return store.getState().members
    .filter((m) => {
      if (ui.status !== 'all' && m.status !== ui.status) return false;
      if (ui.plan !== 'all' && m.planId !== ui.plan) return false;
      if (ui.trainer === 'none' && m.trainerId) return false;
      if (ui.trainer !== 'all' && ui.trainer !== 'none' && m.trainerId !== ui.trainer) return false;
      if (!q) return true;
      return [m.name, m.email, m.phone, m.goal].join(' ').toLowerCase().includes(q);
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function rowsHTML(list) {
  if (!list.length) {
    return `<tr><td colspan="8">
      <div class="empty" style="padding:38px 20px">
        <div class="empty-ic">${icon('search', 22)}</div>
        <h3>No members match</h3>
        <p>Try a different search term or clear the filters.</p>
        <button class="btn btn-outline btn-sm" data-action="clear">Clear filters</button>
      </div></td></tr>`;
  }
  const visits = lastVisitMap();
  return list.map((m) => {
    const plan = store.planById(m.planId);
    const trainer = store.trainerById(m.trainerId);
    const last = visits.get(m.id);
    const lastText = last ? (last.slice(0, 10) === todayISO() ? 'Today' : fmtShort(last.slice(0, 10))) : '—';
    return `
      <tr class="clickable" data-action="view" data-id="${m.id}">
        <td>
          <div class="member-cell">
            ${avatar(m.name)}
            <div style="min-width:0">
              <div class="cell-name">${esc(m.name)}</div>
              <div class="cell-sub">${esc(m.email)}</div>
            </div>
          </div>
        </td>
        <td><span class="plan-pill"><span class="pdot" style="background:${plan?.color || '#94a3b8'}"></span>${esc(plan?.name || '—')}</span></td>
        <td>${memberStatusBadge(m.status)}</td>
        <td class="muted">${esc(trainer?.name || '—')}</td>
        <td class="muted nowrap">${fmtShort(m.joinedAt)}</td>
        <td>${expiryBadge(m)}</td>
        <td class="muted nowrap">${lastText}</td>
        <td>
          <div class="row-actions">
            <button class="icon-act good" data-action="checkin" data-id="${m.id}" title="Check in" aria-label="Check in">${icon('scan', 16)}</button>
            <button class="icon-act" data-action="renew" data-id="${m.id}" title="Renew" aria-label="Renew">${icon('card', 16)}</button>
            <button class="icon-act" data-action="edit" data-id="${m.id}" title="Edit" aria-label="Edit">${icon('edit', 16)}</button>
            <button class="icon-act danger" data-action="delete" data-id="${m.id}" title="Delete" aria-label="Delete">${icon('trash', 16)}</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function openMemberForm(memberId = null) {
  const member = memberId ? store.memberById(memberId) : null;
  const defaults = {
    firstName: member?.firstName || '',
    lastName: member?.lastName || '',
    email: member?.email || '',
    phone: member?.phone || '',
    gender: member?.gender || 'Female',
    dob: member?.dob || '',
    planId: member?.planId || 'p_performance',
    status: member?.status || 'active',
    joinedAt: member?.joinedAt || todayISO(),
    expiresAt: member?.expiresAt || addDays(todayISO(), store.planById('p_performance')?.durationDays || 30),
    trainerId: member?.trainerId || '',
    address: member?.address || '',
    goal: member?.goal || 'General fitness',
    emergencyContact: member?.emergencyContact || '',
    notes: member?.notes || '',
  };

  const content = `
    <form id="memberForm">
      <div class="form-grid">
        <div class="field"><label>First name <span class="req">*</span></label><input class="input" name="firstName" required value="${esc(defaults.firstName)}" placeholder="Emma" /></div>
        <div class="field"><label>Last name <span class="req">*</span></label><input class="input" name="lastName" required value="${esc(defaults.lastName)}" placeholder="Johnson" /></div>
        <div class="field"><label>Email <span class="req">*</span></label><input class="input" type="email" name="email" required value="${esc(defaults.email)}" placeholder="name@example.com" /></div>
        <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(defaults.phone)}" placeholder="(212) 555-0100" /></div>
        <div class="field">
          <label>Gender</label>
          <select class="select w-full" name="gender">
            ${['Female', 'Male', 'Non-binary', 'Prefer not to say'].map((g) => `<option ${g === defaults.gender ? 'selected' : ''}>${g}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Date of birth</label><input class="input" type="date" name="dob" value="${esc(defaults.dob)}" /></div>
        <div class="field">
          <label>Membership plan <span class="req">*</span></label>
          <select class="select w-full" name="planId">${planOptions(defaults.planId)}</select>
        </div>
        <div class="field">
          <label>Status</label>
          <select class="select w-full" name="status">
            ${statuses.map((s) => `<option value="${s}" ${s === defaults.status ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Joined on</label><input class="input" type="date" name="joinedAt" value="${esc(defaults.joinedAt)}" /></div>
        <div class="field"><label>Expires on</label><input class="input" type="date" name="expiresAt" value="${esc(defaults.expiresAt)}" /></div>
        <div class="field">
          <label>Assigned trainer</label>
          <select class="select w-full" name="trainerId">${trainerOptions(defaults.trainerId)}</select>
        </div>
        <div class="field"><label>Primary goal</label><input class="input" name="goal" value="${esc(defaults.goal)}" /></div>
        <div class="field full"><label>Address</label><input class="input" name="address" value="${esc(defaults.address)}" placeholder="Street, city, ZIP" /></div>
        <div class="field full"><label>Emergency contact</label><input class="input" name="emergencyContact" value="${esc(defaults.emergencyContact)}" placeholder="Name · phone" /></div>
        <div class="field full"><label>Notes</label><textarea class="textarea" name="notes" placeholder="Injuries, preferences, corporate billing…">${esc(defaults.notes)}</textarea></div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} ${member ? 'Save changes' : 'Add member'}</button>
      </div>
    </form>`;

  openModal({
    title: member ? 'Edit member' : 'Add new member',
    subtitle: member ? `${member.name} · joined ${fmtDate(member.joinedAt)}` : 'Create a member record and first invoice.',
    content,
    size: 'lg',
    onMount: (el, close) => {
      const form = el.querySelector('#memberForm');
      const planSel = form.querySelector('[name="planId"]');
      const expInput = form.querySelector('[name="expiresAt"]');
      if (!member) {
        planSel.addEventListener('change', () => {
          const plan = store.planById(planSel.value);
          if (plan) expInput.value = addDays(todayISO(), plan.durationDays);
        });
      }
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const first = String(fd.get('firstName') || '').trim();
        const last = String(fd.get('lastName') || '').trim();
        const email = String(fd.get('email') || '').trim();
        if (!first || !last || !email) { toast('Name and email are required.', 'error'); return; }
        const planId = fd.get('planId');
        const data = {
          firstName: first,
          lastName: last,
          name: `${first} ${last}`,
          email,
          phone: String(fd.get('phone') || ''),
          gender: fd.get('gender'),
          dob: fd.get('dob') || '',
          planId,
          status: fd.get('status'),
          joinedAt: fd.get('joinedAt') || todayISO(),
          expiresAt: fd.get('expiresAt') || todayISO(),
          trainerId: fd.get('trainerId') || null,
          address: String(fd.get('address') || ''),
          goal: String(fd.get('goal') || 'General fitness'),
          emergencyContact: String(fd.get('emergencyContact') || ''),
          notes: String(fd.get('notes') || ''),
        };

        if (member) {
          store.mutate((s) => {
            const target = s.members.find((x) => x.id === member.id);
            if (target) Object.assign(target, data);
          });
          close();
          toast('Member updated', 'success');
          return;
        }

        const id = store.nextId('m', store.getState().members);
        const invoice = store.nextInvoiceNo();
        const plan = store.planById(planId);
        store.mutate((s) => {
          s.members.push({ id, createdAt: todayISO(), ...data });
          if (plan) {
            s.payments.push({
              id: `${id}_first`, invoice, memberId: id, planId,
              amount: plan.price, date: todayISO(), method: 'Card', status: 'paid',
              note: 'Initial membership payment',
            });
          }
        });
        close();
        toast(`${data.name} added to ${plan?.name || 'members'}`, 'success');
      });
    },
  });
}

function openProfile(memberId) {
  const m = store.memberById(memberId);
  if (!m) return;
  const plan = store.planById(m.planId);
  const trainer = store.trainerById(m.trainerId);
  const visits = store.checkinsForMember(m.id);
  const monthVisits = visits.filter((v) => monthKey(v.at) === monthKey(todayISO())).length;
  const sinceDays = Math.max(1, Math.round((Date.now() - new Date(`${m.joinedAt}T00:00:00`).getTime()) / 86400000));
  const months = Math.max(1, Math.round(sinceDays / 30));
  const payments = store.getState().payments
    .filter((p) => p.memberId === m.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
  const left = daysUntil(m.expiresAt);
  const cur = store.currency();

  const content = `
    <div class="profile-head">
      ${avatar(m.name, 'avatar-xl')}
      <div class="ph-main">
        <h3>${esc(m.name)}</h3>
        <div class="ph-sub">${esc(m.email)} · Member #${esc(m.id.toUpperCase())}</div>
        <div class="mt-8 flex gap-6 wrap">${memberStatusBadge(m.status)} <span class="chip">${esc(m.goal || 'General fitness')}</span></div>
      </div>
    </div>

    <div class="profile-contact">
      <span>${icon('mail', 13)} ${esc(m.email)}</span>
      <span>${icon('phone', 13)} ${esc(m.phone || '—')}</span>
    </div>

    <div class="flex gap-8 wrap mt-16">
      <button class="btn btn-primary btn-sm" data-pact="checkin">${icon('scan', 14)} Check in</button>
      <button class="btn btn-outline btn-sm" data-pact="renew">${icon('refresh', 14)} Renew</button>
      <button class="btn btn-outline btn-sm" data-pact="edit">${icon('edit', 14)} Edit</button>
      <button class="btn btn-danger-soft btn-sm" data-pact="delete" style="margin-left:auto">${icon('trash', 14)} Delete</button>
    </div>

    <div class="profile-stats">
      <div class="pstat"><b>${visits.length}</b><span>Total visits</span></div>
      <div class="pstat"><b>${monthVisits}</b><span>Visits this month</span></div>
      <div class="pstat"><b>${months} mo</b><span>Member for</span></div>
    </div>

    <div class="section-title">Membership</div>
    <div class="info-grid">
      <div class="info-cell"><div class="ic-label">Plan</div><div class="ic-val">${esc(plan?.name || '—')}</div></div>
      <div class="info-cell"><div class="ic-label">Price</div><div class="ic-val">${plan ? `${fmtMoney(plan.price, cur)} / ${plan.durationDays === 1 ? 'day' : `${plan.durationDays} days`}` : '—'}</div></div>
      <div class="info-cell"><div class="ic-label">Started</div><div class="ic-val">${fmtDate(m.joinedAt)}</div></div>
      <div class="info-cell"><div class="ic-label">Expires</div><div class="ic-val">${fmtDate(m.expiresAt)} <span class="muted small">(${left >= 0 ? `${left}d left` : `${Math.abs(left)}d overdue`})</span></div></div>
      <div class="info-cell"><div class="ic-label">Trainer</div><div class="ic-val">${esc(trainer?.name || 'Unassigned')}</div></div>
      <div class="info-cell"><div class="ic-label">Emergency contact</div><div class="ic-val">${esc(m.emergencyContact || '—')}</div></div>
      <div class="info-cell" style="grid-column:1/-1"><div class="ic-label">Address</div><div class="ic-val">${esc(m.address || '—')}</div></div>
    </div>

    <div class="section-title">Payment history <a class="link-more" href="#/billing">View billing ${icon('arrowRight', 12)}</a></div>
    <div class="list">
      ${payments.length ? payments.map((p) => `
        <div class="list-item" style="padding:9px 2px">
          <span class="li-icon t-blue" style="width:30px;height:30px">${icon('receipt', 14)}</span>
          <div class="li-main">
            <div class="li-title">${esc(p.invoice)} <span class="muted small">${esc(p.method)}</span></div>
            <div class="li-sub">${fmtDate(p.date)} · ${esc(p.note || '')}</div>
          </div>
          <div class="li-meta">
            <div class="strong">${fmtMoney(p.amount, cur)}</div>
            <div class="mt-4">${paymentStatusBadge(p.status)}</div>
          </div>
        </div>`).join('') : '<div class="muted small" style="padding:8px 2px">No payments recorded.</div>'}
    </div>

    <div class="section-title">Recent check-ins</div>
    <div class="list">
      ${visits.slice(0, 5).length ? visits.slice(0, 5).map((v) => `
        <div class="list-item" style="padding:9px 2px">
          <span class="li-icon t-green" style="width:30px;height:30px">${icon('scan', 14)}</span>
          <div class="li-main">
            <div class="li-title">${fmtDate(v.at.slice(0, 10))}</div>
            <div class="li-sub">${fmtClock(v.at)} · ${esc(v.method)}</div>
          </div>
        </div>`).join('') : '<div class="muted small" style="padding:8px 2px">No check-ins yet.</div>'}
    </div>

    <div class="section-title">Notes</div>
    <textarea class="textarea" id="profileNotes" placeholder="Training notes, injuries, billing notes…">${esc(m.notes || '')}</textarea>
    <button class="btn btn-primary btn-sm mt-8" data-pact="saveNotes">${icon('check', 14)} Save notes</button>
  `;

  openModal({
    title: 'Member profile',
    subtitle: 'Full record, billing and check-in history',
    content,
    drawer: true,
    onMount: (el, close) => {
      el.querySelectorAll('a[href^="#/"]').forEach((a) => a.addEventListener('click', close));
      el.querySelectorAll('[data-pact]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const act = btn.dataset.pact;
          if (act === 'checkin') {
            const result = store.checkInMember(m.id);
            if (result.ok) { close(); toast(`${m.name} checked in`, 'success'); } else toast(result.reason, 'error');
          } else if (act === 'renew') {
            close();
            openRenewModal(m.id);
          } else if (act === 'edit') {
            close();
            openMemberForm(m.id);
          } else if (act === 'saveNotes') {
            const notes = el.querySelector('#profileNotes').value;
            store.mutate((s) => {
              const target = s.members.find((x) => x.id === m.id);
              if (target) target.notes = notes;
            });
            close();
            toast('Notes saved', 'success');
          } else if (act === 'delete') {
            const ok = await confirmDialog({
              title: 'Delete member?',
              message: `This permanently removes ${m.name}, their payments (${payments.length} shown) and check-in history. This cannot be undone.`,
              confirmText: 'Delete member',
            });
            if (ok) {
              store.deleteMember(m.id);
              close();
              toast('Member deleted', 'info');
            }
          }
        });
      });
    },
  });
}

function exportCSV(list) {
  const rows = [['Name', 'Email', 'Phone', 'Plan', 'Status', 'Joined', 'Expires', 'Trainer', 'Goal']];
  list.forEach((m) => {
    rows.push([
      m.name, m.email, m.phone, store.planById(m.planId)?.name || '', m.status,
      m.joinedAt, m.expiresAt, store.trainerById(m.trainerId)?.name || '',
      m.goal || '',
    ]);
  });
  csvDownload(`ironpulse-members-${todayISO()}.csv`, rows);
  toast(`Exported ${list.length} members`, 'success');
}

export default {
  title: 'Members',
  render(root, params = new URLSearchParams()) {
    if (params.has('q')) ui.q = params.get('q') || '';
    const addFlag = params.get('add') === '1';
    const openId = params.get('member');
    if (addFlag || openId) window.history.replaceState(null, '', '#/members');

    const stats = store.memberStats();
    const state = store.getState();
    const list = filteredMembers();

    root.innerHTML = `
      ${pageHead({
        title: 'Members',
        sub: 'Every member record, membership state and renewal in one place.',
        actions: `
          <button class="btn btn-outline" data-action="export">${icon('download', 15)} Export CSV</button>
          <button class="btn btn-primary" data-action="add">${icon('userPlus', 15)} Add member</button>`,
      })}

      <div class="stat-strip">
        <span class="strip-item"><span class="dot" style="background:var(--green)"></span><b>${stats.active}</b> active</span>
        <span class="strip-item"><span class="dot" style="background:var(--slate)"></span><b>${stats.total}</b> total</span>
        <span class="strip-item"><span class="dot" style="background:var(--blue)"></span><b>${stats.frozen}</b> frozen</span>
        <span class="strip-item"><span class="dot" style="background:var(--red)"></span><b>${stats.expired}</b> expired</span>
        <span class="strip-item"><span class="dot" style="background:var(--amber)"></span><b>${stats.expiring7}</b> expiring in 7 days</span>
        <span class="strip-item"><span class="dot" style="background:var(--brand)"></span><b>${stats.newThisMonth}</b> new this month</span>
      </div>

      <div class="card">
        <div class="toolbar">
          <div class="search-inline">
            <span class="search-ic">${icon('search', 15)}</span>
            <input id="memberSearch" type="search" placeholder="Search name, email or phone…" value="${esc(ui.q)}" autocomplete="off" />
          </div>
          <select class="select" id="filterStatus" aria-label="Filter by status">
            <option value="all" ${ui.status === 'all' ? 'selected' : ''}>All statuses</option>
            ${statuses.map((s) => `<option value="${s}" ${ui.status === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}
          </select>
          <select class="select" id="filterPlan" aria-label="Filter by plan">
            <option value="all">All plans</option>
            ${state.plans.map((p) => `<option value="${p.id}" ${ui.plan === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          </select>
          <select class="select" id="filterTrainer" aria-label="Filter by trainer">
            <option value="all">All trainers</option>
            ${state.trainers.map((t) => `<option value="${t.id}" ${ui.trainer === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
            <option value="none" ${ui.trainer === 'none' ? 'selected' : ''}>Unassigned</option>
          </select>
          <span class="grow"></span>
          <span class="muted small" id="memberCount">${list.length} member${list.length === 1 ? '' : 's'}</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Member</th><th>Plan</th><th>Status</th><th>Trainer</th>
                <th>Joined</th><th>Expiry</th><th>Last visit</th><th></th>
              </tr>
            </thead>
            <tbody id="membersBody">${rowsHTML(list)}</tbody>
          </table>
        </div>
      </div>
    `;

    const paint = () => {
      const filtered = filteredMembers();
      root.querySelector('#membersBody').innerHTML = rowsHTML(filtered);
      const count = root.querySelector('#memberCount');
      if (count) count.textContent = `${filtered.length} member${filtered.length === 1 ? '' : 's'}`;
    };

    root.oninput = (e) => {
      if (e.target.id === 'memberSearch') {
        ui.q = e.target.value;
        paint();
      }
    };
    root.onchange = (e) => {
      if (e.target.id === 'filterStatus') { ui.status = e.target.value; paint(); }
      if (e.target.id === 'filterPlan') { ui.plan = e.target.value; paint(); }
      if (e.target.id === 'filterTrainer') { ui.trainer = e.target.value; paint(); }
    };
    root.onclick = (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      const id = el.dataset.id || el.closest('[data-id]')?.dataset.id;
      if (action === 'add') openMemberForm();
      else if (action === 'export') exportCSV(filteredMembers());
      else if (action === 'view' && id) openProfile(id);
      else if (action === 'edit' && id) openMemberForm(id);
      else if (action === 'renew' && id) openRenewModal(id);
      else if (action === 'checkin' && id) {
        const r = store.checkInMember(id);
        if (r.ok) toast(`${store.memberName(store.memberById(id))} checked in`, 'success');
        else toast(r.reason, 'error');
      } else if (action === 'delete' && id) {
        const m = store.memberById(id);
        if (!m) return;
        confirmDialog({
          title: 'Delete member?',
          message: `Permanently delete ${m.name} along with their payment and check-in history?`,
          confirmText: 'Delete member',
        }).then((ok) => {
          if (ok) { store.deleteMember(id); toast('Member deleted', 'info'); }
        });
      } else if (action === 'clear') {
        ui.q = ''; ui.status = 'all'; ui.plan = 'all'; ui.trainer = 'all';
        const search = root.querySelector('#memberSearch');
        if (search) search.value = '';
        root.querySelector('#filterStatus').value = 'all';
        root.querySelector('#filterPlan').value = 'all';
        root.querySelector('#filterTrainer').value = 'all';
        paint();
      }
    };

    if (addFlag) openMemberForm();
    if (openId) openProfile(openId);
  },
};
