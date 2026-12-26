import React, { useEffect, useState } from 'react';
import { Waves, X, Info } from 'lucide-react';

export type InterpolationMethod =
  | 'natural_cubic_spline'
  | 'pchip'
  | 'akima'
  | 'harmonic'
  | 'linear'
  | 'nearest';

export interface InterpolationSettings {
  enabled: boolean;
  applyInterpolation: boolean;
  method: InterpolationMethod;
  intervalMinutes: number; // 0 = otomatis (ikuti interval median data)
  maxGapMinutes: number;   // 0 = semua gap
}

export const DEFAULT_INTERPOLATION_SETTINGS: InterpolationSettings = {
  enabled: false,
  applyInterpolation: true,
  method: 'natural_cubic_spline',
  intervalMinutes: 0,
  maxGapMinutes: 360,
};

export const INTERPOLATION_METHOD_OPTIONS: Array<{
  value: InterpolationMethod;
  label: string;
  description: string;
}> = [
  {
    value: 'natural_cubic_spline',
    label: 'Natural Cubic Spline (Default)',
    description: 'Kurva halus orde-3 (C²) yang umum digunakan untuk mengisi gap pendek hingga sedang.',
  },
  {
    value: 'pchip',
    label: 'PCHIP (Monotone Cubic Hermite)',
    description: 'Menjaga kemonotonan lokal sehingga mencegah overshoot di sekitar puncak pasang/surut.',
  },
  {
    value: 'akima',
    label: 'Akima Spline',
    description: 'Mengurangi osilasi/ringing pada perubahan tinggi muka laut yang curam di tepi gap.',
  },
  {
    value: 'harmonic',
    label: 'Harmonic Prediction (Model Pasang Surut)',
    description: 'Mengisi gap mengikuti fase & amplitudo harmonik dengan penyesuaian residu tepi gap.',
  },
  {
    value: 'linear',
    label: 'Linear Interpolation',
    description: 'Menghubungkan titik tepi gap secara lurus; stabil dan bebas overshoot untuk gap sangat singkat.',
  },
  {
    value: 'nearest',
    label: 'Nearest Neighbor',
    description: 'Menyalin nilai observasi valid terdekat berdasarkan jarak waktu.',
  },
];

export function getInterpolationMethodLabel(method?: InterpolationMethod): string {
  const found = INTERPOLATION_METHOD_OPTIONS.find(o => o.value === method);
  return found ? found.label.replace(' (Default)', '') : 'Natural Cubic Spline';
}

function findSegmentIndex(x: number[], xiVal: number): number {
  let lo = 0;
  let hi = x.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (x[mid] <= xiVal && xiVal < x[mid + 1]) {
      return mid;
    }
    if (xiVal < x[mid]) {
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return Math.max(0, Math.min(x.length - 2, lo));
}

function solveLinear(x: number[], y: number[], xi: number[]): number[] {
  const n = x.length;
  if (n === 0) return xi.map(() => NaN);
  if (n === 1) return xi.map(() => y[0]);
  return xi.map(val => {
    if (val <= x[0]) return y[0];
    if (val >= x[n - 1]) return y[n - 1];
    const i = findSegmentIndex(x, val);
    const dx = x[i + 1] - x[i];
    if (dx === 0) return y[i];
    const t = (val - x[i]) / dx;
    return y[i] + t * (y[i + 1] - y[i]);
  });
}

function solveNearest(x: number[], y: number[], xi: number[]): number[] {
  const n = x.length;
  if (n === 0) return xi.map(() => NaN);
  if (n === 1) return xi.map(() => y[0]);
  return xi.map(val => {
    if (val <= x[0]) return y[0];
    if (val >= x[n - 1]) return y[n - 1];
    const i = findSegmentIndex(x, val);
    return Math.abs(val - x[i]) <= Math.abs(x[i + 1] - val) ? y[i] : y[i + 1];
  });
}

function solveNaturalCubicSpline(x: number[], y: number[], xi: number[]): number[] {
  const n = x.length;
  if (n === 0) return xi.map(() => NaN);
  if (n === 1) return xi.map(() => y[0]);
  if (n === 2) return solveLinear(x, y, xi);

  const a = y.slice();
  const h: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(x[i + 1] - x[i]);
  }
  if (h.some(v => v <= 0)) return solveLinear(x, y, xi);

  const alpha = [0];
  for (let i = 1; i < n - 1; i++) {
    alpha.push((3 / h[i]) * (a[i + 1] - a[i]) - (3 / h[i - 1]) * (a[i] - a[i - 1]));
  }

  const c = new Array(n).fill(0);
  const l = new Array(n).fill(1);
  const mu = new Array(n).fill(0);
  const z = new Array(n).fill(0);

  for (let i = 1; i < n - 1; i++) {
    l[i] = 2 * (x[i + 1] - x[i - 1]) - h[i - 1] * mu[i - 1];
    if (l[i] === 0) return solveLinear(x, y, xi);
    mu[i] = h[i] / l[i];
    z[i] = (alpha[i] - h[i - 1] * z[i - 1]) / l[i];
  }

  const b = new Array(n).fill(0);
  const d = new Array(n).fill(0);
  for (let j = n - 2; j >= 0; j--) {
    c[j] = z[j] - mu[j] * c[j + 1];
    b[j] = (a[j + 1] - a[j]) / h[j] - (h[j] * (c[j + 1] + 2 * c[j])) / 3;
    d[j] = (c[j + 1] - c[j]) / (3 * h[j]);
  }

  return xi.map(val => {
    if (val <= x[0]) return y[0];
    if (val >= x[n - 1]) return y[n - 1];
    const i = findSegmentIndex(x, val);
    const dx = val - x[i];
    return a[i] + b[i] * dx + c[i] * dx * dx + d[i] * dx * dx * dx;
  });
}

