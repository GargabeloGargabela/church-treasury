'use strict';

/* Open / close of the owner panel, services and settings modals + confirm dialog. */

function bindModals() {
  ['btnOwnerPanelSide', 'btnOwnerPanelMob'].forEach(id => document.getElementById(id).addEventListener('click', () => { renderOwnerPanel(); document.getElementById('modalOwnerPanel').classList.remove('hidden'); }));
  ['btnManageServicesSide', 'btnManageServicesMob', 'btnEmptyAddService'].forEach(id => document.getElementById(id).addEventListener('click', () => { renderServicesModal(); document.getElementById('modalServices').classList.remove('hidden'); }));
  document.getElementById('btnSettingsModal').addEventListener('click', () => {
    const cfg = getSheetsCfg();
    document.getElementById('sheetsUrlInput').value = cfg.url || state.sheetsSyncUrl || '';
    document.getElementById('sheetsTokenInput').value = cfg.token || state.sheetsSyncToken || 'church2026';
    const last = cfg.lastSync || state.sheetsLastSync;
    document.getElementById('sheetsLastSyncLabel').textContent = last ? `آخر مزامنة: ${last}` : '';
    document.getElementById('modalSettings').classList.remove('hidden');
  });
  document.querySelectorAll('.close-modal').forEach(b => b.addEventListener('click', closeAllModals));
  document.getElementById('confirmCancel').addEventListener('click', closeAllModals);
  document.getElementById('confirmOk').addEventListener('click', () => { if (confirmCallback) confirmCallback(); confirmCallback = null; closeAllModals(); });
}
