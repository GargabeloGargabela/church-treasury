(function (root) {
  'use strict';

  function isOwner(currentEmail, ownerEmail, useFirebase) {
    if (!useFirebase) return true;
    return String(currentEmail || '').toLowerCase() === String(ownerEmail || '').toLowerCase();
  }

  function getUserPerm(state, currentEmail, ownerEmail, useFirebase, currentUserDoc) {
    if (isOwner(currentEmail, ownerEmail, useFirebase)) {
      return { role: 'owner', serviceIds: (state.services || []).map(s => s.id), active: true, exists: true };
    }
    if (currentUserDoc && typeof currentUserDoc === 'object') {
      return currentUserDoc;
    }
    const email = String(currentEmail || '').toLowerCase();
    const found = (state.users || []).find(u => String(u.email || '').toLowerCase() === email);
    return found || { role: 'none', serviceIds: [], active: true, exists: false };
  }

  function getVisibleServices(state, currentEmail, ownerEmail, useFirebase, currentUserDoc) {
    const allServices = state.services || [];
    if (isOwner(currentEmail, ownerEmail, useFirebase)) return allServices;
    const perm = getUserPerm(state, currentEmail, ownerEmail, useFirebase, currentUserDoc);
    if (!perm || perm.exists === false || perm.active === false) return [];
    const allowed = perm.serviceIds || [];
    if (!allowed.length) return [];
    return allServices.filter(s => allowed.includes(s.id));
  }

  function canWriteService(state, serviceId, currentEmail, ownerEmail, useFirebase, currentUserDoc) {
    if (isOwner(currentEmail, ownerEmail, useFirebase)) return true;
    const perm = getUserPerm(state, currentEmail, ownerEmail, useFirebase, currentUserDoc);
    return perm.exists !== false && perm.active !== false && perm.role === 'treasurer' && (perm.serviceIds || []).includes(serviceId);
  }

  function canManageServices(currentEmail, ownerEmail, useFirebase) {
    return isOwner(currentEmail, ownerEmail, useFirebase);
  }

  function canFormatService(currentEmail, ownerEmail, useFirebase) {
    return isOwner(currentEmail, ownerEmail, useFirebase);
  }

  function shouldShowMaintenance(state, currentEmail, ownerEmail, useFirebase, currentUserDoc) {
    if (isOwner(currentEmail, ownerEmail, useFirebase)) return false;
    if (state.globalMaintenance) return true;
    const perm = getUserPerm(state, currentEmail, ownerEmail, useFirebase, currentUserDoc);
    // Only show maintenance for an explicitly paused user doc, NEVER for an unlinked user without a doc
    return Boolean(perm && perm.exists !== false && perm.active === false);
  }

  function isMonthLocked(service, month, year) {
    if (!service || !Array.isArray(service.lockedMonths)) return false;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    return service.lockedMonths.includes(key);
  }

  function isDateInLockedMonth(service, dateStr) {
    if (!dateStr || !service || !Array.isArray(service.lockedMonths)) return false;
    const parts = String(dateStr).split('-');
    if (parts.length < 2) return false;
    return service.lockedMonths.includes(`${parts[0]}-${parts[1]}`);
  }

  const Permissions = {
    isOwner, getUserPerm, getVisibleServices, canWriteService,
    canManageServices, canFormatService, shouldShowMaintenance,
    isMonthLocked, isDateInLockedMonth
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Permissions;
  else { root.ChurchApp = root.ChurchApp || {}; root.ChurchApp.Permissions = Permissions; }
})(typeof window !== 'undefined' ? window : globalThis);
