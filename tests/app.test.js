const assert = require('assert');
const Config = require('../src/config/firebase-config.js');
const Store = require('../src/state/store.js');
const Permissions = require('../src/services/permissions.js');

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

test('1. Config matches Owner Email & STORAGE_KEY', () => {
  assert.strictEqual(Config.OWNER_EMAIL, 'ggargabela@gmail.com');
  assert.strictEqual(Config.STORAGE_KEY, 'church_treasury_pwa_clean_v3');
});

test('2. Clean Start has zero demo data', () => {
  const state = Store.createCleanState();
  assert.strictEqual(state.services.length, 0);
  assert.strictEqual(state.servants.length, 0);
  assert.strictEqual(state.transactions.length, 0);
  assert.strictEqual(state.trash.length, 0);
  assert.strictEqual(state.users.length, 0);
  assert.strictEqual(state.globalMaintenance, false);
});

test('3. Financial Balance Formula (Opening + Dues + Budget + Donations - Expenses)', () => {
  const txs = [
    { serviceId: 's1', type: 'opening', amount: 200 },
    { serviceId: 's1', type: 'due', amount: 150 },
    { serviceId: 's1', type: 'budget', amount: 1000 },
    { serviceId: 's1', type: 'donation', amount: 300 },
    { serviceId: 's1', type: 'expense', amount: 450 },
    { serviceId: 's2', type: 'due', amount: 999 }
  ];
  const res = Store.computeServiceTotals(txs, 's1');
  assert.strictEqual(res.balance, 1200);
});

test('4. Duplicate Monthly Due Detection prevents double-paying same servant & month', () => {
  const txs = [
    { id: 'tx1', serviceId: 'srv_1', type: 'due', servantId: 's1', month: 12, year: 2026, amount: 50 }
  ];
  assert.strictEqual(Store.hasDuplicateDue(txs, 'srv_1', 's1', 12, 2026, null), true);
  assert.strictEqual(Store.hasDuplicateDue(txs, 'srv_1', 's1', 11, 2026, null), false);
  assert.strictEqual(Store.hasDuplicateDue(txs, 'srv_1', 's1', 12, 2026, 'tx1'), false);
});

test('5. Carryover Balance carries exact balance into new opening tx without doubling', () => {
  const state = Store.createCleanState();
  state.services.push({ id: 'srv_1', name: 'ابتدائي' });
  state.transactions.push(
    { id: 't1', serviceId: 'srv_1', type: 'due', amount: 500 },
    { id: 't2', serviceId: 'srv_1', type: 'expense', amount: 200 }
  );
  assert.strictEqual(Store.computeServiceTotals(state.transactions, 'srv_1').balance, 300);

  const res = Store.carryoverServiceBalance(state, 'srv_1', 'owner@gmail.com', '2026-12-16 12:00:00', 'tx_open');
  assert.ok(res);
  assert.deepStrictEqual(res.removedIds, ['t1', 't2']);
  assert.strictEqual(state.transactions.length, 1);
  assert.strictEqual(state.transactions[0].type, 'opening');
  assert.strictEqual(Store.computeServiceTotals(state.transactions, 'srv_1').balance, 300);
});

test('6. Cascade Delete Service removes orphan servants, transactions, trash, and user assignments', () => {
  const state = Store.createCleanState();
  state.services.push({ id: 'srv_a', name: 'A' }, { id: 'srv_b', name: 'B' });
  state.activeServiceId = 'srv_a';
  state.servants.push({ id: 's1', serviceId: 'srv_a' }, { id: 's2', serviceId: 'srv_b' });
  state.transactions.push({ id: 't1', serviceId: 'srv_a', amount: 50 }, { id: 't2', serviceId: 'srv_b', amount: 80 });
  state.trash.push({ id: 'tr1', serviceId: 'srv_a', amount: 20 });
  state.users.push({ email: 'u1@gmail.com', serviceIds: ['srv_a', 'srv_b'] });

  const out = Store.deleteServiceCascade(state, 'srv_a');
  assert.deepStrictEqual(out.removedServantIds, ['s1']);
  assert.deepStrictEqual(out.removedTxIds, ['t1']);
  assert.deepStrictEqual(out.removedTrashIds, ['tr1']);
  assert.strictEqual(state.services.length, 1);
  assert.strictEqual(state.servants.length, 1);
  assert.strictEqual(state.transactions.length, 1);
  assert.strictEqual(state.trash.length, 0);
  assert.deepStrictEqual(state.users[0].serviceIds, ['srv_b']);
  assert.strictEqual(state.activeServiceId, 'srv_b');
});

