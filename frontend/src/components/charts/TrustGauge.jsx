// frontend/src/components/charts/TrustGauge.jsx
import { Chart as ChartJS, ArcElement, Tooltip } from "chart.js";
import { Doughnut } from "react-chartjs-2";

ChartJS.register(ArcElement, Tooltip);

// accept 0-1 or 0-100, whichever D returns
const toPercent = (v) => Math.max(0, Math.min(100, v <= 1 ? v * 100 : v));
const band = (p) => (p >= 80 ? { name: "High", color: "#2e7d32" } : p >= 50 ? { name: "Medium", color: "#f9a825" } : { name: "Low", color: "#c62828" });

export default function TrustGauge({ score }) {
    if (score == null) return null;
    const pct = toPercent(score);
    const { name, color } = band(pct);

    const data = {
        labels: ["Trust score", "Remaining"],
        datasets: [{ data: [pct, 100 - pct], backgroundColor: [color, "#e0e0e0"], borderWidth: 0 }],
    };
    const options = {
        rotation: -90,        // start at the left
        circumference: 180,   // half circle
        cutout: "70%",
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${c.label}: ${c.parsed.toFixed(1)}%` } } },
    };

    return (
        <figure aria-label={`Trust score ${pct.toFixed(0)} percent, ${name}`} style={{ maxWidth: 280, margin: "0 auto", position: "relative" }}>
            <Doughnut data={data} options={options} />
            <div style={{ position: "absolute", bottom: 8, left: 0, right: 0, textAlign: "center" }}>
                <strong style={{ fontSize: 24 }}>{pct.toFixed(0)}%</strong>
                <div>{name} trust</div>
            </div>
        </figure>
    );
}