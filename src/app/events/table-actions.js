'use strict';

/* Row actions (edit / delete / quick pay) and edit modals. */

function bindTableActions() {
  document.body.addEventListener('click', e => {
    const qp = e.target.closest('[data-quick-pay]'); if (qp) { document.getElementById('dueServantId').value = qp.dataset.quickPay; switchTab('dues'); updateDueStatusHint(); return; }
    const cp = e.target.closest('[data-cell-pay]'); if (cp) { document.getElementById('dueServantId').value = cp.dataset.cellPay; document.getElementById('dueMonth').value = cp.dataset.cellMonth; document.getElementById('dueYear').value = cp.dataset.cellYear; updateDueStatusHint(); document.getElementById('dueAmount').focus(); return; }
    const ss = e.target.closest('[data-select-service]'); if (ss) { state.activeServiceId = ss.dataset.selectService; saveState(); renderAll(); return; }
    const es = e.target.closest('[data-edit-servant]');
    if (es) {
      const srv = state.servants.find(x => x.id === es.dataset.editServant); if (!srv) return;
      document.getElementById('editSrvId').value = srv.id; document.getElementById('editSrvName').value = srv.name || '';
      document.getElementById('editSrvPhone').value = srv.phone || ''; document.getElementById('editSrvRole').value = srv.role || '';
      document.getElementById('editSrvActive').value = srv.active === false ? 'false' : 'true';
      document.getElementById('modalEditServant').classList.remove('hidden'); return;
    }
    const ds = e.target.closest('[data-del-servant]');
    if (ds) { const sid = ds.dataset.delServant; openConfirm('حذف خادم', 'هل تريد حذف هذا الخادم؟', () => { state.servants = state.servants.filter(s => s.id !== sid); fsDeleteDoc('servants', sid); saveState(); renderAll(); showToast('تم الحذف'); }); return; }
    const et = e.target.closest('[data-edit-tx]'); if (et) { openEditTxModal(et.dataset.editTx); return; }
    const dt = e.target.closest('[data-del-tx]');
    if (dt) {
      const txId = dt.dataset.delTx, tx = state.transactions.find(t => t.id === txId), active = getActiveService();
      if (tx && isDateInLockedMonth(active, tx.date) && !isOwner()) { showToast('الشهر مقفول'); return; }
      openConfirm('نقل إلى سجل المحذوفات', 'سيتم نقل المعاملة لسجل المحذوفات المحمي. متابعة؟', () => {
        const rem = AppStore.softDeleteTransaction(state, txId, currentUser?.email || '');
        if (rem) { fsSetDoc('trash', rem.id, rem); fsDeleteDoc('transactions', rem.id); saveState(); renderAll(); showToast('نُقل للمحذوفات'); }
      });
    }
  });

  document.getElementById('formEditServant').addEventListener('submit', e => {
    e.preventDefault(); const srv = state.servants.find(x => x.id === document.getElementById('editSrvId').value); if (!srv) return;
    const n = document.getElementById('editSrvName').value.trim(); if (!n) return;
    srv.name = n; srv.phone = document.getElementById('editSrvPhone').value.trim(); srv.role = document.getElementById('editSrvRole').value.trim(); srv.active = document.getElementById('editSrvActive').value === 'true';
    state.transactions.forEach(t => { if (t.servantId === srv.id) { t.servantName = n; fsSetDoc('transactions', t.id, t); } });
    fsSetDoc('servants', srv.id, srv); saveState(); renderAll(); closeAllModals(); showToast(`تم تعديل ${n}`);
  });

  document.querySelectorAll('input[name="editDonorType"]').forEach(r => r.addEventListener('change', e => { const isSrv = e.target.value === 'servant'; document.getElementById('editServantWrap').classList.toggle('hidden', !isSrv); document.getElementById('editCustomNameWrap').classList.toggle('hidden', isSrv); }));
  document.getElementById('formEditTx').addEventListener('submit', e => {
    e.preventDefault(); const tx = state.transactions.find(t => t.id === document.getElementById('editTxId').value); if (!tx) return;
    const active = getActiveService();
    const newDate = document.getElementById('editTxDate').value;
    if ((isDateInLockedMonth(active, tx.date) || isDateInLockedMonth(active, newDate)) && !isOwner()) { showToast('لا يمكن التعديل أو النقل إلى شهر مقفول 🔒'); return; }
    if (tx.type === 'due' || tx.type === 'budget') {
      const nm = Number(document.getElementById('editTxMonth').value), ny = Number(document.getElementById('editTxYear').value);
      if ((isMonthLocked(active, tx.month, tx.year) || isMonthLocked(active, nm, ny)) && !isOwner()) { showToast('لا يمكن النقل إلى شهر مقفول 🔒'); return; }
    }
    if (tx.type === 'due') {
      const srvId = document.getElementById('editTxServantId').value;
      const nm = Number(document.getElementById('editTxMonth').value), ny = Number(document.getElementById('editTxYear').value);
      if (hasDuplicateDue(active.id, srvId, nm, ny, tx.id)) { showToast('تم تسجيل شهرية هذا الخادم لهذا الشهر مسبقاً'); return; }
    }
    tx.amount = Number(document.getElementById('editTxAmount').value); tx.date = newDate; tx.notes = document.getElementById('editTxNotes').value.trim();
    if (tx.type === 'budget') { tx.month = Number(document.getElementById('editTxMonth').value); tx.year = Number(document.getElementById('editTxYear').value); }
    else if (tx.type === 'due') { const srv = state.servants.find(x => x.id === document.getElementById('editTxServantId').value); if (srv) { tx.servantId = srv.id; tx.servantName = srv.name; } tx.month = Number(document.getElementById('editTxMonth').value); tx.year = Number(document.getElementById('editTxYear').value); }
    else if (tx.type === 'donation') { const dt = document.querySelector('input[name="editDonorType"]:checked').value; if (dt === 'servant') { const srv = state.servants.find(x => x.id === document.getElementById('editTxServantId').value); if (srv) { tx.servantId = srv.id; tx.servantName = srv.name; } } else { tx.servantId = null; tx.servantName = document.getElementById('editTxCustomName').value.trim() || 'متبرع عام'; } tx.category = document.getElementById('editTxCategory').value; }
    else if (tx.type === 'expense' || tx.type === 'opening') { tx.category = document.getElementById('editTxCategory').value; tx.title = document.getElementById('editTxTitle').value.trim(); }
    if (!tx.createdAt) tx.createdAt = nowDateTimeISO(); tx.updatedAt = nowDateTimeISO(); tx.updatedBy = currentUser?.email || '';
    fsSetDoc('transactions', tx.id, tx); saveState(); renderAll(); closeAllModals(); showToast('تم التعديل');
  });
}

