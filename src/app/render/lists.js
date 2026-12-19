'use strict';

/* Donations, expenses, servants and ledger lists. */

function renderDonationsList() {
  const active = getActiveService();
  if (!active) return;
  const txs = getServiceTransactions(active.id).filter(t => t.type === 'donation');
  document.getElementById('donationsTotalBadge').textContent = `الإجمالي: ${formatMoney(txs.reduce((s, t) => s + (Number(t.amount) || 0), 0))}`;
  const el = document.getElementById('donationsList');
  el.innerHTML = txs.length ? '' : '<p class="text-xs text-slate-400 py-6 text-center">لا توجد تبرعات مسجلة بعد</p>';
  txs.forEach(t => el.appendChild(createTxRowCard(t, canWriteActiveService())));
}

function renderExpensesList() {
  const active = getActiveService();
  if (!active) return;
  const txs = getServiceTransactions(active.id).filter(t => t.type === 'expense');
  document.getElementById('expensesTotalBadge').textContent = `الإجمالي: ${formatMoney(txs.reduce((s, t) => s + (Number(t.amount) || 0), 0))}`;
  const byCat = {}; txs.forEach(t => { const c = t.category || 'أخرى'; byCat[c] = (byCat[c] || 0) + (Number(t.amount) || 0); });
  const catEl = document.getElementById('expensesCategorySummary'); catEl.innerHTML = '';
  Object.entries(byCat).forEach(([c, v]) => { const p = document.createElement('span'); p.className = 'text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700'; p.textContent = `${c}: ${formatMoney(v)}`; catEl.appendChild(p); });
  const el = document.getElementById('expensesList');
  el.innerHTML = txs.length ? '' : '<p class="text-xs text-slate-400 py-6 text-center">لا توجد مصروفات مسجلة بعد</p>';
  txs.forEach(t => el.appendChild(createTxRowCard(t, canWriteActiveService())));
}

function renderServantsList() {
  const active = getActiveService();
  if (!active) return;
  const q = (document.getElementById('srvSearch').value || '').trim().toLowerCase();
  const all = getServiceServants(active.id);
  const srvs = all.filter(s => !q || s.name.toLowerCase().includes(q) || (s.role || '').toLowerCase().includes(q));
  document.getElementById('servantsCount').textContent = all.length;
  const writable = canWriteActiveService();
  const el = document.getElementById('servantsList');
  el.innerHTML = srvs.length ? '' : '<p class="col-span-full text-xs text-slate-400 py-6 text-center">لا يوجد خدام مسجلين</p>';
  srvs.forEach(s => {
    const paidTotal = state.transactions.filter(t => t.serviceId === active.id && t.servantId === s.id).reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const isAct = s.active !== false;
    const card = document.createElement('div');
    card.className = `p-3.5 rounded-xl border flex items-start justify-between gap-2 ${isAct ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200 bg-slate-100/80 opacity-75'}`;
    card.innerHTML = `<div><p class="font-bold text-sm text-slate-800 flex items-center gap-1.5">${escapeHtml(s.name)} <span class="text-[10px] px-1.5 py-0.5 rounded font-bold ${isAct ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${isAct ? 'نشط' : 'غير نشط'}</span></p><p class="text-[11px] text-slate-500">${escapeHtml(s.role || 'خادم')} ${s.phone ? '• ' + escapeHtml(s.phone) : ''}</p><p class="text-[11px] font-bold text-teal-700 mt-1">إجمالي المدفوعات: ${formatMoney(paidTotal)}</p></div>${writable ? `<div class="flex items-center gap-1 shrink-0"><button type="button" data-edit-servant="${s.id}" class="px-2 py-1 rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100 text-[11px] font-bold">تعديل</button><button type="button" data-del-servant="${s.id}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 text-xs">✕</button></div>` : ''}`;
    el.appendChild(card);
  });
}

