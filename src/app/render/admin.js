'use strict';

/* Services modal, owner panel, trash list and renderAll(). */

function renderServicesModal() {
  const owner = isOwner();
  document.getElementById('formAddService').classList.toggle('hidden', !owner);
  document.getElementById('newServiceName').disabled = false;
  document.getElementById('newServiceFee').disabled = false;
  const list = document.getElementById('servicesModalList'); list.innerHTML = '';
  const visible = getVisibleServices();
  if (visible.length === 0) { list.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">لا توجد خدمات بعد</p>'; return; }
  visible.forEach(s => {
    const pCol = safeColor(s.primaryColor, '#0f766e'), aCol = safeColor(s.accentColor, '#f59e0b'), logo = safeLogoUrl(s.logoDataUrl);
    const div = document.createElement('div'); div.className = 'flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200';
    div.innerHTML = `<div class="flex items-center gap-2.5">${logo ? `<img src="${logo}" class="w-9 h-9 rounded-lg object-cover border border-slate-200" alt="" />` : `<span class="w-9 h-9 rounded-lg flex items-center justify-center text-white text-xs font-bold" style="background:${pCol}">${escapeHtml(s.name.slice(0,2))}</span>`}<div><p class="font-bold text-sm text-slate-800 flex items-center gap-1.5">${escapeHtml(s.name)}<span class="inline-block w-2.5 h-2.5 rounded-full" style="background:${pCol}"></span><span class="inline-block w-2.5 h-2.5 rounded-full" style="background:${aCol}"></span></p><p class="text-xs text-slate-500">الشهرية: ${formatMoney(s.defaultFee)}</p></div></div><div class="flex items-center gap-1"><button type="button" data-use-service="${s.id}" class="px-2 py-1 rounded-lg bg-teal-50 text-teal-800 text-xs font-bold">اختيار</button><button type="button" data-edit-service="${s.id}" class="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">تعديل</button>${owner ? `<button type="button" data-del-service="${s.id}" class="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold">حذف</button>` : ''}</div>`;
    list.appendChild(div);
  });
}

function renderOwnerPanel() {
  const gBtn = document.getElementById('btnToggleGlobalMaint');
  if (gBtn) {
    const gOn = Boolean(state.globalMaintenance);
    gBtn.textContent = gOn ? 'مفعّل للجميع 🔧' : 'مغلق';
    gBtn.className = `px-3 py-1.5 rounded-xl text-xs font-bold transition ${gOn ? 'bg-rose-600 text-white' : 'bg-amber-200 text-amber-950 hover:bg-amber-300'}`;
  }
  const cbWrap = document.getElementById('permServicesCheckboxes'); cbWrap.innerHTML = '';
  state.services.forEach(s => {
    const lbl = document.createElement('label'); lbl.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-purple-200 text-xs font-semibold cursor-pointer';
    lbl.innerHTML = `<input type="checkbox" name="permSrv" value="${s.id}" checked class="accent-purple-700" /><span>${escapeHtml(s.name)}</span>`;
    cbWrap.appendChild(lbl);
  });
  const list = document.getElementById('usersPermList');
  list.innerHTML = (state.users || []).length ? '' : '<p class="text-xs text-slate-400 py-3 text-center">لم تتم إضافة إيميلات مستخدمين بعد</p>';
  (state.users || []).forEach(u => {
    const srvNames = (u.serviceIds || []).map(id => state.services.find(s => s.id === id)?.name).filter(Boolean).join('، ') || 'لا توجد خدمات';
    const isAct = u.active !== false;
    const row = document.createElement('div');
    row.className = `p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${isAct ? 'border-slate-200 bg-slate-50' : 'border-amber-200 bg-amber-50/60'}`;
    row.innerHTML = `<div><p class="text-xs font-bold text-slate-800 flex items-center gap-1.5" dir="ltr">${escapeHtml(u.email)} ${u.name ? `(${escapeHtml(u.name)})` : ''} <span class="text-[10px] px-1.5 py-0.5 rounded font-bold ${isAct ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200 text-amber-900'}">${isAct ? 'نشط' : 'موقوف (صيانة)'}</span></p><p class="text-[11px] text-slate-500">${u.role === 'treasurer' ? 'أمين صندوق' : 'مشاهد فقط'} • الخدمات: ${escapeHtml(srvNames)}</p></div><div class="flex items-center gap-1.5"><button type="button" data-edit-user-perm="${escapeHtml(u.email)}" class="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 text-xs font-bold hover:bg-teal-100">تعديل</button><button type="button" data-toggle-user-perm="${escapeHtml(u.email)}" class="px-2.5 py-1 rounded-lg ${isAct ? 'bg-amber-100 text-amber-900 hover:bg-amber-200' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'} text-xs font-bold">${isAct ? 'إيقاف (صيانة)' : 'تفعيل'}</button><button type="button" data-del-user-perm="${escapeHtml(u.email)}" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100">حذف</button></div>`;
    list.appendChild(row);
  });
}

function renderTrashList() {
  const active = getActiveService();
  const list = document.getElementById('trashList');
  if (!active) { list.innerHTML = ''; return; }
  const items = (state.trash || []).filter(t => t.serviceId === active.id);
  list.innerHTML = items.length ? '' : '<p class="text-xs text-slate-400 py-6 text-center">سجل المحذوفات فارغ</p>';
  items.forEach(t => {
    const row = document.createElement('div'); row.className = 'p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2';
    row.innerHTML = `<div><p class="text-xs font-bold text-slate-800">${escapeHtml(txLabel(t))} — ${formatMoney(t.amount)}</p><p class="text-[10px] text-slate-500">تاريخ الحركة: ${escapeHtml(t.date || '')} • حُذف في: ${escapeHtml(t.deletedAt || '')}</p></div><div class="flex items-center gap-1.5">${canWriteActiveService() ? `<button type="button" data-restore-tx="${t.id}" class="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">استعادة</button>` : ''}${isOwner() ? `<button type="button" data-purge-tx="${t.id}" class="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold">حذف نهائي</button>` : ''}</div>`;
    list.appendChild(row);
  });
}

// Lists that must be emptied when there is no service to show (sign-out, access revoked, ...).
const DATA_CONTAINERS = ['expensesList', 'donationsList', 'servantsList', 'ledgerTableBody', 'dashRecentTx', 'dashServantsChecklist', 'duesMatrixTable', 'allServicesGrid', 'trashList'];
const DATA_KPIS = ['kpiBalance', 'kpiDues', 'kpiDonations', 'kpiExpenses'];

function clearRenderedData() {
  DATA_CONTAINERS.forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ''; });
  DATA_KPIS.forEach(id => { const el = document.getElementById(id); if (el) el.textContent = formatMoney(0); });
}

function renderAll() {
  applyRoleVisibility();
  renderServiceSelector();
  if (!getActiveService()) clearRenderedData();
  renderServantDropdowns();
  renderDashboard();
  renderDuesMatrix();
  renderDonationsList();
  renderExpensesList();
  renderServantsList();
  renderLedger();
}
