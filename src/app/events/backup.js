'use strict';

/* App update, JSON backup and restore. */

function bindBackup() {
  document.getElementById('btnForceUpdateApp').addEventListener('click', async () => {
    showToast('جاري مسح الكاش وتحديث التطبيق...');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } catch (e) {}
    window.location.reload(true);
  });
  document.getElementById('btnBackupJson').addEventListener('click', () => { const b = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `نسخة_احتياطية_${todayISO()}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u); });
  document.getElementById('inputRestoreJson').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const p = JSON.parse(r.result);
        if (p && Array.isArray(p.services)) {
          state = p;
          if (useFirebase && isOwner() && db) {
            await fsSetDoc('config', 'app', { globalMaintenance: Boolean(p.globalMaintenance) });
            for (const s of (p.services || [])) await fsSetDoc('services', s.id, s);
            for (const u of (p.users || [])) if (u.email) await fsSetDoc('users', u.email.toLowerCase(), u);
            for (const sr of (p.servants || [])) await fsSetDoc('servants', sr.id, sr);
            for (const tx of (p.transactions || [])) await fsSetDoc('transactions', tx.id, tx);
            for (const tr of (p.trash || [])) await fsSetDoc('trash', tr.id, tr);
          }
          saveState(); renderAll(); closeAllModals(); showToast('تمت استعادة النسخة وحفظها بنجاح');
        }
      } catch (err) { showToast('ملف غير صالح'); }
    };
    r.readAsText(f);
  });
}
