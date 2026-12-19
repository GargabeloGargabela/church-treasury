(function (root) {
  'use strict';

  function todayISO(dateObj) {
    const d = dateObj || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function nowDateTimeISO(dateObj) {
    const d = dateObj || new Date();
    return `${todayISO(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }

  function uid(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function formatMoney(n) {
    return `${Number(n || 0).toLocaleString('en-US')} ج.م`;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Branding values come from Firestore (a treasurer can write them), so they are validated
  // before they are ever placed into HTML or CSS.
  function safeColor(value, fallback) {
    return /^#[0-9a-fA-F]{6}$/.test(String(value || '')) ? value : (fallback || '');
  }

  function safeLogoUrl(value) {
    const v = String(value || '');
    return /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
  }

  function createCleanState() {
    return {
      activeServiceId: '',
      globalMaintenance: false,
      services: [],
      users: [],
      servants: [],
      transactions: [],
      trash: []
    };
  }

  function computeServiceTotals(transactions, serviceId) {
    const txs = (transactions || []).filter(t => t.serviceId === serviceId);
    let dues = 0, duesCount = 0, budget = 0, budgetCount = 0, donations = 0, donationsCount = 0, expenses = 0, expensesCount = 0, opening = 0;
    for (const t of txs) {
      const amt = Number(t.amount) || 0;
      if (t.type === 'due') { dues += amt; duesCount++; }
      else if (t.type === 'budget') { budget += amt; budgetCount++; }
      else if (t.type === 'donation') { donations += amt; donationsCount++; }
      else if (t.type === 'expense') { expenses += amt; expensesCount++; }
      else if (t.type === 'opening') { opening += amt; }
    }
    return {
      dues, duesCount, budget, budgetCount, donations, donationsCount, expenses, expensesCount, opening,
      balance: opening + dues + budget + donations - expenses
    };
  }

  function hasDuplicateDue(transactions, serviceId, servantId, month, year, excludeTxId) {
    return (transactions || []).some(t =>
      t.id !== excludeTxId &&
      t.serviceId === serviceId &&
      t.type === 'due' &&
      t.servantId === servantId &&
      Number(t.month) === Number(month) &&
      Number(t.year) === Number(year)
    );
  }

  function carryoverServiceBalance(state, serviceId, actorEmail, timestamp, newId) {
    const totals = computeServiceTotals(state.transactions, serviceId);
    if (totals.balance <= 0) return null;
    const removedIds = (state.transactions || []).filter(t => t.serviceId === serviceId).map(t => t.id);
    state.transactions = (state.transactions || []).filter(t => t.serviceId !== serviceId);
    const openingTx = {
      id: newId || uid('tx'),
      serviceId,
      type: 'opening',
      title: 'رصيد افتتاحي مرحّل',
      amount: totals.balance,
      date: todayISO(),
      category: 'رصيد افتتاحي',
      notes: 'ترحيل رصيد الفترة السابقة',
      createdAt: timestamp || nowDateTimeISO(),
      createdBy: actorEmail || '',
      updatedAt: null,
      updatedBy: null
    };
    state.transactions.push(openingTx);
    return { openingTx, removedIds };
  }

  function deleteServiceCascade(state, serviceId) {
    const removedServantIds = (state.servants || []).filter(s => s.serviceId === serviceId).map(s => s.id);
    const removedTxIds = (state.transactions || []).filter(t => t.serviceId === serviceId).map(t => t.id);
    const removedTrashIds = (state.trash || []).filter(t => t.serviceId === serviceId).map(t => t.id);

    state.services = (state.services || []).filter(s => s.id !== serviceId);
    state.servants = (state.servants || []).filter(s => s.serviceId !== serviceId);
    state.transactions = (state.transactions || []).filter(t => t.serviceId !== serviceId);
    state.trash = (state.trash || []).filter(t => t.serviceId !== serviceId);
    const updatedUsers = [];
    (state.users || []).forEach(u => {
      if (Array.isArray(u.serviceIds) && u.serviceIds.includes(serviceId)) {
        u.serviceIds = u.serviceIds.filter(id => id !== serviceId);
        updatedUsers.push(u);
      }
    });
    if (state.activeServiceId === serviceId) {
      state.activeServiceId = state.services[0]?.id || '';
    }
    return { removedServantIds, removedTxIds, removedTrashIds, updatedUsers };
  }

  function softDeleteTransaction(state, txId, actorEmail, timestamp) {
    const idx = (state.transactions || []).findIndex(t => t.id === txId);
    if (idx < 0) return false;
    const removed = state.transactions.splice(idx, 1)[0];
    removed.deletedAt = timestamp || nowDateTimeISO();
    removed.deletedBy = actorEmail || '';
    if (!Array.isArray(state.trash)) state.trash = [];
    state.trash.unshift(removed);
    return removed;
  }

  function restoreTransaction(state, txId) {
    const idx = (state.trash || []).findIndex(t => t.id === txId);
    if (idx < 0) return false;
    const item = state.trash.splice(idx, 1)[0];
    delete item.deletedAt;
    delete item.deletedBy;
    state.transactions.push(item);
    return item;
  }

  function formatServiceData(state, serviceId, options) {
    const opts = options || { clearServants: true, clearTransactions: true };
    if (opts.clearTransactions) {
      state.transactions = (state.transactions || []).filter(t => t.serviceId !== serviceId);
      state.trash = (state.trash || []).filter(t => t.serviceId !== serviceId);
    }
    if (opts.clearServants) {
      state.servants = (state.servants || []).filter(s => s.serviceId !== serviceId);
    }
    const srv = (state.services || []).find(s => s.id === serviceId);
    if (srv) srv.lockedMonths = [];
    return state;
  }

  const Store = {
    todayISO, nowDateTimeISO, uid, formatMoney, escapeHtml, safeColor, safeLogoUrl,
    createCleanState, computeServiceTotals, hasDuplicateDue,
    carryoverServiceBalance, deleteServiceCascade,
    softDeleteTransaction, restoreTransaction, formatServiceData
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Store;
  else { root.ChurchApp = root.ChurchApp || {}; root.ChurchApp.Store = Store; }
})(typeof window !== 'undefined' ? window : globalThis);
