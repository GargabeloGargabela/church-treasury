// UI tests: the REAL index.html in local (no-Firebase) mode => acts as Owner.
const assert = require('assert');
const { createSuite } = require('./helpers/runner');
const H = require('./helpers/harness');

const suite = createSuite('UI (local / owner mode) — real index.html in jsdom');
const { test, known } = suite;

const NOW = new Date();
const CUR_M = NOW.getMonth() + 1, CUR_Y = NOW.getFullYear();
const pad = n => String(n).padStart(2, '0');
const TODAY = `${CUR_Y}-${pad(CUR_M)}-${pad(NOW.getDate())}`;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

async function appWithService(extra = {}) {
  const app = await H.loadApp(extra);
  H.addService(app, { name: 'ابتدائي', fee: 50 });
  return app;
}
async function appWithServants(names = ['مينا', 'سارة']) {
  const app = await appWithService();
  names.forEach(n => H.addServant(app, n));
  return app;
}
function payDue(app, servantId, o = {}) {
  H.setVal(app, 'dueMonth', o.month || CUR_M);
  H.setVal(app, 'dueYear', o.year || CUR_Y);
  H.setVal(app, 'dueServantId', servantId);
  H.setVal(app, 'dueAmount', o.amount || 50);
  H.setVal(app, 'dueDate', o.date || TODAY);
  H.setVal(app, 'dueNotes', o.notes || '');
  H.submit(app, 'formDue');
}
function addExpense(app, o = {}) {
  H.setVal(app, 'expCategory', o.category || 'هدايا ومسابقات');
  H.setVal(app, 'expTitle', o.title || 'جوائز');
  H.setVal(app, 'expAmount', o.amount || 30);
  H.setVal(app, 'expDate', o.date || TODAY);
  H.setVal(app, 'expNotes', o.notes || '');
  H.submit(app, 'formExpense');
}
function addDonation(app, o = {}) {
  const type = o.type || 'other';
  const radio = app.document.querySelector(`input[name="donorType"][value="${type}"]`);
  radio.checked = true; radio.dispatchEvent(new app.window.Event('change', { bubbles: true }));
  if (type === 'servant') H.setVal(app, 'donServantId', o.servantId);
  else H.setVal(app, 'donCustomName', o.name === undefined ? 'فاعل خير' : o.name);
  H.setVal(app, 'donAmount', o.amount || 100);
  H.setVal(app, 'donDate', o.date || TODAY);
  H.setVal(app, 'donCategory', o.category || 'تبرع عام للخدمة');
  H.setVal(app, 'donNotes', o.notes || '');
  H.submit(app, 'formDonation');
}
function addBudget(app, o = {}) {
  H.setVal(app, 'budgetMonth', o.month || CUR_M);
  H.setVal(app, 'budgetYear', o.year || CUR_Y);
  H.setVal(app, 'budgetAmount', o.amount || 1000);
  H.setVal(app, 'budgetDate', o.date || TODAY);
  H.setVal(app, 'budgetNotes', o.notes || '');
  H.submit(app, 'formBudget');
}
const tabVisible = (app, name) => !app.document.getElementById(`tab-${name}`).classList.contains('hidden');
const txs = app => H.savedState(app).transactions;
function confirmYes(app) { H.click(app, '#confirmOk'); }

// =============== Bootstrap / clean start ===============
test('boots with no JS errors and shows the clean-start empty state (zero demo data)', async () => {
  const app = await H.loadApp();
  assert.deepStrictEqual(app.errors.map(e => e.message), []);
  assert.ok(H.visible(app, 'emptyServicesState'));
  assert.ok(!H.visible(app, 'serviceBanner'));
  assert.strictEqual(H.text(app, 'modeBadge'), 'وضع محلي');
  assert.ok(!H.visible(app, 'authOverlay') && !H.visible(app, 'maintenanceOverlay') && !H.visible(app, 'noAccessOverlay'));
});
test('owner-only controls are visible in local mode; viewer notice is hidden', async () => {
  const app = await appWithService();
  app.document.querySelectorAll('.owner-only').forEach(el => assert.ok(!el.classList.contains('hidden')));
  assert.ok(!H.visible(app, 'viewerNotice'));
});
test('dashboard is the default tab and tab switching works from side + mobile nav + quick buttons', async () => {
  const app = await appWithService();
  assert.ok(tabVisible(app, 'dashboard'));
  for (const t of ['dues', 'donations', 'expenses', 'servants', 'ledger', 'dashboard']) {
    H.click(app, `.side-btn[data-tab="${t}"]`);
    assert.ok(tabVisible(app, t), 'side ' + t);
    assert.strictEqual(app.document.querySelectorAll('.tab-panel:not(.hidden)').length, 1);
  }
  H.click(app, '.mob-nav-btn[data-tab="expenses"]');
  assert.ok(tabVisible(app, 'expenses'));
  H.click(app, '[data-quick-tab="donations"]');
  assert.ok(tabVisible(app, 'donations'));
});
test('persists to localStorage and survives a reload (state restored)', async () => {
  const a = await appWithServants(['مينا']);
  const saved = a.window.localStorage.getItem(H.STORAGE_KEY);
  const b = await H.loadApp({ localStorage: { [H.STORAGE_KEY]: saved } });
  assert.strictEqual(H.text(b, 'activeServiceTitle'), 'ابتدائي');
  assert.ok(!H.visible(b, 'emptyServicesState'));
  assert.strictEqual(H.text(b, 'servantsCount'), '1');
});
test('corrupted / foreign localStorage falls back to a clean state without crashing', async () => {
  for (const bad of ['{not json', '123', '{"services":"x"}', 'null']) {
    const app = await H.loadApp({ localStorage: { [H.STORAGE_KEY]: bad } });
    assert.deepStrictEqual(app.errors.map(e => e.message), [], bad);
    assert.ok(H.visible(app, 'emptyServicesState'), bad);
  }
});

