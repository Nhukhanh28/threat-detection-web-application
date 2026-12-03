// CSV download for the Historical Reports page. A single scan's PDF is the Detection Report
// page itself (ScanResultPage), so History and the report always give the same document.
import { historyToCsv } from './historyFormat.js';

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function exportHistoryCsv(scans, filename = 'scan-history.csv') {
  // The BOM makes Excel open the file as UTF-8 (en dashes, accents)
  saveBlob(new Blob(['﻿', historyToCsv(scans)], { type: 'text/csv;charset=utf-8' }), filename);
}
