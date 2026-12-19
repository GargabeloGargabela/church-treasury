// Test harness: runs the REAL index.html inside jsdom (no copy of the app logic).
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole, ResourceLoader } = require('jsdom');

const ROOT = path.resolve(__dirname, '..', '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// Serves the REAL local files (scripts/css) exactly like a browser would; blocks the CDNs
// (tailwind, xlsx, chart.js, firebase, fonts) which are replaced by fakes injected in beforeParse.
class LocalLoader extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    if (u.origin !== 'https://church.test') return Promise.resolve(Buffer.from(''));
    const file = path.join(ROOT, decodeURIComponent(u.pathname));
    return fs.existsSync(file) ? Promise.resolve(fs.readFileSync(file)) : Promise.reject(new Error('404 ' + u.pathname));
  }
}
const STORAGE_KEY = 'church_treasury_pwa_clean_v3';

// Minimal fakes for CDN libs so the app can run offline.
function makeFakeXLSX(calls) {
  return {
    utils: {
      book_new: () => ({ sheets: [], names: [] }),
      aoa_to_sheet: rows => ({ __rows: rows }),
      book_append_sheet: (wb, ws, name) => { wb.sheets.push(ws); wb.names.push(name); }
    },
    writeFile: (wb, filename) => calls.push({ wb, filename })
  };
}

function makeFakeChart(instances) {
  return class FakeChart {
    constructor(el, cfg) { this.el = el; this.config = cfg; this.destroyed = false; instances.push(this); }
    destroy() { this.destroyed = true; }
  };
}

/**
 * Fake Firebase (compat API subset used by index.html) with in-memory Firestore.
 * options.user: null | {email, displayName}
 */
function makeFakeFirebase(options = {}) {
  const store = options.data || {}; // { collection: { id: data } }
  const listeners = [];
  const writes = [];
  let authCb = null;
  const currentUser = { value: options.user || null };

  function colData(name) { return store[name] || (store[name] = {}); }
  function snapOf(name, filter) {
    const docs = Object.entries(colData(name)).filter(([id, d]) => !filter || filter(id, d)).map(([id, d]) => ({ id, data: () => d, exists: true }));
    return { forEach: fn => docs.forEach(fn), docs };
  }
  function notify(name) { listeners.filter(l => l.col === name).forEach(l => l.fire()); }

  const firestoreFn = () => ({
    enablePersistence: () => Promise.resolve(),
    collection(name) {
      const q = {
        _filter: null,
        doc(id) {
          return {
            set: (data, opts) => { writes.push({ op: 'set', col: name, id, data, merge: !!(opts && opts.merge) }); if (options.failWrites) return Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })); const cur = colData(name)[id]; colData(name)[id] = opts && opts.merge ? { ...(cur || {}), ...JSON.parse(JSON.stringify(data)) } : JSON.parse(JSON.stringify(data)); notify(name); return Promise.resolve(); },
            delete: () => { writes.push({ op: 'delete', col: name, id }); if (options.failWrites) return Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })); delete colData(name)[id]; notify(name); return Promise.resolve(); },
            onSnapshot: cb => { const l = { col: name, fire: () => { const d = colData(name)[id]; cb({ id, exists: !!d, data: () => d }); } }; listeners.push(l); l.fire(); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; }
          };
        },
        where(field, op, vals) {
          const f = field && field.__docId ? (id) => vals.includes(id) : (id, d) => vals.includes(d[field]);
          const c = Object.create(q); c._filter = f; return c;
        },
        onSnapshot(cb) { const flt = this._filter; const l = { col: name, filtered: !!flt, fire: () => cb(snapOf(name, flt)) }; listeners.push(l); l.fire(); return () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); }; }
      };
      return q;
    }
  });
  firestoreFn.FieldPath = { documentId: () => ({ __docId: true }) };

  const authObj = {
    onAuthStateChanged(cb) { authCb = cb; Promise.resolve().then(() => cb(currentUser.value)); },
    signInWithPopup: () => { const p = Promise.resolve(); authObj._popupCalled = (authObj._popupCalled || 0) + 1; return p; },
    signInWithRedirect: () => { authObj._redirectCalled = (authObj._redirectCalled || 0) + 1; },
    signOut: () => { authObj._signedOut = true; currentUser.value = null; if (authCb) authCb(null); return Promise.resolve(); }
  };
  const authFn = () => authObj;
  authFn.GoogleAuthProvider = function () {};

  const fb = {
    initializeApp: () => {},
    auth: authFn,
    firestore: firestoreFn
  };
  return { fb, store, writes, listeners, auth: authObj, options, setUser(u) { currentUser.value = u; if (authCb) authCb(u); } };
}

