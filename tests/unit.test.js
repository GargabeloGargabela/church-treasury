const assert = require('assert');
const { createSuite } = require('./helpers/runner');
const Store = require('../src/state/store.js');
const Permissions = require('../src/services/permissions.js');
const Config = require('../src/config/firebase-config.js');

const suite = createSuite('Unit — store / permissions / config');
const { test } = suite;
const OWNER = 'owner@gmail.com';

// ---------- Store: helpers ----------
test('todayISO formats YYYY-MM-DD with zero padding', () => {
  assert.strictEqual(Store.todayISO(new Date(2026, 0, 5)), '2026-01-05');
  assert.strictEqual(Store.todayISO(new Date(2026, 11, 31)), '2026-12-31');
});
test('nowDateTimeISO formats date + HH:MM:SS with padding', () => {
  assert.strictEqual(Store.nowDateTimeISO(new Date(2026, 2, 3, 4, 5, 6)), '2026-03-03 04:05:06');
});
test('uid has prefix and is unique across 1000 calls', () => {
  const set = new Set();
  for (let i = 0; i < 1000; i++) set.add(Store.uid('tx'));
  assert.strictEqual(set.size, 1000);
  assert.ok(Store.uid('srv').startsWith('srv_'));
});
test('formatMoney: thousands separator, zero/NaN/null safe, currency suffix', () => {
  assert.strictEqual(Store.formatMoney(1234567), '1,234,567 ج.م');
  assert.strictEqual(Store.formatMoney(0), '0 ج.م');
  assert.strictEqual(Store.formatMoney(null), '0 ج.م');
  assert.strictEqual(Store.formatMoney(undefined), '0 ج.م');
  // Documented current behaviour: non-numeric text is NOT coerced to 0 (shows NaN).
  assert.strictEqual(Store.formatMoney('abc'), 'NaN ج.م');
  assert.strictEqual(Store.formatMoney('50'), '50 ج.م');
  assert.strictEqual(Store.formatMoney(12.5), '12.5 ج.م');
});
test('escapeHtml escapes & < > " and tolerates null/undefined/numbers', () => {
  assert.strictEqual(Store.escapeHtml('<script>alert("x")&</script>'), '&lt;script&gt;alert(&quot;x&quot;)&amp;&lt;/script&gt;');
  assert.strictEqual(Store.escapeHtml(null), '');
  assert.strictEqual(Store.escapeHtml(undefined), '');
  assert.strictEqual(Store.escapeHtml(0), '');
  assert.strictEqual(Store.escapeHtml(5), '5');
  assert.strictEqual(Store.escapeHtml('&amp;'), '&amp;amp;');
});
test('createCleanState returns independent objects each call', () => {
  const a = Store.createCleanState(), b = Store.createCleanState();
  a.services.push({ id: 1 });
  assert.strictEqual(b.services.length, 0);
  assert.deepStrictEqual(Object.keys(a).sort(), ['activeServiceId', 'globalMaintenance', 'servants', 'services', 'transactions', 'trash', 'users']);
});