// Fritsch-Carlson Monotone Cubic Hermite Interpolation (PCHIP)
function solvePchip(x: number[], y: number[], xi: number[]): number[] {
  const n = x.length;
  if (n < 3) return solveLinear(x, y, xi);

  const h: number[] = [];
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const hi = x[i + 1] - x[i];
    if (hi <= 0) return solveLinear(x, y, xi);
    h.push(hi);
    delta.push((y[i + 1] - y[i]) / hi);
  }

  const m = new Array(n).fill(0);

  // Interior slopes: weighted harmonic mean when adjacent slopes share sign
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] === 0 || delta[i] === 0 || Math.sign(delta[i - 1]) !== Math.sign(delta[i])) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }

  // Non-centered three-point shape-preserving endpoint slopes
  const edgeSlope = (h0: number, h1: number, d0: number, d1: number): number => {
    let s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if (Math.sign(s) !== Math.sign(d0)) {
      s = 0;
    } else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(s) > Math.abs(3 * d0)) {
      s = 3 * d0;
    }
    return s;
  };
  m[0] = edgeSlope(h[0], h[1], delta[0], delta[1]);
  m[n - 1] = edgeSlope(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);

  return xi.map(val => {
    if (val <= x[0]) return y[0];
    if (val >= x[n - 1]) return y[n - 1];
    const i = findSegmentIndex(x, val);
    const hi = h[i];
    const t = (val - x[i]) / hi;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * y[i] + h10 * hi * m[i] + h01 * y[i + 1] + h11 * hi * m[i + 1];
  });
}

// Akima 1D spline with parabolic endpoint slope extension
function solveAkima(x: number[], y: number[], xi: number[]): number[] {
  const n = x.length;
  if (n < 4) return solvePchip(x, y, xi);

  const h: number[] = [];
  const rawM: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const hi = x[i + 1] - x[i];
    if (hi <= 0) return solveLinear(x, y, xi);
    h.push(hi);
    rawM.push((y[i + 1] - y[i]) / hi);
  }

  // Pad two extrapolated slopes on each side: m[-2], m[-1], ..., m[n-1], m[n]
  const m = new Array(n + 3);
  for (let i = 0; i < n - 1; i++) m[i + 2] = rawM[i];
  m[1] = 2 * m[2] - m[3];
  m[0] = 2 * m[1] - m[2];
  m[n + 1] = 2 * m[n] - m[n - 1];
  m[n + 2] = 2 * m[n + 1] - m[n];

  const t = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const w1 = Math.abs(m[i + 3] - m[i + 2]);
    const w2 = Math.abs(m[i + 1] - m[i]);
    const denom = w1 + w2;
    if (denom === 0) {
      t[i] = 0.5 * (m[i + 1] + m[i + 2]);
    } else {
      t[i] = (w1 * m[i + 1] + w2 * m[i + 2]) / denom;
    }
  }

  return xi.map(val => {
    if (val <= x[0]) return y[0];
    if (val >= x[n - 1]) return y[n - 1];
    const i = findSegmentIndex(x, val);
    const hi = h[i];
    const dx = val - x[i];
    const c = (3 * rawM[i] - 2 * t[i] - t[i + 1]) / hi;
    const d = (t[i] + t[i + 1] - 2 * rawM[i]) / (hi * hi);
    return y[i] + t[i] * dx + c * dx * dx + d * dx * dx * dx;
  });
}

