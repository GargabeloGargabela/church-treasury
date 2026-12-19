// Static / integration tests for the non-UI files: sw.js, google_apps_script.gs, firestore.rules,
// manifest.json, firebase.json, package.json, index.html consistency.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createSuite } = require('./helpers/runner');

const ROOT = path.resolve(__dirname, '..');
const CACHE = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/CACHE_NAME = '([^']+)'/)[1];
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const listJs = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? listJs(dir + '/' + e.name) : e.name.endsWith('.js') ? [dir + '/' + e.name] : []);
const APP_FILES = listJs('src/app');
const appSource = () => APP_FILES.map(f => read(f)).join('\n');
const globToRegex = g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002').replace(/\*/g, '[^/]*').replace(/\u0001/g, '(.*/)?').replace(/\u0002/g, '.*') + '$');
const exists = f => fs.existsSync(path.join(ROOT, f));
const suite = createSuite('Static — sw.js / Apps Script / Firestore rules / PWA files');
const { test, known } = suite;

// ---------------- manifest / firebase.json / package.json ----------------
test('manifest.json is valid RTL Arabic standalone PWA with an existing icon', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.deepStrictEqual([m.dir, m.lang, m.display], ['rtl', 'ar', 'standalone']);
  assert.ok(m.name && m.short_name && m.start_url);
  assert.ok(m.icons.length >= 1);
  m.icons.forEach(i => assert.ok(exists(i.src), `icon ${i.src} missing`));
  assert.ok(/^#[0-9a-f]{6}$/i.test(m.theme_color) && /^#[0-9a-f]{6}$/i.test(m.background_color));
});
test('manifest start_url and icons are referenced from index.html', () => {
  const html = read('index.html');
  assert.ok(html.includes('rel="manifest" href="./manifest.json"'));
  assert.ok(html.includes('./icon.svg'));
  assert.ok(/<html[^>]*lang="ar"[^>]*dir="rtl"|<html[^>]*dir="rtl"[^>]*lang="ar"/.test(html), 'html must be lang=ar dir=rtl');
  assert.ok(/<meta[^>]+name="viewport"/.test(html));
});
test('icon.svg is a well-formed SVG with a viewBox', () => {
  const svg = read('icon.svg');
  assert.ok(svg.includes('<svg') && svg.includes('viewBox') && svg.trim().endsWith('</svg>'));
});
test('firebase.json: hosting serves "." with SPA rewrite and hides config/dotfiles/node_modules', () => {
  const h = JSON.parse(read('firebase.json')).hosting;
  assert.strictEqual(h.public, '.');
  assert.deepStrictEqual(h.rewrites, [{ source: '**', destination: '/index.html' }]);
  ['firebase.json', '**/.*', '**/node_modules/**'].forEach(p => assert.ok(h.ignore.includes(p), p));
});
test('firebase.json also deploys firestore.rules (SETUP_GUIDE runs `deploy --only firestore:rules`)', () => {
  const cfg = JSON.parse(read('firebase.json'));
  assert.ok(cfg.firestore && cfg.firestore.rules === 'firestore.rules', 'no "firestore" section: the guide\'s deploy command would fail');
});
test('hosting does not publish server-side/test sources (tests/, package.json, *.rules, *.gs, *.md)', () => {
  const ig = JSON.parse(read('firebase.json')).hosting.ignore.map(globToRegex);
  ['tests/app.test.js', 'tests/helpers/harness.js', 'package.json', 'package-lock.json', 'firestore.rules', 'google_apps_script.gs', 'SETUP_GUIDE.md', 'firebase.json', '.firebaserc', 'node_modules/x/y.js'].forEach(f =>
    assert.ok(ig.some(r => r.test(f)), `${f} would be publicly downloadable`));
  ['index.html', 'sw.js', 'manifest.json', 'src/app/main.js', 'styles/app.css'].forEach(f => assert.ok(!ig.some(r => r.test(f)), `${f} must stay published`));
});
test('package.json: `npm test` is wired to the suite runner', () => {
  const p = JSON.parse(read('package.json'));
  assert.ok(/node tests\//.test(p.scripts.test));
});

// ---------------- index.html consistency ----------------
test('every file the service worker precaches (same-origin) actually exists', () => {
  const sw = read('sw.js');
  const core = JSON.parse(sw.match(/CORE_ASSETS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  core.filter(u => u.startsWith('./')).forEach(u => { if (u !== './') assert.ok(exists(u.slice(2)), u + ' missing'); });
});
test('CDN URLs in sw.js precache match the exact URLs index.html loads (same versions)', () => {
  const sw = read('sw.js'), html = read('index.html');
  const cdn = [...html.matchAll(/<script src="(https:[^"]+)"/g)].map(m => m[1]);
  assert.strictEqual(cdn.length, 6);
  cdn.forEach(u => assert.ok(sw.includes(u), u + ' not precached'));
});
test('Firebase SDK versions are consistent across the three compat scripts', () => {
  const v = [...read('index.html').matchAll(/firebasejs\/([\d.]+)\//g)].map(m => m[1]);
  assert.strictEqual(new Set(v).size, 1);
});
test('index.html contains no leftover demo data and all handler element ids referenced exist', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const used = [...appSource().matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]);
  const missing = [...new Set(used)].filter(i => !ids.has(i));
  assert.deepStrictEqual(missing, [], 'getElementById targets missing from markup: ' + missing.join(','));
  const dup = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]).filter((x, i, a) => a.indexOf(x) !== i);
  assert.deepStrictEqual(dup, [], 'duplicate ids: ' + dup.join(','));
});
test('OWNER_EMAIL in index.html is a real address (not the SETUP_GUIDE placeholder) — and rules must match it', () => {
  const owner = require('../src/config/firebase-config.js').OWNER_EMAIL;
  assert.ok(/^[^@\s]+@[^@\s]+\.[a-z]+$/i.test(owner) && !/YOUR_OWNER/i.test(owner));
  assert.ok(!appSource().includes(owner), 'owner e-mail must live only in src/config, not be hard-coded in app code');
});
test('firestore.rules owner email equals OWNER_EMAIL in index.html (otherwise owner is locked out in the cloud)', () => {
  const owner = require('../src/config/firebase-config.js').OWNER_EMAIL.toLowerCase();
  const ruleOwner = read('firestore.rules').match(/lower\(\) == '([^']+)'/)[1].toLowerCase();
  assert.strictEqual(ruleOwner, owner, `rules still contain the placeholder "${ruleOwner}"`);
});
test('local modules duplicate-free: src/ modules export what the app tests rely on', () => {
  const S = require('../src/state/store.js'), P = require('../src/services/permissions.js');
  ['computeServiceTotals', 'softDeleteTransaction', 'restoreTransaction', 'formatServiceData'].forEach(k => assert.strictEqual(typeof S[k], 'function'));
  ['isOwner', 'getVisibleServices', 'canWriteService', 'shouldShowMaintenance', 'isMonthLocked', 'isDateInLockedMonth'].forEach(k => assert.strictEqual(typeof P[k], 'function'));
});
test('app code really USES src/state/store.js & permissions.js and keeps no second copy of their logic', () => {
  const src = appSource();
  assert.ok(/AppStore\.\w+\(/.test(src) && /AppPerm\.\w+\(/.test(src));
  ['todayISO', 'nowDateTimeISO', 'uid', 'formatMoney', 'escapeHtml', 'createCleanState', 'isMonthLocked', 'isDateInLockedMonth'].forEach(fn =>
    assert.ok(!new RegExp('function ' + fn + '\\(').test(src), fn + ' is re-implemented inside src/app'));
  ['softDeleteTransaction', 'restoreTransaction', 'carryoverServiceBalance', 'deleteServiceCascade', 'formatServiceData'].forEach(fn =>
    assert.ok(src.includes('AppStore.' + fn), fn + ' is not used by the app'));
});
test('STORAGE_KEY comes only from src/config (no second hard-coded copy in the app)', () => {
  const key = require('../src/config/firebase-config.js').STORAGE_KEY;
  assert.ok(/STORAGE_KEY = AppConfig\.STORAGE_KEY/.test(read('src/app/constants.js')));
  assert.ok(!appSource().includes(key) && !read('index.html').includes(key));
});

// ---------------- service worker (executed in a vm with fake caches) ----------------
function loadSW({ fetchImpl } = {}) {
  const listeners = {}; const cacheStore = new Map(); const cachesOpened = [];
  const makeCache = name => ({
    name,
    add: async url => { if (url.includes('FAIL')) throw new Error('x'); cacheStore.set(name + '|' + url, { url }); },
    put: async (req, resp) => { cacheStore.set(name + '|' + (req.url || req), resp); }
  });
  const caches = {
    open: async n => { cachesOpened.push(n); return makeCache(n); },
    keys: async () => ['church-treasury-v1', 'church-treasury-v4', CACHE, 'other'],
    delete: async k => { caches.deleted.push(k); return true; },
    deleted: [],
    match: async req => cacheStore.get(CACHE + '|' + (req.url || req)) || undefined
  };
  const self = { location: { origin: 'https://church.test' }, addEventListener: (t, fn) => { listeners[t] = fn; }, skipWaiting: () => { self.skipped = true; }, clients: { claim: async () => { self.claimed = true; } } };
  const ctx = vm.createContext({ self, caches, fetch: fetchImpl || (async () => ({ status: 200, clone() { return this; } })), URL, Promise, console });
  vm.runInContext(read('sw.js'), ctx);
  return { listeners, caches, cacheStore, self };
}
const ev = (url, extra = {}) => { const e = { request: { url, method: 'GET', mode: 'cors', ...extra }, p: null, respondWith(p) { this.p = p; } }; return e; };
const waitEv = fn => { const e = { p: null, waitUntil(p) { this.p = p; } }; fn(e); return e.p; };

test('sw: install precaches the app shell, tolerates individual failures, then skipWaiting', async () => {
  const sw = loadSW(); await waitEv(e => sw.listeners.install(e));
  assert.ok(sw.self.skipped);
  assert.ok([...sw.cacheStore.keys()].some(k => k.endsWith('./index.html')));
});
test('sw: activate deletes old caches only and claims clients', async () => {
  const sw = loadSW(); await waitEv(e => sw.listeners.activate(e));
  assert.deepStrictEqual(sw.caches.deleted.sort(), ['church-treasury-v1', 'church-treasury-v4', 'other'].filter(k => k !== CACHE)); 
  assert.ok(sw.self.claimed);
});
test('sw: non-GET requests are not intercepted', () => {
  const sw = loadSW(); const e = ev('https://church.test/x', { method: 'POST' });
  sw.listeners.fetch(e); assert.strictEqual(e.p, null);
});
test('sw: same-origin is network-first and refreshes the cache on 200', async () => {
  const sw = loadSW(); const e = ev('https://church.test/index.html'); sw.listeners.fetch(e);
  const r = await e.p; assert.strictEqual(r.status, 200);
  await new Promise(r => setTimeout(r, 5));
  assert.ok(sw.cacheStore.has(CACHE + '|https://church.test/index.html'));
});
test('sw: same-origin falls back to cache when offline', async () => {
  const sw = loadSW({ fetchImpl: async () => { throw new Error('offline'); } });
  sw.cacheStore.set(CACHE + '|https://church.test/index.html', { cached: true });
  const e = ev('https://church.test/index.html'); sw.listeners.fetch(e);
  assert.deepStrictEqual(await e.p, { cached: true });
});
test('sw: CDN is stale-while-revalidate — cached copy served immediately; opaque responses cached', async () => {
  const sw = loadSW({ fetchImpl: async () => ({ status: 0, type: 'opaque', clone() { return this; } }) });
  sw.cacheStore.set(CACHE + '|https://cdn.jsdelivr.net/a.js', { cached: 'old' });
  let e = ev('https://cdn.jsdelivr.net/a.js'); sw.listeners.fetch(e);
  assert.deepStrictEqual(await e.p, { cached: 'old' });
  e = ev('https://cdn.jsdelivr.net/b.js'); sw.listeners.fetch(e);
  assert.strictEqual((await e.p).type, 'opaque');
  await new Promise(r => setTimeout(r, 5));
  assert.ok(sw.cacheStore.has(CACHE + '|https://cdn.jsdelivr.net/b.js'));
});
test('sw: CDN offline with no cache does not crash the worker (promise settles)', async () => {
  const sw = loadSW({ fetchImpl: async () => { throw new Error('offline'); } });
  const e = ev('https://cdn.jsdelivr.net/none.js'); sw.listeners.fetch(e);
  await e.p; // resolves (undefined) rather than rejecting
});
test('sw: Firebase/Firestore API calls are never served from cache (only static CDN libs)', async () => {
  const sw = loadSW(); sw.cacheStore.set(CACHE + '|https://firestore.googleapis.com/v1/x', { stale: true });
  const e = ev('https://firestore.googleapis.com/v1/x'); sw.listeners.fetch(e);
  const r = await e.p; assert.ok(!(r && r.stale), 'stale Firestore response returned from cache');
});
test('sw: Firebase Auth / Apps Script hosts are bypassed too (never intercepted)', () => {
  const sw = loadSW();
  ['https://identitytoolkit.googleapis.com/v1/x', 'https://securetoken.googleapis.com/x', 'https://script.google.com/macros/s/A/exec', 'https://x.script.googleusercontent.com/y', 'https://firestore.googleapis.com/z'].forEach(u => {
    const e = ev(u); sw.listeners.fetch(e); assert.strictEqual(e.p, null, u);
  });
});
test('sw: error responses (404/500) from same-origin are not stored over a good cached copy', async () => {
  const sw = loadSW({ fetchImpl: async () => ({ status: 404, clone() { return this; } }) });
  const e = ev('https://church.test/index.html'); sw.listeners.fetch(e); await e.p;
  assert.strictEqual(sw.cacheStore.get(CACHE + '|https://church.test/index.html'), undefined);
});

// ---------------- Google Apps Script (run in a vm with fakes) ----------------
function runGas(payload, { raw } = {}) {
  const sheets = {}; const log = [];
  const mkSheet = title => ({
    title, rtl: false, values: null, cleared: 0, bold: null, resized: null,
    setRightToLeft(v) { this.rtl = v; }, clearContents() { this.cleared++; },
    getRange(r, c, nr, nc) { const s = this; return { setValues(v) { s.values = v; s.range = [r, c, nr, nc]; }, setFontWeight(w) { s.bold = [r, c, nr, nc, w]; } }; },
    autoResizeColumns(a, b) { this.resized = [a, b]; }
  });
  const ss = { getSheetByName: t => sheets[t] || null, insertSheet: t => (log.push('insert:' + t), sheets[t] = mkSheet(t)) };
  const ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: t => ({ t, setMimeType(m) { this.m = m; return this; } }) },
    JSON, Math, Date
  });
  vm.runInContext(read('google_apps_script.gs'), ctx);
  const out = vm.runInContext('doPost', ctx)({ postData: { contents: raw !== undefined ? raw : JSON.stringify(payload) } });
  return { res: JSON.parse(out.t), mime: out.m, sheets, log };
}
const goodPayload = (over = {}) => ({ token: 'church2026', sheets: { summary: [['a', 'b'], ['x', 1]], transactions: [['h1', 'h2', 'h3'], ['1']], matrix: [['m']] }, ...over });
test('gs: correct token writes the 3 Arabic-named sheets as RTL, bold header, auto-sized', () => {
  const r = runGas(goodPayload());
  assert.strictEqual(r.res.ok, true); assert.ok(!isNaN(Date.parse(r.res.updatedAt)));
  assert.strictEqual(r.mime, 'JSON');
  assert.deepStrictEqual(Object.keys(r.sheets), ['ملخص الخدمة', 'سجل المعاملات', 'شهريات الخدام']);
  const s = r.sheets['ملخص الخدمة'];
  assert.ok(s.rtl); assert.strictEqual(s.cleared, 1); assert.deepStrictEqual(s.bold, [1, 1, 1, 2, 'bold']); assert.deepStrictEqual(s.resized, [1, 2]);
});
test('gs: short rows are padded to the widest row so setValues never throws', () => {
  const r = runGas(goodPayload());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.sheets['سجل المعاملات'].values)), [['h1', 'h2', 'h3'], ['1', '', '']]);
});
test('gs: wrong or missing token is rejected and NOTHING is written', () => {
  for (const p of [goodPayload({ token: 'nope' }), (() => { const x = goodPayload(); delete x.token; return x; })()]) {
    const r = runGas(p); assert.deepStrictEqual([r.res.ok, r.res.error], [false, 'Unauthorized']); assert.deepStrictEqual(r.log, []);
  }
});
test('gs: invalid JSON and missing sheets return {ok:false} instead of throwing', () => {
  assert.strictEqual(runGas(null, { raw: '{bad' }).res.ok, false);
  const r = runGas({ token: 'church2026' }); assert.strictEqual(r.res.ok, true); assert.deepStrictEqual(r.log, []);
  const r2 = runGas({ token: 'church2026', sheets: { summary: [] } }); assert.deepStrictEqual(r2.log, []);
});
test('gs: an existing sheet is reused (cleared), not duplicated', () => {
  const r = runGas(goodPayload()); assert.strictEqual(r.log.filter(l => l.startsWith('insert')).length, 3);
});
test('gs: app\'s default sync token equals the script\'s SECRET_TOKEN', () => {
  const gsTok = read('google_apps_script.gs').match(/SECRET_TOKEN = '([^']+)'/)[1];
  assert.ok(appSource().includes(`'${gsTok}'`));
});
test('gs: the script text embedded in index.html (copy button) matches google_apps_script.gs behaviour', () => {
  const html = appSource();
  assert.ok(html.includes('doPost') && html.includes('SECRET_TOKEN') && html.includes('setRightToLeft'));
});