// ---------- Store: totals ----------
test('computeServiceTotals: empty/undefined input yields zeros', () => {
  const r = Store.computeServiceTotals(undefined, 's1');
  assert.strictEqual(r.balance, 0);
  assert.strictEqual(Store.computeServiceTotals([], 's1').duesCount, 0);
});
test('computeServiceTotals: counts per type are correct', () => {
  const txs = [
    { serviceId: 's', type: 'due', amount: 10 }, { serviceId: 's', type: 'due', amount: 10 },
    { serviceId: 's', type: 'donation', amount: 5 }, { serviceId: 's', type: 'expense', amount: 3 },
    { serviceId: 's', type: 'expense', amount: 2 }, { serviceId: 's', type: 'budget', amount: 100 }
  ];
  const r = Store.computeServiceTotals(txs, 's');
  assert.deepStrictEqual([r.duesCount, r.donationsCount, r.expensesCount, r.budgetCount], [2, 1, 2, 1]);
  assert.strictEqual(r.balance, 20 + 5 + 100 - 5);
});
test('computeServiceTotals: non-numeric / string amounts are coerced, garbage becomes 0', () => {
  const r = Store.computeServiceTotals([
    { serviceId: 's', type: 'due', amount: '25' },
    { serviceId: 's', type: 'due', amount: 'abc' },
    { serviceId: 's', type: 'due' }
  ], 's');
  assert.strictEqual(r.dues, 25);
  assert.strictEqual(r.duesCount, 3);
});
test('computeServiceTotals: unknown type is ignored; other services excluded', () => {
  const r = Store.computeServiceTotals([
    { serviceId: 's', type: 'weird', amount: 999 },
    { serviceId: 'other', type: 'due', amount: 999 }
  ], 's');
  assert.strictEqual(r.balance, 0);
});
test('computeServiceTotals: balance can go negative when expenses exceed income', () => {
  const r = Store.computeServiceTotals([{ serviceId: 's', type: 'expense', amount: 70 }, { serviceId: 's', type: 'due', amount: 20 }], 's');
  assert.strictEqual(r.balance, -50);
});
test('computeServiceTotals: decimals (0.5 step) add up exactly', () => {
  const r = Store.computeServiceTotals([{ serviceId: 's', type: 'due', amount: 12.5 }, { serviceId: 's', type: 'due', amount: 7.5 }], 's');
  assert.strictEqual(r.dues, 20);
});

// ---------- Store: soft delete / restore / format ----------
test('softDeleteTransaction returns false for missing id and leaves state untouched', () => {
  const st = Store.createCleanState(); st.transactions.push({ id: 'a' });
  assert.strictEqual(Store.softDeleteTransaction(st, 'zzz', 'x'), false);
  assert.strictEqual(st.transactions.length, 1);
  assert.strictEqual(st.trash.length, 0);
});
test('softDeleteTransaction stamps deletedAt (default) and unshifts newest first', () => {
  const st = Store.createCleanState(); st.transactions.push({ id: 'a' }, { id: 'b' });
  Store.softDeleteTransaction(st, 'a', 'u@x.com');
  Store.softDeleteTransaction(st, 'b', 'u@x.com', '2026-01-01 00:00:00');
  assert.strictEqual(st.trash[0].id, 'b');
  assert.strictEqual(st.trash[0].deletedAt, '2026-01-01 00:00:00');
  assert.ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(st.trash[1].deletedAt));
});
test('softDeleteTransaction creates trash array if missing, and actor defaults to empty string', () => {
  const st = { transactions: [{ id: 'a' }] };
  const r = Store.softDeleteTransaction(st, 'a');
  assert.ok(Array.isArray(st.trash));
  assert.strictEqual(r.deletedBy, '');
});
test('restoreTransaction returns false for missing id', () => {
  const st = Store.createCleanState();
  assert.strictEqual(Store.restoreTransaction(st, 'nope'), false);
});
test('delete→restore round trip keeps balance identical', () => {
  const st = Store.createCleanState();
  st.transactions.push({ id: 't1', serviceId: 's', type: 'due', amount: 40 }, { id: 't2', serviceId: 's', type: 'expense', amount: 15 });
  const before = Store.computeServiceTotals(st.transactions, 's').balance;
  Store.softDeleteTransaction(st, 't2', 'u');
  assert.strictEqual(Store.computeServiceTotals(st.transactions, 's').balance, 40);
  Store.restoreTransaction(st, 't2');
  assert.strictEqual(Store.computeServiceTotals(st.transactions, 's').balance, before);
});
test('formatServiceData honours options (servants only / transactions only)', () => {
  const mk = () => {
    const st = Store.createCleanState();
    st.services.push({ id: 'a', lockedMonths: ['2026-01'] });
    st.servants.push({ id: 's', serviceId: 'a' });
    st.transactions.push({ id: 't', serviceId: 'a' });
    st.trash.push({ id: 'x', serviceId: 'a' });
    return st;
  };
  let st = Store.formatServiceData(mk(), 'a', { clearServants: true, clearTransactions: false });
  assert.strictEqual(st.servants.length, 0); assert.strictEqual(st.transactions.length, 1); assert.strictEqual(st.trash.length, 1);
  st = Store.formatServiceData(mk(), 'a', { clearServants: false, clearTransactions: true });
  assert.strictEqual(st.servants.length, 1); assert.strictEqual(st.transactions.length, 0); assert.strictEqual(st.trash.length, 0);
  st = Store.formatServiceData(mk(), 'a');
  assert.strictEqual(st.servants.length + st.transactions.length + st.trash.length, 0);
});
test('formatServiceData on unknown service does not throw or delete other data', () => {
  const st = Store.createCleanState(); st.transactions.push({ id: 't', serviceId: 'a' });
  Store.formatServiceData(st, 'ghost');
  assert.strictEqual(st.transactions.length, 1);
});