// =============== Services management ===============
test('add service: stored with fee/colors, becomes active, banner + theme applied', async () => {
  const app = await H.loadApp();
  H.addService(app, { name: 'إعدادي', fee: 75, c1: '#0f766e', c2: '#ff0000' });
  const s = H.savedState(app);
  assert.strictEqual(s.services.length, 1);
  assert.strictEqual(s.services[0].defaultFee, 75);
  assert.strictEqual(s.services[0].accentColor, '#ff0000');
  assert.strictEqual(s.activeServiceId, s.services[0].id);
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'إعدادي');
  assert.ok(H.text(app, 'activeServiceFeeBadge').includes('75'));
  assert.ok(H.visible(app, 'serviceBanner'));
  assert.ok(!H.visible(app, 'emptyServicesState'));
  const root = app.document.documentElement.style;
  assert.strictEqual(root.getPropertyValue('--srv-accent'), '#ff0000');
  assert.strictEqual(root.getPropertyValue('--srv-primary-dark'), '#00645c'); // #0f766e darkened by 18
});
test('add service: blank name is ignored; invalid fee falls back to 50', async () => {
  const app = await H.loadApp();
  H.click(app, '#btnManageServicesSide');
  H.setVal(app, 'newServiceName', '   '); H.setVal(app, 'newServiceFee', 10); H.submit(app, 'formAddService');
  assert.strictEqual(H.savedState(app), null);
  H.setVal(app, 'newServiceName', 'خدمة'); H.setVal(app, 'newServiceFee', ''); H.submit(app, 'formAddService');
  assert.strictEqual(H.savedState(app).services[0].defaultFee, 50);
});
test('edit service updates name/fee/colors in place (no duplicate)', async () => {
  const app = await appWithService();
  const id = H.savedState(app).services[0].id;
  H.click(app, '#btnManageServicesSide');
  H.click(app, `[data-edit-service="${id}"]`);
  assert.strictEqual(app.document.getElementById('newServiceName').value, 'ابتدائي');
  assert.ok(!app.document.getElementById('btnCancelEditService').classList.contains('hidden'));
  H.setVal(app, 'newServiceName', 'ابتدائي (معدّل)'); H.setVal(app, 'newServiceFee', 60);
  H.submit(app, 'formAddService');
  const s = H.savedState(app);
  assert.strictEqual(s.services.length, 1);
  assert.strictEqual(s.services[0].name, 'ابتدائي (معدّل)');
  assert.strictEqual(s.services[0].defaultFee, 60);
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'ابتدائي (معدّل)');
});
test('cancel edit resets the form back to "add" mode', async () => {
  const app = await appWithService();
  const id = H.savedState(app).services[0].id;
  H.click(app, '#btnManageServicesSide'); H.click(app, `[data-edit-service="${id}"]`);
  H.click(app, '#btnCancelEditService');
  assert.strictEqual(app.document.getElementById('editServiceId').value, '');
  assert.strictEqual(app.document.getElementById('newServiceName').value, '');
  assert.strictEqual(H.text(app, 'serviceFormTitle'), 'إضافة خدمة جديدة');
});
test('multiple services: selector lists them, switching changes the active service and isolates data', async () => {
  const app = await appWithServants(['مينا']);
  H.addService(app, { name: 'ثانوي', fee: 80 });
  const sel = app.document.getElementById('serviceSelector');
  assert.strictEqual(sel.options.length, 2);
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'ثانوي');
  assert.strictEqual(H.text(app, 'servantsCount'), '0'); // new service has no servants
  const firstId = H.savedState(app).services[0].id;
  H.setVal(app, 'serviceSelector', firstId);
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'ابتدائي');
  assert.strictEqual(H.text(app, 'servantsCount'), '1');
  assert.strictEqual(app.document.getElementById('dueAmount').value, '50'); // default fee refreshed
});
test('"use service" button in the services modal switches active service', async () => {
  const app = await appWithService();
  H.addService(app, { name: 'ثانوي', fee: 80 });
  const firstId = H.savedState(app).services[0].id;
  H.click(app, '#btnManageServicesSide'); H.click(app, `[data-use-service="${firstId}"]`);
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'ابتدائي');
  assert.ok(!H.visible(app, 'modalServices'));
});
test('delete service requires confirmation; cancel keeps it; confirm removes and falls back to another / empty state', async () => {
  const app = await appWithService();
  const id = H.savedState(app).services[0].id;
  H.click(app, '#btnManageServicesSide'); H.click(app, `[data-del-service="${id}"]`);
  assert.ok(H.visible(app, 'modalConfirm'));
  H.click(app, '#confirmCancel');
  assert.strictEqual(H.savedState(app).services.length, 1);
  H.click(app, '#btnManageServicesSide'); H.click(app, `[data-del-service="${id}"]`); confirmYes(app);
  assert.strictEqual(H.savedState(app).services.length, 0);
  assert.ok(H.visible(app, 'emptyServicesState'));
});
test('deleting a service also removes its servants and transactions (no orphans left behind)', async () => {
  const app = await appWithServants(['مينا']);
  addExpense(app);
  const id = H.savedState(app).services[0].id;
  H.click(app, '#btnManageServicesSide'); H.click(app, `[data-del-service="${id}"]`); confirmYes(app);
  const s = H.savedState(app);
  assert.strictEqual(s.servants.length + s.transactions.length, 0, 'orphaned servants/transactions remain');
});

