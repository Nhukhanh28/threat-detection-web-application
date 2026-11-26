// frontend/src/components/charts/ProbabilityChart.jsx
import { useState, useRef, useImperativeHandle, forwardRef } from "react";
import { Chart as ChartJS, ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from "chart.js";
import { Doughnut, Bar } from "react-chartjs-2";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

// Colour by meaning, with a fallback so an unexpected label never breaks the chart
const LABEL_COLORS = {
    ham: "#2e7d32", legitimate: "#2e7d32", benign: "#2e7d32",
    spam: "#c62828", phishing: "#c62828", malware: "#c62828",
    uncertain: "#f9a825",
};
const FALLBACK = ["#1565c0", "#6a1b9a", "#00838f", "#ef6c00"];
const colorFor = (name, i) => LABEL_COLORS[name.toLowerCase()] ?? FALLBACK[i % FALLBACK.length];

const ProbabilityChart = forwardRef(function ProbabilityChart({ probabilities, label, confidence }, ref) {
    const [view, setView] = useState("donut");
    const chartRef = useRef(null);

    // lets ExportButtons (B) call ref.current.toPNG()
    useImperativeHandle(ref, () => ({
        toPNG: () => chartRef.current?.toBase64Image("image/png", 1),
    }));

    if (!probabilities || Object.keys(probabilities).length === 0) {
        return <p role="status">No prediction yet. Submit a scan to see the probabilities.</p>;
    }

    const names = Object.keys(probabilities);
    const values = names.map((n) => +(probabilities[n] * 100).toFixed(1));
    const colors = names.map(colorFor);

    const data = {
        labels: names,
        datasets: [{ label: "Probability (%)", data: values, backgroundColor: colors, borderWidth: 2 }],
    };

    const tooltip = { callbacks: { label: (ctx) => ` ${ctx.label}: ${ctx.parsed.y ?? ctx.parsed}%` } };
    const donutOptions = {
        cutout: "62%",
        plugins: { legend: { position: "bottom" }, tooltip },
        animation: { duration: 400 },
    };
    const barOptions = {
        plugins: { legend: { display: false }, tooltip },
        scales: {
            y: { min: 0, max: 100, title: { display: true, text: "Probability (%)" } },
            x: { title: { display: true, text: "Class" } },
        },
    };

    return (
        <figure aria-label="Class probability chart">
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <button type="button" onClick={() => setView("donut")} aria-pressed={view === "donut"}>Donut</button>
                <button type="button" onClick={() => setView("bar")} aria-pressed={view === "bar"}>Bar</button>
            </div>

            <div style={{ position: "relative", maxWidth: 360, margin: "0 auto" }}>
                {view === "donut" ? (
                    <>
                        <Doughnut ref={chartRef} data={data} options={donutOptions} />
                        {/* centre text: top label and confidence */}
                        <div style={{ position: "absolute", top: "38%", left: 0, right: 0, textAlign: "center", pointerEvents: "none" }}>
                            <strong style={{ fontSize: 20, textTransform: "uppercase" }}>{label}</strong>
                            <div>{confidence != null ? `${(confidence * 100).toFixed(1)}%` : ""}</div>
                        </div>
                    </>
                ) : (
                    <Bar ref={chartRef} data={data} options={barOptions} />
                )}
            </div>

            <figcaption style={{ textAlign: "center", marginTop: 8 }}>
                Predicted class: <strong>{label}</strong>
            </figcaption>
        </figure>
    );
});

export default ProbabilityChart;