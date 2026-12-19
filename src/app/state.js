'use strict';

/* App state, local persistence and Firestore write helpers. */

function loadLocalState() {
  if (useFirebase) return createCleanState(); // Never load stale local data when Firebase is active
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createCleanState();
    const p = JSON.parse(raw);
    return p && Array.isArray(p.services) ? p : createCleanState();
  } catch (e) { return createCleanState(); }
}

let state = loadLocalState();

function saveState() {
  if (useFirebase) return; // Firestore handles persistence natively
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}

// A write rejected by firestore.rules (or failing for another reason) must never look like a success.
function reportWriteError(err) {
  const denied = err && (err.code === 'permission-denied' || /permission/i.test(String(err.message || '')));
  showToast(denied ? 'تعذر الحفظ على السحابة: ليس لديك صلاحية لهذا الإجراء' : 'تعذر الحفظ على السحابة، حاول مرة أخرى');
}

async function fsSetDoc(col, id, data) {
  if (!useFirebase || !db) return;
  try { await db.collection(col).doc(id).set(data, { merge: true }); } catch (e) { reportWriteError(e); }
}
async function fsDeleteDoc(col, id) {
  if (!useFirebase || !db) return;
  try { await db.collection(col).doc(id).delete(); } catch (e) { reportWriteError(e); }
}
