const SECRET_TOKEN = 'church2026'; // غيّر الرمز السري حسب رغبتك وطابقه مع التطبيق

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    if (SECRET_TOKEN && payload.token !== SECRET_TOKEN) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unauthorized' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const mapping = [
      { key: 'summary', title: 'ملخص الخدمة' },
      { key: 'transactions', title: 'سجل المعاملات' },
      { key: 'matrix', title: 'شهريات الخدام' }
    ];

    mapping.forEach(item => {
      const rows = payload.sheets && payload.sheets[item.key];
      if (!rows || !rows.length) return;
      let sheet = ss.getSheetByName(item.title);
      if (!sheet) sheet = ss.insertSheet(item.title);
      sheet.setRightToLeft(true);
      sheet.clearContents();
      const maxCols = Math.max(...rows.map(r => r.length));
      const normalized = rows.map(r => {
        const copy = r.slice();
        while (copy.length < maxCols) copy.push('');
        return copy;
      });
      sheet.getRange(1, 1, normalized.length, maxCols).setValues(normalized);
      sheet.getRange(1, 1, 1, maxCols).setFontWeight('bold');
      sheet.autoResizeColumns(1, maxCols);
    });

    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedAt: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
