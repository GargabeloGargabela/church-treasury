'use strict';

/* Who can see / write what. The rules live in src/services/permissions.js (unit-tested);
   these wrappers only plug in the current app state and user. */

function isOwner() {
  return AppPerm.isOwner(currentUser?.email, OWNER_EMAIL, useFirebase);
}

function getUserPerm() {
  return AppPerm.getUserPerm(state, currentUser?.email, OWNER_EMAIL, useFirebase, currentUserDoc);
}

function canWriteServiceId(serviceId) {
  return AppPerm.canWriteService(state, serviceId, currentUser?.email, OWNER_EMAIL, useFirebase, currentUserDoc);
}

function canWriteActiveService() {
  return canWriteServiceId(state.activeServiceId);
}

function shouldShowMaintenance() {
  return AppPerm.shouldShowMaintenance(state, currentUser?.email, OWNER_EMAIL, useFirebase, currentUserDoc);
}

function getVisibleServices() {
  return AppPerm.getVisibleServices(state, currentUser?.email, OWNER_EMAIL, useFirebase, currentUserDoc);
}

function getActiveService() {
  const visible = getVisibleServices();
  if (visible.length === 0) return null;
  let srv = visible.find(s => s.id === state.activeServiceId);
  if (!srv) { srv = visible[0]; state.activeServiceId = srv.id; }
  return srv;
}

const isMonthLocked = AppPerm.isMonthLocked;
const isDateInLockedMonth = AppPerm.isDateInLockedMonth;
