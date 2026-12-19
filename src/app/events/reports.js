'use strict';

/* Ledger filters, print, Excel export and Google Sheets sync. */

function bindReports() {
  ['filterType', 'filterFrom', 'filterTo', 'filterQuery'].forEach(id => document.getElementById(id).addEventListener('input', renderLedger));
  document.getElementById('btnResetFilters').addEventListener('click', () => { document.getElementById('filterType').value = 'all'; document.getElementById('filterFrom').value = ''; document.getElementById('filterTo').value = ''; document.getElementById('filterQuery').value = ''; renderLedger(); });
  document.getElementById('btnPrintReport').addEventListener('click', printMonthlyReport);
  document.getElementById('btnExportExcel').addEventListener('click', () => exportExcel('service'));
  document.getElementById('btnExportAllExcel').addEventListener('click', () => exportExcel('all'));
  document.getElementById('btnExportFilteredExcel').addEventListener('click', () => exportExcel('filtered'));
  document.getElementById('btnSyncSheets').addEventListener('click', syncToGoogleSheets);
  document.getElementById('btnSaveAndSyncSheets').addEventListener('click', () => {
    const url = document.getElementById('sheetsUrlInput').value.trim();
    const token = document.getElementById('sheetsTokenInput').value.trim();
    saveSheetsCfg({ ...getSheetsCfg(), url, token });
    state.sheetsSyncUrl = url; state.sheetsSyncToken = token; saveState(); syncToGoogleSheets();
  });
  document.getElementById('btnCopyGasCode').addEventListener('click', () => { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(GAS_SCRIPT_TEMPLATE).then(() => showToast('تم نسخ الكود')).catch(() => {}); });
}
