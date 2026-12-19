'use strict';

/* Tabs, service selector, sign-in / sign-out buttons. */

function bindNavigation() {
  document.querySelectorAll('.side-btn, .mob-nav-btn').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  document.querySelectorAll('.quick-nav').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.quickTab)));

  document.getElementById('serviceSelector').addEventListener('change', e => {
    state.activeServiceId = e.target.value;
    document.getElementById('dueAmount').value = getActiveService()?.defaultFee || 50;
    saveState(); renderAll();
  });

  document.getElementById('btnGoogleSignIn').addEventListener('click', () => {
    if (!auth) return;
    const provider = new firebase.auth.GoogleAuthProvider();
    auth.signInWithPopup(provider).catch(() => auth.signInWithRedirect(provider));
  });
  ['btnSignOut', 'btnMaintSignOut', 'btnNoAccessSignOut'].forEach(id => {
    document.getElementById(id).addEventListener('click', () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      if (auth) auth.signOut();
    });
  });
}
