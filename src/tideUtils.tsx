import React from 'react';

const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface MarqueeSelectionBox {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  plotLeft: number;
  plotTop: number;
  plotWidth: number;
  plotHeight: number;
}

export interface ZoomHistoryEntry {
  x: { start: number; end: number } | null;
  y: { min: number; max: number } | null;
  vZoom: number;
}

export interface DashboardViewState {
  isControlsOpen: boolean;
  hiddenLines: Record<string, boolean>;
  vZoom: number;
  scaleFactor: number;
  scaleReference: string;
  scaleTarget: string;
  offsetReference: string;
  offsetTarget: string;
  localOffset: number;
  localTimeOffset: number;
  zoomDomain: { start: number; end: number } | null;
  yZoomDomain: { min: number; max: number } | null;
  zoomHistory: ZoomHistoryEntry[];
  dragAction: 'zoom' | 'delete' | 'pan';
  showDifferences: boolean;
  selectDateStart: string;
  selectDateEnd: string;
  dbTargetTable: 'validdata2' | 'validdata';
  dbExportSelections: Record<string, boolean>;
  dbStationId: string;
  dbOperator: string;
  dbSource: string;
  dbRemark: string;
  dbSqlMode: 'INSERT' | 'REPLACE' | 'INSERT_IGNORE';
  dbExportStart: string;
  dbExportEnd: string;
}

export const createDefaultDashboardViewState = (): DashboardViewState => ({
  isControlsOpen: true,
  hiddenLines: {
    combined: true,
    interpolated: true,
    predictedLevel: false,
    predictedDetrended: true
  },
  vZoom: 1,
  scaleFactor: 1.0,
  scaleReference: '',
  scaleTarget: '',
  offsetReference: '',
  offsetTarget: '',
  localOffset: 0,
  localTimeOffset: 0,
  zoomDomain: null,
  yZoomDomain: null,
  zoomHistory: [],
  dragAction: 'zoom',
  showDifferences: false,
  selectDateStart: '',
  selectDateEnd: '',
  dbTargetTable: 'validdata2',
  dbExportSelections: {},
  dbStationId: '',
  dbOperator: 'BIG',
  dbSource: 'TideTool',
  dbRemark: '',
  dbSqlMode: 'INSERT',
  dbExportStart: '',
  dbExportEnd: ''
});

export interface PredictionViewState {
  zoomDomain: { start: number; end: number } | null;
  yZoomDomain: { min: number; max: number } | null;
  zoomHistory: ZoomHistoryEntry[];
  dragAction: 'zoom' | 'pan';
  vZoom: number;
}

export const createDefaultPredictionViewState = (): PredictionViewState => ({
  zoomDomain: null,
  yZoomDomain: null,
  zoomHistory: [],
  dragAction: 'zoom',
  vZoom: 1
});

export const getChartPlotBounds = (container: HTMLElement | null) => {
  if (!container) return null;
  const containerRect = container.getBoundingClientRect();
  const plotEl =
    container.querySelector('.recharts-cartesian-grid-bg') ||
    container.querySelector('.recharts-cartesian-grid') ||
    container.querySelector('svg.recharts-surface');
  if (!plotEl) return null;
  const plotRect = plotEl.getBoundingClientRect();
  if (plotRect.width <= 10 || plotRect.height <= 10) return null;
  return {
    left: plotRect.left - containerRect.left,
    top: plotRect.top - containerRect.top,
    width: plotRect.width,
    height: plotRect.height,
    containerLeft: containerRect.left,
    containerTop: containerRect.top
  };
};

export const formatUTC = (date: Date, fmt: string) => {
  if (isNaN(date.getTime())) return "Invalid Date";
  // Always use UTC components to avoid timezone interference
  const y = date.getUTCFullYear();
  const yyyy = String(y);
  const yy = String(y).slice(-2);
  const monthNum = date.getUTCMonth() + 1;
  const MM = String(monthNum).padStart(2, '0');
  const M = String(monthNum);
  const MMM = MONTH_NAMES_SHORT[date.getUTCMonth()] || MM;
  const dayNum = date.getUTCDate();
  const dd = String(dayNum).padStart(2, '0');
  const d = String(dayNum);
  const hours = date.getUTCHours();
  const HH = String(hours).padStart(2, '0');
  const H = String(hours);
  const minutes = date.getUTCMinutes();
  const mm = String(minutes).padStart(2, '0');
  const seconds = date.getUTCSeconds();
  const ss = String(seconds).padStart(2, '0');

  return fmt
    .replace(/yyyy/g, yyyy)
    .replace(/yy/g, yy)
    .replace(/MMM/g, MMM)
    .replace(/MM/g, MM)
    .replace(/M/g, M)
    .replace(/dd/g, dd)
    .replace(/d/g, d)
    .replace(/HH/g, HH)
    .replace(/H/g, H)
    .replace(/mm/g, mm)
    .replace(/ss/g, ss);
};

export const CustomXAxisTick = ({ x, y, payload }: any) => {
  const date = new Date(payload.value);
  const timeStr = formatUTC(date, 'HH:mm');
  const dateStr = formatUTC(date, 'dd/MM/yyyy');
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={16} textAnchor="middle" fill="#64748b" fontSize={9}>
        <tspan x={0} dy="0">{timeStr}</tspan>
        <tspan x={0} dy="14">{dateStr}</tspan>
      </text>
    </g>
  );
};

export const getMoonEvents = (data: any[]) => {
  const events = [];
  let lastPhaseType = -1;
  for (let i = 0; i < data.length; i++) {
    const p = data[i];
    if (!p.timestamp) continue;
    const lud = 29.53058867;
    const knownNewMoon = new Date(Date.UTC(2000, 0, 6, 18, 14)).getTime();
    const days = (p.timestamp.getTime() - knownNewMoon) / 86400000;
    const phase = ((days % lud) + lud) % lud;
    const ratio = phase / lud;

    let currentType = -1;
    if (ratio > 0.985 || ratio < 0.015) currentType = 0; // New
    else if (ratio > 0.235 && ratio < 0.265) currentType = 1; // 1st Quarter
    else if (ratio > 0.485 && ratio < 0.515) currentType = 2; // Full
    else if (ratio > 0.735 && ratio < 0.765) currentType = 3; // 3rd Quarter

    if (currentType !== -1 && currentType !== lastPhaseType) {
      const symbol = currentType === 0 ? '🌑' : currentType === 1 ? '🌓' : currentType === 2 ? '🌕' : '🌗';
      const phaseName = currentType === 0 ? 'New Moon' : currentType === 1 ? 'First Quarter' : currentType === 2 ? 'Full Moon' : 'Last Quarter';
      events.push({ time: p.timeStr || p.time, symbol, phaseName });
      lastPhaseType = currentType;
    } else if (currentType === -1) {
      lastPhaseType = -1;
    }
  }
  return events;
};
