'use strict';

/* Charts, dashboard cards and the dues matrix. */

function renderCharts(active) {
  if (typeof Chart === 'undefined' || !active) return;
  const txs = getServiceTransactions(active.id);
  const now = new Date();
  const labels = [], inData = [], outData = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    labels.push(MONTHS_AR[d.getMonth()]);
    let mIn = 0, mOut = 0;
    txs.forEach(t => { if ((t.date || '').startsWith(ym)) { if (t.type === 'expense') mOut += Number(t.amount) || 0; else mIn += Number(t.amount) || 0; } });
    inData.push(mIn); outData.push(mOut);
  }
  if (cashflowChart) cashflowChart.destroy();
  cashflowChart = new Chart(document.getElementById('chartCashflow'), {
    type: 'bar',
    data: { labels, datasets: [{ label: 'الدخل', data: inData, backgroundColor: '#0f766e', borderRadius: 6 }, { label: 'المصروفات', data: outData, backgroundColor: '#e11d48', borderRadius: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });
  const expByCat = {};
  txs.filter(t => t.type === 'expense').forEach(t => { const c = t.category || 'أخرى'; expByCat[c] = (expByCat[c] || 0) + (Number(t.amount) || 0); });
  const catLabels = Object.keys(expByCat), catVals = Object.values(expByCat);
  if (expensesChart) expensesChart.destroy();
  expensesChart = new Chart(document.getElementById('chartExpenses'), {
    type: 'doughnut',
    data: { labels: catLabels.length ? catLabels : ['لا توجد مصروفات'], datasets: [{ data: catVals.length ? catVals : [1], backgroundColor: catVals.length ? ['#e11d48', '#f59e0b', '#6366f1', '#14b8a6', '#8b5cf6', '#ec4899', '#64748b'] : ['#e2e8f0'] }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });
}

function renderDashboard() {
  const active = getActiveService();
  if (!active) {
    ['kpiBalance', 'kpiDues', 'kpiDonations', 'kpiExpenses'].forEach(id => document.getElementById(id).textContent = '0 ج.م');
    document.getElementById('dashServantsChecklist').innerHTML = '';
    document.getElementById('dashRecentTx').innerHTML = '';
    document.getElementById('allServicesGrid').innerHTML = '';
    return;
  }
  const totals = computeServiceTotals(active.id);
  const txs = getServiceTransactions(active.id);
  const srvs = getServiceServants(active.id).filter(s => s.active !== false);

  document.getElementById('kpiBalance').textContent = formatMoney(totals.balance);
  document.getElementById('kpiBudgetSub').textContent = `ميزانية الكنيسة: ${formatMoney(totals.budget)}`;
  document.getElementById('kpiDues').textContent = formatMoney(totals.dues);
  document.getElementById('kpiDuesCount').textContent = `${totals.duesCount} عملية`;
  document.getElementById('kpiDonations').textContent = formatMoney(totals.donations);
  document.getElementById('kpiDonationsCount').textContent = `${totals.donationsCount} عملية`;
  document.getElementById('kpiExpenses').textContent = formatMoney(totals.expenses);
  document.getElementById('kpiExpensesCount').textContent = `${totals.expensesCount} عملية`;

  const now = new Date(), curM = now.getMonth() + 1, curY = now.getFullYear();
  document.getElementById('dashMonthLabel').textContent = `شهر ${MONTHS_AR[curM - 1]} ${curY}`;
  const checklistEl = document.getElementById('dashServantsChecklist'); checklistEl.innerHTML = '';
  let paidCount = 0;
  const writable = canWriteActiveService();
  if (srvs.length === 0) { checklistEl.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center">لا يوجد خدام نشطون بعد</p>'; }
  else {
    srvs.forEach(s => {
      const paidTx = txs.find(t => t.type === 'due' && t.servantId === s.id && Number(t.month) === curM && Number(t.year) === curY);
      if (paidTx) paidCount++;
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100 bg-slate-50/70';
      row.innerHTML = `<div><p class="text-xs font-bold text-slate-800">${escapeHtml(s.name)}</p><p class="text-[11px] text-slate-500">${paidTx ? `دفع ${formatMoney(paidTx.amount)} في ${paidTx.date}` : 'لم يدفع بعد'}</p></div>${paidTx ? '<span class="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">مدفوع ✓</span>' : (writable ? `<button type="button" data-quick-pay="${s.id}" class="px-2.5 py-1 rounded-lg srv-btn-primary text-[11px] font-bold">تسجيل دفع</button>` : '<span class="text-[11px] text-slate-400 font-bold">لم يدفع</span>')}`;
      checklistEl.appendChild(row);
    });
  }
  document.getElementById('dashPaidRatio').textContent = `${paidCount} / ${srvs.length} مدفوع`;

  const recentEl = document.getElementById('dashRecentTx'); recentEl.innerHTML = '';
  const recent = txs.slice(0, 8);
  if (recent.length === 0) recentEl.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center">لا توجد معاملات مسجلة بعد</p>';
  else recent.forEach(t => recentEl.appendChild(createTxRowCard(t, false)));

  const allGrid = document.getElementById('allServicesGrid'); allGrid.innerHTML = '';
  getVisibleServices().forEach(s => {
    const st = computeServiceTotals(s.id);
    const card = document.createElement('button'); card.type = 'button'; card.dataset.selectService = s.id;
    card.className = `text-right p-3.5 rounded-xl border transition ${s.id === active.id ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-500' : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100'}`;
    card.innerHTML = `<div class="flex items-center justify-between mb-1.5"><span class="font-bold text-sm text-slate-800">${escapeHtml(s.name)}</span><span class="text-xs font-extrabold ${st.balance >= 0 ? 'text-teal-700' : 'text-rose-600'}">${formatMoney(st.balance)}</span></div><div class="flex items-center justify-between text-[11px] text-slate-500"><span>شهريات: ${formatMoney(st.dues)}</span><span>تبرعات: ${formatMoney(st.donations)}</span><span>مصروفات: ${formatMoney(st.expenses)}</span></div>`;
    allGrid.appendChild(card);
  });
  renderCharts(active);
}

function renderDuesMatrix() {
  const active = getActiveService();
  const table = document.getElementById('duesMatrixTable');
  if (!active) { table.innerHTML = ''; return; }
  const srvs = getServiceServants(active.id);
  const selectedYear = Number(document.getElementById('matrixYearSelect').value) || new Date().getFullYear();
  const writable = canWriteActiveService();
  if (srvs.length === 0) { table.innerHTML = '<tr><td class="p-4 text-center text-slate-400">أضف أسماء الخدام لعرض جدول المتابعة</td></tr>'; return; }
  let html = '<thead><tr class="bg-slate-100 text-slate-700"><th class="p-2 text-right font-bold sticky right-0 bg-slate-100 min-w-[120px]">اسم الخادم</th>';
  for (let m = 1; m <= 12; m++) html += `<th class="p-2 text-center font-bold min-w-[54px]">${MONTHS_AR[m - 1].slice(0, 5)}</th>`;
  html += '<th class="p-2 text-center font-bold">الإجمالي</th></tr></thead><tbody class="divide-y divide-slate-100">';
  srvs.forEach(s => {
    let rowSum = 0;
    html += `<tr><td class="p-2 font-bold text-slate-800 sticky right-0 bg-white border-l border-slate-100">${escapeHtml(s.name)}${s.active === false ? ' <span class="text-[10px] text-slate-400">(موقوف)</span>' : ''}</td>`;
    for (let m = 1; m <= 12; m++) {
      const tx = state.transactions.find(t => t.serviceId === active.id && t.type === 'due' && t.servantId === s.id && Number(t.month) === m && Number(t.year) === selectedYear);
      if (tx) { rowSum += Number(tx.amount) || 0; html += `<td class="p-1.5 text-center"><span title="${tx.date}" class="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">${tx.amount}</span></td>`; }
      else { html += writable ? `<td class="p-1.5 text-center"><button type="button" data-cell-pay="${s.id}" data-cell-month="${m}" data-cell-year="${selectedYear}" class="w-7 h-6 rounded border border-dashed border-slate-300 hover:border-teal-600 hover:bg-teal-50 text-slate-400 hover:text-teal-700">+</button></td>` : '<td class="p-1.5 text-center text-slate-300">-</td>'; }
    }
    html += `<td class="p-2 text-center font-extrabold text-teal-700">${formatMoney(rowSum)}</td></tr>`;
  });
  table.innerHTML = html + '</tbody>';
}
