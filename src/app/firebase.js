'use strict';

/* Firebase auth + Firestore real-time listeners. */

let scopedUnsubscribers = [];
function clearScopedListeners() {
  scopedUnsubscribers.forEach(u => { try { u(); } catch (e) {} });
  scopedUnsubscribers = [];
}
function clearFirestoreListeners() {
  clearScopedListeners();
  activeUnsubscribers.forEach(u => { try { u(); } catch (e) {} });
  activeUnsubscribers = [];
}

function attachUserScopedListeners(userEmail) {
  clearFirestoreListeners();
  const owner = isOwner();

  activeUnsubscribers.push(db.collection('config').doc('app').onSnapshot(doc => {
    state.globalMaintenance = doc.exists ? Boolean(doc.data().globalMaintenance) : false;
    renderAll();
  }));

  if (owner) {
    activeUnsubscribers.push(db.collection('users').onSnapshot(snap => {
      const list = []; snap.forEach(d => list.push({ email: d.id, ...d.data() }));
      state.users = list; renderAll();
    }));
    activeUnsubscribers.push(db.collection('services').onSnapshot(snap => {
      const list = []; snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      state.services = list; renderAll();
    }));
    activeUnsubscribers.push(db.collection('servants').onSnapshot(snap => {
      const list = []; snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      state.servants = list; renderAll();
    }));
    activeUnsubscribers.push(db.collection('transactions').onSnapshot(snap => {
      const list = []; snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      state.transactions = list; renderAll();
    }));
    activeUnsubscribers.push(db.collection('trash').onSnapshot(snap => {
      const list = []; snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      state.trash = list; renderAll();
    }));
  } else {
    const email = userEmail.toLowerCase();
    activeUnsubscribers.push(db.collection('users').doc(email).onSnapshot(doc => {
      clearScopedListeners();
      currentUserDoc = doc.exists ? { email: doc.id, exists: true, ...doc.data() } : { email, exists: false, role: 'none', active: true, serviceIds: [] };
      const allowedIds = (currentUserDoc.exists !== false && currentUserDoc.active !== false && Array.isArray(currentUserDoc.serviceIds)) ? currentUserDoc.serviceIds : [];
      if (allowedIds.length > 0) {
        const chunks = [];
        for (let i = 0; i < allowedIds.length; i += 10) chunks.push(allowedIds.slice(i, i + 10));
        const srvMap = new Map(), srMap = new Map(), txMap = new Map(), trMap = new Map();
        chunks.forEach((chunk, idx) => {
          scopedUnsubscribers.push(db.collection('services').where(firebase.firestore.FieldPath.documentId(), 'in', chunk).onSnapshot(sSnap => {
            const arr = []; sSnap.forEach(d => arr.push({ id: d.id, ...d.data() }));
            srvMap.set(idx, arr); state.services = Array.from(srvMap.values()).flat(); renderAll();
          }));
          scopedUnsubscribers.push(db.collection('servants').where('serviceId', 'in', chunk).onSnapshot(srSnap => {
            const arr = []; srSnap.forEach(d => arr.push({ id: d.id, ...d.data() }));
            srMap.set(idx, arr); state.servants = Array.from(srMap.values()).flat(); renderAll();
          }));
          scopedUnsubscribers.push(db.collection('transactions').where('serviceId', 'in', chunk).onSnapshot(tSnap => {
            const arr = []; tSnap.forEach(d => arr.push({ id: d.id, ...d.data() }));
            txMap.set(idx, arr); state.transactions = Array.from(txMap.values()).flat(); renderAll();
          }));
          scopedUnsubscribers.push(db.collection('trash').where('serviceId', 'in', chunk).onSnapshot(trSnap => {
            const arr = []; trSnap.forEach(d => arr.push({ id: d.id, ...d.data() }));
            trMap.set(idx, arr); state.trash = Array.from(trMap.values()).flat(); renderAll();
          }));
        });
      } else {
        state.services = []; state.servants = []; state.transactions = []; state.trash = [];
        renderAll();
      }
    }));
  }
}

function initFirebaseIfConfigured() {
  if (!useFirebase) return;
  try {
    firebase.initializeApp(FIREBASE_CONFIG);
    auth = firebase.auth(); db = firebase.firestore();
    db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    document.getElementById('modeBadge').textContent = 'Firebase Cloud';
    document.getElementById('btnSignOut').classList.remove('hidden');

    auth.onAuthStateChanged(user => {
      if (!user) {
        clearFirestoreListeners();
        currentUser = null; currentUserDoc = null;
        state = createCleanState();
        renderAll();
        document.getElementById('authOverlay').classList.remove('hidden');
        document.getElementById('maintenanceOverlay').classList.add('hidden');
        document.getElementById('noAccessOverlay').classList.add('hidden');
      } else {
        currentUser = { email: user.email, displayName: user.displayName || user.email };
        document.getElementById('userEmailLabel').textContent = currentUser.email;
        document.getElementById('authOverlay').classList.add('hidden');
        attachUserScopedListeners(user.email);
      }
    });
  } catch (e) { useFirebase = false; }
}
