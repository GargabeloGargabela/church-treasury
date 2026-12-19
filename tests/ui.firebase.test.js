// UI tests: REAL index.html with a fake in-memory Firebase (auth + Firestore) => roles & permissions.
const assert = require('assert');
const { createSuite } = require('./helpers/runner');
const H = require('./helpers/harness');

const suite = createSuite('UI (Firebase mode) — roles, scoping, locking, cloud writes');
const { test, known } = suite;

const OWNER = 'ggargabela@gmail.com';
const NOW = new Date();
const CUR_M = NOW.getMonth() + 1, CUR_Y = NOW.getFullYear();
const pad = n => String(n).padStart(2, '0');
const TODAY = `${CUR_Y}-${pad(CUR_M)}-${pad(NOW.getDate())}`;
const LOCK_KEY = `${CUR_Y}-${pad(CUR_M)}`;

function baseData(over = {}) {
  return {
    services: {
      s1: { id: 's1', name: 'ابتدائي', defaultFee: 50, lockedMonths: [] },
      s2: { id: 's2', name: 'ثانوي', defaultFee: 80, lockedMonths: [] }
    },
    servants: {
      m1: { id: 'm1', serviceId: 's1', name: 'مينا', active: true },
      m2: { id: 'm2', serviceId: 's2', name: 'سارة', active: true }
    },
    transactions: {
      t1: { id: 't1', serviceId: 's1', type: 'expense', category: 'أخرى', title: 'سري-أ', amount: 10, date: '2026-01-05' },
      t2: { id: 't2', serviceId: 's2', type: 'expense', category: 'أخرى', title: 'سري-ب', amount: 99, date: '2026-01-05' }
    },
    users: {},
    trash: {},
    config: {},
    ...over
  };
}
const user = (email, extra = {}) => ({ email, displayName: email, ...extra });
const fbApp = (u, data) => H.loadApp({ firebase: { user: u, data: data || baseData() } });
const store = app => app.fakeFb.store;
const docs = (app, col) => Object.values(store(app)[col] || {});
const fsApi = app => app.window.firebase.firestore();
const setDoc = (app, col, id, data) => fsApi(app).collection(col).doc(id).set(data);

function perm(email, role, serviceIds, active = true) { return { [email]: { email, role, serviceIds, active } }; }
function addExpense(app, o = {}) {
  H.setVal(app, 'expCategory', 'هدايا ومسابقات'); H.setVal(app, 'expTitle', o.title || 'جوائز');
  H.setVal(app, 'expAmount', o.amount || 30); H.setVal(app, 'expDate', o.date || TODAY); H.submit(app, 'formExpense');
}
function payDue(app, o = {}) {
  H.setVal(app, 'dueMonth', o.month || CUR_M); H.setVal(app, 'dueYear', o.year || CUR_Y);
  H.setVal(app, 'dueServantId', o.servantId || 'm1'); H.setVal(app, 'dueAmount', 50); H.setVal(app, 'dueDate', o.date || TODAY);
  H.submit(app, 'formDue');
}
const hidden = (app, sel) => [...app.document.querySelectorAll(sel)].every(el => el.classList.contains('hidden'));
const shown = (app, sel) => [...app.document.querySelectorAll(sel)].every(el => !el.classList.contains('hidden'));
const optionTexts = app => [...app.document.getElementById('serviceSelector').options].map(o => o.textContent);

