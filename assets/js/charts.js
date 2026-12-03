/* Dependency-free SVG charts. */

import { esc, fmtCompact } from './utils.js';

const svgId = () => `g${Math.random().toString(36).slice(2, 9)}`;

function niceMax(value) {
  if (!value || value <= 0) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const norm = value / magnitude;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * magnitude;
}

function smoothPath(points) {
  if (!points.length) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const cur = points[i];
    const cx = (prev.x + cur.x) / 2;
    d += ` C ${cx} ${prev.y}, ${cx} ${cur.y}, ${cur.x} ${cur.y}`;
  }
  return d;
}

/**
 * Smooth area/line chart.
 * @param {{labels:string[], values:number[], height?:number, color?:string, axisFormat?:Function, format?:Function}} opts
 */
export function areaChart({ labels, values, height = 220, color = '#f05a28', axisFormat = fmtCompact, format = null }) {
  const width = 640;
  const pad = { top: 14, right: 12, bottom: 26, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...values, 1) * 1.12);
  const gradientId = svgId();
  const n = values.length;
  const xFor = (i) => pad.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yFor = (v) => pad.top + innerH - (v / max) * innerH;

  const points = values.map((v, i) => ({ x: xFor(i), y: yFor(v), v }));
  const line = smoothPath(points);
  const area = `${line} L ${points[points.length - 1].x} ${pad.top + innerH} L ${points[0].x} ${pad.top + innerH} Z`;

  const ticks = 4;
  let grid = '';
  for (let t = 0; t <= ticks; t += 1) {
    const val = (max / ticks) * t;
    const y = pad.top + innerH - (val / max) * innerH;
    grid += `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-width="1" ${t === 0 ? '' : 'stroke-dasharray="3 5"'}/>`;
    grid += `<text x="${pad.left - 9}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-3)">${esc(axisFormat(val))}</text>`;
  }

  const labelStep = Math.ceil(n / 8);
  const xLabels = labels.map((label, i) => {
    if (i % labelStep !== 0 && i !== n - 1) return '';
    return `<text x="${xFor(i)}" y="${height - 8}" text-anchor="middle" font-size="10" fill="var(--text-3)">${esc(label)}</text>`;
  }).join('');

  const dots = points.map((p, i) => {
    const tip = format ? format(p.v) : String(p.v);
    return `<g class="chart-point">
      <circle cx="${p.x}" cy="${p.y}" r="10" fill="transparent"><title>${esc(labels[i])}: ${esc(tip)}</title></circle>
      <circle cx="${p.x}" cy="${p.y}" r="3" fill="${color}" stroke="var(--surface)" stroke-width="2" opacity="${i === n - 1 ? 1 : 0}"/>
    </g>`;
  }).join('');

  return `
  <svg class="chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Area chart">
    <defs>
      <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.26"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0.01"/>
      </linearGradient>
    </defs>
    ${grid}
    <path d="${area}" fill="url(#${gradientId})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>
    ${dots}
    ${xLabels}
  </svg>`;
}

/**
 * Vertical bar chart.
 */
export function barChart({ labels, values, height = 200, color = '#f05a28', axisFormat = fmtCompact, format = null }) {
  const width = 640;
  const pad = { top: 14, right: 10, bottom: 26, left: 38 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...values, 1) * 1.12);
  const n = values.length;
  const slot = innerW / n;
  const barW = Math.min(38, slot * 0.58);

  let grid = '';
  for (let t = 0; t <= 3; t += 1) {
    const val = (max / 3) * t;
    const y = pad.top + innerH - (val / max) * innerH;
    grid += `<line x1="${pad.left}" x2="${width - pad.right}" y1="${y}" y2="${y}" stroke="var(--border)" stroke-width="1" ${t === 0 ? '' : 'stroke-dasharray="3 5"'}/>`;
    grid += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-3)">${esc(axisFormat(val))}</text>`;
  }

  const bars = values.map((v, i) => {
    const h = v > 0 ? Math.max(3, (v / max) * innerH) : 0;
    const x = pad.left + slot * i + (slot - barW) / 2;
    const y = pad.top + innerH - h;
    const tip = format ? format(v) : String(v);
    const label = labels[i];
    const showLabel = n <= 10 || i % Math.ceil(n / 10) === 0 || i === n - 1;
    return `<g>
      <rect x="${x}" y="${pad.top}" width="${barW}" height="${innerH}" fill="transparent"><title>${esc(label)}: ${esc(tip)}</title></rect>
      <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${color}" opacity="0.9"/>
      ${showLabel ? `<text x="${x + barW / 2}" y="${height - 8}" text-anchor="middle" font-size="10" fill="var(--text-3)">${esc(label)}</text>` : ''}
    </g>`;
  }).join('');

  return `
  <svg class="chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Bar chart">
    ${grid}${bars}
  </svg>`;
}

/**
 * Donut chart with center label.
 */
export function donutChart({ data, size = 190, thickness = 22, centerTitle = '', centerSub = '' }) {
  const total = data.reduce((acc, d) => acc + d.value, 0) || 1;
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segs = data.map((d) => {
    const frac = d.value / total;
    const dash = frac * circumference;
    const seg = `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}"
      fill="none" stroke="${d.color}" stroke-width="${thickness}"
      stroke-dasharray="${dash} ${circumference - dash}"
      stroke-dashoffset="${-offset}"
      stroke-linecap="butt">
      <title>${esc(d.label)}: ${d.value}</title>
    </circle>`;
    offset += dash;
    return seg;
  }).join('');

  return `
  <svg class="chart" viewBox="0 0 ${size} ${size}" style="max-width:${size}px" role="img" aria-label="Donut chart">
    <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="var(--surface-3)" stroke-width="${thickness}"/>
    <g transform="rotate(-90 ${size / 2} ${size / 2})">${segs}</g>
    ${centerTitle ? `<text x="${size / 2}" y="${size / 2 - 2}" text-anchor="middle" font-family="Space Grotesk, Inter, sans-serif" font-size="26" font-weight="700" fill="var(--text)">${esc(centerTitle)}</text>` : ''}
    ${centerSub ? `<text x="${size / 2}" y="${size / 2 + 17}" text-anchor="middle" font-size="10.5" fill="var(--text-3)">${esc(centerSub)}</text>` : ''}
  </svg>`;
}

export function legend(data) {
  return `<div class="chart-legend">${data.map((d) => `
    <span class="legend-item"><span class="legend-dot" style="background:${d.color}"></span>${esc(d.label)}${d.value != null ? ` <b style="margin-left:2px">${d.value}</b>` : ''}</span>
  `).join('')}</div>`;
}
