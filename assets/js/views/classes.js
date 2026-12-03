/* Group class schedule and bookings. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, badge, avatar, toast, confirmDialog, openModal, progressBar, emptyState,
} from '../ui.js';
import {
  esc, fmtDate, WEEKDAYS, csvDownload, todayISO,
} from '../utils.js';
import { trainerOptions } from './shared.js';

const ROOMS = ['Studio A', 'Iron Yard', 'Functional Zone', 'Recovery Lounge', 'Cardio Deck'];
const LEVELS = ['All levels', 'Beginner', 'Intermediate', 'Advanced'];
const DAY_SHORT = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };

function bookableOptions(cls) {
  return store.activeMembers()
    .filter((m) => !cls.bookings.includes(m.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => `<option value="${m.id}">${esc(m.name)}</option>`)
    .join('');
}

function rosterHTML(cls) {
  const members = cls.bookings.map((id) => store.memberById(id)).filter(Boolean);
  if (!members.length) return '<p class="muted small">No members booked yet.</p>';
  return `<div class="list">${members.map((m) => `
    <div class="list-item" style="padding:8px 2px">
      ${avatar(m.name, 'avatar-sm')}
      <div class="li-main">
        <div class="li-title">${esc(m.name)}</div>
        <div class="li-sub">${esc(m.email)}</div>
      </div>
      <button class="icon-act danger" data-remove="${m.id}" title="Remove from class" aria-label="Remove">${icon('x', 15)}</button>
    </div>`).join('')}</div>`;
}

function openClassDetail(classId) {
  const cls = store.classById(classId);
  if (!cls) return;
  const trainer = store.trainerById(cls.trainerId);
  const fill = Math.round((cls.bookings.length / cls.capacity) * 100);

  const content = `
    <div class="flex between center wrap gap-10">
      <div>
        <div class="strong" style="font-size:18px">${esc(cls.name)}</div>
        <div class="muted small">${esc(cls.day)} · ${esc(cls.time)} · ${cls.duration} min · ${esc(cls.room)}</div>
      </div>
      <div class="flex gap-6 wrap">${badge(cls.level, 'violet')}<span id="capBadge">${badge(`${cls.bookings.length}/${cls.capacity} booked`, fill >= 90 ? 'amber' : 'blue')}</span></div>
    </div>

    <div class="mt-20">
      <div class="flex between center mb-8"><span class="small muted">Capacity</span><span class="strong" id="capPct">${fill}%</span></div>
      <div id="capBar">${progressBar(fill, fill >= 90 ? 'red' : fill >= 60 ? 'amber' : 'green')}</div>
    </div>

    <div class="section-title">Instructor</div>
    <div class="flex center gap-10">
      ${avatar(trainer?.name || 'Staff', 'avatar-sm')}
      <div><div class="strong small">${esc(trainer?.name || 'Unassigned')}</div><div class="muted" style="font-size:11.5px">${esc(trainer?.specialty || '')}</div></div>
    </div>

    <div class="section-title">Roster</div>
    <div id="rosterWrap">${rosterHTML(cls)}</div>

    <form id="bookForm" class="flex gap-8 mt-16" style="align-items:flex-end">
      <div class="field grow">
        <label>Book a member</label>
        <select class="select w-full" id="bookSelect">${bookableOptions(cls) || '<option value="">No eligible members</option>'}</select>
      </div>
      <button class="btn btn-primary" type="submit" ${cls.bookings.length >= cls.capacity ? 'disabled' : ''}>${icon('plus', 14)} Book</button>
    </form>

    <div class="flex gap-8 wrap mt-20">
      <button class="btn btn-outline btn-sm" data-cact="edit">${icon('edit', 14)} Edit class</button>
      <button class="btn btn-danger-soft btn-sm" data-cact="delete" style="margin-left:auto">${icon('trash', 14)} Delete class</button>
    </div>`;

  openModal({
    title: 'Class details',
    subtitle: `${cls.day} ${cls.time} · ${cls.room}`,
    content,
    size: 'lg',
    onMount: (el, close) => {
      const refresh = () => {
        const fresh = store.classById(classId);
        const pct = Math.round((fresh.bookings.length / fresh.capacity) * 100);
        el.querySelector('#rosterWrap').innerHTML = rosterHTML(fresh);
        el.querySelector('#capBadge').innerHTML = badge(`${fresh.bookings.length}/${fresh.capacity} booked`, pct >= 90 ? 'amber' : 'blue');
        el.querySelector('#capPct').textContent = `${pct}%`;
        el.querySelector('#capBar').innerHTML = progressBar(pct, pct >= 90 ? 'red' : pct >= 60 ? 'amber' : 'green');
        el.querySelector('#bookForm button[type="submit"]').disabled = fresh.bookings.length >= fresh.capacity;
        const select = el.querySelector('#bookSelect');
        select.innerHTML = bookableOptions(fresh) || '<option value="">No eligible members</option>';
        el.querySelectorAll('[data-remove]').forEach((btn) => {
          btn.addEventListener('click', () => {
            store.cancelBooking(classId, btn.dataset.remove);
            refresh();
            toast('Member removed from class', 'info');
          });
        });
      };

      el.querySelector('#bookForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const memberId = el.querySelector('#bookSelect').value;
        if (!memberId) { toast('No eligible member selected.', 'error'); return; }
        const result = store.bookMember(classId, memberId);
        if (result.ok) {
          refresh();
          toast(`${store.memberName(store.memberById(memberId))} booked into ${cls.name}`, 'success');
        } else toast(result.reason, 'error');
      });
      refresh();

      el.querySelectorAll('[data-cact]').forEach((btn) => btn.addEventListener('click', async () => {
        if (btn.dataset.cact === 'edit') { close(); openClassForm(cls.id); }
        if (btn.dataset.cact === 'delete') {
          const ok = await confirmDialog({ title: 'Delete class?', message: `Remove ${cls.name} from the weekly schedule?`, confirmText: 'Delete class' });
          if (ok) {
            store.mutate((s) => { s.classes = s.classes.filter((c) => c.id !== cls.id); });
            close();
            toast('Class removed', 'info');
          }
        }
      }));
    },
  });
}

function openClassForm(classId = null) {
  const c = classId ? store.classById(classId) : null;
  const content = `
    <form id="classForm">
      <div class="form-grid">
        <div class="field full"><label>Class name <span class="req">*</span></label><input class="input" name="name" required value="${esc(c?.name || '')}" placeholder="e.g. Power HIIT" /></div>
        <div class="field">
          <label>Day</label>
          <select class="select w-full" name="day">${WEEKDAYS.map((d) => `<option ${d === c?.day ? 'selected' : ''}>${d}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Start time</label><input class="input" type="time" name="time" value="${esc(c?.time || '18:00')}" /></div>
        <div class="field"><label>Duration (min)</label><input class="input" type="number" min="15" step="5" name="duration" value="${c?.duration ?? 45}" /></div>
        <div class="field">
          <label>Instructor</label>
          <select class="select w-full" name="trainerId">${trainerOptions(c?.trainerId || 't1', false)}</select>
        </div>
        <div class="field">
          <label>Room / zone</label>
          <select class="select w-full" name="room">${ROOMS.map((r) => `<option ${r === c?.room ? 'selected' : ''}>${r}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Capacity</label><input class="input" type="number" min="1" step="1" name="capacity" value="${c?.capacity ?? 16}" /></div>
        <div class="field">
          <label>Level</label>
          <select class="select w-full" name="level">${LEVELS.map((l) => `<option ${l === c?.level ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} ${c ? 'Save class' : 'Schedule class'}</button>
      </div>
    </form>`;

  openModal({
    title: c ? 'Edit class' : 'Schedule a class',
    subtitle: 'Group sessions appear on the weekly schedule and dashboard.',
    content,
    size: 'lg',
    onMount: (el, close) => {
      el.querySelector('#classForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('Class name is required.', 'error'); return; }
        const data = {
          name,
          day: fd.get('day'),
          time: fd.get('time'),
          duration: Number(fd.get('duration')) || 45,
          trainerId: fd.get('trainerId'),
          room: fd.get('room'),
          capacity: Math.max(1, Number(fd.get('capacity')) || 16),
          level: fd.get('level'),
        };
        if (c) {
          store.mutate((s) => {
            const target = s.classes.find((x) => x.id === c.id);
            if (target) Object.assign(target, data);
          });
          toast('Class updated', 'success');
        } else {
          const id = store.nextId('c', store.getState().classes);
          store.mutate((s) => s.classes.push({ id, bookings: [], ...data }));
          toast(`${name} scheduled`, 'success');
        }
        close();
      });
    },
  });
}

export default {
  title: 'Classes',
  render(root) {
    const s = store.getState();
    const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    const fill = store.classAttendanceRate();
    const totalBookings = s.classes.reduce((acc, c) => acc + c.bookings.length, 0);
    const totalCapacity = s.classes.reduce((acc, c) => acc + c.capacity, 0);

    const schedule = WEEKDAYS.map((day) => {
      const classes = s.classes
        .filter((c) => c.day === day)
        .sort((a, b) => a.time.localeCompare(b.time));
      return `
        <div class="sched-day ${day === today ? 'today' : ''}">
          <div class="sched-day-head"><span>${DAY_SHORT[day]}</span><span class="dnum">${classes.length}</span></div>
          ${classes.length ? classes.map((c) => {
            const trainer = store.trainerById(c.trainerId);
            const pct = Math.round((c.bookings.length / c.capacity) * 100);
            return `
              <div class="class-card" data-class="${c.id}">
                <div class="class-time"><span>${esc(c.time)}</span><span class="muted">${c.duration}m</span></div>
                <div class="class-name">${esc(c.name)}</div>
                <div class="class-trainer">${icon('user', 10)} ${esc(trainer?.name || 'Staff')}</div>
                <div class="class-cap">
                  <div class="cap-label"><span>${c.bookings.length}/${c.capacity}</span><span>${pct}%</span></div>
                  ${progressBar(pct, pct >= 90 ? 'red' : pct >= 60 ? 'amber' : 'green')}
                </div>
              </div>`;
          }).join('') : '<div class="kanban-empty" style="padding:16px 4px">Rest day</div>'}
        </div>`;
    }).join('');

    root.innerHTML = `
      ${pageHead({
        title: 'Classes',
        sub: 'Weekly group schedule, instructor coverage and live capacity.',
        actions: `
          <button class="btn btn-outline" data-action="export">${icon('download', 15)} Export roster</button>
          <button class="btn btn-primary" data-action="add">${icon('plus', 15)} Schedule class</button>`,
      })}

      <div class="stat-strip">
        <span class="strip-item"><b>${s.classes.length}</b> sessions / week</span>
        <span class="strip-item"><b>${totalBookings}</b> bookings</span>
        <span class="strip-item"><span class="dot" style="background:var(--amber)"></span><b>${fill}%</b> average fill</span>
        <span class="strip-item"><b>${s.classes.filter((c) => c.day === today).length}</b> today</span>
        <span class="strip-item"><b>${s.trainers.filter((t) => t.status === 'active').length}</b> active instructors</span>
      </div>

      ${s.classes.length ? `<div class="card pad" style="padding:14px"><div class="schedule">${schedule}</div></div>`
        : `<div class="card">${emptyState({ iconName: 'calendar', title: 'No classes scheduled', text: 'Create your first group session to start taking bookings.', action: '<button class="btn btn-primary btn-sm" data-action="add">Schedule class</button>' })}</div>`}
    `;

    root.onclick = (e) => {
      const add = e.target.closest('[data-action="add"]');
      if (add) { openClassForm(); return; }
      if (e.target.closest('[data-action="export"]')) {
        const rows = [['Class', 'Day', 'Time', 'Duration', 'Instructor', 'Room', 'Level', 'Booked', 'Capacity']];
        s.classes.forEach((c) => rows.push([c.name, c.day, c.time, c.duration, store.trainerById(c.trainerId)?.name || '', c.room, c.level, c.bookings.length, c.capacity]));
        csvDownload(`ironpulse-classes-${todayISO()}.csv`, rows);
        toast('Class roster exported', 'success');
        return;
      }
      const card = e.target.closest('[data-class]');
      if (card) openClassDetail(card.dataset.class);
    };
  },
};