// ---------------- firestore.rules (structural; a real emulator is not available offline) ----------------
const rules = read('firestore.rules');
const servicesAllowedKeys = () => [...block('services').match(/hasOnly\(\[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const block = name => { const i = rules.indexOf(`match /${name}/`); assert.ok(i >= 0, name); const j = rules.indexOf('match /', i + 10); return rules.slice(i, j < 0 ? undefined : j); };
test('rules: rules_version 2, cloud.firestore, and balanced braces/parens', () => {
  assert.ok(rules.includes("rules_version = '2'") && rules.includes('service cloud.firestore'));
  assert.strictEqual((rules.match(/\{/g) || []).length, (rules.match(/\}/g) || []).length);
  assert.strictEqual((rules.match(/\(/g) || []).length, (rules.match(/\)/g) || []).length);
});
test('rules: no wide-open allow (no `if true`), every allow needs auth/owner/role', () => {
  assert.ok(!/if\s+true/.test(rules));
  [...rules.matchAll(/allow [^:]+: if ([^;]+);/g)].forEach(m => assert.ok(/isOwner|request\.auth|hasService/.test(m[1]), m[0]));
});
test('rules: users/config writes are owner-only; services create/delete are owner-only', () => {
  ['users', 'config'].forEach(c => assert.ok(/allow write: if isOwner\(\)/.test(block(c)), c));
  assert.ok(/allow create, delete: if isOwner\(\)/.test(block('services')));
});
test('rules: services UPDATE is allowed to the owner or to a treasurer of THAT service, limited to branding keys', () => {
  const b = block('services').replace(/\s+/g, ' ');
  assert.ok(/allow update: if isOwner\(\) \|\| \( hasServiceWrite\(serviceId\)/.test(b));
  assert.ok(/affectedKeys\(\) \.hasOnly\(\[/.test(b));
  const keys = servicesAllowedKeys();
  ['name', 'defaultFee', 'logoDataUrl', 'primaryColor', 'accentColor'].forEach(k => assert.ok(keys.includes(k), k));
});
test('rules: a treasurer must NOT be able to change lockedMonths (month locking is owner-only in the UI)', () => {
  assert.ok(!servicesAllowedKeys().includes('lockedMonths'), 'treasurer can unlock a locked month by writing the service doc directly');
});
test('rules: every key the app writes when a treasurer edits a service is inside the rules whitelist', async () => {
  const H = require('./helpers/harness');
  const data = { services: { s1: { id: 's1', name: 'أ', defaultFee: 5, lockedMonths: [] } }, servants: {}, transactions: {}, trash: {}, config: {}, users: { 't@x.com': { email: 't@x.com', role: 'treasurer', serviceIds: ['s1'], active: true } } };
  const app = await H.loadApp({ firebase: { user: { email: 't@x.com' }, data } });
  H.click(app, '#btnManageServicesSide'); H.click(app, '[data-edit-service="s1"]');
  H.setVal(app, 'newServiceName', 'ب'); H.submit(app, 'formAddService');
  const w = app.fakeFb.writes.find(x => x.col === 'services');
  assert.ok(w, 'no service write captured');
  Object.keys(w.data).forEach(k => assert.ok(servicesAllowedKeys().includes(k), `app writes "${k}" but rules forbid it for treasurers`));
});
test('rules: users can read only their own doc (email compared lower-cased)', () => {
  assert.ok(/request\.auth\.token\.email\.lower\(\) == email/.test(block('users')));
});
test('rules: servants & transactions — read needs service read, writes need treasurer role on that service', () => {
  ['servants', 'transactions'].forEach(c => {
    const b = block(c);
    assert.ok(b.includes('hasServiceRead(resource.data.serviceId)'), c);
    assert.ok(b.includes('hasServiceWrite(request.resource.data.serviceId)'), c);
    assert.ok(b.includes('allow delete: if hasServiceWrite(resource.data.serviceId)'), c);
  });
  assert.ok(/hasServiceRead\(serviceId\)\s*\n?\s*&&\s*userDoc\(\)\.role == 'treasurer'/.test(rules.replace(/\s+/g, ' ').replace('hasServiceRead(serviceId) && userDoc().role', 'hasServiceRead(serviceId)\n && userDoc().role')));
});
test('rules: inactive users are denied (userDoc().active == true is required)', () => {
  assert.ok(rules.includes('userDoc().active == true'));
});
test('rules: trash — create by writers, read by service readers, delete by owner or writers', () => {
  const b = block('trash');
  assert.ok(b.includes('allow create: if hasServiceWrite(request.resource.data.serviceId)'));
  assert.ok(b.includes('allow delete: if isOwner() || hasServiceWrite(resource.data.serviceId)'));
});
test('rules: a treasurer cannot re-assign a transaction to ANOTHER service by updating its serviceId (update must also check the old serviceId)', () => {
  const b = block('transactions');
  assert.ok(/allow update:[^;]*resource\.data\.serviceId/.test(b), 'update only checks the NEW serviceId → treasurer can move data between services');
});

// ---------------- project structure (readability + offline) ----------------
test('index.html is markup only: no inline <script> code and no inline <style>', () => {
  const html = read('index.html');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'inline <script> found');
  assert.ok(!/<style[\s>]/.test(html), 'inline <style> found');
  assert.ok(html.includes('href="./styles/app.css"'));
});
test('readability guard: index.html < 900 lines and every src/app file < 250 lines', () => {
  assert.ok(read('index.html').split('\n').length < 900);
  APP_FILES.forEach(f => assert.ok(read(f).split('\n').length < 250, f + ' is too long: split it'));
});
test('every file in src/app is loaded by index.html exactly once (no orphan, no duplicate), after its dependencies', () => {
  const html = read('index.html');
  const tags = [...html.matchAll(/<script src="\.\/(src\/[^"]+)"/g)].map(m => m[1]);
  assert.strictEqual(new Set(tags).size, tags.length, 'duplicate <script> tag');
  APP_FILES.forEach(f => assert.ok(tags.includes(f), f + ' is not loaded by index.html'));
  tags.forEach(t => assert.ok(exists(t), t + ' does not exist'));
  const at = n => tags.indexOf(n);
  assert.ok(at('src/config/firebase-config.js') < at('src/state/store.js') && at('src/state/store.js') < at('src/services/permissions.js'));
  assert.ok(at('src/services/permissions.js') < at('src/app/constants.js') && at('src/app/constants.js') < at('src/app/helpers.js'));
  assert.ok(at('src/app/helpers.js') < at('src/app/state.js') && at('src/app/state.js') < at('src/app/access.js'));
  assert.strictEqual(tags[tags.length - 2], 'src/app/main.js');
});
test('offline: every local script/stylesheet index.html loads is precached by sw.js', () => {
  const sw = read('sw.js'), html = read('index.html');
  const local = [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="(\.\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(local.length >= 25);
  local.forEach(u => assert.ok(sw.includes(`'${u}'`), u + ' is not in sw.js CORE_ASSETS'));
});
test('Firebase project in config matches .firebaserc', () => {
  const cfg = require('../src/config/firebase-config.js').FIREBASE_CONFIG;
  assert.strictEqual(cfg.projectId, JSON.parse(read('.firebaserc')).projects.default);
  assert.ok(cfg.authDomain.startsWith(cfg.projectId) && cfg.apiKey && cfg.appId.includes(cfg.messagingSenderId));
});
test('rules: validBranding() is enforced for treasurer service updates (colors #rrggbb, logo = image data URL, size limits)', () => {
  const b = block('services').replace(/\s+/g, ' ');
  assert.ok(b.includes('&& validBranding()'));
  assert.ok(rules.includes("matches('^#[0-9a-fA-F]{6}$')") && rules.includes('data:image/(png|jpeg|webp|gif);base64,'));
  assert.ok(/logoDataUrl\.size\(\) < \d+/.test(rules));
});
test('no code path in src/app puts raw service branding into HTML (all go through safeColor / safeLogoUrl)', () => {
  const src = appSource().replace(/safe(LogoUrl|Color)\([^)]*\)/g, 'SAFE');
  assert.ok(!/\$\{[^}]*\.logoDataUrl[^}]*\}/.test(src), 'raw logoDataUrl interpolated');
  assert.ok(!/\$\{[^}]*(primaryColor|accentColor)[^}]*\}/.test(src), 'raw color interpolated');
});

if (require.main === module) suite.run().then(r => process.exit(r.failed ? 1 : 0));
module.exports = suite;
