'use strict';

/* Trash log (restore / purge). */

function bindTrash() {
  document.getElementById('btnStep1Trash').addEventListener('click', () => document.getElementById('trashStep2Wrap').classList.remove('hidden'));
  document.getElementById('btnStep2Trash').addEventListener('click', () => { closeAllModals(); renderTrashList(); document.getElementById('modalTrash').classList.remove('hidden'); });
  document.getElementById('trashList').addEventListener('click', e => {
    const rBtn = e.target.closest('[data-restore-tx]'), pBtn = e.target.closest('[data-purge-tx]');
    if (rBtn) {
      const item = AppStore.restoreTransaction(state, rBtn.dataset.restoreTx);
      if (item) { fsSetDoc('transactions', item.id, item); fsDeleteDoc('trash', item.id); saveState(); renderTrashList(); renderAll(); showToast('تمت الاستعادة'); }
    } else if (pBtn) {
      const id = pBtn.dataset.purgeTx; state.trash = (state.trash || []).filter(t => t.id !== id); fsDeleteDoc('trash', id); saveState(); renderTrashList(); showToast('تم الحذف النهائي');
    }
  });
}
