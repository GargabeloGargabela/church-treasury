'use strict';

/* Owner tools: maintenance mode, format service, user permissions, month lock. */

function bindOwnerTools() {
  document.getElementById('btnToggleGlobalMaint').addEventListener('click', () => {
    state.globalMaintenance = !state.globalMaintenance;
    fsSetDoc('config', 'app', { globalMaintenance: state.globalMaintenance });
    saveState(); renderOwnerPanel(); applyRoleVisibility();
    showToast(state.globalMaintenance ? 'تم تفعيل شاشة الصيانة لكل المستخدمين' : 'تم إيقاف وضع الصيانة العام');
  });

  document.getElementById('btnFormatActiveService').addEventListener('click', () => {
    const active = getActiveService(); if (!active) return;
    openConfirm('فرمتة الخدمة بالكامل', `تحذير: سيتم حذف جميع خدام ومعاملات "${active.name}" نهائياً. هل أنت متأكد؟`, () => {
      const id = active.id;
      state.servants.filter(s => s.serviceId === id).forEach(s => fsDeleteDoc('servants', s.id));
      state.transactions.filter(t => t.serviceId === id).forEach(t => fsDeleteDoc('transactions', t.id));
      (state.trash || []).filter(t => t.serviceId === id).forEach(t => fsDeleteDoc('trash', t.id));
      AppStore.formatServiceData(state, id);
      fsSetDoc('services', id, { lockedMonths: [] });
      saveState(); closeAllModals(); renderAll(); showToast(`تمت فرمتة "${active.name}" بنجاح`);
    });
  });

  document.getElementById('formAddUserPerm').addEventListener('submit', e => {
    e.preventDefault();
    const email = document.getElementById('permEmail').value.trim().toLowerCase();
    const oldEmail = document.getElementById('permEditingOldEmail').value.trim().toLowerCase();
    if (oldEmail && oldEmail !== email) { state.users = (state.users || []).filter(u => u.email.toLowerCase() !== oldEmail); fsDeleteDoc('users', oldEmail); }
    document.getElementById('permEditingOldEmail').value = '';
    const userObj = { email, name: document.getElementById('permName').value.trim(), role: document.getElementById('permRole').value, serviceIds: Array.from(document.querySelectorAll('input[name="permSrv"]:checked')).map(cb => cb.value), active: true };
    state.users = (state.users || []).filter(u => u.email.toLowerCase() !== email); state.users.push(userObj);
    fsSetDoc('users', email, userObj);
    document.getElementById('permEmail').value = ''; document.getElementById('permName').value = '';
    saveState(); renderOwnerPanel(); showToast(`تم حفظ صلاحية ${email}`);
  });

  document.getElementById('usersPermList').addEventListener('click', e => {
    const editBtn = e.target.closest('[data-edit-user-perm]');
    if (editBtn) {
      const u = (state.users || []).find(x => x.email.toLowerCase() === editBtn.dataset.editUserPerm.toLowerCase());
      if (!u) return;
      document.getElementById('permEditingOldEmail').value = u.email;
      document.getElementById('permEmail').value = u.email;
      document.getElementById('permName').value = u.name || '';
      document.getElementById('permRole').value = u.role || 'treasurer';
      document.querySelectorAll('input[name="permSrv"]').forEach(cb => { cb.checked = (u.serviceIds || []).includes(cb.value); });
      return;
    }
    const togBtn = e.target.closest('[data-toggle-user-perm]');
    if (togBtn) {
      const em = togBtn.dataset.toggleUserPerm.toLowerCase();
      const u = (state.users || []).find(x => x.email.toLowerCase() === em);
      if (!u) return;
      u.active = u.active === false ? true : false;
      fsSetDoc('users', em, u); saveState(); renderOwnerPanel();
      showToast(u.active ? `تم تفعيل ${em}` : `تم إيقاف ${em} (يظهر له شاشة صيانة)`);
      return;
    }
    const delBtn = e.target.closest('[data-del-user-perm]');
    if (delBtn) {
      const em = delBtn.dataset.delUserPerm.toLowerCase();
      state.users = (state.users || []).filter(u => u.email.toLowerCase() !== em);
      fsDeleteDoc('users', em); saveState(); renderOwnerPanel(); showToast('تم حذف الإيميل');
    }
  });

  document.getElementById('btnToggleMonthLock').addEventListener('click', () => {
    const active = getActiveService(); if (!active) return;
    const n = new Date(), key = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
    if (!Array.isArray(active.lockedMonths)) active.lockedMonths = [];
    if (active.lockedMonths.includes(key)) { active.lockedMonths = active.lockedMonths.filter(k => k !== key); showToast('تم فتح الشهر'); }
    else { active.lockedMonths.push(key); showToast('تم قفل الشهر 🔒'); }
    fsSetDoc('services', active.id, active); saveState(); renderAll();
  });
}