export function interpolateGapValues(
  method: InterpolationMethod,
  xPoints: number[],
  yPoints: number[],
  xi: number[],
  harmonicEval?: (xMin: number) => number
): number[] {
  if (xi.length === 0) return [];
  if (xPoints.length === 0 || yPoints.length === 0) return xi.map(() => NaN);

  switch (method) {
    case 'linear':
      return solveLinear(xPoints, yPoints, xi);
    case 'nearest':
      return solveNearest(xPoints, yPoints, xi);
    case 'pchip':
      return solvePchip(xPoints, yPoints, xi);
    case 'akima':
      return solveAkima(xPoints, yPoints, xi);
    case 'harmonic': {
      if (harmonicEval && xPoints.length >= 2) {
        // Find the immediate gap boundaries inside xPoints (points bracketing xi[0])
        let leftIdx = -1;
        for (let i = 0; i < xPoints.length; i++) {
          if (xPoints[i] <= xi[0]) leftIdx = i;
          else break;
        }
        const rightIdx = leftIdx + 1;
        if (leftIdx >= 0 && rightIdx < xPoints.length && xPoints[rightIdx] > xPoints[leftIdx]) {
          const t0 = xPoints[leftIdx];
          const t1 = xPoints[rightIdx];
          const y0 = yPoints[leftIdx];
          const y1 = yPoints[rightIdx];
          const p0 = harmonicEval(t0);
          const p1 = harmonicEval(t1);
          if (Number.isFinite(p0) && Number.isFinite(p1)) {
            const r0 = y0 - p0;
            const r1 = y1 - p1;
            const span = t1 - t0;
            return xi.map(xVal => {
              const p = harmonicEval(xVal);
              if (!Number.isFinite(p)) return NaN;
              const w = (xVal - t0) / span;
              return p + r0 + w * (r1 - r0);
            });
          }
        }
      }
      // Graceful fallback when harmonic model is unavailable
      return solveNaturalCubicSpline(xPoints, yPoints, xi);
    }
    case 'natural_cubic_spline':
    default:
      return solveNaturalCubicSpline(xPoints, yPoints, xi);
  }
}

interface InterpolationModalProps {
  currentSettings: InterpolationSettings;
  detectedIntervalMinutes: number;
  combinationEnabled: boolean;
  onCancel: () => void;
  onApply: (settings: InterpolationSettings) => void;
}