// ---------- Permissions ----------
test('isOwner: local mode (no firebase) is always owner', () => {
  assert.strictEqual(Permissions.isOwner('anyone@x.com', OWNER, false), true);
  assert.strictEqual(Permissions.isOwner(null, OWNER, false), true);
});
test('isOwner: case-insensitive match, null-safe, strict otherwise', () => {
  assert.strictEqual(Permissions.isOwner('OWNER@Gmail.com', OWNER, true), true);
  assert.strictEqual(Permissions.isOwner(null, OWNER, true), false);
  assert.strictEqual(Permissions.isOwner('owner@gmail.com.evil.com', OWNER, true), false);
  assert.strictEqual(Permissions.isOwner('xowner@gmail.com', OWNER, true), false);
});
test('getUserPerm: owner gets all services; stranger gets none role', () => {
  const st = { services: [{ id: 'a' }, { id: 'b' }], users: [] };
  assert.deepStrictEqual(Permissions.getUserPerm(st, OWNER, OWNER, true, null).serviceIds, ['a', 'b']);
  assert.strictEqual(Permissions.getUserPerm(st, 'x@x.com', OWNER, true, null).role, 'none');
});
test('getUserPerm: falls back to state.users (case-insensitive) when no currentUserDoc', () => {
  const st = { services: [], users: [{ email: 'Amina@Gmail.com', role: 'treasurer', serviceIds: ['a'], active: true }] };
  assert.strictEqual(Permissions.getUserPerm(st, 'amina@gmail.com', OWNER, true, null).role, 'treasurer');
});
test('getVisibleServices: inactive user and empty serviceIds see nothing', () => {
  const st = { services: [{ id: 'a' }] };
  assert.strictEqual(Permissions.getVisibleServices(st, 'x@x.com', OWNER, true, { role: 'treasurer', serviceIds: ['a'], active: false }).length, 0);
  assert.strictEqual(Permissions.getVisibleServices(st, 'x@x.com', OWNER, true, { role: 'treasurer', serviceIds: [], active: true }).length, 0);
});
test('getVisibleServices: dangling serviceId (deleted service) is ignored', () => {
  const st = { services: [{ id: 'a' }] };
  const v = Permissions.getVisibleServices(st, 'x@x.com', OWNER, true, { role: 'viewer', serviceIds: ['a', 'deleted'], active: true });
  assert.deepStrictEqual(v.map(s => s.id), ['a']);
});
test('canWriteService: treasurer inactive => false; unknown role => false; owner => true everywhere', () => {
  const st = { services: [{ id: 'a' }] };
  assert.strictEqual(Permissions.canWriteService(st, 'a', 'x@x.com', OWNER, true, { role: 'treasurer', serviceIds: ['a'], active: false }), false);
  assert.strictEqual(Permissions.canWriteService(st, 'a', 'x@x.com', OWNER, true, { role: 'admin', serviceIds: ['a'], active: true }), false);
  assert.strictEqual(Permissions.canWriteService(st, 'zzz', OWNER, OWNER, true, null), true);
});
test('canWriteService: local mode always writable', () => {
  assert.strictEqual(Permissions.canWriteService({ services: [] }, 'a', 'x', OWNER, false, null), true);
});
test('shouldShowMaintenance: global flag affects everyone except owner; local mode owner never sees it', () => {
  const st = { globalMaintenance: true, services: [], users: [] };
  assert.strictEqual(Permissions.shouldShowMaintenance(st, 'u@x.com', OWNER, true, { role: 'viewer', serviceIds: [], active: true }), true);
  assert.strictEqual(Permissions.shouldShowMaintenance(st, OWNER, OWNER, true, null), false);
  assert.strictEqual(Permissions.shouldShowMaintenance(st, 'u@x.com', OWNER, false, null), false);
});
test('isMonthLocked: pads month, handles missing/invalid lockedMonths', () => {
  assert.strictEqual(Permissions.isMonthLocked({ lockedMonths: ['2026-03'] }, 3, 2026), true);
  assert.strictEqual(Permissions.isMonthLocked({ lockedMonths: ['2026-03'] }, '03', 2026), true);
  assert.strictEqual(Permissions.isMonthLocked({}, 3, 2026), false);
  assert.strictEqual(Permissions.isMonthLocked(null, 3, 2026), false);
  assert.strictEqual(Permissions.isMonthLocked({ lockedMonths: 'x' }, 3, 2026), false);
});
test('isDateInLockedMonth: bad inputs are safe', () => {
  const s = { lockedMonths: ['2026-03'] };
  assert.strictEqual(Permissions.isDateInLockedMonth(s, ''), false);
  assert.strictEqual(Permissions.isDateInLockedMonth(s, undefined), false);
  assert.strictEqual(Permissions.isDateInLockedMonth(s, '2026'), false);
  assert.strictEqual(Permissions.isDateInLockedMonth(null, '2026-03-01'), false);
  assert.strictEqual(Permissions.isDateInLockedMonth(s, '2026-03-31'), true);
});

