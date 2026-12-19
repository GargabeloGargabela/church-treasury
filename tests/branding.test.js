// Treasurer can edit service name / fee / colors / logo (the "الخدمات واللوجو والألوان" screen) — and only that.
const assert = require('assert');
const { createSuite } = require('./helpers/runner');
const H = require('./helpers/harness');

const suite = createSuite('Service branding — treasurer edits colors & logo (UI + cloud writes + safety)');
const { test, known } = suite;

const OWNER = 'ggargabela@gmail.com';
const LOGO_OLD = 'data:image/png;base64,T0xE';
const ALLOWED_KEYS = ['name', 'defaultFee', 'logoDataUrl', 'primaryColor', 'accentColor'];

const baseData = (over = {}) => ({
  services: {
    s1: { id: 's1', name: 'ابتدائي', defaultFee: 50, primaryColor: '#0f766e', accentColor: '#f59e0b', logoDataUrl: LOGO_OLD, lockedMonths: ['2026-01'] },
    s2: { id: 's2', name: 'ثانوي', defaultFee: 80, primaryColor: '#111111', accentColor: '#222222', logoDataUrl: '', lockedMonths: [] }
  },
  servants: {}, transactions: {}, trash: {}, config: {},
  users: {
    'tre@x.com': { email: 'tre@x.com', role: 'treasurer', serviceIds: ['s1'], active: true },
    'view@x.com': { email: 'view@x.com', role: 'viewer', serviceIds: ['s1'], active: true }
  },
  ...over
});
const load = (email, data, extra = {}) => H.loadApp({ firebase: { user: { email }, data: data || baseData(), ...extra } });
const asTreasurer = (data, extra) => load('tre@x.com', data, extra);
const svcWrites = app => app.fakeFb.writes.filter(w => w.col === 'services');
const openModal = app => H.click(app, '#btnManageServicesSide');
const editS1 = app => { openModal(app); H.click(app, '[data-edit-service="s1"]'); };
const cssVar = (app, n) => app.document.documentElement.style.getPropertyValue(n);
const jsHidden = el => { for (let e = el; e && e.tagName !== 'BODY'; e = e.parentElement) { const c = [...e.classList]; if (c.includes('hidden') && !c.some(x => /^md:(flex|grid|block)/.test(x))) return true; } return false; };
const val = (app, id) => app.document.getElementById(id).value;

// jsdom has no canvas/image decoding: stub just enough for the real logo-resize code path to run.
function stubImaging(app, { w = 1000, h = 500 } = {}) {
  const seen = { canvas: null };
  app.window.Image = class { constructor() { this.width = w; this.height = h; } set src(v) { setTimeout(() => this.onload && this.onload(), 0); } };
  app.window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
  app.window.HTMLCanvasElement.prototype.toDataURL = function () { seen.canvas = { w: this.width, h: this.height }; return 'data:image/png;base64,TkVX'; };
  return seen;
}
async function pickLogo(app, name = 'logo.png', type = 'image/png') {
  const inp = app.document.getElementById('newServiceLogoInput');
  Object.defineProperty(inp, 'files', { value: [new app.window.File(['x'], name, { type })], configurable: true });
  inp.dispatchEvent(new app.window.Event('change', { bubbles: true }));
  await H.tick(app.window, 60);
}

// ============ Entry points ============
test('treasurer and owner see the "الخدمات واللوجو والألوان" button (desktop + mobile)', async () => {
  for (const email of ['tre@x.com', OWNER]) {
    const app = await load(email);
    ['btnManageServicesSide', 'btnManageServicesMob'].forEach(id => assert.ok(!jsHidden(app.document.getElementById(id)), `${email}: ${id} is hidden`));
  }
});
test('viewer has NO entry point to the branding screen (button container is hidden by role)', async () => {
  const app = await load('view@x.com');
  assert.ok(jsHidden(app.document.getElementById('btnManageServicesSide')));
  assert.ok(jsHidden(app.document.getElementById('btnManageServicesMob')));
});
test('treasurer can open the screen from both the side and the mobile buttons', async () => {
  const app = await asTreasurer();
  H.click(app, '#btnManageServicesSide'); assert.ok(H.visible(app, 'modalServices'));
  H.click(app, '#modalServices .close-modal'); assert.ok(!H.visible(app, 'modalServices'));
  H.click(app, '#btnManageServicesMob'); assert.ok(H.visible(app, 'modalServices'));
});

