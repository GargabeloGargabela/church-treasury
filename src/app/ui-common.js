'use strict';

/* Toast / confirm dialog / modals / tab switching. */

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 2800);
}

function openConfirm(title, message, onOk) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;
  confirmCallback = onOk;
  document.getElementById('modalConfirm').classList.remove('hidden');
}

function closeAllModals() {
  ['modalOwnerPanel', 'modalServices', 'modalSettings', 'modalTrash', 'modalEditServant', 'modalEditTx', 'modalConfirm'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById('trashStep2Wrap').classList.add('hidden');
}


function switchTab(tabName) {
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  const target = document.getElementById(`tab-${tabName}`);
  if (target) target.classList.remove('hidden');
  document.querySelectorAll('.side-btn').forEach(btn => btn.classList.toggle('side-active', btn.dataset.tab === tabName));
  document.querySelectorAll('.mob-nav-btn').forEach(btn => {
    const act = btn.dataset.tab === tabName;
    btn.classList.toggle('mob-active', act);
    btn.classList.toggle('text-slate-500', !act);
  });
}