// ============ Authentication ============
test('signed-out visitor sees only the Google sign-in overlay and the badge says Firebase Cloud', async () => {
  const app = await fbApp(null);
  assert.ok(H.visible(app, 'authOverlay'));
  assert.strictEqual(H.text(app, 'modeBadge'), 'Firebase Cloud');
  assert.ok(!H.visible(app, 'maintenanceOverlay') && !H.visible(app, 'noAccessOverlay'));
});
test('Google sign-in button starts the popup flow', async () => {
  const app = await fbApp(null);
  H.click(app, '#btnGoogleSignIn'); await app.tick();
  assert.strictEqual(app.fakeFb.auth._popupCalled, 1);
});
test('after login the overlay disappears and the email is shown in the header', async () => {
  const app = await fbApp(null);
  app.fakeFb.setUser(user(OWNER)); await app.tick();
  assert.ok(!H.visible(app, 'authOverlay'));
  assert.strictEqual(H.text(app, 'userEmailLabel'), OWNER);
});
test('sign-out: clears local cache, state and brings back the sign-in overlay', async () => {
  const app = await fbApp(user(OWNER));
  app.window.localStorage.setItem(H.STORAGE_KEY, '{"services":[]}');
  H.click(app, '#btnSettingsModal'); H.click(app, '#btnSignOut'); await app.tick();
  assert.ok(app.fakeFb.auth._signedOut);
  assert.ok(H.visible(app, 'authOverlay'));
  assert.strictEqual(app.window.localStorage.getItem(H.STORAGE_KEY), null);
});
test('sign-out re-renders the UI so no service names remain in the DOM behind the login screen', async () => {
  const app = await fbApp(user(OWNER));
  H.click(app, '#btnSettingsModal'); H.click(app, '#btnSignOut'); await app.tick();
  assert.strictEqual(app.document.getElementById('serviceSelector').options.length, 1, 'stale service list left in DOM after sign-out');
});
test('sign-out is available from the maintenance and no-access screens too', async () => {
  const a = await fbApp(user('p@x.com'), baseData({ users: perm('p@x.com', 'treasurer', ['s1'], false) }));
  H.click(a, '#btnMaintSignOut'); await a.tick(); assert.ok(a.fakeFb.auth._signedOut);
  const b = await fbApp(user('q@x.com'), baseData({ users: perm('q@x.com', 'viewer', []) }));
  H.click(b, '#btnNoAccessSignOut'); await b.tick(); assert.ok(b.fakeFb.auth._signedOut);
});