// ============ What the treasurer sees inside ============
test('treasurer: "add service" form is hidden, only the ASSIGNED service is listed, edit yes / delete no', async () => {
  const app = await asTreasurer(); openModal(app);
  assert.ok(!H.visible(app, 'formAddService'));
  const list = app.document.getElementById('servicesModalList');
  assert.ok(list.textContent.includes('ابتدائي') && !list.textContent.includes('ثانوي'));
  assert.strictEqual(list.querySelectorAll('[data-edit-service]').length, 1);
  assert.strictEqual(list.querySelectorAll('[data-del-service]').length, 0);
  assert.strictEqual(list.querySelectorAll('[data-use-service]').length, 1);
});
test('treasurer: clicking تعديل reveals the form prefilled with name, fee, both colors and the current logo preview', async () => {
  const app = await asTreasurer(); editS1(app);
  assert.ok(H.visible(app, 'formAddService'));
  assert.deepStrictEqual([val(app, 'newServiceName'), val(app, 'newServiceFee'), val(app, 'newServiceColor1'), val(app, 'newServiceColor2')], ['ابتدائي', '50', '#0f766e', '#f59e0b']);
  assert.ok(H.text(app, 'serviceFormTitle').includes('ابتدائي'));
  assert.strictEqual(H.text(app, 'btnSubmitServiceForm'), 'حفظ التعديلات');
  assert.ok(H.visible(app, 'newServiceLogoPreviewWrap'));
  assert.strictEqual(app.document.getElementById('newServiceLogoPreview').getAttribute('src'), LOGO_OLD);
});
test('logo input only accepts images', async () => {
  const app = await asTreasurer();
  assert.strictEqual(app.document.getElementById('newServiceLogoInput').getAttribute('accept'), 'image/*');
});

// ============ Changing colors ============
test('treasurer changes primary + accent colors: saved to Firestore, theme updates instantly, list dots update', async () => {
  const app = await asTreasurer(); editS1(app);
  H.setVal(app, 'newServiceColor1', '#1d4ed8'); H.setVal(app, 'newServiceColor2', '#dc2626'); H.submit(app, 'formAddService');
  const doc = app.fakeFb.store.services.s1;
  assert.deepStrictEqual([doc.primaryColor, doc.accentColor], ['#1d4ed8', '#dc2626']);
  assert.strictEqual(cssVar(app, '--srv-primary'), '#1d4ed8');
  assert.strictEqual(cssVar(app, '--srv-accent'), '#dc2626');
  assert.strictEqual(cssVar(app, '--srv-primary-dark'), '#0b3cc6'); // darkened by 18
  assert.ok(H.text(app, 'toast').includes('تم تعديل'));
  assert.ok(app.document.getElementById('servicesModalList').innerHTML.includes('#1d4ed8'));
});
test('only the 5 branding fields are written; lockedMonths, id and the OTHER service are untouched', async () => {
  const app = await asTreasurer(); editS1(app);
  H.setVal(app, 'newServiceColor1', '#1d4ed8'); H.submit(app, 'formAddService');
  const w = svcWrites(app); assert.strictEqual(w.length, 1); assert.strictEqual(w[0].id, 's1'); assert.ok(w[0].merge, 'must be a merge write');
  Object.keys(w[0].data).forEach(k => assert.ok(ALLOWED_KEYS.includes(k), 'unexpected key ' + k));
  assert.deepStrictEqual(app.fakeFb.store.services.s1.lockedMonths, ['2026-01']);
  assert.strictEqual(app.fakeFb.store.services.s2.primaryColor, '#111111');
});
test('treasurer can also rename the service and change its default monthly fee (rules allow name/defaultFee)', async () => {
  const app = await asTreasurer(); editS1(app);
  H.setVal(app, 'newServiceName', 'ابتدائي ٢'); H.setVal(app, 'newServiceFee', 75); H.submit(app, 'formAddService');
  const d = app.fakeFb.store.services.s1; assert.deepStrictEqual([d.name, d.defaultFee], ['ابتدائي ٢', 75]);
  assert.strictEqual(H.text(app, 'activeServiceTitle'), 'ابتدائي ٢');
  assert.ok(H.text(app, 'activeServiceFeeBadge').includes('75'));
});
test('empty name is ignored (nothing written)', async () => {
  const app = await asTreasurer(); editS1(app);
  H.setVal(app, 'newServiceName', '   '); H.submit(app, 'formAddService');
  assert.strictEqual(svcWrites(app).length, 0);
});

