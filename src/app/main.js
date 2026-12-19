'use strict';

/* Entry point: wires every feature and starts the app. */

function init() {
  bindFormDefaults();
  bindNavigation();
  bindModals();
  bindOwnerTools();
  bindTrash();
  bindServices();
  bindEntryForms();
  bindQuickActions();
  bindTableActions();
  bindReports();
  bindBackup();
  initFirebaseIfConfigured();
  switchTab('dashboard');
  renderAll();
}

window.addEventListener('DOMContentLoaded', init);
