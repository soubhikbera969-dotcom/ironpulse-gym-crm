/* Settings: gym profile, appearance, data management. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import { pageHead, toast, confirmDialog } from '../ui.js';
import { esc, fmtNumber, downloadFile, todayISO } from '../utils.js';

function storageKB() {
  try {
    const raw = localStorage.getItem('ironpulse.crm.v1') || '';
    return Math.max(1, Math.round(new Blob([raw]).size / 1024));
  } catch {
    return 0;
  }
}

export default {
  title: 'Settings',
  render(root) {
    const s = store.getState();
    const st = s.settings;
    const theme = document.documentElement.dataset.theme || 'light';
    const counts = {
      members: s.members.length,
      payments: s.payments.length,
      equipment: s.equipment.length,
      checkins: s.checkins.length,
    };
    const storage = storageKB();
    const cur = st.currency || '$';

    root.innerHTML = `
      ${pageHead({
        title: 'Settings',
        sub: 'Gym profile, appearance and data management.',
        actions: `<span class="badge b-slate">${icon('shield', 12)} Local-first · data stays in this browser</span>`,
      })}

      <div class="settings-grid">
        <div class="card">
          <div class="card-head"><div><div class="card-title">Gym profile</div><div class="card-sub">Shown across the app and on exported reports</div></div></div>
          <div class="card-body">
            <form id="settingsForm">
              <div class="form-grid">
                <div class="field"><label>Gym name</label><input class="input" name="gymName" value="${esc(st.gymName || '')}" /></div>
                <div class="field"><label>Owner / manager</label><input class="input" name="owner" value="${esc(st.owner || '')}" /></div>
                <div class="field"><label>Role label</label><input class="input" name="ownerRole" value="${esc(st.ownerRole || '')}" /></div>
                <div class="field"><label>Email</label><input class="input" type="email" name="email" value="${esc(st.email || '')}" /></div>
                <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(st.phone || '')}" /></div>
                <div class="field"><label>Currency symbol</label>
                  <select class="select w-full" name="currency">
                    ${['$', '€', '£', '₹', 'C$', 'A$'].map((c) => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}
                  </select>
                </div>
                <div class="field full"><label>Address</label><input class="input" name="address" value="${esc(st.address || '')}" /></div>
                <div class="field"><label>Floor capacity</label><input class="input" type="number" min="1" step="1" name="capacity" value="${st.capacity || 180}" /></div>
                <div class="field"><label>Founded</label><input class="input" type="number" name="founded" value="${st.founded || 2019}" /></div>
              </div>
              <div class="form-foot">
                <button type="submit" class="btn btn-primary">${icon('check', 15)} Save settings</button>
              </div>
            </form>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card">
            <div class="card-head"><div><div class="card-title">Appearance</div><div class="card-sub">Theme preference for this device</div></div></div>
            <div class="card-body">
              <div class="segmented" id="themeSeg">
                <button data-theme-choice="light" class="${theme === 'light' ? 'active' : ''}">${icon('sun', 14)} Light</button>
                <button data-theme-choice="dark" class="${theme === 'dark' ? 'active' : ''}">${icon('moon', 14)} Dark</button>
              </div>
              <p class="small muted mt-8">The interface uses an accessible palette in both modes. Preference is stored locally.</p>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><div><div class="card-title">Data management</div><div class="card-sub">Backup, restore or reset the workspace</div></div></div>
            <div class="card-body">
              <div class="mini-list">
                <div class="mini-row"><span class="mr-l">${icon('users', 14)} Members</span><span class="mr-r">${fmtNumber(counts.members)}</span></div>
                <div class="mini-row"><span class="mr-l">${icon('receipt', 14)} Payment records</span><span class="mr-r">${fmtNumber(counts.payments)}</span></div>
                <div class="mini-row"><span class="mr-l">${icon('dumbbell', 14)} Equipment assets</span><span class="mr-r">${fmtNumber(counts.equipment)}</span></div>
                <div class="mini-row"><span class="mr-l">${icon('scan', 14)} Check-in events</span><span class="mr-r">${fmtNumber(counts.checkins)}</span></div>
                <div class="mini-row"><span class="mr-l">${icon('file', 14)} Local storage used</span><span class="mr-r">${storage} KB</span></div>
              </div>
              <div class="flex gap-8 wrap mt-16">
                <button class="btn btn-outline btn-sm" data-action="backup">${icon('download', 14)} Export backup</button>
                <button class="btn btn-outline btn-sm" data-action="import">${icon('upload', 14)} Import backup</button>
                <input type="file" id="importFile" accept="application/json,.json" hidden />
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><div><div class="card-title">About</div><div class="card-sub">IronPulse Gym Operations CRM</div></div><span class="badge b-orange">v1.0</span></div>
            <div class="card-body">
              <p class="small muted" style="line-height:1.6">A complete gym management workspace covering memberships, front-desk check-ins, classes, trainers, equipment assets, facility inspections, maintenance work orders and billing.</p>
              <div class="amenities mt-12">
                <span class="chip">Offline-first</span><span class="chip">No tracking</span><span class="chip">CSV exports</span><span class="chip">JSON backup</span>
              </div>
            </div>
          </div>

          <div class="card danger-zone">
            <div class="card-head"><div><div class="card-title">Danger zone</div><div class="card-sub">Destructive actions — proceed with care</div></div></div>
            <div class="card-body">
              <p class="small muted mb-12">Clearing removes every member, payment, asset, work order and class. Export a backup first if you have data worth keeping.</p>
              <button class="btn btn-danger-soft btn-sm" data-action="reset">${icon('refresh', 14)} Clear all data</button>
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#settingsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      store.mutate((state) => {
        Object.assign(state.settings, {
          gymName: String(fd.get('gymName') || '').trim() || state.settings.gymName,
          owner: String(fd.get('owner') || '').trim() || state.settings.owner,
          ownerRole: String(fd.get('ownerRole') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
          currency: fd.get('currency'),
          address: String(fd.get('address') || '').trim(),
          capacity: Math.max(1, Number(fd.get('capacity')) || 180),
          founded: Number(fd.get('founded')) || state.settings.founded,
        });
      });
      toast('Settings saved', 'success');
    });

    root.querySelector('#themeSeg').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme-choice]');
      if (!btn) return;
      const choice = btn.dataset.themeChoice;
      document.documentElement.dataset.theme = choice;
      try { localStorage.setItem('ironpulse.theme', choice); } catch { /* noop */ }
      const topBtn = document.getElementById('themeBtn');
      if (topBtn) topBtn.innerHTML = icon(choice === 'dark' ? 'sun' : 'moon', 17);
      root.querySelectorAll('[data-theme-choice]').forEach((b) => b.classList.toggle('active', b === btn));
    });

    const fileInput = root.querySelector('#importFile');
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        store.importBackup(text);
        toast('Backup imported successfully', 'success');
      } catch (err) {
        toast(`Import failed: ${err.message}`, 'error');
      }
      fileInput.value = '';
    });

    root.onclick = async (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (action === 'backup') {
        downloadFile(`ironpulse-backup-${todayISO()}.json`, store.exportBackup(), 'application/json;charset=utf-8');
        toast('Backup exported', 'success');
      } else if (action === 'import') {
        fileInput.click();
      } else if (action === 'reset') {
        const ok = await confirmDialog({
          title: 'Clear all data?',
          message: 'Every member, payment, equipment asset, work order and class will be removed. Membership plans are kept. This cannot be undone.',
          confirmText: 'Clear data',
        });
        if (ok) {
          store.clearData();
          toast('Workspace cleared', 'info');
        }
      }
    };
  },
};
