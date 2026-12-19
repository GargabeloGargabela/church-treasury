'use strict';

/* Carry-over balance and WhatsApp share. */

function bindQuickActions() {
  document.getElementById('btnCarryoverBalance').addEventListener('click', () => {
    const active = getActiveService(); if (!active) return;
    const totals = computeServiceTotals(active.id); if (totals.balance <= 0) { showToast('الرصيد غير موجب'); return; }
    // Carry-over deletes the whole period, so a treasurer must not be able to erase a locked month.
    if (!isOwner() && state.transactions.some(t => t.serviceId === active.id && isDateInLockedMonth(active, t.date))) {
      showToast('يوجد معاملات في شهر مقفول — الترحيل متاح للمالك فقط'); return;
    }
    openConfirm('ترحيل رصيد افتتاحي', `سيتم ترحيل الرصيد الحالي (${formatMoney(totals.balance)}) كرصيد افتتاحي لفترة جديدة، وتصفير معاملات الفترة السابقة لهذه الخدمة. متابعة؟`, () => {
      const res = AppStore.carryoverServiceBalance(state, active.id, currentUser?.email || '');
      if (!res) return;
      res.removedIds.forEach(id => fsDeleteDoc('transactions', id));
      fsSetDoc('transactions', res.openingTx.id, res.openingTx);
      saveState(); renderAll(); showToast('تم ترحيل الرصيد بدون مضاعفة');
    });
  });

  document.getElementById('btnWhatsappShare').addEventListener('click', () => {
    const active = getActiveService(); if (!active) return;
    const totals = computeServiceTotals(active.id), srvs = getServiceServants(active.id).filter(s => s.active !== false), now = new Date(), curM = now.getMonth() + 1, curY = now.getFullYear();
    const paid = srvs.filter(s => state.transactions.some(t => t.serviceId === active.id && t.type === 'due' && t.servantId === s.id && Number(t.month) === curM && Number(t.year) === curY)).length;
    const msg = `📊 *ملخص مالي — ${active.name}*\n📅 ${MONTHS_AR[curM - 1]} ${curY}\n\n💰 الرصيد: *${formatMoney(totals.balance)}*\n✅ الشهريات: ${formatMoney(totals.dues)} (${paid}/${srvs.length})\n🏛️ ميزانية الكنيسة: ${formatMoney(totals.budget)}\n🤝 التبرعات: ${formatMoney(totals.donations)}\n💸 المصاريف: ${formatMoney(totals.expenses)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).catch(() => {});
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });
}