function openEditTxModal(txId) {
  const tx = state.transactions.find(t => t.id === txId); if (!tx) return;
  const active = getActiveService(); const srvs = getServiceServants(active.id);
  document.getElementById('editTxId').value = tx.id; document.getElementById('editTxType').value = tx.type;
  document.getElementById('editTxModalTitle').textContent = { due: 'تعديل شهرية خادم', budget: 'تعديل ميزانية الكنيسة', donation: 'تعديل تبرع', expense: 'تعديل مصروف', opening: 'تعديل رصيد افتتاحي' }[tx.type] || 'تعديل';
  document.getElementById('editTxTimestamps').innerHTML = `<div><strong>أُضيف:</strong> ${escapeHtml(tx.createdAt || tx.date || '-')}</div><div><strong>آخر تعديل:</strong> ${tx.updatedAt ? escapeHtml(tx.updatedAt) : 'لم يُعدّل بعد'}</div>`;
  const srvSel = document.getElementById('editTxServantId'); srvSel.innerHTML = ''; srvs.forEach(s => { const o = document.createElement('option'); o.value = s.id; o.textContent = s.name; if (s.id === tx.servantId) o.selected = true; srvSel.appendChild(o); });
  const mSel = document.getElementById('editTxMonth'); mSel.innerHTML = ''; MONTHS_AR.forEach((m, i) => { const o = document.createElement('option'); o.value = i + 1; o.textContent = m; if (i + 1 === Number(tx.month)) o.selected = true; mSel.appendChild(o); });
  const isDue = tx.type === 'due', isBudget = tx.type === 'budget', isDon = tx.type === 'donation', isExp = tx.type === 'expense' || tx.type === 'opening';
  document.getElementById('editDonorTypeWrap').classList.toggle('hidden', !isDon); document.getElementById('editMonthYearWrap').classList.toggle('hidden', !(isDue || isBudget));
  document.getElementById('editCategoryWrap').classList.toggle('hidden', isDue || isBudget); document.getElementById('editTitleWrap').classList.toggle('hidden', !isExp);
  if (isDue || isBudget) document.getElementById('editTxYear').value = tx.year || new Date().getFullYear();
  if (isDue) { document.getElementById('editServantWrap').classList.remove('hidden'); document.getElementById('editCustomNameWrap').classList.add('hidden'); }
  else if (isDon) { const h = Boolean(tx.servantId); document.querySelector(`input[name="editDonorType"][value="${h ? 'servant' : 'other'}"]`).checked = true; document.getElementById('editServantWrap').classList.toggle('hidden', !h); document.getElementById('editCustomNameWrap').classList.toggle('hidden', h); document.getElementById('editTxCustomName').value = h ? '' : (tx.servantName || ''); }
  else { document.getElementById('editServantWrap').classList.add('hidden'); document.getElementById('editCustomNameWrap').classList.add('hidden'); document.getElementById('editTxTitle').value = tx.title || ''; }
  if (!isDue && !isBudget) { const cs = document.getElementById('editTxCategory'); cs.innerHTML = ''; (isDon ? DONATION_CATEGORIES : EXPENSE_CATEGORIES).forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; if (c === tx.category) o.selected = true; cs.appendChild(o); }); }
  document.getElementById('editTxAmount').value = tx.amount; document.getElementById('editTxDate').value = tx.date || todayISO(); document.getElementById('editTxNotes').value = tx.notes || '';
  document.getElementById('modalEditTx').classList.remove('hidden');
}
