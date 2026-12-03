/* Billing: invoices, revenue and payment actions. */

import * as store from '../store.js';
import { icon } from '../icons.js';
import {
  pageHead, kpiCard, badge, avatar, toast, confirmDialog, openModal,
  paymentStatusBadge,
} from '../ui.js';
import {
  fmtMoney, fmtDate, fmtNumber, fmtCompact, esc, monthKey, todayISO, csvDownload,
} from '../utils.js';
import { areaChart, donutChart, legend } from '../charts.js';
import { memberOptions, planOptions } from './shared.js';

const ui = { q: '', status: 'all', method: 'all' };

function filteredPayments() {
  const q = ui.q.trim().toLowerCase();
  return store.getState().payments
    .filter((p) => {
      const m = store.memberById(p.memberId);
      if (ui.status !== 'all' && p.status !== ui.status) return false;
      if (ui.method !== 'all' && p.method !== ui.method) return false;
      if (!q) return true;
      return [p.invoice, m?.name, m?.email, p.note].join(' ').toLowerCase().includes(q);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.invoice.localeCompare(a.invoice));
}

function rowsHTML(list) {
  if (!list.length) {
    return `<tr><td colspan="8"><div class="empty" style="padding:32px"><h3>No payments match</h3><p>Try a different filter or record a new payment.</p></div></td></tr>`;
  }
  const cur = store.currency();
  return list.slice(0, 200).map((p) => {
    const m = store.memberById(p.memberId);
    const plan = store.planById(p.planId);
    return `
      <tr>
        <td><code class="inv">${esc(p.invoice)}</code></td>
        <td>
          <div class="member-cell">
            ${avatar(m?.name || 'Unknown', 'avatar-sm')}
            <div><div class="cell-name">${esc(m?.name || 'Deleted member')}</div><div class="cell-sub">${esc(m?.email || '')}</div></div>
          </div>
        </td>
        <td><span class="plan-pill"><span class="pdot" style="background:${plan?.color || '#94a3b8'}"></span>${esc(plan?.name || '—')}</span></td>
        <td class="strong nowrap">${fmtMoney(p.amount, cur)}</td>
        <td class="muted">${esc(p.method)}</td>
        <td class="muted nowrap">${fmtDate(p.date)}</td>
        <td>${paymentStatusBadge(p.status)}</td>
        <td>
          <div class="row-actions">
            ${p.status === 'pending' ? `<button class="icon-act good" data-pact="paid" data-id="${p.id}" title="Mark paid">${icon('check', 16)}</button>` : ''}
            ${p.status === 'paid' ? `<button class="icon-act" data-pact="refund" data-id="${p.id}" title="Refund">${icon('refresh', 16)}</button>` : ''}
            <button class="icon-act danger" data-pact="delete" data-id="${p.id}" title="Delete">${icon('trash', 16)}</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function openPaymentModal() {
  const plans = store.getState().plans;
  const content = `
    <form id="paymentForm">
      <div class="form-grid">
        <div class="field full">
          <label>Member <span class="req">*</span></label>
          <select class="select w-full" name="memberId" id="payMember" required>${memberOptions()}</select>
        </div>
        <div class="field">
          <label>Plan</label>
          <select class="select w-full" name="planId" id="payPlan">${planOptions()}</select>
        </div>
        <div class="field"><label>Amount <span class="req">*</span></label><input class="input" type="number" min="0" step="1" name="amount" id="payAmount" value="${plans[0]?.price ?? 49}" required /></div>
        <div class="field">
          <label>Method</label>
          <select class="select w-full" name="method"><option>Card</option><option>ACH</option><option>Cash</option></select>
        </div>
        <div class="field"><label>Payment date</label><input class="input" type="date" name="date" value="${todayISO()}" /></div>
        <div class="field">
          <label>Status</label>
          <select class="select w-full" name="status"><option value="paid">Paid</option><option value="pending">Pending</option></select>
        </div>
        <div class="field"><label>Note</label><input class="input" name="note" placeholder="e.g. PT package, joining fee" /></div>
      </div>
      <div class="form-foot">
        <button type="button" class="btn btn-outline" data-close>Cancel</button>
        <button type="submit" class="btn btn-primary">${icon('receipt', 15)} Record payment</button>
      </div>
    </form>`;

  openModal({
    title: 'Record a payment',
    subtitle: 'Creates an invoice and updates revenue reporting.',
    content,
    onMount: (el, close) => {
      const memberSel = el.querySelector('#payMember');
      const planSel = el.querySelector('#payPlan');
      const amountInput = el.querySelector('#payAmount');
      const syncPlan = () => {
        const m = store.memberById(memberSel.value);
        if (m) {
          planSel.value = m.planId;
          const plan = store.planById(m.planId);
          if (plan) amountInput.value = plan.price;
        }
      };
      memberSel.addEventListener('change', syncPlan);
      planSel.addEventListener('change', () => {
        const plan = store.planById(planSel.value);
        if (plan) amountInput.value = plan.price;
      });
      syncPlan();

      el.querySelector('#paymentForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const memberId = fd.get('memberId');
        if (!memberId) { toast('Select a member.', 'error'); return; }
        const payment = {
          id: `pay_${Date.now()}`,
          invoice: store.nextInvoiceNo(),
          memberId,
          planId: fd.get('planId'),
          amount: Number(fd.get('amount')) || 0,
          date: fd.get('date') || todayISO(),
          method: fd.get('method'),
          status: fd.get('status'),
          note: String(fd.get('note') || 'Manual payment'),
        };
        store.mutate((s) => s.payments.push(payment));
        close();
        toast(`Payment ${payment.invoice} recorded`, 'success');
      });
    },
  });
}

function exportCSV(list) {
  const rows = [['Invoice', 'Member', 'Plan', 'Amount', 'Method', 'Date', 'Status', 'Note']];
  list.forEach((p) => rows.push([
    p.invoice, store.memberById(p.memberId)?.name || '', store.planById(p.planId)?.name || '',
    p.amount, p.method, p.date, p.status, p.note || '',
  ]));
  csvDownload(`ironpulse-payments-${todayISO()}.csv`, rows);
  toast(`Exported ${list.length} invoices`, 'success');
}

export default {
  title: 'Billing',
  render(root) {
    const s = store.getState();
    const cur = store.currency();
    const collected = store.collectedThisMonth();
    const pending = store.pendingAmount();
    const refunded = store.refundedAmount();
    const series = store.revenueSeries(12);
    const paidThisMonth = s.payments.filter((p) => p.status === 'paid' && monthKey(p.date) === monthKey(todayISO()));
    const avg = s.members.length ? Math.round(store.memberStats().mrr / Math.max(1, store.memberStats().active)) : 0;
    const mrrDist = s.plans.map((p) => ({
      label: p.name,
      color: p.color,
      value: store.membersOnPlan(p.id).length * store.monthlyValue(p),
    })).filter((d) => d.value > 0);
    const list = filteredPayments();

    root.innerHTML = `
      ${pageHead({
        title: 'Billing',
        sub: 'Invoices, cashflow and membership revenue at a glance.',
        actions: `
          <button class="btn btn-outline" data-action="export">${icon('download', 15)} Export</button>
          <button class="btn btn-primary" data-action="add">${icon('plus', 15)} Record payment</button>`,
      })}

      <div class="grid grid-kpi" style="grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:18px">
        ${kpiCard({ label: 'Collected this month', value: fmtMoney(collected, cur), iconName: 'billing', tone: 'green', sub: `${paidThisMonth.length} transactions` })}
        ${kpiCard({ label: 'Pending', value: fmtMoney(pending, cur), iconName: 'clock', tone: 'amber', sub: 'awaiting collection' })}
        ${kpiCard({ label: 'Refunded', value: fmtMoney(refunded, cur), iconName: 'refresh', tone: 'violet', sub: 'all time' })}
        ${kpiCard({ label: 'Avg. revenue / active member', value: fmtMoney(avg, cur), iconName: 'users', tone: 'blue', sub: 'recurring value' })}
        ${kpiCard({ label: 'Monthly recurring', value: fmtMoney(store.memberStats().mrr, cur), iconName: 'trendUp', tone: 'orange', sub: 'active plans' })}
      </div>

      <div class="grid" style="grid-template-columns:minmax(0,1.8fr) minmax(0,1fr);margin-bottom:16px">
        <div class="card">
          <div class="card-head">
            <div><div class="card-title">Revenue trend</div><div class="card-sub">Collected payments · last 12 months</div></div>
            <span class="badge b-green">${icon('arrowUp', 11)} ${fmtMoney(series.reduce((a, m) => a + m.value, 0), cur)}</span>
          </div>
          <div class="card-body">
            ${areaChart({
              labels: series.map((m) => m.label), values: series.map((m) => m.value),
              height: 224, color: '#0e9f6e',
              axisFormat: (v) => fmtCompact(v, cur), format: (v) => fmtMoney(v, cur),
            })}
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><div class="card-title">Recurring revenue mix</div><div class="card-sub">Active plans by MRR</div></div></div>
          <div class="card-body">
            <div class="flex center gap-12" style="flex-direction:column">
              ${donutChart({ data: mrrDist, size: 168, thickness: 20, centerTitle: fmtCompact(store.memberStats().mrr, cur), centerSub: 'MRR' })}
              ${legend(mrrDist)}
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="toolbar">
          <div class="search-inline">
            <span class="search-ic">${icon('search', 15)}</span>
            <input id="paySearch" type="search" placeholder="Search invoice, member or note…" value="${esc(ui.q)}" autocomplete="off" />
          </div>
          <select class="select" id="payStatus">
            <option value="all">All statuses</option>
            <option value="paid" ${ui.status === 'paid' ? 'selected' : ''}>Paid</option>
            <option value="pending" ${ui.status === 'pending' ? 'selected' : ''}>Pending</option>
            <option value="refunded" ${ui.status === 'refunded' ? 'selected' : ''}>Refunded</option>
          </select>
          <select class="select" id="payMethod">
            <option value="all">All methods</option>
            ${['Card', 'ACH', 'Cash'].map((m) => `<option value="${m}" ${ui.method === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
          <span class="grow"></span>
          <span class="muted small" id="payCount">${list.length} invoice${list.length === 1 ? '' : 's'}</span>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Invoice</th><th>Member</th><th>Plan</th><th>Amount</th><th>Method</th><th>Date</th><th>Status</th><th></th></tr></thead>
            <tbody id="payBody">${rowsHTML(list)}</tbody>
          </table>
        </div>
      </div>
    `;

    const paint = () => {
      const filtered = filteredPayments();
      root.querySelector('#payBody').innerHTML = rowsHTML(filtered);
      const c = root.querySelector('#payCount');
      if (c) c.textContent = `${filtered.length} invoice${filtered.length === 1 ? '' : 's'}`;
    };

    root.oninput = (e) => { if (e.target.id === 'paySearch') { ui.q = e.target.value; paint(); } };
    root.onchange = (e) => {
      if (e.target.id === 'payStatus') { ui.status = e.target.value; paint(); }
      if (e.target.id === 'payMethod') { ui.method = e.target.value; paint(); }
    };
    root.onclick = async (e) => {
      if (e.target.closest('[data-action="add"]')) { openPaymentModal(); return; }
      if (e.target.closest('[data-action="export"]')) { exportCSV(filteredPayments()); return; }
      const btn = e.target.closest('[data-pact]');
      if (!btn) return;
      const id = btn.dataset.id;
      const payment = store.paymentById(id);
      if (!payment) return;
      if (btn.dataset.pact === 'paid') {
        store.mutate((st) => { const p = st.payments.find((x) => x.id === id); if (p) p.status = 'paid'; });
        toast('Invoice marked as paid', 'success');
      } else if (btn.dataset.pact === 'refund') {
        const ok = await confirmDialog({
          title: 'Refund payment?',
          message: `Refund ${fmtMoney(payment.amount, cur)} on invoice ${payment.invoice}? The payment will be marked refunded.`,
          confirmText: 'Refund payment',
        });
        if (ok) {
          store.mutate((st) => { const p = st.payments.find((x) => x.id === id); if (p) p.status = 'refunded'; });
          toast('Payment refunded', 'info');
        }
      } else if (btn.dataset.pact === 'delete') {
        const ok = await confirmDialog({
          title: 'Delete invoice?',
          message: `Permanently delete invoice ${payment.invoice} (${fmtMoney(payment.amount, cur)})?`,
          confirmText: 'Delete invoice',
        });
        if (ok) {
          store.mutate((st) => { st.payments = st.payments.filter((x) => x.id !== id); });
          toast('Invoice deleted', 'info');
        }
      }
    };
  },
};
