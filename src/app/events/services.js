'use strict';

/* Service branding screen: name, fee, colors, logo, delete. */

let pendingServiceLogo = '';
function resetServiceForm() {
  document.getElementById('editServiceId').value = ''; document.getElementById('serviceFormTitle').textContent = 'إضافة خدمة جديدة';
  document.getElementById('btnSubmitServiceForm').textContent = '+ إضافة الخدمة'; document.getElementById('btnCancelEditService').classList.add('hidden');
  document.getElementById('newServiceName').value = ''; document.getElementById('newServiceFee').value = '';
  document.getElementById('newServiceColor1').value = '#0f766e'; document.getElementById('newServiceColor2').value = '#f59e0b';
  pendingServiceLogo = ''; document.getElementById('newServiceLogoPreviewWrap').classList.add('hidden');
}

function bindServices() {
  document.getElementById('newServiceLogoInput').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); const sc = Math.min(1, 160 / Math.max(img.width, img.height)); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); pendingServiceLogo = c.toDataURL('image/png'); document.getElementById('newServiceLogoPreview').src = pendingServiceLogo; document.getElementById('newServiceLogoPreviewWrap').classList.remove('hidden'); document.getElementById('newServiceLogoPreviewWrap').classList.add('flex'); }; img.src = r.result; }; r.readAsDataURL(f);
  });
  document.getElementById('btnClearServiceLogo').addEventListener('click', () => { pendingServiceLogo = ''; document.getElementById('newServiceLogoPreviewWrap').classList.add('hidden'); });
  document.getElementById('btnCancelEditService').addEventListener('click', () => { resetServiceForm(); renderServicesModal(); });

  document.getElementById('formAddService').addEventListener('submit', e => {
    e.preventDefault();
    const editId = document.getElementById('editServiceId').value, name = document.getElementById('newServiceName').value.trim(), fee = Number(document.getElementById('newServiceFee').value) || 50;
    const primaryColor = safeColor(document.getElementById('newServiceColor1').value, '#0f766e'), accentColor = safeColor(document.getElementById('newServiceColor2').value, '#f59e0b');
    const logoDataUrl = safeLogoUrl(pendingServiceLogo);
    if (!name) return;
    if (editId && !canWriteServiceId(editId)) { showToast('ليس لديك صلاحية تعديل هذه الخدمة'); return; }
    if (editId) {
      const srv = state.services.find(x => x.id === editId);
      if (srv) {
        const patch = { name, defaultFee: fee, primaryColor, accentColor, logoDataUrl };
        Object.assign(srv, patch);
        fsSetDoc('services', srv.id, patch);
        showToast(`تم تعديل "${srv.name}"`);
      }
    } else if (isOwner()) {
      const id = uid('srv'), srv = { id, name, defaultFee: fee, primaryColor, accentColor, logoDataUrl, lockedMonths: [] };
      state.services.push(srv); state.activeServiceId = id; fsSetDoc('services', id, srv); showToast(`تمت إضافة "${name}"`);
    }
    resetServiceForm(); saveState(); renderServicesModal(); renderAll();
  });

  document.getElementById('servicesModalList').addEventListener('click', e => {
    const uBtn = e.target.closest('[data-use-service]'), eBtn = e.target.closest('[data-edit-service]'), dBtn = e.target.closest('[data-del-service]');
    if (eBtn) {
      const srv = state.services.find(s => s.id === eBtn.dataset.editService); if (!srv) return;
      document.getElementById('formAddService').classList.remove('hidden');
      document.getElementById('newServiceName').disabled = false;
      document.getElementById('newServiceFee').disabled = false;
      document.getElementById('editServiceId').value = srv.id; document.getElementById('serviceFormTitle').textContent = `تعديل: ${srv.name}`;
      document.getElementById('btnSubmitServiceForm').textContent = 'حفظ التعديلات'; document.getElementById('btnCancelEditService').classList.remove('hidden');
      document.getElementById('newServiceName').value = srv.name; document.getElementById('newServiceFee').value = srv.defaultFee;
      document.getElementById('newServiceColor1').value = safeColor(srv.primaryColor, '#0f766e'); document.getElementById('newServiceColor2').value = safeColor(srv.accentColor, '#f59e0b');
      pendingServiceLogo = safeLogoUrl(srv.logoDataUrl);
      if (pendingServiceLogo) { document.getElementById('newServiceLogoPreview').src = pendingServiceLogo; document.getElementById('newServiceLogoPreviewWrap').classList.remove('hidden'); document.getElementById('newServiceLogoPreviewWrap').classList.add('flex'); }
    } else if (uBtn) { state.activeServiceId = uBtn.dataset.useService; saveState(); renderAll(); closeAllModals(); }
    else if (dBtn) {
      const sid = dBtn.dataset.delService;
      openConfirm('حذف الخدمة', 'هل تريد حذف هذه الخدمة وجميع خدامها ومعاملاتها نهائياً؟', () => {
        const removed = AppStore.deleteServiceCascade(state, sid);
        removed.removedServantIds.forEach(id => fsDeleteDoc('servants', id));
        removed.removedTxIds.forEach(id => fsDeleteDoc('transactions', id));
        removed.removedTrashIds.forEach(id => fsDeleteDoc('trash', id));
        removed.updatedUsers.forEach(u => fsSetDoc('users', u.email.toLowerCase(), u));
        fsDeleteDoc('services', sid);
        saveState(); renderServicesModal(); renderAll();
      });
    }
  });
}
