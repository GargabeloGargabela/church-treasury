'use strict';

/* Default month / year / date values for the forms. */

function bindFormDefaults() {
  const now = new Date(), curM = now.getMonth() + 1, curY = now.getFullYear();
  ['dueMonth', 'budgetMonth'].forEach(selId => {
    const sel = document.getElementById(selId);
    MONTHS_AR.forEach((mName, idx) => { const o = document.createElement('option'); o.value = idx + 1; o.textContent = mName; if (idx + 1 === curM) o.selected = true; sel.appendChild(o); });
  });
  document.getElementById('dueYear').value = curY; document.getElementById('budgetYear').value = curY;
  document.getElementById('dueAmount').value = getActiveService()?.defaultFee || 50;
  document.getElementById('dueDate').value = todayISO(); document.getElementById('budgetDate').value = todayISO();
  document.getElementById('donDate').value = todayISO(); document.getElementById('expDate').value = todayISO();
  const matrixYearSel = document.getElementById('matrixYearSelect');
  for (let y = curY - 2; y <= curY + 1; y++) { const o = document.createElement('option'); o.value = y; o.textContent = y; if (y === curY) o.selected = true; matrixYearSel.appendChild(o); }
}
