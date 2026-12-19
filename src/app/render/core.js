'use strict';

/* Role visibility, service theme, selectors and dropdowns. */

function applyRoleVisibility() {
  const maint = shouldShowMaintenance();
  document.getElementById('maintenanceOverlay').classList.toggle('hidden', !maint);
  document.getElementById('btnMaintSignOut').classList.toggle('hidden', !useFirebase);

  const owner = isOwner();
  const visible = getVisibleServices();
  const noAccess = !maint && useFirebase && !owner && visible.length === 0;
  document.getElementById('noAccessOverlay').classList.toggle('hidden', !noAccess);
  document.getElementById('noAccessEmail').textContent = currentUser?.email || '';

  const writable = canWriteActiveService();
  document.querySelectorAll('.owner-only').forEach(el => el.classList.toggle('hidden', !owner));
  document.querySelectorAll('.write-only').forEach(el => el.classList.toggle('hidden', !writable));
  document.getElementById('viewerNotice').classList.toggle('hidden', writable || visible.length === 0);

  const hasServices = visible.length > 0;
  document.getElementById('emptyServicesState').classList.toggle('hidden', hasServices || !owner);
  document.getElementById('serviceBanner').classList.toggle('hidden', !hasServices);
}

function darkenHex(hex, amount) {
  try {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.max(0, ((num >> 16) & 255) - amount), g = Math.max(0, ((num >> 8) & 255) - amount), b = Math.max(0, (num & 255) - amount);
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  } catch (e) { return '#115e59'; }
}

function applyServiceTheme(service) {
  if (!service) return;
  const primary = safeColor(service.primaryColor, '#0f766e');
  const accent = safeColor(service.accentColor, '#f59e0b');
  const logo = safeLogoUrl(service.logoDataUrl);
  document.documentElement.style.setProperty('--srv-primary', primary);
  document.documentElement.style.setProperty('--srv-primary-dark', darkenHex(primary, 18));
  document.documentElement.style.setProperty('--srv-accent', accent);
  const hWrap = document.getElementById('headerLogoWrap');
  const bWrap = document.getElementById('bannerLogoWrap');
  if (logo) {
    hWrap.innerHTML = `<img src="${logo}" alt="لوجو" class="w-full h-full object-cover" />`;
    bWrap.innerHTML = `<img src="${logo}" alt="" class="w-full h-full object-cover" />`;
  } else {
    hWrap.innerHTML = '⛪';
    bWrap.innerHTML = `<span class="w-2.5 h-2.5 rounded-full srv-btn-primary inline-block"></span>`;
  }
}

function renderServiceSelector() {
  const sel = document.getElementById('serviceSelector');
  const visible = getVisibleServices();
  sel.innerHTML = '';
  if (visible.length === 0) {
    sel.innerHTML = '<option value="" class="text-slate-900">لا توجد خدمات</option>';
    return;
  }
  visible.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id; opt.textContent = s.name; opt.className = 'text-slate-900';
    if (s.id === state.activeServiceId) opt.selected = true;
    sel.appendChild(opt);
  });
  const active = getActiveService();
  if (!active) return;
  const srvs = getServiceServants(active.id);
  document.getElementById('activeServiceTitle').textContent = active.name;
  document.getElementById('activeServiceFeeBadge').textContent = `الشهرية: ${formatMoney(active.defaultFee)}`;
  document.getElementById('activeServiceMeta').textContent = `الخدام النشطون: ${srvs.filter(s => s.active !== false).length} من ${srvs.length}`;
  const now = new Date();
  const locked = isMonthLocked(active, now.getMonth() + 1, now.getFullYear());
  document.getElementById('activeMonthLockBadge').classList.toggle('hidden', !locked);
  const lockBtn = document.getElementById('btnToggleMonthLock');
  if (lockBtn) lockBtn.textContent = locked ? 'فتح الشهر 🔓' : 'قفل الشهر 🔒';
  applyServiceTheme(active);
}

function renderServantDropdowns() {
  const active = getActiveService();
  const dueSel = document.getElementById('dueServantId');
  const donSel = document.getElementById('donServantId');
  if (!active) { dueSel.innerHTML = ''; donSel.innerHTML = ''; return; }
  const srvs = getServiceServants(active.id).filter(s => s.active !== false);
  const m = Number(document.getElementById('dueMonth').value) || (new Date().getMonth() + 1);
  const y = Number(document.getElementById('dueYear').value) || new Date().getFullYear();
  dueSel.innerHTML = ''; donSel.innerHTML = '';
  if (srvs.length === 0) {
    dueSel.innerHTML = '<option value="">أضف خداماً نشطين أولاً</option>';
    donSel.innerHTML = '<option value="">لا يوجد خدام نشطين</option>';
  } else {
    srvs.forEach(s => {
      const paid = state.transactions.some(t => t.serviceId === active.id && t.type === 'due' && t.servantId === s.id && Number(t.month) === m && Number(t.year) === y);
      const o1 = document.createElement('option'); o1.value = s.id; o1.textContent = paid ? `${s.name} (مدفوع ✓)` : s.name; dueSel.appendChild(o1);
      const o2 = document.createElement('option'); o2.value = s.id; o2.textContent = s.name; donSel.appendChild(o2);
    });
  }
  updateDueStatusHint();
}

function updateDueStatusHint() {
  const hint = document.getElementById('dueStatusHint');
  const active = getActiveService();
  const sid = document.getElementById('dueServantId').value;
  const m = Number(document.getElementById('dueMonth').value);
  const y = Number(document.getElementById('dueYear').value);
  if (!sid || !active) { hint.classList.add('hidden'); return; }
  const existing = state.transactions.find(t => t.serviceId === active.id && t.type === 'due' && t.servantId === sid && Number(t.month) === m && Number(t.year) === y);
  if (existing) {
    hint.textContent = `تنبيه: تم تسجيل شهرية ${MONTHS_AR[m - 1]} ${y} بتاريخ ${existing.date} (${formatMoney(existing.amount)}).`;
    hint.className = 'text-xs font-semibold px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200';
  } else { hint.classList.add('hidden'); }
}
