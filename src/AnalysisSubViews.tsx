import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  RefreshCw,
  Radio,
  Clock,
  ShieldAlert,
  Piano,
  Download,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Calendar,
  Undo2,
  Redo2,
  Trash2,
  ZoomOut,
  Scan,
  Move,
  ZoomIn,
  Maximize,
  X,
  Layers
} from 'lucide-react';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Brush,
  ReferenceLine
} from 'recharts';
import { cn } from '@/src/lib/utils';
import * as htmlToImage from 'html-to-image';
import download from 'downloadjs';
import {
  MarqueeSelectionBox,
  PredictionViewState,
  getChartPlotBounds,
  formatUTC,
  CustomXAxisTick,
  getMoonEvents
} from './tideUtils';

export function OutlierView({ records, threshold, setThreshold, manualMin, setManualMin, manualMax, setManualMax, useZScoreOutlier, setUseZScoreOutlier, useManualOutlier, setUseManualOutlier, onUpdate, onDeleteOutliers, undoCount = 0, redoCount = 0, onUndo, onRedo }: any) {
  const flaggedOutlierCount = useMemo(
    () => records.filter((r: any) => r.isOutlier && typeof r.raw === 'number' && Number.isFinite(r.raw)).length,
    [records]
  );
  return (
    <div className="bg-white rounded-2xl border border-[#e2e8f0] p-6 space-y-6 shadow-sm overflow-hidden">
       <div className="flex items-center gap-4">
        <div className="p-3 bg-amber-50 rounded-xl text-amber-500 shadow-inner">
          <Search size={24} />
        </div>
        <div>
          <h2 className="text-lg font-black text-slate-800">Spike & Outlier Control</h2>
          <p className="text-[11px] text-slate-500 leading-tight">Gunakan Z-Score atau rentang manual (atau keduanya) untuk membuang anomali data.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className={`space-y-4 p-4 rounded-xl border transition-colors ${useZScoreOutlier ? 'bg-sky-50/30 border-sky-100' : 'bg-slate-50 border-slate-200 opacity-70'}`}>
              <label className="flex items-center gap-2 cursor-pointer group mb-2">
                  <input 
                      type="checkbox" 
                      checked={useZScoreOutlier}
                      onChange={(e) => setUseZScoreOutlier(e.target.checked)}
                      className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500 cursor-pointer"
                  />
                  <span className="text-[10px] font-black text-slate-700 font-display uppercase tracking-widest group-hover:text-slate-900 transition-colors">Gunakan Z-Score & Harmonic Bounds</span>
              </label>
              <div className={`space-y-4 ${useZScoreOutlier ? '' : 'pointer-events-none'}`}>
                  <div className="flex justify-between items-end">
                    <label className="text-[10px] font-black text-slate-500 font-display uppercase tracking-widest">Threshold Z-Score</label>
                    <span className="text-xl font-black text-[#0284c7] font-mono">{isNaN(threshold) ? 0 : threshold}σ</span>
                  </div>
                  <input 
                    type="range" min="0.5" max="5" step="0.1" 
                    value={isNaN(threshold) ? 3.0 : threshold} 
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setThreshold(isNaN(val) ? 3.0 : val);
                    }}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#0284c7]"
                  />
                  <p className="text-[9px] text-slate-400 font-medium italic mt-2 text-balance leading-snug">Nilai lebih kecil menghapus lebih banyak data variansi tinggi.</p>
              </div>
            </div>

            <div className={`p-4 rounded-xl border transition-colors space-y-3 ${useManualOutlier ? 'bg-amber-50/30 border-amber-100' : 'bg-slate-50 border-slate-200 opacity-70'}`}>
               <label className="flex items-center gap-2 cursor-pointer group mb-2">
                  <input 
                      type="checkbox" 
                      checked={useManualOutlier}
                      onChange={(e) => setUseManualOutlier(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-500 border-slate-300 focus:ring-amber-500 cursor-pointer"
                  />
                  <span className="text-[10px] font-black text-slate-700 uppercase tracking-widest font-display group-hover:text-slate-900 transition-colors">Gunakan Pembersihan Manual (m)</span>
               </label>
               <div className={`grid grid-cols-2 gap-3 ${useManualOutlier ? '' : 'pointer-events-none'}`}>
                  <div className="space-y-1">
                     <div className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Min Limit</div>
                     <input 
                        type="number" 
                        step="0.001"
                        value={manualMin}
                        placeholder="Min..."
                        onChange={(e) => setManualMin(e.target.value === "" ? "" : parseFloat(e.target.value))}
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-amber-100"
                     />
                  </div>
                  <div className="space-y-1">
                     <div className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Max Limit</div>
                     <input 
                        type="number" 
                        step="0.001"
                        value={manualMax}
                        placeholder="Max..."
                        onChange={(e) => setManualMax(e.target.value === "" ? "" : parseFloat(e.target.value))}
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-amber-100"
                     />
                  </div>
               </div>
               <p className="text-[9px] text-slate-400 font-medium italic mt-3 pt-2 border-t border-slate-100/50 leading-snug">
                  Data yang berada di luar rentang min dan max akan otomatis dibuang sebagai outlier ekstrem.
               </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button 
              onClick={onUpdate}
              className="w-full py-4 bg-[#1e293b] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2.5 hover:bg-black transition-all shadow-md active:scale-95 uppercase tracking-wider cursor-pointer"
            >
              <RefreshCw size={16} /> Update Outlier Check
            </button>
            <button 
              onClick={onDeleteOutliers}
              disabled={flaggedOutlierCount === 0}
              className={`w-full py-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2.5 transition-all shadow-md uppercase tracking-wider ${
                flaggedOutlierCount > 0
                  ? 'bg-rose-600 hover:bg-rose-700 text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed shadow-none'
              }`}
              title="Hapus semua data yang saat ini terflag sebagai outlier"
            >
              <Trash2 size={16} /> Hapus Outlier{flaggedOutlierCount > 0 ? ` (${flaggedOutlierCount})` : ''}
            </button>
          </div>
          {(undoCount > 0 || redoCount > 0) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {undoCount > 0 && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors border border-amber-200 cursor-pointer"
                >
                  <Undo2 size={14} /> Undo Delete/Mod ({undoCount})
                </button>
              )}
              {redoCount > 0 && (
                <button
                  type="button"
                  onClick={onRedo}
                  className="px-3.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors border border-sky-200 cursor-pointer"
                >
                  <Redo2 size={14} /> Redo Delete/Mod ({redoCount})
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 justify-center">
            <div className="bg-white p-4 rounded-xl border-2 border-slate-100 text-center shadow-sm">
                <div className="text-[9px] font-black text-slate-400 uppercase mb-3 tracking-widest font-display">Statistik Outlier</div>
                <div className="flex flex-col divide-y divide-slate-100">
                   <div className="pb-4">
                       <div className="text-3xl font-mono font-black text-slate-800 leading-none">{flaggedOutlierCount}</div>
                       <div className="text-[10px] font-black text-amber-500 uppercase mt-2 tracking-widest">Data Terflag Outlier</div>
                   </div>
                   <div className="pt-4">
                       <div className="text-3xl font-mono font-black text-emerald-700 leading-none">{records.filter((r:any) => !r.isOutlier).length}</div>
                       <div className="text-[10px] font-black text-emerald-600 uppercase mt-2 tracking-widest">Data Terverifikasi</div>
                   </div>
                </div>
            </div>
            <div className="p-3 bg-[#0284c7]/5 rounded-xl border border-sky-100 space-y-1">
               <div className="text-[9px] font-black text-[#0284c7] uppercase tracking-widest">Tips</div>
               <p className="text-[10px] text-slate-600 italic leading-snug">
                  Gunakan manual range untuk membuang data "jump" sensor yang ekstrem.
               </p>
            </div>
        </div>
      </div>
    </div>
  );
}

export function FilterView({ type, setType, window, setWindow, medianWindow, setMedianWindow, cutoff, setCutoff, onUpdate }: any) {
  return (
    <div className="bg-white rounded-2xl border border-[#e2e8f0] p-6 space-y-6 shadow-sm overflow-hidden animate-in fade-in duration-500">
      <div className="flex items-center gap-4">
        <div className="p-3 bg-sky-50 rounded-xl text-[#0284c7] shadow-inner">
          <Radio size={24} />
        </div>
        <div>
          <h2 className="text-lg font-black text-slate-800 uppercase tracking-tight">Signal Analysis & Filtering</h2>
          <p className="text-[11px] text-slate-500 leading-tight">Isolasi profil pasut utama melalui filtering sinyal.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Method Selection */}
        <div className="space-y-3">
          <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1 font-display">Pilih Algoritma</label>
          <div className="flex flex-col gap-1.5">
            {[
              { id: 'ma', name: 'Moving Average', icon: <Clock size={12} /> },
              { id: 'median', name: 'Median Filter', icon: <Radio size={12} /> },
              { id: 'butterworth', name: 'Butterworth IIR', icon: <RefreshCw size={12} /> }
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => setType(m.id as any)}
                className={cn(
                  "flex items-center gap-2 p-3 rounded-xl border-2 text-left transition-all",
                  type === m.id ? "bg-sky-50 border-[#0284c7] text-[#0284c7]" : "bg-white border-slate-100 text-slate-500 hover:border-slate-200"
                )}
              >
                <div className={cn("p-1.5 rounded-lg", type === m.id ? "bg-[#0284c7] text-white" : "bg-slate-50")}>
                  {m.icon}
                </div>
                <div className="font-bold text-xs">{m.name}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Controls */}
        <div className="lg:col-span-2 bg-slate-50/50 rounded-2xl border border-slate-100 p-5">
          {type === 'ma' && (
            <div className="space-y-4">
              <div className="flex justify-between items-end">
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Window Size (Menit)</h4>
                  <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mt-1">Standar BIG: 15 / 30 Menit</p>
                </div>
              </div>
              <input 
                type="number" min="1"
                value={window} 
                onChange={(e) => setWindow(parseInt(e.target.value) || 0)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100"
              />
            </div>
          )}

          {type === 'median' && (
            <div className="space-y-4">
              <div className="flex justify-between items-end">
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Median Window (Samples)</h4>
                  <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mt-1">Efektif membuang spike</p>
                </div>
                <span className="text-2xl font-black text-[#0284c7] font-mono">{medianWindow}pt</span>
              </div>
              <input 
                type="range" min="3" max="21" step="2" 
                value={medianWindow} 
                onChange={(e) => setMedianWindow(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#0284c7]"
              />
            </div>
          )}

          {type === 'butterworth' && (
            <div className="space-y-4">
              <div className="flex justify-between items-end">
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">Cutoff Frequency</h4>
                  <p className="text-[9px] text-slate-500 uppercase font-black tracking-widest mt-1">Butterworth 2nd Order</p>
                </div>
                <span className="text-2xl font-black text-[#0284c7] font-mono">{cutoff.toFixed(3)}</span>
              </div>
              <input 
                type="range" min="0.01" max="0.5" step="0.01" 
                value={cutoff} 
                onChange={(e) => setCutoff(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#0284c7]"
              />
            </div>
          )}

          <div className="mt-6">
            <button 
              onClick={onUpdate}
              className="w-full py-3 bg-[#1e293b] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-3 hover:bg-black transition-all shadow-md active:scale-95 uppercase tracking-wider"
            >
              <RefreshCw size={16} /> Jalankan Filter
            </button>
            <p className="text-[8px] text-center text-slate-400 mt-2 font-bold uppercase tracking-widest text-[9px]">Setiap perubahan parameter harus dikalkulasi ulang</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HarmonicView({ 
  results, 
  rmse, 
  constituentSet, 
  setConstituentSet, 
  harmonicMethod, 
  setHarmonicMethod, 
  onCalculate, 
  isCalculating, 
  autoDiagnostics, 
  isDeTiding, 
  setIsDeTiding, 
  dataSelection, 
  setDataSelection, 
  dataOptions,
  durationHours,
  recordsCount
}: any) {
  const [showValidation, setShowValidation] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'flagged' | 'passed'>('all');

  // Calculate validated results with Rayleigh criterion and SNR < 2
  const validatedResults = useMemo(() => {
    if (!results || results.length === 0) return [];
    const T_hours = durationHours && durationHours > 0 ? durationHours : 720;
    const f_R = 1.0 / T_hours;

    const PRIORITY = [
      'M2', 'S2', 'K1', 'O1', 'N2', 'K2', 'P1', 'M4', 'MS4', 'Q1', 'J1', 
      '2N2', 'MU2', 'NU2', 'L2', 'T2', 'S4', 'M6', 'S6', 'MN4', 'MSf', 'Mf', 
      'Mm', 'Ssa', 'Sa', 'E2', 'La2', 'M3', 'M8', 'MKS2', 'MSqm', 'Mtm', 'N4', 'R2', 'S1'
    ];

    return results.map((r: any) => {
      let rayleighPassed = true;
      let rayleighReason = '';
      let conflictingComp = '';
      let deltaF = 0;
      let requiredDays = 0;

      // 1. Check frequency completion against total observation length (f >= 1/T)
      if (r.freq < f_R) {
        rayleighPassed = false;
        requiredDays = Math.round(1 / r.freq / 24);
        rayleighReason = `Frekuensi (${r.freq.toFixed(6)} cph) < Batas Rayleigh (${f_R.toFixed(6)} cph). Membutuhkan data ≥ ${requiredDays} hari untuk menyelesaikan 1 siklus penuh.`;
      } else {
        // 2. Check Rayleigh frequency separation against all other constituents in the active set
        const rankR = PRIORITY.indexOf(r.comp) !== -1 ? PRIORITY.indexOf(r.comp) : 999;

        for (const other of results) {
          if (other.comp === r.comp) continue;
          const diff = Math.abs(r.freq - other.freq);
          if (diff < f_R) {
            const rankOther = PRIORITY.indexOf(other.comp) !== -1 ? PRIORITY.indexOf(other.comp) : 999;
            const otherIsDominant = rankOther < rankR || (rankOther === rankR && (other.amp || 0) > (r.amp || 0));
            if (otherIsDominant) {
              rayleighPassed = false;
              conflictingComp = other.comp;
              deltaF = diff;
              requiredDays = Math.round(1 / diff / 24);
              rayleighReason = `Konflik pemisahan frekuensi dengan ${other.comp} (|Δf| = ${diff.toFixed(6)} cph < Batas Rayleigh ${f_R.toFixed(6)} cph). Membutuhkan rekaman T ≥ ${requiredDays} hari.`;
              break;
            }
          }
        }
      }

      // 3. SNR evaluation
      let snrVal = r.snr;
      if (snrVal === undefined || isNaN(snrVal) || snrVal <= 0) {
        if (rmse && rmse > 0) {
          const N = Math.max(10, recordsCount || T_hours);
          const noiseVar = (rmse * rmse) / N;
          snrVal = (r.amp * r.amp / 2) / Math.max(1e-9, noiseVar);
        } else {
          snrVal = 0;
        }
      }
      const snr = Number(snrVal.toFixed(2));
      const snrPassed = snr >= 2.0;
      const snrReason = !snrPassed 
        ? `SNR (${snr.toFixed(2)}) < 2.0 (Amplitudo ${r.amp.toFixed(3)} m tidak signifikan secara statistik terhadap residual noise).` 
        : undefined;

      const isValid = rayleighPassed && snrPassed;
      const hasWarning = !rayleighPassed || !snrPassed;

      return {
        ...r,
        snr,
        rayleighPassed,
        rayleighReason,
        conflictingComp,
        deltaF,
        requiredDays,
        snrPassed,
        snrReason,
        isValid,
        hasWarning
      };
    });
  }, [results, durationHours, rmse, recordsCount]);

  const validationSummary = useMemo(() => {
    if (!validatedResults.length) return null;
    const total = validatedResults.length;
    const rayleighFailed = validatedResults.filter((r: any) => !r.rayleighPassed).length;
    const snrFailed = validatedResults.filter((r: any) => !r.snrPassed).length;
    const failedCount = validatedResults.filter((r: any) => r.hasWarning).length;
    const passedCount = total - failedCount;
    const T_hours = durationHours && durationHours > 0 ? durationHours : 720;
    const f_R = 1.0 / T_hours;

    return {
      total,
      rayleighFailed,
      snrFailed,
      failedCount,
      passedCount,
      durationHours: T_hours,
      durationDays: (T_hours / 24).toFixed(1),
      rayleighFreq: f_R.toFixed(6)
    };
  }, [validatedResults, durationHours]);

  const displayedResults = useMemo(() => {
    const list = [...validatedResults].sort((a: any, b: any) => b.amp - a.amp);
    if (!showValidation || filterStatus === 'all') return list;
    if (filterStatus === 'flagged') return list.filter((r: any) => r.hasWarning);
    if (filterStatus === 'passed') return list.filter((r: any) => r.isValid);
    return list;
  }, [validatedResults, showValidation, filterStatus]);

  const handleDownloadCSV = () => {
    if (!validatedResults || validatedResults.length === 0) return;
    let csv = `# Data Selection,${dataSelection}\n`;
    csv += `# Metode Analisis,${harmonicMethod}\n`;
    csv += `# Constituent Set,${constituentSet}\n`;
    csv += `# RMSE,${rmse !== undefined && rmse !== null ? rmse.toFixed(4) : 'N/A'}\n`;
    if (durationHours) {
      csv += `# Observation Duration (hours),${durationHours.toFixed(2)}\n`;
      csv += `# Rayleigh Frequency Limit (cph),${(1.0 / durationHours).toFixed(6)}\n`;
    }
    csv += `\nComponent,Definition,Frequency (cph),Amplitude (m),Phase (deg),SNR,Rayleigh Criterion,Validation Status\n`;
    [...validatedResults].sort((a: any, b: any) => b.amp - a.amp).forEach((r: any) => {
      const rayleighStatus = r.rayleighPassed ? 'Pass' : `Fail (${r.rayleighReason})`;
      const valStatus = r.isValid ? 'Valid' : (!r.rayleighPassed && !r.snrPassed ? 'Fail (Rayleigh & SNR < 2)' : (!r.rayleighPassed ? 'Fail (Rayleigh)' : 'Fail (SNR < 2)'));
      csv += `"${r.comp}","${r.desc}",${r.freq.toFixed(8)},${r.amp.toFixed(5)},${r.phase.toFixed(3)},${r.snr.toFixed(2)},"${rayleighStatus}","${valStatus}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    download(blob, 'Harmonic_Constants.csv');
  };

  const handleDownloadTXT = () => {
    if (!validatedResults || validatedResults.length === 0) return;
    let txt = `# Data Selection: ${dataSelection}\n`;
    txt += `# Metode Analisis: ${harmonicMethod}\n`;
    txt += `# Constituent Set: ${constituentSet}\n`;
    txt += `# RMSE: ${rmse !== undefined && rmse !== null ? rmse.toFixed(4) : 'N/A'}\n`;
    if (durationHours) {
      txt += `# Observation Duration (hours): ${durationHours.toFixed(2)}\n`;
      txt += `# Rayleigh Frequency Limit (cph): ${(1.0 / durationHours).toFixed(6)}\n`;
    }
    txt += `\nComponent\tDefinition\tFrequency(cph)\tAmplitude(m)\tPhase(deg)\tSNR\tRayleigh\tStatus\n`;
    [...validatedResults].sort((a: any, b: any) => b.amp - a.amp).forEach((r: any) => {
      const valStatus = r.isValid ? 'Valid' : (!r.rayleighPassed && !r.snrPassed ? 'Rayleigh&SNR_Fail' : (!r.rayleighPassed ? 'RayleighFail' : 'SNR_Fail'));
      txt += `${r.comp}\t${r.desc}\t${r.freq.toFixed(8)}\t${r.amp.toFixed(5)}\t${r.phase.toFixed(3)}\t${r.snr.toFixed(2)}\t${r.rayleighPassed ? 'Pass' : 'Fail'}\t${valStatus}\n`;
    });
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8;' });
    download(blob, 'Harmonic_Constants.txt');
  };

  return (
    <div className="bg-white rounded-2xl border border-[#e2e8f0] p-6 shadow-sm overflow-hidden flex flex-col gap-6">
       <div className="flex flex-col gap-4 w-full">
          <div className="w-full border-b border-slate-100 pb-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
              <div>
                <h3 className="text-lg font-black text-slate-800 px-2 font-display">Analisis Konstanta Harmonik</h3>
                {rmse !== undefined && rmse !== null && results.length > 0 && (
                    <div className="px-2 mt-1">
                        <span className="text-xs font-semibold text-slate-500">Root Mean Square Error (RMSE): </span>
                        <span className="text-[13px] font-black text-sky-600">{rmse.toFixed(4)} m</span>
                    </div>
                )}
              </div>

              {results.length > 0 && (
                <div className="flex items-center gap-2 px-2">
                  <button 
                    id="btn-validate-harmonic-results"
                    onClick={() => setShowValidation(prev => !prev)}
                    className={`flex items-center justify-center gap-2 px-4 h-10 rounded-xl text-xs font-black tracking-wider transition-all shadow-xs border ${
                      showValidation 
                        ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-amber-200' 
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                    title="Toggle validation indicators for Rayleigh criterion and SNR < 2"
                  >
                    <ShieldAlert size={16} className={showValidation ? 'text-amber-100' : 'text-amber-500'} />
                    <span>Validate Harmonic Results</span>
                    {validationSummary && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        showValidation ? 'bg-black/20 text-white' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {validationSummary.failedCount > 0 ? `${validationSummary.failedCount} Flagged` : 'All Pass'}
                      </span>
                    )}
                  </button>
                </div>
              )}
          </div>
          
          <div className="flex flex-wrap items-end gap-3 w-full">
             <div className="flex flex-col gap-1.5 min-w-[200px]">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Data Selection</label>
                <select 
                  value={dataSelection}
                  onChange={(e) => setDataSelection(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100 cursor-pointer"
                >
                  {dataOptions && dataOptions.map((opt: string) => {
                      const parts = opt.split('|');
                      const type = parts[0];
                      const sns = parts[1];
                      let label = opt;
                      if (type === 'valid') label = `Valid ${sns}`;
                      if (type === 'combined') label = `Combined ${sns} lead`;
                      if (type === 'interpolated') label = `Interpolated ${sns} lead`;
                      return <option key={opt} value={opt}>{label}</option>;
                  })}
                </select>
             </div>

             <div className="flex flex-col gap-1.5 min-w-[200px]">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Metode Analisis</label>
                <select 
                  value={harmonicMethod}
                  onChange={(e) => setHarmonicMethod(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100 cursor-pointer"
                >
                  <option value="ols">Ordinary Least Squares (UTide)</option>
                  <option value="fft">Fast Fourier Transform (FFT)</option>
                </select>
             </div>

             <div className="flex flex-col gap-1.5 min-w-[200px]">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Constituent Set</label>
                <select 
                  value={constituentSet}
                  onChange={(e) => setConstituentSet(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100 cursor-pointer"
                >
                  <option value="4">4 Constants (Basic)</option>
                  <option value="9">9 Constants (Standard)</option>
                  <option value="IHO10">IHO-10 (10 Constants)</option>
                  <option value="IHO23">IHO-23 (23 Constants)</option>
                  <option value="NOAA">NOAA (32 Constants)</option>
                  <option value="FES2014">FES2014 (34 Constants)</option>
                  <option value="ETCPOT">ETCPOT (36 Constants)</option>
                  <option value="UKHO">UKHO TotalTide (214 Constants)</option>
                  <option value="AUTO">Auto (Rayleigh & SNR)</option>
                </select>
             </div>
             
             <button 
                onClick={onCalculate}
                disabled={isCalculating}
                className="flex flex-1 xl:flex-none items-center justify-center gap-2 px-6 h-11 bg-[#1e293b] text-white rounded-xl text-xs font-black tracking-widest hover:bg-black transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed group uppercase"
             >
                <Piano size={16} className="group-hover:rotate-12 transition-transform" />
                {isCalculating ? 'Menghitung Konstanta...' : 'Hitung Konstanta Harmonik'}
             </button>

             {results.length > 0 && (
               <div className="flex gap-2">
                 <button onClick={handleDownloadCSV} className="px-4 h-11 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors">
                   <Download size={14} /> CSV
                 </button>
                 <button onClick={handleDownloadTXT} className="px-4 h-11 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors">
                   <Download size={14} /> TXT
                 </button>
               </div>
             )}
          </div>
       </div>

       {showValidation && validationSummary && (
          <div className="p-4 bg-gradient-to-r from-amber-50/80 via-slate-50 to-sky-50/60 rounded-2xl border border-amber-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-1 shadow-xs">
             <div className="flex flex-wrap items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center text-amber-700 shrink-0">
                   <ShieldAlert size={22} />
                </div>
                <div>
                   <div className="flex items-center gap-2">
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Hasil Validasi Harmonik</h4>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        validationSummary.failedCount > 0 
                          ? 'bg-amber-100 text-amber-900 border border-amber-300' 
                          : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}>
                        {validationSummary.failedCount > 0 ? `${validationSummary.failedCount} Konstanta Terflag` : 'Semua Lolos Validasi'}
                      </span>
                   </div>
                   <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                      Durasi observasi: <strong className="text-slate-800 font-mono">{validationSummary.durationHours.toFixed(1)} jam ({validationSummary.durationDays} hari)</strong> • Batas Rayleigh (1/T): <strong className="text-slate-800 font-mono">{validationSummary.rayleighFreq} cph</strong> • Batas SNR: <strong className="text-slate-800 font-mono">≥ 2.0</strong>
                   </p>
                </div>
             </div>

             <div className="flex flex-wrap items-center gap-2">
                <div className="px-3 py-1.5 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center gap-2">
                   <span className="text-[10px] font-black text-slate-400 uppercase">Lolos:</span>
                   <span className="text-xs font-black text-emerald-600">{validationSummary.passedCount} / {validationSummary.total}</span>
                </div>
                <div className="px-3 py-1.5 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center gap-2">
                   <span className="text-[10px] font-black text-slate-400 uppercase">Gagal Rayleigh:</span>
                   <span className={`text-xs font-black font-mono ${validationSummary.rayleighFailed > 0 ? 'text-amber-600' : 'text-slate-600'}`}>
                      {validationSummary.rayleighFailed}
                   </span>
                </div>
                <div className="px-3 py-1.5 bg-white rounded-xl border border-slate-200 shadow-xs flex items-center gap-2">
                   <span className="text-[10px] font-black text-slate-400 uppercase">SNR &lt; 2:</span>
                   <span className={`text-xs font-black font-mono ${validationSummary.snrFailed > 0 ? 'text-rose-600' : 'text-slate-600'}`}>
                      {validationSummary.snrFailed}
                   </span>
                </div>

                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-xs ml-auto">
                   <button
                     onClick={() => setFilterStatus('all')}
                     className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                       filterStatus === 'all' ? 'bg-slate-800 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                     }`}
                   >
                     Semua ({validationSummary.total})
                   </button>
                   <button
                     onClick={() => setFilterStatus('flagged')}
                     className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                       filterStatus === 'flagged' ? 'bg-amber-600 text-white shadow-xs' : 'text-amber-700 hover:bg-amber-50'
                     }`}
                   >
                     <AlertTriangle size={11} />
                     Terflag ({validationSummary.failedCount})
                   </button>
                   <button
                     onClick={() => setFilterStatus('passed')}
                     className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                       filterStatus === 'passed' ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-700 hover:bg-emerald-50'
                     }`}
                   >
                     <CheckCircle2 size={11} />
                     Lolos ({validationSummary.passedCount})
                   </button>
                </div>
             </div>
          </div>
       )}

       {constituentSet === 'AUTO' && autoDiagnostics && !showValidation && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-sky-50/70 rounded-xl border border-sky-100 animate-in fade-in slide-in-from-top-1">
             <div className="flex justify-between items-center px-2">
                <span className="text-[9px] uppercase font-black text-slate-400 tracking-wider">Tested:</span>
                <span className="text-xs font-black text-sky-800">{autoDiagnostics.totalTested}</span>
             </div>
             <div className="flex justify-between items-center px-2 border-l border-sky-200/30">
                <span className="text-[9px] uppercase font-black text-slate-400 tracking-wider">Rayleigh Passed:</span>
                <span className="text-xs font-black text-sky-800">{autoDiagnostics.rayleighPassed}</span>
             </div>
             <div className="flex justify-between items-center px-2 border-l border-sky-200/30">
                <span className="text-[9px] uppercase font-black text-slate-400 tracking-wider">Significant Signal:</span>
                <span className="text-xs font-black text-[#0284c7]">{autoDiagnostics.snrPassed}</span>
             </div>
          </div>
       )}
       
       {results.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-sm text-left">
              <thead className="text-slate-500 bg-slate-50 uppercase text-[10px] font-black tracking-widest font-display">
                <tr>
                  <th className="py-4 px-6 font-display">Component</th>
                  <th className="py-4 px-6 font-display">Definition</th>
                  <th className="py-4 px-6 font-display text-center">Frequency (cph)</th>
                  <th className="py-4 px-6 font-display text-center">Amplitude (m)</th>
                  <th className="py-4 px-6 font-display text-center">Phase (deg)</th>
                  {showValidation && (
                    <>
                      <th className="py-4 px-4 font-display text-center">SNR</th>
                      <th className="py-4 px-6 font-display text-center">Validation Status</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedResults.map((r: any) => {
                   const isFlagged = showValidation && r.hasWarning;
                   const isRayleighFail = showValidation && !r.rayleighPassed;
                   const isSnrFail = showValidation && !r.snrPassed;

                   return (
                     <tr 
                       key={r.comp} 
                       className={`transition-colors border-l-4 ${
                         isFlagged 
                           ? isRayleighFail && isSnrFail 
                             ? 'bg-amber-50/70 hover:bg-amber-100/70 border-l-amber-600' 
                             : isRayleighFail 
                               ? 'bg-amber-50/50 hover:bg-amber-100/50 border-l-amber-500' 
                               : 'bg-rose-50/50 hover:bg-rose-100/50 border-l-rose-500' 
                           : 'hover:bg-slate-50/50 border-l-transparent'
                       }`}
                     >
                      <td className="py-4 px-6 font-black text-[#0284c7]">
                        <div className="flex items-center gap-1.5">
                          <span>{r.comp}</span>
                          {isFlagged && (
                            <span title={!r.rayleighPassed ? r.rayleighReason : r.snrReason}>
                              <AlertTriangle size={14} className={isRayleighFail ? "text-amber-600 shrink-0" : "text-rose-500 shrink-0"} />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-6 text-slate-500 text-xs leading-snug">{r.desc}</td>
                      <td className="py-4 px-6 font-mono text-[10px] text-slate-400 text-center">{r.freq.toFixed(8)}</td>
                      <td className="py-4 px-6 font-black text-slate-800 font-mono text-center">{r.amp.toFixed(3)}</td>
                      <td className="py-4 px-6 font-black text-slate-800 font-mono text-center">{r.phase.toFixed(3)}°</td>

                      {showValidation && (
                        <>
                          <td className="py-4 px-4 text-center">
                            {r.snrPassed ? (
                              <span className="inline-flex items-center font-mono text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                                {r.snr.toFixed(2)}
                              </span>
                            ) : (
                              <span 
                                className="inline-flex items-center gap-1 font-mono text-xs font-black text-rose-700 bg-rose-50 border border-rose-300 px-2 py-0.5 rounded-md cursor-help shadow-xs"
                                title={r.snrReason}
                              >
                                <AlertTriangle size={12} className="text-rose-600 shrink-0" />
                                {r.snr.toFixed(2)}
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-6">
                            <div className="flex flex-col gap-1 items-center justify-center">
                              {r.isValid ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-xs">
                                  <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                                  <span>Valid</span>
                                </span>
                              ) : (
                                <div className="flex flex-wrap items-center justify-center gap-1.5">
                                  {!r.rayleighPassed && (
                                    <span 
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 shadow-xs cursor-help"
                                      title={r.rayleighReason}
                                    >
                                      <AlertCircle size={12} className="text-amber-700 shrink-0" />
                                      <span>Rayleigh Fail</span>
                                    </span>
                                  )}
                                  {!r.snrPassed && (
                                    <span 
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-900 border border-rose-300 shadow-xs cursor-help"
                                      title={r.snrReason}
                                    >
                                      <AlertTriangle size={12} className="text-rose-700 shrink-0" />
                                      <span>SNR &lt; 2</span>
                                    </span>
                                  )}
                                </div>
                              )}
                              {isFlagged && (
                                <div className="text-[10px] text-slate-500 font-medium leading-tight text-center max-w-xs mt-0.5">
                                  {!r.rayleighPassed ? r.rayleighReason : r.snrReason}
                                </div>
                              )}
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                   );
                })}
              </tbody>
            </table>
          </div>
       ) : (
          <div className="flex-1 flex flex-col items-center justify-center py-24 bg-slate-50/50 rounded-2xl border-2 border-dashed border-slate-200 text-center gap-6">
             <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center text-slate-300 ring-1 ring-slate-100">
                <Piano size={32} />
             </div>
             <div className="max-w-[320px]">
                <h4 className="text-md font-black text-slate-800 uppercase tracking-tight">Hitung Konstanta Harmonik</h4>
                <p className="text-[11px] text-slate-500 mt-2 font-medium leading-relaxed">Pilih constituent set yang diinginkan, kemudian klik tombol <span className="font-bold text-slate-800 italic underline decoration-sky-300">"Hitung Konstanta Harmonik"</span> di atas untuk memulai kalkulasi least squares.</p>
             </div>
          </div>
       )}
    </div>
  );
}

const PredictionTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const isMonthly = data.isMonthlyMean;
    return (
      <div className="bg-white/95 backdrop-blur-sm border border-slate-200 p-4 rounded-xl shadow-xl ring-1 ring-black/5 z-50 min-w-[220px]">
        <p className="font-bold text-slate-800 text-[13px] mb-3 pb-2 border-b border-slate-100">{data.fullTime}</p>
        <div className="flex items-center justify-between gap-6 text-xs mb-3">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-sm bg-[#0284c7]" />
            <span className="font-bold text-slate-500 uppercase tracking-widest text-[10px]">{isMonthly ? 'Prediksi Mean' : 'Prediksi Level'}</span>
          </div>
          <span className="font-black text-[#0284c7] font-mono text-[13px]">
            {typeof data.value === 'number' ? data.value.toFixed(3) : data.value} m
          </span>
        </div>
        {(data.dayMax !== undefined && data.dayMin !== undefined) && (
            <div className="pt-3 border-t border-slate-100 flex justify-between gap-4">
                <div className="flex flex-col">
                    <span className="text-slate-400 uppercase tracking-widest font-black text-[9px] mb-1">{isMonthly ? 'Bulanan Max' : 'Harian Max'}</span>
                    <span className="text-emerald-600 font-bold font-mono text-[11px]">{typeof data.dayMax === 'number' ? data.dayMax.toFixed(3) : data.dayMax} m</span>
                </div>
                <div className="flex flex-col text-right">
                    <span className="text-slate-400 uppercase tracking-widest font-black text-[9px] mb-1">{isMonthly ? 'Bulanan Min' : 'Harian Min'}</span>
                    <span className="text-amber-600 font-bold font-mono text-[11px]">{typeof data.dayMin === 'number' ? data.dayMin.toFixed(3) : data.dayMin} m</span>
                </div>
            </div>
        )}
      </div>
    );
  }
  return null;
};

export function PredictionView({ predictions, startDate, endDate, setStartDate, setEndDate, predInterval, setPredInterval, onGenerate, onExport, isLoading, title, hasInsufficientData, useTrendInPrediction, setUseTrendInPrediction, viewState, setViewState }: any) {
  const { zoomDomain, yZoomDomain, zoomHistory, dragAction, vZoom } = viewState as PredictionViewState;

  const setPredField = <K extends keyof PredictionViewState>(key: K) => (
    updater: PredictionViewState[K] | ((prev: PredictionViewState[K]) => PredictionViewState[K])
  ) => {
    setViewState((prev: PredictionViewState) => ({
      ...prev,
      [key]: typeof updater === 'function' ? (updater as (p: PredictionViewState[K]) => PredictionViewState[K])(prev[key]) : updater
    }));
  };

  const setZoomDomain = setPredField('zoomDomain');
  const setYZoomDomain = setPredField('yZoomDomain');
  const setDragAction = setPredField('dragAction');
  const setVZoom = setPredField('vZoom');

  const [marqueeBox, setMarqueeBox] = useState<MarqueeSelectionBox | null>(null);
  const marqueeBoxRef = useRef<MarqueeSelectionBox | null>(null);
  const [isPanningChart, setIsPanningChart] = useState(false);
  const panAnchorRef = useRef<{
    startClientX: number;
    startClientY: number;
    plotWidth: number;
    plotHeight: number;
    origX: { start: number; end: number };
    origY: { min: number; max: number } | null;
    wasYZoomed: boolean;
  } | null>(null);
  const latestChartBoundsRef = useRef<{
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    hasY: boolean;
    zoomDomain: { start: number; end: number } | null;
    yZoomDomain: { min: number; max: number } | null;
    vZoom: number;
  }>({ xMin: 0, xMax: 0, yMin: 0, yMax: 1, hasY: false, zoomDomain: null, yZoomDomain: null, vZoom: 1 });
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number } | null>(null);
  const [dateContextMenu, setDateContextMenu] = useState<{ x: number, y: number } | null>(null);
  const [datePickerMode, setDatePickerMode] = useState<'none' | 'day' | 'month' | 'year'>('none');
  const [_isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const handleClickOutside = () => {
      setContextMenu(null);
      setDateContextMenu(null);
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  useEffect(() => {
    const el = chartScrollRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (predictions.length === 0) return;

      setZoomDomain(prev => {
        const currentDomain = prev || { start: predictions[0].timestamp.getTime(), end: predictions[predictions.length - 1].timestamp.getTime() };
        const domainLength = currentDomain.end - currentDomain.start;
        const zoomFactor = e.deltaY > 0 ? 1.1 : 0.9;
        const newLength = domainLength * zoomFactor;
        
        const minLen = 3600 * 1000;
        const maxLen = predictions[predictions.length - 1].timestamp.getTime() - predictions[0].timestamp.getTime();
        const finalLength = Math.max(minLen, Math.min(newLength, maxLen * 1.5));
        
        const center = currentDomain.start + domainLength / 2;
        return { start: center - finalLength / 2, end: center + finalLength / 2 };
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [predictions]);

  const handleDownloadImage = async () => {
    if (!chartContainerRef.current) return;
    setIsExporting(true);
    await new Promise(resolve => setTimeout(resolve, 100));

    const node = chartContainerRef.current;
    if (!node) {
      setIsExporting(false);
      return;
    }

    try {
      const cleanTitle = (title || 'Chart').trim().replace(/[/\\?%*:|"<> ]/g, '-');
      const filenameBase = `BIG-Tidal-Prediction-${cleanTitle}`;

      const width = Math.max(node.scrollWidth, node.offsetWidth, 1200);
      const height = Math.max(node.scrollHeight, node.offsetHeight, 700);

      const exportOptions = {
        filter: (el: HTMLElement) => !el.classList?.contains('export-exclude'),
        width,
        height,
        style: { transform: 'scale(1)', transformOrigin: 'top left' },
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      };

      const dataUrl = await htmlToImage.toPng(node, exportOptions);
      download(dataUrl, `${filenameBase}.png`);
    } catch (error) { 
      console.error('Gagal mengunduh grafik:', error instanceof Error ? error.message : String(error)); 
    } finally {
      setIsExporting(false);
    }
  };

  const displayPredsRaw = useMemo(() => {
    return predictions.map((p: any) => {
        const { timestamp, ...rest } = p;
        return {
            ...rest,
            timeMs: timestamp.getTime()
        };
    });
  }, [predictions]);

  const predBrushData = useMemo(() => {
    if (!displayPredsRaw.length) return [];
    const step = Math.max(1, Math.ceil(displayPredsRaw.length / 1000));
    const sampled = [];
    for (let i = 0; i < displayPredsRaw.length; i += step) {
      sampled.push({ timeMs: displayPredsRaw[i].timeMs });
    }
    if (sampled[sampled.length - 1].timeMs !== displayPredsRaw[displayPredsRaw.length - 1].timeMs) {
      sampled.push({ timeMs: displayPredsRaw[displayPredsRaw.length - 1].timeMs });
    }
    return sampled;
  }, [displayPredsRaw]);

  const displayPreds = useMemo(() => {
    let sliced = displayPredsRaw;
    if (zoomDomain) {
        sliced = displayPredsRaw.filter((d: any) => d.timeMs >= zoomDomain.start && d.timeMs <= zoomDomain.end);
    }
    
    if (sliced.length > 2500) {
        const step = Math.ceil(sliced.length / 2500);
        const sampled = [];
        for (let i = 0; i < sliced.length; i += step) {
            const chunk = sliced.slice(i, i + step);
            let min = Infinity, max = -Infinity, sum = 0;
            chunk.forEach(c => {
                if (c.value < min) min = c.value;
                if (c.value > max) max = c.value;
                sum += c.value;
            });
            const meanVal = sum / chunk.length;
            const midNode = chunk[Math.floor(chunk.length / 2)];
            sampled.push({
                ...midNode,
                value: parseFloat(meanVal.toFixed(3)),
                range: [parseFloat(min.toFixed(3)), parseFloat(max.toFixed(3))]
            });
        }
        return sampled;
    }
    return sliced;
  }, [displayPredsRaw, zoomDomain]);

  const moonEvents = useMemo(() => getMoonEvents(displayPreds), [displayPreds]);

  const predYDomain = useMemo(() => {
    if (yZoomDomain) {
      const center = (yZoomDomain.max + yZoomDomain.min) / 2;
      const span = (yZoomDomain.max - yZoomDomain.min) / 2;
      return [
        center - (span / vZoom),
        center + (span / vZoom)
      ];
    }
    if (!displayPreds.length) return ['auto', 'auto'];
    
    let min = Number.MAX_VALUE;
    let max = -Number.MAX_VALUE;
    displayPreds.forEach((d: any) => {
        const valMin = d.dayMin !== undefined ? d.dayMin : d.value;
        const valMax = d.dayMax !== undefined ? d.dayMax : d.value;
        if (valMin < min) min = valMin;
        if (valMax > max) max = valMax;
    });
    
    if (min === Number.MAX_VALUE) return ['auto', 'auto'];
    
    const padding = Math.max(0.05, (max - min) * 0.1);
    const boundedMin = min - padding;
    const boundedMax = max + padding;
    
    const center = (boundedMax + boundedMin) / 2;
    const span = (boundedMax - boundedMin) / 2;
    
    return [
        center - (span / vZoom),
        center + (span / vZoom)
    ];
  }, [displayPreds, vZoom, yZoomDomain]);

  latestChartBoundsRef.current = {
    xMin: zoomDomain ? zoomDomain.start : (displayPredsRaw[0]?.timeMs || 0),
    xMax: zoomDomain ? zoomDomain.end : (displayPredsRaw[displayPredsRaw.length - 1]?.timeMs || 0),
    yMin: Array.isArray(predYDomain) && typeof predYDomain[0] === 'number' ? predYDomain[0] : 0,
    yMax: Array.isArray(predYDomain) && typeof predYDomain[1] === 'number' ? predYDomain[1] : 1,
    hasY: Array.isArray(predYDomain) && typeof predYDomain[0] === 'number' && typeof predYDomain[1] === 'number',
    zoomDomain,
    yZoomDomain,
    vZoom
  };

  useEffect(() => {
    if (!marqueeBox) return;
    const handleWindowMouseMove = (e: MouseEvent) => {
      const el = chartScrollRef.current;
      const box = marqueeBoxRef.current;
      if (!el || !box) return;
      const rect = el.getBoundingClientRect();
      const rawX = e.clientX - rect.left;
      const rawY = e.clientY - rect.top;
      const curX = Math.max(box.plotLeft, Math.min(box.plotLeft + box.plotWidth, rawX));
      const curY = Math.max(box.plotTop, Math.min(box.plotTop + box.plotHeight, rawY));
      const next = { ...box, curX, curY };
      marqueeBoxRef.current = next;
      setMarqueeBox(next);
    };

    const handleWindowMouseUp = () => {
      const box = marqueeBoxRef.current;
      marqueeBoxRef.current = null;
      setMarqueeBox(null);
      if (!box) return;

      const left = Math.min(box.startX, box.curX);
      const right = Math.max(box.startX, box.curX);
      const top = Math.min(box.startY, box.curY);
      const bottom = Math.max(box.startY, box.curY);
      const dx = right - left;
      const dy = bottom - top;
      if (dx < 8 && dy < 8) return;

      const bounds = latestChartBoundsRef.current;
      const fx1 = (left - box.plotLeft) / box.plotWidth;
      const fx2 = (right - box.plotLeft) / box.plotWidth;
      const fy1 = (top - box.plotTop) / box.plotHeight;
      const fy2 = (bottom - box.plotTop) / box.plotHeight;

      const willZoomX = dx >= 8 && bounds.xMax > bounds.xMin;
      const willZoomY = dy >= 8 && bounds.hasY && bounds.yMax > bounds.yMin;
      if (!willZoomX && !willZoomY) return;

      let nextZoomDomain = bounds.zoomDomain;
      if (willZoomX) {
        const xSpan = bounds.xMax - bounds.xMin;
        const newStart = Math.round(bounds.xMin + fx1 * xSpan);
        const newEnd = Math.round(bounds.xMin + fx2 * xSpan);
        if (newEnd - newStart >= 1000) {
          nextZoomDomain = { start: newStart, end: newEnd };
        }
      }
      let nextYZoomDomain = bounds.yZoomDomain;
      let nextVZoom = bounds.vZoom;
      if (willZoomY) {
        const ySpan = bounds.yMax - bounds.yMin;
        const newYMax = bounds.yMax - fy1 * ySpan;
        const newYMin = bounds.yMax - fy2 * ySpan;
        if (newYMax - newYMin >= 0.001) {
          nextYZoomDomain = { min: newYMin, max: newYMax };
          nextVZoom = 1;
        }
      }

      setViewState((prev: PredictionViewState) => ({
        ...prev,
        zoomHistory: [...prev.zoomHistory.slice(-19), {
          x: bounds.zoomDomain,
          y: bounds.yZoomDomain,
          vZoom: bounds.vZoom
        }],
        zoomDomain: nextZoomDomain,
        yZoomDomain: nextYZoomDomain,
        vZoom: nextVZoom
      }));
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [!!marqueeBox]);

  useEffect(() => {
    if (!isPanningChart) return;
    const handlePanMove = (e: MouseEvent) => {
      const anchor = panAnchorRef.current;
      if (!anchor) return;
      const deltaPxX = e.clientX - anchor.startClientX;
      const deltaPxY = e.clientY - anchor.startClientY;
      const xSpan = anchor.origX.end - anchor.origX.start;
      const dxMs = -(deltaPxX / anchor.plotWidth) * xSpan;
      const nextX = {
        start: Math.round(anchor.origX.start + dxMs),
        end: Math.round(anchor.origX.end + dxMs)
      };
      if (anchor.origY && anchor.wasYZoomed) {
        const ySpan = anchor.origY.max - anchor.origY.min;
        const dyVal = (deltaPxY / anchor.plotHeight) * ySpan;
        setViewState((prev: PredictionViewState) => ({
          ...prev,
          zoomDomain: nextX,
          yZoomDomain: {
            min: anchor.origY!.min + dyVal,
            max: anchor.origY!.max + dyVal
          },
          vZoom: 1
        }));
      } else {
        setZoomDomain(nextX);
      }
    };
    const handlePanUp = () => {
      panAnchorRef.current = null;
      setIsPanningChart(false);
    };
    window.addEventListener('mousemove', handlePanMove);
    window.addEventListener('mouseup', handlePanUp);
    return () => {
      window.removeEventListener('mousemove', handlePanMove);
      window.removeEventListener('mouseup', handlePanUp);
    };
  }, [isPanningChart]);

  const stepBackZoom = () => {
    setViewState((prev: PredictionViewState) => {
      if (!prev.zoomHistory.length) return prev;
      const last = prev.zoomHistory[prev.zoomHistory.length - 1];
      return {
        ...prev,
        zoomDomain: last.x,
        yZoomDomain: last.y,
        vZoom: last.vZoom,
        zoomHistory: prev.zoomHistory.slice(0, -1)
      };
    });
  };

  const zoomOut = () => {
    setViewState((prev: PredictionViewState) => ({
      ...prev,
      zoomDomain: null,
      yZoomDomain: null,
      vZoom: 1,
      zoomHistory: []
    }));
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-[#e2e8f0] p-8 shadow-sm">
        <div className="flex items-center gap-5 mb-10">
          <div className="p-4 bg-emerald-50 rounded-2xl text-emerald-500 shadow-inner">
            <TrendingUp size={28} />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800">{title}</h2>
            <p className="text-sm text-slate-500">Buat prediksi tinggi muka laut berdasarkan konstanta harmonik yang dihitung.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-end">
          <div className="space-y-3 relative">
            <label className="text-xs font-black text-slate-700 font-display uppercase tracking-wider">Tanggal Mulai</label>
            <div className="relative group">
              <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#0284c7] transition-colors" size={20} />
              <input 
                type="date"
                value={startDate} 
                onChange={(e) => setStartDate(e.target.value)}
                onContextMenu={(e) => {
                   e.preventDefault();
                   e.stopPropagation();
                   const rect = e.currentTarget.getBoundingClientRect();
                   setDateContextMenu({ x: rect.left, y: rect.bottom });
                }}
                className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-black text-slate-800 outline-none focus:ring-4 focus:ring-sky-100 transition-all font-mono"
              />
            </div>
            {dateContextMenu && (
              <div 
                className="fixed bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-[60] overflow-hidden w-56 animate-in fade-in zoom-in-95 duration-100"
                style={{ top: dateContextMenu.y, left: dateContextMenu.x }}
                onClick={(e) => e.stopPropagation()}
              >
                <button 
                  className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors"
                  onClick={() => { setDatePickerMode('day'); setDateContextMenu(null); }}
                >
                  Satu hari tertentu
                </button>
                <button 
                  className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors"
                  onClick={() => { setDatePickerMode('month'); setDateContextMenu(null); }}
                >
                  Satu bulan tertentu
                </button>
                <button 
                  className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors"
                  onClick={() => { setDatePickerMode('year'); setDateContextMenu(null); }}
                >
                  Satu tahun tertentu
                </button>
              </div>
            )}
          </div>
          <div className="space-y-3">
            <label className="text-xs font-black text-slate-700 font-display uppercase tracking-wider">Tanggal Selesai</label>
            <div className="relative group">
              <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#0284c7] transition-colors" size={20} />
              <input 
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={cn(
                  "w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-black text-slate-800 outline-none focus:ring-4 focus:ring-sky-100 transition-all font-mono",
                  endDate < startDate && "border-red-300 focus:ring-red-100"
                )}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {endDate < startDate && (
              <span className="text-[10px] text-red-500 font-bold uppercase animate-pulse px-2">
                <AlertCircle size={10} className="inline mr-1" /> Tanggal Tidak Valid
              </span>
            )}
            {hasInsufficientData && (
              <span className="text-[10px] text-rose-500 font-bold uppercase animate-pulse px-2 mb-2 text-center">
                 Kurang dari 29 Piantan
              </span>
            )}
            <label className="flex items-center gap-2 px-2 py-2 mb-2 cursor-pointer group">
              <input 
                 type="checkbox" 
                 checked={useTrendInPrediction} 
                 onChange={(e) => setUseTrendInPrediction(e.target.checked)}
                 className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
              />
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-widest pt-0.5 group-hover:text-slate-800 transition-colors">Sertakan Trend (Iterative SSA)</span>
            </label>
            <button 
              onClick={onGenerate}
              disabled={isLoading || !startDate || !endDate || endDate < startDate || hasInsufficientData}
              className="w-full py-3.5 bg-[#0284c7] text-white rounded-2xl font-black hover:bg-[#0ea5e9] transition-all flex items-center justify-center gap-3 shadow-xl shadow-sky-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw size={20} />
              {isLoading ? 'Menghitung Prediksi...' : 'Hitung Prediksi'}
            </button>
          </div>
        </div>
      </div>

      {predictions.length > 0 && (
        <div ref={chartContainerRef} className="bg-white rounded-2xl border border-[#e2e8f0] p-6 shadow-sm relative">
          {contextMenu && (
            <div 
              className="absolute bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50 overflow-hidden w-48 animate-in fade-in zoom-in-95 duration-100"
              style={{ top: contextMenu.y - 120, left: contextMenu.x - 300 }} // adjust if needed based on relative positioning
            >
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  zoomOut();
                  setContextMenu(null);
                }}
              >
                <span>Reset Zoom</span>
              </button>
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  onExport('csv');
                  setContextMenu(null);
                }}
              >
                <span>Unduh CSV</span>
              </button>
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  onExport('txt');
                  setContextMenu(null);
                }}
              >
                <span>Unduh TXT</span>
              </button>
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  handleDownloadImage();
                  setContextMenu(null);
                }}
              >
                <span>Unduh PNG</span>
              </button>
            </div>
          )}
          <div className="flex flex-wrap justify-between items-center gap-3 mb-8 px-2">
            <h3 className="font-black text-slate-800 text-lg font-display">Predicted Mean Sea Level (m)</h3>
            <div className="flex flex-wrap items-center gap-2">
              {zoomHistory.length > 0 && (
                <button onClick={stepBackZoom} className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors" title="Kembali ke level zoom sebelumnya">
                  <Undo2 size={13} /> Zoom Back
                </button>
              )}
              {(zoomDomain || yZoomDomain || vZoom !== 1) && (
                <button onClick={zoomOut} className="flex items-center gap-2 px-4 py-2 bg-sky-100 hover:bg-sky-200 border border-sky-200 rounded-xl text-xs font-bold text-sky-700 transition-colors" title="Reset Zoom X & Y (atau double-click grafik)"><ZoomOut size={14} /> Reset Zoom</button>
              )}
              <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button onClick={() => setDragAction('zoom')} className={`px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider transition-colors flex items-center gap-1 ${dragAction === 'zoom' ? 'bg-white shadow-sm text-sky-700' : 'text-slate-500 hover:text-slate-700'}`} title="Drag kotak pada grafik untuk Zoom Window (X & Y)"><Scan size={11} /> Zoom Window</button>
                <button onClick={() => setDragAction('pan')} className={`px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider transition-colors flex items-center gap-1 ${dragAction === 'pan' ? 'bg-white shadow-sm text-sky-700' : 'text-slate-500 hover:text-slate-700'}`} title="Geser tampilan grafik"><Move size={11} /> Geser</button>
              </div>
              <button 
                onClick={() => onExport('csv')}
                className="flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Download size={14} /> CSV
              </button>
              <button 
                onClick={() => onExport('txt')}
                className="flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Download size={14} /> TXT
              </button>
              <button 
                onClick={handleDownloadImage}
                className="flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Download size={14} /> PNG
              </button>
              <select
                  value={predInterval}
                  onChange={(e) => {
                      const val = Number(e.target.value);
                      setPredInterval(val);
                      onGenerate(val);
                  }}
                  disabled={(() => {
                      const start = new Date(startDate);
                      const end = new Date(endDate);
                      return Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)) > 31;
                  })()}
                  className="px-3 py-1 bg-sky-50 text-[#0284c7] border border-sky-200 text-xs font-bold rounded-lg outline-none cursor-pointer focus:ring-2 focus:ring-sky-200"
              >
                  <option value={60}>Interval: 1 Hour</option>
                  <option value={1}>Interval: 1 Minute</option>
              </select>
            </div>
          </div>
          <div 
             ref={chartScrollRef} 
             className="relative group h-[400px] w-full" 
             style={{ willChange: 'transform, opacity', transform: 'translateZ(0)' }}
             onMouseDown={(e) => {
                if (e.button !== 0 || contextMenu || !displayPredsRaw.length) return;
                const target = e.target as HTMLElement;
                if (target.closest('button, input, select, .export-exclude, .recharts-brush, .recharts-legend-wrapper')) return;
                const plot = getChartPlotBounds(chartScrollRef.current);
                if (!plot) return;
                const px = e.clientX - plot.containerLeft;
                const py = e.clientY - plot.containerTop;
                if (px < plot.left - 4 || px > plot.left + plot.width + 4 || py < plot.top - 4 || py > plot.top + plot.height + 4) return;
                const clampedX = Math.max(plot.left, Math.min(plot.left + plot.width, px));
                const clampedY = Math.max(plot.top, Math.min(plot.top + plot.height, py));

                if (dragAction === 'zoom') {
                    const box: MarqueeSelectionBox = {
                        startX: clampedX,
                        startY: clampedY,
                        curX: clampedX,
                        curY: clampedY,
                        plotLeft: plot.left,
                        plotTop: plot.top,
                        plotWidth: plot.width,
                        plotHeight: plot.height
                    };
                    marqueeBoxRef.current = box;
                    setMarqueeBox(box);
                } else if (dragAction === 'pan') {
                    const bounds = latestChartBoundsRef.current;
                    panAnchorRef.current = {
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        plotWidth: plot.width,
                        plotHeight: plot.height,
                        origX: { start: bounds.xMin, end: bounds.xMax },
                        origY: bounds.hasY ? { min: bounds.yMin, max: bounds.yMax } : null,
                        wasYZoomed: !!(bounds.yZoomDomain || bounds.vZoom !== 1)
                    };
                    setIsPanningChart(true);
                }
             }}
             onDoubleClick={(e) => {
                const target = e.target as HTMLElement;
                if (target.closest('button, input, select, .export-exclude, .recharts-brush, .recharts-legend-wrapper')) return;
                if (zoomDomain || yZoomDomain || vZoom !== 1) {
                    zoomOut();
                }
             }}
             onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY });
             }}
          >
            {marqueeBox && (() => {
              const left = Math.min(marqueeBox.startX, marqueeBox.curX);
              const top = Math.min(marqueeBox.startY, marqueeBox.curY);
              const width = Math.abs(marqueeBox.curX - marqueeBox.startX);
              const height = Math.abs(marqueeBox.curY - marqueeBox.startY);
              const bounds = latestChartBoundsRef.current;
              const fx1 = (left - marqueeBox.plotLeft) / marqueeBox.plotWidth;
              const fx2 = (left + width - marqueeBox.plotLeft) / marqueeBox.plotWidth;
              const fy1 = (top - marqueeBox.plotTop) / marqueeBox.plotHeight;
              const fy2 = (top + height - marqueeBox.plotTop) / marqueeBox.plotHeight;
              const tStart = bounds.xMin + fx1 * (bounds.xMax - bounds.xMin);
              const tEnd = bounds.xMin + fx2 * (bounds.xMax - bounds.xMin);
              const yTop = bounds.yMax - fy1 * (bounds.yMax - bounds.yMin);
              const yBot = bounds.yMax - fy2 * (bounds.yMax - bounds.yMin);
              return (
                <div
                  className="pointer-events-none absolute z-30 border-2 border-dashed border-[#0284c7] bg-sky-500/15 shadow-sm rounded-[2px]"
                  style={{ left, top, width, height }}
                >
                  {(width >= 12 || height >= 12) && bounds.xMax > bounds.xMin && (
                    <div className="absolute -top-7 left-0 whitespace-nowrap bg-slate-900/90 text-white text-[10px] font-mono font-bold px-2 py-0.5 rounded shadow-md">
                      {formatUTC(new Date(tStart), 'dd/MM HH:mm')} – {formatUTC(new Date(tEnd), 'dd/MM HH:mm')}
                      {bounds.hasY && height >= 8 ? ` • ${yBot.toFixed(2)}m – ${yTop.toFixed(2)}m` : ''}
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="export-exclude absolute right-8 top-2 flex flex-col gap-1 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
              <button onClick={() => setVZoom(z => z * 1.25)} className="p-1.5 bg-white border border-slate-200 rounded shadow-sm text-slate-600 hover:bg-slate-50 hover:text-sky-600 transition-colors" title="Zoom In Vertical">
                <ZoomIn size={14} />
              </button>
              <button onClick={() => { setVZoom(1); setYZoomDomain(null); }} className="p-1.5 bg-white border border-slate-200 rounded shadow-sm text-slate-600 hover:bg-slate-50 hover:text-sky-600 transition-colors" title="Reset Vertical Zoom">
                <Maximize size={14} />
              </button>
              <button onClick={() => setVZoom(z => z * 0.8)} className="p-1.5 bg-white border border-slate-200 rounded shadow-sm text-slate-600 hover:bg-slate-50 hover:text-sky-600 transition-colors" title="Zoom Out Vertical">
                <ZoomOut size={14} />
              </button>
            </div>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart 
                data={displayPreds} 
                margin={{ bottom: 20 }}
                style={{ cursor: dragAction === 'pan' ? (isPanningChart ? 'grabbing' : 'grab') : 'crosshair', userSelect: 'none' }}
              >
              <defs>
                <linearGradient id="colorVal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0284c7" stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#0284c7" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid fill="transparent" strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="timeMs" 
                type="number"
                scale="time"
                domain={zoomDomain ? [zoomDomain.start, zoomDomain.end] : ['dataMin', 'dataMax']}
                allowDataOverflow
                tick={<CustomXAxisTick />}
                minTickGap={30}
                axisLine={false} 
                height={45}
              />
              <YAxis 
                tickFormatter={(val: number) => val.toFixed(3)}
                label={{ value: 'Elevasi (m)', angle: -90, position: 'insideLeft', offset: -10, style: { fontSize: '11px', fontWeight: 'bold', fill: '#475569' } }}
                tick={{fontSize: 9, fill: '#64748b'}} 
                axisLine={false} 
                domain={predYDomain}
                allowDataOverflow
                width={80}
              />
              <Tooltip content={<PredictionTooltip />} />
              
              {moonEvents.map((me, i) => (
                <ReferenceLine key={i} x={me.time} ifOverflow="hidden" stroke="none" label={{ position: 'top', value: me.symbol, fontSize: 16 }} />
              ))}

              {displayPreds.length > 0 && displayPreds[0].range && (
                <Area 
                  type="monotone" 
                  dataKey="range" 
                  stroke="none" 
                  fill="#bae6fd" 
                  fillOpacity={0.5} 
                  animationDuration={0} 
                  isAnimationActive={false}
                  connectNulls 
                />
              )}

              <Area 
                type="monotone" 
                dataKey="value" 
                stroke="#0284c7" 
                strokeWidth={2} 
                fillOpacity={1} 
                fill="url(#colorVal)" 
                animationDuration={0} 
                isAnimationActive={false}
                connectNulls 
              />

              <Brush 
                {...{data: predBrushData} as any}
                dataKey="timeMs" 
                tickFormatter={(val: number) => formatUTC(new Date(val), 'MMM yyyy')}
                height={30} 
                stroke="#cbd5e1" 
                travellerWidth={10} 
                fill="#f8fafc" 
                onChange={(e: any) => {
                  if (e && e.startIndex !== undefined && e.endIndex !== undefined) {
                    const startMs = predBrushData[e.startIndex]?.timeMs;
                    const endMs = predBrushData[e.endIndex]?.timeMs;
                    if (startMs && endMs) {
                      setZoomDomain({ start: startMs, end: endMs });
                    }
                  }
                }}
              />
            </AreaChart>
            </ResponsiveContainer>
          </div>
          {predictions.length > (365 * 24) && (
             <div className="mt-4 px-3 py-1.5 bg-amber-50 text-amber-600 text-[10px] font-bold rounded-lg uppercase tracking-widest text-center border border-amber-100 flex items-center justify-center gap-2">
                 <AlertCircle size={14} /> Tampilan Grafik Diagregasi ke Monthly-Mean untuk Performa ({predictions.length.toLocaleString()} Jam Data Prediksi BISA DI-EXPORT)
             </div>
          )}
          <div className="mt-6 border-t border-slate-100 pt-6">
             <div className="flex items-center gap-2 text-amber-500 mb-4 px-2">
                <AlertCircle size={16} />
                <span className="text-[10px] font-bold uppercase tracking-widest">Catatan Penting</span>
             </div>
             <p className="text-xs text-slate-500 leading-relaxed px-2">
                Prediksi dihitung menggunakan konstanta harmonik yang dihitung dari data input. Akurasi sangat bergantung pada panjang data input (ideal minimal 15-30 hari) dan kualitas pembersihan data awal.
             </p>
          </div>
        </div>
      )}

      {datePickerMode !== 'none' && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[100] px-4">
          <div className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 w-full max-w-sm animate-in fade-in zoom-in-95 duration-200">
             <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
               <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">
                 {datePickerMode === 'day' && 'Pilih Tanggal'}
                 {datePickerMode === 'month' && 'Pilih Bulan'}
                 {datePickerMode === 'year' && 'Pilih Tahun'}
               </h3>
               <button onClick={() => setDatePickerMode('none')} className="text-slate-400 hover:text-rose-500 transition-colors">
                  <X size={20} />
               </button>
             </div>
             
             {datePickerMode === 'day' && (
                 <input type="date" id="day-picker-input" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus:ring-4 focus:ring-sky-100 outline-none transition-all font-mono" defaultValue={startDate} />
             )}
             {datePickerMode === 'month' && (
                 <input type="month" id="month-picker-input" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus:ring-4 focus:ring-sky-100 outline-none transition-all font-mono" defaultValue={startDate.slice(0, 7)} />
             )}
             {datePickerMode === 'year' && (
                 <input type="number" id="year-picker-input" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus:ring-4 focus:ring-sky-100 outline-none transition-all font-mono" defaultValue={startDate.slice(0, 4)} min={1900} max={2100} />
             )}

             <div className="flex justify-end gap-3 mt-8">
                 <button onClick={() => setDatePickerMode('none')} className="px-5 py-2.5 rounded-xl font-bold text-slate-500 hover:bg-slate-100 transition-colors">Batal</button>
                 <button onClick={() => {
                     if (datePickerMode === 'day') {
                         const val = (document.getElementById('day-picker-input') as HTMLInputElement).value;
                         if (val) {
                             setStartDate(val);
                             setEndDate(val);
                         }
                     } else if (datePickerMode === 'month') {
                         const val = (document.getElementById('month-picker-input') as HTMLInputElement).value;
                         if (val) {
                             const [year, month] = val.split('-');
                             setStartDate(`${year}-${month}-01`);
                             const lastDay = new Date(Number(year), Number(month), 0).getDate();
                             setEndDate(`${year}-${month}-${lastDay.toString().padStart(2, '0')}`);
                         }
                     } else if (datePickerMode === 'year') {
                         const val = (document.getElementById('year-picker-input') as HTMLInputElement).value;
                         if (val) {
                             setStartDate(`${val}-01-01`);
                             setEndDate(`${val}-12-31`);
                         }
                     }
                     setDatePickerMode('none');
                 }} className="px-5 py-2.5 rounded-xl font-black text-white bg-sky-600 hover:bg-sky-700 transition-all shadow-lg shadow-sky-200 active:scale-95">Terapkan</button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CombinationModal({ availableSensors, onApply, onCancel, currentSettings }: any) {
    const [enabled, setEnabled] = useState(currentSettings.enabled);
    const [referenceSensor, setReferenceSensor] = useState(currentSettings.referenceSensor || availableSensors[0] || '');
    const [sourceSensors, setSourceSensors] = useState<string[]>(currentSettings.sourceSensors || []);

    const toggleSource = (s: string) => {
        setSourceSensors(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
    };

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-200">
                <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                        <Layers size={20} className="text-sky-500" />
                        Sensor Combination
                    </h3>
                    <button onClick={onCancel} className="text-slate-400 hover:text-slate-600 transition-colors">
                        <X size={24} />
                    </button>
                </div>
                <div className="p-6 space-y-6">
                    <div className="flex items-center justify-between p-4 bg-sky-50 rounded-2xl border border-sky-100">
                        <div className="flex flex-col">
                            <span className="text-sm font-black text-sky-900">Aktifkan Kombinasi</span>
                            <span className="text-[10px] text-sky-600 font-bold uppercase tracking-wider">Isi data kosong (NaN) otomatis</span>
                        </div>
                        <input 
                            type="checkbox" 
                            checked={enabled} 
                            onChange={(e) => setEnabled(e.target.checked)}
                            className="w-5 h-5 rounded text-sky-600 border-sky-300 focus:ring-sky-500"
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Sensor Utama (Lead)</label>
                        <select 
                            value={referenceSensor}
                            onChange={(e) => setReferenceSensor(e.target.value)}
                            className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 focus:ring-2 focus:ring-sky-500 outline-none"
                        >
                            <option value="">Semua Sensor (Gunakan urutan dibawah)</option>
                            {availableSensors.map((s: string) => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Sensor Sumber untuk Mengisi Gap</label>
                        <div className="grid grid-cols-1 gap-2 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                            {availableSensors.map((s: string) => (
                                <label key={s} className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${sourceSensors.includes(s) ? 'bg-sky-50 border-sky-200 outline-2 outline-sky-500/20' : 'bg-white border-slate-200 hover:border-slate-300'}`}>
                                    <input 
                                        type="checkbox" 
                                        checked={sourceSensors.includes(s)}
                                        onChange={() => toggleSource(s)}
                                        className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                                    />
                                    <span className={`text-sm font-bold ${s === referenceSensor ? 'text-sky-700 underline' : 'text-slate-700'}`}>{s} {s === referenceSensor && '(Lead)'}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="p-6 bg-slate-50 border-t border-slate-100 flex gap-3">
                    <button onClick={onCancel} className="flex-1 py-3 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors">Batal</button>
                    <button 
                        onClick={() => onApply({ enabled, referenceSensor, sourceSensors })}
                        className="flex-1 py-3 bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-sky-200 transition-all active:scale-[0.98]"
                    >
                        Terapkan
                    </button>
                </div>
            </div>
        </div>
    );
}

export function StatCard({ label, value, trend, trendColor, valueClassName, rightElement }: { label: string, value: React.ReactNode, trend: string, trendColor?: string, valueClassName?: string, rightElement?: React.ReactNode }) {
  return (
    <div className="relative h-full min-h-[140px] bg-white p-5 lg:p-6 rounded-2xl border border-slate-200/60 shadow-sm hover:shadow-lg transition-all flex flex-col items-center justify-center gap-1 group text-center">
      <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-sky-100/50 to-transparent rounded-bl-full -mr-4 -mt-4 transition-transform group-hover:scale-110" />
        <div className="absolute bottom-0 left-0 w-24 h-24 bg-gradient-to-tr from-indigo-50/40 to-transparent rounded-tr-full -ml-4 -mb-4 transition-transform group-hover:scale-110" />
      </div>
      
      <div className="text-[11px] font-black text-slate-500 uppercase tracking-widest font-display z-10 mb-1">{label}</div>
      <div className="flex items-center justify-center gap-3 sm:gap-4 z-10 w-full max-w-full">
        <div className={cn("text-3xl sm:text-4xl xl:text-[2.35rem] 2xl:text-5xl leading-tight font-black text-transparent bg-clip-text bg-gradient-to-br from-sky-600 to-indigo-600 font-display tracking-tighter drop-shadow-sm break-words", valueClassName)}>{value}</div>
        {rightElement}
      </div>
      <div className={cn("text-[11px] font-bold z-10 mt-3 bg-slate-50/80 px-3 py-1 rounded-full border border-slate-100 whitespace-nowrap", trendColor || "text-slate-400")}>{trend}</div>
    </div>
  );
}