// ---------- Config ----------
test('Config: 12 Arabic months, expected categories, no duplicates', () => {
  assert.strictEqual(Config.MONTHS_AR.length, 12);
  assert.strictEqual(new Set(Config.MONTHS_AR).size, 12);
  assert.strictEqual(Config.DONATION_CATEGORIES.length, 6);
  assert.strictEqual(Config.EXPENSE_CATEGORIES.length, 8);
  assert.ok(Config.DONATION_CATEGORIES.includes('أخرى') && Config.EXPENSE_CATEGORIES.includes('أخرى'));
  assert.strictEqual(new Set(Config.EXPENSE_CATEGORIES).size, Config.EXPENSE_CATEGORIES.length);
});

// ---------- NEW in store.js: hasDuplicateDue / carryoverServiceBalance / deleteServiceCascade ----------
test('hasDuplicateDue: matches same service+servant+month+year, ignores other servant/service/type and excluded id', () => {
  const t = [{ id: 'a', serviceId: 's', type: 'due', servantId: 'm', month: 3, year: 2026 }];
  assert.strictEqual(Store.hasDuplicateDue(t, 's', 'm', 3, 2026), true);
  assert.strictEqual(Store.hasDuplicateDue(t, 's', 'm', '3', '2026'), true, 'string month/year coerced');
  assert.strictEqual(Store.hasDuplicateDue(t, 's', 'x', 3, 2026), false);
  assert.strictEqual(Store.hasDuplicateDue(t, 'other', 'm', 3, 2026), false);
  assert.strictEqual(Store.hasDuplicateDue(t, 's', 'm', 4, 2026), false);
  assert.strictEqual(Store.hasDuplicateDue(t, 's', 'm', 3, 2025), false);
  assert.strictEqual(Store.hasDuplicateDue(t, 's', 'm', 3, 2026, 'a'), false, 'editing the same tx is not a duplicate');
  assert.strictEqual(Store.hasDuplicateDue([{ id: 'b', serviceId: 's', type: 'donation', servantId: 'm', month: 3, year: 2026 }], 's', 'm', 3, 2026), false);
  assert.strictEqual(Store.hasDuplicateDue(undefined, 's', 'm', 3, 2026), false);
});
test('carryoverServiceBalance: non-positive balance returns null and changes nothing', () => {
  const st = Store.createCleanState(); st.transactions.push({ id: 't', serviceId: 's', type: 'expense', amount: 10 });
  assert.strictEqual(Store.carryoverServiceBalance(st, 's', 'x'), null);
  assert.strictEqual(st.transactions.length, 1);
  assert.strictEqual(Store.carryoverServiceBalance(Store.createCleanState(), 's', 'x'), null);
});
test('carryoverServiceBalance: one opening tx with exact balance, stamped actor/time/id; other services untouched; idempotent', () => {
  const st = Store.createCleanState();
  st.transactions.push({ id: 'a', serviceId: 's', type: 'due', amount: 500 }, { id: 'b', serviceId: 's', type: 'expense', amount: 125.5 }, { id: 'c', serviceId: 'o', type: 'due', amount: 9 });
  const r = Store.carryoverServiceBalance(st, 's', 'me@x.com', '2026-12-17 10:00:00', 'tx_new');
  assert.deepStrictEqual(r.removedIds, ['a', 'b']);
  assert.deepStrictEqual([r.openingTx.id, r.openingTx.createdBy, r.openingTx.createdAt, r.openingTx.amount, r.openingTx.type], ['tx_new', 'me@x.com', '2026-12-17 10:00:00', 374.5, 'opening']);
  assert.strictEqual(Store.computeServiceTotals(st.transactions, 's').balance, 374.5);
  assert.strictEqual(st.transactions.filter(t => t.serviceId === 'o').length, 1);
  const again = Store.carryoverServiceBalance(st, 's', 'me@x.com');
  assert.strictEqual(again.openingTx.amount, 374.5, 'carrying over twice does not double');
  assert.strictEqual(st.transactions.filter(t => t.serviceId === 's').length, 1);
});
test('deleteServiceCascade: removes service + its servants/transactions/trash, strips it from users, fixes activeServiceId', () => {
  const st = Store.createCleanState();
  st.services.push({ id: 'a' }, { id: 'b' }); st.activeServiceId = 'a';
  st.servants.push({ id: 's1', serviceId: 'a' }, { id: 's2', serviceId: 'b' });
  st.transactions.push({ id: 't1', serviceId: 'a' }, { id: 't2', serviceId: 'b' });
  st.trash.push({ id: 'x1', serviceId: 'a' });
  st.users.push({ email: 'u@x.com', serviceIds: ['a', 'b'] }, { email: 'v@x.com', serviceIds: ['b'] });
  const r = Store.deleteServiceCascade(st, 'a');
  assert.deepStrictEqual([r.removedServantIds, r.removedTxIds, r.removedTrashIds], [['s1'], ['t1'], ['x1']]);
  assert.deepStrictEqual(r.updatedUsers.map(u => u.email), ['u@x.com'], 'only users that referenced the service are reported');
  assert.deepStrictEqual(st.users.map(u => u.serviceIds), [['b'], ['b']]);
  assert.strictEqual(st.activeServiceId, 'b');
  assert.deepStrictEqual([st.services.length, st.servants.length, st.transactions.length, st.trash.length], [1, 1, 1, 0]);
});
test('deleteServiceCascade: deleting the last service leaves an empty activeServiceId; non-active deletion keeps it', () => {
  const st = Store.createCleanState(); st.services.push({ id: 'a' }); st.activeServiceId = 'a';
  Store.deleteServiceCascade(st, 'a'); assert.strictEqual(st.activeServiceId, '');
  const s2 = Store.createCleanState(); s2.services.push({ id: 'a' }, { id: 'b' }); s2.activeServiceId = 'a';
  Store.deleteServiceCascade(s2, 'b'); assert.strictEqual(s2.activeServiceId, 'a');
});
test('deleteServiceCascade: unknown service id and missing arrays do not throw', () => {
  Store.deleteServiceCascade({ services: [{ id: 'a' }] }, 'zzz');
  Store.deleteServiceCascade({}, 'a');
});