// =============== Servants ===============
test('add servant: stored, listed, counted, cleared form, appears in dues + donation dropdowns', async () => {
  const app = await appWithService();
  H.addServant(app, 'مينا جرجس', { phone: '0100', role: 'فصل رابعة' });
  const srv = H.savedState(app).servants[0];
  assert.deepStrictEqual([srv.name, srv.phone, srv.role, srv.active], ['مينا جرجس', '0100', 'فصل رابعة', true]);
  assert.strictEqual(H.text(app, 'servantsCount'), '1');
  assert.strictEqual(app.document.getElementById('srvName').value, '');
  assert.strictEqual(app.document.getElementById('dueServantId').options.length, 1);
  assert.strictEqual(app.document.getElementById('donServantId').options.length, 1);
  assert.ok(H.text(app, 'servantsList').includes('فصل رابعة'));
});
test('servant name is required (blank ignored)', async () => {
  const app = await appWithService();
  H.addServant(app, '   ');
  assert.strictEqual(H.savedState(app).servants.length, 0);
});
test('servant search filters by name and role', async () => {
  const app = await appWithServants(['مينا', 'سارة']);
  H.setVal(app, 'srvSearch', 'سار');
  assert.strictEqual(app.document.querySelectorAll('#servantsList > div').length, 1);
  H.setVal(app, 'srvSearch', 'xyz');
  assert.ok(H.text(app, 'servantsList').includes('لا يوجد خدام'));
  H.setVal(app, 'srvSearch', '');
  assert.strictEqual(app.document.querySelectorAll('#servantsList > div').length, 2);
});
test('edit servant: updates fields and propagates the new name to existing transactions', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid);
  H.click(app, `[data-edit-servant="${sid}"]`);
  assert.ok(H.visible(app, 'modalEditServant'));
  H.setVal(app, 'editSrvName', 'مينا جورج'); H.setVal(app, 'editSrvPhone', '0111'); H.setVal(app, 'editSrvRole', 'مدرس');
  H.submit(app, 'formEditServant');
  const s = H.savedState(app);
  assert.strictEqual(s.servants[0].name, 'مينا جورج');
  assert.strictEqual(s.transactions[0].servantName, 'مينا جورج');
  assert.ok(!H.visible(app, 'modalEditServant'));
});
test('deactivating a servant removes them from dues dropdown and this-month checklist but keeps history', async () => {
  const app = await appWithServants(['مينا', 'سارة']);
  const [m, s2] = H.savedState(app).servants;
  payDue(app, m.id);
  H.click(app, `[data-edit-servant="${m.id}"]`);
  H.setVal(app, 'editSrvActive', 'false'); H.submit(app, 'formEditServant');
  assert.strictEqual(app.document.getElementById('dueServantId').options.length, 1);
  assert.strictEqual(app.document.querySelectorAll('#dashServantsChecklist > div').length, 1);
  assert.strictEqual(txs(app).length, 1);
  assert.ok(H.text(app, 'servantsList').includes('غير نشط'));
  assert.ok(H.text(app, 'duesMatrixTable').includes('موقوف'));
  assert.ok(s2);
});
test('delete servant asks confirmation, then removes only that servant', async () => {
  const app = await appWithServants(['مينا', 'سارة']);
  const sid = H.savedState(app).servants[0].id;
  H.click(app, `[data-del-servant="${sid}"]`); assert.ok(H.visible(app, 'modalConfirm'));
  confirmYes(app);
  const s = H.savedState(app);
  assert.deepStrictEqual(s.servants.map(x => x.name), ['سارة']);
});
test('servants list shows each servant total paid (dues + donations)', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid, { amount: 50 });
  addDonation(app, { type: 'servant', servantId: sid, amount: 25 });
  assert.ok(H.text(app, 'servantsList').includes('75 ج.م'));
});

// =============== Dues ===============
test('pay due: creates a due tx with audit fields and updates KPIs + checklist + matrix', async () => {
  const app = await appWithServants(['مينا', 'سارة']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid, { amount: 50, notes: 'نقدي' });
  const t = txs(app)[0];
  assert.deepStrictEqual([t.type, t.amount, t.month, t.year, t.servantName, t.notes], ['due', 50, CUR_M, CUR_Y, 'مينا', 'نقدي']);
  assert.ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(t.createdAt));
  assert.strictEqual(t.updatedAt, null);
  assert.strictEqual(t.createdBy, 'ggargabela@gmail.com');
  assert.strictEqual(H.text(app, 'kpiDues'), '50 ج.م');
  assert.strictEqual(H.text(app, 'kpiBalance'), '50 ج.م');
  assert.strictEqual(H.text(app, 'kpiDuesCount'), '1 عملية');
  assert.strictEqual(H.text(app, 'dashPaidRatio'), '1 / 2 مدفوع');
  assert.ok(H.text(app, 'dashServantsChecklist').includes('مدفوع ✓'));
  assert.ok(H.text(app, 'duesMatrixTable').includes('50'));
  assert.strictEqual(app.document.getElementById('dueNotes').value, '');
});
test('pay due without servants shows a toast and creates nothing', async () => {
  const app = await appWithService();
  H.submit(app, 'formDue');
  assert.strictEqual(txs(app).length, 0);
  assert.ok(H.text(app, 'toast').includes('أضف خادماً'));
});
test('dues dropdown marks paid servants "(مدفوع ✓)" for the chosen month only', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid);
  H.setVal(app, 'dueMonth', CUR_M);
  assert.ok(app.document.getElementById('dueServantId').options[0].textContent.includes('مدفوع'));
  H.setVal(app, 'dueMonth', CUR_M === 1 ? 2 : 1);
  assert.ok(!app.document.getElementById('dueServantId').options[0].textContent.includes('مدفوع'));
});
test('duplicate month hint is shown when the servant already paid that month', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid, { amount: 50, date: TODAY });
  H.setVal(app, 'dueServantId', sid);
  const hint = app.document.getElementById('dueStatusHint');
  assert.ok(!hint.classList.contains('hidden'));
  assert.ok(hint.textContent.includes(MONTHS[CUR_M - 1]) && hint.textContent.includes('50'));
});
test('paying the same servant for the same month twice is rejected (no double counting)', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid); payDue(app, sid);
  assert.strictEqual(txs(app).filter(t => t.type === 'due').length, 1, 'duplicate due was saved and doubles the balance');
});
test('matrix: empty cell + button pre-fills the form for that servant/month/year', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  const target = CUR_M === 3 ? 4 : 3;
  H.click(app, `[data-cell-pay="${sid}"][data-cell-month="${target}"]`);
  assert.strictEqual(app.document.getElementById('dueServantId').value, sid);
  assert.strictEqual(app.document.getElementById('dueMonth').value, String(target));
});
test('matrix year selector changes the displayed year and totals per servant', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid, { amount: 50 });
  payDue(app, sid, { amount: 70, month: 1, year: CUR_Y - 1, date: `${CUR_Y - 1}-01-05` });
  assert.ok(H.text(app, 'duesMatrixTable').includes('50 ج.م'));
  H.setVal(app, 'matrixYearSelect', CUR_Y - 1);
  assert.ok(H.text(app, 'duesMatrixTable').includes('70 ج.م'));
});
test('dashboard quick-pay button jumps to dues tab with that servant selected', async () => {
  const app = await appWithServants(['مينا', 'سارة']);
  const sid = H.savedState(app).servants[1].id;
  H.click(app, `[data-quick-pay="${sid}"]`);
  assert.ok(tabVisible(app, 'dues'));
  assert.strictEqual(app.document.getElementById('dueServantId').value, sid);
});

