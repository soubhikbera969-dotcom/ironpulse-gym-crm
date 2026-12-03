/* Facility management: zones, amenities, inspections and issues. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, kpiCard, badge, toast, confirmDialog, openModal, progressBar,
  equipmentStatusBadge, conditionBadge, emptyState,
} from '../ui.js';
import {
  fmtDate, fmtNumber, esc, daysUntil, todayISO, csvDownload, addDays,
} from '../utils.js';
import {
  openTicketModal, zoneOptions, serviceBadge,
} from './shared.js';

const ui = { q: '', zone: 'all', status: 'all' };
const CATEGORIES = ['Climate', 'Plumbing', 'Electrical', 'Lockers', 'Security', 'Safety', 'Audio', 'Recovery', 'Cleaning', 'Other'];

const faTone = { operational: 'green', 'needs-service': 'amber', 'out-of-service': 'red' };
const faLabel = { operational: 'Operational', 'needs-service': 'Needs service', 'out-of-service': 'Out of service' };
const zoneTone = { open: 'green', maintenance: 'amber', closed: 'red' };

const faStatusBadge = (status) => badge(faLabel[status] || status, faTone[status] || 'slate');
const zoneStatusBadge = (status) => badge(status[0].toUpperCase() + status.slice(1), zoneTone[status] || 'slate');

const catIcon = { Climate: 'snow', Plumbing: 'droplet', Electrical: 'zap', Lockers: 'lock', Security: 'shield', Safety: 'heart', Audio: 'music', Recovery: 'flame', Cleaning: 'soup', Other: 'box' };

function filteredAssets() {
  const q = ui.q.trim().toLowerCase();
  return store.getState().facilityAssets.filter((a) => {
    if (ui.zone !== 'all' && a.zoneId !== ui.zone) return false;
    if (ui.status !== 'all' && a.status !== ui.status) return false;
    if (!q) return true;
    return [a.name, a.category, a.notes].join(' ').toLowerCase().includes(q);
  });
}

function assetRowsHTML(list) {
  if (!list.length) {
    return `<tr><td colspan="8"><div class="empty" style="padding:32px"><h3>No facility assets found</h3><p>Adjust filters or add a facility item.</p></div></td></tr>`;
  }
  return list.map((a) => `
    <tr>
      <td>
        <div class="member-cell">
          <span class="li-icon t-slate" style="width:32px;height:32px">${icon(catIcon[a.category] || 'box', 15)}</span>
          <div><div class="eq-name">${esc(a.name)}</div><div class="eq-sub">${esc(a.category)}</div></div>
        </div>
      </td>
      <td class="muted">${esc(store.zoneById(a.zoneId)?.name || '—')}</td>
      <td>${conditionBadge(a.condition)}</td>
      <td>${faStatusBadge(a.status)}</td>
      <td class="muted nowrap">${fmtDate(a.lastInspected)}</td>
      <td>${serviceBadge(a.nextInspection)}</td>
      <td class="muted" style="max-width:220px"><div class="cell-sub" style="max-width:220px">${esc(a.notes || '—')}</div></td>
      <td>
        <div class="row-actions">
          <button class="icon-act" data-action="report" data-id="${a.id}" title="Report issue" aria-label="Report issue">${icon('alert', 16)}</button>
          <button class="icon-act" data-action="edit" data-id="${a.id}" title="Edit" aria-label="Edit">${icon('edit', 16)}</button>
          <button class="icon-act danger" data-action="delete" data-id="${a.id}" title="Delete" aria-label="Delete">${icon('trash', 16)}</button>
        </div>
      </td>
    </tr>`).join('');
}

function openFacilityForm(assetId = null) {
  const a = assetId ? store.facilityAssetById(assetId) : null;
  const content = `
    <form id="facilityForm">
      <div class="form-grid">
        <div class="field full"><label>Asset / amenity name <span class="req">*</span></label><input class="input" name="name" required value="${esc(a?.name || '')}" placeholder="e.g. Sauna Heater" /></div>
        <div class="field">
          <label>Zone</label>
          <select class="select w-full" name="zoneId">${zoneOptions(a?.zoneId || 'z1')}</select>
        </div>
        <div class="field">
          <label>Category</label>
          <select class="select w-full" name="category">
            ${CATEGORIES.map((c) => `<option ${c === a?.category ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Condition</label>
          <select class="select w-full" name="condition">
            ${['Excellent', 'Good', 'Fair', 'Poor'].map((c) => `<option ${c === a?.condition ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Status</label>
          <select class="select w-full" name="status">
            <option value="operational" ${a?.status === 'operational' || !a ? 'selected' : ''}>Operational</option>
            <option value="needs-service" ${a?.status === 'needs-service' ? 'selected' : ''}>Needs service</option>
            <option value="out-of-service" ${a?.status === 'out-of-service' ? 'selected' : ''}>Out of service</option>
          </select>
        </div>
        <div class="field"><label>Last inspected</label><input class="input" type="date" name="lastInspected" value="${esc(a?.lastInspected || todayISO())}" /></div>
        <div class="field"><label>Next inspection</label><input class="input" type="date" name="nextInspection" value="${esc(a?.nextInspection || addDays(todayISO(), 30))}" /></div>
        <div class="field full"><label>Notes</label><textarea class="textarea" name="notes" placeholder="Maintenance notes, vendor details…">${esc(a?.notes || '')}</textarea></div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} ${a ? 'Save asset' : 'Add facility asset'}</button>
      </div>
    </form>`;

  openModal({
    title: a ? 'Edit facility asset' : 'Add facility asset',
    subtitle: a ? a.name : 'Track building systems, amenities and safety equipment.',
    content,
    size: 'lg',
    onMount: (el, close) => {
      el.querySelector('#facilityForm').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('Asset name is required.', 'error'); return; }
        const data = {
          name,
          zoneId: fd.get('zoneId'),
          category: fd.get('category'),
          condition: fd.get('condition'),
          status: fd.get('status'),
          lastInspected: fd.get('lastInspected'),
          nextInspection: fd.get('nextInspection'),
          notes: String(fd.get('notes') || ''),
        };
        if (a) {
          store.mutate((s) => {
            const target = s.facilityAssets.find((x) => x.id === a.id);
            if (target) Object.assign(target, data);
          });
          toast('Facility asset updated', 'success');
        } else {
          const id = store.nextId('fa', store.getState().facilityAssets);
          store.mutate((s) => s.facilityAssets.push({ id, ...data }));
          toast(`${name} added`, 'success');
        }
        close();
      });
    },
  });
}

function openZoneForm(zoneId = null) {
  const z = zoneId ? store.zoneById(zoneId) : null;
  const content = `
    <form id="zoneForm">
      <div class="form-grid">
        <div class="field full"><label>Zone name <span class="req">*</span></label><input class="input" name="name" required value="${esc(z?.name || '')}" placeholder="e.g. Strength Floor" /></div>
        <div class="field">
          <label>Type</label>
          <select class="select w-full" name="type">
            ${['Training floor', 'Studio', 'Amenity', 'Reception', 'Outdoor'].map((t) => `<option ${t === z?.type ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Area (sq ft)</label><input class="input" type="number" min="0" step="1" name="sqft" value="${z?.sqft ?? 0}" /></div>
        <div class="field"><label>Capacity</label><input class="input" type="number" min="0" step="1" name="capacity" value="${z?.capacity ?? 0}" /></div>
        <div class="field full"><label>Amenities (comma separated)</label><input class="input" name="amenities" value="${esc((z?.amenities || []).join(', '))}" placeholder="Showers, Lockers, Towel service" /></div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('check', 15)} ${z ? 'Save zone' : 'Add zone'}</button>
      </div>
    </form>`;

  openModal({
    title: z ? 'Edit zone' : 'Add zone',
    subtitle: 'Define a physical area of the club for assets and capacity tracking.',
    content,
    onMount: (el, close) => {
      el.querySelector('#zoneForm').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const name = String(fd.get('name') || '').trim();
        if (!name) { toast('Zone name is required.', 'error'); return; }
        const data = {
          name,
          type: fd.get('type'),
          sqft: Math.max(0, Number(fd.get('sqft')) || 0),
          capacity: Math.max(0, Number(fd.get('capacity')) || 0),
          amenities: String(fd.get('amenities') || '').split(',').map((x) => x.trim()).filter(Boolean),
        };
        if (z) {
          store.mutate((s) => {
            const target = s.zones.find((x) => x.id === z.id);
            if (target) Object.assign(target, data);
          });
          toast(`${name} updated`, 'success');
        } else {
          const id = store.nextId('z', store.getState().zones);
          store.mutate((s) => s.zones.push({ id, ...data, status: 'open', utilization: 0 }));
          toast(`${name} added`, 'success');
        }
        close();
      });
    },
  });
}

function openZone(zoneId) {
  const zone = store.zoneById(zoneId);
  if (!zone) return;
  const assets = store.getState().facilityAssets.filter((a) => a.zoneId === zone.id);
  const equipment = store.getState().equipment.filter((e) => e.zoneId === zone.id);
  const content = `
    <div class="flex between center wrap gap-10">
      <div>
        <div class="zone-name" style="font-size:20px">${esc(zone.name)}</div>
        <div class="zone-type">${esc(zone.type)} · ${fmtNumber(zone.sqft)} sq ft · capacity ${zone.capacity}</div>
      </div>
      ${zoneStatusBadge(zone.status)}
    </div>

    <div class="mt-20">
      <div class="flex between center mb-8"><span class="small muted">Utilization</span><span class="strong">${zone.utilization}%</span></div>
      ${progressBar(zone.utilization, zone.utilization > 85 ? 'red' : zone.utilization > 60 ? 'amber' : 'green')}
    </div>

    <div class="section-title">Amenities</div>
    <div class="amenities">${(zone.amenities || []).map((a) => `<span class="chip">${esc(a)}</span>`).join('')}</div>

    <div class="section-title">Facility assets in this zone</div>
    ${assets.length ? `<div class="list">${assets.map((a) => `
      <div class="list-item">
        <span class="li-icon t-slate" style="width:32px;height:32px">${icon(catIcon[a.category] || 'box', 15)}</span>
        <div class="li-main">
          <div class="li-title">${esc(a.name)}</div>
          <div class="li-sub">${esc(a.category)} · inspected ${fmtDate(a.lastInspected)}</div>
        </div>
        ${faStatusBadge(a.status)}
        <button class="btn btn-ghost btn-xs" data-zreport="${a.id}">${icon('alert', 12)} Report</button>
      </div>`).join('')}</div>` : '<p class="muted small">No tracked facility assets in this zone.</p>'}

    ${equipment.length ? `
      <div class="section-title">Gym equipment in this zone</div>
      <div class="mini-list">${equipment.map((e) => `<div class="mini-row"><span class="mr-l">${icon('dumbbell', 13)} ${esc(e.name)}</span><span class="mr-r">${equipmentStatusBadge(e.status)}</span></div>`).join('')}</div>` : ''}

    <div class="flex gap-8 wrap mt-20">
      <button class="btn ${zone.status === 'open' ? 'btn-outline' : 'btn-primary'} btn-sm" data-zact="toggle">${zone.status === 'open' ? `${icon('lock', 14)} Mark for maintenance` : `${icon('check', 14)} Reopen zone`}</button>
      <button class="btn btn-outline btn-sm" data-zact="issue">${icon('alert', 14)} Report facility issue</button>
      <button class="btn btn-outline btn-sm" data-zact="add-asset">${icon('plus', 14)} Add asset</button>
      <button class="btn btn-outline btn-sm" data-zact="edit">${icon('edit', 14)} Edit zone</button>
    </div>`;

  openModal({
    title: 'Zone details',
    subtitle: 'Capacity, amenities and linked assets',
    content,
    drawer: true,
    onMount: (el, close) => {
      el.querySelectorAll('[data-zreport]').forEach((btn) => btn.addEventListener('click', () => {
        const asset = store.facilityAssetById(btn.dataset.zreport);
        close();
        openTicketModal({ assetType: 'facility', assetId: btn.dataset.zreport, title: `${asset?.name || 'Facility'} — ` });
      }));
      el.querySelectorAll('[data-zact]').forEach((btn) => btn.addEventListener('click', () => {
        const act = btn.dataset.zact;
        if (act === 'toggle') {
          store.mutate((s) => {
            const z = s.zones.find((x) => x.id === zone.id);
            if (z) z.status = z.status === 'open' ? 'maintenance' : 'open';
          });
          close();
          toast(`${zone.name} status updated`, 'success');
        } else if (act === 'issue') {
          close();
          openTicketModal({ assetType: 'facility', assetId: assets[0]?.id || '', title: `${zone.name} — ` });
        } else if (act === 'add-asset') {
          close();
          openFacilityForm();
        } else if (act === 'edit') {
          close();
          openZoneForm(zone.id);
        }
      }));
    },
  });
}

function exportCSV(list) {
  const rows = [['Asset', 'Zone', 'Category', 'Condition', 'Status', 'Last inspected', 'Next inspection', 'Notes']];
  list.forEach((a) => rows.push([a.name, store.zoneById(a.zoneId)?.name || '', a.category, a.condition, faLabel[a.status] || a.status, a.lastInspected, a.nextInspection, a.notes]));
  csvDownload(`ironpulse-facility-${todayISO()}.csv`, rows);
  toast('Facility report exported', 'success');
}

export default {
  title: 'Facility',
  render(root) {
    const s = store.getState();
    const zones = s.zones;
    const assets = s.facilityAssets;
    const issues = assets.filter((a) => a.status !== 'operational');
    const inspectionsDue = assets.filter((a) => daysUntil(a.nextInspection) <= 7);
    const openZones = zones.filter((z) => z.status === 'open').length;
    const totalCapacity = zones.reduce((acc, z) => acc + z.capacity, 0);
    const list = filteredAssets();

    const zoneCards = zones.map((z) => {
      const zoneAssets = assets.filter((a) => a.zoneId === z.id);
      const issuesInZone = zoneAssets.filter((a) => a.status !== 'operational').length;
      return `
        <div class="card zone-card">
          <div class="zone-head">
            <div>
              <div class="zone-name">${esc(z.name)}</div>
              <div class="zone-type">${esc(z.type)} · ${fmtNumber(z.sqft)} sq ft</div>
            </div>
            ${zoneStatusBadge(z.status)}
          </div>
          <div>
            <div class="flex between center"><span class="zone-cap">${z.utilization}%<small> utilized</small></span><span class="muted small">${z.capacity} capacity</span></div>
            <div class="mt-8">${progressBar(z.utilization, z.utilization > 85 ? 'red' : z.utilization > 60 ? 'amber' : 'green')}</div>
          </div>
          <div class="amenities">
            ${(z.amenities || []).slice(0, 4).map((a) => `<span class="chip">${esc(a)}</span>`).join('')}
            ${z.amenities.length > 4 ? `<span class="chip">+${z.amenities.length - 4}</span>` : ''}
          </div>
          <div class="zone-foot">
            <span class="muted small">${zoneAssets.length} asset${zoneAssets.length === 1 ? '' : 's'}${issuesInZone ? ` · <span style="color:var(--amber)">${issuesInZone} issue${issuesInZone === 1 ? '' : 's'}</span>` : ''}</span>
            <button class="btn btn-outline btn-sm" data-zone="${z.id}">View zone</button>
          </div>
        </div>`;
    }).join('');

    root.innerHTML = `
      ${pageHead({
        title: 'Facility',
        sub: 'Zones, amenities, safety systems and inspection schedule for the whole building.',
        actions: `
          <button class="btn btn-outline" data-action="export">${icon('download', 15)} Export</button>
          <button class="btn btn-outline" data-action="add-zone">${icon('building', 15)} Add zone</button>
          <button class="btn btn-primary" data-action="add">${icon('plus', 15)} Add facility asset</button>`,
      })}

      ${issues.length || inspectionsDue.length ? `
        <div class="alert-banner">
          ${icon('alert', 16)}
          <span>${issues.length ? `<b>${issues.length} facility asset${issues.length === 1 ? '' : 's'}</b> need service. ` : ''}${inspectionsDue.length ? `<b>${inspectionsDue.length}</b> inspection${inspectionsDue.length === 1 ? '' : 's'} due within 7 days.` : ''}</span>
          <a class="ab-link" href="#/maintenance">Open work orders</a>
        </div>` : ''}

      <div class="grid grid-kpi" style="grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:18px">
        ${kpiCard({ label: 'Zones', value: zones.length, iconName: 'building', tone: 'slate', sub: `${openZones} open today` })}
        ${kpiCard({ label: 'Total capacity', value: fmtNumber(totalCapacity), iconName: 'users', tone: 'blue', sub: 'members across zones' })}
        ${kpiCard({ label: 'Facility assets', value: assets.length, iconName: 'box', tone: 'violet', sub: 'tracked building items' })}
        ${kpiCard({ label: 'Issues', value: issues.length, iconName: 'alert', tone: issues.length ? 'amber' : 'green', sub: 'need service' })}
        ${kpiCard({ label: 'Inspections due', value: inspectionsDue.length, iconName: 'calendarCheck', tone: inspectionsDue.length ? 'amber' : 'green', sub: 'within 7 days' })}
      </div>

      ${zones.length
        ? `<div class="grid grid-3 mb-20">${zoneCards}</div>`
        : `<div class="card mb-20">${emptyState({
          iconName: 'building',
          title: 'No zones configured',
          text: 'Create zones for your training floor, studios, locker rooms and amenities so equipment and assets can be tracked by area.',
          action: '<button class="btn btn-primary btn-sm" data-action="add-zone">Add zone</button>',
        })}</div>`}

      <div class="card">
        <div class="card-head">
          <div><div class="card-title">Facility assets & inspections</div><div class="card-sub">HVAC, plumbing, safety, lockers and more</div></div>
          <span class="badge b-amber">${inspectionsDue.length} due soon</span>
        </div>
        <div class="card-body" style="padding:0">
          <div class="table-wrap">
            <div class="toolbar" style="border-bottom:1px solid var(--border);border-radius:0">
              <div class="search-inline">
                <span class="search-ic">${icon('search', 15)}</span>
                <input id="facSearch" type="search" placeholder="Search facility assets…" value="${esc(ui.q)}" autocomplete="off" />
              </div>
              <select class="select" id="facZone">
                <option value="all">All zones</option>
                ${zones.map((z) => `<option value="${z.id}" ${ui.zone === z.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}
              </select>
              <select class="select" id="facStatus">
                <option value="all">All statuses</option>
                <option value="operational" ${ui.status === 'operational' ? 'selected' : ''}>Operational</option>
                <option value="needs-service" ${ui.status === 'needs-service' ? 'selected' : ''}>Needs service</option>
                <option value="out-of-service" ${ui.status === 'out-of-service' ? 'selected' : ''}>Out of service</option>
              </select>
              <span class="grow"></span>
              <span class="muted small" id="facCount">${list.length} asset${list.length === 1 ? '' : 's'}</span>
            </div>
            <table class="table">
              <thead><tr><th>Asset</th><th>Zone</th><th>Condition</th><th>Status</th><th>Last inspected</th><th>Next inspection</th><th>Notes</th><th></th></tr></thead>
              <tbody id="facBody">${assetRowsHTML(list)}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    const paint = () => {
      const filtered = filteredAssets();
      root.querySelector('#facBody').innerHTML = assetRowsHTML(filtered);
      const c = root.querySelector('#facCount');
      if (c) c.textContent = `${filtered.length} asset${filtered.length === 1 ? '' : 's'}`;
    };

    root.oninput = (e) => { if (e.target.id === 'facSearch') { ui.q = e.target.value; paint(); } };
    root.onchange = (e) => {
      if (e.target.id === 'facZone') { ui.zone = e.target.value; paint(); }
      if (e.target.id === 'facStatus') { ui.status = e.target.value; paint(); }
    };
    root.onclick = (e) => {
      const zoneBtn = e.target.closest('[data-zone]');
      if (zoneBtn) { openZone(zoneBtn.dataset.zone); return; }
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      const id = el.dataset.id;
      if (action === 'add') openFacilityForm();
      else if (action === 'add-zone') openZoneForm();
      else if (action === 'export') exportCSV(filteredAssets());
      else if (action === 'edit' && id) openFacilityForm(id);
      else if (action === 'report' && id) {
        const asset = store.facilityAssetById(id);
        openTicketModal({ assetType: 'facility', assetId: id, title: `${asset?.name || 'Facility'} — ` });
      } else if (action === 'delete' && id) {
        const asset = store.facilityAssetById(id);
        if (!asset) return;
        confirmDialog({
          title: 'Delete facility asset?',
          message: `Remove ${asset.name} from the facility register?`,
          confirmText: 'Delete asset',
        }).then((ok) => {
          if (ok) {
            store.mutate((st) => { st.facilityAssets = st.facilityAssets.filter((x) => x.id !== id); });
            toast('Facility asset deleted', 'info');
          }
        });
      }
    };
  },
};