export function InterpolationModal({
  currentSettings,
  detectedIntervalMinutes,
  combinationEnabled,
  onCancel,
  onApply,
}: InterpolationModalProps) {
  const [applyInterpolation, setApplyInterpolation] = useState<boolean>(
    currentSettings.applyInterpolation ?? true
  );
  const [method, setMethod] = useState<InterpolationMethod>(
    currentSettings.method || 'natural_cubic_spline'
  );
  const [intervalInput, setIntervalInput] = useState<string>(
    currentSettings.intervalMinutes && currentSettings.intervalMinutes > 0
      ? String(currentSettings.intervalMinutes)
      : ''
  );
  const [maxGapMinutes, setMaxGapMinutes] = useState<number>(
    typeof currentSettings.maxGapMinutes === 'number' ? currentSettings.maxGapMinutes : 360
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const selectedMethodObj =
    INTERPOLATION_METHOD_OPTIONS.find(o => o.value === method) ||
    INTERPOLATION_METHOD_OPTIONS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedInterval = parseFloat(intervalInput);
    const safeInterval =
      Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : 0;
    const safeMaxGap =
      Number.isFinite(maxGapMinutes) && maxGapMinutes > 0 ? Math.round(maxGapMinutes) : 0;

    onApply({
      enabled: true,
      applyInterpolation,
      method,
      intervalMinutes: safeInterval,
      maxGapMinutes: safeMaxGap,
    });
  };

  const presetGaps = [
    { val: 60, label: '1j (60)' },
    { val: 360, label: '6j (360)' },
    { val: 1440, label: '24j (1440)' },
    { val: 0, label: 'Semua Gap' },
  ];

  const formattedDetected =
    detectedIntervalMinutes > 0
      ? Number.isInteger(detectedIntervalMinutes)
        ? `${detectedIntervalMinutes} menit`
        : `${detectedIntervalMinutes.toFixed(1)} menit`
      : 'tidak diketahui';

  return (
    <div
      className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <form
        onSubmit={handleSubmit}
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-200"
      >
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/60">
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
            <Waves size={20} className="text-rose-600" />
            Pengaturan Interpolasi
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-600 transition-colors"
            aria-label="Tutup"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Checklist: Toggle Interpolation vs Mirror Combination */}
          <label className="flex items-start justify-between gap-3 p-4 bg-rose-50/80 rounded-2xl border border-rose-200/80 cursor-pointer">
            <div className="flex flex-col">
              <span className="text-sm font-black text-rose-950">
                Aktifkan Interpolasi Data Kosong (Gap)
              </span>
              <span className="text-[11px] text-rose-700 font-medium mt-0.5 leading-snug">
                {applyInterpolation
                  ? 'Mengisi nilai yang kosong menggunakan metode dan batas gap di bawah.'
                  : 'Tidak dicentang: nilai Interpolated disamakan langsung dengan hasil Combination.'}
              </span>
            </div>
            <input
              type="checkbox"
              checked={applyInterpolation}
              onChange={e => setApplyInterpolation(e.target.checked)}
              className="mt-0.5 w-5 h-5 shrink-0 rounded text-rose-600 border-rose-300 focus:ring-rose-500"
            />
          </label>

          {!applyInterpolation && !combinationEnabled && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium leading-snug">
              <Info size={14} className="shrink-0 mt-0.5 text-amber-600" />
              <span>
                Sensor Combination saat ini belum aktif. Jika tidak dicentang, nilai Interpolated akan mengikuti nilai Combination (saat ini kosong).
              </span>
            </div>
          )}

          <div className={`space-y-4 transition-opacity ${applyInterpolation ? 'opacity-100' : 'opacity-45 pointer-events-none select-none'}`}>
            {/* Metode Interpolasi */}
            <div className="space-y-1.5">
              <label
                htmlFor="interp-method-select"
                className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1 block"
              >
                Metode Interpolasi
              </label>
              <select
                id="interp-method-select"
                value={method}
                onChange={e => setMethod(e.target.value as InterpolationMethod)}
                disabled={!applyInterpolation}
                className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 focus:ring-2 focus:ring-rose-500 focus:border-rose-400 outline-none"
              >
                {INTERPOLATION_METHOD_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 leading-snug px-1">
                {selectedMethodObj.description}
              </p>
            </div>

            {/* Interval Interpolasi */}
            <div className="space-y-1.5">
              <label
                htmlFor="interp-interval-input"
                className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1 block"
              >
                Interval Interpolasi (menit)
              </label>
              <input
                id="interp-interval-input"
                type="number"
                min={0}
                step="any"
                value={intervalInput}
                onChange={e => setIntervalInput(e.target.value)}
                disabled={!applyInterpolation}
                placeholder={`Otomatis (${formattedDetected})`}
                className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 focus:ring-2 focus:ring-rose-500 focus:border-rose-400 outline-none font-mono"
              />
              <p className="text-[11px] text-slate-500 leading-snug px-1">
                Kosongkan atau isi 0 untuk mengikuti interval data ({formattedDetected}).
              </p>
            </div>

            {/* Maksimum Gap Interpolasi */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <label
                  htmlFor="interp-maxgap-input"
                  className="text-[10px] font-black text-slate-500 uppercase tracking-widest"
                >
                  Maksimum Gap Interpolasi (menit)
                </label>
                <span className="text-[11px] font-mono font-bold text-rose-700">
                  {maxGapMinutes <= 0 ? 'Semua Gap' : `${maxGapMinutes} mnt`}
                </span>
              </div>
              <input
                id="interp-maxgap-input"
                type="number"
                min={0}
                step={1}
                value={maxGapMinutes}
                onChange={e => {
                  const val = parseInt(e.target.value, 10);
                  setMaxGapMinutes(Number.isFinite(val) && val >= 0 ? val : 0);
                }}
                disabled={!applyInterpolation}
                className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 focus:ring-2 focus:ring-rose-500 focus:border-rose-400 outline-none font-mono"
              />
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {presetGaps.map(opt => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={!applyInterpolation}
                    onClick={() => setMaxGapMinutes(opt.val)}
                    className={`py-1.5 rounded-lg text-[10px] font-bold transition-colors ${
                      maxGapMinutes === opt.val
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 leading-snug px-1">
                Isi 0 untuk menginterpolasi semua panjang gap.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 bg-slate-50 border-t border-slate-100 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-3 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-rose-200 transition-all active:scale-[0.98]"
          >
            Terapkan &amp; Hitung
          </button>
        </div>
      </form>
    </div>
  );
}