// =============== Church budget ===============
test('record church budget: counted in balance + KPI subtitle, shown as ميزانية كنيسة', async () => {
  const app = await appWithService();
  addBudget(app, { amount: 1000, notes: 'دفعة' });
  const t = txs(app)[0];
  assert.deepStrictEqual([t.type, t.amount, t.category], ['budget', 1000, 'ميزانية الكنيسة']);
  assert.strictEqual(H.text(app, 'kpiBalance'), '1,000 ج.م');
  assert.ok(H.text(app, 'kpiBudgetSub').includes('1,000'));
  H.click(app, '.side-btn[data-tab="ledger"]');
  assert.ok(H.text(app, 'ledgerTableBody').includes('ميزانية كنيسة'));
});

// =============== Donations ===============
test('donation from outside donor; blank name defaults to "متبرع عام"', async () => {
  const app = await appWithService();
  addDonation(app, { name: 'فاعل خير', amount: 200 });
  addDonation(app, { name: '', amount: 10 });
  const d = txs(app).filter(t => t.type === 'donation');
  assert.deepStrictEqual(d.map(x => x.servantName), ['فاعل خير', 'متبرع عام']);
  assert.strictEqual(d[0].servantId, null);
  assert.strictEqual(H.text(app, 'kpiDonations'), '210 ج.م');
  assert.ok(H.text(app, 'donationsTotalBadge').includes('210'));
});
test('donation from a servant links servantId; donor-type radios toggle the right input', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  const other = app.document.querySelector('input[name="donorType"][value="other"]');
  other.checked = true; other.dispatchEvent(new app.window.Event('change', { bubbles: true }));
  assert.ok(H.visible(app, 'donorCustomWrap') && !H.visible(app, 'donorServantWrap'));
  addDonation(app, { type: 'servant', servantId: sid, amount: 40, category: 'دعم رحلة / مؤتمر' });
  const t = txs(app)[0];
  assert.deepStrictEqual([t.servantId, t.servantName, t.category], [sid, 'مينا', 'دعم رحلة / مؤتمر']);
});
test('donations list renders newest first with edit/delete buttons for owner', async () => {
  const app = await appWithService();
  addDonation(app, { name: 'أ', amount: 1, date: '2026-01-01' });
  addDonation(app, { name: 'ب', amount: 2, date: '2026-02-01' });
  const rows = [...app.document.querySelectorAll('#donationsList > div')];
  assert.strictEqual(rows.length, 2);
  assert.ok(rows[0].textContent.includes('ب'));
  assert.ok(rows[0].querySelector('[data-edit-tx]') && rows[0].querySelector('[data-del-tx]'));
});

// =============== Expenses ===============
test('expense: reduces balance, shows category summary + chip totals', async () => {
  const app = await appWithService();
  addBudget(app, { amount: 500 });
  addExpense(app, { category: 'ضيافة ومأكولات', title: 'عصير', amount: 120 });
  addExpense(app, { category: 'ضيافة ومأكولات', title: 'كيك', amount: 80 });
  addExpense(app, { category: 'مواصلات وانتقالات', title: 'ميكروباص', amount: 50 });
  assert.strictEqual(H.text(app, 'kpiBalance'), '250 ج.م');
  assert.strictEqual(H.text(app, 'kpiExpenses'), '250 ج.م');
  assert.strictEqual(H.text(app, 'kpiExpensesCount'), '3 عملية');
  const summary = H.text(app, 'expensesCategorySummary');
  assert.ok(summary.includes('ضيافة ومأكولات: 200 ج.م') && summary.includes('مواصلات وانتقالات: 50 ج.م'));
  assert.ok(H.text(app, 'expensesTotalBadge').includes('250'));
});
test('negative balance is allowed and displayed (spent more than available)', async () => {
  const app = await appWithService();
  addExpense(app, { amount: 90 });
  assert.strictEqual(H.text(app, 'kpiBalance'), '-90 ج.م');
});
test('dashboard cash-flow chart gets 6 monthly buckets and the expense doughnut gets categories', async () => {
  const app = await appWithService();
  addBudget(app, { amount: 300 }); addExpense(app, { amount: 100, category: 'صيانة وتجهيزات' });
  const bar = [...app.charts].reverse().find(c => c.config.type === 'bar');
  const dn = [...app.charts].reverse().find(c => c.config.type === 'doughnut');
  assert.strictEqual(bar.config.data.labels.length, 6);
  assert.strictEqual(bar.config.data.datasets[0].data[5], 300);  // current month income
  assert.strictEqual(bar.config.data.datasets[1].data[5], 100);  // current month expense
  assert.strictEqual(JSON.stringify(dn.config.data.labels), JSON.stringify(['صيانة وتجهيزات']));
  assert.ok(app.charts.some(c => c.destroyed), 'old charts are destroyed on re-render (no canvas leak)');
});

