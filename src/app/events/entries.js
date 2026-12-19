'use strict';

/* Dues, church budget, donations, expenses and servants forms. */

function bindEntryForms() {
  ['dueServantId', 'dueMonth', 'dueYear'].forEach(id => document.getElementById(id).addEventListener('change', () => id === 'dueServantId' ? updateDueStatusHint() : renderServantDropdowns()));
  document.getElementById('matrixYearSelect').addEventListener('change', renderDuesMatrix);

  document.getElementById('formDue').addEventListener('submit', e => {
    e.preventDefault(); const active = getActiveService(); if (!active) return;
    const m = Number(document.getElementById('dueMonth').value), y = Number(document.getElementById('dueYear').value);
    if (isMonthLocked(active, m, y) && !isOwner()) { showToast('هذا الشهر مقفول'); return; }
    const servant = state.servants.find(s => s.id === document.getElementById('dueServantId').value);
    if (!servant) { showToast('أضف خادماً أولاً'); return; }
    if (hasDuplicateDue(active.id, servant.id, m, y, null)) { showToast(`تم تسجيل شهرية ${servant.name} لشهر ${MONTHS_AR[m - 1]} ${y} مسبقاً`); return; }
    const tx = { id: uid('tx'), serviceId: active.id, type: 'due', servantId: servant.id, servantName: servant.name, month: m, year: y, amount: Number(document.getElementById('dueAmount').value), date: document.getElementById('dueDate').value, category: 'شهرية خادم', notes: document.getElementById('dueNotes').value.trim(), createdAt: nowDateTimeISO(), createdBy: currentUser?.email || '', updatedAt: null, updatedBy: null };
    state.transactions.push(tx); fsSetDoc('transactions', tx.id, tx); document.getElementById('dueNotes').value = ''; saveState(); renderAll(); showToast(`تم تسجيل شهرية ${servant.name}`);
  });

  document.getElementById('formBudget').addEventListener('submit', e => {
    e.preventDefault(); const active = getActiveService(); if (!active) return;
    const m = Number(document.getElementById('budgetMonth').value), y = Number(document.getElementById('budgetYear').value);
    if (isMonthLocked(active, m, y) && !isOwner()) { showToast('هذا الشهر مقفول'); return; }
    const tx = { id: uid('tx'), serviceId: active.id, type: 'budget', month: m, year: y, amount: Number(document.getElementById('budgetAmount').value), date: document.getElementById('budgetDate').value, category: 'ميزانية الكنيسة', notes: document.getElementById('budgetNotes').value.trim(), createdAt: nowDateTimeISO(), createdBy: currentUser?.email || '', updatedAt: null, updatedBy: null };
    state.transactions.push(tx); fsSetDoc('transactions', tx.id, tx); document.getElementById('budgetAmount').value = ''; document.getElementById('budgetNotes').value = ''; saveState(); renderAll(); showToast('تم تسجيل ميزانية الكنيسة');
  });

  document.querySelectorAll('input[name="donorType"]').forEach(r => r.addEventListener('change', e => { const isSrv = e.target.value === 'servant'; document.getElementById('donorServantWrap').classList.toggle('hidden', !isSrv); document.getElementById('donorCustomWrap').classList.toggle('hidden', isSrv); }));

  document.getElementById('formDonation').addEventListener('submit', e => {
    e.preventDefault(); const active = getActiveService(); if (!active) return;
    const date = document.getElementById('donDate').value; if (isDateInLockedMonth(active, date) && !isOwner()) { showToast('الشهر مقفول'); return; }
    const dt = document.querySelector('input[name="donorType"]:checked').value; let servantId = null, servantName = '';
    if (dt === 'servant') { servantId = document.getElementById('donServantId').value; const srv = state.servants.find(s => s.id === servantId); if (!srv) { showToast('اختر خادماً'); return; } servantName = srv.name; }
    else { servantName = document.getElementById('donCustomName').value.trim() || 'متبرع عام'; }
    const tx = { id: uid('tx'), serviceId: active.id, type: 'donation', servantId, servantName, amount: Number(document.getElementById('donAmount').value), date, category: document.getElementById('donCategory').value, notes: document.getElementById('donNotes').value.trim(), createdAt: nowDateTimeISO(), createdBy: currentUser?.email || '', updatedAt: null, updatedBy: null };
    state.transactions.push(tx); fsSetDoc('transactions', tx.id, tx); document.getElementById('donAmount').value = ''; document.getElementById('donCustomName').value = ''; document.getElementById('donNotes').value = ''; saveState(); renderAll(); showToast('تم تسجيل التبرع');
  });

  document.getElementById('formExpense').addEventListener('submit', e => {
    e.preventDefault(); const active = getActiveService(); if (!active) return;
    const date = document.getElementById('expDate').value; if (isDateInLockedMonth(active, date) && !isOwner()) { showToast('الشهر مقفول'); return; }
    const tx = { id: uid('tx'), serviceId: active.id, type: 'expense', category: document.getElementById('expCategory').value, title: document.getElementById('expTitle').value.trim(), amount: Number(document.getElementById('expAmount').value), date, notes: document.getElementById('expNotes').value.trim(), createdAt: nowDateTimeISO(), createdBy: currentUser?.email || '', updatedAt: null, updatedBy: null };
    state.transactions.push(tx); fsSetDoc('transactions', tx.id, tx); document.getElementById('expTitle').value = ''; document.getElementById('expAmount').value = ''; document.getElementById('expNotes').value = ''; saveState(); renderAll(); showToast('تم تسجيل المصروف');
  });

  document.getElementById('formServant').addEventListener('submit', e => {
    e.preventDefault(); const active = getActiveService(); if (!active) return;
    const name = document.getElementById('srvName').value.trim(); if (!name) return;
    const srv = { id: uid('srvt'), serviceId: active.id, name, phone: document.getElementById('srvPhone').value.trim(), role: document.getElementById('srvRole').value.trim(), active: true };
    state.servants.push(srv); fsSetDoc('servants', srv.id, srv); document.getElementById('srvName').value = ''; document.getElementById('srvPhone').value = ''; document.getElementById('srvRole').value = ''; saveState(); renderAll(); showToast(`تمت إضافة ${name}`);
  });

  document.getElementById('srvSearch').addEventListener('input', renderServantsList);
}