// ============ Logo ============
test('treasurer uploads a logo: image is shrunk to max 160px, previewed, saved, and shown in header + banner', async () => {
  const app = await asTreasurer(); const seen = stubImaging(app, { w: 1000, h: 500 }); editS1(app);
  await pickLogo(app);
  assert.deepStrictEqual(seen.canvas, { w: 160, h: 80 });
  assert.ok(H.visible(app, 'newServiceLogoPreviewWrap'));
  assert.strictEqual(app.document.getElementById('newServiceLogoPreview').getAttribute('src'), 'data:image/png;base64,TkVX');
  H.submit(app, 'formAddService');
  assert.strictEqual(app.fakeFb.store.services.s1.logoDataUrl, 'data:image/png;base64,TkVX');
  assert.strictEqual(app.document.querySelector('#headerLogoWrap img').getAttribute('src'), 'data:image/png;base64,TkVX');
  assert.strictEqual(app.document.querySelector('#bannerLogoWrap img').getAttribute('src'), 'data:image/png;base64,TkVX');
});
test('small images are never enlarged (scale capped at 1)', async () => {
  const app = await asTreasurer(); const seen = stubImaging(app, { w: 100, h: 50 }); editS1(app); await pickLogo(app);
  assert.deepStrictEqual(seen.canvas, { w: 100, h: 50 });
});
test('removing the logo clears it in Firestore and falls back to the ⛪ icon', async () => {
  const app = await asTreasurer(); editS1(app);
  assert.ok(app.document.querySelector('#headerLogoWrap img'));
  H.click(app, '#btnClearServiceLogo'); assert.ok(!H.visible(app, 'newServiceLogoPreviewWrap'));
  H.submit(app, 'formAddService');
  assert.strictEqual(app.fakeFb.store.services.s1.logoDataUrl, '');
  assert.strictEqual(app.document.querySelector('#headerLogoWrap img'), null);
  assert.strictEqual(app.document.getElementById('headerLogoWrap').textContent.trim(), '⛪');
});
test('editing only the colors keeps the existing logo (it is not wiped)', async () => {
  const app = await asTreasurer(); editS1(app);
  H.setVal(app, 'newServiceColor1', '#000000'); H.submit(app, 'formAddService');
  assert.strictEqual(app.fakeFb.store.services.s1.logoDataUrl, LOGO_OLD);
});
test('after saving, the form resets and re-opening edit on the same service shows the saved values', async () => {
  const app = await asTreasurer(); editS1(app);
  H.setVal(app, 'newServiceColor2', '#abcdef'); H.submit(app, 'formAddService');
  assert.strictEqual(val(app, 'editServiceId'), ''); assert.strictEqual(val(app, 'newServiceName'), '');
  H.click(app, '[data-edit-service="s1"]');
  assert.strictEqual(val(app, 'newServiceColor2'), '#abcdef');
});