// =============== Ledger / filters ===============
function seedLedger(app) {
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid, { amount: 50, date: '2026-03-10', month: 3, year: 2026 });
  addBudget(app, { amount: 1000, date: '2026-03-12', month: 3, year: 2026 });
  addDonation(app, { name: 'فاعل خير', amount: 200, date: '2026-04-01' });
  addExpense(app, { title: 'جوائز', amount: 300, date: '2026-04-02', notes: 'للأطفال' });
}
const ledgerRows = app => app.document.querySelectorAll('#ledgerTableBody tr');
test('ledger lists everything newest first and the summary bar totals match', async () => {
  const app = await appWithServants(['مينا']); seedLedger(app);
  H.click(app, '.side-btn[data-tab="ledger"]');
  assert.strictEqual(ledgerRows(app).length, 4);
  assert.ok(ledgerRows(app)[0].textContent.includes('2026-04-02'));
  const bar = H.text(app, 'ledgerSummaryBar');
  assert.ok(bar.includes('عدد الحركات: 4') && bar.includes('الداخل: 1,250 ج.م') && bar.includes('المصروف: 300 ج.م') && bar.includes('الصافي: 950 ج.م'));
});
test('ledger filters: type, date range, free-text search (name/notes/category) and reset', async () => {
  const app = await appWithServants(['مينا']); seedLedger(app);
  H.setVal(app, 'filterType', 'expense'); assert.strictEqual(ledgerRows(app).length, 1);
  H.setVal(app, 'filterType', 'all');
  H.setVal(app, 'filterFrom', '2026-04-01'); assert.strictEqual(ledgerRows(app).length, 2);
  H.setVal(app, 'filterTo', '2026-04-01'); assert.strictEqual(ledgerRows(app).length, 1);
  H.setVal(app, 'filterFrom', ''); H.setVal(app, 'filterTo', '');
  H.setVal(app, 'filterQuery', 'للأطفال'); assert.strictEqual(ledgerRows(app).length, 1);
  H.setVal(app, 'filterQuery', 'مينا'); assert.strictEqual(ledgerRows(app).length, 1);
  H.setVal(app, 'filterQuery', 'zzz'); assert.ok(H.text(app, 'ledgerTableBody').includes('لا توجد معاملات'));
  H.click(app, '#btnResetFilters'); assert.strictEqual(ledgerRows(app).length, 4);
});
test('ledger shows audit trail: created-by, and edited-at after an edit', async () => {
  const app = await appWithService(); addExpense(app, { title: 'x', amount: 10 });
  assert.ok(H.text(app, 'ledgerTableBody').includes('ggargabela@gmail.com'));
  const id = txs(app)[0].id;
  H.click(app, `[data-edit-tx="${id}"]`); H.setVal(app, 'editTxAmount', 15); H.submit(app, 'formEditTx');
  assert.ok(H.text(app, 'ledgerTableBody').includes('عُدّل'));
});

// =============== Edit / delete / trash ===============
test('edit expense: amount, title, category updated; updatedAt/By stamped; balance recalculated', async () => {
  const app = await appWithService(); addExpense(app, { amount: 100, title: 'قديم' });
  const id = txs(app)[0].id;
  H.click(app, `[data-edit-tx="${id}"]`);
  assert.ok(H.visible(app, 'modalEditTx'));
  assert.ok(H.text(app, 'editTxModalTitle').includes('مصروف'));
  H.setVal(app, 'editTxAmount', 40); H.setVal(app, 'editTxTitle', 'جديد'); H.setVal(app, 'editTxCategory', 'أخرى'); H.setVal(app, 'editTxNotes', 'ملاحظة');
  H.submit(app, 'formEditTx');
  const t = txs(app)[0];
  assert.deepStrictEqual([t.amount, t.title, t.category, t.notes, t.updatedBy], [40, 'جديد', 'أخرى', 'ملاحظة', 'ggargabela@gmail.com']);
  assert.ok(t.updatedAt);
  assert.strictEqual(H.text(app, 'kpiBalance'), '-40 ج.م');
  assert.ok(!H.visible(app, 'modalEditTx'));
});
test('edit due: can reassign servant/month/year; matrix follows', async () => {
  const app = await appWithServants(['مينا', 'سارة']);
  const [a, b] = H.savedState(app).servants;
  payDue(app, a.id, { amount: 50 });
  H.click(app, `[data-edit-tx="${txs(app)[0].id}"]`);
  H.setVal(app, 'editTxServantId', b.id); H.setVal(app, 'editTxMonth', 1); H.setVal(app, 'editTxYear', CUR_Y);
  H.submit(app, 'formEditTx');
  const t = txs(app)[0];
  assert.deepStrictEqual([t.servantId, t.servantName, t.month], [b.id, 'سارة', 1]);
});
test('edit donation: switch from servant to outside donor clears servantId', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  addDonation(app, { type: 'servant', servantId: sid, amount: 30 });
  H.click(app, `[data-edit-tx="${txs(app)[0].id}"]`);
  const other = app.document.querySelector('input[name="editDonorType"][value="other"]');
  other.checked = true; other.dispatchEvent(new app.window.Event('change', { bubbles: true }));
  H.setVal(app, 'editTxCustomName', 'عائلة س');
  H.submit(app, 'formEditTx');
  const t = txs(app)[0];
  assert.deepStrictEqual([t.servantId, t.servantName], [null, 'عائلة س']);
});
test('edit church budget keeps type budget and updates month/year', async () => {
  const app = await appWithService(); addBudget(app, { amount: 500 });
  H.click(app, `[data-edit-tx="${txs(app)[0].id}"]`);
  H.setVal(app, 'editTxMonth', 2); H.setVal(app, 'editTxYear', 2025); H.setVal(app, 'editTxAmount', 600);
  H.submit(app, 'formEditTx');
  const t = txs(app)[0];
  assert.deepStrictEqual([t.type, t.month, t.year, t.amount], ['budget', 2, 2025, 600]);
});
test('delete moves tx to trash (not lost) after confirmation; cancel does nothing', async () => {
  const app = await appWithService(); addExpense(app, { amount: 60 });
  const id = txs(app)[0].id;
  H.click(app, `[data-del-tx="${id}"]`); H.click(app, '#confirmCancel');
  assert.strictEqual(txs(app).length, 1);
  H.click(app, `[data-del-tx="${id}"]`); confirmYes(app);
  const s = H.savedState(app);
  assert.strictEqual(s.transactions.length, 0);
  assert.strictEqual(s.trash.length, 1);
  assert.strictEqual(s.trash[0].deletedBy, 'ggargabela@gmail.com');
  assert.ok(s.trash[0].deletedAt);
  assert.strictEqual(H.text(app, 'kpiBalance'), '0 ج.م');
});
test('trash needs 2-step confirmation; restore brings the tx back; purge deletes permanently', async () => {
  const app = await appWithService(); addExpense(app, { amount: 60, title: 'أ' }); addExpense(app, { amount: 70, title: 'ب' });
  txs(app).map(t => t.id).forEach(id => { H.click(app, `[data-del-tx="${id}"]`); confirmYes(app); });
  H.click(app, '#btnSettingsModal');
  assert.ok(app.document.getElementById('trashStep2Wrap').classList.contains('hidden'));
  H.click(app, '#btnStep1Trash');
  assert.ok(!app.document.getElementById('trashStep2Wrap').classList.contains('hidden'));
  assert.ok(!H.visible(app, 'modalTrash'));
  H.click(app, '#btnStep2Trash');
  assert.ok(H.visible(app, 'modalTrash') && !H.visible(app, 'modalSettings'));
  const items = app.document.querySelectorAll('#trashList > div'); assert.strictEqual(items.length, 2);
  H.click(app, '[data-restore-tx]');
  let s = H.savedState(app); assert.strictEqual(s.transactions.length, 1); assert.strictEqual(s.trash.length, 1);
  assert.strictEqual(s.transactions[0].deletedAt, undefined);
  H.click(app, '[data-purge-tx]');
  s = H.savedState(app); assert.strictEqual(s.trash.length, 0); assert.strictEqual(s.transactions.length, 1);
  assert.ok(H.text(app, 'trashList').includes('فارغ'));
});
test('trash only lists items of the active service', async () => {
  const app = await appWithService(); addExpense(app, { amount: 10 });
  H.click(app, `[data-del-tx="${txs(app)[0].id}"]`); confirmYes(app);
  H.addService(app, { name: 'ثانوي', fee: 10 });
  H.click(app, '#btnSettingsModal'); H.click(app, '#btnStep1Trash'); H.click(app, '#btnStep2Trash');
  assert.ok(H.text(app, 'trashList').includes('فارغ'));
});