// ---------- NEW in permissions.js: the `exists` flag (no permission doc ≠ paused) ----------
test('permissions: stranger without a doc → exists:false, sees nothing, cannot write, and is NOT sent to maintenance', () => {
  const st = { services: [{ id: 'a' }], users: [], globalMaintenance: false };
  assert.strictEqual(Permissions.getUserPerm(st, 'x@x.com', OWNER, true, null).exists, false);
  assert.strictEqual(Permissions.getVisibleServices(st, 'x@x.com', OWNER, true, null).length, 0);
  assert.strictEqual(Permissions.canWriteService(st, 'a', 'x@x.com', OWNER, true, null), false);
  assert.strictEqual(Permissions.shouldShowMaintenance(st, 'x@x.com', OWNER, true, null), false);
});
test('permissions: a doc with exists:false is ignored even if it claims treasurer on a service', () => {
  const st = { services: [{ id: 'a' }] };
  const doc = { role: 'treasurer', serviceIds: ['a'], active: true, exists: false };
  assert.strictEqual(Permissions.getVisibleServices(st, 'x@x.com', OWNER, true, doc).length, 0);
  assert.strictEqual(Permissions.canWriteService(st, 'a', 'x@x.com', OWNER, true, doc), false);
});
test('permissions: explicitly paused doc (exists + active:false) → maintenance; owner always has exists:true', () => {
  const st = { services: [], users: [] };
  assert.strictEqual(Permissions.shouldShowMaintenance(st, 'p@x.com', OWNER, true, { exists: true, active: false, role: 'viewer', serviceIds: [] }), true);
  assert.strictEqual(Permissions.getUserPerm(st, OWNER, OWNER, true, null).exists, true);
});
test('permissions: >10 services are all visible to a treasurer (Firestore "in" limit is handled in the app, not here)', () => {
  const services = Array.from({ length: 25 }, (_, i) => ({ id: 's' + i }));
  assert.strictEqual(Permissions.getVisibleServices({ services }, 't@x.com', OWNER, true, { exists: true, active: true, role: 'treasurer', serviceIds: services.map(s => s.id) }).length, 25);
});
test('config: OWNER_EMAIL is a real lower-case address and STORAGE_KEY is the current clean_v3 key', () => {
  assert.ok(/^[^@\s]+@[^@\s]+\.[a-z]+$/.test(Config.OWNER_EMAIL) && Config.OWNER_EMAIL === Config.OWNER_EMAIL.toLowerCase());
  assert.strictEqual(Config.STORAGE_KEY, 'church_treasury_pwa_clean_v3');
});