function getFilteredLedger() {
  const active = getActiveService();
  if (!active) return [];
  const type = document.getElementById('filterType').value, from = document.getElementById('filterFrom').value, to = document.getElementById('filterTo').value, q = (document.getElementById('filterQuery').value || '').trim().toLowerCase();
  return getServiceTransactions(active.id).filter(t => {
    if (type !== 'all' && t.type !== type) return false;
    if (from && (t.date || '') < from) return false;
    if (to && (t.date || '') > to) return false;
    if (q && !`${t.servantName || ''} ${t.title || ''} ${t.category || ''} ${t.notes || ''}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function typeBadge(type) {
  if (type === 'due') return '<span class="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">شهرية</span>';
  if (type === 'budget') return '<span class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">ميزانية كنيسة</span>';
  if (type === 'donation') return '<span class="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-bold">تبرع</span>';
  if (type === 'opening') return '<span class="px-2 py-0.5 rounded-md bg-teal-100 text-teal-800 text-[10px] font-bold">رصيد افتتاحي</span>';
  return '<span class="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold">مصروف</span>';
}

function txLabel(t) {
  if (t.type === 'expense' || t.type === 'opening') return t.title || t.category || '';
  if (t.type === 'budget') return 'ميزانية الشهر من الكنيسة';
  return t.servantName || 'متبرع';
}

function renderLedger() {
  const rows = getFilteredLedger();
  const body = document.getElementById('ledgerTableBody'); body.innerHTML = '';
  let sumIn = 0, sumOut = 0;
  rows.forEach(t => { const amt = Number(t.amount) || 0; if (t.type === 'expense') sumOut += amt; else sumIn += amt; });
  document.getElementById('ledgerSummaryBar').innerHTML = `<span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">عدد الحركات: ${rows.length}</span><span class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">الداخل: ${formatMoney(sumIn)}</span><span class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700">المصروف: ${formatMoney(sumOut)}</span><span class="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800">الصافي: ${formatMoney(sumIn - sumOut)}</span>`;
  if (rows.length === 0) { body.innerHTML = '<tr><td colspan="6" class="p-6 text-center text-slate-400">لا توجد معاملات</td></tr>'; return; }
  const writable = canWriteActiveService();
  rows.forEach(t => {
    const tr = document.createElement('tr'); tr.className = 'hover:bg-slate-50';
    const details = (t.type === 'due' || t.type === 'budget') ? `عن شهر ${MONTHS_AR[(t.month || 1) - 1]} ${t.year}${t.notes ? ' • ' + t.notes : ''}` : `${t.category || ''}${t.notes ? ' • ' + t.notes : ''}`;
    const tsHtml = `<div class="text-[10px] text-slate-400 mt-0.5">أُضيف: ${escapeHtml(t.createdAt || t.date || '-')}${t.createdBy ? ` (${escapeHtml(t.createdBy)})` : ''}${t.updatedAt ? ` • <span class="text-amber-700 font-semibold">عُدّل: ${escapeHtml(t.updatedAt)}</span>` : ''}</div>`;
    tr.innerHTML = `<td class="p-2.5 whitespace-nowrap text-slate-600 font-semibold">${escapeHtml(t.date || '')}</td><td class="p-2.5 whitespace-nowrap">${typeBadge(t.type)}</td><td class="p-2.5 font-bold text-slate-800">${escapeHtml(txLabel(t))}</td><td class="p-2.5 text-slate-600"><div>${escapeHtml(details)}</div>${tsHtml}</td><td class="p-2.5 whitespace-nowrap font-extrabold ${t.type === 'expense' ? 'text-rose-600' : 'text-emerald-600'}">${t.type === 'expense' ? '-' : '+'}${formatMoney(t.amount)}</td><td class="p-2.5 text-center whitespace-nowrap ${writable ? '' : 'hidden'}"><button type="button" data-edit-tx="${t.id}" class="px-2 py-1 rounded-lg text-teal-700 hover:bg-teal-50 text-xs font-bold">تعديل</button><button type="button" data-del-tx="${t.id}" class="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-bold">حذف</button></td>`;
    body.appendChild(tr);
  });
}

function createTxRowCard(t, allowEdit) {
  const div = document.createElement('div');
  div.className = 'p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2';
  const sub = (t.type === 'due' || t.type === 'budget') ? `${t.type === 'due' ? 'شهرية' : 'ميزانية'} ${MONTHS_AR[(t.month || 1) - 1]} ${t.year} • ${t.date}` : `${t.category || ''} • ${t.date}${t.notes ? ' • ' + t.notes : ''}`;
  const metaTs = `أُضيف: ${t.createdAt || t.date || '-'}${t.updatedAt ? ' • عُدّل: ' + t.updatedAt : ''}`;
  div.innerHTML = `<div class="min-w-0"><div class="flex items-center gap-2">${typeBadge(t.type)}<p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(txLabel(t))}</p></div><p class="text-[11px] text-slate-500 mt-0.5 truncate">${escapeHtml(sub)}</p><p class="text-[10px] text-slate-400 mt-0.5 truncate">${escapeHtml(metaTs)}</p></div><div class="flex items-center gap-1.5 shrink-0"><span class="text-xs font-extrabold ${t.type === 'expense' ? 'text-rose-600' : 'text-emerald-600'}">${t.type === 'expense' ? '-' : '+'}${formatMoney(t.amount)}</span>${allowEdit ? `<button type="button" data-edit-tx="${t.id}" class="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 hover:bg-teal-100 text-[11px] font-bold">تعديل</button><button type="button" data-del-tx="${t.id}" class="p-1 text-slate-400 hover:text-rose-600 text-xs">✕</button>` : ''}</div>`;
  return div;
}
