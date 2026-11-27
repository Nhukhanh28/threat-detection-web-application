const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export async function fetchHistory({ page = 1, pageSize = 10, channel = "", label = "", search = ""} = {}) {
    const params = new URLSearchParams({ page, page_size: pageSize});
    if (channel) params.append("channel", channel);
    if (label) params.append("label", label);
    if (search) params.append("search", search);

    const res = await fetch(`${API_BASE}/api/history?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to load the scan history list.");
    return res.json();
}

export async function fetchHistorySummary() {
    const res = await fetch(`${API_BASE}/api/history/summary`);
    if (!res.ok) throw new Error("Failed to load summary stats.");
    return res.json();
}

export async function fetchScanDetail(id) {
    const res = await fetch(`${API_BASE}/api/history/${id}`);
    if (!res.ok) throw new Error("Could not find scan details.");
    return res.json();
}

export async function deleteScanRecord(id) {
    const res = await fetch(`${API_BASE}/api/history/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete scan record.");
    return res.json();      
}