// =============== Opening balance carry-over ===============
test('carry-over: non-positive balance shows a toast and changes nothing', async () => {
  const app = await appWithService();
  H.click(app, '#btnCarryoverBalance');
  assert.ok(H.text(app, 'toast').includes('غير موجب'));
  assert.ok(!H.visible(app, 'modalConfirm'));
});
test('carry-over: asks for confirmation (mentions wiping old transactions); cancel keeps everything', async () => {
  const app = await appWithService(); addBudget(app, { amount: 300 }); addExpense(app, { amount: 50 });
  H.click(app, '#btnCarryoverBalance');
  assert.ok(H.visible(app, 'modalConfirm') && H.text(app, 'confirmMessage').includes('250'));
  H.click(app, '#confirmCancel');
  assert.strictEqual(txs(app).length, 2);
});
test('carry-over: replaces the whole period by ONE opening tx equal to the old balance (no doubling)', async () => {
  const app = await appWithService(); addBudget(app, { amount: 300 }); addExpense(app, { amount: 50 });
  H.click(app, '#btnCarryoverBalance'); confirmYes(app);
  const t = txs(app);
  assert.strictEqual(t.length, 1);
  assert.deepStrictEqual([t[0].type, t[0].amount], ['opening', 250]);
  assert.strictEqual(H.text(app, 'kpiBalance'), '250 ج.م');
});
test('carry-over only touches the ACTIVE service (other service keeps all its transactions)', async () => {
  const app = await appWithService(); addBudget(app, { amount: 100 });
  H.addService(app, { name: 'ثانوي', fee: 1 }); addBudget(app, { amount: 70 });
  H.click(app, '#btnCarryoverBalance'); confirmYes(app);
  const s = H.savedState(app);
  assert.strictEqual(s.transactions.filter(t => t.serviceId === s.services[0].id).length, 1);
  assert.strictEqual(s.transactions.filter(t => t.serviceId === s.services[0].id)[0].amount, 100);
  assert.strictEqual(s.transactions.filter(t => t.serviceId === s.services[1].id)[0].type, 'opening');
});
test('carry-over of the current balance does not double the balance', async () => {
  const app = await appWithService(); addBudget(app, { amount: 300 });
  H.click(app, '#btnCarryoverBalance'); confirmYes(app);
  assert.strictEqual(H.text(app, 'kpiBalance'), '300 ج.م');
});

// =============== XSS / escaping ===============
test('user-supplied text is escaped everywhere it is rendered (servant, donor, expense, notes)', async () => {
  const evil = '<img src=x onerror="window.__pwned=1">';
  const app = await appWithService();
  H.addServant(app, evil, { role: evil });
  addDonation(app, { name: evil, notes: evil });
  addExpense(app, { title: evil, notes: evil, category: 'أخرى' });
  H.click(app, '.side-btn[data-tab="ledger"]');
  assert.strictEqual(app.window.__pwned, undefined);
  ['servantsList', 'donationsList', 'expensesList', 'ledgerTableBody', 'dashRecentTx', 'dashServantsChecklist'].forEach(id =>
    assert.strictEqual(app.document.getElementById(id).querySelector('img'), null, id));
});

