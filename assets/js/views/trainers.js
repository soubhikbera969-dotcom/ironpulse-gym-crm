/* Trainers and staff directory. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, badge, avatar, toast, confirmDialog, openModal,
} from '../ui.js';
import { esc, fmtMoney } from '../utils.js';

function openTrainerForm(trainerId = null) {
  const t = trainerId ? store.trainerById(trainerId) : null;
  const content = `
    <form id="trainerForm">
      <div class="form-grid">
        <div class="field"><label>Full name <span class="req">*</span></label><input class="input" name="name" required value="${esc(t?.name || '')}" placeholder="Maya Chen" /></div>
        <div class="field"><label>Role</label><input class="input" name="role" value="${esc(t?.role || 'Personal Trainer')}" placeholder="Head Coach" /></div>
        <div class="field"><label>Specialty</label><input class="input" name="specialty" value="${esc(t?.specialty || '')}" placeholder="Strength & Conditioning" /></div>
        <div class="field">
          <label>Status</label>
          <select class="select w-full" name="status">
            <option value="active" ${t?.status !== 'on-leave' ? 'selected' : ''}>Active</option>
            <option value="on-leave" ${t?.status === 'on-leave' ? 'selected' : ''}>On leave</option>
          </select>
        </div>
        <div class="field"><label>Email</label><input class="input" type="email" name="email" value="${esc(t?.email || '')}" placeholder="coach@ironpulse.fit" /></div>
        <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(t?.phone || '')}" placeholder="(212) 555-0100" /></div>
        <div class="field"><label>Certifications (comma separated)</label><input class="input" name="certifications" value="${esc((t?.certifications || []).join(', '))}" placeholder="CSCS, USAW L1" /></div>
        <div class="field"><label>Rating (0–5)</label><input class="input" type="number" min="0" max="5" step="0.1" name="rating" value="${t?.rating ?? 4.8}" /></div>
        <div class="field full"><label>Bio</label><textarea class="textarea" name="bio" placeholder="Coaching background, focus areas…">${esc(t?.bio || '')}</textarea></div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} ${t ? 'Save trainer' : 'Add trainer'}</button>
      </div>
    </form>`;

  openModal({
    title: t ? 'Edit trainer' : 'Add trainer',
    subtitle: 'Coaching staff appear in class scheduling and member assignment.',
    content,
    size: 'lg',
    onMount: (el, close) => {
      el.querySelector('#trainerForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('Name is required.', 'error'); return; }
        const data = {
          name,
          role: String(fd.get('role') || 'Personal Trainer'),
          specialty: String(fd.get('specialty') || ''),
          status: fd.get('status'),
          email: String(fd.get('email') || ''),
          phone: String(fd.get('phone') || ''),
          certifications: String(fd.get('certifications') || '').split(',').map((c) => c.trim()).filter(Boolean),
          rating: Math.max(0, Math.min(5, Number(fd.get('rating')) || 0)),
          bio: String(fd.get('bio') || ''),
        };
        if (t) {
          store.mutate((s) => {
            const target = s.trainers.find((x) => x.id === t.id);
            if (target) Object.assign(target, data);
          });
          toast('Trainer updated', 'success');
        } else {
          const id = store.nextId('t', store.getState().trainers);
          store.mutate((s) => s.trainers.push({ id, ...data }));
          toast(`${name} added to staff`, 'success');
        }
        close();
      });
    },
  });
}

function openTrainerProfile(trainerId) {
  const t = store.trainerById(trainerId);
  if (!t) return;
  const members = store.trainerMembers(t.id);
  const classes = store.getState().classes.filter((c) => c.trainerId === t.id);
  const content = `
    <div class="profile-head">
      ${avatar(t.name, 'avatar-xl')}
      <div class="ph-main">
        <h3>${esc(t.name)}</h3>
        <div class="ph-sub">${esc(t.role)} · ${esc(t.specialty)}</div>
        <div class="mt-8 flex gap-6 wrap">
          ${badge(t.status === 'active' ? 'Active' : 'On leave', t.status === 'active' ? 'green' : 'blue')}
          ${badge(`★ ${t.rating.toFixed(1)}`, 'amber', false)}
        </div>
      </div>
    </div>

    <div class="profile-contact">
      <span>${icon('mail', 13)} ${esc(t.email || '—')}</span>
      <span>${icon('phone', 13)} ${esc(t.phone || '—')}</span>
    </div>

    <p style="font-size:13px;color:var(--text-2);margin-top:16px;line-height:1.6">${esc(t.bio || 'No bio on file.')}</p>

    <div class="section-title">Certifications</div>
    <div class="amenities">${(t.certifications || []).map((c) => `<span class="chip brand">${icon('award', 12)} ${esc(c)}</span>`).join('') || '<span class="muted small">None listed</span>'}</div>

    <div class="section-title">Assigned members (${members.length})</div>
    ${members.length ? `<div class="list">${members.map((m) => `
      <div class="list-item" style="padding:8px 2px">
        ${avatar(m.name, 'avatar-sm')}
        <div class="li-main"><div class="li-title">${esc(m.name)}</div><div class="li-sub">${esc(store.planById(m.planId)?.name || '—')} · ${esc(m.goal || '')}</div></div>
        ${badge(m.status, m.status === 'active' ? 'green' : m.status === 'frozen' ? 'blue' : 'red', false)}
      </div>`).join('')}</div>` : '<p class="muted small">No members assigned yet.</p>'}

    <div class="section-title">Classes taught (${classes.length})</div>
    <div class="mini-list">${classes.map((c) => `<div class="mini-row"><span class="mr-l">${icon('calendar', 13)} ${esc(c.name)}</span><span class="mr-r">${esc(c.day)} ${esc(c.time)}</span></div>`).join('') || '<div class="muted small">No recurring classes.</div>'}</div>

    <div class="flex gap-8 mt-20">
      <button class="btn btn-outline btn-sm" data-tact="edit">${icon('edit', 14)} Edit trainer</button>
    </div>`;

  openModal({
    title: 'Trainer profile',
    subtitle: 'Coaching details and member assignments',
    content,
    drawer: true,
    onMount: (el, close) => {
      el.querySelector('[data-tact="edit"]')?.addEventListener('click', () => { close(); openTrainerForm(t.id); });
    },
  });
}

export default {
  title: 'Trainers & Staff',
  render(root) {
    const s = store.getState();
    const trainers = s.trainers;
    const active = trainers.filter((t) => t.status === 'active');
    const avgRating = trainers.length ? (trainers.reduce((acc, t) => acc + t.rating, 0) / trainers.length).toFixed(1) : '—';
    const assigned = s.members.filter((m) => m.trainerId).length;

    const cards = trainers.map((t) => {
      const count = store.trainerMemberCount(t.id);
      const classes = s.classes.filter((c) => c.trainerId === t.id).length;
      return `
        <div class="card pad" style="display:flex;flex-direction:column;gap:12px">
          <div class="flex between center">
            ${avatar(t.name, 'avatar-lg')}
            ${badge(t.status === 'active' ? 'Active' : 'On leave', t.status === 'active' ? 'green' : 'blue')}
          </div>
          <div>
            <div class="strong" style="font-size:15.5px;font-family:var(--font-display)">${esc(t.name)}</div>
            <div class="muted small">${esc(t.role)} · ${esc(t.specialty)}</div>
          </div>
          <div class="flex center gap-8">
            <span class="badge b-amber">${icon('star', 11)} ${t.rating.toFixed(1)}</span>
            <span class="muted small">${count} members · ${classes} classes</span>
          </div>
          <div class="amenities">${(t.certifications || []).slice(0, 3).map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
          <div class="flex gap-6 mt-8">
            <button class="btn btn-outline btn-sm grow" data-action="view" data-id="${t.id}">${icon('eye', 14)} Profile</button>
            <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${t.id}" title="Edit">${icon('edit', 15)}</button>
            <button class="btn btn-ghost btn-sm" data-action="delete" data-id="${t.id}" title="Delete">${icon('trash', 15)}</button>
          </div>
        </div>`;
    }).join('');

    root.innerHTML = `
      ${pageHead({
        title: 'Trainers & Staff',
        sub: 'Coaching roster, certifications and member assignments.',
        actions: `<button class="btn btn-primary" data-action="add">${icon('plus', 15)} Add trainer</button>`,
      })}

      <div class="stat-strip">
        <span class="strip-item"><b>${trainers.length}</b> trainers</span>
        <span class="strip-item"><span class="dot" style="background:var(--green)"></span><b>${active.length}</b> active</span>
        <span class="strip-item"><span class="dot" style="background:var(--amber)"></span><b>${avgRating}</b> avg rating</span>
        <span class="strip-item"><b>${assigned}</b> members assigned</span>
        <span class="strip-item"><b>${s.classes.length}</b> classes covered</span>
      </div>

      <div class="grid grid-3">${cards}</div>

      <div class="card mt-20">
        <div class="card-head">
          <div><div class="card-title">Support staff</div><div class="card-sub">Front desk, facilities and equipment techs</div></div>
        </div>
        <div class="card-body">
          <div class="grid grid-2">
            ${s.staff.map((st) => `
              <div class="flex center gap-10" style="padding:10px;border:1px solid var(--border);border-radius:12px">
                ${avatar(st.name, 'avatar-sm')}
                <div class="grow"><div class="strong small">${esc(st.name)}</div><div class="muted" style="font-size:11.5px">${esc(st.role)}</div></div>
                <span class="muted" style="font-size:11.5px">${esc(st.email)}</span>
              </div>`).join('')}
          </div>
        </div>
      </div>
    `;

    root.onclick = (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      const id = el.dataset.id;
      if (action === 'add') openTrainerForm();
      else if (action === 'view' && id) openTrainerProfile(id);
      else if (action === 'edit' && id) openTrainerForm(id);
      else if (action === 'delete' && id) {
        const t = store.trainerById(id);
        if (!t) return;
        const assignedCount = store.trainerMemberCount(id);
        confirmDialog({
          title: 'Delete trainer?',
          message: assignedCount
            ? `${t.name} has ${assignedCount} assigned members. They will become unassigned. Classes will also need a new instructor.`
            : `Remove ${t.name} from the coaching roster?`,
          confirmText: 'Delete trainer',
        }).then((ok) => {
          if (ok) {
            store.mutate((st) => {
              st.trainers = st.trainers.filter((x) => x.id !== id);
              st.members.forEach((m) => { if (m.trainerId === id) m.trainerId = null; });
            });
            toast('Trainer removed', 'info');
          }
        });
      }
    };
  },
};
