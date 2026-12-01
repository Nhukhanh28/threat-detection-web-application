import { useState } from 'react';
import { downloadChartPng, downloadChartSvg } from '../../lib/chartExport.js';

// Two small buttons that save a chart as SVG (sharp, editable) or PNG (for documents and slides).
// svgRef points at the chart's <svg>; legend lists HTML legend entries so the file still has them.
export default function ChartDownload({ svgRef, title, legend = [] }) {
  const [error, setError] = useState(null);

  async function run(kind) {
    setError(null);
    const svg = svgRef.current;
    if (!svg) return;
    try {
      if (kind === 'svg') downloadChartSvg(svg, { title, legend });
      else await downloadChartPng(svg, { title, legend });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="chart-download" role="group" aria-label={`Download the ${title} chart`}>
      <span className="chart-download__label" aria-hidden="true">Download</span>
      <button type="button" className="chart-download__btn" onClick={() => run('png')} aria-label={`Download ${title} as PNG`}>PNG</button>
      <button type="button" className="chart-download__btn" onClick={() => run('svg')} aria-label={`Download ${title} as SVG`}>SVG</button>
      {error && <span className="chart-download__error" role="alert">{error}</span>}
    </div>
  );
}
