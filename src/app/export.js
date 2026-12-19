'use strict';

/* Excel / print / Google Sheets export. */

function buildServiceWorkbookData(service) {
  const txs = getServiceTransactions(service.id), srvs = getServiceServants(service.id), totals = computeServiceTotals(service.id);
  const year = Number(document.getElementById('matrixYearSelect').value) || new Date().getFullYear();
  const summaryRows = [['تقرير مالي - ' + service.name], ['تاريخ التصدير', todayISO()], ['الشهرية الافتراضية', service.defaultFee], ['الرصيد الافتتاحي', totals.opening], ['الشهريات', totals.dues], ['ميزانية الكنيسة', totals.budget], ['التبرعات', totals.donations], ['المصاريف', totals.expenses], ['الرصيد الحالي', totals.balance]];
  const txRows = [['التاريخ', 'النوع', 'الاسم / البيان', 'التصنيف', 'الشهر', 'السنة', 'المبلغ', 'ملاحظات', 'تاريخ الإضافة', 'تاريخ التعديل']];
  txs.forEach(t => txRows.push([t.date || '', t.type, txLabel(t), t.category || '', t.month ? MONTHS_AR[t.month - 1] : '', t.year || '', t.type === 'expense' ? -(Number(t.amount) || 0) : (Number(t.amount) || 0), t.notes || '', t.createdAt || '', t.updatedAt || '']));
  const matrixRows = [['اسم الخادم', ...MONTHS_AR, `إجمالي ${year}`]];
  srvs.forEach(s => {
    let sum = 0; const row = [s.name];
    for (let m = 1; m <= 12; m++) { const f = txs.find(t => t.type === 'due' && t.servantId === s.id && Number(t.month) === m && Number(t.year) === year); const v = f ? Number(f.amount) || 0 : 0; sum += v; row.push(v || ''); }
    row.push(sum); matrixRows.push(row);
  });
  return { summaryRows, txRows, matrixRows };
}

function exportExcel(mode) {
  const active = getActiveService(); if (!active) { showToast('اختر خدمة أولاً'); return; }
  const filename = mode === 'all' ? `تقرير_كل_الخدمات_${todayISO()}.xlsx` : `تقرير_${active.name.replace(/\s+/g, '_')}_${todayISO()}.xlsx`;
  if (typeof XLSX !== 'undefined' && XLSX.utils) {
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    if (mode === 'all') {
      const ov = [['اسم الخدمة', 'الشهريات', 'ميزانية الكنيسة', 'التبرعات', 'المصاريف', 'الرصيد']];
      getVisibleServices().forEach(s => { const st = computeServiceTotals(s.id); ov.push([s.name, st.dues, st.budget, st.donations, st.expenses, st.balance]); });
      const wsOv = XLSX.utils.aoa_to_sheet(ov); wsOv['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, wsOv, 'ملخص الخدمات');
    } else if (mode === 'filtered') {
      const txRows = [['التاريخ', 'النوع', 'الاسم / البيان', 'المبلغ', 'تاريخ الإضافة', 'تاريخ التعديل']];
      getFilteredLedger().forEach(t => txRows.push([t.date || '', t.type, txLabel(t), t.type === 'expense' ? -(Number(t.amount) || 0) : (Number(t.amount) || 0), t.createdAt || '', t.updatedAt || '']));
      const ws = XLSX.utils.aoa_to_sheet(txRows); ws['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, ws, 'السجل المفلتر');
    } else {
      const d = buildServiceWorkbookData(active);
      const ws1 = XLSX.utils.aoa_to_sheet(d.summaryRows), ws2 = XLSX.utils.aoa_to_sheet(d.txRows), ws3 = XLSX.utils.aoa_to_sheet(d.matrixRows);
      ws1['!views'] = [{ RTL: true }]; ws2['!views'] = [{ RTL: true }]; ws3['!views'] = [{ RTL: true }];
      XLSX.utils.book_append_sheet(wb, ws1, 'ملخص الخدمة'); XLSX.utils.book_append_sheet(wb, ws2, 'سجل المعاملات'); XLSX.utils.book_append_sheet(wb, ws3, 'شهريات الخدام');
    }
    XLSX.writeFile(wb, filename); showToast('تم تصدير Excel بنجاح'); return;
  }
  const csvLines = buildServiceWorkbookData(active).txRows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename.replace('.xlsx', '.csv');
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

function printMonthlyReport() {
  const active = getActiveService(); if (!active) return;
  const totals = computeServiceTotals(active.id), txs = getServiceTransactions(active.id), now = new Date();
  document.getElementById('printReportArea').innerHTML = `<div style="direction:rtl;font-family:Cairo,sans-serif;"><div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f766e;padding-bottom:12px;margin-bottom:16px;"><div><h1 style="font-size:22px;font-weight:800;margin:0;">تقرير مالي — ${escapeHtml(active.name)}</h1><p style="font-size:12px;color:#475569;margin:4px 0 0;">شهر ${MONTHS_AR[now.getMonth()]} ${now.getFullYear()} • تاريخ الطباعة: ${todayISO()}</p></div>${safeLogoUrl(active.logoDataUrl) ? `<img src="${safeLogoUrl(active.logoDataUrl)}" style="width:60px;height:60px;border-radius:10px;object-fit:cover;" />` : ''}</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px;"><div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><strong>الرصيد</strong><div>${formatMoney(totals.balance)}</div></div><div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><strong>الشهريات</strong><div>${formatMoney(totals.dues)}</div></div><div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><strong>ميزانية + تبرعات</strong><div>${formatMoney(totals.budget + totals.donations)}</div></div><div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><strong>المصاريف</strong><div>${formatMoney(totals.expenses)}</div></div></div><table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="background:#f1f5f9;"><th style="border:1px solid #cbd5e1;padding:6px;">التاريخ</th><th style="border:1px solid #cbd5e1;padding:6px;">النوع</th><th style="border:1px solid #cbd5e1;padding:6px;">البيان</th><th style="border:1px solid #cbd5e1;padding:6px;">المبلغ</th></tr></thead><tbody>${txs.slice(0, 40).map(t => `<tr><td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(t.date || '')}</td><td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(t.category || t.type)}</td><td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(txLabel(t))}</td><td style="border:1px solid #cbd5e1;padding:6px;">${t.type === 'expense' ? '-' : '+'}${formatMoney(t.amount)}</td></tr>`).join('')}</tbody></table><div style="margin-top:32px;display:flex;justify-content:space-between;font-size:12px;"><div>توقيع أمين الصندوق: ______________________</div><div>توقيع أمين الخدمة: ______________________</div></div></div>`;
  window.print();
}