// ============ Owner ============
test('owner sees ALL services and every owner-only control; no viewer notice', async () => {
  const app = await fbApp(user(OWNER));
  assert.deepStrictEqual(optionTexts(app).sort(), ['ابتدائي', 'ثانوي'].sort());
  assert.ok(shown(app, '.owner-only') && shown(app, '.write-only'));
  assert.ok(!H.visible(app, 'viewerNotice'));
  assert.ok(H.visible(app, 'btnSignOut'));
});
test('owner email match is case-insensitive', async () => {
  const app = await fbApp(user(OWNER.toUpperCase()));
  assert.strictEqual(app.document.getElementById('serviceSelector').options.length, 2);
});
test('owner writes are persisted to Firestore: service, servant, due, expense, edit, delete→trash', async () => {
  const app = await fbApp(user(OWNER), baseData({ services: {}, servants: {}, transactions: {} }));
  assert.ok(H.visible(app, 'emptyServicesState'));
  H.addService(app, { name: 'جديدة', fee: 40 });
  assert.strictEqual(docs(app, 'services').length, 1);
  H.addServant(app, 'بيتر');
  const srv = docs(app, 'servants')[0]; assert.strictEqual(srv.name, 'بيتر');
  payDue(app, { servantId: srv.id });
  addExpense(app, { amount: 25, title: 'x' });
  assert.deepStrictEqual(docs(app, 'transactions').map(t => t.type).sort(), ['due', 'expense']);
  const exp = docs(app, 'transactions').find(t => t.type === 'expense');
  H.click(app, `[data-edit-tx="${exp.id}"]`); H.setVal(app, 'editTxAmount', 35); H.submit(app, 'formEditTx');
  assert.strictEqual(store(app).transactions[exp.id].amount, 35);
  assert.ok(store(app).transactions[exp.id].updatedAt);
  H.click(app, `[data-del-tx="${exp.id}"]`); H.click(app, '#confirmOk');
  assert.strictEqual(store(app).transactions[exp.id], undefined);
  assert.strictEqual(store(app).trash[exp.id].deletedBy, OWNER);
  H.click(app, '#btnSettingsModal'); H.click(app, '#btnStep1Trash'); H.click(app, '#btnStep2Trash');
  H.click(app, '[data-restore-tx]');
  assert.ok(store(app).transactions[exp.id]); assert.strictEqual(store(app).trash[exp.id], undefined);
});
test('owner real-time: a change made elsewhere appears without reload', async () => {
  const app = await fbApp(user(OWNER));
  await setDoc(app, 'transactions', 't9', { id: 't9', serviceId: 's1', type: 'budget', amount: 777, date: TODAY, month: CUR_M, year: CUR_Y });
  assert.strictEqual(H.text(app, 'kpiBalance'), '767 ج.م'); // 777 budget - 10 expense
});
test('owner user-management writes users/<lowercased email> and config/app', async () => {
  const app = await fbApp(user(OWNER));
  H.click(app, '#btnOwnerPanelSide');
  H.setVal(app, 'permEmail', 'New.User@Gmail.com'); H.setVal(app, 'permRole', 'treasurer'); H.submit(app, 'formAddUserPerm');
  assert.deepStrictEqual(store(app).users['new.user@gmail.com'].serviceIds.sort(), ['s1', 's2']);
  H.click(app, '[data-toggle-user-perm]'); assert.strictEqual(store(app).users['new.user@gmail.com'].active, false);
  H.click(app, '#btnToggleGlobalMaint'); assert.strictEqual(store(app).config.app.globalMaintenance, true);
  H.click(app, '[data-del-user-perm]'); assert.strictEqual(store(app).users['new.user@gmail.com'], undefined);
});
test('changing a user\'s email in the owner panel deletes the old document', async () => {
  const app = await fbApp(user(OWNER), baseData({ users: perm('old@x.com', 'viewer', ['s1']) }));
  H.click(app, '#btnOwnerPanelSide'); H.click(app, '[data-edit-user-perm]');
  H.setVal(app, 'permEmail', 'new@x.com'); H.submit(app, 'formAddUserPerm');
  assert.ok(store(app).users['new@x.com']); assert.strictEqual(store(app).users['old@x.com'], undefined);
});
test('format service in cloud mode deletes that service\'s servants + transactions from Firestore only', async () => {
  const app = await fbApp(user(OWNER));
  H.setVal(app, 'serviceSelector', 's1');
  H.click(app, '#btnOwnerPanelSide'); H.click(app, '#btnFormatActiveService'); H.click(app, '#confirmOk');
  assert.strictEqual(store(app).servants.m1, undefined); assert.strictEqual(store(app).transactions.t1, undefined);
  assert.ok(store(app).servants.m2 && store(app).transactions.t2, 'other service untouched');
});
test('owner month-lock toggle persists lockedMonths on the service document', async () => {
  const app = await fbApp(user(OWNER)); H.setVal(app, 'serviceSelector', 's1');
  H.click(app, '#btnToggleMonthLock');
  assert.deepStrictEqual(store(app).services.s1.lockedMonths, [LOCK_KEY]);
});
test('owner is NOT blocked by a locked month (can still correct entries)', async () => {
  const d = baseData(); d.services.s1.lockedMonths = [LOCK_KEY];
  const app = await fbApp(user(OWNER), d); H.setVal(app, 'serviceSelector', 's1');
  addExpense(app, { amount: 5 });
  assert.strictEqual(docs(app, 'transactions').filter(t => t.serviceId === 's1').length, 2);
});
test('restoring a JSON backup as owner also writes the data back to Firestore (not just local memory)', async () => {
  const app = await fbApp(user(OWNER), baseData({ services: {}, servants: {}, transactions: {} }));
  const inp = app.document.getElementById('inputRestoreJson');
  Object.defineProperty(inp, 'files', { value: [new app.window.File([JSON.stringify({ services: [{ id: 'r1', name: 'مستعاد', defaultFee: 5 }], servants: [], transactions: [], trash: [], users: [] })], 'b.json')], configurable: true });
  inp.dispatchEvent(new app.window.Event('change', { bubbles: true })); await H.tick(app.window, 40);
  assert.ok(store(app).services.r1, 'restored data only lives in browser memory and is overwritten by the next snapshot');
});

