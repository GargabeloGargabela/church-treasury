'use strict';

/* Read-only queries over the current state. Calculations live in src/state/store.js. */

function getServiceServants(sid) {
  return state.servants.filter(s => s.serviceId === sid);
}

function getServiceTransactions(sid) {
  return state.transactions
    .filter(t => t.serviceId === sid)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function computeServiceTotals(sid) {
  return AppStore.computeServiceTotals(state.transactions, sid);
}

function hasDuplicateDue(sid, servantId, month, year, excludeTxId) {
  return AppStore.hasDuplicateDue(state.transactions, sid, servantId, month, year, excludeTxId);
}