// ---------- branding sanitizers ----------
test('safeColor: accepts only #rrggbb, otherwise returns the fallback (or empty)', () => {
  assert.strictEqual(Store.safeColor('#1D4ed8', '#000000'), '#1D4ed8');
  ['red', '#fff', '#12345', '#1234567', 'url(javascript:alert(1))', '#12345g', 'red" onmouseover="x', '', null, undefined, 5].forEach(v =>
    assert.strictEqual(Store.safeColor(v, '#0f766e'), '#0f766e', String(v)));
  assert.strictEqual(Store.safeColor('bad'), '');
});
test('safeLogoUrl: only png/jpeg/webp/gif base64 data URLs pass; everything else becomes empty', () => {
  ['png', 'jpeg', 'webp', 'gif'].forEach(t => assert.ok(Store.safeLogoUrl(`data:image/${t};base64,iVBORw0KGgo=`)));
  ['javascript:alert(1)', 'https://evil.test/x.png', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=',
    'data:image/png;base64,AAAA" onerror="alert(1)', 'x" onerror="y', 'data:image/png;base64,', '', null, undefined].forEach(v =>
    assert.strictEqual(Store.safeLogoUrl(v), '', String(v)));
});

if (require.main === module) suite.run().then(r => process.exit(r.failed ? 1 : 0));
module.exports = suite;