test('7. Soft Delete & Restore moves transaction to Trash and back without data loss', () => {
  const state = Store.createCleanState();
  state.services.push({ id: 'srv_1', name: 'ابتدائي' });
  state.transactions.push({ id: 'tx_1', serviceId: 'srv_1', type: 'due', amount: 50 });

  const removed = Store.softDeleteTransaction(state, 'tx_1', 'treasurer@gmail.com', '2026-12-12 01:00:00');
  assert.ok(removed);
  assert.strictEqual(state.transactions.length, 0);
  assert.strictEqual(state.trash.length, 1);

  const restored = Store.restoreTransaction(state, 'tx_1');
  assert.ok(restored);
  assert.strictEqual(state.transactions.length, 1);
  assert.strictEqual(state.trash.length, 0);
});

test('8. User WITHOUT permission doc sees No-Access (NEVER Maintenance screen)', () => {
  const state = { globalMaintenance: false, services: [{ id: 'srv_a' }], users: [] };
  const owner = Config.OWNER_EMAIL;
  const missingDoc = { email: 'newuser@gmail.com', exists: false, role: 'none', active: true, serviceIds: [] };

  assert.strictEqual(Permissions.shouldShowMaintenance(state, 'newuser@gmail.com', owner, true, missingDoc), false);
  assert.strictEqual(Permissions.getVisibleServices(state, 'newuser@gmail.com', owner, true, missingDoc).length, 0);
  assert.strictEqual(Permissions.canWriteService(state, 'srv_a', 'newuser@gmail.com', owner, true, missingDoc), false);
});

test('9. Explicitly Paused User & Global Maintenance show Maintenance (Owner bypassed)', () => {
  const state = { globalMaintenance: false, services: [{ id: 'srv_a' }], users: [] };
  const owner = Config.OWNER_EMAIL;
  const pausedDoc = { email: 'paused@gmail.com', exists: true, role: 'treasurer', serviceIds: ['srv_a'], active: false };
  const activeDoc = { email: 'active@gmail.com', exists: true, role: 'treasurer', serviceIds: ['srv_a'], active: true };

  assert.strictEqual(Permissions.shouldShowMaintenance(state, 'paused@gmail.com', owner, true, pausedDoc), true);
  assert.strictEqual(Permissions.shouldShowMaintenance(state, 'active@gmail.com', owner, true, activeDoc), false);
  assert.strictEqual(Permissions.shouldShowMaintenance(state, owner, owner, true, null), false);

  state.globalMaintenance = true;
  assert.strictEqual(Permissions.shouldShowMaintenance(state, 'active@gmail.com', owner, true, activeDoc), true);
  assert.strictEqual(Permissions.shouldShowMaintenance(state, owner, owner, true, null), false);
});

test('10. Multi-User Isolation (>10 services supported) & Viewer Read-Only', () => {
  const services = Array.from({ length: 12 }, (_, i) => ({ id: `srv_${i + 1}`, name: `S${i + 1}` }));
  const state = { services, users: [] };
  const owner = Config.OWNER_EMAIL;
  const manyServicesDoc = { email: 'amina@gmail.com', exists: true, role: 'treasurer', serviceIds: services.map(s => s.id), active: true };
  const viewerDoc = { email: 'abouna@gmail.com', exists: true, role: 'viewer', serviceIds: ['srv_1'], active: true };

  assert.strictEqual(Permissions.getVisibleServices(state, 'amina@gmail.com', owner, true, manyServicesDoc).length, 12);
  assert.strictEqual(Permissions.canWriteService(state, 'srv_12', 'amina@gmail.com', owner, true, manyServicesDoc), true);
  assert.strictEqual(Permissions.canWriteService(state, 'srv_1', 'abouna@gmail.com', owner, true, viewerDoc), false);
});

test('11. Month Lock blocks edits/deletes for locked YYYY-MM', () => {
  const srv = { id: 'srv_a', lockedMonths: ['2026-11'] };
  assert.strictEqual(Permissions.isMonthLocked(srv, 11, 2026), true);
  assert.strictEqual(Permissions.isMonthLocked(srv, 12, 2026), false);
  assert.strictEqual(Permissions.isDateInLockedMonth(srv, '2026-11-15'), true);
  assert.strictEqual(Permissions.isDateInLockedMonth(srv, '2026-12-01'), false);
});

let passed = 0, failed = 0;
console.log('\n=== Church Treasury PWA — Full Regression & Permissions Suite ===\n');
for (const t of tests) {
  try {
    t.fn();
    passed++;
    console.log(`✅ PASS: ${t.name}`);
  } catch (err) {
    failed++;
    console.error(`❌ FAIL: ${t.name}\n   -> ${err.message}`);
  }
}
console.log(`\nSummary: ${passed} passed, ${failed} failed (Total: ${tests.length})\n`);
if (failed > 0) process.exit(1);
