/* Equipment asset register, service history and condition tracking. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, kpiCard, badge, toast, confirmDialog, openModal,
  equipmentStatusBadge, equipmentStatusLabel, conditionBadge,
} from '../ui.js';
import {
  fmtMoney, fmtDate, fmtNumber, esc, daysUntil, todayISO, csvDownload, addDays,
} from '../utils.js';
import {
  openServiceModal, openTicketModal, zoneOptions, serviceBadge,
} from './shared.js';

const ui = { q: '', category: 'all', zone: 'all', status: 'all' };
const CATEGORIES = ['Cardio', 'Strength', 'Free Weights', 'Functional', 'Accessories', 'Recovery'];

const catIcon = {
  Cardio: 'activity',
  Strength: 'dumbbell',
  'Free Weights': 'dumbbell',
  Functional: 'target',
  Accessories: 'box',
  Recovery: 'heart',
};

function filteredEquipment() {
  const q = ui.q.trim().toLowerCase();
  return store.getState().equipment.filter((e) => {
    if (ui.category !== 'all' && e.category !== ui.category) return false;
    if (ui.zone !== 'all' && e.zoneId !== ui.zone) return false;
    if (ui.status !== 'all' && e.status !== ui.status) return false;
    if (!q) return true;
    return [e.name, e.brand, e.model, e.serial, e.category].join(' ').toLowerCase().includes(q);
  });
}

function rowsHTML(list) {
  if (!list.length) {
    return `<tr><td colspan="8"><div class="empty" style="padding:36px">
      <div class="empty-ic">${icon('dumbbell', 22)}</div>
      <h3>No equipment found</h3>
      <p>Adjust the filters or add a new asset to the register.</p>
      <button class="btn btn-outline btn-sm" data-action="clear">Clear filters</button>
    </div></td></tr>`;
  }
  return list.map((e) => {
    const zone = store.zoneById(e.zoneId);
    return `
      <tr class="clickable" data-action="view" data-id="${e.id}">
        <td>
          <div class="member-cell">
            <span class="li-icon t-${e.status === 'operational' ? 'slate' : e.status === 'maintenance' ? 'amber' : 'red'}" style="width:34px;height:34px">${icon(catIcon[e.category] || 'dumbbell', 16)}</span>
            <div style="min-width:0">
              <div class="eq-name">${esc(e.name)}</div>
              <div class="eq-sub">${esc(e.brand)} ${esc(e.model)} · <code class="inv">${esc(e.serial)}</code></div>
            </div>
          </div>
        </td>
        <td class="muted">${esc(e.category)}</td>
        <td class="muted">${esc(zone?.name || '—')}</td>
        <td>${equipmentStatusBadge(e.status)}</td>
        <td>${conditionBadge(e.condition)}</td>
        <td>${serviceBadge(e.nextService)}</td>
        <td class="muted nowrap">${fmtNumber(e.usageHours)} h/wk</td>
        <td>
          <div class="row-actions">
            <button class="icon-act good" data-action="service" data-id="${e.id}" title="Log service" aria-label="Log service">${icon('wrench', 16)}</button>
            <button class="icon-act" data-action="edit" data-id="${e.id}" title="Edit" aria-label="Edit">${icon('edit', 16)}</button>
            <button class="icon-act danger" data-action="delete" data-id="${e.id}" title="Delete" aria-label="Delete">${icon('trash', 16)}</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function openEquipmentForm(equipmentId = null) {
  const e = equipmentId ? store.equipmentById(equipmentId) : null;
  const content = `
    <form id="equipmentForm">
      <div class="form-grid">
        <div class="field full"><label>Equipment name <span class="req">*</span></label><input class="input" name="name" required value="${esc(e?.name || '')}" placeholder="e.g. Treadmill Pro X100" /></div>
        <div class="field">
          <label>Category</label>
          <select class="select w-full" name="category">
            ${CATEGORIES.map((c) => `<option ${c === e?.category ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Zone</label>
          <select class="select w-full" name="zoneId">${zoneOptions(e?.zoneId || 'z1')}</select>
        </div>
        <div class="field"><label>Brand</label><input class="input" name="brand" value="${esc(e?.brand || '')}" placeholder="Rogue" /></div>
        <div class="field"><label>Model</label><input class="input" name="model" value="${esc(e?.model || '')}" placeholder="RM-6" /></div>
        <div class="field"><label>Serial number</label><input class="input" name="serial" value="${esc(e?.serial || '')}" placeholder="ROG-PR-0001" /></div>
        <div class="field">
          <label>Status</label>
          <select class="select w-full" name="status">
            <option value="operational" ${e?.status === 'operational' || !e ? 'selected' : ''}>Operational</option>
            <option value="maintenance" ${e?.status === 'maintenance' ? 'selected' : ''}>In maintenance</option>
            <option value="out-of-service" ${e?.status === 'out-of-service' ? 'selected' : ''}>Out of service</option>
          </select>
        </div>
        <div class="field">
          <label>Condition</label>
          <select class="select w-full" name="condition">
            ${['Excellent', 'Good', 'Fair', 'Poor'].map((c) => `<option ${c === e?.condition ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Purchased on</label><input class="input" type="date" name="purchasedAt" value="${esc(e?.purchasedAt || todayISO())}" /></div>
        <div class="field"><label>Warranty until</label><input class="input" type="date" name="warrantyUntil" value="${esc(e?.warrantyUntil || addDays(todayISO(), 365))}" /></div>
        <div class="field"><label>Usage (hours / week)</label><input class="input" type="number" min="0" step="1" name="usageHours" value="${e?.usageHours ?? 20}" /></div>
        <div class="field"><label>Last serviced</label><input class="input" type="date" name="lastServiced" value="${esc(e?.lastServiced || todayISO())}" /></div>
        <div class="field"><label>Next service due</label><input class="input" type="date" name="nextService" value="${esc(e?.nextService || addDays(todayISO(), 90))}" /></div>
        <div class="field full"><label>Notes</label><textarea class="textarea" name="notes" placeholder="Known issues, parts, calibration notes…">${esc(e?.notes || '')}</textarea></div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} ${e ? 'Save asset' : 'Add equipment'}</button>
      </div>
    </form>`;

  openModal({
    title: e ? 'Edit equipment' : 'Add equipment',
    subtitle: e ? `${e.name} · ${e.brand} ${e.model}` : 'Register a new machine or piece of kit.',
    content,
    size: 'lg',
    onMount: (el, close) => {
      el.querySelector('#equipmentForm').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('Equipment name is required.', 'error'); return; }
        const data = {
          name,
          category: fd.get('category'),
          zoneId: fd.get('zoneId'),
          brand: String(fd.get('brand') || ''),
          model: String(fd.get('model') || ''),
          serial: String(fd.get('serial') || ''),
          status: fd.get('status'),
          condition: fd.get('condition'),
          purchasedAt: fd.get('purchasedAt'),
          warrantyUntil: fd.get('warrantyUntil'),
          usageHours: Number(fd.get('usageHours')) || 0,
          lastServiced: fd.get('lastServiced'),
          nextService: fd.get('nextService'),
          notes: String(fd.get('notes') || ''),
        };
        if (e) {
          store.mutate((s) => {
            const target = s.equipment.find((x) => x.id === e.id);
            if (target) Object.assign(target, data);
          });
          toast('Equipment updated', 'success');
        } else {
          const id = store.nextId('e', store.getState().equipment);
          store.mutate((s) => s.equipment.push({ id, serviceHistory: [], ...data }));
          toast(`${name} added`, 'success');
        }
        close();
      });
    },
  });
}

function openEquipmentDetail(equipmentId) {
  const e = store.equipmentById(equipmentId);
  if (!e) return;
  const zone = store.zoneById(e.zoneId);
  const cur = store.currency();
  const warrantyLeft = daysUntil(e.warrantyUntil);
  const history = (e.serviceHistory || []).slice().sort((a, b) => b.date.localeCompare(a.date));

  const content = `
    <div class="flex between center wrap gap-12">
      <div class="flex center gap-12">
        <span class="li-icon t-orange" style="width:44px;height:44px">${icon(catIcon[e.category] || 'dumbbell', 20)}</span>
        <div>
          <div class="strong" style="font-size:16px">${esc(e.name)}</div>
          <div class="muted small">${esc(e.brand)} ${esc(e.model)} · ${esc(zone?.name || '—')}</div>
        </div>
      </div>
      <div class="flex gap-6 wrap">${equipmentStatusBadge(e.status)}${conditionBadge(e.condition)}</div>
    </div>

    <div class="flex gap-8 wrap mt-16">
      <button class="btn btn-primary btn-sm" data-eact="service">${icon('wrench', 14)} Log service</button>
      <button class="btn btn-outline btn-sm" data-eact="issue">${icon('alert', 14)} Report issue</button>
      <button class="btn btn-outline btn-sm" data-eact="edit">${icon('edit', 14)} Edit</button>
    </div>

    <div class="section-title">Asset details</div>
    <div class="info-grid">
      <div class="info-cell"><div class="ic-label">Serial</div><div class="ic-val"><code class="inv">${esc(e.serial || '—')}</code></div></div>
      <div class="info-cell"><div class="ic-label">Category</div><div class="ic-val">${esc(e.category)}</div></div>
      <div class="info-cell"><div class="ic-label">Zone</div><div class="ic-val">${esc(zone?.name || '—')}</div></div>
      <div class="info-cell"><div class="ic-label">Usage</div><div class="ic-val">${fmtNumber(e.usageHours)} hours / week</div></div>
      <div class="info-cell"><div class="ic-label">Purchased</div><div class="ic-val">${fmtDate(e.purchasedAt)}</div></div>
      <div class="info-cell"><div class="ic-label">Warranty</div><div class="ic-val">${fmtDate(e.warrantyUntil)} <span class="muted small">(${warrantyLeft >= 0 ? `${warrantyLeft}d left` : 'expired'})</span></div></div>
      <div class="info-cell"><div class="ic-label">Last serviced</div><div class="ic-val">${fmtDate(e.lastServiced)}</div></div>
      <div class="info-cell"><div class="ic-label">Next service</div><div class="ic-val">${fmtDate(e.nextService)} ${serviceBadge(e.nextService)}</div></div>
      ${e.notes ? `<div class="info-cell" style="grid-column:1/-1"><div class="ic-label">Notes</div><div class="ic-val">${esc(e.notes)}</div></div>` : ''}
    </div>

    <div class="section-title">Service history</div>
    ${history.length ? `<div class="timeline">${history.map((h) => `
      <div class="tl-item green">
        <div class="tl-title">${esc(h.type || 'Service')} — ${fmtMoney(h.cost || 0, cur)}</div>
        <div class="tl-sub">${fmtDate(h.date)} · ${esc(h.tech || 'Technician')}${h.notes ? ` · ${esc(h.notes)}` : ''}</div>
      </div>`).join('')}</div>` : '<p class="muted small">No service history recorded yet.</p>'}
  `;

  openModal({
    title: 'Equipment details',
    subtitle: 'Asset record and maintenance history',
    content,
    drawer: true,
    onMount: (el, close) => {
      el.querySelectorAll('[data-eact]').forEach((btn) => btn.addEventListener('click', () => {
        const act = btn.dataset.eact;
        if (act === 'service') { close(); openServiceModal(e.id); }
        if (act === 'issue') { close(); openTicketModal({ assetType: 'equipment', assetId: e.id, title: `${e.name} — ` }); }
        if (act === 'edit') { close(); openEquipmentForm(e.id); }
      }));
    },
  });
}

function exportCSV(list) {
  const rows = [['Asset', 'Category', 'Brand', 'Model', 'Serial', 'Zone', 'Status', 'Condition', 'Usage hrs/wk', 'Last service', 'Next service', 'Purchased', 'Warranty']];
  list.forEach((e) => rows.push([
    e.name, e.category, e.brand, e.model, e.serial, store.zoneById(e.zoneId)?.name || '',
    equipmentStatusLabel[e.status] || e.status, e.condition, e.usageHours, e.lastServiced, e.nextService, e.purchasedAt, e.warrantyUntil,
  ]));
  csvDownload(`ironpulse-equipment-${todayISO()}.csv`, rows);
  toast(`Exported ${list.length} assets`, 'success');
}

export default {
  title: 'Equipment',
  render(root) {
    const s = store.getState();
    const stats = store.equipmentStats();
    const list = filteredEquipment();
    const zones = s.zones;

    root.innerHTML = `
      ${pageHead({
        title: 'Equipment',
        sub: 'Every machine, rack and tool — status, condition, warranty and service schedule.',
        actions: `
          <a class="btn btn-outline" href="#/maintenance">${icon('wrench', 15)} Work orders</a>
          <button class="btn btn-outline" data-action="export">${icon('download', 15)} Export</button>
          <button class="btn btn-primary" data-action="add">${icon('plus', 15)} Add equipment</button>`,
      })}

      ${stats.outOfService > 0 || stats.serviceDue > 0 ? `
        <div class="alert-banner ${stats.outOfService > 0 ? 'danger' : ''}">
          ${icon('alert', 16)}
          <span>${stats.outOfService > 0 ? `<b>${stats.outOfService} asset${stats.outOfService === 1 ? '' : 's'} out of service.</b> ` : ''}${stats.serviceDue > 0 ? `<b>${stats.serviceDue}</b> due for service within 7 days.` : ''}</span>
          <a class="ab-link" href="#/maintenance">Open board</a>
        </div>` : ''}

      <div class="grid grid-kpi" style="grid-template-columns:repeat(6,minmax(0,1fr));margin-bottom:18px">
        ${kpiCard({ label: 'Total assets', value: stats.total, iconName: 'box', tone: 'slate', sub: 'in the register' })}
        ${kpiCard({ label: 'Operational', value: stats.operational, iconName: 'checkCircle', tone: 'green', sub: `${stats.uptimePct}% uptime` })}
        ${kpiCard({ label: 'In maintenance', value: stats.maintenance, iconName: 'wrench', tone: 'amber', sub: 'being serviced' })}
        ${kpiCard({ label: 'Out of service', value: stats.outOfService, iconName: 'alert', tone: 'red', sub: 'blocked for use' })}
        ${kpiCard({ label: 'Service due', value: stats.serviceDue, iconName: 'clock', tone: 'amber', sub: 'within 7 days' })}
        ${kpiCard({ label: 'Warranty expiring', value: stats.warrantyExpiring, iconName: 'shield', tone: 'blue', sub: 'within 60 days' })}
      </div>

      <div class="card">
        <div class="toolbar">
          <div class="search-inline">
            <span class="search-ic">${icon('search', 15)}</span>
            <input id="eqSearch" type="search" placeholder="Search equipment, brand or serial…" value="${esc(ui.q)}" autocomplete="off" />
          </div>
          <select class="select" id="eqCategory">
            <option value="all">All categories</option>
            ${CATEGORIES.map((c) => `<option value="${c}" ${ui.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
          <select class="select" id="eqZone">
            <option value="all">All zones</option>
            ${zones.map((z) => `<option value="${z.id}" ${ui.zone === z.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}
          </select>
          <select class="select" id="eqStatus">
            <option value="all">All statuses</option>
            <option value="operational" ${ui.status === 'operational' ? 'selected' : ''}>Operational</option>
            <option value="maintenance" ${ui.status === 'maintenance' ? 'selected' : ''}>In maintenance</option>
            <option value="out-of-service" ${ui.status === 'out-of-service' ? 'selected' : ''}>Out of service</option>
          </select>
          <span class="grow"></span>
          <span class="muted small" id="eqCount">${list.length} asset${list.length === 1 ? '' : 's'}</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Equipment</th><th>Category</th><th>Zone</th><th>Status</th><th>Condition</th><th>Next service</th><th>Usage</th><th></th></tr></thead>
            <tbody id="eqBody">${rowsHTML(list)}</tbody>
          </table>
        </div>
      </div>
    `;

    const paint = () => {
      const filtered = filteredEquipment();
      root.querySelector('#eqBody').innerHTML = rowsHTML(filtered);
      const c = root.querySelector('#eqCount');
      if (c) c.textContent = `${filtered.length} asset${filtered.length === 1 ? '' : 's'}`;
    };

    root.oninput = (e) => {
      if (e.target.id === 'eqSearch') { ui.q = e.target.value; paint(); }
    };
    root.onchange = (e) => {
      if (e.target.id === 'eqCategory') { ui.category = e.target.value; paint(); }
      if (e.target.id === 'eqZone') { ui.zone = e.target.value; paint(); }
      if (e.target.id === 'eqStatus') { ui.status = e.target.value; paint(); }
    };
    root.onclick = (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      const id = el.dataset.id || el.closest('[data-id]')?.dataset.id;
      if (action === 'add') openEquipmentForm();
      else if (action === 'export') exportCSV(filteredEquipment());
      else if (action === 'view' && id) openEquipmentDetail(id);
      else if (action === 'edit' && id) openEquipmentForm(id);
      else if (action === 'service' && id) openServiceModal(id);
      else if (action === 'delete' && id) {
        const e2 = store.equipmentById(id);
        if (!e2) return;
        confirmDialog({
          title: 'Delete equipment?',
          message: `Remove ${e2.name} (${e2.serial || 'no serial'}) from the asset register? Service history will be deleted.`,
          confirmText: 'Delete asset',
        }).then((ok) => {
          if (ok) {
            store.mutate((st) => { st.equipment = st.equipment.filter((x) => x.id !== id); });
            toast('Equipment deleted', 'info');
          }
        });
      } else if (action === 'clear') {
        ui.q = ''; ui.category = 'all'; ui.zone = 'all'; ui.status = 'all';
        const search = root.querySelector('#eqSearch');
        if (search) search.value = '';
        root.querySelector('#eqCategory').value = 'all';
        root.querySelector('#eqZone').value = 'all';
        root.querySelector('#eqStatus').value = 'all';
        paint();
      }
    };
  },
};