// ============ Live propagation & isolation ============
test('a branding change made by the owner appears live for the treasurer (no reload)', async () => {
  const app = await asTreasurer();
  await app.window.firebase.firestore().collection('services').doc('s1').set({ ...app.fakeFb.store.services.s1, primaryColor: '#7c3aed' });
  assert.strictEqual(cssVar(app, '--srv-primary'), '#7c3aed');
});
test('treasurer branding change is visible to a viewer of the same service (shared document)', async () => {
  const t = await asTreasurer(); editS1(t); H.setVal(t, 'newServiceColor1', '#16a34a'); H.submit(t, 'formAddService');
  const v = await load('view@x.com', { ...baseData(), services: t.fakeFb.store.services });
  assert.strictEqual(cssVar(v, '--srv-primary'), '#16a34a');
});
test('treasurer cannot CREATE a service: submitting the add-form (not in edit mode) writes nothing', async () => {
  const app = await asTreasurer(); editS1(app); H.click(app, '#btnCancelEditService');
  H.setVal(app, 'newServiceName', 'خدمة مزروعة'); H.setVal(app, 'newServiceFee', 10); H.submit(app, 'formAddService');
  assert.strictEqual(svcWrites(app).length, 0);
  assert.ok(!Object.values(app.fakeFb.store.services).some(s => s.name === 'خدمة مزروعة'));
});
test('owner: full screen still works (add form visible, delete buttons for every service)', async () => {
  const app = await load(OWNER); openModal(app);
  assert.ok(H.visible(app, 'formAddService'));
  assert.strictEqual(app.document.querySelectorAll('#servicesModalList [data-del-service]').length, 2);
});
test('paused treasurer cannot reach the branding screen (maintenance overlay)', async () => {
  const d = baseData(); d.users['tre@x.com'].active = false;
  const app = await asTreasurer(d); assert.ok(H.visible(app, 'maintenanceOverlay'));
});

// ============ Known gaps found while reviewing ============
test('treasurer pressing "إلغاء التعديل" must not leave the (owner-only) add-service form open', async () => {
  const app = await asTreasurer(); editS1(app); H.click(app, '#btnCancelEditService');
  assert.ok(!H.visible(app, 'formAddService'), 'form stays visible as "إضافة خدمة جديدة" but silently does nothing for a treasurer');
});
test('SECURITY: logoDataUrl / colors written by a treasurer are escaped before being put into innerHTML (stored XSS against the owner)', async () => {
  const evil = baseData(); evil.services.s1.logoDataUrl = 'x" onerror="window.__pwned=1" data-x="'; evil.services.s1.primaryColor = 'red" onmouseover="window.__pwned=2" x="';
  const app = await load(OWNER, evil); openModal(app);
  const bad = app.document.querySelectorAll('[onerror],[onmouseover],[onload]');
  assert.strictEqual(bad.length, 0, `${bad.length} injected event-handler attribute(s) reached the DOM in the OWNER's browser`);
});
test('SECURITY: color values are validated as #rrggbb before saving / applying (no arbitrary strings)', async () => {
  const evil = baseData(); evil.services.s1.primaryColor = 'url(javascript:alert(1))';
  const app = await load(OWNER, evil);
  assert.ok(/^#[0-9a-f]{6}$/i.test(cssVar(app, '--srv-primary')), 'applied: ' + cssVar(app, '--srv-primary'));
});
test('SECURITY: logo must be an image data URL (data:image/…) — other schemes are rejected', async () => {
  const evil = baseData(); evil.services.s1.logoDataUrl = 'javascript:alert(1)';
  const app = await load(OWNER, evil);
  assert.ok(!(app.document.querySelector('#headerLogoWrap img') || { getAttribute: () => '' }).getAttribute('src').startsWith('javascript:'));
});
test('a Firestore write rejected by the rules is reported to the user (no false "تم تعديل" success toast)', async () => {
  const app = await asTreasurer(undefined, { failWrites: true }); editS1(app);
  H.setVal(app, 'newServiceColor1', '#000000'); H.submit(app, 'formAddService'); await H.tick(app.window, 30);
  assert.ok(!H.text(app, 'toast').includes('تم تعديل') || /تعذر|فشل|رفض|صلاح/.test(H.text(app, 'toast')), 'toast: ' + H.text(app, 'toast'));
});
test('treasurer cannot erase locked-month history through "ترحيل رصيد افتتاحي" (it deletes ALL service transactions)', async () => {
  const d = baseData({ transactions: { t1: { id: 't1', serviceId: 's1', type: 'budget', amount: 500, date: '2026-01-10', month: 1, year: 2026 } } });
  const app = await asTreasurer(d); H.click(app, '#btnCarryoverBalance'); H.click(app, '#confirmOk'); await H.tick(app.window, 10);
  assert.ok(app.fakeFb.store.transactions.t1, 'a transaction in the locked month 2026-01 was deleted by a treasurer');
});

if (require.main === module) suite.run().then(r => process.exit(r.failed ? 1 : 0));
module.exports = suite;