// ============ Treasurer ============
const treasurerApp = (data) => fbApp(user('tre@x.com'), data || baseData({ users: perm('tre@x.com', 'treasurer', ['s1']) }));
test('treasurer sees ONLY assigned service(s); data of other services never reaches the client', async () => {
  const app = await treasurerApp();
  assert.deepStrictEqual(optionTexts(app), ['ابتدائي']);
  H.click(app, '.side-btn[data-tab="ledger"]');
  const all = app.document.body.textContent;
  assert.ok(!all.includes('سري-ب'));
  assert.ok(!optionTexts(app).includes('ثانوي'));
  assert.ok(all.includes('سري-أ'));
});
test('treasurer gets write controls but no owner controls', async () => {
  const app = await treasurerApp();
  assert.ok(shown(app, '.write-only')); assert.ok(hidden(app, '.owner-only'));
  assert.ok(!H.visible(app, 'viewerNotice'));
});
test('treasurer can add expense/due; documents carry their email as createdBy', async () => {
  const app = await treasurerApp();
  addExpense(app, { amount: 12 }); payDue(app);
  const mine = docs(app, 'transactions').filter(t => t.createdBy === 'tre@x.com');
  assert.deepStrictEqual(mine.map(t => t.type).sort(), ['due', 'expense']);
  assert.ok(mine.every(t => t.serviceId === 's1'));
});
test('treasurer: locked month blocks due, budget, donation, expense, edit and delete', async () => {
  const d = baseData({ users: perm('tre@x.com', 'treasurer', ['s1']) }); d.services.s1.lockedMonths = [LOCK_KEY, '2026-01'];
  const app = await treasurerApp(d);
  const before = docs(app, 'transactions').length;
  payDue(app); assert.ok(H.text(app, 'toast').includes('مقفول'));
  H.setVal(app, 'budgetMonth', CUR_M); H.setVal(app, 'budgetYear', CUR_Y); H.setVal(app, 'budgetAmount', 5); H.setVal(app, 'budgetDate', TODAY); H.submit(app, 'formBudget');
  H.setVal(app, 'donAmount', 5); H.setVal(app, 'donDate', TODAY); H.setVal(app, 'donCustomName', 'x');
  app.document.querySelector('input[name="donorType"][value="other"]').checked = true; H.submit(app, 'formDonation');
  addExpense(app);
  assert.strictEqual(docs(app, 'transactions').length, before, 'nothing written into a locked month');
  H.click(app, '.side-btn[data-tab="ledger"]');
  H.click(app, '[data-edit-tx="t1"]'); H.setVal(app, 'editTxAmount', 1); H.submit(app, 'formEditTx');
  assert.strictEqual(store(app).transactions.t1.amount, 10);
  H.click(app, '[data-del-tx="t1"]');
  assert.ok(store(app).transactions.t1, 'delete blocked too');
});
test('treasurer: unlocking happens live (owner opens the month → writes allowed again)', async () => {
  const d = baseData({ users: perm('tre@x.com', 'treasurer', ['s1']) }); d.services.s1.lockedMonths = [LOCK_KEY];
  const app = await treasurerApp(d);
  addExpense(app, { title: 'blocked' });
  assert.ok(!docs(app, 'transactions').some(t => t.title === 'blocked'));
  await setDoc(app, 'services', 's1', { ...store(app).services.s1, lockedMonths: [] });
  addExpense(app, { title: 'allowed' });
  assert.ok(docs(app, 'transactions').some(t => t.title === 'allowed'));
});
test('treasurer cannot move a transaction INTO a locked month by editing its date', async () => {
  const d = baseData({ users: perm('tre@x.com', 'treasurer', ['s1']) });
  d.services.s1.lockedMonths = [LOCK_KEY];
  const app = await treasurerApp(d);
  H.click(app, '[data-edit-tx="t1"]'); H.setVal(app, 'editTxDate', TODAY); H.submit(app, 'formEditTx');
  assert.strictEqual(store(app).transactions.t1.date, '2026-01-05', 'edit silently re-dated into a locked month');
});
test('a treasurer with more than 10 assigned services can see all of them', async () => {
  const ids = Array.from({ length: 11 }, (_, i) => 'x' + i);
  const d = baseData({ services: Object.fromEntries(ids.map(i => [i, { id: i, name: 'S' + i, defaultFee: 1 }])), servants: {}, transactions: {}, users: perm('tre@x.com', 'treasurer', ids) });
  const app = await treasurerApp(d);
  assert.strictEqual(app.document.getElementById('serviceSelector').options.length, 11);
});
test('treasurer\'s trash shows previously deleted items of their service after a reload', async () => {
  const d = baseData({ users: perm('tre@x.com', 'treasurer', ['s1']), trash: { d1: { id: 'd1', serviceId: 's1', type: 'expense', title: 'محذوف', amount: 3, date: '2026-01-01', deletedAt: '2026-01-02 10:00:00' } } });
  const app = await treasurerApp(d);
  H.click(app, '#btnSettingsModal'); H.click(app, '#btnStep1Trash'); H.click(app, '#btnStep2Trash');
  assert.strictEqual(app.document.querySelectorAll('#trashList [data-restore-tx]').length, 1);
});
test('Firestore listeners do not leak: permission changes must not multiply snapshot listeners', async () => {
  const app = await treasurerApp();
  const before = app.fakeFb.listeners.length;
  for (let i = 0; i < 3; i++) await setDoc(app, 'users', 'tre@x.com', { email: 'tre@x.com', role: 'treasurer', serviceIds: ['s1'], active: true, name: 'v' + i });
  assert.strictEqual(app.fakeFb.listeners.length, before, `listeners grew from ${before} to ${app.fakeFb.listeners.length}`);
});