async function loadApp(opts = {}) {
  const xlsxCalls = [], charts = [], opened = [], fetchCalls = [], printed = { n: 0 };
  const vc = new VirtualConsole();
  const errors = [];
  vc.on('jsdomError', e => errors.push(e));
  const fakeFb = opts.firebase ? makeFakeFirebase(opts.firebase) : null;

  const dom = new JSDOM(HTML, {
    url: 'https://church.test/index.html',
    runScripts: 'dangerously',
    resources: new LocalLoader(),
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(window) {
      if (opts.localStorage) for (const [k, v] of Object.entries(opts.localStorage)) window.localStorage.setItem(k, v);
      window.XLSX = opts.noXLSX ? undefined : makeFakeXLSX(xlsxCalls);
      window.Chart = makeFakeChart(charts);
      if (fakeFb) window.firebase = fakeFb.fb;
      window.print = () => { printed.n++; };
      window.open = (...a) => { opened.push(a); return null; };
      window.fetch = (...a) => { fetchCalls.push(a); return opts.fetchImpl ? opts.fetchImpl(...a) : Promise.resolve({ ok: true }); };
      window.URL.createObjectURL = () => 'blob:fake';
      window.URL.revokeObjectURL = () => {};
      window.HTMLAnchorElement.prototype.click = function () { window.__lastDownload = { href: this.href, download: this.download }; };
      Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: t => { window.__clip = t; return Promise.resolve(); } }, configurable: true });
    }
  });
  const { window } = dom;
  await new Promise(res => window.addEventListener('load', res));
  // DOMContentLoaded fires during parse; let microtasks (auth callbacks) settle.
  await tick(window);
  return { dom, window, document: window.document, xlsxCalls, charts, opened, fetchCalls, printed, errors, fakeFb, tick: () => tick(window) };
}

function tick(window, ms = 0) { return new Promise(r => window.setTimeout(r, ms)); }

// ---- DOM helpers ----
function $(app, sel) { return app.document.querySelector(sel); }
function byId(app, id) { return app.document.getElementById(id); }
function visible(app, id) { return !byId(app, id).classList.contains('hidden'); }
function setVal(app, id, v) {
  const el = byId(app, id); el.value = v;
  el.dispatchEvent(new app.window.Event('input', { bubbles: true }));
  el.dispatchEvent(new app.window.Event('change', { bubbles: true }));
}
function click(app, elOrSel) {
  const el = typeof elOrSel === 'string' ? app.document.querySelector(elOrSel) : elOrSel;
  if (!el) throw new Error('click target not found: ' + elOrSel);
  el.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
}
function submit(app, formId) {
  byId(app, formId).dispatchEvent(new app.window.Event('submit', { bubbles: true, cancelable: true }));
}
function savedState(app) {
  const raw = app.window.localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
}
function text(app, id) { return byId(app, id).textContent.trim(); }

// Create a service through the real owner UI.
function addService(app, { name = 'ابتدائي', fee = 50, c1 = '#0f766e', c2 = '#f59e0b' } = {}) {
  click(app, '#btnManageServicesSide');
  setVal(app, 'newServiceName', name);
  setVal(app, 'newServiceFee', fee);
  setVal(app, 'newServiceColor1', c1);
  setVal(app, 'newServiceColor2', c2);
  submit(app, 'formAddService');
  click(app, '#modalServices .close-modal');
}
function addServant(app, name, extra = {}) {
  setVal(app, 'srvName', name);
  setVal(app, 'srvPhone', extra.phone || '');
  setVal(app, 'srvRole', extra.role || '');
  submit(app, 'formServant');
}

module.exports = { loadApp, makeFakeFirebase, $, byId, visible, setVal, click, submit, savedState, text, addService, addServant, STORAGE_KEY, ROOT, tick };
