import React, { useState, useEffect } from "react";
import { Search, Trash2, Eye, Download, FileText, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { fetchHistory, deleteScanRecord } from "../api/historyApi";
import { exportToCSV, exportToPDF, exportElementToPNG } from "../utils/exportUtils";
import ErrorBanner from "../components/ErrorBanner";

export default function HistoryPage() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("");
  const [page, setPage] = useState(1);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchHistory({ page, pageSize: 10, channel, search });
      setRecords(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [page, channel, search]);

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this record?")) return;
    try {
      await deleteScanRecord(id);
      toast.success("Deleted record");
      loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div id="history-report-container" style={{ backgroundColor: "#F4F7F9", color: "#0F3B4C" }} className="min-h-screen p-6">
      {/* Header & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold">Historical Scan Reports</h1>
        <div className="flex gap-2">
          <button
            onClick={() => exportToCSV(records)}
            style={{ borderColor: "#1E5C70", color: "#1E5C70" }}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border rounded-lg text-sm font-medium hover:opacity-80"
          >
            <Download size={16} /> CSV
          </button>
          <button
            onClick={() => exportToPDF(records)}
            style={{ borderColor: "#1E5C70", color: "#1E5C70" }}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border rounded-lg text-sm font-medium hover:opacity-80"
          >
            <FileText size={16} /> PDF
          </button>
          <button
            onClick={() => exportElementToPNG("history-report-container")}
            style={{ backgroundColor: "#1E5C70" }}
            className="flex items-center gap-1.5 px-3 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90"
          >
            <ImageIcon size={16} /> PNG
          </button>
        </div>
      </div>

      {/* Search Filter */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-[240px]">
          <Search size={16} className="absolute left-3 top-3 text-gray-400" />
          <input
            type="text"
            placeholder="Search scan content..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
            style={{ borderColor: "#1E5C70" }}
            className="w-full pl-9 pr-3 py-2 bg-white border rounded-lg text-sm outline-none"
          />
        </div>
        <select
          value={channel}
          onChange={(e) => { setPage(1); setChannel(e.target.value); }}
          style={{ borderColor: "#1E5C70" }}
          className="px-3 py-2 bg-white border rounded-lg text-sm outline-none"
        >
          <option value="">All Channels</option>
          <option value="email">Email</option>
          <option value="sms">SMS</option>
          <option value="url">URL</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Results Table */}
      <div style={{ borderColor: "#1E5C70" }} className="bg-white border rounded-xl overflow-hidden shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead style={{ backgroundColor: "#D0E1F0", color: "#0F3B4C" }}>
            <tr>
              <th className="p-3 text-sm font-semibold">ID</th>
              <th className="p-3 text-sm font-semibold">Channel</th>
              <th className="p-3 text-sm font-semibold">Content</th>
              <th className="p-3 text-sm font-semibold">Result</th>
              <th className="p-3 text-sm font-semibold">Confidence</th>
              <th className="p-3 text-sm font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className="p-6 text-center text-sm">Loading data...</td></tr>
            ) : records.length === 0 ? (
              <tr><td colSpan="6" className="p-6 text-center text-sm">No scan history yet.</td></tr>
            ) : (
              records.map((item) => (
                <tr key={item.id} className="border-t border-gray-100 hover:bg-slate-50">
                  <td className="p-3 text-sm font-mono">#{item.id}</td>
                  <td className="p-3 text-sm uppercase">{item.channel}</td>
                  <td className="p-3 text-sm max-w-xs truncate">{item.input_text}</td>
                  <td className="p-3 text-sm">
                    <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                      ["ham", "safe", "legitimate", "benign"].includes(item.label?.toLowerCase())
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}>
                      {item.label}
                    </span>
                  </td>
                  <td className="p-3 text-sm">{(item.confidence * 100).toFixed(1)}%</td>
                  <td className="p-3 text-sm text-right">
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                      title="Delete record"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}