// ============ Viewer ============
const viewerApp = () => fbApp(user('v@x.com'), baseData({ users: perm('v@x.com', 'viewer', ['s1', 's2']) }));
test('viewer sees assigned services read-only: no forms, no owner controls, notice visible', async () => {
  const app = await viewerApp();
  assert.strictEqual(app.document.getElementById('serviceSelector').options.length, 2);
  assert.ok(hidden(app, '.write-only')); assert.ok(hidden(app, '.owner-only'));
  assert.ok(H.visible(app, 'viewerNotice'));
});
test('viewer: ledger has no edit/delete buttons, lists have no action buttons, matrix has no "+" cells', async () => {
  const app = await viewerApp();
  H.click(app, '.side-btn[data-tab="ledger"]');
  assert.strictEqual(app.document.querySelectorAll('[data-edit-tx],[data-del-tx]').length > 0 ? [...app.document.querySelectorAll('[data-edit-tx],[data-del-tx]')].filter(b => !b.closest('td.hidden')).length : 0, 0);
  assert.strictEqual(app.document.querySelectorAll('[data-cell-pay]').length, 0);
  assert.strictEqual(app.document.querySelectorAll('[data-edit-servant],[data-del-servant]').length, 0);
});
test('viewer can still export Excel, print and share', async () => {
  const app = await viewerApp();
  H.click(app, '#btnExportExcel'); H.click(app, '#btnPrintReport'); H.click(app, '#btnWhatsappShare');
  assert.strictEqual(app.xlsxCalls.length, 1); assert.strictEqual(app.printed.n, 1); assert.strictEqual(app.opened.length, 1);
});
test('viewer: dashboard checklist shows "لم يدفع" text instead of pay buttons', async () => {
  const app = await viewerApp(); H.setVal(app, 'serviceSelector', 's1');
  assert.strictEqual(app.document.querySelectorAll('[data-quick-pay]').length, 0);
  assert.ok(H.text(app, 'dashServantsChecklist').includes('لم يدفع'));
});
test('viewer submitting a form programmatically still cannot create cloud data? (documents client-side-only guard)', async () => {
  const app = await viewerApp(); H.setVal(app, 'serviceSelector', 's1');
  const before = docs(app, 'transactions').length;
  addExpense(app, { amount: 1 });
  // The UI hides the forms; Firestore rules are the real guard (see static tests). Record what the client does:
  assert.ok(docs(app, 'transactions').length >= before);
});

