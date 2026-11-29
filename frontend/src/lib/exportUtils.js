// CSV and PDF downloads for the Historical Reports page.
// jsPDF is loaded only when a PDF is requested, so it does not slow down the first page load.
import { channelLabel, resultBadge } from '../dashboard/metrics.js';
import { dateParts, historyToCsv, sourceInfo, statusBadge } from './historyFormat.js';

const NAVY = [31, 52, 66];
const TEAL = [47, 127, 134];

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

function percent(value) {
  return Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : 'Not available';
}

// One-scan Detection Report: summary, model votes, class probabilities and explanation signals
export async function downloadScanReportPdf(scan, result) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF();
  const { date, time } = dateParts(scan.created_at);
  const source = sourceInfo(scan.channel);
  const table = (startY, head, body) => {
    autoTable(doc, {
      startY,
      head: [head],
      body,
      headStyles: { fillColor: TEAL },
      styles: { fontSize: 9, textColor: NAVY },
      margin: { left: 14, right: 14 },
    });
    return doc.lastAutoTable.finalY + 10;
  };

  doc.setTextColor(...NAVY);
  doc.setFontSize(18);
  doc.text('Detection Report', 14, 20);
  doc.setFontSize(10);
  doc.text(`Web-Based Detection of Banking Spam and Malware · scanned ${date} ${time}`, 14, 27);

  let y = table(34, ['Field', 'Value'], [
    ['Scan ID', scan.id],
    ['Source', source.detail ? `${source.label} (${source.detail})` : channelLabel(scan.channel)],
    ['Result', resultBadge(result.label).text],
    ['Status', statusBadge(result).text],
    ['Risk score', result.risk_score ?? 'Not available'],
    ['Trust score', result.trust_score ?? 'Not available'],
    ['Confidence', percent(result.confidence)],
    ...(result.category ? [['Malware family', result.category]] : []),
  ]);

  const models = Array.isArray(result.models) ? result.models : [];
  if (models.length) {
    y = table(y, ['Model', 'Weight', 'Vote', 'Threat probability'], models.map((m) => [
      m.name ?? m.key, percent(m.weight), m.label, percent(m.threat_score),
    ]));
  }

  const probabilities = Object.entries(result.class_probabilities ?? {});
  if (probabilities.length) {
    y = table(y, ['Class', 'Probability'], probabilities.map(([label, p]) => [label, percent(p)]));
  }

  const features = Array.isArray(result.top_features) ? result.top_features : [];
  if (features.length) {
    y = table(y, ['Signal', 'Pushes towards', 'Contribution'], features.map((f) => [
      f.display_name || f.feature,
      f.direction === 'threat' ? 'Threat' : 'Safe',
      Number.isFinite(f.contribution) ? f.contribution.toFixed(3) : '',
    ]));
  }

  if (y > 280) {
    doc.addPage();
    y = 20;
  }
  doc.setFontSize(8);
  doc.text(
    `Explained by: ${result.explained_by ?? 'not available'}. Message content is not stored, so this report holds the verdict and explanation only.`,
    14,
    y,
    { maxWidth: 182 },
  );
  doc.save(`detection-report-${String(scan.id).slice(0, 8)}.pdf`);
}
