// Download a D3 chart as SVG or PNG. One helper for every chart on the site.
// CSS classes do not travel with a saved SVG, so the styles the browser actually used are
// copied onto each element. Charts whose legend is HTML (outside the <svg>) pass it in, so the
// saved picture still says what each colour means.

const STYLE_PROPS = [
  'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'opacity',
  'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'visibility',
  'stop-color', 'stop-opacity',
];
const PAD = 16;
const TITLE_HEIGHT = 30;
const LEGEND_ROW = 20;

// "Scan activity" -> "scan-activity-2026-12-02.svg"
export function chartFileName(title, extension, date = new Date()) {
  const slug = String(title ?? 'chart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chart';
  const pad = (n) => String(n).padStart(2, '0');
  return `${slug}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.${extension}`;
}

function resolveColor(color) {
  const match = /^var\((--[^)]+)\)$/.exec(String(color ?? '').trim());
  if (!match) return color;
  return getComputedStyle(document.documentElement).getPropertyValue(match[1]).trim() || '#888888';
}

function escapeXml(text) {
  return String(text).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}

// A standalone SVG string: white background, title on top, the chart, then the legend
export function serializeChart(svg, { title = '', legend = [] } = {}) {
  const box = svg.getBoundingClientRect();
  const viewBox = svg.viewBox?.baseVal;
  const chartWidth = Math.round(box.width);
  const chartHeight = Math.round(box.height);
  const clone = svg.cloneNode(true);

  // Copy computed styles from the live chart onto the copy, element by element
  const live = [svg, ...svg.querySelectorAll('*')];
  const copies = [clone, ...clone.querySelectorAll('*')];
  live.forEach((element, i) => {
    const style = getComputedStyle(element);
    const inline = STYLE_PROPS
      // Browsers report gradients as url("http://page/#id"); a saved file needs url(#id)
      .map((prop) => `${prop}:${style.getPropertyValue(prop).replace(/url\("?[^#")]*#([^")]+)"?\)/g, 'url(#$1)')}`)
      .join(';');
    copies[i].setAttribute('style', inline);
    copies[i].removeAttribute('class');
    copies[i].removeAttribute('tabindex');
  });
  // Invisible hover targets would cover the picture in some viewers
  clone.querySelectorAll('[fill="transparent"]').forEach((el) => el.remove());

  const top = PAD + (title ? TITLE_HEIGHT : 0);
  const legendRows = legend.length ? Math.ceil(legend.length / 3) : 0;
  const width = chartWidth + PAD * 2;
  const height = top + chartHeight + (legendRows ? 12 + legendRows * LEGEND_ROW : 0) + PAD;

  clone.setAttribute('x', PAD);
  clone.setAttribute('y', top);
  clone.setAttribute('width', chartWidth);
  clone.setAttribute('height', chartHeight);
  if (viewBox && viewBox.width) clone.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`);
  clone.setAttribute('overflow', 'visible');

  const columnWidth = (width - PAD * 2) / 3;
  const legendSvg = legend.map((item, i) => {
    const x = PAD + (i % 3) * columnWidth;
    const y = top + chartHeight + 12 + Math.floor(i / 3) * LEGEND_ROW;
    return `<rect x="${x}" y="${y}" width="11" height="11" rx="2" fill="${escapeXml(resolveColor(item.color))}"/>`
      + `<text x="${x + 17}" y="${y + 10}" font-family="sans-serif" font-size="12" fill="#26323b">${escapeXml(item.label)}</text>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + `<rect width="100%" height="100%" fill="#ffffff"/>`
    + (title ? `<text x="${PAD}" y="${PAD + 18}" font-family="sans-serif" font-size="16" font-weight="700" fill="#17303f">${escapeXml(title)}</text>` : '')
    + new XMLSerializer().serializeToString(clone)
    + legendSvg
    + '</svg>';
}

function save(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadChartSvg(svg, options) {
  const text = serializeChart(svg, options);
  save(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }), chartFileName(options?.title, 'svg'));
}

// PNG at twice the screen size so it stays sharp in a report or slide
export function downloadChartPng(svg, options, scale = 2) {
  const text = serializeChart(svg, options);
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(text) ?? [];
  const image = new Image();
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }));
  return new Promise((resolve, reject) => {
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Number(w) * scale;
      canvas.height = Number(h) * scale;
      const context = canvas.getContext('2d');
      context.scale(scale, scale);
      context.drawImage(image, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) { reject(new Error('Could not create the PNG.')); return; }
        save(blob, chartFileName(options?.title, 'png'));
        resolve();
      }, 'image/png');
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not draw the chart as a PNG.')); };
    image.src = url;
  });
}