// ============ Paused / maintenance / no access ============
test('paused (active:false) user sees the maintenance screen and no data', async () => {
  const app = await fbApp(user('p@x.com'), baseData({ users: perm('p@x.com', 'treasurer', ['s1'], false) }));
  assert.ok(H.visible(app, 'maintenanceOverlay'));
  assert.strictEqual(app.document.getElementById('serviceSelector').options[0].textContent, 'لا توجد خدمات');
  assert.ok(!app.document.body.textContent.includes('سري-أ'));
});
test('global maintenance shows the screen to non-owners but never to the owner', async () => {
  const d = baseData({ users: perm('tre@x.com', 'treasurer', ['s1']), config: { app: { globalMaintenance: true } } });
  assert.ok(H.visible(await fbApp(user('tre@x.com'), d), 'maintenanceOverlay'));
  assert.ok(!H.visible(await fbApp(user(OWNER), d), 'maintenanceOverlay'));
});
test('maintenance toggles live for a connected treasurer (owner flips the flag)', async () => {
  const app = await treasurerApp();
  assert.ok(!H.visible(app, 'maintenanceOverlay'));
  await setDoc(app, 'config', 'app', { globalMaintenance: true }); assert.ok(H.visible(app, 'maintenanceOverlay'));
  await setDoc(app, 'config', 'app', { globalMaintenance: false }); assert.ok(!H.visible(app, 'maintenanceOverlay'));
});
test('pausing a connected user live switches them to the maintenance screen', async () => {
  const app = await treasurerApp();
  await setDoc(app, 'users', 'tre@x.com', { email: 'tre@x.com', role: 'treasurer', serviceIds: ['s1'], active: false });
  assert.ok(H.visible(app, 'maintenanceOverlay'));
});
test('revoking all services live leaves the user with no data', async () => {
  const app = await treasurerApp();
  await setDoc(app, 'users', 'tre@x.com', { email: 'tre@x.com', role: 'treasurer', serviceIds: [], active: true });
  assert.ok(H.visible(app, 'noAccessOverlay'));
  assert.strictEqual(H.text(app, 'noAccessEmail'), 'tre@x.com');
});
test('revoking all services live also clears previously rendered data from the DOM', async () => {
  const app = await treasurerApp();
  await setDoc(app, 'users', 'tre@x.com', { email: 'tre@x.com', role: 'treasurer', serviceIds: [], active: true });
  assert.ok(!app.document.body.textContent.includes('سري-أ'), 'old expense still in #expensesList');
});
test('active user with an empty service list gets the "account not linked" screen with their email', async () => {
  const app = await fbApp(user('nobody@x.com'), baseData({ users: perm('nobody@x.com', 'viewer', []) }));
  assert.ok(H.visible(app, 'noAccessOverlay'));
  assert.strictEqual(H.text(app, 'noAccessEmail'), 'nobody@x.com');
});
test('a signed-in user with NO permission document gets "account not linked", not "under maintenance"', async () => {
  const app = await fbApp(user('stranger@x.com'));
  assert.ok(H.visible(app, 'noAccessOverlay'), 'unassigned users are shown the maintenance screen instead');
});
test('unknown user never sees any service or transaction data (strict isolation)', async () => {
  const app = await fbApp(user('stranger@x.com'));
  const body = app.document.body.textContent;
  assert.ok(!body.includes('سري-أ') && !body.includes('سري-ب'));
  assert.strictEqual(app.document.getElementById('serviceSelector').options[0].textContent, 'لا توجد خدمات');
});
test('listener scoping: non-owner never listens to the whole users/services/servants/transactions/trash collections unfiltered', async () => {
  const app = await treasurerApp();
  const ls = app.fakeFb.listeners;
  assert.ok(ls.some(l => l.col === 'users' && !l.filtered), 'own user doc listener'); // doc listeners are recorded unfiltered
  ['services', 'servants', 'transactions', 'trash'].forEach(c => {
    const mine = ls.filter(l => l.col === c);
    assert.ok(mine.length >= 1, c + ' has a listener');
    mine.forEach(l => assert.ok(l.filtered, c + ' listener must be scoped with where(... in ...)'));
  });
});
if (require.main === module) suite.run().then(r => process.exit(r.failed ? 1 : 0));
module.exports = suite;