// =============== Export / print / share / sheets / backup ===============
test('Excel export (service): RTL workbook with 3 sheets and correct summary numbers', async () => {
  const app = await appWithServants(['مينا']); seedLedger(app);
  H.click(app, '#btnExportExcel');
  assert.strictEqual(app.xlsxCalls.length, 1);
  const { wb, filename } = app.xlsxCalls[0];
  assert.ok(filename.endsWith('.xlsx') && filename.includes('ابتدائي'));
  assert.deepStrictEqual(wb.names, ['ملخص الخدمة', 'سجل المعاملات', 'شهريات الخدام']);
  assert.strictEqual(JSON.stringify(wb.Workbook.Views), JSON.stringify([{ RTL: true }]));
  const summary = Object.fromEntries(wb.sheets[0].__rows.slice(2).map(r => [r[0], r[1]]));
  assert.deepStrictEqual([summary['الشهريات'], summary['ميزانية الكنيسة'], summary['التبرعات'], summary['المصاريف'], summary['الرصيد الحالي']], [50, 1000, 200, 300, 950]);
  const txRows = wb.sheets[1].__rows;
  assert.strictEqual(txRows.length, 5);
  assert.ok(txRows.slice(1).some(r => r[6] === -300), 'expenses exported as negative');
});
test('Excel export matrix sheet: 12 month columns + yearly total per servant', async () => {
  const app = await appWithServants(['مينا']);
  const sid = H.savedState(app).servants[0].id;
  payDue(app, sid, { amount: 50, month: 1, year: CUR_Y }); payDue(app, sid, { amount: 60, month: 2, year: CUR_Y });
  H.click(app, '#btnExportExcel');
  const rows = app.xlsxCalls[0].wb.sheets[2].__rows;
  assert.strictEqual(rows[0].length, 14);
  assert.deepStrictEqual([rows[1][0], rows[1][1], rows[1][2], rows[1][13]], ['مينا', 50, 60, 110]);
});
test('Excel export filtered ledger respects active filters; "all services" exports overview', async () => {
  const app = await appWithServants(['مينا']); seedLedger(app);
  H.setVal(app, 'filterType', 'expense');
  H.click(app, '#btnExportFilteredExcel');
  assert.strictEqual(app.xlsxCalls[0].wb.names[0], 'السجل المفلتر');
  assert.strictEqual(app.xlsxCalls[0].wb.sheets[0].__rows.length, 2);
  H.click(app, '#btnExportAllExcel');
  assert.strictEqual(app.xlsxCalls[1].wb.names[0], 'ملخص الخدمات');
  assert.ok(app.xlsxCalls[1].filename.includes('كل_الخدمات'));
});
test('Excel export falls back to a CSV download when the XLSX library is unavailable', async () => {
  const app = await appWithServants(['مينا']); app.window.XLSX = undefined;
  H.click(app, '#btnExportExcel');
  assert.ok(app.window.__lastDownload.download.endsWith('.csv'));
});
test('Excel export with no service shows a toast and does nothing', async () => {
  const app = await H.loadApp();
  app.document.getElementById('btnExportExcel').dispatchEvent(new app.window.MouseEvent('click', { bubbles: true }));
  assert.strictEqual(app.xlsxCalls.length, 0);
});
test('print report: fills the A4 area with service name, totals, signatures and calls window.print', async () => {
  const app = await appWithServants(['مينا']); seedLedger(app);
  H.click(app, '#btnPrintReport');
  assert.strictEqual(app.printed.n, 1);
  const html = H.text(app, 'printReportArea');
  assert.ok(html.includes('ابتدائي') && html.includes('950 ج.م') && html.includes('توقيع أمين الصندوق') && html.includes('جوائز'));
});
test('WhatsApp share: opens wa.me with the summary and copies it to the clipboard', async () => {
  const app = await appWithServants(['مينا', 'سارة']);
  payDue(app, H.savedState(app).servants[0].id, { amount: 50 });
  H.click(app, '#btnWhatsappShare');
  assert.ok(app.opened[0][0].startsWith('https://wa.me/?text='));
  const msg = decodeURIComponent(app.opened[0][0].split('text=')[1]);
  assert.ok(msg.includes('ابتدائي') && msg.includes('(1/2)') && msg.includes('50 ج.م'));
  assert.strictEqual(app.window.__clip, msg);
  assert.ok(app.opened[0][2].includes('noopener'));
});
test('Google Sheets sync: without URL opens settings and does not call fetch', async () => {
  const app = await appWithService(); H.click(app, '#btnSyncSheets');
  assert.ok(H.visible(app, 'modalSettings'));
  assert.strictEqual(app.fetchCalls.length, 0);
});
test('Google Sheets sync: posts token + 3 sheets as text/plain JSON and stores config + last sync', async () => {
  const app = await appWithServants(['مينا']); seedLedger(app);
  H.click(app, '#btnSettingsModal');
  H.setVal(app, 'sheetsUrlInput', 'https://script.google.com/macros/s/ABC/exec'); H.setVal(app, 'sheetsTokenInput', 'church2026');
  H.click(app, '#btnSaveAndSyncSheets');
  await app.tick();
  assert.strictEqual(app.fetchCalls.length, 1);
  const [url, init] = app.fetchCalls[0];
  assert.strictEqual(url, 'https://script.google.com/macros/s/ABC/exec');
  assert.strictEqual(init.method, 'POST');
  assert.ok(init.headers['Content-Type'].startsWith('text/plain'));
  const body = JSON.parse(init.body);
  assert.strictEqual(body.token, 'church2026'); assert.strictEqual(body.serviceName, 'ابتدائي');
  assert.deepStrictEqual(Object.keys(body.sheets), ['summary', 'transactions', 'matrix']);
  const cfg = JSON.parse(app.window.localStorage.getItem('church_treasury_sheets_cfg_v1'));
  assert.strictEqual(cfg.url, url); assert.ok(cfg.lastSync);
  assert.ok(H.text(app, 'sheetsLastSyncLabel').includes('آخر مزامنة'));
});
test('Google Sheets sync: network failure shows an error toast and re-enables the button', async () => {
  const app = await appWithService({ fetchImpl: () => Promise.reject(new Error('offline')) });
  H.click(app, '#btnSettingsModal'); H.setVal(app, 'sheetsUrlInput', 'https://x.test/exec'); H.click(app, '#btnSaveAndSyncSheets');
  await app.tick();
  assert.ok(H.text(app, 'toast').includes('تعذر'));
  assert.strictEqual(app.document.getElementById('btnSyncSheets').disabled, false);
});
test('copy Apps Script button copies a script containing the secret-token check', async () => {
  const app = await appWithService(); H.click(app, '#btnCopyGasCode'); await app.tick();
  assert.ok(app.window.__clip.includes('doPost') && app.window.__clip.includes('SECRET_TOKEN'));
});
test('JSON backup downloads; restore replaces state; invalid file is rejected without data loss', async () => {
  const app = await appWithServants(['مينا']);
  H.click(app, '#btnBackupJson');
  assert.ok(app.window.__lastDownload.download.endsWith('.json'));
  const snapshot = app.window.localStorage.getItem(H.STORAGE_KEY);
  const inp = app.document.getElementById('inputRestoreJson');
  const feed = text => new Promise(res => {
    Object.defineProperty(inp, 'files', { value: [new app.window.File([text], 'b.json')], configurable: true });
    inp.dispatchEvent(new app.window.Event('change', { bubbles: true })); setTimeout(res, 30);
  });
  await feed('not json at all');
  assert.ok(H.text(app, 'toast').includes('غير صالح'));
  assert.strictEqual(app.window.localStorage.getItem(H.STORAGE_KEY), snapshot);
  await feed(JSON.stringify({ services: [{ id: 'x1', name: 'مستعاد', defaultFee: 5 }], servants: [], transactions: [], trash: [], users: [], activeServiceId: 'x1' }));
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'مستعاد');
});
test('sign-out button is hidden in local mode', async () => {
  const app = await appWithService();
  assert.ok(!H.visible(app, 'btnSignOut'));
});

