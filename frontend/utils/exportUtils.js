import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toPng } from "html-to-image";
import { toast } from "sonner";

// Export CSV
export function exportToCSV(record, filename = "scan-history.csv") {
    if (!record?.length) return toast.error("No data available to export as CSV");
    const headers = ["ID", "Channel", "Label", "Confidence", "Created At", "Content Preview"];
    const rows = records.map((r) => [
    r.id,
    r.channel,
    r.label,
    `${(r.confidence * 100).toFixed(1)}%`,
    new Date(r.created_at).toLocaleString(),
    `"${(r.input_text || "").replace(/"/g, '""').slice(0, 100)}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csvContent);
    link.download = filename;
    link.click();
    toast.success("Downloaded CSV report");
}

// Export PDF 
export function exportToPDF(records, filename = "scan-report.pdf") {
  if (!records?.length) return toast.error("No data available to export as PDF");
  const doc = new jsPDF();
  doc.setTextColor(15, 59, 76); // #0F3B4C
  doc.setFontSize(16);
  doc.text("Historical Threat Scan Report", 14, 18);

  autoTable(doc, {
    startY: 25,
    headStyles: { fillColor: [30, 92, 112] }, // #1E5C70
    head: [["ID", "Channel", "Verdict", "Confidence", "Date"]],
    body: records.map((r) => [
      r.id,
      r.channel.toUpperCase(),
      r.label.toUpperCase(),
      `${(r.confidence * 100).toFixed(1)}%`,
      new Date(r.created_at).toLocaleDateString()
    ])
  });

  doc.save(filename);
  toast.success("Downloaded PDF report");
}

// Capture a PNG image of the report area
export async function exportElementToPNG(elementId, filename = "report-snapshot.png") {
  const node = document.getElementById(elementId);
  if (!node) return toast.error("Capture target area not found");
  try {
    const dataUrl = await toPng(node, { backgroundColor: "#F4F7F9" });
    const link = document.createElement("a");
    link.download = filename;
    link.href = dataUrl;
    link.click();
    toast.success("Saved PNG image");
  } catch (err) {
    toast.error("Failed to generate PNG image");
  }
}