const GAS_SCRIPT_TEMPLATE = `const SECRET_TOKEN = 'church2026';\nfunction doPost(e){try{const p=JSON.parse(e.postData.contents);if(SECRET_TOKEN&&p.token!==SECRET_TOKEN)return ContentService.createTextOutput(JSON.stringify({ok:false,error:'Unauthorized'})).setMimeType(ContentService.MimeType.JSON);const ss=SpreadsheetApp.getActiveSpreadsheet();[{k:'summary',t:'ملخص الخدمة'},{k:'transactions',t:'سجل المعاملات'},{k:'matrix',t:'شهريات الخدام'}].forEach(i=>{const rows=p.sheets&&p.sheets[i.k];if(!rows||!rows.length)return;let sh=ss.getSheetByName(i.t)||ss.insertSheet(i.t);sh.setRightToLeft(true);sh.clearContents();const mc=Math.max(...rows.map(r=>r.length));const n=rows.map(r=>{const c=r.slice();while(c.length<mc)c.push('');return c;});sh.getRange(1,1,n.length,mc).setValues(n);sh.getRange(1,1,1,mc).setFontWeight('bold');sh.autoResizeColumns(1,mc);});return ContentService.createTextOutput(JSON.stringify({ok:true})).setMimeType(ContentService.MimeType.JSON);}catch(err){return ContentService.createTextOutput(JSON.stringify({ok:false,error:err.message})).setMimeType(ContentService.MimeType.JSON);}}`;

const SHEETS_CFG_KEY = 'church_treasury_sheets_cfg_v1';
function getSheetsCfg() {
  try { return JSON.parse(localStorage.getItem(SHEETS_CFG_KEY) || '{}'); } catch (e) { return {}; }
}
function saveSheetsCfg(cfg) {
  try { localStorage.setItem(SHEETS_CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
}

async function syncToGoogleSheets() {
  const active = getActiveService(); if (!active) return;
  const cfg = getSheetsCfg();
  const url = (cfg.url || state.sheetsSyncUrl || '').trim();
  const token = (cfg.token || state.sheetsSyncToken || '').trim();
  if (!url) { document.getElementById('modalSettings').classList.remove('hidden'); showToast('أدخل رابط Google Apps Script أولاً'); return; }
  const btn = document.getElementById('btnSyncSheets'); btn.disabled = true;
  try {
    const data = buildServiceWorkbookData(active);
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token, serviceName: active.name, sheets: { summary: data.summaryRows, transactions: data.txRows, matrix: data.matrixRows } }) });
    const ts = nowDateTimeISO();
    saveSheetsCfg({ url, token, lastSync: ts });
    state.sheetsLastSync = ts; saveState();
    document.getElementById('sheetsLastSyncLabel').textContent = `آخر مزامنة: ${ts}`;
    showToast(`تم تحديث Google Sheets لخدمة "${active.name}"`);
  } catch (err) { showToast('تعذر الاتصال بـ Google Sheets'); } finally { btn.disabled = false; }
}