// =============== Owner panel ===============
test('owner panel: add user (email lower-cased), edit, pause/resume, delete', async () => {
  const app = await appWithService();
  H.click(app, '#btnOwnerPanelSide');
  assert.ok(H.visible(app, 'modalOwnerPanel'));
  H.setVal(app, 'permEmail', 'Amina@Gmail.COM'); H.setVal(app, 'permName', 'أمينة'); H.setVal(app, 'permRole', 'viewer');
  H.submit(app, 'formAddUserPerm');
  let u = H.savedState(app).users[0];
  assert.deepStrictEqual([u.email, u.role, u.active, u.serviceIds.length], ['amina@gmail.com', 'viewer', true, 1]);
  H.click(app, '[data-edit-user-perm]');
  assert.strictEqual(app.document.getElementById('permEmail').value, 'amina@gmail.com');
  H.setVal(app, 'permEmail', 'amina2@gmail.com'); H.setVal(app, 'permRole', 'treasurer'); H.submit(app, 'formAddUserPerm');
  let users = H.savedState(app).users;
  assert.deepStrictEqual(users.map(x => [x.email, x.role]), [['amina2@gmail.com', 'treasurer']]);
  H.click(app, '[data-toggle-user-perm]');
  assert.strictEqual(H.savedState(app).users[0].active, false);
  assert.ok(H.text(app, 'usersPermList').includes('موقوف'));
  H.click(app, '[data-toggle-user-perm]');
  assert.strictEqual(H.savedState(app).users[0].active, true);
  H.click(app, '[data-del-user-perm]');
  assert.strictEqual(H.savedState(app).users.length, 0);
});
test('owner panel: user can be limited to specific services via checkboxes', async () => {
  const app = await appWithService(); H.addService(app, { name: 'ثانوي', fee: 1 });
  H.click(app, '#btnOwnerPanelSide');
  const boxes = app.document.querySelectorAll('input[name="permSrv"]'); assert.strictEqual(boxes.length, 2);
  boxes[1].checked = false;
  H.setVal(app, 'permEmail', 'a@b.com'); H.submit(app, 'formAddUserPerm');
  const u = H.savedState(app).users[0];
  assert.deepStrictEqual(u.serviceIds, [H.savedState(app).services[0].id]);
});
test('global maintenance toggle flips the flag and its button state', async () => {
  const app = await appWithService(); H.click(app, '#btnOwnerPanelSide');
  H.click(app, '#btnToggleGlobalMaint');
  assert.strictEqual(H.savedState(app).globalMaintenance, true);
  assert.ok(H.text(app, 'btnToggleGlobalMaint').includes('مفعّل'));
  assert.ok(!H.visible(app, 'maintenanceOverlay'), 'owner never sees the maintenance screen');
  H.click(app, '#btnToggleGlobalMaint'); assert.strictEqual(H.savedState(app).globalMaintenance, false);
});
test('format service wipes only the active service (confirmation required)', async () => {
  const app = await appWithServants(['مينا']); addExpense(app, { amount: 10 });
  H.addService(app, { name: 'ثانوي', fee: 1 }); H.addServant(app, 'سارة'); addExpense(app, { amount: 5 });
  H.click(app, '#btnOwnerPanelSide'); H.click(app, '#btnFormatActiveService');
  assert.ok(H.visible(app, 'modalConfirm') && H.text(app, 'confirmMessage').includes('ثانوي'));
  confirmYes(app);
  const s = H.savedState(app);
  assert.deepStrictEqual(s.servants.map(x => x.name), ['مينا']);
  assert.strictEqual(s.transactions.length, 1);
  assert.strictEqual(s.services.length, 2);
});
test('month lock toggle stores YYYY-MM, flips label and badge (owner bypasses the lock in local mode)', async () => {
  const app = await appWithService();
  const key = `${CUR_Y}-${pad(CUR_M)}`;
  H.click(app, '#btnToggleMonthLock');
  assert.deepStrictEqual(H.savedState(app).services[0].lockedMonths, [key]);
  assert.ok(!app.document.getElementById('activeMonthLockBadge').classList.contains('hidden'));
  assert.ok(H.text(app, 'btnToggleMonthLock').includes('فتح'));
  addExpense(app, { amount: 5 });
  assert.strictEqual(txs(app).length, 1, 'owner can still write into a locked month');
  H.click(app, '#btnToggleMonthLock');
  assert.deepStrictEqual(H.savedState(app).services[0].lockedMonths, []);
});
test('logo from a restored backup is rendered in header and banner', async () => {
  const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
  const app = await H.loadApp({ localStorage: { [H.STORAGE_KEY]: JSON.stringify({ activeServiceId: 'a', globalMaintenance: false, services: [{ id: 'a', name: 'خ', defaultFee: 1, logoDataUrl: dataUrl, primaryColor: '#123456', accentColor: '#abcdef' }], users: [], servants: [], transactions: [], trash: [] }) } });
  assert.ok(app.document.querySelector('#headerLogoWrap img'));
  assert.strictEqual(app.document.documentElement.style.getPropertyValue('--srv-primary'), '#123456');
});

// =============== Dashboard services grid ===============
test('"my services" grid shows every service balance and clicking selects it', async () => {
  const app = await appWithService(); addBudget(app, { amount: 100 });
  H.addService(app, { name: 'ثانوي', fee: 1 });
  const cards = app.document.querySelectorAll('#allServicesGrid [data-select-service]');
  assert.strictEqual(cards.length, 2);
  H.click(app, cards[0]);
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'ابتدائي');
  assert.ok(app.document.getElementById('allServicesGrid').textContent.includes('100 ج.م'));
});

if (require.main === module) suite.run().then(r => process.exit(r.failed ? 1 : 0));
module.exports = suite;
