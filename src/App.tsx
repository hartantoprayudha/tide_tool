import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Database,
  Search, 
  ArrowLeft,
  Radio, 
  Piano, 
  TrendingUp, 
  Settings, 
  Download, 
  FileText,
  Upload,
  Calendar,
  AlertCircle,
  Clock,
  Waves,
  CheckCircle2,
  Trash2,
  RefreshCw,
  FileSpreadsheet,
  ZoomIn,
  ZoomOut,
  Maximize,
  X,
  Layers,
  Info,
  ClipboardList,
  BookOpen,
  Map as MapIcon,
  ChevronLeft,
  ChevronRight,
  PanelRightClose,
  PanelRightOpen,
  Wrench,
  Globe,
  Code,
  Copy,
  Check,
  RotateCw,
  Server,
  ExternalLink,
  ShieldAlert,
  AlertTriangle,
  Filter,
  Scan,
  Move,
  Undo2
} from 'lucide-react';
import ConnectView from './ConnectView';
import SummarizeView from './SummarizeView';
import UtilitiesView from './UtilitiesView';
import TsunamiAnalysisView from './TsunamiAnalysisView';
import { getAllStations, searchStations, findStationByNameOrId, registerDbStations, syncStationListFromDb, TideStation } from './tideStations';

import { 
  ComposedChart,
  Scatter,
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  Legend,
  Brush,
  ReferenceLine,
  ReferenceArea
} from 'recharts';
import Papa from 'papaparse';
import { cn } from '@/src/lib/utils';
import { format, addDays, parse, isValid } from 'date-fns';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import * as htmlToImage from 'html-to-image';
import download from 'downloadjs';
import { jsPDF } from 'jspdf';

// --- UTILS ---
const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface MarqueeSelectionBox {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  plotLeft: number;
  plotTop: number;
  plotWidth: number;
  plotHeight: number;
}

interface ZoomHistoryEntry {
  x: { start: number; end: number } | null;
  y: { min: number; max: number } | null;
  vZoom: number;
}

interface DashboardViewState {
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

const createDefaultDashboardViewState = (): DashboardViewState => ({
  isControlsOpen: true,
  hiddenLines: {
    combined: true,
    interpolated: true,
    predictedLevel: false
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

interface PredictionViewState {
  zoomDomain: { start: number; end: number } | null;
  yZoomDomain: { min: number; max: number } | null;
  zoomHistory: ZoomHistoryEntry[];
  dragAction: 'zoom' | 'pan';
  vZoom: number;
}

const createDefaultPredictionViewState = (): PredictionViewState => ({
  zoomDomain: null,
  yZoomDomain: null,
  zoomHistory: [],
  dragAction: 'zoom',
  vZoom: 1
});

const getChartPlotBounds = (container: HTMLElement | null) => {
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

const formatUTC = (date: Date, fmt: string) => {
  const ms = date.getTime();
  if (isNaN(ms)) return "Invalid Date";
  const y = date.getUTCFullYear();
  const monthIdx = date.getUTCMonth();
  const monthNum = monthIdx + 1;
  const dayNum = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = date.getUTCSeconds();

  const MM = monthNum < 10 ? '0' + monthNum : String(monthNum);
  const dd = dayNum < 10 ? '0' + dayNum : String(dayNum);
  const HH = hours < 10 ? '0' + hours : String(hours);
  const mm = minutes < 10 ? '0' + minutes : String(minutes);
  const ss = seconds < 10 ? '0' + seconds : String(seconds);

  if (fmt === 'HH:mm') return `${HH}:${mm}`;
  if (fmt === 'dd/MM/yyyy') return `${dd}/${MM}/${y}`;
  if (fmt === 'dd/MM/yyyy HH:mm:ss') return `${dd}/${MM}/${y} ${HH}:${mm}:${ss}`;
  if (fmt === 'yyyy-MM-dd HH:mm:ss') return `${y}-${MM}-${dd} ${HH}:${mm}:${ss}`;
  if (fmt === 'yyyyMMdd') return `${y}${MM}${dd}`;
  if (fmt === 'ddMMyy') return `${dd}${MM}${String(y).slice(-2)}`;
  if (fmt === 'dd MMM yyyy HH:mm:ss') return `${dd} ${MONTH_NAMES_SHORT[monthIdx] || MM} ${y} ${HH}:${mm}:${ss}`;

  const yyyy = String(y);
  const yy = yyyy.slice(-2);
  const M = String(monthNum);
  const MMM = MONTH_NAMES_SHORT[monthIdx] || MM;
  const d = String(dayNum);
  const H = String(hours);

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

const CustomXAxisTick = ({ x, y, payload }: any) => {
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

// --- TYPES ---
interface TideRecord {
  timestamp: Date;
  raw: number;
  combined: number;
  filtered: number;
  interpolated: number;
  isOutlier: boolean;
  predictedLevel?: number;
  allSamples?: Record<string, number>;
  stlTrendVal?: number;
  ssaTrendVal?: number;
  robustStlTrendVal?: number;
}

interface ConstituentResult {
  comp: string;
  amp: number;
  phase: number;
  desc: string;
  freq: number;
  v0: number;
  snr?: number;
  nodal?: { f: number, u: number };
  rayleighPassed?: boolean;
  rayleighReason?: string;
  conflictingComp?: string;
}

// --- CONSTANTS ---
// Frequencies in cycles per hour
const HARMONIC_FREQS: Record<string, { f: number, d: string }> = {


  'M2': { f: 0.080511401, d: 'Principal lunar semidiurnal' },
  'S2': { f: 0.083333333, d: 'Principal solar semidiurnal' },
  'K1': { f: 0.041780746, d: 'Luni-solar diurnal' },
  'O1': { f: 0.038730654, d: 'Lunar diurnal' },
  'N2': { f: 0.078999249, d: 'Larger lunar elliptic semidiurnal' },
  'K2': { f: 0.083561492, d: 'Luni-solar semidiurnal' },
  'P1': { f: 0.041552587, d: 'Solar diurnal' },
  'M4': { f: 0.161022801, d: 'Shallow water overtides of principal lunar' },
  'MS4': { f: 0.163844734, d: 'Shallow water constituent' },
  'Q1': { f: 0.037218503, d: 'Larger lunar elliptic diurnal' },
  'J1': { f: 0.043292898, d: 'Smaller lunar elliptic diurnal' },
  'OO1': { f: 0.044830840, d: 'Lunar diurnal' },
  '2N2': { f: 0.077487098, d: 'Lunar semidiurnal' },
  'MU2': { f: 0.077689470, d: 'Variational' },
  'NU2': { f: 0.079201621, d: 'Lunar semidiurnal' },
  'L2': { f: 0.082023552, d: 'Smaller lunar elliptic semidiurnal' },
  'T2': { f: 0.083219261, d: 'Principal solar' },
  'S4': { f: 0.166666667, d: 'Solar semidiurnal overtide' },
  'M6': { f: 0.241534202, d: 'Lunar semidiurnal overtide' },
  'S6': { f: 0.250000000, d: 'Solar semidiurnal overtide' },
  'MN4': { f: 0.159510646, d: 'Shallow water quarter diurnal' },
  'MSf': { f: 0.002821933, d: 'Lunisolar synodic fortnightly' },
  'Mf': { f: 0.003050013, d: 'Lunar fortnightly' },
  'Mm': { f: 0.001512151, d: 'Lunar monthly' },
  'Ssa': { f: 0.000228159, d: 'Solar semi-annual' },
  'Sa': { f: 0.000114079, d: 'Solar annual' },
  'RHO1': { f: 0.034661706, d: 'Larger lunar elliptic diurnal' },
  'M1': { f: 0.040268595, d: 'Smaller lunar elliptic diurnal' },
  'PI1': { f: 0.041438515, d: 'Solar diurnal' },
  '2Q1': { f: 0.035706434, d: 'Elliptic diurnal' },
  '2SM2': { f: 0.086155266, d: 'Shallow water semidiurnal' },
  'M3': { f: 0.120767102, d: 'Lunar terdiurnal' },
  'M8': { f: 0.322045602, d: 'Shallow water eighth diurnal' },
  '2MK3': { f: 0.122292147, d: 'Shallow water terdiurnal' },
  'MSM': { f: 0.001309781, d: 'Lunar monthly' },
  'ALP1': { f: 0.034396570, d: 'Diurnal' },
  'SIG1': { f: 0.035908722, d: 'Diurnal' },
  'TAU1': { f: 0.038933027, d: 'Diurnal' },
  'BET1': { f: 0.040040445, d: 'Diurnal' },
  'NO1': { f: 0.040268594, d: 'Diurnal' },
  'CHI1': { f: 0.040470968, d: 'Diurnal' },
  'S1': { f: 0.041666672, d: 'Solar diurnal' },
  'PSI1': { f: 0.041894820, d: 'Diurnal' },
  'PHI1': { f: 0.042008900, d: 'Diurnal' },
  'THE1': { f: 0.043082000, d: 'Diurnal' },
  'SO1': { f: 0.044602700, d: 'Diurnal' },
  'OQ2': { f: 0.075974900, d: 'Semidiurnal' },
  'EPS2': { f: 0.076177300, d: 'Semidiurnal' },
  'MKS2': { f: 0.080739500, d: 'Semidiurnal' },
  'LDA2': { f: 0.081821200, d: 'Semidiurnal' },
  'R2': { f: 0.083447400, d: 'Semidiurnal' },
  'MSN2': { f: 0.084845500, d: 'Semidiurnal' },
  'ETA2': { f: 0.085073600, d: 'Semidiurnal' },
  'MO3': { f: 0.119242100, d: 'Terdiurnal' },
  'SO3': { f: 0.122064000, d: 'Terdiurnal' },
  'SK3': { f: 0.125114100, d: 'Terdiurnal' },
  'SN4': { f: 0.162332600, d: 'Quarter diurnal' },
  'MK4': { f: 0.164072900, d: 'Quarter diurnal' },
  'SK4': { f: 0.166894800, d: 'Quarter diurnal' },
  '2MK5': { f: 0.202803500, d: 'Fifth diurnal' },
  '2SK5': { f: 0.208447400, d: 'Fifth diurnal' },
  '2MN6': { f: 0.240022100, d: 'Sixth diurnal' },
  '2MS6': { f: 0.244356100, d: 'Sixth diurnal' },
  '2MK6': { f: 0.244584300, d: 'Sixth diurnal' },
  '2SM6': { f: 0.247178100, d: 'Sixth diurnal' },
  'MSK6': { f: 0.247406200, d: 'Sixth diurnal' },
  '3MK7': { f: 0.283314900, d: 'Seventh diurnal' },
  'E2': { f: 0.076177300, d: 'EPS2' },
  'La2': { f: 0.081821200, d: 'LDA2' },
  'Mu2': { f: 0.077689470, d: 'MU2' },
  'Nu2': { f: 0.079201621, d: 'NU2' },
  'MSqm': { f: 0.004333900, d: 'Lunar solar quarter monthly' },
  'Mtm': { f: 0.004562100, d: 'Lunar third monthly' },
  'N4': { f: 0.157998498, d: 'Over-tide' },
  'Mnum': { f: 0.001309781, d: 'Mnum' },
  'Msf': { f: 0.002821933, d: 'Msf' },
  'sig1': { f: 0.035908722, d: 'sig1' },
  'rho1': { f: 0.037420874, d: 'rho1' },
  'MS1': { f: 0.038844734, d: 'MS1' },
  'MP1': { f: 0.038958813, d: 'MP1' },
  'chi1': { f: 0.040470965, d: 'chi1' },
  'pi1': { f: 0.041438513, d: 'pi1' },
  'psi1': { f: 0.041894820, d: 'psi1' },
  'phi1': { f: 0.042008905, d: 'phi1' },
  'th1': { f: 0.043090527, d: 'th1' },
  '2PO1': { f: 0.044374520, d: '2PO1' },
  'KQ1': { f: 0.046342990, d: 'KQ1' },
  '2MN2S2': { f: 0.073355383, d: '2MN2S2' },
  '3M(SK)2': { f: 0.074639376, d: '3M(SK)2' },
  '2NS2': { f: 0.074665164, d: '2NS2' },
  '3M2S2': { f: 0.074867535, d: '3M2S2' },
  'MNK2': { f: 0.075949157, d: 'MNK2' },
  'MNS2': { f: 0.076177316, d: 'MNS2' },
  'MnuS2': { f: 0.076379687, d: 'MnuS2' },
  'MNK2S2': { f: 0.076405475, d: 'MNK2S2' },
  '2MS2K2': { f: 0.077233150, d: '2MS2K2' },
  '2MK2': { f: 0.077461309, d: '2MK2' },
  'mu2': { f: 0.077689468, d: 'mu2' },
  'SNK2': { f: 0.078771090, d: 'SNK2' },
  'NA2': { f: 0.078885169, d: 'NA2' },
  'NB2': { f: 0.079113323, d: 'NB2' },
  'nu2': { f: 0.079201620, d: 'nu2' },
  '2KN2S2': { f: 0.079455566, d: '2KN2S2' },
  'MSK2': { f: 0.080283242, d: 'MSK2' },
  'MPS2': { f: 0.080397321, d: 'MPS2' },
  'MSP2': { f: 0.080625480, d: 'MSP2' },
  'M2(KS)2': { f: 0.080967718, d: 'M2(KS)2' },
  'lambda2': { f: 0.081821181, d: 'lambda2' },
  '2SK2': { f: 0.083105174, d: '2SK2' },
  'MSnu2': { f: 0.084643114, d: 'MSnu2' },
  'KJ2': { f: 0.085073644, d: 'KJ2' },
  '2KM(SN)2': { f: 0.085301803, d: '2KM(SN)2' },
  '2MS2N2': { f: 0.086357637, d: '2MS2N2' },
  'SKM2': { f: 0.086383425, d: 'SKM2' },
  '3(SM)N2': { f: 0.087465047, d: '3(SM)N2' },
  'SKN2': { f: 0.087895577, d: 'SKN2' },
  'MQ3': { f: 0.117729903, d: 'MQ3' },
  '2NKM3': { f: 0.119267843, d: '2NKM3' },
  '2MS3': { f: 0.119356134, d: '2MS3' },
  '2MP3': { f: 0.119470214, d: '2MP3' },
  'NK3': { f: 0.120779995, d: 'NK3' },
  'MP3': { f: 0.122063988, d: 'MP3' },
  'MS3': { f: 0.122178067, d: 'MS3' },
  'MK3': { f: 0.122292147, d: 'MK3' },
  '2MQ3': { f: 0.123804299, d: '2MQ3' },
  'SP3': { f: 0.124885921, d: 'SP3' },
  'S3': { f: 0.125000000, d: 'S3' },
  'K3': { f: 0.125342238, d: 'K3' },
  '4MS4': { f: 0.155378936, d: '4MS4' },
  '2MNS4': { f: 0.156688716, d: '2MNS4' },
  '3MK4': { f: 0.157972709, d: '3MK4' },
  '2N4': { f: 0.157998497, d: '2N4' },
  '2NKS4': { f: 0.158226656, d: '2NKS4' },
  'MSNK4': { f: 0.159282490, d: 'MSNK4' },
  'Mnu4': { f: 0.159713020, d: 'Mnu4' },
  'MNKS4': { f: 0.159738808, d: 'MNKS4' },
  '2MSK4': { f: 0.160794642, d: '2MSK4' },
  'MA4': { f: 0.160908722, d: 'MA4' },
  '2MRS4': { f: 0.161136875, d: '2MRS4' },
  '2MKS4': { f: 0.161250960, d: '2MKS4' },
  '3MN4': { f: 0.162534953, d: '3MN4' },
  'NK4': { f: 0.162560741, d: 'NK4' },
  'M2SK4': { f: 0.163616575, d: 'M2SK4' },
  'MT4': { f: 0.163730660, d: 'MT4' },
  'MR4': { f: 0.163958808, d: 'MR4' },
  '2SNM4': { f: 0.165154515, d: '2SNM4' },
  '2MSN4': { f: 0.165356886, d: '2MSN4' },
  '3SM4': { f: 0.169488599, d: '3SM4' },
  '2SKM4': { f: 0.169716758, d: '2SKM4' },
  'MNO5': { f: 0.198241304, d: 'MNO5' },
  '2NKMS5': { f: 0.198482356, d: '2NKMS5' },
  '3MK5': { f: 0.199753456, d: '3MK5' },
  '2NK5': { f: 0.199779243, d: '2NK5' },
  '3MS5': { f: 0.199867535, d: '3MS5' },
  '3MP5': { f: 0.199981614, d: '3MP5' },
  'M5': { f: 0.201278501, d: 'M5' },
  'MNK5': { f: 0.201291395, d: 'MNK5' },
  'MB5': { f: 0.201392581, d: 'MB5' },
  'MSO5': { f: 0.202575388, d: 'MSO5' },
  '2MS5': { f: 0.202689468, d: '2MS5' },
  '3MO5': { f: 0.202803547, d: '3MO5' },
  '3MQ5': { f: 0.204315699, d: '3MQ5' },
  '2(MN)S6': { f: 0.235687965, d: '2(MN)S6' },
  '3MNS6': { f: 0.237200117, d: '3MNS6' },
  '4MK6': { f: 0.238484110, d: '4MK6' },
  'M2N6': { f: 0.238509898, d: 'M2N6' },
  '4MS6': { f: 0.238712269, d: '4MS6' },
  '2NMKS6': { f: 0.238738057, d: '2NMKS6' },
  '2MSNK6': { f: 0.239793891, d: '2MSNK6' },
  '2Mnu6': { f: 0.240224421, d: '2Mnu6' },
  '2MNKS6': { f: 0.240250209, d: '2MNKS6' },
  '3MSK6': { f: 0.241306043, d: '3MSK6' },
  'MA6': { f: 0.241420122, d: 'MA6' },
  'MSN6': { f: 0.242843982, d: 'MSN6' },
  '4MN6': { f: 0.243046354, d: '4MN6' },
  'MNK6': { f: 0.243072141, d: 'MNK6' },
  '2(MS)K6': { f: 0.244127976, d: '2(MS)K6' },
  '2MT6': { f: 0.244242061, d: '2MT6' },
  '2SN6': { f: 0.245665915, d: '2SN6' },
  '3MSN6': { f: 0.245868286, d: '3MSN6' },
  'MKL6': { f: 0.246096445, d: 'MKL6' },
  '2MNO7': { f: 0.278752704, d: '2MNO7' },
  '4MK7': { f: 0.280264856, d: '4MK7' },
  '2NMK7': { f: 0.280290644, d: '2NMK7' },
  'M7': { f: 0.281789902, d: 'M7' },
  '2MNK7': { f: 0.281802796, d: '2MNK7' },
  '2MSO7': { f: 0.283086789, d: '2MSO7' },
  'MSKO7': { f: 0.286136881, d: 'MSKO7' },
  '5MK8': { f: 0.318995511, d: '5MK8' },
  '2(MN)8': { f: 0.319009052, d: '2(MN)8' },
  '5MS8': { f: 0.319223669, d: '5MS8' },
  '2(MN)KS8': { f: 0.319249457, d: '2(MN)KS8' },
  '3MN8': { f: 0.320533450, d: '3MN8' },
  '3Mnu8': { f: 0.320735821, d: '3Mnu8' },
  '3MNKS8': { f: 0.320761609, d: '3MNKS8' },
  '4MSK8': { f: 0.321817443, d: '4MSK8' },
  'MA8': { f: 0.321931523, d: 'MA8' },
  '2MSN8': { f: 0.323355383, d: '2MSN8' },
  '2MNK8': { f: 0.323583542, d: '2MNK8' },
  '3MS8': { f: 0.324867535, d: '3MS8' },
  '3MK8': { f: 0.325095694, d: '3MK8' },
  '2SNM8': { f: 0.326177316, d: '2SNM8' },
  'MSNK8': { f: 0.326405475, d: 'MSNK8' },
  '2(MS)8': { f: 0.327689468, d: '2(MS)8' },
  '2MSK8': { f: 0.327917627, d: '2MSK8' },
  '3SM8': { f: 0.330511401, d: '3SM8' },
  '2SMK8': { f: 0.330739559, d: '2SMK8' },
  'S8': { f: 0.333333333, d: 'S8' },
  '3MN09': { f: 0.359264105, d: '3MN09' },
  '2(MN)K9': { f: 0.360802044, d: '2(MN)K9' },
  'MA9': { f: 0.362187223, d: 'MA9' },
  '3MNK9': { f: 0.362314196, d: '3MNK9' },
  '4MK9': { f: 0.363826348, d: '4MK9' },
  '3MSK9': { f: 0.366648281, d: '3MSK9' },
  '3M2N10': { f: 0.399532699, d: '3M2N10' },
  '6MS10': { f: 0.399735070, d: '6MS10' },
  '3M2NKS10': { f: 0.399760858, d: '3M2NKS10' },
  '4MSNK10': { f: 0.400816692, d: '4MSNK10' },
  '4MN10': { f: 0.401044851, d: '4MN10' },
  '4Mnu10': { f: 0.401247222, d: '4Mnu10' },
  '5MSK10': { f: 0.402328844, d: '5MSK10' },
  'M10': { f: 0.402557003, d: 'M10' },
  '3MSN10': { f: 0.403866784, d: '3MSN10' },
  '6MN10': { f: 0.404069155, d: '6MN10' },
  '3MNK10': { f: 0.404094942, d: '3MNK10' },
  '4MK10': { f: 0.405607094, d: '4MK10' },
  '2MNSK10': { f: 0.406916875, d: '2MNSK10' },
  '3M2S10': { f: 0.408200868, d: '3M2S10' },
  '4MSK11': { f: 0.447159682, d: '4MSK11' },
  '4M2N12': { f: 0.480044099, d: '4M2N12' },
  '4M2NKS12': { f: 0.480272258, d: '4M2NKS12' },
  '5MSNK12': { f: 0.481328093, d: '5MSNK12' },
  '5MN12': { f: 0.481556251, d: '5MN12' },
  '5Mnu12': { f: 0.481758623, d: '5Mnu12' },
  '6MSK12': { f: 0.482840244, d: '6MSK12' },
  'MA12': { f: 0.482954324, d: 'MA12' },
  'M12': { f: 0.483068403, d: 'M12' },
  '4MSN12': { f: 0.484378184, d: '4MSN12' },
  '5MS12': { f: 0.485890336, d: '5MS12' },
  '5MK12': { f: 0.486118495, d: '5MK12' },
  '3MNKS12': { f: 0.487428276, d: '3MNKS12' },
  '4M2S12': { f: 0.488712269, d: '4M2S12' },
  '5MSN14': { f: 0.564889585, d: '5MSN14' },
  '5MNK14': { f: 0.565117744, d: '5MNK14' },
  '6MS14': { f: 0.566401737, d: '6MS14' },
};

function getAstroArgs(year: number) {
  const target = Date.UTC(year, 0, 1, 0, 0, 0);
  const epoch = Date.UTC(2000, 0, 1, 12, 0, 0);
  const d = (target - epoch) / 86400000;
  const T = d / 36525;
  
  let s = (218.3164 + 481267.8813 * T) % 360;
  let h = (280.4661 + 36000.7698 * T) % 360;
  let p = (83.3535 + 4069.0137 * T) % 360;
  let N = (125.0445 - 1934.1363 * T) % 360;
  
  if (s < 0) s += 360;
  if (h < 0) h += 360;
  if (p < 0) p += 360;
  if (N < 0) N += 360;
  
  let tau = (180 + h - s) % 360;
  if (tau < 0) tau += 360;

  return { tau, s, h, p, N };
}

function getNodalCorrections(astro: any, name: string) {
  const N_rad = astro.N * Math.PI / 180;
  let u = 0;
  let f = 1;
  const sinN = Math.sin(N_rad);
  const cosN = Math.cos(N_rad);
  const sin2N = Math.sin(2 * N_rad);
  const cos2N = Math.cos(2 * N_rad);

  if (['O1', 'Q1', '2Q1', 'RHO1', 'SIG1'].includes(name)) {
      u = 10.8 * sinN - 1.3 * sin2N;
      f = 1.0089 + 0.1871 * cosN - 0.0147 * cos2N;
  } else if (['K1', 'J1', 'SO1', 'CHI1'].includes(name)) {
      u = -8.8 * sinN + 1.1 * sin2N;
      f = 1.0060 + 0.1150 * cosN - 0.0088 * cos2N;
  } else if (['OO1'].includes(name)) {
      u = -10.8 * sinN + 1.3 * sin2N;
      f = 1.043 + 0.414 * cosN;
  } else if (['M2', 'N2', '2N2', 'MU2', 'NU2', 'LAM2', 'L2'].includes(name)) {
      u = -2.1 * sinN;
      f = 1.0004 - 0.0373 * cosN + 0.0002 * cos2N;
  } else if (['K2'].includes(name)) {
      u = -17.7 * sinN + 0.6 * sin2N;
      f = 1.0241 + 0.2863 * cosN + 0.0083 * cos2N;
  } else if (['Mm'].includes(name)) {
      u = 0;
      f = 1.0000 - 0.1300 * cosN;
  } else if (['Mf'].includes(name)) {
      u = -23.7 * sinN + 2.7 * sin2N;
      f = 1.043 + 0.414 * cosN;
  } else if (['M3'].includes(name)) {
      u = -3.1 * sinN;
      f = 1.0000 - 0.056 * cosN;
  } else if (['M4', 'MN4'].includes(name)) {
      u = -4.2 * sinN;
      const f_m2 = 1.0004 - 0.0373 * cosN + 0.0002 * cos2N;
      f = f_m2 * f_m2;
  } else if (['M6'].includes(name)) {
      u = -6.3 * sinN;
      const f_m2 = 1.0004 - 0.0373 * cosN + 0.0002 * cos2N;
      f = Math.pow(f_m2, 3);
  } else if (['M8'].includes(name)) {
      u = -8.4 * sinN;
      const f_m2 = 1.0004 - 0.0373 * cosN + 0.0002 * cos2N;
      f = Math.pow(f_m2, 4);
  } else if (['MS4'].includes(name)) {
      u = -2.1 * sinN;
      f = 1.0004 - 0.0373 * cosN + 0.0002 * cos2N;
  } else if (['MK3'].includes(name)) {
      u = -2.1 * sinN - 8.8 * sinN + 1.1 * sin2N;
      const f_m2 = 1.0004 - 0.0373 * cosN + 0.0002 * cos2N;
      const f_k1 = 1.0060 + 0.1150 * cosN - 0.0088 * cos2N;
      f = f_m2 * f_k1;
  } else if (['2MK3'].includes(name)) {
      u = -4.2 * sinN - 8.8 * sinN + 1.1 * sin2N;
      const f_m2 = 1.0004 - 0.0373 * cosN + 0.0002 * cos2N;
      const f_k1 = 1.0060 + 0.1150 * cosN - 0.0088 * cos2N;
      f = f_m2 * f_m2 * f_k1;
  }

  return { f, u };
}

function getV0(freq: number, astro: any, name: string) {
  const rates = [
    14.4920521 / 360,
    0.5490165 / 360,
    0.0410686 / 360,
    0.0046418 / 360,
    -0.0022064 / 360
  ];
  let rem = freq;
  let v0 = 0;
  const args = [astro.tau, astro.s, astro.h, astro.p, astro.N];
  for (let i = 0; i < 5; i++) {
    const d = Math.round(rem / rates[i]);
    rem -= d * rates[i];
    v0 += d * args[i];
  }
  
  const shifts: Record<string, number> = {
      'K1': -90, 'O1': 90, 'P1': 90, 'Q1': 90, 'J1': -90, 'OO1': -90,
      'M1': -90, 'PI1': 90, 'RHO1': 90, '2Q1': 90, 'SIG1': 90, 
      'TAU1': -90, 'CHI1': -90, 'THE1': -90, 'SO1': 90, 'L2': 180
  };
  v0 += shifts[name] || 0;
  return v0 % 360;
}

const getMoonEvents = (data: any[]) => {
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

function solveCubicSpline(x: number[], y: number[], xi: number[]): number[] {
    const n = x.length;
    if (n === 0) return xi.map(() => NaN);
    if (n === 1) return xi.map(() => y[0]);
    if (n === 2) {
        return xi.map(xiVal => {
            const t = (xiVal - x[0]) / (x[1] - x[0]);
            return y[0] + t * (y[1] - y[0]);
        });
    }

    const a = y.slice();
    const h = [];
    for (let i = 0; i < n - 1; i++) {
        h.push(x[i + 1] - x[i]);
    }

    const alpha = [0];
    for (let i = 1; i < n - 1; i++) {
        alpha.push(3 / h[i] * (a[i + 1] - a[i]) - 3 / h[i - 1] * (a[i] - a[i - 1]));
    }

    const c = new Array(n).fill(0);
    const l = new Array(n).fill(1);
    const mu = new Array(n).fill(0);
    const z = new Array(n).fill(0);

    for (let i = 1; i < n - 1; i++) {
        l[i] = 2 * (x[i + 1] - x[i - 1]) - h[i - 1] * mu[i - 1];
        mu[i] = h[i] / l[i];
        z[i] = (alpha[i] - h[i - 1] * z[i - 1]) / l[i];
    }

    const b = new Array(n).fill(0);
    const d = new Array(n).fill(0);

    for (let j = n - 2; j >= 0; j--) {
        c[j] = z[j] - mu[j] * c[j + 1];
        b[j] = (a[j + 1] - a[j]) / h[j] - h[j] * (c[j + 1] + 2 * c[j]) / 3;
        d[j] = (c[j + 1] - c[j]) / (3 * h[j]);
    }

    return xi.map(xiVal => {
        if (xiVal <= x[0]) return y[0];
        if (xiVal >= x[n - 1]) return y[n - 1];
        
        let i = 0;
        let j = n - 1;
        while (i <= j) {
            const mid = Math.floor((i + j) / 2);
            if (x[mid] <= xiVal && xiVal < x[mid + 1]) {
                i = mid;
                break;
            } else if (xiVal < x[mid]) {
                j = mid - 1;
            } else {
                i = mid + 1;
            }
        }
        
        const dx = xiVal - x[i];
        return a[i] + b[i] * dx + c[i] * dx * dx + d[i] * dx * dx * dx;
    });
}

/**
 * Menghitung HAT dan LAT dengan mencari nilai ekstrim (maksimum dan minimum)
 * dalam rentang waktu prediksi 18,6 tahun (18.613 tahun siklus nodal bulan).
 * Epok acuan: 00:00:00 UTC pada 1 Januari di tahun yang sama dengan data yang diinput pengguna.
 * Menggunakan jumlah dan nilai konstanta hasil analisis harmonik sesuai pilihan user.
 */
function calculate18Point6YearDatums(
  results: ConstituentResult[],
  fittedZ0: number,
  baseYear: number
): { hat: number; lat: number } {
  if (!results.length) {
    return { hat: fittedZ0, lat: fittedZ0 };
  }

  const startMs = Date.UTC(baseYear, 0, 1, 0, 0, 0);
  const numYears = Math.ceil(18.613) + 1;
  const years: { year: number; startHour: number; nodals: { f: number; u: number }[] }[] = [];

  for (let i = 0; i < numYears; i++) {
    const y = baseYear + i;
    const astro = getAstroArgs(y);
    const nodals = results.map(r => getNodalCorrections(astro, r.comp));
    const startHour = (Date.UTC(y, 0, 1, 0, 0, 0) - startMs) / 3600000;
    years.push({ year: y, startHour, nodals });
  }

  const totalH = Math.round(18.613 * 365.2422 * 24);
  const coarseStep = 1.0; // Langkah pencarian global per 1 jam (~163.158 titik)
  let coarseMaxVal = -Infinity;
  let coarseMinVal = Infinity;
  let coarseMaxH = 0;
  let coarseMinH = 0;

  let yIdx = 0;
  for (let h = 0; h <= totalH; h += coarseStep) {
    while (yIdx < years.length - 1 && h >= years[yIdx + 1].startHour) {
      yIdx++;
    }
    const currentNodals = years[yIdx].nodals;
    let val = fittedZ0;
    for (let j = 0; j < results.length; j++) {
      const res = results[j];
      const nod = currentNodals[j];
      const w = 2 * Math.PI * res.freq;
      val += res.amp * nod.f * Math.cos(w * h + (res.v0 + nod.u - res.phase) * (Math.PI / 180));
    }

    if (val > coarseMaxVal) {
      coarseMaxVal = val;
      coarseMaxH = h;
    }
    if (val < coarseMinVal) {
      coarseMinVal = val;
      coarseMinH = h;
    }
  }

  // Evaluasi titik waktu kontinu untuk fine search di sekitar titik puncak & lembah
  const evalAt = (h: number) => {
    let yi = 0;
    while (yi < years.length - 1 && h >= years[yi + 1].startHour) yi++;
    const currentNodals = years[yi].nodals;
    let val = fittedZ0;
    for (let j = 0; j < results.length; j++) {
      const res = results[j];
      const nod = currentNodals[j];
      const w = 2 * Math.PI * res.freq;
      val += res.amp * nod.f * Math.cos(w * h + (res.v0 + nod.u - res.phase) * (Math.PI / 180));
    }
    return val;
  };

  // Fine search pencarian puncak HAT (resolusi 0.05 jam / 3 menit)
  let fineMax = coarseMaxVal;
  for (let dh = -coarseStep; dh <= coarseStep; dh += 0.05) {
    const v = evalAt(coarseMaxH + dh);
    if (v > fineMax) fineMax = v;
  }

  // Fine search pencarian lembah LAT (resolusi 0.05 jam / 3 menit)
  let fineMin = coarseMinVal;
  for (let dh = -coarseStep; dh <= coarseStep; dh += 0.05) {
    const v = evalAt(coarseMinH + dh);
    if (v < fineMin) fineMin = v;
  }

  return { hat: fineMax, lat: fineMin };
}

const gaussianSolve = (A: number[][], b: number[]) => {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let max = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[max][i])) max = k;
    }
    [A[i], A[max]] = [A[max], A[i]];
    [b[i], b[max]] = [b[max], b[i]];

    for (let k = i + 1; k < n; k++) {
      const factor = A[k][i] / A[i][i];
      b[k] -= factor * b[i];
      for (let j = i; j < n; j++) {
        A[k][j] -= factor * A[i][j];
      }
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(A[i][i]) < 1e-12) {
      x[i] = 0;
      continue;
    }
    let sum = 0;
    for (let j = i + 1; j < n; j++) {
      sum += A[i][j] * x[j];
    }
    x[i] = (b[i] - sum) / A[i][i];
  }
  return x;
};

const solveLeastSquares = (t: ArrayLike<number>, y: ArrayLike<number>, comps: string[], rowCount?: number) => {
  // Solve y = Z0 + sum(Ai cos(wi t) + Bi sin(wi t))
  const numRows = rowCount ?? t.length;
  const numComps = comps.length;
  const numParams = 1 + 2 * numComps;

  // Construct Matrix A and vector b using Typed Arrays for performance
  const A = new Float64Array(numParams * numParams);
  const b = new Float64Array(numParams);

  const f_list = new Float64Array(numComps);
  for (let j = 0; j < numComps; j++) {
    f_list[j] = 2 * Math.PI * HARMONIC_FREQS[comps[j]].f;
  }
  const rowVals = new Float64Array(numParams);

  for (let i = 0; i < numRows; i++) {
    const ti = t[i];
    rowVals[0] = 1;
    for (let j = 0; j < numComps; j++) {
      const angle = f_list[j] * ti;
      rowVals[1 + 2 * j] = Math.cos(angle);
      rowVals[1 + 2 * j + 1] = Math.sin(angle);
    }

    const yi = y[i];
    for (let r = 0; r < numParams; r++) {
      const rv_r = rowVals[r];
      const offset = r * numParams;
      for (let c = r; c < numParams; c++) {
        A[offset + c] += rv_r * rowVals[c];
      }
      b[r] += rv_r * yi;
    }
  }

  // Fill symmetric part
  for (let r = 0; r < numParams; r++) {
    for (let c = 0; c < r; c++) {
      A[r * numParams + c] = A[c * numParams + r];
    }
  }

  // Convert back to 2D array for gaussianSolve (minimal overhead since numParams is small)
  const A2D: number[][] = new Array(numParams);
  for (let i = 0; i < numParams; i++) {
    A2D[i] = Array.from(A.subarray(i * numParams, (i + 1) * numParams));
  }
  const bArr = Array.from(b);

  // Apply Tikhonov Regularization
  for (let r = 1; r < numParams; r++) {
    A2D[r][r] += 0.0001 * numRows;
  }

  return gaussianSolve(A2D, bArr);
};

interface PriorityTypedSegmentResult {
  timeMs: Float64Array;
  values: Float64Array;
  didPrioritize: boolean;
  startMs: number;
  endMs: number;
  durationHours: number;
  mean: number;
  yearMeans: Map<number, number>;
}

const selectPriorityContinuousTyped = (
  timeMsArr: Float64Array,
  valArr: Float64Array,
  totalCount: number
): PriorityTypedSegmentResult => {
  if (totalCount <= 0) {
    return {
      timeMs: new Float64Array(0),
      values: new Float64Array(0),
      didPrioritize: false,
      startMs: 0,
      endMs: 0,
      durationHours: 0,
      mean: 0,
      yearMeans: new Map()
    };
  }

  const diffs: number[] = [];
  const stepLimit = Math.min(totalCount - 1, 500);
  for (let i = 0; i < stepLimit; i++) {
    const d = timeMsArr[i + 1] - timeMsArr[i];
    if (d > 0) diffs.push(d);
  }
  let medianDtMs = 3600000;
  if (diffs.length > 0) {
    diffs.sort((a, b) => a - b);
    medianDtMs = diffs[Math.floor(diffs.length / 2)];
  }

  const gapThresholdMs = Math.max(72 * 3600000, Math.min(7 * 24 * 3600000, medianDtMs * 24));

  const yearStats = new Map<number, { sum: number; count: number; minMs: number; maxMs: number }>();
  let totalSum = 0;
  for (let i = 0; i < totalCount; i++) {
    const tMs = timeMsArr[i];
    const val = valArr[i];
    totalSum += val;
    const yr = new Date(tMs).getUTCFullYear();
    const st = yearStats.get(yr);
    if (!st) {
      yearStats.set(yr, { sum: val, count: 1, minMs: tMs, maxMs: tMs });
    } else {
      st.sum += val;
      st.count++;
      if (tMs < st.minMs) st.minMs = tMs;
      if (tMs > st.maxMs) st.maxMs = tMs;
    }
  }

  const allYearMeans = new Map<number, number>();
  const qualifiedYearMeans = new Map<number, number>();
  yearStats.forEach((st, yr) => {
    const m = st.sum / st.count;
    allYearMeans.set(yr, m);
    if (st.count >= 24 && (st.maxMs - st.minMs) >= 48 * 3600000) {
      qualifiedYearMeans.set(yr, m);
    }
  });
  if (qualifiedYearMeans.size < 2) {
    yearStats.forEach((st, yr) => {
      if (st.count >= 12) {
        qualifiedYearMeans.set(yr, st.sum / st.count);
      }
    });
  }

  let minAnnualMean = Infinity;
  let maxAnnualMean = -Infinity;
  qualifiedYearMeans.forEach((m) => {
    if (m < minAnnualMean) minAnnualMean = m;
    if (m > maxAnnualMean) maxAnnualMean = m;
  });
  const hasExtremeAnnualMslDiff = qualifiedYearMeans.size >= 2 && (maxAnnualMean - minAnnualMean) > 0.5;

  const segments: { startIdx: number; endIdx: number }[] = [];
  let segStart = 0;
  let lastQualYr: number | null = (() => {
    const y0 = new Date(timeMsArr[0]).getUTCFullYear();
    return qualifiedYearMeans.has(y0) ? y0 : null;
  })();
  let maxGapHours = 0;

  for (let i = 1; i < totalCount; i++) {
    const gapMs = timeMsArr[i] - timeMsArr[i - 1];
    const gapHours = gapMs / 3600000;
    if (gapHours > maxGapHours) maxGapHours = gapHours;

    const currYr = new Date(timeMsArr[i]).getUTCFullYear();
    let splitByAnnualJump = false;
    if (hasExtremeAnnualMslDiff && qualifiedYearMeans.has(currYr)) {
      if (lastQualYr !== null && currYr !== lastQualYr) {
        const diff = Math.abs(qualifiedYearMeans.get(currYr)! - qualifiedYearMeans.get(lastQualYr)!);
        if (diff > 0.5) splitByAnnualJump = true;
      }
      lastQualYr = currYr;
    }

    if (gapMs > gapThresholdMs || splitByAnnualJump) {
      segments.push({ startIdx: segStart, endIdx: i });
      segStart = i;
    }
  }
  segments.push({ startIdx: segStart, endIdx: totalCount });

  const totalStartMs = timeMsArr[0];
  const totalEndMs = timeMsArr[totalCount - 1];
  const totalSpanHours = (totalEndMs - totalStartMs) / 3600000;

  let activeSpanHours = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    activeSpanHours += (timeMsArr[seg.endIdx - 1] - timeMsArr[seg.startIdx]) / 3600000;
  }
  const coverageRatio = totalSpanHours > 0 ? activeSpanHours / totalSpanHours : 1;
  const isLongDiscontinuous =
    totalSpanHours >= 30 * 24 &&
    segments.length > 1 &&
    (maxGapHours >= 7 * 24 || coverageRatio < 0.8);

  if (!isLongDiscontinuous && !hasExtremeAnnualMslDiff) {
    return {
      timeMs: timeMsArr.subarray(0, totalCount),
      values: valArr.subarray(0, totalCount),
      didPrioritize: false,
      startMs: totalStartMs,
      endMs: totalEndMs,
      durationHours: totalSpanHours,
      mean: totalSum / totalCount,
      yearMeans: allYearMeans
    };
  }

  const segStats = segments.map((seg) => ({
    startIdx: seg.startIdx,
    endIdx: seg.endIdx,
    len: seg.endIdx - seg.startIdx,
    startMs: timeMsArr[seg.startIdx],
    endMs: timeMsArr[seg.endIdx - 1],
    durHours: (timeMsArr[seg.endIdx - 1] - timeMsArr[seg.startIdx]) / 3600000
  }));

  const eligible = segStats.filter(s => s.durHours >= 14 * 24 && s.len >= 12);
  let chosen = segStats[segStats.length - 1];

  if (eligible.length > 0) {
    let maxDur = 0;
    for (let i = 0; i < eligible.length; i++) {
      if (eligible[i].durHours > maxDur) maxDur = eligible[i].durHours;
    }
    const capDays = hasExtremeAnnualMslDiff ? 30 : 60;
    const substantialThreshold = Math.max(14 * 24, Math.min(capDays * 24, maxDur * 0.5));
    const substantial = eligible.filter(s => s.durHours >= substantialThreshold);
    chosen = substantial[substantial.length - 1];
  } else {
    let best = segStats[0];
    for (let i = 1; i < segStats.length; i++) {
      const cand = segStats[i];
      if (cand.durHours > best.durHours * 1.1 || (cand.durHours >= best.durHours * 0.9 && cand.len >= best.len)) {
        best = cand;
      }
    }
    chosen = best;
  }

  let chosenSum = 0;
  for (let i = chosen.startIdx; i < chosen.endIdx; i++) chosenSum += valArr[i];

  return {
    timeMs: timeMsArr.subarray(chosen.startIdx, chosen.endIdx),
    values: valArr.subarray(chosen.startIdx, chosen.endIdx),
    didPrioritize: chosen.len < totalCount,
    startMs: chosen.startMs,
    endMs: chosen.endMs,
    durationHours: chosen.durHours,
    mean: chosenSum / chosen.len,
    yearMeans: allYearMeans
  };
};

interface PartialModifier {
  startMs: number;
  endMs: number;
  sensor: string;
  offset: number;
  scale: number;
  timeOffset?: number;
  referenceSensor?: string;
  action?: 'modify' | 'delete';
}

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);

  const recordsRef = useRef<TideRecord[]>([]);
  const records = recordsRef.current;
  const setRecords = (data: TideRecord[] | ((prev: TideRecord[]) => TideRecord[])) => {
    recordsRef.current = typeof data === 'function' ? data(recordsRef.current) : data;
    forceUpdate();
  };

  const [datums, setDatums] = useState<{ mhws: number, mlws: number, hat: number, lat: number } | null>(null);

  const rawDataRef = useRef<any[]>([]);
  const rawData = rawDataRef.current;
  const setRawData = (data: any[] | ((prev: any[]) => any[])) => {
    rawDataRef.current = typeof data === 'function' ? data(rawDataRef.current) : data;
    forceUpdate();
  };
  const [modifiers, setModifiers] = useState<PartialModifier[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Station Metadata
  const [showMetadataModal, setShowMetadataModal] = useState(false);
  const stationIdRef = useRef("");
  const stationNameRef = useRef("");
  const stationLatRef = useRef("");
  const stationLonRef = useRef("");
  const [stationId, setStationId] = useState("");
  const [stationLat, setStationLat] = useState("");
  const [stationLon, setStationLon] = useState("");
  const [stationAutoFilledToast, setStationAutoFilledToast] = useState<string | null>(null);
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [selectedTitleSuggestionIndex, setSelectedTitleSuggestionIndex] = useState(-1);
  const [showModalTitleSuggestions, setShowModalTitleSuggestions] = useState(false);
  const [selectedModalSuggestionIndex, setSelectedModalSuggestionIndex] = useState(-1);

  // Configuration State
  const [availableSensors, setAvailableSensors] = useState<string[]>([]);
  const [selectedSensor, setSelectedSensor] = useState('');
  const [visibleSensors, setVisibleSensors] = useState<string[]>([]);
  const [constituentSet, setConstituentSet] = useState<string>('9');
  const [harmonicMethod, setHarmonicMethod] = useState<'ols' | 'fft'>('ols');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingMessage, setLoadingMessage] = useState('MEMPROSES DATA...');
  const [verticalOffset, setVerticalOffset] = useState<number>(0);
  const [timeOffset, setTimeOffset] = useState<number>(0);

  useEffect(() => {
    if (!isLoading) {
      setLoadingProgress(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLoadingProgress(prev => {
        if (prev >= 92) return prev;
        const step = Math.max(1, Math.round((92 - prev) * 0.12));
        return Math.min(92, prev + step);
      });
    }, 150);
    return () => window.clearInterval(timer);
  }, [isLoading]);
  
  const [vOffsetStr, setVOffsetStr] = useState<string>('');
  const [tOffsetStr, setTOffsetStr] = useState<string>('');

  useEffect(() => {
    setVOffsetStr(verticalOffset === 0 ? '' : verticalOffset.toString());
  }, [verticalOffset]);

  useEffect(() => {
    setTOffsetStr(timeOffset === 0 ? '' : timeOffset.toString());
  }, [timeOffset]);

  // Analysis State
  const [harmonicDataSelection, setHarmonicDataSelection] = useState<string>('');
  const [excludeGeneralOutlier, setExcludeGeneralOutlier] = useState<boolean>(true);

  const harmonicDataOptions = useMemo(() => {
     let opts: string[] = [];
     availableSensors.forEach((s) => {
         opts.push(`valid|${s}`);
         opts.push(`combined|${s}`);
         opts.push(`interpolated|${s}`);
     });
     return opts;
  }, [availableSensors]);

  useEffect(() => {
     if (availableSensors.length > 0 && (!harmonicDataSelection || !harmonicDataOptions.includes(harmonicDataSelection))) {
         setHarmonicDataSelection(`valid|${availableSensors[0]}`);
     }
  }, [availableSensors, harmonicDataOptions, harmonicDataSelection]);

  const [zThreshold, setZThreshold] = useState(3.0);
  const [useZScoreOutlier, setUseZScoreOutlier] = useState(true);
  const [manualMin, setManualMin] = useState<number | "">("");
  const [manualMax, setManualMax] = useState<number | "">("");
  const [useManualOutlier, setUseManualOutlier] = useState(false);
  const [sensorPembersihanActive, setSensorPembersihanActive] = useState<Record<string, boolean>>({});
  const [sensorFilterActive, setSensorFilterActive] = useState<Record<string, boolean>>({});
  
  const isPembersihanActive = sensorPembersihanActive[selectedSensor] || false;
  const isFilterActive = sensorFilterActive[selectedSensor] || false;

  const setIsPembersihanActive = (val: boolean, sensor = selectedSensor) => {
      setSensorPembersihanActive(prev => ({ ...prev, [sensor]: val }));
  };

  const setIsFilterActive = (val: boolean, sensor = selectedSensor) => {
      setSensorFilterActive(prev => ({ ...prev, [sensor]: val }));
  };
  const [filterType, setFilterType] = useState<'ma' | 'median' | 'butterworth'>('ma');
  const [filterWindow, setFilterWindow] = useState(15);
  const [medianWindow, setMedianWindow] = useState(3);
  const [butterCutoff, setButterCutoff] = useState(0.5);
  const [harmonicResults, setHarmonicResults] = useState<ConstituentResult[]>([]);
  const [rmseVal, setRmseVal] = useState<number | null>(null);
  const [maeVal, setMaeVal] = useState<number | null>(null);
  const [meVal, setMeVal] = useState<number | null>(null);
  const isProcessing = useRef(false);
  const [z0, setZ0] = useState(0);
  const [linearTrend, setLinearTrend] = useState<{ slope: number, intercept: number, rateYear: number, marginOfError?: number, lsqTrend?: { slope: number, intercept: number, rateYear: number, marginOfError?: number }, stlTrend?: { slope: number, intercept: number, rateYear: number, marginOfError: number }, robustStlTrend?: { slope: number, intercept: number, rateYear: number, marginOfError: number }, ssaTrend?: { slope: number, intercept: number, rateYear: number, marginOfError: number }, polyTrend?: { c0: number, c1: number, c2: number } } | null>(null);
  const [isDeTiding, setIsDeTiding] = useState(true);
  const [isFullAnalysisRun, setIsFullAnalysisRun] = useState(false);

  const validCacheRef = useRef<Record<string, Float64Array>>({});
  const validCache = validCacheRef.current;
  const setValidCache = (data: Record<string, Float64Array> | ((prev: Record<string, Float64Array>) => Record<string, Float64Array>)) => {
    validCacheRef.current = typeof data === 'function' ? data(validCacheRef.current) : data;
    forceUpdate();
  };
  
  // Combination State
  const [combinationSettings, setCombinationSettings] = useState({
    enabled: false,
    referenceSensor: '',
    sourceSensors: [] as string[]
  });
  const [showCombinationModal, setShowCombinationModal] = useState(false);

  // Interpolation State
  const [interpolationSettings, setInterpolationSettings] = useState({
    enabled: false,
    maxGapMinutes: 360
  });
  
  // Prediction State
  const [useTrendInPrediction, setUseTrendInPrediction] = useState(false);
  const [predStartDate, setPredStartDate] = useState(formatUTC(new Date(), 'yyyy-MM-dd'));
  const [predEndDate, setPredEndDate] = useState(formatUTC(addDays(new Date(), 7), 'yyyy-MM-dd'));
  const [predInterval, setPredInterval] = useState(60);

  const predictionsRef = useRef<any[]>([]);
  const predictions = predictionsRef.current;
  const setPredictions = (data: any[] | ((prev: any[]) => any[])) => {
    predictionsRef.current = typeof data === 'function' ? data(predictionsRef.current) : data;
    forceUpdate();
  };

  const [dataLengthWarning, setDataLengthWarning] = useState<string | null>(null);
  const [autoDiagnostics, setAutoDiagnostics] = useState<{ rayleighPassed: number, totalTested: number, snrPassed: number } | null>(null);
  const [chartTitle, setChartTitle] = useState("");
  const [sessionDbCreds, setSessionDbCreds] = useState<any>(null);
  const [dashboardViewState, setDashboardViewState] = useState<DashboardViewState>(createDefaultDashboardViewState);
  const [predictionViewState, setPredictionViewState] = useState<PredictionViewState>(createDefaultPredictionViewState);

  const handleSelectStation = (station: { id: string; StationID?: string; name: string; lat: number | string; lon: number | string }) => {
    const resolvedId = String(station.StationID || station.id || "").trim();
    const latStr = String(station.lat !== undefined && station.lat !== null ? station.lat : "");
    const lonStr = String(station.lon !== undefined && station.lon !== null ? station.lon : "");
    setChartTitle(station.name);
    stationIdRef.current = resolvedId;
    setStationId(resolvedId);
    stationNameRef.current = station.name;
    stationLatRef.current = latStr;
    stationLonRef.current = lonStr;
    setStationLat(latStr);
    setStationLon(lonStr);
    setShowTitleSuggestions(false);
    setShowModalTitleSuggestions(false);

    const msg = `Stasiun ${station.name}: Lat ${latStr}, Lon ${lonStr} berhasil diisi otomatis sesuai stationlist.`;
    setStationAutoFilledToast(msg);
    setTimeout(() => {
      setStationAutoFilledToast(prev => prev === msg ? null : prev);
    }, 4500);
  };

  // Sinkronisasi daftar stasiun dari tabel stationlist database pada startup
  useEffect(() => {
    syncStationListFromDb();
  }, []);

  const titleSuggestions = useMemo(() => {
    const query = (chartTitle || stationNameRef.current || "").trim();
    if (!query) return [];
    return searchStations(query, 12);
  }, [chartTitle]);

  // Dynamic README Context for Github Sync
  const [readmeContent, setReadmeContent] = useState<string>('Memuat dokumentasi...');

  useEffect(() => {
    // Dynamically import README.md as raw string
    // @ts-ignore
    import('../README.md?raw')
      .then(res => {
        if (res.default) setReadmeContent(res.default);
      })
      .catch(err => console.error("Failed to load README.md", err));
  }, []);

  // --- CORE ANALYTICS ENGINE (Client-side) ---

  const interpolateStreamValues = (
      settings: typeof interpolationSettings,
      recordsRef: TideRecord[],
      baseVals: Float64Array
  ): Float64Array => {
      const n = recordsRef.length;
      const out = new Float64Array(baseVals);
      if (!settings.enabled || n === 0) return out;

      let stepMs = 60000;
      if (n > 1) {
          const diffs: number[] = [];
          const sampleLimit = Math.min(n - 1, 200);
          for (let idx = 0; idx < sampleLimit; idx++) {
              const d = recordsRef[idx + 1].timestamp.getTime() - recordsRef[idx].timestamp.getTime();
              if (d > 0) diffs.push(d);
          }
          if (diffs.length > 0) {
              diffs.sort((a, b) => a - b);
              stepMs = diffs[Math.floor(diffs.length / 2)];
          }
      }
      const stepMins = stepMs / 60000;
      const baseTimeMs = recordsRef[0].timestamp.getTime();

      let i = 0;
      while (i < n) {
          if (Number.isFinite(out[i])) {
              i++;
              continue;
          }
          const startGap = i;
          let endGap = i;
          while (endGap < n && !Number.isFinite(out[endGap])) {
              endGap++;
          }
          const gapLength = endGap - startGap;
          const actualGapMs = (startGap > 0 && endGap < n)
              ? (recordsRef[endGap].timestamp.getTime() - recordsRef[startGap - 1].timestamp.getTime() - stepMs)
              : gapLength * stepMs;
          const isCompressedGap = (startGap > 0 && endGap < n) && actualGapMs > Math.max(2880 * stepMs, gapLength * stepMs * 4);
          const gapDurationMins = (startGap > 0 && endGap < n)
              ? Math.max(gapLength * stepMins, actualGapMs / 60000)
              : gapLength * stepMins;

          const prevVal = startGap > 0 ? out[startGap - 1] : NaN;
          const nextVal = endGap < n ? out[endGap] : NaN;
          const withinGapLimit = !isCompressedGap && (settings.maxGapMinutes <= 0 || gapDurationMins <= settings.maxGapMinutes);

          if (Number.isFinite(prevVal) && Number.isFinite(nextVal) && withinGapLimit) {
              const xPoints: number[] = [];
              const yPoints: number[] = [];
              let ptsBefore = 0;
              for (let k = startGap - 1; k >= 0 && ptsBefore < 3; k--) {
                  if (Number.isFinite(out[k])) {
                      xPoints.unshift((recordsRef[k].timestamp.getTime() - baseTimeMs) / 60000);
                      yPoints.unshift(out[k]);
                      ptsBefore++;
                  } else break;
              }
              let ptsAfter = 0;
              for (let k = endGap; k < n && ptsAfter < 3; k++) {
                  if (Number.isFinite(out[k])) {
                      xPoints.push((recordsRef[k].timestamp.getTime() - baseTimeMs) / 60000);
                      yPoints.push(out[k]);
                      ptsAfter++;
                  } else break;
              }

              const xi: number[] = new Array(gapLength);
              for (let j = startGap; j < endGap; j++) {
                  xi[j - startGap] = (recordsRef[j].timestamp.getTime() - baseTimeMs) / 60000;
              }

              const yi = solveCubicSpline(xPoints, yPoints, xi);
              let minBound = yPoints[0];
              let maxBound = yPoints[0];
              for (let yp = 1; yp < yPoints.length; yp++) {
                  if (yPoints[yp] < minBound) minBound = yPoints[yp];
                  if (yPoints[yp] > maxBound) maxBound = yPoints[yp];
              }

              for (let j = startGap; j < endGap; j++) {
                  let interp = yi[j - startGap];
                  if (typeof interp !== 'number' || !Number.isFinite(interp)) {
                      out[j] = NaN;
                      continue;
                  }
                  if (interp < minBound - 0.5) interp = minBound - 0.5;
                  if (interp > maxBound + 0.5) interp = maxBound + 0.5;
                  out[j] = Math.round(interp * 1000) / 1000;
              }
          }
          i = endGap;
      }
      return out;
  };

  const doInterpolation = (settings: typeof interpolationSettings, recordsToInterpolate: any[], mutateInPlace: boolean = false) => {
      const updated = mutateInPlace ? recordsToInterpolate : recordsToInterpolate.map(r => ({ ...r }));
      if (!settings.enabled) {
          for (let i = 0; i < updated.length; i++) {
              updated[i].interpolated = NaN;
          }
          return updated;
      }

      if (updated.length === 0) return updated;

      // Determine median sample step in ms so uneven initial timestamps don't distort gap durations
      let stepMs = 60000;
      if (updated.length > 1) {
          const diffs: number[] = [];
          const sampleLimit = Math.min(updated.length - 1, 200);
          for (let idx = 0; idx < sampleLimit; idx++) {
              const d = updated[idx + 1].timestamp.getTime() - updated[idx].timestamp.getTime();
              if (d > 0) diffs.push(d);
          }
          if (diffs.length > 0) {
              diffs.sort((a, b) => a - b);
              stepMs = diffs[Math.floor(diffs.length / 2)];
          }
      }
      const stepMins = stepMs / 60000;
      const baseTimeMs = updated[0].timestamp.getTime();

      const interpolatedStream = new Float64Array(updated.length);
      for (let i = 0; i < updated.length; i++) {
          // Fall back to filtered (Valid stream) if combined is missing/non-finite
          const combVal = updated[i].combined;
          let baseVal = (typeof combVal === 'number' && Number.isFinite(combVal)) ? combVal : updated[i].filtered;
          if (typeof baseVal !== 'number' || !Number.isFinite(baseVal)) {
              baseVal = NaN;
          }
          interpolatedStream[i] = baseVal;
      }

      let i = 0;
      while (i < updated.length) {
          if (Number.isFinite(interpolatedStream[i])) {
              updated[i].interpolated = interpolatedStream[i];
              i++;
              continue;
          }

          const startGap = i;
          let endGap = i;
          while (endGap < updated.length && !Number.isFinite(interpolatedStream[endGap])) {
              endGap++;
          }
          const gapLength = endGap - startGap;
          const actualGapMs = (startGap > 0 && endGap < updated.length)
              ? (updated[endGap].timestamp.getTime() - updated[startGap - 1].timestamp.getTime() - stepMs)
              : gapLength * stepMs;
          const isCompressedGap = (startGap > 0 && endGap < updated.length) && actualGapMs > Math.max(2880 * stepMs, gapLength * stepMs * 4);
          const gapDurationMins = (startGap > 0 && endGap < updated.length)
              ? Math.max(gapLength * stepMins, actualGapMs / 60000)
              : gapLength * stepMins;

          const prevVal = startGap > 0 ? interpolatedStream[startGap - 1] : NaN;
          const nextVal = endGap < updated.length ? interpolatedStream[endGap] : NaN;
          const withinGapLimit = !isCompressedGap && (settings.maxGapMinutes <= 0 || gapDurationMins <= settings.maxGapMinutes);

          if (Number.isFinite(prevVal) && Number.isFinite(nextVal) && withinGapLimit) {
              const xPoints: number[] = [];
              const yPoints: number[] = [];
              let ptsBefore = 0;
              for (let k = startGap - 1; k >= 0 && ptsBefore < 3; k--) {
                  if (Number.isFinite(interpolatedStream[k])) {
                      xPoints.unshift((updated[k].timestamp.getTime() - baseTimeMs) / 60000);
                      yPoints.unshift(interpolatedStream[k]);
                      ptsBefore++;
                  } else break;
              }
              let ptsAfter = 0;
              for (let k = endGap; k < updated.length && ptsAfter < 3; k++) {
                  if (Number.isFinite(interpolatedStream[k])) {
                      xPoints.push((updated[k].timestamp.getTime() - baseTimeMs) / 60000);
                      yPoints.push(interpolatedStream[k]);
                      ptsAfter++;
                  } else break;
              }

              const xi: number[] = new Array(gapLength);
              for (let j = startGap; j < endGap; j++) {
                  xi[j - startGap] = (updated[j].timestamp.getTime() - baseTimeMs) / 60000;
              }

              const yi = solveCubicSpline(xPoints, yPoints, xi);
              let minBound = yPoints[0];
              let maxBound = yPoints[0];
              for (let yp = 1; yp < yPoints.length; yp++) {
                  if (yPoints[yp] < minBound) minBound = yPoints[yp];
                  if (yPoints[yp] > maxBound) maxBound = yPoints[yp];
              }

              for (let j = startGap; j < endGap; j++) {
                  let interp = yi[j - startGap];
                  if (typeof interp !== 'number' || !Number.isFinite(interp)) {
                      updated[j].interpolated = NaN;
                      continue;
                  }
                  if (interp < minBound - 0.5) interp = minBound - 0.5;
                  if (interp > maxBound + 0.5) interp = maxBound + 0.5;

                  interpolatedStream[j] = Math.round(interp * 1000) / 1000;
                  updated[j].interpolated = interpolatedStream[j];
              }
          } else {
              for (let j = startGap; j < endGap; j++) {
                  updated[j].interpolated = NaN;
              }
          }
          i = endGap;
      }
      return updated;
  };

  const runAnalysis = (rawRows: any[], sensorToUse?: string, vOffset: number = verticalOffset, tOffset: number = timeOffset, activeMods: PartialModifier[] = modifiers, useDeTiding: boolean = isDeTiding, combSettings: any = combinationSettings, interpSettings: any = interpolationSettings, forceFullAnalysis: boolean = isFullAnalysisRun, overrideFilterWindow?: number, method: 'ols' | 'fft' = harmonicMethod, usePembersihan: boolean = isPembersihanActive, useFilter: boolean = isFilterActive, hDataSelection: string = harmonicDataSelection, overrideSensors?: string[], useGeneralOutlierFilter: boolean = excludeGeneralOutlier, overridePredictedLevels?: (number | undefined)[]) => {
    if (!rawRows.length) return;
    if (isProcessing.current) return;
    const currentSensor = sensorToUse || selectedSensor;
    if (!currentSensor) return;
    const useFilterWindow = overrideFilterWindow ?? filterWindow;
    const sensorsList = overrideSensors ?? availableSensors;

    isProcessing.current = true;
    setIsLoading(true);
    setLoadingProgress(prev => Math.max(prev, 15));
    setLoadingMessage(forceFullAnalysis ? 'MENYIAPKAN ANALISIS HARMONIK...' : (usePembersihan ? 'MENYIAPKAN PEMBERSIHAN DATA...' : 'MEMPROSES DATA...'));

    const yieldTick = () => new Promise<void>(resolve => setTimeout(resolve, 0));

    const executeAnalysis = async (shouldYield: boolean) => {
      try {
        const isCurrentCm = currentSensor.toLowerCase().includes('(cm)');

        // 1. Data Parsing with flexible Date format
        const fmts = ['dd/MM/yyyy HH:mm:ss', 'dd/MM/yyyy HH:mm', 'dd-MM-yyyy HH:mm:ss', 'dd-MM-yyyy HH:mm', 'yyyy-MM-dd HH:mm:ss', 'yyyy-MM-dd HH:mm', 'ddMMyyyy HH:mm', 'ddMMyyyy HHmm', 'dd/MM/yyyy HH.mm'];
        const sqlRegex = /^(\d{4})[-\/](\d{2})[-\/](\d{2})(?:T|\s)(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z)?$/;
        const hasActiveMods = activeMods.length > 0;
        const sensorsCount = sensorsList.length;
        const sensorIsCm = sensorsList.map(s => s.toLowerCase().includes('(cm)'));

        let processed: TideRecord[] = [];
        let isProcessedSorted = true;
        let prevTimeMs = -Infinity;

        for (let i = 0; i < rawRows.length; i++) {
          const row = rawRows[i];
          let tsStr = String(row['Timestamp'] || row[0] || "").trim();
          tsStr = tsStr.replace(/\s+/g, ' ');

          let dateObj: Date = new Date(NaN);

          // FAST PATH: Check SQL-like / ISO timestamps (e.g. 2024-05-18 15:30:00)
          const sqlMatch = tsStr.match(sqlRegex);
          if (sqlMatch) {
              dateObj = new Date(Date.UTC(
                  parseInt(sqlMatch[1], 10),
                  parseInt(sqlMatch[2], 10) - 1,
                  parseInt(sqlMatch[3], 10),
                  parseInt(sqlMatch[4], 10),
                  parseInt(sqlMatch[5], 10),
                  sqlMatch[6] ? parseInt(sqlMatch[6], 10) : 0
              ));
          } else {
              // SLOW PATH: date-fns parsing
              for (let fIdx = 0; fIdx < fmts.length; fIdx++) {
                const p = parse(tsStr, fmts[fIdx], new Date());
                if (isValid(p)) {
                  dateObj = p;
                  break;
                }
              }

              if (!isValid(dateObj)) dateObj = new Date(tsStr);
              if (!isValid(dateObj)) continue;

              // Interpret input components as UTC time directly
              dateObj = new Date(Date.UTC(
                  dateObj.getFullYear(),
                  dateObj.getMonth(),
                  dateObj.getDate(),
                  dateObj.getHours(),
                  dateObj.getMinutes(),
                  dateObj.getSeconds()
              ));
          }

          const unmodifiedDateMs = dateObj.getTime();
          let localTOffset = tOffset;
          if (hasActiveMods) {
              for (let mIdx = 0; mIdx < activeMods.length; mIdx++) {
                  const mod = activeMods[mIdx];
                  if (mod.timeOffset && mod.sensor === currentSensor && unmodifiedDateMs >= mod.startMs && unmodifiedDateMs <= mod.endMs) {
                      localTOffset += mod.timeOffset;
                  }
              }
          }
          if (localTOffset !== 0) {
              dateObj = new Date(unmodifiedDateMs + localTOffset * 3600000);
          }

          const finalTimeMs = dateObj.getTime();
          if (finalTimeMs < prevTimeMs) {
              isProcessedSorted = false;
          }
          prevTimeMs = finalTimeMs;

          const allSamples: Record<string, number> = {};
          for (let sIdx = 0; sIdx < sensorsCount; sIdx++) {
              const s = sensorsList[sIdx];
              const rawS = row[s];
              let sValRaw: number;
              if (typeof rawS === 'number') {
                  sValRaw = rawS;
              } else if (rawS == null || rawS === '') {
                  sValRaw = NaN;
              } else {
                  sValRaw = parseFloat(String(rawS).trim().replace(',', '.'));
              }

              if (useGeneralOutlierFilter && (sValRaw === 999 || sValRaw === -999 || sValRaw === 9999 || sValRaw === -9999 || sValRaw < -200 || sValRaw > 900)) sValRaw = NaN;
              if (sensorIsCm[sIdx] && !isNaN(sValRaw)) sValRaw = sValRaw / 100;

              if (!isNaN(sValRaw)) {
                  if (hasActiveMods) {
                      for (let mIdx = 0; mIdx < activeMods.length; mIdx++) {
                          const mod = activeMods[mIdx];
                          if (mod.sensor === s && unmodifiedDateMs >= mod.startMs && unmodifiedDateMs <= mod.endMs) {
                              if (mod.action === 'delete') {
                                  sValRaw = NaN;
                              } else {
                                  sValRaw = (sValRaw * mod.scale) + mod.offset;
                              }
                          }
                      }
                  }
                  allSamples[s] = Math.round(sValRaw * 1000) / 1000;
              }
          }

          const rawVal = row[currentSensor];
          let valRaw: number;
          if (typeof rawVal === 'number') {
              valRaw = rawVal;
          } else if (rawVal == null || rawVal === '') {
              valRaw = NaN;
          } else {
              valRaw = parseFloat(String(rawVal).trim().replace(',', '.'));
          }

          if (useGeneralOutlierFilter && (valRaw === 999 || valRaw === -999 || valRaw === 9999 || valRaw === -9999 || valRaw < -200 || valRaw > 900)) valRaw = NaN;
          if (isCurrentCm && !isNaN(valRaw)) valRaw = valRaw / 100;
          valRaw += vOffset;

          if (!isNaN(valRaw) && hasActiveMods) {
              for (let mIdx = 0; mIdx < activeMods.length; mIdx++) {
                  const mod = activeMods[mIdx];
                  if (mod.sensor === currentSensor && unmodifiedDateMs >= mod.startMs && unmodifiedDateMs <= mod.endMs) {
                      if (mod.action === 'delete') {
                          valRaw = NaN;
                      } else {
                          valRaw = (valRaw * mod.scale) + mod.offset;
                      }
                  }
              }
          }

          processed.push({
            timestamp: dateObj,
            raw: isNaN(valRaw) ? NaN : Math.round(valRaw * 1000) / 1000,
            combined: NaN, // will be computed after outlier detection
            allSamples,
            filtered: 0,
            interpolated: NaN,
            isOutlier: false
          });
        }

        if (processed.length === 0) {
          alert("Gagal memproses data. Kolom sensor atau format waktu mungkin salah.");
          return;
        }

        // --- Data Regularization (Infer missing rows & Gap Definition) ---
        if (!isProcessedSorted) {
          processed.sort((a,b) => a.timestamp.getTime() - b.timestamp.getTime());
        }

        const dtStep = processed.length > 20000 ? Math.floor((processed.length - 1) / 20000) : 1;
        const dts: number[] = [];
        for (let i = 0; i < processed.length - 1; i += dtStep) {
            dts.push(processed[i+1].timestamp.getTime() - processed[i].timestamp.getTime());
        }
        dts.sort((a,b) => a - b);
        let dt = dts.length > 0 ? dts[Math.floor(dts.length / 2)] : 60000;
        if (!dt || isNaN(dt) || dt <= 0) dt = 60000;

        const regularized: TideRecord[] = [];
        const startT = processed[0]?.timestamp?.getTime() || 0;
        const maxGapMinutesSetting = Math.max(interpSettings?.maxGapMinutes || 0, 360);
        const maxMaterializeSteps = Math.min(2880, Math.max(360, Math.ceil((maxGapMinutesSetting * 60000) / dt)));

        let lastSnapMs: number | null = null;
        for (let idx = 0; idx < processed.length; idx++) {
            const rec = processed[idx];
            const tRaw = rec.timestamp.getTime();
            const snapMs = startT + Math.round((tRaw - startT) / dt) * dt;

            if (lastSnapMs !== null) {
                if (snapMs <= lastSnapMs) {
                    continue; // deduplicate rows landing in the same dt bin
                }
                const gapSteps = Math.round((snapMs - lastSnapMs) / dt) - 1;
                if (gapSteps > 0) {
                    if (gapSteps <= maxMaterializeSteps) {
                        for (let g = 1; g <= gapSteps; g++) {
                            regularized.push({
                                timestamp: new Date(lastSnapMs + g * dt),
                                raw: NaN,
                                combined: NaN,
                                filtered: 0,
                                interpolated: NaN,
                                isOutlier: false
                            });
                        }
                    } else {
                        // Insert 2 boundary NaN rows for huge gaps instead of materializing months/years of empty slots
                        regularized.push({
                            timestamp: new Date(lastSnapMs + dt),
                            raw: NaN,
                            combined: NaN,
                            filtered: 0,
                            interpolated: NaN,
                            isOutlier: false
                        });
                        regularized.push({
                            timestamp: new Date(snapMs - dt),
                            raw: NaN,
                            combined: NaN,
                            filtered: 0,
                            interpolated: NaN,
                            isOutlier: false
                        });
                    }
                }
            }

            rec.timestamp = new Date(snapMs);
            regularized.push(rec);
            lastSnapMs = snapMs;
        }
        processed = regularized;
        if (processed.length === 0) {
            alert("Gagal memproses data. Rentang waktu tidak valid.");
            return;
        }
        // -----------------------------------------------------------------

        // Phase 1.5: Gross error removal (flat value > 60 mins check)
        if (useGeneralOutlierFilter) {
          for (const s of sensorsList) {
             let flatCount = 1;
             let flatStartIndex = 0;
             let lastVal = s === currentSensor ? processed[0]?.raw : processed[0]?.allSamples?.[s];
             
             for (let i = 1; i < processed.length; i++) {
                  const currentVal = s === currentSensor ? processed[i].raw : processed[i].allSamples?.[s];
                  if (!isNaN(currentVal as number) && !isNaN(lastVal as number) && currentVal === lastVal) {
                      flatCount++;
                  } else {
                      if (flatCount * dt > 3600000) {
                          for (let j = flatStartIndex; j < i; j++) {
                              if (s === currentSensor) processed[j].raw = NaN;
                              if (processed[j].allSamples) processed[j].allSamples[s] = NaN;
                          }
                      }
                      flatCount = 1;
                      lastVal = currentVal;
                      flatStartIndex = i;
                  }
             }
             if (flatCount * dt > 3600000) {
                  for (let j = flatStartIndex; j < processed.length; j++) {
                       if (s === currentSensor) processed[j].raw = NaN;
                       if (processed[j].allSamples) processed[j].allSamples[s] = NaN;
                  }
             }
          }
        }

        const durationHoursCheck = ((processed[processed.length - 1]?.timestamp?.getTime() || 0) - (processed[0]?.timestamp?.getTime() || 0)) / 3600000;
        const _isInsufficient = durationHoursCheck < 14 * 24;

        if (!_isInsufficient) {
            setDataLengthWarning(null);
        } else {
            setDataLengthWarning("Warning: Panjang data Anda kurang dari 14 piantan (hari). Analisis harmonik penuh mungkin tidak akurat, menggunakan model perkiraan kasar.");
        }

        // 2. Constituent selection (only needed for Full Harmonic Analysis)
        let compsToFit: string[] = [];
        if (forceFullAnalysis) {
            if (constituentSet === '4') compsToFit = ['M2', 'S2', 'K1', 'O1'];
            else if (constituentSet === '9') compsToFit = ['M2', 'S2', 'K1', 'O1', 'N2', 'K2', 'P1', 'M4', 'MS4'];
            else if (constituentSet === 'IHO10') compsToFit = ['M2', 'K1', 'S2', 'O1', 'P1', 'N2', 'K2', 'Q1', 'M4', 'MS4'];
            else if (constituentSet === 'IHO23') compsToFit = ['M2', 'K1', 'S2', 'O1', 'P1', 'N2', 'K2', 'Mm', 'Q1', 'NU2', 'J1', 'MU2', 'L2', 'T2', '2N2', 'OO1', 'MSf', 'M3', 'PI1', 'PHI1', 'M1', '2SM2', 'PSI1'];
            else if (constituentSet === 'NOAA') compsToFit = ['Sa', 'Mm', 'Mf', '2Q1', 'Q1', 'O1', 'M1', 'K1', 'J1', 'OO1', '2N2', 'MU2', 'N2', 'NU2', 'M2', 'LAM2', 'L2', 'T2', 'S2', 'R2', 'K2', '2SM2', '2MK3', 'M3', 'MK3', 'MN4', 'M4', 'MS4', 'S4', 'M6', 'S6', 'M8'];
            else if (constituentSet === 'FES2014') compsToFit = ['2N2', 'E2', 'J1', 'K1', 'K2', 'L2', 'La2', 'M2', 'M3', 'M4', 'M6', 'M8', 'Mf', 'MKS2', 'Mm', 'MN4', 'MS4', 'MSf', 'MSqm', 'Mtm', 'Mu2', 'N2', 'N4', 'Nu2', 'O1', 'P1', 'Q1', 'R2', 'S1', 'S2', 'S4', 'Sa', 'Ssa', 'T2'];
            else if (constituentSet === 'ETCPOT') compsToFit = ['Sa', 'Ssa', 'Mnum', 'Mm', 'Msf', 'Mf', 'Mfm', '2Q1', 'Q1', 'rho1', 'O1', 'MP1', 'TAU1', 'NO1', 'chi1', 'pi1', 'P1', 'S1', 'K1', 'psi1', 'phi1', 'th1', 'J1', 'SO1', 'OO1', 'mu2', 'N2', 'nu2', 'M2', 'lambda2', 'L2', 'T2', 'S2', 'K2', 'KJ2', 'M3'];
            else if (constituentSet === 'UKHO') compsToFit = ['Sa', 'Ssa', 'Mnum', 'Mm', 'Msf', 'Mf', '2Q1', 'sig1', 'Q1', 'rho1', 'O1', 'MS1', 'MP1', 'NO1', 'chi1', 'pi1', 'P1', 'S1', 'K1', 'psi1', 'phi1', 'th1', 'J1', '2PO1', 'SO1', 'OO1', 'KQ1', '2MN2S2', '3M(SK)2', '2NS2', '3M2S2', 'MNK2', 'MNS2', 'MnuS2', 'MNK2S2', '2MS2K2', '2MK2', '2N2', 'mu2', 'SNK2', 'NA2', 'N2', 'NB2', 'nu2', '2KN2S2', 'MSK2', 'MPS2', 'M2', 'MSP2', 'MKS2', 'M2(KS)2', 'lambda2', 'L2', '2SK2', 'T2', 'S2', 'R2', 'K2', 'MSnu2', 'MSN2', 'KJ2', '2KM(SN)2', '2SM2', '2MS2N2', 'SKM2', '3(SM)N2', 'SKN2', 'MQ3', 'MO3', '2NKM3', '2MS3', '2MP3', 'M3', 'NK3', 'MP3', 'MS3', 'MK3', '2MQ3', 'SP3', 'S3', 'SK3', 'K3', '4MS4', '2MNS4', '3MK4', '2N4', '2NKS4', 'MSNK4', 'MN4', 'Mnu4', 'MNKS4', '2MSK4', 'MA4', 'M4', '2MRS4', '2MKS4', 'SN4', '3MN4', 'NK4', 'M2SK4', 'MT4', 'MS4', 'MR4', 'MK4', '2SNM4', '2MSN4', 'S4', 'SK4', '3SM4', '2SKM4', 'MNO5', '2NKMS5', '3MK5', '2NK5', '3MS5', '3MP5', 'M5', 'MNK5', 'MB5', 'MSO5', '2MS5', '3MO5', '3MQ5', '2(MN)S6', '3MNS6', '4MK6', 'M2N6', '4MS6', '2NMKS6', '2MSNK6', '2MN6', '2Mnu6', '2MNKS6', '3MSK6', 'MA6', 'M6', 'MSN6', '4MN6', 'MNK6', '2(MS)K6', '2MT6', '2MS6', '2MK6', '2SN6', '3MSN6', 'MKL6', '2SM6', 'MSK6', 'S6', '2MNO7', '4MK7', '2NMK7', 'M7', '2MNK7', '2MSO7', 'MSKO7', '5MK8', '2(MN)8', '5MS8', '2(MN)KS8', '3MN8', '3Mnu8', '3MNKS8', '4MSK8', 'MA8', 'M8', '2MSN8', '2MNK8', '3MS8', '3MK8', '2SNM8', 'MSNK8', '2(MS)8', '2MSK8', '3SM8', '2SMK8', 'S8', '3MN09', '2(MN)K9', 'MA9', '3MNK9', '4MK9', '3MSK9', '3M2N10', '6MS10', '3M2NKS10', '4MSNK10', '4MN10', '4Mnu10', '5MSK10', 'M10', '3MSN10', '6MN10', '3MNK10', '4MK10', '2MNSK10', '3M2S10', '4MSK11', '4M2N12', '4M2NKS12', '5MSNK12', '5MN12', '5Mnu12', '6MSK12', 'MA12', 'M12', '4MSN12', '5MS12', '5MK12', '3MNKS12', '4M2S12', '5MSN14', '5MNK14', '6MS14'];
            else if (constituentSet === 'AUTO') {
                const rayleighCriterionFreq = 1.0 / durationHoursCheck;
                const priorityList = ['M2', 'S2', 'K1', 'O1', 'N2', 'K2', 'P1', 'M4', 'MS4', 'Q1', 'J1', '2N2', 'MU2', 'NU2', 'L2', 'T2', 'S4', 'M6', 'S6', 'MN4', 'MSf', 'Mf', 'Mm', 'Ssa', 'Sa', 'E2', 'La2', 'M3', 'M8', 'MKS2', 'MSqm', 'Mtm', 'N4', 'R2', 'S1'];

                Object.keys(HARMONIC_FREQS).forEach(k => {
                    if (!priorityList.includes(k)) priorityList.push(k);
                });

                let autoComps: string[] = [];
                priorityList.forEach(c => {
                     if (!HARMONIC_FREQS[c]) return;
                     let canAdd = true;
                     for (let i = 0; i < autoComps.length; i++) {
                         if (Math.abs(HARMONIC_FREQS[c].f - HARMONIC_FREQS[autoComps[i]].f) < rayleighCriterionFreq) {
                             canAdd = false;
                             break;
                         }
                     }
                     if (canAdd) autoComps.push(c);
                });
                compsToFit = autoComps;
                if (autoComps.length > 0) {
                   setAutoDiagnostics({ rayleighPassed: autoComps.length, totalTested: Object.keys(HARMONIC_FREQS).length, snrPassed: 0 });
                }
            }
            else compsToFit = Object.keys(HARMONIC_FREQS);

            compsToFit = compsToFit.filter(c => HARMONIC_FREQS[c] !== undefined);
        }

        const yearRef = processed[0]?.timestamp?.getUTCFullYear() || new Date().getUTCFullYear();
        const baseTimeRef = Date.UTC(yearRef, 0, 1, 0, 0, 0);
        const astroRef = getAstroArgs(yearRef);

        // Compute meanRaw / stdRaw / rough trend only when needed (outlier cleaning, filtering, or full harmonic analysis)
        let meanRaw = 0;
        let stdRaw = 0;
        let roughZ0 = 0;
        let roughSlope = 0;
        let roughHAT = 0;
        let roughLAT = 0;
        let roughSolution: number[] = [];

        if (usePembersihan || forceFullAnalysis || useFilter) {
            let sumRaw = 0;
            let nRaw = 0;
            for (let i = 0; i < processed.length; i++) {
                const v = processed[i].raw;
                if (!isNaN(v)) {
                    sumRaw += v;
                    nRaw++;
                }
            }
            meanRaw = nRaw > 0 ? sumRaw / nRaw : 0;

            let sumSqDiff = 0;
            for (let i = 0; i < processed.length; i++) {
                const v = processed[i].raw;
                if (!isNaN(v)) {
                    const diff = v - meanRaw;
                    sumSqDiff += diff * diff;
                }
            }
            stdRaw = nRaw > 0 ? Math.sqrt(sumSqDiff / nRaw) : 0;
            roughZ0 = meanRaw;
            roughHAT = meanRaw + 3 * stdRaw;
            roughLAT = meanRaw - 3 * stdRaw;

            if (!_isInsufficient && nRaw > 0) {
                let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
                for (let i = 0; i < processed.length; i++) {
                    const v = processed[i].raw;
                    if (!isNaN(v)) {
                        const tH = (processed[i].timestamp.getTime() - baseTimeRef) / 3600000;
                        sumX += tH;
                        sumY += v;
                        sumXY += tH * v;
                        sumX2 += tH * tH;
                    }
                }
                const denom = (nRaw * sumX2 - sumX * sumX);
                roughSlope = denom !== 0 ? (nRaw * sumXY - sumX * sumY) / denom : 0;
            }

            // Full rough harmonic fit is ONLY needed when outlier cleaning or full harmonic analysis is requested
            if (usePembersihan || forceFullAnalysis) {
                if (shouldYield) {
                    setLoadingProgress(prev => Math.max(prev, 32));
                    setLoadingMessage('MENDETEKSI OUTLIER HARMONIK...');
                    await yieldTick();
                }

                const rawTimes = new Float64Array(nRaw);
                const rawVals = new Float64Array(nRaw);
                let rawPtr = 0;
                for (let i = 0; i < processed.length; i++) {
                    const v = processed[i].raw;
                    if (!isNaN(v)) {
                        rawTimes[rawPtr] = processed[i].timestamp.getTime();
                        rawVals[rawPtr] = v;
                        rawPtr++;
                    }
                }
                const rawPriority = selectPriorityContinuousTyped(rawTimes, rawVals, rawPtr);
                const predDurationHours = rawPriority.didPrioritize && rawPriority.durationHours > 0 ? rawPriority.durationHours : durationHoursCheck;
                const predIsInsufficient = predDurationHours < 14 * 24;
                const predBaseMean = rawPriority.didPrioritize ? rawPriority.mean : meanRaw;
                const predStartH = (rawPriority.startMs - baseTimeRef) / 3600000;
                const predEndH = (rawPriority.endMs - baseTimeRef) / 3600000;
                const predMidH = (predStartH + predEndH) / 2;

                let predSlope = roughSlope;
                if (rawPriority.didPrioritize) {
                    roughZ0 = predBaseMean;
                    const pLen = rawPriority.values.length;
                    if (!predIsInsufficient && pLen > 0) {
                        let sX = 0, sY = 0, sXY = 0, sX2 = 0;
                        const pTimes = rawPriority.timeMs;
                        const pVals = rawPriority.values;
                        for (let i = 0; i < pLen; i++) {
                            const dH = ((pTimes[i] - baseTimeRef) / 3600000) - predMidH;
                            const val = pVals[i];
                            sX += dH;
                            sY += val;
                            sXY += dH * val;
                            sX2 += dH * dH;
                        }
                        const pDenom = pLen * sX2 - sX * sX;
                        predSlope = pDenom !== 0 ? (pLen * sXY - sX * sY) / pDenom : 0;
                    } else {
                        predSlope = 0;
                    }
                }

                const rayleighCriterionFreqRough = 1.0 / Math.max(1, predDurationHours);
                const priorityListRough = ['M2', 'S2', 'K1', 'O1', 'N2', 'K2', 'P1', 'M4', 'MS4', 'Q1', 'J1', '2N2', 'MU2', 'NU2', 'L2', 'T2', 'S4', 'M6', 'S6', 'MN4', 'MSf', 'Mf', 'Mm', 'Ssa', 'Sa', 'E2', 'La2', 'M3', 'M8', 'MKS2', 'MSqm', 'Mtm', 'N4', 'R2', 'S1'];
                Object.keys(HARMONIC_FREQS).forEach(k => {
                    if (!priorityListRough.includes(k)) priorityListRough.push(k);
                });

                let autoOutlierComps: string[] = [];
                priorityListRough.forEach(c => {
                     if (!HARMONIC_FREQS[c]) return;
                     let canAdd = true;
                     for (let i = 0; i < autoOutlierComps.length; i++) {
                         if (Math.abs(HARMONIC_FREQS[c].f - HARMONIC_FREQS[autoOutlierComps[i]].f) < rayleighCriterionFreqRough) {
                             canAdd = false;
                             break;
                         }
                     }
                     if (canAdd) autoOutlierComps.push(c);
                });
                const activeTimesForFit = rawPriority.didPrioritize ? rawPriority.timeMs : rawTimes.subarray(0, rawPtr);
                const activeValsForFit = rawPriority.didPrioritize ? rawPriority.values : rawVals.subarray(0, rawPtr);
                const activeFitLen = activeValsForFit.length;
                const maxRoughComps = Math.max(1, Math.floor((activeFitLen - 3) / 4));
                const roughCompsToFit = autoOutlierComps.filter(c => HARMONIC_FREQS[c] !== undefined).slice(0, maxRoughComps);

                if (!predIsInsufficient && activeFitLen >= 12) {
                    const roughStep = activeFitLen > 12000 ? Math.ceil(activeFitLen / 12000) : 1;
                    const fitCount = Math.ceil(activeFitLen / roughStep);
                    const t_hours_rough = new Float64Array(fitCount);
                    const y_raw_detrended = new Float64Array(fitCount);
                    let fPtr = 0;
                    for (let i = 0; i < activeFitLen; i += roughStep) {
                        const tH = (activeTimesForFit[i] - baseTimeRef) / 3600000;
                        t_hours_rough[fPtr] = tH;
                        const dH = rawPriority.didPrioritize ? (tH - predMidH) : tH;
                        y_raw_detrended[fPtr] = activeValsForFit[i] - predSlope * dH;
                        fPtr++;
                    }

                    roughSolution = solveLeastSquares(t_hours_rough, y_raw_detrended, roughCompsToFit, fPtr);
                    roughZ0 = Number.isFinite(roughSolution[0]) ? roughSolution[0] : predBaseMean;
                    let roughHatAmpSum = 0;
                    for (let i = 0; i < roughCompsToFit.length; i++) {
                        const a = roughSolution[1 + 2 * i] || 0;
                        const b = roughSolution[1 + 2 * i + 1] || 0;
                        roughHatAmpSum += Math.sqrt(a * a + b * b);
                    }
                    if (roughHatAmpSum > 0) {
                       roughHAT = roughZ0 + roughHatAmpSum;
                       roughLAT = roughZ0 - roughHatAmpSum;
                    }
                }

                // Compute predicted levels for outlier detection & Predicted chart series
                const roughFreqs = roughCompsToFit.map(comp => 2 * Math.PI * (HARMONIC_FREQS[comp]?.f || 0));
                const roughAmpsA = roughCompsToFit.map((_, i) => roughSolution[1 + 2 * i] || 0);
                const roughAmpsB = roughCompsToFit.map((_, i) => roughSolution[1 + 2 * i + 1] || 0);
                const hasRoughHarm = !predIsInsufficient && roughSolution.length > 0;

                let residualSumX2 = 0;
                let residualCount = 0;

                for (let idx = 0; idx < processed.length; idx++) {
                    const r = processed[idx];
                    const tHour = (r.timestamp.getTime() - baseTimeRef) / 3600000;
                    const slopeDeltaH = rawPriority.didPrioritize
                        ? (Math.max(predStartH, Math.min(predEndH, tHour)) - predMidH)
                        : tHour;
                    let predictedLevel = roughZ0 + predSlope * slopeDeltaH;
                    if (hasRoughHarm) {
                        for (let i = 0; i < roughCompsToFit.length; i++) {
                            const arg = roughFreqs[i] * tHour;
                            predictedLevel += roughAmpsA[i] * Math.cos(arg) + roughAmpsB[i] * Math.sin(arg);
                        }
                    }
                    (r as any).predictedLevel = predictedLevel;
                    if (!isNaN(r.raw)) {
                        const yrShift = rawPriority.didPrioritize
                            ? ((rawPriority.yearMeans.get(r.timestamp.getUTCFullYear()) ?? predBaseMean) - predBaseMean)
                            : 0;
                        const res = (r.raw - yrShift) - predictedLevel;
                        residualSumX2 += res * res;
                        residualCount++;
                    }
                }

                const stdResidual = residualCount > 0 ? Math.sqrt(residualSumX2 / residualCount) : stdRaw;

                for (let idx = 0; idx < processed.length; idx++) {
                    const r = processed[idx];
                    if (isNaN(r.raw)) {
                        r.isOutlier = true;
                        continue;
                    }
                    if (!usePembersihan) {
                        r.isOutlier = false;
                        continue;
                    }
                    const predictedLevel = (r as any).predictedLevel;
                    const yrShift = rawPriority.didPrioritize
                        ? ((rawPriority.yearMeans.get(r.timestamp.getUTCFullYear()) ?? predBaseMean) - predBaseMean)
                        : 0;
                    const adjustedRaw = r.raw - yrShift;
                    const residual = Math.abs(adjustedRaw - predictedLevel);
                    let isStatOutlier = false;
                    let isHarmonicOutlier = false;

                    if (useZScoreOutlier) {
                        if (!predIsInsufficient) {
                            isHarmonicOutlier = residual > (zThreshold * stdResidual);
                        } else {
                            isStatOutlier = Math.abs(adjustedRaw - predBaseMean) > (zThreshold * stdRaw);
                        }
                        if (adjustedRaw > roughHAT + (zThreshold * stdResidual * 0.5) || adjustedRaw < roughLAT - (zThreshold * stdResidual * 0.5)) {
                            isHarmonicOutlier = true;
                        }
                    }

                    let isManualOutlier = false;
                    if (useManualOutlier) {
                        if (manualMin !== "" && r.raw < (manualMin as number)) isManualOutlier = true;
                        if (manualMax !== "" && r.raw > (manualMax as number)) isManualOutlier = true;
                    }

                    r.isOutlier = isStatOutlier || isHarmonicOutlier || isManualOutlier;
                }
            } else {
                for (let idx = 0; idx < processed.length; idx++) {
                    processed[idx].isOutlier = isNaN(processed[idx].raw);
                }
            }
        } else {
            // Fast path on initial load: mark NaNs as outlier flag only
            for (let idx = 0; idx < processed.length; idx++) {
                processed[idx].isOutlier = isNaN(processed[idx].raw);
            }
        }

        if (!(usePembersihan || forceFullAnalysis) && overridePredictedLevels && overridePredictedLevels.length === processed.length) {
            for (let idx = 0; idx < processed.length; idx++) {
                const pv = overridePredictedLevels[idx];
                if (typeof pv === 'number' && Number.isFinite(pv)) {
                    (processed[idx] as any).predictedLevel = pv;
                }
            }
        }

        // C. Prepare Data Streams
        for (let i = 0; i < processed.length; i++) {
            processed[i].combined = combSettings.enabled ? (records[i]?.combined ?? NaN) : NaN;
            processed[i].interpolated = interpSettings.enabled ? (records[i]?.interpolated ?? NaN) : NaN;
        }

        // 3. Low-Pass Filter Logic
        if (!useFilter) {
            for (let i = 0; i < processed.length; i++) {
                const r = processed[i];
                r.filtered = r.isOutlier ? NaN : r.raw;
            }
        } else {
            const validUnfiltered = new Float64Array(processed.length);
            const cleanedInput = new Float64Array(processed.length);
            for (let idx = 0; idx < processed.length; idx++) {
                const r = processed[idx];
                const leadValid = r.isOutlier ? NaN : r.raw;
                validUnfiltered[idx] = leadValid;
                if (!isNaN(leadValid)) {
                    cleanedInput[idx] = leadValid;
                } else {
                    const tHour = (r.timestamp.getTime() - baseTimeRef) / 3600000;
                    cleanedInput[idx] = roughZ0 + roughSlope * tHour;
                }
            }

            // Refine cleanedInput for filtering near gaps
            let idx = 0;
            while (idx < processed.length) {
                if (isNaN(validUnfiltered[idx])) {
                    const startGap = idx;
                    let endGap = idx;
                    while (endGap < processed.length && isNaN(validUnfiltered[endGap])) {
                        endGap++;
                    }
                    const gapLength = endGap - startGap;
                    const getTrendVal = (gIdx: number) => {
                        const tH = ((processed[gIdx]?.timestamp?.getTime() || 0) - baseTimeRef) / 3600000;
                        return roughZ0 + roughSlope * tH;
                    };
                    const prevVal = startGap > 0 ? validUnfiltered[startGap - 1] : getTrendVal(startGap);
                    const nextVal = endGap < processed.length ? validUnfiltered[endGap] : getTrendVal(endGap);
                    const basePrev = isNaN(prevVal) ? getTrendVal(startGap) : prevVal;
                    for (let j = startGap; j < endGap; j++) {
                        const fraction = (j - startGap + 1) / (gapLength + 1);
                        cleanedInput[j] = prevVal + (nextVal - basePrev) * fraction;
                    }
                    idx = endGap;
                } else {
                    idx++;
                }
            }

            if (filterType === 'ma') {
              const maSamples = Math.max(1, Math.round((useFilterWindow * 60000) / dt));
              const n = cleanedInput.length;
              let windowSum = 0;
              const half = Math.floor(maSamples / 2);

              for (let i = 0; i <= half && i < n; i++) {
                windowSum += cleanedInput[i];
              }

              for (let i = 0; i < n; i++) {
                const right = i + half;
                const left = i - half - 1;
                if (right < n && right > half) windowSum += cleanedInput[right];
                if (left >= 0) windowSum -= cleanedInput[left];

                const start = Math.max(0, i - half);
                const end = Math.min(n - 1, i + half);
                const count = end - start + 1;
                processed[i].filtered = isNaN(validUnfiltered[i]) ? NaN : Math.round((windowSum / count) * 1000) / 1000;
              }
            } else if (filterType === 'median') {
              const halfFloor = Math.floor(medianWindow / 2);
              const halfCeil = Math.ceil(medianWindow / 2);
              for (let i = 0; i < processed.length; i++) {
                if (isNaN(validUnfiltered[i])) {
                    processed[i].filtered = NaN;
                    continue;
                }
                const start = Math.max(0, i - halfFloor);
                const end = Math.min(cleanedInput.length, i + halfCeil);
                const windowVals = Array.from(cleanedInput.subarray(start, end));
                windowVals.sort((a, b) => a - b);
                const median = windowVals[Math.floor(windowVals.length / 2)];
                processed[i].filtered = Math.round(median * 1000) / 1000;
              }
            } else if (filterType === 'butterworth') {
                const wc = Math.tan(Math.PI * butterCutoff);
                const k1 = Math.SQRT2 * wc;
                const k2 = wc * wc;
                const a0 = 1 + k1 + k2;
                const b0 = k2 / a0;
                const b1 = 2 * b0;
                const b2 = b0;
                const a1 = 2 * (k2 - 1) / a0;
                const a2 = (1 - k1 + k2) / a0;

                const output = new Float64Array(cleanedInput.length);
                for (let i = 0; i < cleanedInput.length; i++) {
                    if (i < 2) {
                        output[i] = cleanedInput[i];
                    } else {
                        output[i] = b0 * cleanedInput[i] + b1 * cleanedInput[i-1] + b2 * cleanedInput[i-2] - a1 * output[i-1] - a2 * output[i-2];
                    }
                    processed[i].filtered = isNaN(validUnfiltered[i]) ? NaN : Math.round(output[i] * 1000) / 1000;
                }
            }
        }

        // Store only the compact Float64Array Valid stream in our cache
        const filteredArr = new Float64Array(processed.length);
        for (let i = 0; i < processed.length; i++) {
             filteredArr[i] = processed[i].filtered;
        }
        const updatedCache: Record<string, Float64Array> = { ...validCache, [currentSensor]: filteredArr };
        setValidCache(updatedCache);

        if (!forceFullAnalysis) {
             const finalProcessed = interpSettings.enabled ? doInterpolation(interpSettings, processed, true) : processed;
             setLoadingProgress(100);
             setRecords(finalProcessed);
             return;
        }

        if (shouldYield) {
            setLoadingProgress(prev => Math.max(prev, 62));
            setLoadingMessage('MENGHITUNG KONSTANTA HARMONIK...');
            await yieldTick();
        }

        // 4. Final Precise Harmonic Analysis
        let selType = 'valid';
        let selSensor = currentSensor;
        if (hDataSelection) {
            const parts = hDataSelection.split('|');
            if (parts.length === 2) {
                selType = parts[0];
                selSensor = parts[1];
            }
        }

        const pLen = processed.length;
        const sensorCachedArr = updatedCache[selSensor];
        const useSensorCached = Boolean(sensorCachedArr && sensorCachedArr.length === pLen);
        let baseStream = new Float64Array(pLen);

        if (selType === 'combined') {
            for (let i = 0; i < pLen; i++) {
                let val = useSensorCached
                    ? sensorCachedArr[i]
                    : (selSensor === currentSensor ? processed[i].filtered : (processed[i].allSamples?.[selSensor] ?? NaN));
                if (isNaN(val)) {
                    for (let sIdx = 0; sIdx < combSettings.sourceSensors.length; sIdx++) {
                        const source = combSettings.sourceSensors[sIdx];
                        const srcArr = updatedCache[source];
                        const srcValid = srcArr && srcArr.length === pLen ? srcArr[i] : NaN;
                        if (!isNaN(srcValid)) {
                            val = srcValid;
                            break;
                        }
                    }
                }
                baseStream[i] = val;
            }
        } else if (selType === 'interpolated') {
            for (let i = 0; i < pLen; i++) {
                let val = useSensorCached
                    ? sensorCachedArr[i]
                    : (selSensor === currentSensor ? processed[i].filtered : (processed[i].allSamples?.[selSensor] ?? NaN));
                if (combSettings.enabled && isNaN(val)) {
                    for (let sIdx = 0; sIdx < combSettings.sourceSensors.length; sIdx++) {
                        const source = combSettings.sourceSensors[sIdx];
                        const srcArr = updatedCache[source];
                        const srcValid = srcArr && srcArr.length === pLen ? srcArr[i] : NaN;
                        if (!isNaN(srcValid)) {
                            val = srcValid;
                            break;
                        }
                    }
                }
                baseStream[i] = val;
            }
            baseStream = interpolateStreamValues(interpSettings, processed, baseStream);
        } else {
            if (useSensorCached) {
                baseStream.set(sensorCachedArr);
            } else {
                for (let i = 0; i < pLen; i++) {
                    baseStream[i] = selSensor === currentSensor
                        ? processed[i].filtered
                        : (processed[i].allSamples?.[selSensor] ?? NaN);
                }
            }
        }

        let validFinalCount = 0;
        for (let i = 0; i < pLen; i++) {
            if (!isNaN(baseStream[i])) validFinalCount++;
        }
        if (validFinalCount === 0) {
            setIsLoading(false);
            isProcessing.current = false;
            return;
        }

        const finalTimes = new Float64Array(validFinalCount);
        const finalCleanVals = new Float64Array(validFinalCount);
        let vfPtr = 0;
        for (let i = 0; i < pLen; i++) {
            const v = baseStream[i];
            if (!isNaN(v)) {
                finalTimes[vfPtr] = processed[i].timestamp.getTime();
                finalCleanVals[vfPtr] = v;
                vfPtr++;
            }
        }

        const finalPriority = selectPriorityContinuousTyped(finalTimes, finalCleanVals, vfPtr);
        const activeTimes = finalPriority.didPrioritize ? finalPriority.timeMs : finalTimes;
        const activeVals = finalPriority.didPrioritize ? finalPriority.values : finalCleanVals;
        const n = activeVals.length;

        const baseTime = baseTimeRef; // use the same Jan 1st ref
        const t_hours = new Float64Array(n);
        for (let i = 0; i < n; i++) {
            t_hours[i] = (activeTimes[i] - baseTime) / 3600000;
        }

        if (finalPriority.didPrioritize && constituentSet === 'AUTO') {
            const segRayleigh = 1.0 / Math.max(1, finalPriority.durationHours);
            const filteredComps: string[] = [];
            for (let i = 0; i < compsToFit.length; i++) {
                const c = compsToFit[i];
                let canAdd = true;
                for (let j = 0; j < filteredComps.length; j++) {
                    if (Math.abs(HARMONIC_FREQS[c].f - HARMONIC_FREQS[filteredComps[j]].f) < segRayleigh) {
                        canAdd = false;
                        break;
                    }
                }
                if (canAdd) filteredComps.push(c);
            }
            if (filteredComps.length > 0) compsToFit = filteredComps;
        }

        const isFinalInsufficient = finalPriority.didPrioritize
            ? finalPriority.durationHours < 14 * 24
            : _isInsufficient;

        let fittedZ0 = finalPriority.didPrioritize ? finalPriority.mean : meanRaw;
        let results: ConstituentResult[] = [];
        
        let unifiedSlope = 0;
        let unifiedIntercept = fittedZ0;
        
        if (!isFinalInsufficient && n > 1) {
            let sumX = 0, sumY = 0;
            for (let i = 0; i < n; i++) {
                sumX += t_hours[i];
                sumY += activeVals[i];
            }
            const meanX = sumX / n;
            const meanY = sumY / n;

            let sumDX2 = 0, sumDXY = 0, sumXY = 0, sumX2 = 0;
            for (let i = 0; i < n; i++) {
                const dx = t_hours[i] - meanX;
                const dy = activeVals[i] - meanY;
                sumDX2 += dx * dx;
                sumDXY += dx * dy;
                sumXY += t_hours[i] * activeVals[i];
                sumX2 += t_hours[i] * t_hours[i];
            }
            if (finalPriority.didPrioritize) {
                unifiedSlope = sumDX2 !== 0 ? sumDXY / sumDX2 : 0;
                unifiedIntercept = meanY;
            } else {
                const denom = n * sumX2 - sumX * sumX;
                unifiedSlope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
                unifiedIntercept = (sumY - unifiedSlope * sumX) / n;
            }
            
            // Detrend the data into a single Float64Array
            const y_detrended = new Float64Array(n);
            if (finalPriority.didPrioritize) {
                for (let i = 0; i < n; i++) {
                    y_detrended[i] = activeVals[i] - unifiedSlope * (t_hours[i] - meanX);
                }
            } else {
                for (let i = 0; i < n; i++) {
                    y_detrended[i] = activeVals[i] - unifiedSlope * t_hours[i];
                }
            }

            let solution: number[] = [];
            fittedZ0 = finalPriority.didPrioritize ? meanY : meanRaw;

            if (method === 'fft') {
                fittedZ0 = unifiedIntercept;
                let snrPassedCount = 0;
                
                const fftRawResults = compsToFit.map((c) => {
                    let sumCos = 0;
                    let sumSin = 0;
                    const f = HARMONIC_FREQS[c].f;
                    const w = 2 * Math.PI * f;
                    for (let j = 0; j < n; j++) {
                        const arg = w * t_hours[j];
                        const zeroMeanY = y_detrended[j] - unifiedIntercept;
                        sumCos += zeroMeanY * Math.cos(arg);
                        sumSin += zeroMeanY * Math.sin(arg);
                    }
                    const a = (2 / n) * sumCos;
                    const b = (2 / n) * sumSin;
                    const amp_ls = Math.sqrt(a * a + b * b);
                    const phase_ls = Math.atan2(b, a) * (180 / Math.PI);
                    const v0 = getV0(f, astroRef, c);
                    const nodal = getNodalCorrections(astroRef, c);
                    const amp = amp_ls / nodal.f;
                    let phase = (phase_ls + v0 + nodal.u) % 360;
                    if (phase < 0) phase += 360;
                    
                    return { c, a, b, amp, phase, v0, f, w };
                });
                
                let sumResSq = 0;
                const fftLen = fftRawResults.length;
                for (let i = 0; i < n; i++) {
                    let fitVal = fittedZ0;
                    const ti = t_hours[i];
                    for (let j = 0; j < fftLen; j++) {
                        const phaseArg = fftRawResults[j].w * ti;
                        fitVal += fftRawResults[j].a * Math.cos(phaseArg) + fftRawResults[j].b * Math.sin(phaseArg);
                    }
                    const diff = y_detrended[i] - fitVal;
                    sumResSq += diff * diff;
                }
                const residualVariance = sumResSq / Math.max(1, n - fftLen * 2 - 1);
                
                results = fftRawResults.map(res => {
                    let snr = 0;
                    if (residualVariance > 0) {
                        snr = (res.amp * res.amp / 2) / (residualVariance / n);
                        if (snr >= 2) snrPassedCount++;
                    }
                    
                    return {
                        comp: res.c,
                        amp: res.amp,
                        phase: res.phase,
                        v0: res.v0,
                        desc: HARMONIC_FREQS[res.c].d,
                        freq: res.f,
                        snr: Number(snr.toFixed(2))
                    };
                });

                setAutoDiagnostics(prev => ({
                    rayleighPassed: prev?.rayleighPassed ?? results.length,
                    totalTested: compsToFit.length,
                    snrPassed: snrPassedCount
                }));
            } else {
                const fitCap = compsToFit.length > 60 ? 35000 : 60000;
                if (n > fitCap) {
                    const stride = Math.ceil(n / fitCap);
                    const capCount = Math.ceil(n / stride);
                    const tFit = new Float64Array(capCount);
                    const yFit = new Float64Array(capCount);
                    let fIdx = 0;
                    for (let i = 0; i < n; i += stride) {
                        tFit[fIdx] = t_hours[i];
                        yFit[fIdx] = y_detrended[i];
                        fIdx++;
                    }
                    solution = solveLeastSquares(tFit, yFit, compsToFit, fIdx);
                } else {
                    solution = solveLeastSquares(t_hours, y_detrended, compsToFit, n);
                }
                fittedZ0 = Number.isFinite(solution[0]) ? solution[0] : (finalPriority.didPrioritize ? meanY : meanRaw);
                
                // Calculate residuals for ANOVA/SNR
                const numComps = compsToFit.length;
                const wComps = new Float64Array(numComps);
                const aComps = new Float64Array(numComps);
                const bComps = new Float64Array(numComps);
                for (let j = 0; j < numComps; j++) {
                    wComps[j] = 2 * Math.PI * HARMONIC_FREQS[compsToFit[j]].f;
                    aComps[j] = solution[1 + 2 * j] || 0;
                    bComps[j] = solution[1 + 2 * j + 1] || 0;
                }

                let sumResSq = 0;
                for (let i = 0; i < n; i++) {
                    let fitVal = fittedZ0;
                    const ti = t_hours[i];
                    for (let j = 0; j < numComps; j++) {
                        const phaseArg = wComps[j] * ti;
                        fitVal += aComps[j] * Math.cos(phaseArg) + bComps[j] * Math.sin(phaseArg);
                    }
                    const diff = y_detrended[i] - fitVal;
                    sumResSq += diff * diff;
                }
                const residualVariance = sumResSq / Math.max(1, n - numComps * 2 - 1);
                
                let snrPassedCount = 0;
                
                results = compsToFit.map((c, i) => {
                    const a = aComps[i];
                    const b = bComps[i];
                    const amp_ls = Math.sqrt(a * a + b * b);
                    const phase_ls = Math.atan2(b, a) * (180 / Math.PI);
                    
                    const freq = HARMONIC_FREQS[c].f;
                    const v0 = getV0(freq, astroRef, c);
                    const nodal = getNodalCorrections(astroRef, c);
                    const amp = amp_ls / nodal.f;
                    let phase = (phase_ls + v0 + nodal.u) % 360;
                    if (phase < 0) phase += 360;
                    
                    let snr = 0;
                    if (residualVariance > 0) {
                        snr = (amp * amp / 2) / (residualVariance / n);
                        if (snr >= 2) snrPassedCount++;
                    }
                    
                    return {
                      comp: c,
                      amp,
                      phase,
                      v0,
                      desc: HARMONIC_FREQS[c].d,
                      freq,
                      snr: Number(snr.toFixed(2))
                    };
                });
                
                setAutoDiagnostics(prev => ({
                    rayleighPassed: prev?.rayleighPassed ?? results.length,
                    totalTested: compsToFit.length,
                    snrPassed: snrPassedCount
                }));
            }
        }

        setZ0(parseFloat(fittedZ0.toFixed(3)));
        setHarmonicResults(results);

        // Chart Datum Calculations (Metode Standar GeoTide / Admiralty)
        if (!_isInsufficient) {
            const am2 = results.find(r => r.comp === 'M2')?.amp || 0;
            const as2 = results.find(r => r.comp === 'S2')?.amp || 0;
            const ak1 = results.find(r => r.comp === 'K1')?.amp || 0;
            const ao1 = results.find(r => r.comp === 'O1')?.amp || 0;
            
            // Metode Standar GeoTide / Admiralty:
            // MHWS = Z0 + (M2 + S2)
            // MLWS = Z0 - (M2 + S2)
            let mhws = fittedZ0 + (am2 + as2);
            let mlws = fittedZ0 - (am2 + as2);

            // Fallback hanya jika kedua komponen semi-diurnal M2 dan S2 bernilai 0 (kasus teoritis ekstrim diurnal murni tanpa M2/S2)
            if ((am2 + as2) === 0 && (ak1 + ao1) > 0) {
                mhws = fittedZ0 + (ak1 + ao1);
                mlws = fittedZ0 - (ak1 + ao1);
            }

            // Perhitungan HAT dan LAT melalui simulasi prediksi siklus nodal astronomis 18,6 tahun
            // Epok acuan: 00:00:00 UTC pada 1 Januari tahun yang sama dengan data yang diinput pengguna
            const extremes18_6 = calculate18Point6YearDatums(results, fittedZ0, yearRef);
            
            setDatums({
                mhws,
                mlws,
                hat: extremes18_6.hat,
                lat: extremes18_6.lat
            });
        } else {
            setDatums(null);
        }

        // 5. Linear Trend & Least Squares Analysis with optional De-Tiding
        let validTrendCount = 0;
        for (let i = 0; i < processed.length; i++) {
            const r = processed[i];
            if (!isNaN(r.filtered) && !r.isOutlier) validTrendCount++;
        }

        if (validTrendCount > 1) {
            const t0 = processed[0]?.timestamp?.getTime() || 0;
            const trendX = new Float64Array(validTrendCount);
            const trendY = new Float64Array(validTrendCount);
            let tPtr = 0;
            for (let i = 0; i < processed.length; i++) {
                const r = processed[i];
                if (!isNaN(r.filtered) && !r.isOutlier) {
                    trendX[tPtr] = (r.timestamp.getTime() - t0) / 3600000;
                    trendY[tPtr] = r.filtered;
                    tPtr++;
                }
            }
            
            // 5a. Linear Regression (Standard)
            const calculateTrend = (dataX: ArrayLike<number>, dataY: ArrayLike<number>, isLinear: boolean = false, lenOverride?: number) => {
                const n = lenOverride ?? dataX.length;
                let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
                for (let i = 0; i < n; i++) {
                    sumX += dataX[i];
                    sumY += dataY[i];
                    sumXY += dataX[i] * dataY[i];
                    sumX2 += dataX[i] * dataX[i];
                }
                const denominator = (n * sumX2 - sumX * sumX);
                if (denominator === 0) return { slope: 0, intercept: 0, rateYear: 0, marginOfError: 0 };
                
                const slope = (n * sumXY - sumX * sumY) / denominator;
                const intercept = (sumY - slope * sumX) / n;
                const rateYear = slope * 24 * 365.25;
                
                // --- Valid MoE Calculation using Monthly Aggregation ---
                const BIN_SIZE = 24 * 30.4375; // ~1 month in hours
                const minX = dataX[0];
                const maxX = dataX[n - 1];
                const numBins = Math.max(3, Math.ceil((maxX - minX) / BIN_SIZE) + 1);
                
                const binX = new Float64Array(numBins);
                const binY = new Float64Array(numBins);
                const binCount = new Int32Array(numBins);
                
                for(let i = 0; i < n; i++) {
                    let b = Math.floor((dataX[i] - minX) / BIN_SIZE);
                    if(b >= numBins) b = numBins - 1;
                    if(b < 0) b = 0;
                    binX[b] += dataX[i];
                    binY[b] += dataY[i];
                    binCount[b] += 1;
                }
                
                const aggX: number[] = [];
                const aggY: number[] = [];
                for(let b=0; b < numBins; b++) {
                    if(binCount[b] > 0) {
                        aggX.push(binX[b] / binCount[b]);
                        aggY.push(binY[b] / binCount[b]);
                    }
                }
                
                const nAgg = aggX.length;
                let marginOfError = 0;
                
                if (nAgg > 2) {
                    let sumX_agg = 0;
                    for(let i=0; i<nAgg; i++) sumX_agg += aggX[i];
                    const xMean_agg = sumX_agg / nAgg;
                    
                    let ssX_agg = 0;
                    const e_agg = new Float64Array(nAgg);
                    let sum_e2 = 0;
                    
                    for(let i=0; i<nAgg; i++) {
                        const yPred = slope * aggX[i] + intercept; 
                        const e = aggY[i] - yPred;
                        e_agg[i] = e;
                        sum_e2 += e * e;
                        const xCentered = aggX[i] - xMean_agg;
                        ssX_agg += xCentered * xCentered;
                    }
                    
                    if (isLinear && sum_e2 > 0 && ssX_agg > 0) {
                        // EDOF NOAA Approach
                        let sum_e_lag = 0;
                        for(let i=1; i<nAgg; i++) {
                            sum_e_lag += e_agg[i] * e_agg[i-1];
                        }
                        let r1 = sum_e_lag / sum_e2;
                        if (r1 < 0) r1 = 0;
                        if (r1 > 0.99) r1 = 0.99;
                        
                        const vif = (1 + r1) / (1 - r1);
                        const Neff = Math.max(3, nAgg * ((1 - r1) / (1 + r1)));
                        
                        const seSlopeSq = (sum_e2 / (nAgg - 2)) / ssX_agg * vif;
                        const seSlope = Math.sqrt(seSlopeSq);
                        const seRateYear = seSlope * 24 * 365.25;
                        
                        const df = Neff - 2;
                        let tVal = 1.96;
                        if (df < 10) tVal = 2.228;
                        if (df < 5) tVal = 2.776;
                        if (df <= 2) tVal = 4.303;
                        
                        marginOfError = seRateYear * tVal;
                    } else if (!isLinear) {
                        // Newey-West HAC estimator
                        const z_agg = new Float64Array(nAgg);
                        let Q_agg = 0;
                        
                        for(let i=0; i<nAgg; i++) {
                            const xCentered = aggX[i] - xMean_agg;
                            z_agg[i] = xCentered * e_agg[i];
                            Q_agg += z_agg[i] * z_agg[i];
                        }
                        
                        const maxLag = Math.min(12, Math.floor(nAgg / 2));
                        
                        for(let l = 1; l <= maxLag; l++) {
                            const w = 1 - l / (maxLag + 1);
                            let sumLag = 0;
                            for(let i = l; i < nAgg; i++) {
                                sumLag += z_agg[i] * z_agg[i-l];
                            }
                            Q_agg += 2 * w * sumLag;
                        }
                        
                        if (Q_agg > 0 && ssX_agg > 0) {
                            const Q_adj = Q_agg * nAgg / (nAgg - 2);
                            const varSlope = Q_adj / (ssX_agg * ssX_agg);
                            const seSlope = Math.sqrt(varSlope);
                            const seRateYear = seSlope * 24 * 365.25;
                            
                            const tVal = nAgg < 10 ? 2.26 : 1.96; 
                            marginOfError = seRateYear * tVal;
                        }
                    }
                }
                
                return { slope, intercept, rateYear, marginOfError };
            };

            const regTrend = calculateTrend(trendX, trendY, true, validTrendCount);
            const lsqTrend = regTrend;

            // 5c. Advanced Trends (STL, Robust STL, SSA) for data >= 2 years
            let stlTrendData: ReturnType<typeof calculateTrend> | undefined;
            let robustStlTrendData: ReturnType<typeof calculateTrend> | undefined;
            let ssaTrendData: ReturnType<typeof calculateTrend> | undefined;
            
            const tEnd = processed[processed.length - 1]?.timestamp?.getTime() || 0;
            const durationHours = (tEnd - t0) / 3600000;
            
            if (shouldYield) {
                setLoadingProgress(prev => Math.max(prev, 82));
                setLoadingMessage('MENGHITUNG TREND & DATUM...');
                await yieldTick();
            }

            if (durationHours >= 17520) { // >= 2 years
                // Accumulate directly into daily bins without allocating a full-length de-tided Float64Array
                const totalDays = Math.max(1, Math.floor((tEnd - t0) / 86400000) + 1);
                const daySum = new Float64Array(totalDays);
                const dayCount = new Int32Array(totalDays);
                const expectedSamplesPerWindow = Math.max(1, Math.round((2 * 365.25 * 24 * 3600 * 1000) / Math.max(1, dt)));

                const resLen = results.length;
                const wArr = new Float64Array(resLen);
                const ampArr = new Float64Array(resLen);
                const phaseRadArr = new Float64Array(resLen);
                for (let k = 0; k < resLen; k++) {
                    wArr[k] = 2 * Math.PI * results[k].freq;
                    ampArr[k] = results[k].amp;
                    phaseRadArr[k] = (results[k].v0 - results[k].phase) * (Math.PI / 180);
                }

                for (let i = 0; i < processed.length; i++) {
                    const r = processed[i];
                    if (!isNaN(r.filtered) && !r.isOutlier) {
                        const tMs = r.timestamp.getTime();
                        let day = Math.floor((tMs - t0) / 86400000);
                        if (day < 0) day = 0;
                        else if (day >= totalDays) day = totalDays - 1;

                        let val = r.filtered;
                        if (useDeTiding && resLen > 0) {
                            const tiRef = (tMs - baseTimeRef) / 3600000;
                            let tideSum = 0;
                            for (let k = 0; k < resLen; k++) {
                                tideSum += ampArr[k] * Math.cos(wArr[k] * tiRef + phaseRadArr[k]);
                            }
                            val -= tideSum;
                        }
                        daySum[day] += val;
                        dayCount[day]++;
                    }
                }

                // Original STL Decomposition (2-Year Moving Average over observation-weighted daily bins)
                const windowDays = 2 * 365;
                const halfWindowDays = Math.floor(windowDays / 2);
                const stlDaily = new Float64Array(totalDays);
                stlDaily.fill(NaN);

                let winObsSum = 0;
                let winObsCount = 0;
                for (let d = 0; d < windowDays && d < totalDays; d++) {
                    winObsSum += daySum[d];
                    winObsCount += dayCount[d];
                }
                const stlTrendX: number[] = [];
                const stlTrendY: number[] = [];
                for (let d = halfWindowDays; d < totalDays - halfWindowDays; d++) {
                    if (winObsCount > expectedSamplesPerWindow * 0.25) {
                        const val = winObsSum / winObsCount;
                        stlDaily[d] = val;
                        stlTrendX.push(d * 24 + 12);
                        stlTrendY.push(val);
                    }
                    const outgoing = d - halfWindowDays;
                    winObsSum -= daySum[outgoing];
                    winObsCount -= dayCount[outgoing];
                    const incoming = outgoing + windowDays;
                    if (incoming < totalDays) {
                        winObsSum += daySum[incoming];
                        winObsCount += dayCount[incoming];
                    }
                }
                if (stlTrendX.length > 2) {
                    stlTrendData = calculateTrend(stlTrendX, stlTrendY);
                }
                for (let i = 0; i < processed.length; i++) {
                    const tH = ((processed[i]?.timestamp?.getTime() || 0) - t0) / 3600000;
                    const dayIdxFloat = (tH - 12) / 24;
                    const idx0 = Math.max(0, Math.min(totalDays - 2, Math.floor(dayIdxFloat)));
                    if (totalDays > 1) {
                        const v0 = stlDaily[idx0];
                        const v1 = stlDaily[idx0 + 1];
                        if (!isNaN(v0) && !isNaN(v1)) {
                            const frac = Math.max(0, Math.min(1, dayIdxFloat - idx0));
                            processed[i].stlTrendVal = v0 + (v1 - v0) * frac;
                        } else if (!isNaN(v0)) {
                            processed[i].stlTrendVal = v0;
                        }
                    } else if (!isNaN(stlDaily[0])) {
                        processed[i].stlTrendVal = stlDaily[0];
                    }
                }

                // Daily X / Y typed arrays for Robust STL and Iterative SSA
                const dailyX = new Float64Array(totalDays);
                const dailyY = new Float64Array(totalDays);
                for (let d = 0; d < totalDays; d++) {
                    dailyX[d] = d * 24 + 12;
                    dailyY[d] = dayCount[d] > 0 ? daySum[d] / dayCount[d] : NaN;
                }

                for (let i = 0; i < totalDays; i++) {
                    if (isNaN(dailyY[i])) {
                        let left = i - 1; while (left >= 0 && isNaN(dailyY[left])) left--;
                        let right = i + 1; while (right < totalDays && isNaN(dailyY[right])) right++;
                        if (left >= 0 && right < totalDays) {
                            dailyY[i] = dailyY[left] + (dailyY[right] - dailyY[left]) * ((i - left) / (right - left));
                        } else if (left >= 0) dailyY[i] = dailyY[left];
                        else if (right < totalDays) dailyY[i] = dailyY[right];
                        else dailyY[i] = 0;
                    }
                }

                // Robust STL (2-Year Moving Median)
                const robustTrendY = new Float64Array(totalDays);
                for (let i = 0; i < totalDays; i++) {
                    const start = Math.max(0, i - halfWindowDays);
                    const end = Math.min(totalDays - 1, i + halfWindowDays);
                    const slice = Array.from(dailyY.subarray(start, end + 1)).filter(v => !isNaN(v)).sort((a, b) => a - b);
                    robustTrendY[i] = slice.length > 0 ? slice[Math.floor(slice.length / 2)] : 0;
                }
                if (totalDays > 2) robustStlTrendData = calculateTrend(dailyX, robustTrendY, false, totalDays);

                // Iterative SSA (First Principal Component)
                const L = 2 * 365;
                const N = totalDays;
                const K = N - L + 1;
                if (K > 0) {
                    const C = new Float64Array(L * L);
                    for (let i = 0; i < L; i++) {
                        for (let j = i; j < L; j++) {
                            let sum = 0;
                            for (let k = 0; k < K; k++) sum += dailyY[i + k] * dailyY[j + k];
                            C[i * L + j] = sum / K;
                            C[j * L + i] = C[i * L + j];
                        }
                    }

                    const v = new Float64Array(L);
                    v.fill(1.0 / Math.sqrt(L));
                    const v_next = new Float64Array(L);
                    for (let iter = 0; iter < 20; iter++) {
                        let norm = 0;
                        for (let i = 0; i < L; i++) {
                            let sum = 0;
                            const rowOff = i * L;
                            for (let j = 0; j < L; j++) sum += C[rowOff + j] * v[j];
                            v_next[i] = sum;
                            norm += sum * sum;
                        }
                        norm = Math.sqrt(norm);
                        if (norm > 0) for (let i = 0; i < L; i++) v[i] = v_next[i] / norm;
                    }

                    const PC1 = new Float64Array(K);
                    for (let k = 0; k < K; k++) {
                        let sum = 0;
                        for (let i = 0; i < L; i++) sum += dailyY[i + k] * v[i];
                        PC1[k] = sum;
                    }

                    const ssaY = new Float64Array(N);
                    const countArr = new Float64Array(N);
                    for (let i = 0; i < L; i++) {
                        const vi = v[i];
                        for (let j = 0; j < K; j++) {
                            ssaY[i + j] += vi * PC1[j];
                            countArr[i + j]++;
                        }
                    }
                    for (let i = 0; i < N; i++) ssaY[i] /= countArr[i];

                    if (N > 2) ssaTrendData = calculateTrend(dailyX, ssaY, false, N);

                    // Interpolate back to records for the chart
                    for (let i = 0; i < processed.length; i++) {
                        const t = ((processed[i]?.timestamp?.getTime() || 0) - t0) / 3600000;
                        const dayIdxFloat = (t - 12) / 24;
                        let idx = Math.floor(dayIdxFloat);
                        if (idx < 0) idx = 0;
                        if (idx > N - 2) idx = N - 2;
                        if (N > 1) {
                            const d_clamped = Math.max(0, Math.min(1, dayIdxFloat - idx));
                            processed[i].ssaTrendVal = ssaY[idx] + (ssaY[idx + 1] - ssaY[idx]) * d_clamped;
                        } else if (N === 1) {
                            processed[i].ssaTrendVal = ssaY[0];
                        }
                    }
                }
            }

            // Two-pass streaming Polynomial Trend (avoids allocating full-length trendPointsX/Y arrays)
            let polyMinX = Infinity;
            let polyMaxX = -Infinity;
            let polyCount = 0;
            for (let i = 0; i < processed.length; i++) {
                const r = processed[i];
                const tH = (r.timestamp.getTime() - t0) / 3600000;
                let tVal: number | undefined = undefined;
                if (ssaTrendData && r.ssaTrendVal !== undefined) tVal = r.ssaTrendVal;
                else if (stlTrendData && r.stlTrendVal !== undefined) tVal = r.stlTrendVal;
                else if (regTrend) tVal = regTrend.slope * tH + regTrend.intercept;
                if (tVal !== undefined && !isNaN(tVal)) {
                    if (tH < polyMinX) polyMinX = tH;
                    if (tH > polyMaxX) polyMaxX = tH;
                    polyCount++;
                }
            }

            let polyTrendData: { c0: number; c1: number; c2: number } | undefined = undefined;
            if (polyCount > 2) {
                const scaleX = (polyMaxX - polyMinX) > 0 ? (polyMaxX - polyMinX) : 1;
                const offsetX = polyMinX;
                let sumX = 0, sumX2 = 0, sumX3 = 0, sumX4 = 0;
                let sumY = 0, sumXY = 0, sumX2Y = 0;

                for (let i = 0; i < processed.length; i++) {
                    const r = processed[i];
                    const tH = (r.timestamp.getTime() - t0) / 3600000;
                    let tVal: number | undefined = undefined;
                    if (ssaTrendData && r.ssaTrendVal !== undefined) tVal = r.ssaTrendVal;
                    else if (stlTrendData && r.stlTrendVal !== undefined) tVal = r.stlTrendVal;
                    else if (regTrend) tVal = regTrend.slope * tH + regTrend.intercept;
                    if (tVal !== undefined && !isNaN(tVal)) {
                        const vx = (tH - offsetX) / scaleX;
                        const vx2 = vx * vx;
                        sumX += vx;
                        sumX2 += vx2;
                        sumX3 += vx2 * vx;
                        sumX4 += vx2 * vx2;
                        sumY += tVal;
                        sumXY += vx * tVal;
                        sumX2Y += vx2 * tVal;
                    }
                }

                const det = polyCount * (sumX2 * sumX4 - sumX3 * sumX3)
                    - sumX * (sumX * sumX4 - sumX2 * sumX3)
                    + sumX2 * (sumX * sumX3 - sumX2 * sumX2);
                if (Math.abs(det) >= 1e-12) {
                    const c0_norm = (sumY * (sumX2 * sumX4 - sumX3 * sumX3)
                        - sumX * (sumXY * sumX4 - sumX2Y * sumX3)
                        + sumX2 * (sumXY * sumX3 - sumX2Y * sumX2)) / det;
                    const c1_norm = (polyCount * (sumXY * sumX4 - sumX2Y * sumX3)
                        - sumY * (sumX * sumX4 - sumX2 * sumX3)
                        + sumX2 * (sumX * sumX2Y - sumX2 * sumXY)) / det;
                    const c2_norm = (polyCount * (sumX2 * sumX2Y - sumX3 * sumXY)
                        - sumX * (sumX * sumX2Y - sumX2 * sumXY)
                        + sumY * (sumX * sumX3 - sumX2 * sumX2)) / det;
                    const s1 = c1_norm / scaleX;
                    const s2 = c2_norm / (scaleX * scaleX);
                    polyTrendData = {
                        c0: c0_norm - s1 * offsetX + s2 * offsetX * offsetX,
                        c1: s1 - 2 * s2 * offsetX,
                        c2: s2
                    };
                }
            }

            setLinearTrend({ ...regTrend, lsqTrend, stlTrend: stlTrendData, robustStlTrend: robustStlTrendData, ssaTrend: ssaTrendData, polyTrend: polyTrendData });
            
            // Calculate RMSE, MAE, ME with precomputed constituent parameters
            let sumSqE = 0, sumAbsE = 0, sumE = 0, countE = 0;
            const resLen = results.length;
            const resW = new Float64Array(resLen);
            const resAmp = new Float64Array(resLen);
            const resPhaseRad = new Float64Array(resLen);
            for (let k = 0; k < resLen; k++) {
                resW[k] = 2 * Math.PI * results[k].freq;
                resAmp[k] = results[k].amp;
                resPhaseRad[k] = (results[k].v0 - results[k].phase) * (Math.PI / 180);
            }
            for (let i = 0; i < processed.length; i++) {
                const r = processed[i];
                if (!r.isOutlier && !isNaN(r.filtered)) {
                    const rtRef = (r.timestamp.getTime() - baseTimeRef) / 3600000;
                    let p = fittedZ0;
                    if (!_isInsufficient) {
                        p += unifiedSlope * rtRef;
                    }
                    for (let k = 0; k < resLen; k++) {
                        p += resAmp[k] * Math.cos(resW[k] * rtRef + resPhaseRad[k]);
                    }
                    const e = r.filtered - p;
                    sumSqE += e * e;
                    sumAbsE += Math.abs(e);
                    sumE += e;
                    countE++;
                }
            }
            const rVal = countE > 0 ? Math.sqrt(sumSqE / countE) : 0;
            const mae = countE > 0 ? sumAbsE / countE : 0;
            const me = countE > 0 ? sumE / countE : 0;
            setRmseVal(rVal);
            setMaeVal(mae);
            setMeVal(me);
        }

        const finalProcessed = interpSettings.enabled ? doInterpolation(interpSettings, processed, true) : processed;
        setLoadingProgress(100);
        setRecords(finalProcessed);
      } catch (err) {
        console.error("Analysis error", err instanceof Error ? err.message : String(err));
      } finally {
        setIsLoading(false);
        isProcessing.current = false;
      }
    };

    if (forceFullAnalysis || usePembersihan) {
      setTimeout(() => { void executeAnalysis(true); }, 16);
    } else {
      void executeAnalysis(false);
    }
  };

  const runCombination = (settings: typeof combinationSettings) => {
      setCombinationSettings(settings);
      if (!records.length) return;
      const currentSensor = selectedSensor;
      const updatedRecords = records.map(r => ({ ...r }));
      
      if (!settings.enabled) {
         for (let i = 0; i < updatedRecords.length; i++) {
             updatedRecords[i].combined = NaN;
         }
      } else {
         const curArr = validCache[currentSensor];
         for (let i = 0; i < updatedRecords.length; i++) {
             let combinedVal = curArr && i < curArr.length ? curArr[i] : NaN;
             if (isNaN(combinedVal)) {
                 for (let sIdx = 0; sIdx < settings.sourceSensors.length; sIdx++) {
                     const srcArr = validCache[settings.sourceSensors[sIdx]];
                     const srcValid = srcArr && i < srcArr.length ? srcArr[i] : NaN;
                     if (!isNaN(srcValid)) {
                         combinedVal = srcValid;
                         break;
                     }
                 }
             }
             updatedRecords[i].combined = combinedVal;
         }
      }
      
      // Every time we update combination, we must re-evaluate interpolation on top of it.
      const finalRecords = doInterpolation(interpolationSettings, updatedRecords, true);
      setRecords(finalRecords);
  };

  const runInterpolation = (settings: typeof interpolationSettings) => {
      setInterpolationSettings(settings);
      if (!records.length) return;
      
      const updatedRecords = doInterpolation(settings, records);
      setRecords(updatedRecords);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setFileName(files.length === 1 ? files[0].name : `${files.length} Files Selected`);
      setLoadingProgress(8);
      setLoadingMessage('MEMBACA FILE DATA...');
      setIsLoading(true);
      let completedFiles = 0;

      const testFormats = ['dd/MM/yyyy HH:mm:ss', 'dd/MM/yyyy HH:mm', 'ddMMyyyy HH:mm', 'dd-MM-yyyy HH:mm', 'yyyy-MM-dd HH:mm:ss', 'dd-MM-yyyy HH:mm:ss', 'yyyy-MM-dd HH:mm'];

      const parseSingleFileStreaming = async (file: File): Promise<{ data: any[]; fields: string[] }> => {
        const headText = await file.slice(0, 16384).text();
        let firstLine = '';
        const firstNewline = headText.indexOf('\n');
        const headFirst = (firstNewline === -1 ? headText : headText.slice(0, firstNewline)).trim();
        if (headFirst) {
          firstLine = headFirst;
        } else {
          const splitLines = headText.split(/\r?\n/);
          for (let li = 0; li < splitLines.length; li++) {
            const t = splitLines[li].trim();
            if (t) { firstLine = t; break; }
          }
        }

        let detectedStrategy: 1 | 2 | 0 = 0;
        if (firstLine) {
          let p = firstLine.split(/\t|\s{2,}/).filter(x => x.trim() !== "");
          if (p.length < 3) {
            p = firstLine.split(/\s+/).filter(x => x.trim() !== "");
          }
          if (p.length >= 2) {
            const raw1 = p[0].trim();
            let isStrategy1 = false;
            for (const fmt of testFormats) {
              if (isValid(parse(raw1, fmt, new Date()))) {
                isStrategy1 = true;
                break;
              }
            }
            const tsCombined = (p[0].trim() + " " + p[1].trim()).trim();
            let isStrategy2 = false;
            for (const fmt of testFormats) {
              if (isValid(parse(tsCombined, fmt, new Date()))) {
                isStrategy2 = true;
                break;
              }
            }
            if (isStrategy2 && p.length >= 3) {
              detectedStrategy = 2;
            } else if (isStrategy1) {
              detectedStrategy = 1;
            }
          }
        }

        if (detectedStrategy === 1 || detectedStrategy === 2) {
          const rows: any[] = [];
          const CHUNK_BYTES = 4 * 1024 * 1024;
          let offset = 0;
          let leftover = '';
          let fields: string[] = [];

          const pushCustomLine = (rawLine: string) => {
            const line = rawLine.trim();
            if (!line) return;
            if (detectedStrategy === 2) {
              const parts = line.split(/\t|\s+/).filter(x => x.trim() !== "");
              if (parts.length < 3) return;
              const obj: any = { 'Timestamp': (parts[0].trim() + " " + parts[1].trim()).trim() };
              for (let i = 2; i < parts.length; i++) {
                obj[`Sensor ${i - 1} (cm)`] = parts[i].trim();
              }
              if (fields.length === 0) fields = Object.keys(obj);
              rows.push(obj);
            } else {
              const parts = line.split(/\t|\s{2,}/).filter(x => x.trim() !== "");
              if (parts.length < 2) return;
              const obj: any = { 'Timestamp': parts[0].trim() };
              for (let i = 1; i < parts.length; i++) {
                obj[`Sensor ${i} (cm)`] = parts[i].trim();
              }
              if (fields.length === 0) fields = Object.keys(obj);
              rows.push(obj);
            }
          };

          while (offset < file.size) {
            const nextOffset = Math.min(file.size, offset + CHUNK_BYTES);
            const chunkText = leftover + await file.slice(offset, nextOffset).text();
            let lineStart = 0;
            let nlIdx = chunkText.indexOf('\n', lineStart);
            while (nlIdx !== -1) {
              pushCustomLine(chunkText.slice(lineStart, nlIdx));
              lineStart = nlIdx + 1;
              nlIdx = chunkText.indexOf('\n', lineStart);
            }
            leftover = chunkText.slice(lineStart);
            offset = nextOffset;
            await new Promise<void>(r => setTimeout(r, 0));
          }
          if (leftover.trim()) {
            pushCustomLine(leftover);
          }
          return { data: rows, fields };
        }

        // Fallback to chunked PapaParse for standard CSVs (zero duplicate copy)
        return new Promise<{ data: any[]; fields: string[] }>((resolve, reject) => {
          const rows: any[] = [];
          let detectedFields: string[] = [];
          Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            worker: false,
            chunkSize: 2 * 1024 * 1024,
            chunk: (chunkRes: Papa.ParseResult<any>) => {
              if (detectedFields.length === 0 && chunkRes.meta?.fields) {
                detectedFields = chunkRes.meta.fields;
              }
              const chunkData = chunkRes.data;
              if (Array.isArray(chunkData)) {
                for (let ci = 0; ci < chunkData.length; ci++) {
                  rows.push(chunkData[ci]);
                }
              }
            },
            complete: () => resolve({ data: rows, fields: detectedFields }),
            error: reject
          });
        });
      };

      try {
        const fileList = Array.from(files);
        let firstFields: string[] | null = null;
        const mergedData: any[] = [];

        for (let fi = 0; fi < fileList.length; fi++) {
          const res = await parseSingleFileStreaming(fileList[fi]);
          completedFiles++;
          setLoadingProgress(prev => Math.max(prev, Math.round(10 + (completedFiles / fileList.length) * 45)));

          if (firstFields === null) {
            firstFields = res.fields;
          } else if (JSON.stringify(res.fields) !== JSON.stringify(firstFields)) {
            alert('Error: File CSV yang di-merge tidak memiliki judul header yang sama persis!');
            setIsLoading(false);
            return;
          }

          for (let ri = 0; ri < res.data.length; ri++) {
            mergedData.push(res.data[ri]);
            res.data[ri] = null;
          }
          res.data.length = 0;
        }

        setLoadingProgress(prev => Math.max(prev, 65));
        setLoadingMessage('MENYIAPKAN GRAFIK...');

        // Detect StationID / StationId from imported CSV rows if available
        let importedStationId = "";
        for (let ri = 0; ri < mergedData.length; ri++) {
          const row = mergedData[ri];
          if (!row) continue;
          const rawId = row.StationID ?? row.StationId ?? row.stationId ?? row.station_id ?? row.Id_Sta ?? row.ID_STA;
          if (rawId !== undefined && rawId !== null && String(rawId).trim() !== "") {
            importedStationId = String(rawId).trim();
            break;
          }
        }
        if (importedStationId) {
          const matchedStation = findStationByNameOrId(importedStationId);
          const resolvedId = String(matchedStation?.StationID || matchedStation?.id || importedStationId).trim();
          stationIdRef.current = resolvedId;
          setStationId(resolvedId);
          if (matchedStation) {
            stationNameRef.current = matchedStation.name;
            setChartTitle(matchedStation.name);
            const latStr = String(matchedStation.lat ?? "");
            const lonStr = String(matchedStation.lon ?? "");
            stationLatRef.current = latStr;
            stationLonRef.current = lonStr;
            setStationLat(latStr);
            setStationLon(lonStr);
          }
        } else {
          stationIdRef.current = "";
          setStationId("");
        }

        const fields = firstFields || [];
        const detectedSensors = fields.filter((f:string) => {
           const lowerF = f.toLowerCase();
           return lowerF.includes('(m)') || lowerF.includes('(cm)') || lowerF.startsWith('sensor');
        });
        setAvailableSensors(detectedSensors);
        setVisibleSensors(detectedSensors);
        const initialSensor = detectedSensors.length > 0 ? detectedSensors[0] : '';
        setSelectedSensor(initialSensor);
        setRawData(mergedData);
        setModifiers([]); // Reset modifiers on new file load
        setIsFullAnalysisRun(false);
        let initialFilterWindow = 15;
        if (mergedData.length > 1) {
            const ts1 = new Date(mergedData[0]['Timestamp'] || mergedData[0][0]).getTime();
            const ts2 = new Date(mergedData[1]['Timestamp'] || mergedData[1][0]).getTime();
            if (!isNaN(ts1) && !isNaN(ts2)) {
                const diffMins = Math.round(Math.abs(ts2 - ts1) / 60000);
                if (diffMins >= 60) initialFilterWindow = 60;
                else initialFilterWindow = 15;
            }
        }
        setFilterWindow(initialFilterWindow);
        setSensorPembersihanActive({});
        setSensorFilterActive({});
        setDashboardViewState(createDefaultDashboardViewState());
        setPredictionViewState(createDefaultPredictionViewState());
        setExcludeGeneralOutlier(true);

        runAnalysis(mergedData, initialSensor, verticalOffset, timeOffset, [], isDeTiding, combinationSettings, interpolationSettings, false, initialFilterWindow, harmonicMethod, false, false, harmonicDataSelection, detectedSensors, true);
        setActiveTab('dashboard');
        setShowMetadataModal(true);
      } catch (err) {
        alert("Terjadi kesalahan saat membaca file CSV.");
      }
      setIsLoading(false);
    }
  };

  const generatePredictions = (intervalOverride?: number) => {
    if (!records.length || !harmonicResults.length) return;
    setLoadingProgress(20);
    setLoadingMessage('MENGHITUNG PREDIKSI PASANG SURUT...');
    setIsLoading(true);

    setTimeout(() => {
        try {
            const [sYear, sMonth, sDay] = predStartDate.split('-');
            const start = new Date(Date.UTC(Number(sYear), Number(sMonth) - 1, Number(sDay), 0, 0, 0));
            
            const [eYear, eMonth, eDay] = predEndDate.split('-');
            const end = new Date(Date.UTC(Number(eYear), Number(eMonth) - 1, Number(eDay) + 1, 0, 0, 0));

            if (!isValid(start) || !isValid(end)) {
                alert("Tanggal prediksi tidak valid");
                return;
            }

            const diffHours = Math.ceil((end.getTime() - start.getTime()) / 3600000);
            const diffDays = diffHours / 24;
            
            if (diffHours <= 0) {
                alert("Tanggal akhir harus setelah tanggal awal");
                return;
            }

            const usedInterval = intervalOverride !== undefined ? intervalOverride : predInterval;
            const activeInterval = (diffDays <= 31 && usedInterval === 1) ? 1 : 60;
            const diffMinutes = Math.ceil((end.getTime() - start.getTime()) / 60000);
            const steps = activeInterval === 1 ? diffMinutes : diffHours;
            const stepMs = activeInterval * 60000;

            const predData: any[] = new Array(steps + 1);
            const startMs = start.getTime();
            const t0 = records[0]?.timestamp?.getTime() || 0;
            const yearRef = records[0]?.timestamp?.getUTCFullYear() || new Date().getUTCFullYear();
            const baseTimeRef = Date.UTC(yearRef, 0, 1, 0, 0, 0);
            const dailyStats = new Map<string, { max: number; min: number }>();

            const numComps = harmonicResults.length;
            const wArr = new Float64Array(numComps);
            const ampArr = new Float64Array(numComps);
            const v0MinusPhaseRad = new Float64Array(numComps);
            const compNames: string[] = new Array(numComps);
            const DEG2RAD = Math.PI / 180;
            for (let k = 0; k < numComps; k++) {
                const res = harmonicResults[k];
                wArr[k] = 2 * Math.PI * res.freq;
                ampArr[k] = res.amp;
                v0MinusPhaseRad[k] = (res.v0 - res.phase) * DEG2RAD;
                compNames[k] = res.comp;
            }
            const nodalByYear = new Map<number, { f: Float64Array; uRad: Float64Array }>();
            const slopeToUse = useTrendInPrediction
                ? (linearTrend?.ssaTrend?.slope || linearTrend?.robustStlTrend?.slope || linearTrend?.slope || 0)
                : 0;

            for (let s = 0; s <= steps; s++) {
                const dMs = startMs + s * stepMs;
                const d = new Date(dMs);
                const yr = d.getUTCFullYear();
                let yrNodal = nodalByYear.get(yr);
                if (!yrNodal) {
                    const astroPred = getAstroArgs(yr);
                    const fArr = new Float64Array(numComps);
                    const uRadArr = new Float64Array(numComps);
                    for (let k = 0; k < numComps; k++) {
                        const n = getNodalCorrections(astroPred, compNames[k]);
                        fArr[k] = n.f;
                        uRadArr[k] = n.u * DEG2RAD;
                    }
                    yrNodal = { f: fArr, uRad: uRadArr };
                    nodalByYear.set(yr, yrNodal);
                }

                const tRef = (dMs - baseTimeRef) / 3600000;
                let val = z0;
                const fArr = yrNodal.f;
                const uRadArr = yrNodal.uRad;
                for (let k = 0; k < numComps; k++) {
                    val += ampArr[k] * fArr[k] * Math.cos(wArr[k] * tRef + v0MinusPhaseRad[k] + uRadArr[k]);
                }
                if (slopeToUse !== 0) {
                    val += slopeToUse * ((dMs - t0) / 3600000);
                }

                const dayKey = formatUTC(d, 'yyyyMMdd');
                let st = dailyStats.get(dayKey);
                if (!st) {
                    st = { max: val, min: val };
                    dailyStats.set(dayKey, st);
                } else {
                    if (val > st.max) st.max = val;
                    if (val < st.min) st.min = val;
                }

                predData[s] = {
                    time: formatUTC(d, 'ddMMyy'),
                    fullTime: formatUTC(d, 'dd/MM/yyyy HH:mm:ss') + ' UTC',
                    value: Math.round(val * 1000) / 1000,
                    timestamp: d,
                    timeMs: dMs,
                    dayKey: dayKey
                };
            }

            // Assign daily extremes
            for (let s = 0; s < predData.length; s++) {
                const p = predData[s];
                const st = dailyStats.get(p.dayKey)!;
                p.dayMax = st.max;
                p.dayMin = st.min;
            }

            setLoadingProgress(100);
            setPredictions(predData);
            setPredictionViewState(prev => ({
              ...prev,
              zoomDomain: null,
              yZoomDomain: null,
              zoomHistory: [],
              vZoom: 1
            }));
        } catch (err) {
            console.error("Prediction failed:", err instanceof Error ? err.message : String(err));
        } finally {
            setIsLoading(false);
        }
    }, 16);
  };

  const exportPredictions = (formatType: 'csv' | 'txt') => {
    if (!predictions.length) return;
    
    // Build Fast UTC Formatter for predictions
    const formatTimestamp = (date: Date) => {
        return formatType === 'csv'
            ? formatUTC(date, 'yyyy-MM-dd HH:mm:ss')
            : formatUTC(date, 'dd/MM/yyyy HH:mm:ss');
    };

    const CHUNK_LINES = 4000;
    const chunks: BlobPart[] = [];
    let lineBuf: string[] = [];

    if (formatType === 'csv') {
      lineBuf.push("Timestamp,Predicted Height (cm)");
      for (let i = 0; i < predictions.length; i++) {
        const p = predictions[i];
        const valCm = Math.round(Number(p.value) * 100);
        lineBuf.push(`${formatTimestamp(p.timestamp)},${valCm}`);
        if (lineBuf.length >= CHUNK_LINES) {
          chunks.push(lineBuf.join('\n') + '\n');
          lineBuf = [];
        }
      }
      if (lineBuf.length > 0) chunks.push(lineBuf.join('\n'));
    } else {
      const activeStation = stationNameRef.current || chartTitle;
      lineBuf.push(`Station: ${activeStation} (Prediction)`);
      if (stationLatRef.current || stationLonRef.current) {
          lineBuf.push(`Latitude: ${stationLatRef.current || '-'}`);
          lineBuf.push(`Longitude: ${stationLonRef.current || '-'}`);
      }
      lineBuf.push(`Type: WATERLEVEL`);
      lineBuf.push(`Datum: MSL`);
      lineBuf.push(`Reference: ${isNaN(z0) ? '0.000' : z0.toFixed(3)}`);
      lineBuf.push(`Date Format: DD.MM.YYYY hh:mm:ss`);
      lineBuf.push(`Data Start`);

      for (let i = 0; i < predictions.length; i++) {
          const p = predictions[i];
          const num = Number(p.value);
          const valStr = (typeof num !== 'number' || isNaN(num) || num === 999 || num === -999) ? '999' : Math.round(num * 100).toString();
          lineBuf.push(`${formatTimestamp(p.timestamp)}\t${valStr}`);
          if (lineBuf.length >= CHUNK_LINES) {
              chunks.push(lineBuf.join('\r\n') + '\r\n');
              lineBuf = [];
          }
      }
      if (lineBuf.length > 0) chunks.push(lineBuf.join('\r\n'));
    }
    const blob = new Blob(chunks, { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const cleanTitle = (chartTitle || 'Chart').trim().replace(/[/\\?%*:|"<> ]/g, '-');
    link.download = `BIG-Tidal-Prediction-${cleanTitle}-${predStartDate}-${predEndDate}.${formatType}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportSelections, setExportSelections] = useState<Record<string, boolean>>({});
  const [exportIntervalMode, setExportIntervalMode] = useState<'1_minute' | 'hourly_sampling' | 'hourly_average'>('1_minute');
  const [withHydrasHeader, setWithHydrasHeader] = useState(true);
  const [exportHydrasStart, setExportHydrasStart] = useState<string>('');
  const [exportHydrasEnd, setExportHydrasEnd] = useState<string>('');
  const [hydrasNanMode, setHydrasNanMode] = useState<'empty' | 'default' | 'nan_text' | 'custom'>('empty');
  const [hydrasNanCustomVal, setHydrasNanCustomVal] = useState<string>('-9999');

  const formatToDatetimeLocal = (date: Date) => {
      const pad = (num: number) => num.toString().padStart(2, '0');
      return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  };

  const toggleExportSelection = (key: string) => {
      setExportSelections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const exportHYDRAS = () => {
    if (!records.length) return;
    
    const orderedAllKeys: string[] = [
        ...availableSensors,
        ...availableSensors.map(s => `${s} (Valid)`),
        ...availableSensors.map(s => `${s} (Combined)`),
        ...availableSensors.map(s => `${s} (Interpolated)`),
    ];
    const selectedKeys = orderedAllKeys.filter(k => exportSelections[k]);
    
    if (selectedKeys.length === 0) {
        alert("Pilih setidaknya satu kolom data sensor untuk diekspor.");
        return;
    }

    const isOneMinuteData = records.length > 1 && Math.abs((records[1]?.timestamp?.getTime() || 0) - (records[0]?.timestamp?.getTime() || 0)) >= 59000 && Math.abs((records[1]?.timestamp?.getTime() || 0) - (records[0]?.timestamp?.getTime() || 0)) <= 61000;
    const currentMode = isOneMinuteData ? exportIntervalMode : '1_minute';

    const startTimeMs = exportHydrasStart ? new Date(exportHydrasStart + 'Z').getTime() : -Infinity;
    const endTimeMs = exportHydrasEnd ? new Date(exportHydrasEnd + 'Z').getTime() : Infinity;

    const getRawNumericVal = (r: any, k: string) => {
        if (k.endsWith('(Valid)')) {
            const sensorName = k.replace(' (Valid)', '');
            if (sensorName === selectedSensor) return r.filtered;
            return r.allSamples?.[sensorName];
        } else if (k.endsWith('(Combined)')) {
            const sensorName = k.replace(' (Combined)', '');
            if (sensorName === selectedSensor) return r.combined;
            return r.allSamples?.[sensorName];
        } else if (k.endsWith('(Interpolated)')) {
            const sensorName = k.replace(' (Interpolated)', '');
            if (sensorName === selectedSensor) return r.interpolated;
            return r.allSamples?.[sensorName];
        }
        return r.allSamples?.[k];
    };

    const isValidNumericValue = (num: any) => {
        return typeof num === 'number' && !isNaN(num) && num !== 999 && num !== -999;
    };

    const nanValueStr = hydrasNanMode === 'nan_text'
        ? 'NaN'
        : (hydrasNanMode === 'custom' ? (hydrasNanCustomVal !== '' ? hydrasNanCustomVal : 'NaN') : '999');

    const CHUNK_LINES = 4000;
    const chunks: BlobPart[] = [];
    let lineBuf: string[] = [];

    if (withHydrasHeader) {
        const activeStation = stationNameRef.current || chartTitle;
        lineBuf.push(`Station: ${activeStation}`);
        if (stationLatRef.current || stationLonRef.current) {
            lineBuf.push(`Latitude: ${stationLatRef.current || '-'}`);
            lineBuf.push(`Longitude: ${stationLonRef.current || '-'}`);
        }
        lineBuf.push(`Type: WATERLEVEL`);
        lineBuf.push(`Datum: MSL`);
        lineBuf.push(`Reference: ${isNaN(z0) ? '0.000' : z0.toFixed(3)}`);
        lineBuf.push(`Date Format: DD.MM.YYYY hh:mm:ss`);
        lineBuf.push(`Data Start`);
    }

    const flushLineBuf = (finalFlush = false) => {
        if (lineBuf.length >= CHUNK_LINES || (finalFlush && lineBuf.length > 0)) {
            chunks.push(lineBuf.join('\r\n') + (finalFlush ? '' : '\r\n'));
            lineBuf = [];
        }
    };

    if (currentMode === 'hourly_average') {
        const sensorNames = availableSensors;
        const numSensors = sensorNames.length;
        const grouped = new Map<number, {
            fSum: number; fCnt: number;
            cSum: number; cCnt: number;
            iSum: number; iCnt: number;
            sSums: Float64Array; sCnts: Int32Array;
        }>();

        for (let ri = 0; ri < records.length; ri++) {
            const r = records[ri];
            const tMs = r.timestamp.getTime();
            if (tMs < startTimeMs || tMs > endTimeMs) continue;
            const hrKey = Math.floor(tMs / 3600000) * 3600000;
            let agg = grouped.get(hrKey);
            if (!agg) {
                agg = {
                    fSum: 0, fCnt: 0,
                    cSum: 0, cCnt: 0,
                    iSum: 0, iCnt: 0,
                    sSums: new Float64Array(numSensors),
                    sCnts: new Int32Array(numSensors)
                };
                grouped.set(hrKey, agg);
            }
            if (typeof r.filtered === 'number' && !isNaN(r.filtered)) { agg.fSum += r.filtered; agg.fCnt++; }
            if (typeof r.combined === 'number' && !isNaN(r.combined)) { agg.cSum += r.combined; agg.cCnt++; }
            if (typeof r.interpolated === 'number' && !isNaN(r.interpolated)) { agg.iSum += r.interpolated; agg.iCnt++; }
            if (r.allSamples) {
                for (let si = 0; si < numSensors; si++) {
                    const sv = r.allSamples[sensorNames[si]];
                    if (typeof sv === 'number' && !isNaN(sv)) {
                        agg.sSums[si] += sv;
                        agg.sCnts[si]++;
                    }
                }
            }
        }

        const keyMap = selectedKeys.map((k) => {
            if (k.endsWith(' (Valid)')) {
                const sn = k.replace(' (Valid)', '');
                return { type: sn === selectedSensor ? 'filtered' : 'sample', sIdx: sensorNames.indexOf(sn) };
            } else if (k.endsWith(' (Combined)')) {
                const sn = k.replace(' (Combined)', '');
                return { type: sn === selectedSensor ? 'combined' : 'sample', sIdx: sensorNames.indexOf(sn) };
            } else if (k.endsWith(' (Interpolated)')) {
                const sn = k.replace(' (Interpolated)', '');
                return { type: sn === selectedSensor ? 'interpolated' : 'sample', sIdx: sensorNames.indexOf(sn) };
            }
            return { type: 'sample', sIdx: sensorNames.indexOf(k) };
        });

        grouped.forEach((agg, ts) => {
            let hasAnyValid = false;
            const vals = new Array<string>(keyMap.length);
            for (let ki = 0; ki < keyMap.length; ki++) {
                const km = keyMap[ki];
                let num = NaN;
                if (km.type === 'filtered') num = agg.fCnt > 0 ? agg.fSum / agg.fCnt : NaN;
                else if (km.type === 'combined') num = agg.cCnt > 0 ? agg.cSum / agg.cCnt : NaN;
                else if (km.type === 'interpolated') num = agg.iCnt > 0 ? agg.iSum / agg.iCnt : NaN;
                else if (km.sIdx >= 0) num = agg.sCnts[km.sIdx] > 0 ? agg.sSums[km.sIdx] / agg.sCnts[km.sIdx] : NaN;

                if (isValidNumericValue(num)) {
                    hasAnyValid = true;
                    vals[ki] = Math.round(num * 100).toString();
                } else {
                    vals[ki] = nanValueStr;
                }
            }
            if (hydrasNanMode === 'empty' && !hasAnyValid) return;
            lineBuf.push(`${formatUTC(new Date(ts), 'dd/MM/yyyy HH:mm:ss')}\t${vals.join('\t')}`);
            flushLineBuf(false);
        });
    } else {
        for (let ri = 0; ri < records.length; ri++) {
            const r = records[ri];
            const tMs = r.timestamp.getTime();
            if (tMs < startTimeMs || tMs > endTimeMs) continue;
            if (currentMode === 'hourly_sampling' && (r.timestamp.getUTCMinutes() !== 0 || r.timestamp.getUTCSeconds() !== 0)) continue;

            let hasAnyValid = false;
            const vals = new Array<string>(selectedKeys.length);
            for (let ki = 0; ki < selectedKeys.length; ki++) {
                const num = getRawNumericVal(r, selectedKeys[ki]);
                if (isValidNumericValue(num)) {
                    hasAnyValid = true;
                    vals[ki] = Math.round(num * 100).toString();
                } else {
                    vals[ki] = nanValueStr;
                }
            }
            if (hydrasNanMode === 'empty' && !hasAnyValid) continue;
            lineBuf.push(`${formatUTC(r.timestamp, 'dd/MM/yyyy HH:mm:ss')}\t${vals.join('\t')}`);
            flushLineBuf(false);
        }
    }
    flushLineBuf(true);

    const blob = new Blob(chunks, { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Export_HYDRAS_${fileName.replace('.csv', '').replace('.txt', '')}.txt`; // Maintain uploaded format
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setShowExportModal(false);
  };

  const exportLogTxt = () => {
    let grossErrors = 0;
    const sensorKey = selectedSensor || availableSensors[0] || '';
    for (let i = 0; i < rawData.length; i++) {
      const row = rawData[i];
      const valStr = row && row[sensorKey] != null ? String(row[sensorKey]).trim() : "";
      const valRaw = parseFloat(valStr.replace(',', '.'));
      if (isNaN(valRaw) || valRaw === 999 || valRaw === -999 || valRaw < -200 || valRaw > 900) {
        grossErrors++;
      }
    }

    const isCurrentCm = sensorKey.toLowerCase().includes('(cm)');

    let logContent = "=========================================================\n";
    logContent += "       BIG TIDAL ANALYSIS - DATA MANIPULATION LOG        \n";
    logContent += "=========================================================\n\n";
    logContent += `Waktu Ekspor      : ${formatUTC(new Date(), 'yyyy-MM-dd HH:mm:ss')} (UTC)\n`;
    logContent += `Nama File Asli    : ${fileName || 'Tidak ada file'}\n`;
    logContent += `Sensor Dipilih    : ${sensorKey || 'Otomatis'} ${isCurrentCm ? '(dikonversi dari cm ke m)' : '(m)'}\n\n`;
    logContent += "---------------------------------------------------------\n";
    logContent += "LANGKAH MANIPULASI (PARAMETER YANG DIGUNAKAN):\n";
    logContent += "---------------------------------------------------------\n";
    logContent += `1. Value Offset     : ${verticalOffset} m\n`;
    
    const offsetMods = modifiers.filter(m => m.offset !== 0);
    const scaleMods = modifiers.filter(m => m.scale !== 1);
    
    logContent += `2. Local Offset     : ${offsetMods.length} koreksi\n`;
    offsetMods.forEach((m, i) => {
      logContent += `   - Offset [${i+1}]: ${m.offset} m pada sensor target [${m.sensor}] (${formatUTC(new Date(m.startMs), 'yyyy-MM-dd HH:mm')} sd ${formatUTC(new Date(m.endMs), 'yyyy-MM-dd HH:mm')} UTC)\n`;
    });

    logContent += `3. Scaling Factor   : ${scaleMods.length} koreksi\n`;
    scaleMods.forEach((m, i) => {
      logContent += `   - Scaling [${i+1}]: multiplier x${m.scale.toFixed(4)} (Referensi: [${m.referenceSensor || 'TBA'}] -> Target: [${m.sensor}]) (${formatUTC(new Date(m.startMs), 'yyyy-MM-dd HH:mm')} sd ${formatUTC(new Date(m.endMs), 'yyyy-MM-dd HH:mm')} UTC)\n`;
    });

    logContent += `4. Time Offset      : ${timeOffset} jam\n`;
    logContent += `5. Time Resampling  : otomatis berdasarkan interval data data\n`;
    logContent += `6. Deteksi Outlier  : ${useZScoreOutlier ? `Z-Score (${zThreshold}σ)` : 'Z-Score (Off)'} | ${useManualOutlier ? `Manual Range [${manualMin === "" ? "none" : manualMin}, ${manualMax === "" ? "none" : manualMax}]` : 'Manual Range (Off)'}\n`;
    logContent += `7. Set Konstanta    : ${constituentSet}\n`;
    logContent += `8. De-Tiding Trend  : ${isDeTiding ? 'Aktif' : 'Tidak Aktif'}\n`;
    logContent += `9. Smoothing Filter : ${filterType} (Window: ${filterType === 'ma' ? filterWindow : filterType === 'median' ? medianWindow : 'N/A'})\n`;
    logContent += `10. Combine Sensors  : ${combinationSettings.enabled ? 'Aktif' : 'Tidak Aktif'}\n`;
    if (combinationSettings.enabled) {
        logContent += `    - Sensor Referensi: ${combinationSettings.referenceSensor}\n`;
        logContent += `    - Sensor Sumber   : ${combinationSettings.sourceSensors.join(', ')}\n`;
    }
    logContent += `11. Interpolasi Gaps: ${interpolationSettings.enabled ? 'Aktif' : 'Tidak Aktif'} (Maks Gap: ${interpolationSettings.maxGapMinutes} menit)\n\n`;
    
    let outlierCount = 0;
    for (let i = 0; i < records.length; i++) {
      if (records[i].isOutlier) outlierCount++;
    }
    const validCount = records.length - outlierCount;

    logContent += "---------------------------------------------------------\n";
    logContent += "STATISTIK DATA:\n";
    logContent += "---------------------------------------------------------\n";
    logContent += `Total Records Awal (Baris)       : ${rawData.length}\n`;
    logContent += `Total Records Akhir (Resampled)  : ${records.length}\n`;
    logContent += `Data Gross Error (Invalid/NaN)   : ${grossErrors}\n`;
    logContent += `Data Terdeteksi Outlier          : ${outlierCount}\n`;
    logContent += `Total Data Valid (Analyzed Data) : ${validCount}\n`;
    if (records.length > 0) {
        logContent += `Periode Data                     : ${formatUTC(records[0].timestamp, 'yyyy-MM-dd HH:mm:ss')} sd ${formatUTC(records[records.length - 1].timestamp, 'yyyy-MM-dd HH:mm:ss')} (UTC)\n`;
    }
    logContent += `Status Peringatan                : ${dataLengthWarning ? dataLengthWarning : 'Aman (Durasi mencukupi)'}\n`;
    logContent += "=========================================================\n";

    const blob = new Blob([logContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Tidal_Analysis_Log_${formatUTC(new Date(), 'yyyyMMdd_HHmm')}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadUserGuide = () => {
    const content = `# BIG Tidal Analysis - Scientific User Guide

## Pengantar
Aplikasi BIG Tidal Analysis dirancang untuk memproses, menganalisis, dan memodelkan data pasut (pasang surut) laut. Algoritma yang diimplementasikan dalam aplikasi ini didasarkan pada fondasi matematika dan statistik yang kuat yang berstandar internasional. Dokumen ini menjelaskan kerangka teori ilmiah dari setiap fitur pengolahan data.

---

## 1. Outlier Detection (Deteksi Data Ekstrem)
Aplikasi ini menggunakan metode Z-Score dan Manual Range untuk membuang anomali atau *spike* dalam observasi data pasut.

### a. Z-Score (Standard Score)
Algoritma Z-Score mengukur seberapa jauh suatu data tunggal menyimpang dari nilai rata-rata sampelnya, diekspresikan dalam satuan standar deviasi.
- **Teori:** Jika data berdistribusi normal, 99.7% dari data akan berada dalam rentang Z-Score antara -3 hingga 3 (aturan empiris 68-95-99.7).
- **Implementasi:** Aplikasi menghitung *Mean* (Rata-rata) dan *Standard Deviation* dari keseluruhan deret waktu. Data yang memiliki nilai absolut Z-Score $|Z| > Threshold$ (default 3.0) diidentifikasi sebagai outlier. Algoritma ini bersifat iteratif hingga batas maksimum eliminasi (15% dari total observasi) untuk mencegah hilangnya data pasut aktual seperti saat terjadi badai (*storm surge*).

### b. Manual Range Filter
Terkadang malfungsi sensor menghasilkan lonjakan data (misal: -999 atau +9999). Filter ini bekerja dari segi fisik ambang batas (*physical thresholds*), yang secara deterministik memotong data observasi:
$Data\_Valid = \\{ x \\in X \\mid Min \\leq x \\leq Max \\}$

---

## 2. Low Pass Filter (Smoothing Data)
Karena data sering kali mengandung noise instrumental berfrekuensi tinggi atau efek gelombang angin pendek, data di-smoothing.

### a. Moving Average (Rata-rata Bergerak)
Filter konvolusi *low-pass* linear yang meratakan data dengan mengambil nilai rata-rata dalam rentang selang waktu *window* tertentu.
- **Teori:** Meratakan deret waktu dengan mengurangi varian acak. Pada data oseanografi, *window* yang umum digunakan terpusat (*centered moving average*) agar tidak terjadi pergeseran fase (phase shift) dalam gelombang. 
- **Persamaan:** $\\hat{x}_t = \\frac{1}{2k+1} \\sum_{i=-k}^{k} x_{t+i}$
  (Di mana window size = $2k+1$)

### b. Median Filter
Filter non-linear yang sangat efektif untuk membuang noise *salt-and-pepper* atau paku-paku durasi pendek tanpa menghaluskan atau mendistorsi bentuk asli puncak dan lembah dari gelombang pasut (yang sangat rentan rusak oleh rata-rata bergerak).

---

## 3. Harmonic Analysis (Analisis Kuadrat Terkecil / Least Squares Method)
Metode ini digunakan untuk mengekstraksi parameter konstanta harmonik pasut yang memengaruhi elevasi muka air berdasarkan periode astronomis (bulan dan matahari).

### Teori Analisis Harmonik
Ketinggian muka laut setiap saat $h(t)$ dipresentasikan sebagai kombinasi deret harmonik (Fourier):
$h(t) = Z_0 + \\sum_{i=1}^{N} A_i \\cos(\\omega_i t - \\Phi_i)$
- $Z_0$ = Mean Sea Level (MSL) jangka panjang (atau *vertical offset* pada stasiun tersebut).
- $A_i$ = Amplitudo (besaran efek gravitasi / gaya pembangkit pasut konstituen ke-i).
- $\\omega_i$ = Frekuensi angular/sudut dari konstituen ke-i yang dihitung matematis dari lintasan bulan dan matahari (konstan).
- $\\Phi_i$ = Fase (kelambatan sudut waktu, *Phase Lag*).

### Resolusi Matriks Least Squares OLS (Ordinary Least Squares)
Aplikasi ini melinierisasi persamaan di atas lewat identitas trigonometri. Algoritma ini menggunakan regresi kuadrat terkecil multivariabel, secara analitik dipecahkan dengan Dekomposisi Cholesky (Cholesky Decomposition) untuk kestabilan numerik tertinggi. Variabel matriks disusun sebagai konstanta $\\cos(\\omega_i t)$ dan $\\sin(\\omega_i t)$ dari tiap konstituen (M2, S2, K1, O1, dsb).

---

## 4. De-Tiding & Sea Level Trend (Analisis Tren Kenaikan Muka Air Laut)
Untuk melihat sinyal dari perubahan iklim, efek gelombang osilatif pasut astronomi harus dibuang (De-tiding).

### a. Linear Regression
Kecocokan *Best Fit Line* dari data ter-dekontruksi. Digunakan persamaan regresi linear $y_t = a + b \\cdot t$, di mana *slope* $b$ adalah rata-rata kecepatan Sea Level Rise (misal milimeter/tahun).

### b. STL Decomposition (Seasonal and Trend decomposition using Loess)
Pendekatan non-parametrik yang memisahkan deret waktu ke dalam tiga komponen:
$Y_t = T_t + S_t + R_t$ (Trend + Seasonality + Remainder)
Aplikasi ini mengekstraksi komponen Tren ($T_t$) dari data harian yang telah diproses (*Daily Averaging*). Trend jangka panjang ini tidak bergantung pada regresi yang linear sempurna, namun menangkap variasi dekadal dari kenaikan air laut secara dinamis dengan regresi polinomial lokal berseri.

---

## 5. Chart Datums & Range (Elevasi Referensi Peta)
Setelah analisis didapatkan, algoritma mensintesis datum elevasi untuk kebutuhan hidrografik.
- **HAT / LAT (Highest / Lowest Astronomical Tide):** Nilai elevasi pasang tertinggi dan surut terendah astronomis yang diperoleh dengan mensimulasikan deret waktu prediksi pasang surut selama 18,6 tahun (siklus nodal pergerakan bidang orbit Bulan 18.613 tahun) dengan epok acuan 00:00:00 UTC pada tanggal 1 Januari pada tahun data yang diinput pengguna, berdasarkan konstituen harmonik hasil analisis.
- **MHWS / MLWS (Mean High / Low Water Springs):** Rata-rata pasang dan surut tertinggi pada saat pasang purnama (Springs). Menggunakan **Metode Standar GeoTide / Admiralty (IHO)**: $\text{MHWS} = Z_0 + (M_2 + S_2)$ dan $\text{MLWS} = Z_0 - (M_2 + S_2)$. Menghasilkan nilai elevasi presisi tinggi yang konsisten dan selaras persis dengan perangkat lunak GeoTide.
- **MSL (Mean Sea Level):** Rata-rata Muka Air Laut, didapatkan secara iteratif ekuivalen dengan konstanta $Z_0$ di Least Squares Fitting.

---
Dokumen dan pemodelan ini dirancang mengikuti pedoman IHO (International Hydrographic Organization) serta publikasi resmi rujukan oseanografi dari BIG.`;

    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Tidal_Analysis_Scientific_User_Guide.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportReport = (formatType: 'csv' | 'txt') => {
    if (!records.length) return;

    if (formatType === 'csv') {
      const CHUNK_LINES = 4000;
      const chunks: BlobPart[] = [];
      let lineBuf: string[] = [`Timestamp,${selectedSensor || 'Sensor Data'} (m),${selectedSensor || 'Sensor'} Filtered (m),Is Outlier`];
      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        lineBuf.push(`${formatUTC(r.timestamp, 'yyyy-MM-dd HH:mm:ss')},${r.raw},${r.filtered},${r.isOutlier}`);
        if (lineBuf.length >= CHUNK_LINES) {
          chunks.push(lineBuf.join('\n') + '\n');
          lineBuf = [];
        }
      }
      if (lineBuf.length > 0) chunks.push(lineBuf.join('\n'));
      const blob = new Blob(chunks, { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tide_report_${fileName.split('.')[0]}.${formatType}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }

    let content = "";
    {
      // Use Stats from State
      const me = meVal !== null ? meVal : 0;
      const mae = maeVal !== null ? maeVal : 0;
      const rmse = rmseVal !== null ? rmseVal : 0;

      content = `Tide Analysis Report\t${fileName}\n`;
      const sName = stationNameRef.current || chartTitle;
      const sLat = stationLatRef.current;
      const sLon = stationLonRef.current;
      if (sName || sLat || sLon) {
          content += `Station Name\t${sName || '-'}\n`;
          content += `Latitude\t${sLat ? Number(sLat).toFixed(6) : '-'}\n`;
          content += `Longitude\t${sLon ? Number(sLon).toFixed(6) : '-'}\n`;
      }
      if (records.length > 0) {
          const tStart = records[0].timestamp;
          const tEnd = records[records.length - 1].timestamp;
          const durationDays = (tEnd.getTime() - tStart.getTime()) / (1000 * 60 * 60 * 24);
          content += `Data Start\t${formatUTC(tStart, 'MM/dd/yyyy')}\n`;
          content += `Data End\t${formatUTC(tEnd, 'MM/dd/yyyy')}\n`;
          content += `Data Duration\t${durationDays.toFixed(2)} days\n`;
      }
      content += `Generated\t${formatUTC(new Date(), 'MM/dd/yyyy')}\n\n`;

      content += `--- CHART DATUMS & TIDAL RANGES ---\n`;
      content += `Parameter\tValue\tUnit\n`;
      content += `MSL (Mean Sea Level)\t${z0.toFixed(3)}\tm\n`;
      if (datums) {
          const am2 = harmonicResults.find(r => r.comp === 'M2')?.amp || 0;
          const as2 = harmonicResults.find(r => r.comp === 'S2')?.amp || 0;
          const ak1 = harmonicResults.find(r => r.comp === 'K1')?.amp || 0;
          const ao1 = harmonicResults.find(r => r.comp === 'O1')?.amp || 0;
          let tidalType = "Unknown";
          const d = am2 + as2;
          if (d !== 0) {
              const f = (ak1 + ao1) / d;
              if (f <= 0.25) {
                  tidalType = "Semi-diurnal (Pasang Surut Ganda)";
              } else if (f <= 1.5) {
                  tidalType = "Mixed, mainly semi-diurnal (Campuran Condong Ganda)";
              } else if (f <= 3.0) {
                  tidalType = "Mixed, mainly diurnal (Campuran Condong Tunggal)";
              } else {
                  tidalType = "Diurnal (Pasang Surut Tunggal)";
              }
          }

          const meanSpringTide = datums.mhws - datums.mlws;
          const meanNeapTide = 2 * Math.abs(am2 - as2);

          const maxAstroRange = datums.hat - datums.lat;

          content += `HAT (Highest Astronomical Tide)\t${datums.hat.toFixed(3)}\tm\n`;
          content += `MHWS (Mean High Water Springs)\t${datums.mhws.toFixed(3)}\tm\n`;
          content += `MLWS (Mean Low Water Springs)\t${datums.mlws.toFixed(3)}\tm\n`;
          content += `LAT (Lowest Astronomical Tide)\t${datums.lat.toFixed(3)}\tm\n`;
          content += `Mean Spring Tide\t${meanSpringTide.toFixed(3)}\tm\n`;
          content += `Mean Neap Tide\t${meanNeapTide.toFixed(3)}\tm\n`;
          content += `Maximum Astronomical Tidal Range\t${maxAstroRange.toFixed(3)}\tm\n`;
          content += `Tidal Type (Formzahl)\t${tidalType}\t-\n`;
      }

      if (linearTrend) {
          content += `\n--- SEA LEVEL TREND ---\n`;
          content += `Method\tRate\tMoE (95% CI)\tUnit\n`;
          if (linearTrend.stlTrend) {
              content += `STL Decomposition\t${linearTrend.stlTrend.rateYear.toFixed(5)}\t${(linearTrend.stlTrend.marginOfError || 0).toFixed(5)}\tm/year\n`;
          }
          if (linearTrend.robustStlTrend) {
              content += `Robust STL\t${linearTrend.robustStlTrend.rateYear.toFixed(5)}\t${(linearTrend.robustStlTrend.marginOfError || 0).toFixed(5)}\tm/year\n`;
          }
          if (linearTrend.ssaTrend) {
              content += `Iterative SSA\t${linearTrend.ssaTrend.rateYear.toFixed(5)}\t${(linearTrend.ssaTrend.marginOfError || 0).toFixed(5)}\tm/year\n`;
          }
          content += `Linear Regression\t${linearTrend.rateYear.toFixed(5)}\t${(linearTrend.marginOfError || 0).toFixed(5)}\tm/year\n`;
      }

      content += `\n--- MODEL ACCURACIES (Harmonic vs Analyzed) ---\n`;
      content += `Parameter\tValue\tUnit\n`;
      content += `RMSE (Root Mean Square Error)\t${rmse.toFixed(4)}\tm\n`;
      content += `MAE (Mean Absolute Error)\t${mae.toFixed(4)}\tm\n`;
      content += `ME (Mean Error)\t${me.toFixed(4)}\tm\n\n`;

      content += `--- HARMONIC CONSTITUENTS ---\n`;
      content += `Comp\tAmp (m)\tPhase (deg)\tDesc\n`;
      [...harmonicResults].sort((a: any, b: any) => b.amp - a.amp).forEach(r => {
        content += `${r.comp}\t${r.amp.toFixed(3)}\t${r.phase.toFixed(3)}\t${r.desc}\n`;
      });
    }

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tide_report_${fileName.split('.')[0]}.${formatType}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex h-screen w-full bg-[#f1f5f9] font-sans antialiased overflow-hidden">
      {/* Sidebar */}
      <aside className={cn("bg-white border-r border-[#e2e8f0] flex flex-col pt-6 pb-6 shrink-0 shadow-sm z-20 relative transition-all duration-300", isSidebarOpen ? "w-64 px-6" : "w-16 px-2 items-center")}>
        <div className="flex items-center justify-between mb-10 w-full px-1">
          {isSidebarOpen && (
            <button 
              onClick={() => setActiveTab('readme')}
              className="flex items-center gap-2 font-extrabold text-xl text-[#0284c7] hover:opacity-80 transition-opacity text-left"
              title="Baca Petunjuk Penggunaan"
            >
              <span className="text-2xl">🌊</span>
              <span>Tide Tools</span>
            </button>
          )}
          {!isSidebarOpen && (
             <span className="text-2xl mb-4" title="Tide Tools">🌊</span>
          )}
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1 rounded-md hover:bg-slate-100 text-slate-500 absolute right-1 top-6">
            {isSidebarOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
        </div>
        
        <nav className="flex-1 space-y-1 w-full">
          {['dashboard', 'connect', 'validate', 'harmonic', 'predictions', 'tsunami', 'summarize', 'utilities', 'about'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              title={!isSidebarOpen ? tab : ''}
              className={cn(
                "w-full flex items-center rounded-lg text-sm font-medium transition-colors cursor-pointer",
                activeTab === tab 
                  ? "bg-[#eff6ff] text-[#0284c7]" 
                  : "text-[#64748b] hover:bg-slate-50",
                isSidebarOpen ? "gap-3 px-3 py-2.5" : "justify-center p-2 mb-1"
              )}
            >
              {tab === 'dashboard' && <LayoutDashboard size={18} />}
              {tab === 'connect' && <Database size={18} />}
              {tab === 'validate' && <Search size={18} />}
              {tab === 'harmonic' && <Piano size={18} />}
              {tab === 'predictions' && <TrendingUp size={18} />}
              {tab === 'tsunami' && <Waves size={18} />}
              {tab === 'summarize' && <MapIcon size={18} />}
              {tab === 'utilities' && <Wrench size={18} />}
              {tab === 'about' && <Info size={18} />}
              {isSidebarOpen && <span className="capitalize">{tab === 'tsunami' ? 'Tsunami Analysis' : tab}</span>}
            </button>
          ))}
        </nav>

        <div className="mt-auto space-y-4 w-full">
          {isSidebarOpen && (
            <div className="space-y-1.5 pt-4 border-t border-slate-100 relative">
              <div className="flex items-center justify-between px-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest font-display">Custom Chart Title</label>
                {(stationLat || stationLon || stationLatRef.current || stationLonRef.current) && (
                  <span className="text-[9px] font-bold text-sky-600 bg-sky-50 border border-sky-100 px-1.5 py-0.5 rounded-full" title={`Latitude: ${stationLat || stationLatRef.current || '-'}, Longitude: ${stationLon || stationLonRef.current || '-'}`}>
                    📍 Stasiun Terisi
                  </span>
                )}
              </div>

              <div className="relative">
                <input 
                  type="text" 
                  value={chartTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setChartTitle(val);
                    stationNameRef.current = val;
                    stationIdRef.current = "";
                    setStationId("");
                    setShowTitleSuggestions(true);
                    setSelectedTitleSuggestionIndex(-1);
                  }}
                  onFocus={() => {
                    if (chartTitle.trim().length >= 1) {
                      setShowTitleSuggestions(true);
                    }
                  }}
                  onBlur={() => {
                    setTimeout(() => setShowTitleSuggestions(false), 250);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      if (!showTitleSuggestions && titleSuggestions.length > 0) {
                        setShowTitleSuggestions(true);
                        return;
                      }
                      e.preventDefault();
                      setSelectedTitleSuggestionIndex(prev => Math.min(prev + 1, titleSuggestions.length - 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSelectedTitleSuggestionIndex(prev => Math.max(prev - 1, -1));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      if (titleSuggestions.length > 0) {
                        const targetStation = (selectedTitleSuggestionIndex >= 0 && titleSuggestions[selectedTitleSuggestionIndex])
                          ? titleSuggestions[selectedTitleSuggestionIndex]
                          : titleSuggestions[0];
                        handleSelectStation(targetStation);
                      } else {
                        const found = findStationByNameOrId(chartTitle);
                        if (found) {
                          handleSelectStation(found);
                        } else {
                          setShowTitleSuggestions(false);
                        }
                      }
                    } else if (e.key === 'Escape') {
                      setShowTitleSuggestions(false);
                    }
                  }}
                  placeholder="Ketik nama stasiun pasut..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100 placeholder:text-slate-400 mb-1"
                />

                {/* Autocomplete Dropdown List */}
                {showTitleSuggestions && chartTitle.trim().length >= 1 && titleSuggestions.length > 0 && (
                  <div className="absolute left-0 bottom-full mb-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden z-50 max-h-60 overflow-y-auto">
                    <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 flex items-center justify-between">
                      <span>Saran Stasiun Pasut ({titleSuggestions.length})</span>
                      <span className="text-[9px] text-sky-600 font-bold">Tekan Enter ↵</span>
                    </div>
                    <div className="p-1 space-y-0.5">
                      {titleSuggestions.map((st, idx) => {
                        const isSelected = idx === selectedTitleSuggestionIndex || (selectedTitleSuggestionIndex === -1 && idx === 0);
                        return (
                          <div
                            key={st.id + '-' + idx}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectStation(st);
                            }}
                            onMouseEnter={() => setSelectedTitleSuggestionIndex(idx)}
                            className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors text-left flex flex-col gap-0.5 ${
                              isSelected ? 'bg-sky-50 text-sky-900 border border-sky-100' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-xs truncate">{st.name}</span>
                              {st.isFromStationList ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                                  stationlist
                                </span>
                              ) : (
                                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                                  {st.id}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span className="truncate max-w-[110px]">{st.region}</span>
                              <span className="font-mono text-[9px] text-slate-500">
                                {st.lat.toFixed(4)}°, {st.lon.toFixed(4)}°
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Station Coordinates Indicator */}
              {(stationLat || stationLon || stationLatRef.current || stationLonRef.current) && (
                <div className="px-2 py-1.5 bg-slate-50 border border-slate-200/70 rounded-lg text-[10px] flex items-center justify-between text-slate-600 mb-1">
                  <div className="flex items-center gap-1 font-mono text-[9px] truncate">
                    <span className="text-slate-400 font-sans">Lat:</span>
                    <span className="font-bold text-slate-700">{stationLat || stationLatRef.current || '-'}</span>
                    <span className="text-slate-400 font-sans ml-1">Lon:</span>
                    <span className="font-bold text-slate-700">{stationLon || stationLonRef.current || '-'}</span>
                  </div>
                  <button
                    onClick={() => setShowMetadataModal(true)}
                    className="text-sky-600 hover:text-sky-700 font-bold text-[9px] ml-1 shrink-0 cursor-pointer"
                    title="Edit Metadata Stasiun"
                  >
                    Edit
                  </button>
                </div>
              )}

              {/* Notification Toast when auto-filled */}
              {stationAutoFilledToast && (
                <div className="px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[10px] text-emerald-800 font-medium leading-tight mb-2 flex items-start gap-1.5 shadow-sm animate-pulse">
                  <span className="text-emerald-500 shrink-0 font-bold">✓</span>
                  <span>{stationAutoFilledToast}</span>
                </div>
              )}
            </div>
          )}

          <div className="hidden">
             <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest font-display flex items-center gap-1 cursor-pointer" title="Centang jika waktu di file data Anda merupakan waktu UTC. Menghindari shift akibat timezone lokal komputer.">
                <input 
                    type="checkbox" 
                    checked={false} 
                    onChange={(e) => {}} 
                    className="rounded text-[#0284c7] focus:ring-[#0284c7]"
                />
                Input Time is UTC
             </label>
          </div>

            {records.length > 0 && (
              <div className="flex gap-2">
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 group flex flex-col items-center justify-center gap-1 py-4 bg-[#0284c7] text-white rounded-xl hover:bg-[#0ea5e9] transition-all shadow-lg shadow-sky-100"
                >
                    <div className="flex items-center gap-2 font-bold text-sm">
                        <Upload size={14} />
                        Import Data
                    </div>
                    <span className="text-[8px] font-bold opacity-60 uppercase tracking-tighter">format file csv, txt</span>
                </button>
              </div>
            )}
            {!records.length && (
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="group w-full flex flex-col items-center justify-center gap-1 py-4 bg-[#0284c7] text-white rounded-xl hover:bg-[#0ea5e9] transition-all shadow-lg shadow-sky-100"
                >
                    <div className="flex items-center gap-2 font-bold text-sm">
                        <Upload size={14} />
                        Import Data
                    </div>
                    <span className="text-[8px] font-bold opacity-60 uppercase tracking-tighter">format file csv, txt</span>
                </button>
            )}
          <input type="file" multiple ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".csv,.txt" />
          
          <div className="flex items-center gap-3 px-3 py-2 text-[#64748b] text-[10px] font-bold uppercase tracking-wider">
            <div className={cn("w-2 h-2 rounded-full", records.length ? "bg-[#10b981]" : "bg-slate-300")}></div>
            {records.length ? `${records.length} records active` : "No Data Loaded"}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col p-4 sm:p-6 lg:p-7 gap-6 overflow-y-auto max-w-full">
        <header className="flex justify-between items-start">
          <div className="flex items-center gap-6">
            <a href="https://www.big.go.id" target="_blank" rel="noopener noreferrer" className="hover:opacity-80 transition-opacity">
              <img src="https://upload.wikimedia.org/wikipedia/commons/b/b8/Badan_Informasi_Geospasial_logo.png" alt="Logo Badan Informasi Geospasial" className="h-20 w-auto object-contain" referrerPolicy="no-referrer" />
            </a>
            <div>
              <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">BIG Tidal Analysis</h1>
              <p className="text-sm font-semibold text-sky-700 tracking-wide mt-1">
                 Created by Direktorat Sistem Referensi Geospasial BIG
              </p>
              <p className="text-sm text-[#64748b] mt-1.5">
                {fileName ? `Processing: ${fileName}` : "Silakan import file CSV dengan kolom Timestamp & Data Sensor"}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2.5">
            <button 
              onClick={downloadUserGuide}
              className="flex items-center justify-center gap-2 px-4 h-9 bg-slate-100 text-slate-700 rounded-xl text-[11px] font-black tracking-widest hover:bg-slate-200 transition-all uppercase shadow-sm"
            >
              <BookOpen size={14} strokeWidth={3} />
              User Guide
            </button>
            {records.length > 0 && (
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
                <button 
                  onClick={() => {
                      if (records.length > 0) {
                          setExportHydrasStart(formatToDatetimeLocal(records[0].timestamp));
                          setExportHydrasEnd(formatToDatetimeLocal(records[records.length - 1].timestamp));
                      }
                      setShowExportModal(true);
                  }}
                  className="flex items-center justify-center gap-2 px-4 h-11 min-w-[150px] bg-rose-600 text-white rounded-xl text-[11px] font-black tracking-widest hover:bg-rose-700 shadow-md shadow-rose-100 transition-all hover:-translate-y-0.5 active:scale-95 uppercase"
                >
                  <Download size={15} strokeWidth={3} />
                  EXPORT HYDRAS
                </button>
                <button 
                  onClick={() => exportReport('csv')}
                  className="flex items-center justify-center gap-2 px-4 h-11 min-w-[150px] bg-emerald-600 text-white rounded-xl text-[11px] font-black tracking-widest hover:bg-emerald-700 shadow-md shadow-emerald-100 transition-all hover:-translate-y-0.5 active:scale-95 uppercase"
                >
                  <FileSpreadsheet size={15} strokeWidth={3} />
                  EXPORT CSV
                </button>
                <button 
                  onClick={() => exportReport('txt')}
                  className="flex items-center justify-center gap-2 px-4 h-11 min-w-[150px] bg-slate-800 text-white rounded-xl text-[11px] font-black tracking-widest hover:bg-slate-900 shadow-md shadow-slate-200 transition-all hover:-translate-y-0.5 active:scale-95 uppercase"
                >
                  <FileText size={15} strokeWidth={3} />
                  Generate Report
                </button>
                <button 
                  onClick={exportLogTxt}
                  className="flex items-center justify-center gap-2 px-4 h-11 min-w-[150px] bg-indigo-600 text-white rounded-xl text-[11px] font-black tracking-widest hover:bg-indigo-700 shadow-md shadow-indigo-100 transition-all hover:-translate-y-0.5 active:scale-95 uppercase"
                >
                  <ClipboardList size={15} strokeWidth={3} />
                  Export Log
                </button>
              </div>
            )}
          </div>
        </header>
        
        {dataLengthWarning && (
            <div className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-r-xl shadow-sm animate-in slide-in-from-top-2">
                <div className="flex items-start">
                    <AlertCircle className="text-rose-500 mt-0.5 mr-3" size={20} />
                    <div>
                        <h3 className="text-rose-800 font-bold text-sm">Perhatian</h3>
                        <p className="text-rose-700 text-xs mt-1">{dataLengthWarning}</p>
                    </div>
                </div>
            </div>
        )}

        {!records.length && (activeTab !== 'readme' && activeTab !== 'about' && activeTab !== 'tsunami' && activeTab !== 'summarize' && activeTab !== 'connect' && activeTab !== 'utilities') && !isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-2xl border border-[#e2e8f0] p-12 text-center gap-6 shadow-sm">
            <div className="w-20 h-20 bg-sky-50 rounded-3xl flex items-center justify-center text-[#0284c7] rotate-3 hover:rotate-0 transition-transform duration-300">
              <Waves size={40} />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight">Siap Menganalisis Pasang Surut?</h2>
              <p className="text-slate-500 max-w-sm mx-auto mt-2 text-[13px] leading-relaxed">
                Import file CSV atau TXT Anda. Kami akan menangani outlier, filter, dan prediksi secara otomatis.
              </p>
            </div>
            <div className="flex flex-col items-center gap-3">
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="px-10 py-4 bg-[#0284c7] text-white rounded-2xl font-black hover:scale-105 active:scale-95 transition-all shadow-2xl shadow-sky-200 uppercase tracking-widest text-sm"
                >
                  Import Data
                </button>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">format file: csv, txt</span>
            </div>
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
            {(activeTab === 'readme' || activeTab === 'about') && (
                <div className="bg-white rounded-2xl border border-[#e2e8f0] p-8 shadow-sm">
                    <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
                        <div>
                            <h2 className="text-xl font-bold font-display text-slate-800">{activeTab === 'about' ? 'About Tide Tools' : 'Petunjuk Penggunaan'}</h2>
                            {activeTab === 'about' && (
                                <p className="text-sm text-slate-500 mt-1">Laman ini tersinkronisasi otomatis (Live Sync) dari repository Github master file.</p>
                            )}
                        </div>
                        {activeTab === 'about' && (
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-600 rounded-full text-xs font-semibold">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                Synced Live
                            </div>
                        )}
                    </div>
                    <div className="prose prose-slate max-w-none prose-headings:font-display prose-headings:font-black prose-headings:text-slate-800 prose-p:font-sans prose-p:text-slate-600 prose-p:leading-relaxed prose-li:font-sans prose-li:text-slate-600 prose-a:text-[#0284c7] prose-img:rounded-2xl prose-img:shadow-md prose-img:border prose-img:border-slate-100 prose-img:w-full prose-img:object-cover">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{readmeContent}</ReactMarkdown>
                    </div>
                </div>
            )}
            {activeTab === 'tsunami' && <TsunamiAnalysisView records={records} selectedSensor={selectedSensor} availableSensors={availableSensors} stationName={chartTitle || stationNameRef.current} stationLat={stationLat || stationLatRef.current} stationLon={stationLon || stationLonRef.current} />}
            {activeTab === 'summarize' && <SummarizeView />}
            {activeTab === 'utilities' && <UtilitiesView />}
            {activeTab === 'connect' && (
                <ConnectView 
                  onDataLoaded={(data, selectedSensorName, options) => {
                      const columns = Object.keys(data[0]).filter(k => k !== 'Timestamp' && k !== 'RecId');
                      const initialSensor = (selectedSensorName && columns.includes(selectedSensorName))
                        ? selectedSensorName
                        : (columns[0] || "");
                      const shouldExcludeGeneralOutliers = options?.excludeGeneralOutlier ?? false;
                      setExcludeGeneralOutlier(shouldExcludeGeneralOutliers);
                      setRawData(data);
                      setAvailableSensors(columns);
                      if (initialSensor) {
                          setSelectedSensor(initialSensor);
                      }
                      setVisibleSensors(columns);
                      setModifiers([]);
                      setSensorPembersihanActive({});
                      setSensorFilterActive({});
                      setIsFullAnalysisRun(false);
                      setValidCache({});

                      let initialFilterWindow = 15;
                      if (data.length > 1) {
                          const ts1 = new Date(data[0]['Timestamp'] || data[0][0]).getTime();
                          const ts2 = new Date(data[1]['Timestamp'] || data[1][0]).getTime();
                          if (!isNaN(ts1) && !isNaN(ts2)) {
                              const diffMins = Math.round(Math.abs(ts2 - ts1) / 60000);
                              if (diffMins >= 60) initialFilterWindow = 60;
                              else initialFilterWindow = 15;
                          }
                      }
                      setFilterWindow(initialFilterWindow);
                      setDashboardViewState(createDefaultDashboardViewState());
                      setPredictionViewState(createDefaultPredictionViewState());

                      runAnalysis(data, initialSensor, verticalOffset, timeOffset, [], isDeTiding, combinationSettings, interpolationSettings, false, initialFilterWindow, harmonicMethod, false, false, harmonicDataSelection, columns, shouldExcludeGeneralOutliers);
                      setActiveTab('dashboard');
                  }} 
                  onStationMetaLoaded={(name, lat, lon, stId) => {
                      if (name) {
                        stationNameRef.current = name;
                        setChartTitle(name);
                      }
                      const matched = stId ? findStationByNameOrId(stId) : (name ? findStationByNameOrId(name) : undefined);
                      const resolvedId = String(stId || matched?.StationID || matched?.id || "").trim();
                      stationIdRef.current = resolvedId;
                      setStationId(resolvedId);
                      const resolvedLat = lat || (matched?.lat !== undefined ? String(matched.lat) : "");
                      const resolvedLon = lon || (matched?.lon !== undefined ? String(matched.lon) : "");
                      stationLatRef.current = resolvedLat;
                      stationLonRef.current = resolvedLon;
                      setStationLat(resolvedLat);
                      setStationLon(resolvedLon);
                  }}
                  onConnectionChange={(_isConnected, creds) => {
                      setSessionDbCreds(creds);
                  }}
                />
            )}
            {activeTab === 'dashboard' && records.length > 0 && (
                <DashboardView 
                    records={records} 
                    z0={z0} 
                    trend={linearTrend} 
                    datums={datums} 
                    harmonicResults={harmonicResults}
                    predictions={predictions}
                    useTrendInPrediction={useTrendInPrediction}
                    title={chartTitle}
                    stationId={stationId}
                    sessionDbCreds={sessionDbCreds}
                    availableSensors={availableSensors}
                    selectedSensor={selectedSensor}
                    onNavigateToConnect={() => setActiveTab('connect')}
                    onSelectSensor={(newSensor: string) => {
                        if (!newSensor) return;
                        setSelectedSensor(newSensor);
                        setIsFullAnalysisRun(false);
                        const newIsPem = sensorPembersihanActive[newSensor] || false;
                        const newIsFil = sensorFilterActive[newSensor] || false;
                        runAnalysis(rawData, newSensor, verticalOffset, timeOffset, modifiers, isDeTiding, combinationSettings, interpolationSettings, false, undefined, harmonicMethod, newIsPem, newIsFil);
                    }}
                    onNavigateToValidate={() => setActiveTab('validate')}
                    rawData={rawData}
                    validCache={validCache}
                    runAnalysis={runAnalysis}
                    setRecords={setRecords}
                    visibleSensors={visibleSensors}
                    setVisibleSensors={setVisibleSensors}
                    modifiers={modifiers}
                    setModifiers={setModifiers}
                    verticalOffset={verticalOffset}
                    setVerticalOffset={setVerticalOffset}
                    timeOffset={timeOffset}
                    setTimeOffset={setTimeOffset}
                    isDeTiding={isDeTiding}
                    setIsDeTiding={setIsDeTiding}
                    combinationSettings={combinationSettings}
                    setCombinationSettings={setCombinationSettings}
                    setShowCombinationModal={setShowCombinationModal}
                    interpolationSettings={interpolationSettings}
                    setInterpolationSettings={setInterpolationSettings}
                    runInterpolation={runInterpolation}
                    viewState={dashboardViewState}
                    setViewState={setDashboardViewState}
                    onReset={() => {
                        setVerticalOffset(0);
                        setTimeOffset(0);
                        setModifiers([]);
                        setCombinationSettings({ enabled: false, referenceSensor: '', sourceSensors: [] });
                        setInterpolationSettings({ enabled: false, maxGapMinutes: 360 });
                        setValidCache({});
                        setIsFullAnalysisRun(false);
                        setSensorPembersihanActive({});
                        setSensorFilterActive({});
                        
                        // Still run raw analysis without any offsets to recompute raw
                        runAnalysis(rawData, selectedSensor, 0, 0, [], isDeTiding, { enabled: false, referenceSensor: '', sourceSensors: [] }, { enabled: false, maxGapMinutes: 360 }, false, undefined, harmonicMethod, false, false);
                    }}
                />
            )}
            
            {showCombinationModal && (
                <CombinationModal 
                    availableSensors={availableSensors}
                    currentSettings={combinationSettings}
                    onCancel={() => setShowCombinationModal(false)}
                    onApply={(settings: any) => {
                        setShowCombinationModal(false);
                        runCombination(settings);
                    }}
                />
            )}
            {activeTab === 'validate' && records.length > 0 && (
                <div className="flex flex-col gap-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm">
                      <div className="flex items-center gap-3.5">
                        <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl border border-sky-100/80 shadow-xs">
                          <Search size={22} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-base sm:text-lg font-black text-slate-800 tracking-tight">Panel Validasi Data (Outlier & Filter)</h2>
                            <span className="px-2 py-0.5 bg-sky-100 text-sky-700 font-black text-[10px] rounded uppercase">Sensor: {selectedSensor}</span>
                          </div>
                          <p className="text-xs text-slate-500 font-medium mt-0.5">Konfigurasi pembersihan outlier, spike data, dan filter sinyal harmonik pasang surut.</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => setActiveTab('dashboard')}
                        className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black transition-all shadow-sm hover:shadow group cursor-pointer"
                        title="Kembali ke tampilan Dashboard"
                      >
                        <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                        <span>Kembali ke Dashboard</span>
                      </button>
                    </div>
                    <OutlierView 
                      records={records} 
                      threshold={zThreshold} 
                      setThreshold={setZThreshold}
                      useZScoreOutlier={useZScoreOutlier}
                      setUseZScoreOutlier={setUseZScoreOutlier}
                      manualMin={manualMin}
                      setManualMin={setManualMin}
                      manualMax={manualMax}
                      setManualMax={setManualMax}
                      useManualOutlier={useManualOutlier}
                      setUseManualOutlier={setUseManualOutlier}
                      onUpdate={() => { 
                          setIsPembersihanActive(true);
                          runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, modifiers, isDeTiding, combinationSettings, interpolationSettings, false, undefined, harmonicMethod, true, isFilterActive); 
                      }} 
                    />
                    <FilterView 
                       type={filterType}
                       setType={setFilterType}
                       window={filterWindow} 
                       setWindow={setFilterWindow} 
                       medianWindow={medianWindow}
                       setMedianWindow={setMedianWindow}
                       cutoff={butterCutoff}
                       setCutoff={setButterCutoff}
                       onUpdate={() => { 
                          setIsFilterActive(true);
                          runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, modifiers, isDeTiding, combinationSettings, interpolationSettings, false, undefined, harmonicMethod, isPembersihanActive, true); 
                       }} 
                    />
                </div>
            )}
            {activeTab === 'harmonic' && records.length > 0 && (
              <div className="space-y-6">
                 <HarmonicView 
                    results={harmonicResults} 
                    rmse={rmseVal} 
                    constituentSet={constituentSet}
                    setConstituentSet={setConstituentSet}
                    harmonicMethod={harmonicMethod}
                    setHarmonicMethod={setHarmonicMethod}
                    dataSelection={harmonicDataSelection}
                    setDataSelection={setHarmonicDataSelection}
                    dataOptions={harmonicDataOptions}
                    durationHours={records && records.length > 1 ? (records[records.length - 1].timestamp.getTime() - records[0].timestamp.getTime()) / 3600000 : 0}
                    recordsCount={records?.length || 0}
                    onCalculate={() => { 
                        setIsFullAnalysisRun(true); 
                        runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, modifiers, isDeTiding, combinationSettings, interpolationSettings, true, undefined, harmonicMethod, isPembersihanActive, isFilterActive, harmonicDataSelection); 
                    }}
                    isCalculating={isLoading}
                    autoDiagnostics={autoDiagnostics}
                    isDeTiding={isDeTiding}
                    setIsDeTiding={(val: boolean) => {
                       setIsDeTiding(val);
                       runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, modifiers, val, combinationSettings, interpolationSettings, false);
                    }}
                 />
              </div>
            )}
            {activeTab === 'predictions' && records.length > 0 && (
                <PredictionView 
                    predictions={predictions} 
                    startDate={predStartDate}
                    endDate={predEndDate}
                    setStartDate={setPredStartDate}
                    setEndDate={setPredEndDate}
                    predInterval={predInterval}
                    setPredInterval={setPredInterval}
                    onGenerate={generatePredictions}
                    onExport={exportPredictions}
                    useTrendInPrediction={useTrendInPrediction}
                    setUseTrendInPrediction={setUseTrendInPrediction}
                    isLoading={isLoading}
                    title={chartTitle}
                    hasInsufficientData={!!dataLengthWarning}
                    viewState={predictionViewState}
                    setViewState={setPredictionViewState}
                />
            )}
            
            {/* Metadata Modal */}
            {showMetadataModal && (
              <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200 block">
                  <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                      <div className="p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
                          <div>
                              <h3 className="text-lg font-black text-slate-800 font-display">Metadata Stasiun</h3>
                              <p className="text-xs text-slate-500 font-medium">Lengkapi data stasiun (Opsional)</p>
                          </div>
                      </div>
                      <div className="p-6 space-y-4">
                          <div className="space-y-1.5 relative">
                              <div className="flex items-center justify-between px-1">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest font-display">Nama Stasiun</label>
                                {(stationLat || stationLon || stationLatRef.current || stationLonRef.current) && (
                                  <span className="text-[9px] font-bold text-sky-600 bg-sky-50 px-1.5 py-0.5 rounded-full">
                                    📍 Koordinat Tersedia
                                  </span>
                                )}
                              </div>
                              <input 
                                  type="text" 
                                  value={chartTitle || stationNameRef.current}
                                  onChange={(e) => {
                                      const val = e.target.value;
                                      stationNameRef.current = val;
                                      setChartTitle(val);
                                      stationIdRef.current = "";
                                      setStationId("");
                                      setShowModalTitleSuggestions(true);
                                      setSelectedModalSuggestionIndex(-1);
                                  }}
                                  onFocus={() => {
                                    if ((chartTitle || stationNameRef.current).trim().length >= 1) {
                                      setShowModalTitleSuggestions(true);
                                    }
                                  }}
                                  onBlur={() => {
                                    setTimeout(() => setShowModalTitleSuggestions(false), 250);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'ArrowDown') {
                                      if (!showModalTitleSuggestions && titleSuggestions.length > 0) {
                                        setShowModalTitleSuggestions(true);
                                        return;
                                      }
                                      e.preventDefault();
                                      setSelectedModalSuggestionIndex(prev => Math.min(prev + 1, titleSuggestions.length - 1));
                                    } else if (e.key === 'ArrowUp') {
                                      e.preventDefault();
                                      setSelectedModalSuggestionIndex(prev => Math.max(prev - 1, -1));
                                    } else if (e.key === 'Enter') {
                                      e.preventDefault();
                                      if (titleSuggestions.length > 0) {
                                        const targetStation = (selectedModalSuggestionIndex >= 0 && titleSuggestions[selectedModalSuggestionIndex])
                                          ? titleSuggestions[selectedModalSuggestionIndex]
                                          : titleSuggestions[0];
                                        handleSelectStation(targetStation);
                                        setShowModalTitleSuggestions(false);
                                      } else {
                                        const query = chartTitle || stationNameRef.current;
                                        const found = findStationByNameOrId(query);
                                        if (found) {
                                          handleSelectStation(found);
                                        }
                                        setShowModalTitleSuggestions(false);
                                      }
                                    } else if (e.key === 'Escape') {
                                      setShowModalTitleSuggestions(false);
                                    }
                                  }}
                                  placeholder="Ketik nama stasiun pasut (misal: Tanjung Priok)..."
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100"
                              />

                              {/* Autocomplete Dropdown List for Modal */}
                              {showModalTitleSuggestions && (chartTitle || stationNameRef.current).trim().length >= 1 && titleSuggestions.length > 0 && (
                                <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden z-50 max-h-56 overflow-y-auto">
                                  <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 flex items-center justify-between">
                                    <span>Saran Stasiun Pasut ({titleSuggestions.length})</span>
                                    <span className="text-[9px] text-sky-600 font-bold">Tekan Enter ↵</span>
                                  </div>
                                  <div className="p-1 space-y-0.5">
                                    {titleSuggestions.map((st, idx) => {
                                      const isSelected = idx === selectedModalSuggestionIndex || (selectedModalSuggestionIndex === -1 && idx === 0);
                                      return (
                                        <div
                                          key={st.id + '-' + idx}
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            handleSelectStation(st);
                                            setShowModalTitleSuggestions(false);
                                          }}
                                          onMouseEnter={() => setSelectedModalSuggestionIndex(idx)}
                                          className={`px-3 py-2 rounded-lg cursor-pointer transition-colors text-left flex flex-col gap-0.5 ${
                                            isSelected ? 'bg-sky-50 text-sky-900 border border-sky-100' : 'hover:bg-slate-50 text-slate-700'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-1">
                                            <span className="font-bold text-xs truncate">{st.name}</span>
                                            {st.isFromStationList ? (
                                              <span className="text-[9px] font-bold px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                                                stationlist
                                              </span>
                                            ) : (
                                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                                                {st.id}
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                                            <span className="truncate">{st.region}</span>
                                            <span className="font-mono text-[10px] text-slate-500">
                                              Lat: {st.lat.toFixed(4)}°, Lon: {st.lon.toFixed(4)}°
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                          </div>
                          <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1 font-display">Latitude (Degrees)</label>
                              <input 
                                  type="text" 
                                  value={stationLat || stationLatRef.current || ""}
                                  onChange={(e) => {
                                      setStationLat(e.target.value);
                                      stationLatRef.current = e.target.value;
                                  }}
                                  placeholder="Contoh: -6.103000"
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100"
                              />
                          </div>
                          <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1 font-display">Longitude (Degrees)</label>
                              <input 
                                  type="text" 
                                  value={stationLon || stationLonRef.current || ""}
                                  onChange={(e) => {
                                      setStationLon(e.target.value);
                                      stationLonRef.current = e.target.value;
                                  }}
                                  placeholder="Contoh: 106.883000"
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-100"
                              />
                          </div>
                      </div>
                      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
                          <button onClick={() => {
                              if (stationNameRef.current) {
                                  setChartTitle(stationNameRef.current);
                                  if (!stationIdRef.current) {
                                      const matched = findStationByNameOrId(stationNameRef.current);
                                      if (matched) {
                                          const resolvedId = String(matched.StationID || matched.id || "").trim();
                                          stationIdRef.current = resolvedId;
                                          setStationId(resolvedId);
                                          if (!stationLatRef.current && matched.lat !== undefined) {
                                              const latStr = String(matched.lat);
                                              stationLatRef.current = latStr;
                                              setStationLat(latStr);
                                          }
                                          if (!stationLonRef.current && matched.lon !== undefined) {
                                              const lonStr = String(matched.lon);
                                              stationLonRef.current = lonStr;
                                              setStationLon(lonStr);
                                          }
                                      }
                                  }
                              }
                              setShowMetadataModal(false);
                          }} className="px-6 py-2 bg-[#0284c7] hover:bg-sky-700 text-white text-sm font-bold rounded-xl shadow-sm transition-colors">
                              Selesai
                          </button>
                      </div>
                  </div>
              </div>
            )}
            
            {/* Export Modal */}
            {showExportModal && (
              <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
                  <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                      <div className="p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
                          <div>
                              <h3 className="text-lg font-black text-slate-800 font-display">Export HYDRAS Format</h3>
                              <p className="text-xs text-slate-500 font-medium mt-1">Pilih data yang ingin diekspor ke format Hydras.</p>
                          </div>
                          <button onClick={() => setShowExportModal(false)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"><X size={20} /></button>
                      </div>
                      <div className="p-6 max-h-[60vh] overflow-y-auto space-y-4">
                          <div className="space-y-2 mb-4">
                              <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Rentang Waktu Ekspor</div>
                              <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                                  <input 
                                      type="datetime-local" 
                                      value={exportHydrasStart}
                                      onChange={(e) => setExportHydrasStart(e.target.value)}
                                      className="flex-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-2 outline-none focus:ring-2 focus:ring-sky-100 min-w-0"
                                  />
                                  <span className="text-slate-400 font-bold text-xs">-</span>
                                  <input 
                                      type="datetime-local" 
                                      value={exportHydrasEnd}
                                      onChange={(e) => setExportHydrasEnd(e.target.value)}
                                      className="flex-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-2 outline-none focus:ring-2 focus:ring-sky-100 min-w-0"
                                  />
                              </div>
                          </div>
                          {records.length > 1 && Math.abs(records[1].timestamp.getTime() - records[0].timestamp.getTime()) >= 59000 && Math.abs(records[1].timestamp.getTime() - records[0].timestamp.getTime()) <= 61000 && (
                            <div className="space-y-2 mb-4">
                               <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Opsi Interval Ekspor</div>
                               <div className="flex flex-col gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/50">
                                   <label className="flex items-center gap-3 cursor-pointer">
                                       <input 
                                           type="radio" 
                                           name="exportInterval" 
                                           value="1_minute" 
                                           checked={exportIntervalMode === '1_minute'} 
                                           onChange={() => setExportIntervalMode('1_minute')}
                                           className="w-4 h-4 text-sky-500 border-slate-300 focus:ring-sky-500"
                                       />
                                       <span className="text-sm font-bold text-slate-700">1 Menit (Original)</span>
                                   </label>
                                   <label className="flex items-center gap-3 cursor-pointer">
                                       <input 
                                           type="radio" 
                                           name="exportInterval" 
                                           value="hourly_sampling" 
                                           checked={exportIntervalMode === 'hourly_sampling'} 
                                           onChange={() => setExportIntervalMode('hourly_sampling')}
                                           className="w-4 h-4 text-sky-500 border-slate-300 focus:ring-sky-500"
                                       />
                                       <span className="text-sm font-bold text-slate-700">Hourly Sampling (Setiap Jam Bulat)</span>
                                   </label>
                                   <label className="flex items-center gap-3 cursor-pointer">
                                       <input 
                                           type="radio" 
                                           name="exportInterval" 
                                           value="hourly_average" 
                                           checked={exportIntervalMode === 'hourly_average'} 
                                           onChange={() => setExportIntervalMode('hourly_average')}
                                           className="w-4 h-4 text-sky-500 border-slate-300 focus:ring-sky-500"
                                       />
                                       <span className="text-sm font-bold text-slate-700">Hourly Average (Rerata 1 Jam)</span>
                                   </label>
                               </div>
                            </div>
                          )}
                          <div className="space-y-2 mb-4">
                            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Opsi Header</div>
                            <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors">
                                <input 
                                    type="checkbox" 
                                    checked={withHydrasHeader} 
                                    onChange={(e) => setWithHydrasHeader(e.target.checked)}
                                    className="w-4 h-4 rounded text-sky-500 border-slate-300 focus:ring-sky-500"
                                />
                                <div className="flex flex-col">
                                    <span className="text-sm font-bold text-slate-700">Cantumkan Header HYDRAS3</span>
                                    <span className="text-[10px] text-slate-500 font-medium">Beri centang untuk menambah Station, Type, Datum, dsb.</span>
                                </div>
                            </label>
                          </div>

                          {/* Opsi Representasi Missing Data (NaN) */}
                          <div className="space-y-2 mb-4">
                            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Representasi Data Kosong / NaN</div>
                            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 space-y-3">
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-amber-400 transition-colors">
                                        <input 
                                            type="radio" 
                                            name="hydrasNanMode" 
                                            value="empty" 
                                            checked={hydrasNanMode === 'empty'} 
                                            onChange={() => setHydrasNanMode('empty')} 
                                            className="w-3.5 h-3.5 text-amber-600 focus:ring-amber-500"
                                        />
                                        <span className="font-bold text-slate-700">Kosong (Blank)</span>
                                    </label>
                                    <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-amber-400 transition-colors">
                                        <input 
                                            type="radio" 
                                            name="hydrasNanMode" 
                                            value="default" 
                                            checked={hydrasNanMode === 'default'} 
                                            onChange={() => setHydrasNanMode('default')} 
                                            className="w-3.5 h-3.5 text-amber-600 focus:ring-amber-500"
                                        />
                                        <span className="font-bold text-slate-700">999 (Standar)</span>
                                    </label>
                                    <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-amber-400 transition-colors">
                                        <input 
                                            type="radio" 
                                            name="hydrasNanMode" 
                                            value="nan_text" 
                                            checked={hydrasNanMode === 'nan_text'} 
                                            onChange={() => setHydrasNanMode('nan_text')} 
                                            className="w-3.5 h-3.5 text-amber-600 focus:ring-amber-500"
                                        />
                                        <span className="font-bold text-slate-700">Teks "NaN"</span>
                                    </label>
                                    <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer hover:border-amber-400 transition-colors">
                                        <input 
                                            type="radio" 
                                            name="hydrasNanMode" 
                                            value="custom" 
                                            checked={hydrasNanMode === 'custom'} 
                                            onChange={() => setHydrasNanMode('custom')} 
                                            className="w-3.5 h-3.5 text-amber-600 focus:ring-amber-500"
                                        />
                                        <span className="font-bold text-slate-700">Nilai Custom</span>
                                    </label>
                                </div>

                                {hydrasNanMode === 'empty' && (
                                    <div className="text-[10px] text-amber-800 bg-amber-100/70 p-2 rounded-lg font-medium">
                                        ✓ Baris yang tidak memiliki data (beserta timestamp-nya) tidak akan dicantumkan dalam file ekspor HYDRAS.
                                    </div>
                                )}

                                {hydrasNanMode === 'custom' && (
                                    <div className="pt-2 border-t border-amber-200/70 space-y-1.5 animate-in fade-in duration-150">
                                        <label className="text-[10px] font-black text-amber-800 uppercase tracking-wider block">Ketik Nilai Pengganti NaN / No-Data:</label>
                                        <div className="flex items-center gap-2">
                                            <input 
                                                type="text" 
                                                value={hydrasNanCustomVal} 
                                                onChange={(e) => setHydrasNanCustomVal(e.target.value)} 
                                                placeholder="Contoh: -9999, NULL, NA, -999.0" 
                                                className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-amber-300"
                                            />
                                        </div>
                                        <span className="text-[9px] text-amber-700/80 font-medium">Nilai ini akan ditulis di kolom bila baris data bernilai NaN, null, atau kosong.</span>
                                    </div>
                                )}
                            </div>
                          </div>
                          <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors">
                              <input 
                                  type="checkbox" 
                                  checked={exportSelections['Timestamp'] ?? true} 
                                  readOnly
                                  disabled
                                  className="w-4 h-4 rounded text-sky-500 bg-slate-100 border-slate-300"
                              />
                              <div className="flex flex-col">
                                  <span className="text-sm font-bold text-slate-700">Timestamp</span>
                                  <span className="text-[10px] text-slate-500 font-medium">Data waktu selalu disertakan (Wajib)</span>
                              </div>
                          </label>
                          
                          <div className="space-y-2">
                             <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Raw Sensor Data</div>
                             {availableSensors.map(s => (
                                 <label key={s} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors">
                                     <input 
                                         type="checkbox" 
                                         checked={exportSelections[s] || false} 
                                         onChange={() => toggleExportSelection(s)}
                                         className="w-4 h-4 rounded text-sky-500 border-slate-300 focus:ring-sky-500"
                                     />
                                     <span className="text-sm font-bold text-slate-700">{s}</span>
                                 </label>
                             ))}
                          </div>
                          
                          <div className="space-y-2">
                             <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Valid Sensor Data</div>
                             {availableSensors.map(s => (
                                 <label key={`${s} (Valid)`} className="flex items-center gap-3 p-3 rounded-xl border border-sky-200 bg-sky-50/30 cursor-pointer hover:bg-sky-50 transition-colors">
                                     <input 
                                         type="checkbox" 
                                         checked={exportSelections[`${s} (Valid)`] || false} 
                                         onChange={() => toggleExportSelection(`${s} (Valid)`)}
                                         className="w-4 h-4 rounded text-sky-600 border-sky-300 focus:ring-sky-600"
                                     />
                                     <div className="flex flex-col">
                                         <span className="text-sm font-bold text-sky-900">{s}</span>
                                         <span className="text-[10px] text-sky-600 font-medium">Dataset terfilter & offset</span>
                                     </div>
                                 </label>
                             ))}
                          </div>

                          {combinationSettings.enabled && (
                            <div className="space-y-2">
                               <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Combined Sensor Data</div>
                               {availableSensors.map(s => (
                                   <label key={`${s} (Combined)`} className="flex items-center gap-3 p-3 rounded-xl border border-emerald-200 bg-emerald-50/30 cursor-pointer hover:bg-emerald-50 transition-colors">
                                       <input 
                                           type="checkbox" 
                                           checked={exportSelections[`${s} (Combined)`] || false} 
                                           onChange={() => toggleExportSelection(`${s} (Combined)`)}
                                           className="w-4 h-4 rounded text-emerald-600 border-emerald-300 focus:ring-emerald-600"
                                       />
                                       <div className="flex flex-col">
                                           <span className="text-sm font-bold text-emerald-900">{s} (Combined)</span>
                                           <span className="text-[10px] text-emerald-600 font-medium">Data gabungan dari sensor lain (Gap-filling)</span>
                                       </div>
                                   </label>
                               ))}
                            </div>
                          )}

                          <div className="space-y-2">
                             <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Interpolated Data</div>
                             {availableSensors.map(s => (
                                 <label key={`${s} (Interpolated)`} className="flex items-center gap-3 p-3 rounded-xl border border-rose-200 bg-rose-50/30 cursor-pointer hover:bg-rose-50 transition-colors">
                                     <input 
                                         type="checkbox" 
                                         checked={exportSelections[`${s} (Interpolated)`] || false} 
                                         onChange={() => toggleExportSelection(`${s} (Interpolated)`)}
                                         className="w-4 h-4 rounded text-rose-600 border-rose-300 focus:ring-rose-600"
                                     />
                                     <div className="flex flex-col">
                                         <span className="text-sm font-bold text-rose-900">{s} (Interpolated)</span>
                                         <span className="text-[10px] text-rose-600 font-medium">Gap filling (&le;15 menit)</span>
                                     </div>
                                 </label>
                             ))}
                          </div>
                      </div>
                      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                          <button onClick={() => setShowExportModal(false)} className="px-4 py-2 text-sm font-bold text-slate-600 hover:text-slate-800 transition-colors">Batal</button>
                          <button onClick={exportHYDRAS} className="px-6 py-2 bg-[#0284c7] hover:bg-sky-700 text-white text-sm font-bold rounded-xl shadow-sm transition-colors flex items-center gap-2">
                              <Download size={16} /> Download .txt
                          </button>
                      </div>
                  </div>
              </div>
            )}
            
            {/* Loading Overlay (Bar Persen) */}
        {isLoading && (
              <div className="fixed inset-0 bg-white/75 backdrop-blur-xs z-50 flex flex-col items-center justify-center p-4 animate-in fade-in duration-200">
                <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-xl p-6 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-black text-slate-700 uppercase tracking-wider truncate">
                      {loadingMessage}
                    </span>
                    <span className="text-sm font-black font-mono text-[#0284c7] tabular-nums shrink-0">
                      {Math.min(100, Math.max(0, Math.round(loadingProgress)))}%
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
                    <div
                      className="h-full bg-gradient-to-r from-[#0284c7] to-sky-400 rounded-full transition-all duration-200 ease-out"
                      style={{ width: `${Math.min(100, Math.max(0, Math.round(loadingProgress)))}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

// --- SUB-VIEWS ---

function DashboardView({ records, z0, trend, datums, harmonicResults, predictions, useTrendInPrediction, title, stationId, sessionDbCreds, availableSensors, selectedSensor, onSelectSensor, onNavigateToValidate, onNavigateToConnect, rawData, validCache, runAnalysis, setRecords, visibleSensors, setVisibleSensors, modifiers, setModifiers, verticalOffset, setVerticalOffset, timeOffset, setTimeOffset, onReset, isDeTiding, setIsDeTiding, combinationSettings, setCombinationSettings, setShowCombinationModal, interpolationSettings, setInterpolationSettings, runInterpolation, viewState, setViewState }: any) {
  const {
    isControlsOpen,
    hiddenLines,
    vZoom,
    scaleFactor,
    scaleReference,
    scaleTarget,
    offsetReference,
    offsetTarget,
    localOffset,
    localTimeOffset,
    zoomDomain,
    yZoomDomain,
    zoomHistory,
    dragAction,
    showDifferences,
    selectDateStart,
    selectDateEnd,
    dbTargetTable,
    dbExportSelections,
    dbStationId,
    dbOperator,
    dbSource,
    dbRemark,
    dbSqlMode,
    dbExportStart,
    dbExportEnd
  } = viewState as DashboardViewState;

  const setField = <K extends keyof DashboardViewState>(key: K) => (
    updater: DashboardViewState[K] | ((prev: DashboardViewState[K]) => DashboardViewState[K])
  ) => {
    setViewState((prev: DashboardViewState) => ({
      ...prev,
      [key]: typeof updater === 'function' ? (updater as (p: DashboardViewState[K]) => DashboardViewState[K])(prev[key]) : updater
    }));
  };

  const setIsControlsOpen = setField('isControlsOpen');
  const setHiddenLines = setField('hiddenLines');
  const setVZoom = setField('vZoom');
  const setScaleFactor = setField('scaleFactor');
  const setScaleReference = setField('scaleReference');
  const setScaleTarget = setField('scaleTarget');
  const setOffsetReference = setField('offsetReference');
  const setOffsetTarget = setField('offsetTarget');
  const setLocalOffset = setField('localOffset');
  const setLocalTimeOffset = setField('localTimeOffset');
  const setZoomDomain = setField('zoomDomain');
  const setYZoomDomain = setField('yZoomDomain');
  const setZoomHistory = setField('zoomHistory');
  const setDragAction = setField('dragAction');
  const setShowDifferences = setField('showDifferences');
  const setSelectDateStart = setField('selectDateStart');
  const setSelectDateEnd = setField('selectDateEnd');
  const setDbTargetTable = setField('dbTargetTable');
  const setDbExportSelections = setField('dbExportSelections');
  const setDbStationId = setField('dbStationId');
  const setDbOperator = setField('dbOperator');
  const setDbSource = setField('dbSource');
  const setDbRemark = setField('dbRemark');
  const setDbSqlMode = setField('dbSqlMode');
  const setDbExportStart = setField('dbExportStart');
  const setDbExportEnd = setField('dbExportEnd');

  const [isExporting, setIsExporting] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number } | null>(null);
  const chartScrollRef = useRef<HTMLDivElement>(null);

  const brushData = useMemo(() => {
    if (!records.length) return [];
    // Downsample for the brush timeline specifically (fixed 1000 points)
    const step = Math.max(1, Math.ceil(records.length / 1000));
    const sampled = [];
    for (let i = 0; i < records.length; i += step) {
      sampled.push({ timeMs: records[i].timestamp.getTime() });
    }
    // ensure last element is included
    if (sampled[sampled.length - 1].timeMs !== records[records.length - 1].timestamp.getTime()) {
      sampled.push({ timeMs: records[records.length - 1].timestamp.getTime() });
    }
    return sampled;
  }, [records]);

  useEffect(() => {
    const el = chartScrollRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (records.length === 0) return;

      setZoomDomain(prev => {
        const currentDomain = prev || { start: records[0].timestamp.getTime(), end: records[records.length - 1].timestamp.getTime() };
        const domainLength = currentDomain.end - currentDomain.start;
        const zoomFactor = e.deltaY > 0 ? 1.1 : 0.9;
        const newLength = domainLength * zoomFactor;
        
        const minLen = 3600 * 1000;
        const maxLen = records[records.length - 1].timestamp.getTime() - records[0].timestamp.getTime();
        const finalLength = Math.max(minLen, Math.min(newLength, maxLen * 1.5));
        
        const center = currentDomain.start + domainLength / 2;
        return { start: center - finalLength / 2, end: center + finalLength / 2 };
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [records]);

  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);
  
  const [mslResult, setMslResult] = useState<string | null>(null);
  const [fitResult, setFitResult] = useState<{
    success: boolean;
    scopeLabel: string;
    sensor: string;
    sourceLabel?: string;
    obsMean?: number;
    predMean?: number;
    offset?: number;
    pointCount?: number;
    message?: string;
  } | null>(null);

  const handleCalculateMSL = () => {
    let sum = 0;
    let count = 0;
    let predSum = 0;
    let predCount = 0;
    const sensorCache = validCache?.[selectedSensor];
    
    for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const timeMs = r.timestamp.getTime();
        if (zoomDomain) {
            if (timeMs < zoomDomain.start || timeMs > zoomDomain.end) continue;
        }
        const v = sensorCache && i < sensorCache.length ? sensorCache[i] : NaN;
        if (!isNaN(v)) {
            sum += v;
            count++;
        }
        if (typeof r.predictedLevel === 'number' && !isNaN(r.predictedLevel)) {
            predSum += r.predictedLevel;
            predCount++;
        }
    }

    if (count > 0) {
        const msl = sum / count;
        const predMsl = predCount > 0 ? predSum / predCount : null;
        setMslResult(`Muka Laut Rerata (Area Tampil): ${msl.toFixed(4)} m${predMsl !== null ? ` | Rough Pred: ${predMsl.toFixed(4)} m` : ''}`);
    } else {
        setMslResult("Tidak ada data valid yang dapat dihitung di area ini.");
    }
  };

  const handleFitToPrediction = () => {
    if (!records.length || !selectedSensor) return;

    const isZoomed = Boolean(zoomDomain);
    const rangeStartMs = zoomDomain ? zoomDomain.start : records[0].timestamp.getTime();
    const rangeEndMs = zoomDomain ? zoomDomain.end : records[records.length - 1].timestamp.getTime();
    const scopeLabel = isZoomed ? 'Bagian Grafik (Zoom In)' : 'Seluruh Data';

    const sensorCache = validCache?.[selectedSensor];
    let obsSum = 0;
    let obsCount = 0;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const timeMs = r.timestamp.getTime();
      if (timeMs < rangeStartMs || timeMs > rangeEndMs) continue;
      const cv = sensorCache && i < sensorCache.length ? sensorCache[i] : NaN;
      const v = Number.isFinite(cv) ? cv : r.filtered;
      if (typeof v === 'number' && Number.isFinite(v)) {
        obsSum += v;
        obsCount++;
      }
    }

    if (obsCount === 0) {
      setFitResult({
        success: false,
        scopeLabel,
        sensor: selectedSensor,
        message: 'Tidak ada data pengamatan valid pada rentang grafik yang dipilih.'
      });
      return;
    }

    const obsMean = obsSum / obsCount;
    const predSeries: (number | undefined)[] = new Array(records.length).fill(undefined);
    let sourceLabel = '';

    // Tier 1: Existing predictedLevel on chart records
    let tier1Count = 0;
    for (let i = 0; i < records.length; i++) {
      const pVal = records[i].predictedLevel;
      if (typeof pVal === 'number' && Number.isFinite(pVal)) {
        predSeries[i] = pVal;
        const tMs = records[i].timestamp.getTime();
        if (tMs >= rangeStartMs && tMs <= rangeEndMs) tier1Count++;
      }
    }
    if (tier1Count > 0) {
      sourceLabel = 'Kurva Prediksi Grafik';
    }

    // Tier 2: Harmonic analysis constants (harmonicResults + z0)
    if (tier1Count === 0 && Array.isArray(harmonicResults) && harmonicResults.length > 0) {
      const t0 = records[0].timestamp.getTime();
      const yearRef = records[0].timestamp.getUTCFullYear();
      const baseTimeRef = Date.UTC(yearRef, 0, 1, 0, 0, 0);
      const astroByYear = new Map<number, any>();
      const nodalByYearComp = new Map<string, { f: number; u: number }>();
      const slopeToUse = useTrendInPrediction
        ? (trend?.ssaTrend?.slope || trend?.robustStlTrend?.slope || trend?.slope || 0)
        : 0;
      const baseZ0 = typeof z0 === 'number' && Number.isFinite(z0) ? z0 : 0;

      for (let i = 0; i < records.length; i++) {
        const d: Date = records[i].timestamp;
        const yr = d.getUTCFullYear();
        let astro = astroByYear.get(yr);
        if (!astro) {
          astro = getAstroArgs(yr);
          astroByYear.set(yr, astro);
        }
        const tRef = (d.getTime() - baseTimeRef) / 3600000;
        let val = baseZ0;
        for (let k = 0; k < harmonicResults.length; k++) {
          const res = harmonicResults[k];
          const cacheKey = `${yr}_${res.comp}`;
          let nodal = nodalByYearComp.get(cacheKey);
          if (!nodal) {
            nodal = getNodalCorrections(astro, res.comp);
            nodalByYearComp.set(cacheKey, nodal);
          }
          const w = 2 * Math.PI * res.freq;
          val += res.amp * nodal.f * Math.cos(w * tRef + (res.v0 + nodal.u - res.phase) * (Math.PI / 180));
        }
        if (slopeToUse !== 0) {
          val += slopeToUse * ((d.getTime() - t0) / 3600000);
        }
        predSeries[i] = val;
      }
      sourceLabel = 'Model Konstanta Harmonik';
    }

    // Tier 3: Generated Predictions tab series interpolated to record timestamps
    if (!sourceLabel && Array.isArray(predictions) && predictions.length > 0) {
      let pIdx = 0;
      let tier3Count = 0;
      const maxInterpGapMs = 3 * 3600000;
      for (let i = 0; i < records.length; i++) {
        const tMs = records[i].timestamp.getTime();
        while (pIdx < predictions.length - 1 && predictions[pIdx + 1]?.timestamp?.getTime?.() < tMs) {
          pIdx++;
        }
        const p0 = predictions[pIdx];
        const p0Ms = p0?.timestamp?.getTime?.();
        if (p0Ms === undefined) continue;
        if (Math.abs(p0Ms - tMs) <= 60000 && typeof p0.value === 'number' && Number.isFinite(p0.value)) {
          predSeries[i] = p0.value;
        } else if (pIdx < predictions.length - 1) {
          const p1 = predictions[pIdx + 1];
          const p1Ms = p1?.timestamp?.getTime?.();
          if (
            p1Ms !== undefined &&
            tMs >= p0Ms &&
            tMs <= p1Ms &&
            (p1Ms - p0Ms) <= maxInterpGapMs &&
            typeof p0.value === 'number' && Number.isFinite(p0.value) &&
            typeof p1.value === 'number' && Number.isFinite(p1.value)
          ) {
            const frac = p1Ms === p0Ms ? 0 : (tMs - p0Ms) / (p1Ms - p0Ms);
            predSeries[i] = p0.value + frac * (p1.value - p0.value);
          }
        }
        if (typeof predSeries[i] === 'number' && Number.isFinite(predSeries[i] as number) && tMs >= rangeStartMs && tMs <= rangeEndMs) {
          tier3Count++;
        }
      }
      if (tier3Count > 0) {
        sourceLabel = 'Deret Prediksi (Tab Predictions)';
      } else {
        predSeries.fill(undefined);
      }
    }

    // Tier 4: Automatic rough harmonic prediction (prioritizing latest longest continuous data when discontinuous or extreme annual MSL shifts exist)
    if (!sourceLabel) {
      const yearRef = records[0].timestamp.getUTCFullYear();
      const baseTimeRef = Date.UTC(yearRef, 0, 1, 0, 0, 0);

      const allValidTimes = new Float64Array(records.length);
      const allValidVals = new Float64Array(records.length);
      let validCnt = 0;
      for (let i = 0; i < records.length; i++) {
        const cv = sensorCache && i < sensorCache.length ? sensorCache[i] : NaN;
        const v = Number.isFinite(cv) ? cv : records[i].filtered;
        if (typeof v === 'number' && Number.isFinite(v)) {
          allValidTimes[validCnt] = records[i].timestamp.getTime();
          allValidVals[validCnt] = v;
          validCnt++;
        }
      }

      if (validCnt === 0) {
        setFitResult({
          success: false,
          scopeLabel,
          sensor: selectedSensor,
          message: 'Tidak ada data valid untuk membentuk prediksi acuan.'
        });
        return;
      }

      const priority = selectPriorityContinuousTyped(allValidTimes, allValidVals, validCnt);
      const activeTimes = priority.timeMs;
      const activeVals = priority.values;
      const activeLen = activeTimes.length;
      const startH = (priority.startMs - baseTimeRef) / 3600000;
      const endH = (priority.endMs - baseTimeRef) / 3600000;
      const midH = (startH + endH) / 2;

      if (priority.durationHours >= 14 * 24 && activeLen >= 12) {
        let sX = 0, sY = 0, sXY = 0, sX2 = 0;
        for (let i = 0; i < activeLen; i++) {
          const tH = (activeTimes[i] - baseTimeRef) / 3600000;
          const dH = priority.didPrioritize ? (tH - midH) : tH;
          const val = activeVals[i];
          sX += dH;
          sY += val;
          sXY += dH * val;
          sX2 += dH * dH;
        }
        const denom = activeLen * sX2 - sX * sX;
        const roughSlope = denom !== 0 ? (activeLen * sXY - sX * sY) / denom : 0;

        const rayleighFreq = 1.0 / Math.max(1, priority.durationHours);
        const priorityList = ['M2', 'S2', 'K1', 'O1', 'N2', 'K2', 'P1', 'M4', 'MS4', 'Q1', 'J1', '2N2', 'MU2', 'NU2', 'L2', 'T2', 'S4', 'M6', 'S6', 'MN4', 'MSf', 'Mf', 'Mm', 'Ssa', 'Sa', 'E2', 'La2', 'M3', 'M8', 'MKS2', 'MSqm', 'Mtm', 'N4', 'R2', 'S1'];
        Object.keys(HARMONIC_FREQS).forEach(k => {
          if (!priorityList.includes(k)) priorityList.push(k);
        });

        const maxCompsAllowed = Math.max(1, Math.floor((activeLen - 3) / 4));
        const compsToFit: string[] = [];
        for (let i = 0; i < priorityList.length && compsToFit.length < maxCompsAllowed; i++) {
          const c = priorityList[i];
          if (!HARMONIC_FREQS[c]) continue;
          let canAdd = true;
          for (let j = 0; j < compsToFit.length; j++) {
            if (Math.abs(HARMONIC_FREQS[c].f - HARMONIC_FREQS[compsToFit[j]].f) < rayleighFreq) {
              canAdd = false;
              break;
            }
          }
          if (canAdd) compsToFit.push(c);
        }

        const step = activeLen > 12000 ? Math.ceil(activeLen / 12000) : 1;
        const fitCap = Math.ceil(activeLen / step);
        const tFit = new Float64Array(fitCap);
        const yFit = new Float64Array(fitCap);
        let fPtr = 0;
        for (let i = 0; i < activeLen; i += step) {
          const tH = (activeTimes[i] - baseTimeRef) / 3600000;
          const dH = priority.didPrioritize ? (tH - midH) : tH;
          tFit[fPtr] = tH;
          yFit[fPtr] = activeVals[i] - roughSlope * dH;
          fPtr++;
        }

        const sol = solveLeastSquares(tFit, yFit, compsToFit, fPtr);
        const roughZ0 = Number.isFinite(sol[0]) ? sol[0] : priority.mean;
        const freqs = compsToFit.map(c => 2 * Math.PI * HARMONIC_FREQS[c].f);
        const ampsA = compsToFit.map((_, idx) => sol[1 + 2 * idx] || 0);
        const ampsB = compsToFit.map((_, idx) => sol[1 + 2 * idx + 1] || 0);

        for (let i = 0; i < records.length; i++) {
          const tH = (records[i].timestamp.getTime() - baseTimeRef) / 3600000;
          const dH = priority.didPrioritize
            ? (Math.max(startH, Math.min(endH, tH)) - midH)
            : tH;
          let pVal = roughZ0 + roughSlope * dH;
          for (let j = 0; j < compsToFit.length; j++) {
            const arg = freqs[j] * tH;
            pVal += ampsA[j] * Math.cos(arg) + ampsB[j] * Math.sin(arg);
          }
          predSeries[i] = pVal;
        }
        sourceLabel = priority.didPrioritize
          ? 'Prediksi Harmonik (Data Kontinu Terbaru Terpanjang)'
          : 'Prediksi Harmonik Otomatis';
      } else {
        if (!priority.didPrioritize && !isZoomed) {
          setFitResult({
            success: false,
            scopeLabel,
            sensor: selectedSensor,
            message: 'Data pengamatan kurang dari 14 hari atau terlalu sedikit dan belum ada model prediksi/harmonik acuan. Jalankan Analisis Harmonik atau zoom ke rentang grafik tertentu terlebih dahulu.'
          });
          return;
        }
        for (let i = 0; i < records.length; i++) {
          predSeries[i] = priority.mean;
        }
        sourceLabel = priority.didPrioritize
          ? 'Rerata Data Kontinu Terbaru Terpanjang'
          : 'Rerata Keseluruhan Data (Baseline)';
      }
    }

    let predSum = 0;
    let predCount = 0;
    for (let i = 0; i < records.length; i++) {
      const tMs = records[i].timestamp.getTime();
      if (tMs < rangeStartMs || tMs > rangeEndMs) continue;
      const pv = predSeries[i];
      if (typeof pv === 'number' && Number.isFinite(pv)) {
        predSum += pv;
        predCount++;
      }
    }

    if (predCount === 0) {
      setFitResult({
        success: false,
        scopeLabel,
        sensor: selectedSensor,
        message: 'Nilai prediksi tidak tersedia pada rentang grafik yang dipilih.'
      });
      return;
    }

    const predMean = predSum / predCount;
    const offset = parseFloat((predMean - obsMean).toFixed(4));

    if (Math.abs(offset) < 1e-4) {
      setFitResult({
        success: true,
        scopeLabel,
        sensor: selectedSensor,
        sourceLabel,
        obsMean,
        predMean,
        offset: 0,
        pointCount: obsCount,
        message: 'Nilai muka laut rerata pengamatan sudah sesuai dengan prediksi (selisih ≈ 0 m).'
      });
      return;
    }

    const tShiftMs = (typeof timeOffset === 'number' ? timeOffset : 0) * 3600000;
    const newMods = [
      ...modifiers,
      {
        startMs: rangeStartMs - tShiftMs,
        endMs: rangeEndMs - tShiftMs,
        sensor: selectedSensor,
        offset,
        scale: 1
      }
    ];
    setModifiers(newMods);
    runAnalysis(
      rawData,
      selectedSensor,
      verticalOffset,
      timeOffset,
      newMods,
      isDeTiding,
      combinationSettings,
      interpolationSettings,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      predSeries
    );
    setFitResult({
      success: true,
      scopeLabel,
      sensor: selectedSensor,
      sourceLabel,
      obsMean,
      predMean,
      offset,
      pointCount: obsCount
    });
  };
  
  // Zoom / Ephemeral Interaction States
  const [refAreaLeft, setRefAreaLeft] = useState<string>('');
  const [refAreaRight, setRefAreaRight] = useState<string>('');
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

  // Database Export to validdata / validdata2 Transient Modal States
  const [showDbExportModal, setShowDbExportModal] = useState(false);
  const [liveTableSchema, setLiveTableSchema] = useState<{
    table: string;
    exists: boolean;
    columns: Array<{ Field: string; Type: string; Null: string; Key: string; Default: any; Extra: string }>;
  } | null>(null);
  const [isLoadingSchema, setIsLoadingSchema] = useState(false);
  const [isUpdatingNullableCol, setIsUpdatingNullableCol] = useState(false);
  const [dbValidationMsg, setDbValidationMsg] = useState<string>('');
  const [dbExportCopied, setDbExportCopied] = useState(false);

  // Direct Database Connection & Export State
  const [isDbConnected, setIsDbConnected] = useState<boolean>(false);
  const [dbCredentials, setDbCredentials] = useState<any>(null);
  const [isCheckingDbConn, setIsCheckingDbConn] = useState<boolean>(false);
  const [isDirectExporting, setIsDirectExporting] = useState<boolean>(false);
  const [directExportSuccess, setDirectExportSuccess] = useState<string | null>(null);
  const [directExportError, setDirectExportError] = useState<string | null>(null);

  const getSavedDbCredentials = () => {
    const saved = localStorage.getItem('tide_db_credentials');
    let endpoint: any = { host: '', port: '3306' };
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        endpoint = {
          host: parsed?.host ? String(parsed.host) : '',
          port: parsed?.port ? String(parsed.port) : '3306'
        };
      } catch (e) {}
    }
    if (sessionDbCreds) {
      return {
        ...endpoint,
        ...(sessionDbCreds.host ? { host: sessionDbCreds.host } : {}),
        ...(sessionDbCreds.port ? { port: sessionDbCreds.port } : {}),
        ...(sessionDbCreds.user ? { user: sessionDbCreds.user } : {}),
        ...(sessionDbCreds.password ? { password: sessionDbCreds.password } : {}),
        ...(sessionDbCreds.database ? { database: sessionDbCreds.database } : {})
      };
    }
    return endpoint;
  };

  const buildSessionPayload = (creds: any) => ({
    host: creds?.host || undefined,
    port: creds?.port || undefined,
    ...(creds?.user ? { user: creds.user } : {}),
    ...((creds?.user && typeof creds?.password === 'string') || creds?.password ? { password: creds.password } : {}),
    ...(creds?.database ? { database: creds.database } : {})
  });

  const fetchTargetTableSchema = async (tableName: 'validdata' | 'validdata2', credsOverride?: any) => {
    const creds = credsOverride || dbCredentials || getSavedDbCredentials();
    setIsLoadingSchema(true);
    try {
      const res = await fetch('/api/db/describe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildSessionPayload(creds),
          table: tableName
        })
      });
      const data = await res.json();
      if (data.success) {
        setLiveTableSchema({
          table: data.table || tableName,
          exists: !!data.exists,
          columns: Array.isArray(data.columns) ? data.columns : []
        });
      } else {
        setLiveTableSchema(null);
      }
    } catch {
      setLiveTableSchema(null);
    } finally {
      setIsLoadingSchema(false);
    }
  };

  const handleMakeInterpNullable = async () => {
    const creds = dbCredentials || getSavedDbCredentials();
    setIsUpdatingNullableCol(true);
    setDirectExportError(null);
    setDirectExportSuccess(null);
    try {
      const res = await fetch('/api/db/make-interp-nullable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildSessionPayload(creds),
          targetTable: dbTargetTable
        })
      });
      const data = await res.json();
      if (data.success) {
        setDirectExportSuccess(data.message || `Kolom interpolasi pada ${dbTargetTable} berhasil diubah ke DEFAULT NULL.`);
        await fetchTargetTableSchema(dbTargetTable, creds);
      } else {
        setDirectExportError(data.error || `Gagal mengubah kolom pada ${dbTargetTable} menjadi DEFAULT NULL.`);
      }
    } catch (e: any) {
      setDirectExportError(e?.message || 'Gagal menghubungi server.');
    } finally {
      setIsUpdatingNullableCol(false);
    }
  };

  const checkDbConnectionStatus = async (showLoading = false, targetTableToDescribe?: 'validdata' | 'validdata2') => {
    const creds = getSavedDbCredentials();
    setDbCredentials(creds);
    if (showLoading) setIsCheckingDbConn(true);
    try {
      const res = await fetch('/api/db/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildSessionPayload(creds))
      });
      const data = await res.json();
      if (data.success) {
        const effectiveCreds = {
          ...creds,
          host: data.host || creds.host || '',
          port: data.port || creds.port || '3306'
        };
        setDbCredentials(effectiveCreds);
        setIsDbConnected(true);
        localStorage.setItem('tide_db_connected', 'true');
        fetchTargetTableSchema(targetTableToDescribe || dbTargetTable, effectiveCreds);
        return true;
      } else {
        setIsDbConnected(false);
        setLiveTableSchema(null);
        return false;
      }
    } catch (e) {
      setIsDbConnected(false);
      setLiveTableSchema(null);
      return false;
    } finally {
      if (showLoading) setIsCheckingDbConn(false);
    }
  };

  const resolveDefaultStationId = () => {
    const sanitizeId = (val: string) => val.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 10);
    if (stationId && String(stationId).trim()) {
      const cleaned = sanitizeId(String(stationId).trim());
      if (cleaned) return cleaned;
    }
    if (title && String(title).trim()) {
      const matched = findStationByNameOrId(String(title).trim());
      if (matched && (matched.StationID || matched.id)) {
        const cleaned = sanitizeId(String(matched.StationID || matched.id).trim());
        if (cleaned) return cleaned;
      }
      const cleanedTitle = sanitizeId(String(title).trim());
      if (cleanedTitle) return cleanedTitle;
    }
    return 'STA01';
  };

  const handleOpenDbExportModal = () => {
    setDbStationId(resolveDefaultStationId());
    if (records.length > 0) {
      if (!dbExportStart) {
        const d1 = records[0].timestamp;
        const pad = (n: number) => n.toString().padStart(2, '0');
        setDbExportStart(`${d1.getUTCFullYear()}-${pad(d1.getUTCMonth() + 1)}-${pad(d1.getUTCDate())}T${pad(d1.getUTCHours())}:${pad(d1.getUTCMinutes())}`);
      }
      if (!dbExportEnd) {
        const d2 = records[records.length - 1].timestamp;
        const pad = (n: number) => n.toString().padStart(2, '0');
        setDbExportEnd(`${d2.getUTCFullYear()}-${pad(d2.getUTCMonth() + 1)}-${pad(d2.getUTCDate())}T${pad(d2.getUTCHours())}:${pad(d2.getUTCMinutes())}`);
      }
    }
    setDbValidationMsg('');
    setDirectExportSuccess(null);
    setDirectExportError(null);
    setShowDbExportModal(true);
    checkDbConnectionStatus(false, dbTargetTable);
  };

  const selectedSensorKeys = useMemo(() => {
    return Object.keys(dbExportSelections).filter(k => 
      dbExportSelections[k] && 
      (availableSensors.includes(k) || availableSensors.some((s: string) => `${s} (Valid)` === k))
    );
  }, [dbExportSelections, availableSensors]);

  const selectedCombinedKeys = useMemo(() => {
    return Object.keys(dbExportSelections).filter(k => 
      dbExportSelections[k] && 
      availableSensors.some((s: string) => `${s} (Combined)` === k)
    );
  }, [dbExportSelections, availableSensors]);

  const selectedInterpolatedKeys = useMemo(() => {
    return Object.keys(dbExportSelections).filter(k => 
      dbExportSelections[k] && 
      availableSensors.some((s: string) => `${s} (Interpolated)` === k)
    );
  }, [dbExportSelections, availableSensors]);

  const toggleDbExportSelection = (key: string, category: 'sensor' | 'combined' | 'interpolated') => {
    setDbValidationMsg('');
    setDirectExportSuccess(null);
    setDirectExportError(null);
    setDbExportSelections(prev => {
      const isSelected = !!prev[key];
      if (isSelected) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      
      if (category === 'sensor') {
        const currentCount = Object.keys(prev).filter(k => 
          prev[k] && (availableSensors.includes(k) || availableSensors.some((s: string) => `${s} (Valid)` === k))
        ).length;
        if (currentCount >= 3) {
          setDbValidationMsg('Maksimal 3 sensor data (boleh Raw atau Valid) yang dapat dipilih (dimapping ke Sensor1, Sensor2, Sensor3).');
          return prev;
        }
      } else if (category === 'combined') {
        const currentCount = Object.keys(prev).filter(k => 
          prev[k] && availableSensors.some((s: string) => `${s} (Combined)` === k)
        ).length;
        if (currentCount >= 1) {
          setDbValidationMsg('Maksimal 1 data Combined yang dapat dipilih (dimapping ke kolom combination).');
          return prev;
        }
      } else if (category === 'interpolated') {
        const currentCount = Object.keys(prev).filter(k => 
          prev[k] && availableSensors.some((s: string) => `${s} (Interpolated)` === k)
        ).length;
        if (currentCount >= 1) {
          setDbValidationMsg(`Maksimal 1 data Interpolated yang dapat dipilih (dimapping ke kolom ${dbTargetTable === 'validdata' ? 'Intp' : 'Interpolation'}).`);
          return prev;
        }
      }
      return { ...prev, [key]: true };
    });
  };

  const getDbRecordVal = (r: any, i: number, k: string) => {
    if (!k) return null;
    if (k.endsWith(' (Valid)')) {
      const sName = k.replace(' (Valid)', '');
      if (sName === selectedSensor) {
        return r.filtered ?? r.waterLevel;
      }
      const vcArr = validCache?.[sName];
      const v = vcArr && i < vcArr.length ? vcArr[i] : NaN;
      if (!isNaN(v)) return v;
      return r.allSamples?.[sName];
    }
    if (k.endsWith(' (Combined)')) {
      return r.combined;
    }
    if (k.endsWith(' (Interpolated)')) {
      return r.interpolated;
    }
    return r.allSamples?.[k];
  };

  const extractStationNumericCode = (st: string) => {
    if (!st || !st.trim()) return '20';
    const trimmed = st.trim();
    const stainfoMatch = trimmed.match(/^0*(\d{1,4})[A-Za-z]/);
    if (stainfoMatch && stainfoMatch[1]) {
      return String(parseInt(stainfoMatch[1], 10));
    }
    if (/^\d+$/.test(trimmed)) {
      return String(parseInt(trimmed, 10));
    }
    const digitsMatch = trimmed.match(/\d+/);
    if (digitsMatch) {
      return String(parseInt(digitsMatch[0], 10));
    }
    return '0';
  };

  const getActiveValidDataSchemaColumns = () => {
    if (
      liveTableSchema &&
      liveTableSchema.table === dbTargetTable &&
      liveTableSchema.exists &&
      liveTableSchema.columns.length > 0
    ) {
      return liveTableSchema.columns;
    }
    if (dbTargetTable === 'validdata') {
      return [
        { Field: 'recID', Type: 'bigint(20)', Null: 'NO', Key: 'PRI', Default: null, Extra: '' },
        { Field: 'StationID', Type: 'varchar(10)', Null: 'NO', Key: '', Default: null, Extra: '' },
        { Field: 'TimeStamp', Type: 'datetime', Null: 'NO', Key: '', Default: null, Extra: '' },
        { Field: 'Sensor1', Type: 'double', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'Sensor2', Type: 'double', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'Sensor3', Type: 'double', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'Intp', Type: 'double', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'combination', Type: 'double', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'Prediction', Type: 'double', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'CreateData', Type: 'datetime', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'CreateBy', Type: 'varchar(20)', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'Last_Update', Type: 'datetime', Null: 'YES', Key: '', Default: null, Extra: '' },
        { Field: 'UpdateBy', Type: 'varchar(20)', Null: 'YES', Key: '', Default: null, Extra: '' }
      ];
    }
    return [
      { Field: 'RecId', Type: 'bigint(20)', Null: 'NO', Key: 'PRI', Default: null, Extra: '' },
      { Field: 'StationId', Type: 'varchar(10)', Null: 'NO', Key: '', Default: null, Extra: '' },
      { Field: 'TimeStamp', Type: 'datetime', Null: 'NO', Key: '', Default: null, Extra: '' },
      { Field: 'combination', Type: 'float', Null: 'YES', Key: '', Default: null, Extra: '' },
      { Field: 'Interpolation', Type: 'float', Null: 'YES', Key: '', Default: null, Extra: '' },
      { Field: 'Sensor1', Type: 'float', Null: 'YES', Key: '', Default: null, Extra: '' },
      { Field: 'Sensor2', Type: 'float', Null: 'YES', Key: '', Default: null, Extra: '' },
      { Field: 'Sensor3', Type: 'float', Null: 'YES', Key: '', Default: null, Extra: '' },
      { Field: 'Source', Type: 'varchar(20)', Null: 'YES', Key: '', Default: null, Extra: '' },
      { Field: 'Operator', Type: 'varchar(20)', Null: 'YES', Key: '', Default: null, Extra: '' },
      { Field: 'Remark', Type: 'text', Null: 'YES', Key: '', Default: null, Extra: '' }
    ];
  };

  const buildRowSqlForTable = (
    r: any,
    globalIdx: number,
    cols: Array<{ Field: string; Type: string; Null: string; Key: string; Default: any; Extra: string }>,
    stId: string,
    stCode: string,
    nowUtcStr: string,
    sourceStr: string,
    operatorStr: string,
    remarkStr: string,
    s1Key: string | null,
    s2Key: string | null,
    s3Key: string | null,
    combKey: string | null,
    interpKey: string | null
  ) => {
    const formatFloatSql = (val: any) => {
      if (typeof val !== 'number' || isNaN(val) || val === 999 || val === -999) return 'NULL';
      return Number(val.toFixed(3)).toString();
    };

    const d = r.timestamp;
    const pad = (n: number) => n.toString().padStart(2, '0');
    const dtStr = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    const ts14 = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
    const recIdVal = dbTargetTable === 'validdata' ? `${stCode}${ts14}` : ts14;

    const combVal = combKey ? getDbRecordVal(r, globalIdx, combKey) : null;
    const interpVal = interpKey ? getDbRecordVal(r, globalIdx, interpKey) : null;
    const s1Val = s1Key ? getDbRecordVal(r, globalIdx, s1Key) : null;
    const s2Val = s2Key ? getDbRecordVal(r, globalIdx, s2Key) : null;
    const s3Val = s3Key ? getDbRecordVal(r, globalIdx, s3Key) : null;
    const predVal = typeof r.predictedLevel === 'number' && !isNaN(r.predictedLevel) ? r.predictedLevel : null;

    const isNumericType = (t: string) => /int|float|double|decimal|numeric/i.test(t || '');
    const isStringType = (t: string) => /char|text|enum|set/i.test(t || '');

    return `(${cols.map((col) => {
      const lower = col.Field.toLowerCase();
      if (lower === 'recid') {
        return isStringType(col.Type) ? `'${recIdVal}'` : recIdVal;
      }
      if (lower === 'stationid') {
        return `'${stId}'`;
      }
      if (lower === 'timestamp') {
        return `'${dtStr}'`;
      }
      if (lower === 'combination') {
        const cSql = formatFloatSql(combVal);
        return cSql === 'NULL' && col.Null === 'NO' ? '0' : cSql;
      }
      if (lower === 'interpolation' || lower === 'intp') {
        const iSql = formatFloatSql(interpVal);
        if (iSql === 'NULL') {
          return col.Null === 'NO' ? '0' : 'NULL';
        }
        return iSql;
      }
      if (lower === 'sensor1') {
        const v = formatFloatSql(s1Val);
        return v === 'NULL' && col.Null === 'NO' ? '0' : v;
      }
      if (lower === 'sensor2') {
        const v = formatFloatSql(s2Val);
        return v === 'NULL' && col.Null === 'NO' ? '0' : v;
      }
      if (lower === 'sensor3') {
        const v = formatFloatSql(s3Val);
        return v === 'NULL' && col.Null === 'NO' ? '0' : v;
      }
      if (lower === 'prediction') {
        const v = formatFloatSql(predVal);
        return v === 'NULL' && col.Null === 'NO' ? '0' : v;
      }
      if (lower === 'createdata' || lower === 'createdate' || lower === 'last_update' || lower === 'lastupdate') {
        return `'${nowUtcStr}'`;
      }
      if (lower === 'createby' || lower === 'updateby' || lower === 'operator') {
        return `'${operatorStr}'`;
      }
      if (lower === 'source') {
        return `'${sourceStr}'`;
      }
      if (lower === 'remark') {
        return `'${remarkStr}'`;
      }
      // Match dynamic sensor columns if live DESCRIBE validdata uses custom names (e.g., RAD, PRS, ENC)
      const matchedSelectedSensor = selectedSensorKeys.find((sk) => {
        const cleanSk = sk.replace(' (Valid)', '').trim().toLowerCase();
        return cleanSk === lower;
      });
      if (matchedSelectedSensor) {
        const v = formatFloatSql(getDbRecordVal(r, globalIdx, matchedSelectedSensor));
        return v === 'NULL' && col.Null === 'NO' ? '0' : v;
      }
      if (col.Default !== null && col.Default !== undefined) {
        return isNumericType(col.Type) ? String(col.Default) : `'${String(col.Default).replace(/'/g, "''")}'`;
      }
      if (col.Null === 'NO') {
        return isNumericType(col.Type) ? '0' : "''";
      }
      return 'NULL';
    }).join(', ')})`;
  };

  const streamValidData2Sql = (previewRows: number | undefined, onChunk: (chunk: string) => void): number => {
    if (!records.length) return 0;

    const sMs = dbExportStart ? new Date(dbExportStart + 'Z').getTime() : -Infinity;
    const eMs = dbExportEnd ? new Date(dbExportEnd + 'Z').getTime() : Infinity;

    let totalRowsCount = 0;
    for (let i = 0; i < records.length; i++) {
      const tMs = records[i].timestamp.getTime();
      if (tMs >= sMs && tMs <= eMs) totalRowsCount++;
    }

    const s1Key = selectedSensorKeys[0] || null;
    const s2Key = selectedSensorKeys[1] || null;
    const s3Key = selectedSensorKeys[2] || null;
    const combKey = selectedCombinedKeys[0] || null;
    const interpKey = selectedInterpolatedKeys[0] || null;

    const stId = (dbStationId || resolveDefaultStationId()).slice(0, 10).replace(/'/g, "''");
    const stCode = extractStationNumericCode(stId);
    const nowUtcStr = formatUTC(new Date(), 'yyyy-MM-dd HH:mm:ss');
    const sourceStr = (dbSource || 'TideTool').slice(0, 20).replace(/'/g, "''");
    const operatorStr = (dbOperator || 'BIG').slice(0, 20).replace(/'/g, "''");
    const remarkStr = (dbRemark || `Exported from Tide Tools on ${nowUtcStr}`).replace(/'/g, "''");

    const verb = dbSqlMode === 'REPLACE' ? 'REPLACE' : (dbSqlMode === 'INSERT_IGNORE' ? 'INSERT IGNORE' : 'INSERT');
    const cols = getActiveValidDataSchemaColumns();
    const colListSql = cols.map(c => `\`${c.Field}\``).join(', ');

    const headerLines: string[] = [];
    headerLines.push(`-- ========================================================`);
    headerLines.push(`-- MySQL Dump Export for table: ${dbTargetTable}`);
    headerLines.push(`-- Station: ${stId}${dbTargetTable === 'validdata' ? ` (recID prefix: ${stCode})` : ''}`);
    headerLines.push(`-- Generated: ${nowUtcStr} UTC`);
    headerLines.push(`-- Selected Sensor1: ${s1Key || '(NULL)'}`);
    headerLines.push(`-- Selected Sensor2: ${s2Key || '(NULL)'}`);
    headerLines.push(`-- Selected Sensor3: ${s3Key || '(NULL)'}`);
    headerLines.push(`-- Selected combination: ${combKey || '(NULL)'}`);
    headerLines.push(`-- Selected ${dbTargetTable === 'validdata' ? 'Intp' : 'Interpolation'}: ${interpKey || '(NULL)'}`);
    headerLines.push(`-- Total records: ${totalRowsCount}`);
    headerLines.push(`-- ========================================================\n`);

    if (!previewRows) {
      if (dbTargetTable === 'validdata') {
        headerLines.push(`CREATE TABLE IF NOT EXISTS \`validdata\` (`);
        const pkCol = cols.find(c => c.Key === 'PRI')?.Field || 'recID';
        cols.forEach((col, i) => {
          const nullStr = col.Null === 'NO' ? 'NOT NULL' : 'DEFAULT NULL';
          const comma = i < cols.length - 1 || pkCol ? ',' : '';
          headerLines.push(`  \`${col.Field}\` ${col.Type} ${nullStr}${comma}`);
        });
        headerLines.push(`  PRIMARY KEY (\`${pkCol}\`)`);
        headerLines.push(`) ENGINE=MyISAM DEFAULT CHARSET=latin1;\n`);
      } else {
        headerLines.push(`CREATE TABLE IF NOT EXISTS \`validdata2\` (`);
        headerLines.push(`  \`RecId\` bigint(20) NOT NULL,`);
        headerLines.push(`  \`StationId\` varchar(10) NOT NULL,`);
        headerLines.push(`  \`TimeStamp\` datetime NOT NULL,`);
        headerLines.push(`  \`combination\` float DEFAULT NULL,`);
        headerLines.push(`  \`Interpolation\` float DEFAULT NULL,`);
        headerLines.push(`  \`Sensor1\` float DEFAULT NULL,`);
        headerLines.push(`  \`Sensor2\` float DEFAULT NULL,`);
        headerLines.push(`  \`Sensor3\` float DEFAULT NULL,`);
        headerLines.push(`  \`Source\` varchar(20) DEFAULT NULL,`);
        headerLines.push(`  \`Operator\` varchar(20) DEFAULT NULL,`);
        headerLines.push(`  \`Remark\` text,`);
        headerLines.push(`  PRIMARY KEY (\`RecId\`)`);
        headerLines.push(`) ENGINE=MyISAM DEFAULT CHARSET=latin1;\n`);
      }
    }
    onChunk(headerLines.join('\n') + '\n');

    const chunkSize = previewRows ? previewRows : 250;
    let valueRows: string[] = [];
    let emittedRows = 0;

    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const tMs = r.timestamp.getTime();
      if (tMs < sMs || tMs > eMs) continue;

      valueRows.push(
        buildRowSqlForTable(
          r, i, cols, stId, stCode, nowUtcStr,
          sourceStr, operatorStr, remarkStr,
          s1Key, s2Key, s3Key, combKey, interpKey
        )
      );
      emittedRows++;

      if (valueRows.length >= chunkSize || (previewRows && emittedRows >= previewRows)) {
        onChunk(`${verb} INTO \`${dbTargetTable}\` (${colListSql}) VALUES\n  ${valueRows.join(',\n  ')};\n`);
        valueRows = [];
        if (previewRows && emittedRows >= previewRows) break;
      }
    }

    if (valueRows.length > 0) {
      onChunk(`${verb} INTO \`${dbTargetTable}\` (${colListSql}) VALUES\n  ${valueRows.join(',\n  ')};\n`);
    }

    if (previewRows && totalRowsCount > previewRows) {
      onChunk(`\n-- ... (${totalRowsCount - previewRows} baris lainnya akan disertakan pada file ekspor .sql)`);
    }

    return totalRowsCount;
  };

  const generateValidData2Sql = (previewRows?: number) => {
    const parts: string[] = [];
    streamValidData2Sql(previewRows, (chunk) => parts.push(chunk));
    return parts.join('');
  };

  const handleDownloadDbSql = () => {
    if (selectedSensorKeys.length === 0 && selectedCombinedKeys.length === 0 && selectedInterpolatedKeys.length === 0) {
      setDbValidationMsg(`Pilih minimal satu data sensor, combined, atau interpolated untuk diekspor ke ${dbTargetTable}.`);
      return;
    }
    const chunks: BlobPart[] = [];
    streamValidData2Sql(undefined, (chunk) => chunks.push(chunk));
    const blob = new Blob(chunks, { type: 'text/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = `${dbTargetTable}_${(dbStationId || title || 'station').replace(/[^a-zA-Z0-9_-]/g, '_')}_${formatUTC(new Date(), 'yyyyMMdd_HHmmss')}.sql`;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyDbSql = () => {
    if (selectedSensorKeys.length === 0 && selectedCombinedKeys.length === 0 && selectedInterpolatedKeys.length === 0) {
      setDbValidationMsg(`Pilih minimal satu data sensor, combined, atau interpolated untuk diekspor ke ${dbTargetTable}.`);
      return;
    }
    const sqlContent = generateValidData2Sql();
    navigator.clipboard.writeText(sqlContent).then(() => {
      setDbExportCopied(true);
      setTimeout(() => setDbExportCopied(false), 2500);
    });
  };

  const handleDirectExportToMysql = async () => {
    if (selectedSensorKeys.length === 0 && selectedCombinedKeys.length === 0 && selectedInterpolatedKeys.length === 0) {
      setDbValidationMsg(`Pilih minimal satu data sensor, combined, atau interpolated untuk diekspor ke ${dbTargetTable}.`);
      return;
    }

    const creds = dbCredentials || getSavedDbCredentials();

    setIsDirectExporting(true);
    setDirectExportError(null);
    setDirectExportSuccess(null);
    setDbValidationMsg('');

    try {
      const sMs = dbExportStart ? new Date(dbExportStart + 'Z').getTime() : -Infinity;
      const eMs = dbExportEnd ? new Date(dbExportEnd + 'Z').getTime() : Infinity;

      const s1Key = selectedSensorKeys[0] || null;
      const s2Key = selectedSensorKeys[1] || null;
      const s3Key = selectedSensorKeys[2] || null;
      const combKey = selectedCombinedKeys[0] || null;
      const interpKey = selectedInterpolatedKeys[0] || null;

      const stId = (dbStationId || resolveDefaultStationId()).slice(0, 10).replace(/'/g, "''");
      const stCode = extractStationNumericCode(stId);
      const nowUtcStr = formatUTC(new Date(), 'yyyy-MM-dd HH:mm:ss');
      const sourceStr = (dbSource || 'TideTool').slice(0, 20).replace(/'/g, "''");
      const operatorStr = (dbOperator || 'BIG').slice(0, 20).replace(/'/g, "''");
      const remarkStr = (dbRemark || `Exported from Tide Tools on ${nowUtcStr}`).replace(/'/g, "''");

      const verb = dbSqlMode === 'REPLACE' ? 'REPLACE' : (dbSqlMode === 'INSERT_IGNORE' ? 'INSERT IGNORE' : 'INSERT');
      const cols = getActiveValidDataSchemaColumns();
      const colListSql = cols.map(c => `\`${c.Field}\``).join(', ');

      const ROWS_PER_STMT = 250;
      const STMTS_PER_BATCH = 20;
      let batchStmts: string[] = [];
      let valueRows: string[] = [];
      let totalCount = 0;
      let batchIndex = 0;
      let lastServerMsg = '';

      const sendBatch = async (stmts: string[], isFirst: boolean) => {
        const res = await fetch('/api/db/export-validdata2', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...buildSessionPayload(creds),
            targetTable: dbTargetTable,
            autoCreateTable: isFirst,
            sqlStatements: stmts
          })
        });

        const rawText = await res.text();
        let data: any;
        try {
          data = JSON.parse(rawText);
        } catch {
          throw new Error(
            `Server mengembalikan respons non-JSON (HTTP ${res.status}). Pastikan server backend Node/Express aktif pada port yang benar (jalankan 'npm run dev' atau 'npm start').`
          );
        }

        if (!res.ok || !data.success) {
          throw new Error(data?.error || `Gagal mengekspor data ke database MySQL (HTTP ${res.status}).`);
        }
        if (data?.message) lastServerMsg = data.message;
      };

      for (let i = 0; i < records.length; i++) {
        const r = records[i];
        const tMs = r.timestamp.getTime();
        if (tMs < sMs || tMs > eMs) continue;

        totalCount++;
        valueRows.push(
          buildRowSqlForTable(
            r, i, cols, stId, stCode, nowUtcStr,
            sourceStr, operatorStr, remarkStr,
            s1Key, s2Key, s3Key, combKey, interpKey
          )
        );

        if (valueRows.length >= ROWS_PER_STMT) {
          batchStmts.push(`${verb} INTO \`${dbTargetTable}\` (${colListSql}) VALUES\n  ${valueRows.join(',\n  ')}`);
          valueRows = [];
          if (batchStmts.length >= STMTS_PER_BATCH) {
            await sendBatch(batchStmts, batchIndex === 0);
            batchStmts = [];
            batchIndex++;
          }
        }
      }

      if (valueRows.length > 0) {
        batchStmts.push(`${verb} INTO \`${dbTargetTable}\` (${colListSql}) VALUES\n  ${valueRows.join(',\n  ')}`);
        valueRows = [];
      }
      if (batchStmts.length > 0) {
        await sendBatch(batchStmts, batchIndex === 0);
        batchStmts = [];
      }

      if (totalCount === 0) {
        setDbValidationMsg('Tidak ada baris data yang memenuhi kriteria filter rentang waktu untuk diekspor.');
        return;
      }

      setDirectExportSuccess(
        `Berhasil mengekspor ${totalCount.toLocaleString()} baris data ke tabel ${dbTargetTable}` +
        (creds.host ? ` (Server: ${creds.host})` : '!')
      );
    } catch (err: any) {
      setDirectExportError(err.message || 'Terjadi kesalahan jaringan atau server saat mengekspor ke database.');
    } finally {
      setIsDirectExporting(false);
    }
  };

  const outliers = useMemo(() => records.filter((r:any) => r.isOutlier).length, [records]);

  const handleLegendClick = (e: any) => {
    let key = e.dataKey;
    if (e.value === "Valid") key = "filtered";
    else if (e.value === "Sea Level Trend") key = "trendline";
    else if (e.value === "Predicted") key = "predictedLevel";
    else if (e.value === "Combined") key = "combined";
    else if (e.value === "Interpolated") key = "interpolated";
    else if (availableSensors.includes(e.value)) key = e.value;
    
    if (typeof key === 'function' && typeof e.value === 'string') {
        key = e.value;
    }
    
    setHiddenLines(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Consolidate data processing for the chart to avoid multiple full-array mappings
  const displayData = useMemo(() => {
    if (!records.length) return [];
    
    // 1. Determine the domain to sample from
    const domainSearch = zoomDomain || { start: records[0]?.timestamp?.getTime() || 0, end: records[records.length - 1]?.timestamp?.getTime() || 0 };
    const domainBuffer = zoomDomain ? (zoomDomain.end - zoomDomain.start) * 0.05 : 0;
    const startMs = domainSearch.start - domainBuffer;
    const endMs = domainSearch.end + domainBuffer;

    let startIdx = 0;
    let endIdx = records.length - 1;

    if (zoomDomain) {
      const first = records.findIndex((r: any) => r.timestamp.getTime() >= startMs);
      if (first !== -1) startIdx = first;
      else startIdx = records.length;
      
      let last = records.length - 1;
      while (last >= 0 && records[last].timestamp.getTime() > endMs) last--;
      endIdx = last;
    }

    const count = endIdx - startIdx + 1;
    if (count <= 0) return [];

    // Targeted resolution: ~2000 points for smoothness without lag
    const maxPoints = 2000;
    const step = count > maxPoints ? Math.ceil(count / maxPoints) : 1;
    const t0 = records[0].timestamp.getTime();
    const approxDtMs = records.length > 1 ? Math.max(1000, records[1].timestamp.getTime() - t0) : 60000;
    const maxBucketSpanMs = approxDtMs * step * 2.5;
    const checkCombined = !!combinationSettings?.enabled;
    const checkInterpolated = !!interpolationSettings?.enabled;
    
    const sampled = [];
    for (let i = startIdx; i <= endIdx; i += step) {
      const r = records[i];
      let bucketRecord = r;

      if (step > 1) {
        const bEnd = Math.min(endIdx, i + step - 1);
        let mergedSamples = r.allSamples ? { ...r.allSamples } : undefined;
        let mergedRaw = r.raw;
        let mergedFiltered = r.filtered;
        let mergedCombined = r.combined;
        let mergedInterpolated = r.interpolated;

        const missingSensors = (availableSensors as string[]).filter((s) => {
          const v = mergedSamples?.[s];
          return typeof v !== 'number' || !Number.isFinite(v);
        });
        let needRaw = typeof mergedRaw !== 'number' || !Number.isFinite(mergedRaw);
        let needFiltered = typeof mergedFiltered !== 'number' || !Number.isFinite(mergedFiltered);
        let needCombined = checkCombined && (typeof mergedCombined !== 'number' || !Number.isFinite(mergedCombined));
        let needInterpolated = checkInterpolated && (typeof mergedInterpolated !== 'number' || !Number.isFinite(mergedInterpolated));

        if (missingSensors.length > 0 || needRaw || needFiltered || needCombined || needInterpolated) {
          const remainingSensors = new Set(missingSensors);
          const bucketStartMs = r.timestamp.getTime();
          for (let k = i + 1; k <= bEnd; k++) {
            const cand = records[k];
            if (!cand) continue;
            if (cand.timestamp.getTime() - bucketStartMs > maxBucketSpanMs) break;
            if (needRaw && typeof cand.raw === 'number' && Number.isFinite(cand.raw)) {
              mergedRaw = cand.raw;
              needRaw = false;
            }
            if (needFiltered && typeof cand.filtered === 'number' && Number.isFinite(cand.filtered)) {
              mergedFiltered = cand.filtered;
              needFiltered = false;
            }
            if (needCombined && typeof cand.combined === 'number' && Number.isFinite(cand.combined)) {
              mergedCombined = cand.combined;
              needCombined = false;
            }
            if (needInterpolated && typeof cand.interpolated === 'number' && Number.isFinite(cand.interpolated)) {
              mergedInterpolated = cand.interpolated;
              needInterpolated = false;
            }
            if (remainingSensors.size > 0 && cand.allSamples) {
              for (const s of Array.from(remainingSensors)) {
                const sv = cand.allSamples[s];
                if (typeof sv === 'number' && Number.isFinite(sv)) {
                  if (!mergedSamples) mergedSamples = {};
                  mergedSamples[s] = sv;
                  remainingSensors.delete(s);
                }
              }
            }
            if (!needRaw && !needFiltered && !needCombined && !needInterpolated && remainingSensors.size === 0) {
              break;
            }
          }
          bucketRecord = {
            ...r,
            raw: mergedRaw,
            filtered: mergedFiltered,
            combined: mergedCombined,
            interpolated: mergedInterpolated,
            allSamples: mergedSamples
          };
        }
      }

      const timeMs = bucketRecord.timestamp.getTime();
      let trendlineVal = undefined;
      
      if (trend?.ssaTrend) {
        trendlineVal = bucketRecord.ssaTrendVal !== undefined ? bucketRecord.ssaTrendVal : undefined;
      } else if (trend?.stlTrend) {
        trendlineVal = bucketRecord.stlTrendVal !== undefined ? bucketRecord.stlTrendVal : undefined;
      } else if (trend) {
        trendlineVal = trend.slope * ((timeMs - t0) / 3600000) + trend.intercept;
      }
      
      sampled.push({
        ...bucketRecord,
        originalIndex: i,
        timeMs,
        trendline: trendlineVal
      });
    }

    return sampled;
  }, [records, trend, zoomDomain, availableSensors, combinationSettings?.enabled, interpolationSettings?.enabled]);

  const renderLineDot = (color: string, showAllDots: boolean, opacity: number = 1) => (dotProps: any) => {
    const { cx, cy, index, value, points } = dotProps;
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      typeof cx !== 'number' ||
      !Number.isFinite(cx) ||
      typeof cy !== 'number' ||
      !Number.isFinite(cy)
    ) {
      return null;
    }

    const prevPoint = Array.isArray(points) && index > 0 ? points[index - 1] : null;
    const nextPoint = Array.isArray(points) && index < points.length - 1 ? points[index + 1] : null;
    const hasPrev =
      prevPoint != null &&
      typeof prevPoint.value === 'number' &&
      Number.isFinite(prevPoint.value) &&
      typeof prevPoint.y === 'number' &&
      Number.isFinite(prevPoint.y);
    const hasNext =
      nextPoint != null &&
      typeof nextPoint.value === 'number' &&
      Number.isFinite(nextPoint.value) &&
      typeof nextPoint.y === 'number' &&
      Number.isFinite(nextPoint.y);
    const isIsolated = !hasPrev && !hasNext;

    if (!showAllDots && !isIsolated) {
      return null;
    }

    return (
      <circle
        cx={cx}
        cy={cy}
        r={isIsolated ? 2.2 : 1.5}
        fill={color}
        fillOpacity={opacity}
        stroke="none"
      />
    );
  };

  const handleDragAction = () => {
    if (refAreaLeft === refAreaRight || refAreaRight === '') {
      if (dragAction === 'delete' && refAreaLeft) {
        const ts = Number(refAreaLeft);
        if (!isNaN(ts)) {
            const newMods = [...modifiers, { startMs: ts, endMs: ts, sensor: selectedSensor, offset: 0, scale: 1, action: 'delete' as const }];
            setModifiers(newMods);
            runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods, isDeTiding);
        }
      }
      setRefAreaLeft('');
      setRefAreaRight('');
      return;
    }

    let startMs = Number(refAreaLeft);
    let endMs = Number(refAreaRight);
    if (startMs > endMs) {
      const temp = startMs;
      startMs = endMs;
      endMs = temp;
    }

    if (dragAction === 'zoom') {
      setZoomDomain({ start: startMs, end: endMs });
    } else if (dragAction === 'delete') {
      const newMods = [...modifiers, { startMs, endMs, sensor: selectedSensor, offset: 0, scale: 1, action: 'delete' as const }];
      setModifiers(newMods);
      runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods, isDeTiding);
    }
    
    setRefAreaLeft('');
    setRefAreaRight('');
  };

  const stepBackZoom = () => {
    setViewState((prev: DashboardViewState) => {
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
    setViewState((prev: DashboardViewState) => ({
      ...prev,
      zoomDomain: null,
      yZoomDomain: null,
      vZoom: 1,
      zoomHistory: [],
      selectDateStart: '',
      selectDateEnd: ''
    }));
  };

  const applyPartialOffset = () => {
    if (localOffset === 0) return;
    if (records.length === 0) return;

    let startMs, endMs;

    if (zoomDomain) {
        startMs = zoomDomain.start;
        endMs = zoomDomain.end;
    } else {
        startMs = records[0].timestamp.getTime();
        endMs = records[records.length - 1].timestamp.getTime();
    }

    const newMods = [...modifiers, { startMs, endMs, sensor: selectedSensor, offset: localOffset, scale: 1 }];
    setModifiers(newMods);
    runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods);
    setLocalOffset(0);
    alert(`Partial offset diterapkan pada ${zoomDomain ? 'area zoom' : 'seluruh data'}.`);
  };

  const applyLocalTimeOffset = () => {
    if (localTimeOffset === 0) return;
    if (records.length === 0) return;

    let startMs, endMs;

    if (zoomDomain) {
        startMs = zoomDomain.start;
        endMs = zoomDomain.end;
    } else {
        startMs = records[0].timestamp.getTime();
        endMs = records[records.length - 1].timestamp.getTime();
    }

    const newMods = [...modifiers, { startMs, endMs, sensor: selectedSensor, offset: 0, scale: 1, timeOffset: localTimeOffset }];
    setModifiers(newMods);
    runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods);
    setLocalTimeOffset(0);
    alert(`Time offset diterapkan pada ${zoomDomain ? 'area zoom' : 'seluruh data'}.`);
  };

  const computePartialOffset = () => {
    if (!offsetReference || !offsetTarget) return;

    let dataToUse = records;
    if (zoomDomain) {
        dataToUse = records.filter((r: any) => r.timestamp.getTime() >= zoomDomain.start && r.timestamp.getTime() <= zoomDomain.end);
    }

    let refSum = 0, targetSum = 0, count = 0;
    dataToUse.forEach((r: any) => {
        const rv = r.allSamples?.[offsetReference];
        const tv = r.allSamples?.[offsetTarget];
        if (typeof rv === 'number' && !isNaN(rv) && typeof tv === 'number' && !isNaN(tv)) {
            refSum += rv;
            targetSum += tv;
            count++;
        }
    });

    if (count > 0) {
        const refMean = refSum / count;
        const targetMean = targetSum / count;
        const diff = refMean - targetMean;
        setLocalOffset(parseFloat(diff.toFixed(3)));
    } else {
        alert("Tidak ada cukup titik data valid dari kedua sensor yang bertumpukan di area ini.");
    }
  };

  const applyScaling = () => {
    if (!scaleReference || !scaleTarget || !scaleFactor) return;
    if (records.length === 0) return;
    
    let startMs, endMs;
    
    if (zoomDomain) {
        startMs = zoomDomain.start;
        endMs = zoomDomain.end;
    } else {
        // Apply globally if no zoom domain is selected
        startMs = records[0].timestamp.getTime();
        endMs = records[records.length - 1].timestamp.getTime();
    }

    const newMods = [...modifiers, { startMs, endMs, sensor: scaleTarget, offset: 0, scale: scaleFactor, referenceSensor: scaleReference }];
    setModifiers(newMods);
    runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods);
    alert(`Faktor skala ${scaleFactor} diterapkan pada ${zoomDomain ? 'area zoom' : 'seluruh data'} untuk sensor ${scaleTarget}`);
  };

  const undoModifier = () => {
      if (modifiers.length === 0) return;
      const newMods = modifiers.slice(0, -1);
      setModifiers(newMods);
      runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods);
  };

  const resetModifiers = () => {
      setModifiers([]);
      runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, []);
  };

  const computeScalingFactor = () => {
    if (!scaleReference || !scaleTarget) return;

    let dataToUse = records;
    if (zoomDomain) {
        dataToUse = records.filter(r => r.timestamp.getTime() >= zoomDomain.start && r.timestamp.getTime() <= zoomDomain.end);
    }

    let refSum = 0, targetSum = 0, count = 0;
    dataToUse.forEach(r => {
        const rv = r.allSamples?.[scaleReference];
        const tv = r.allSamples?.[scaleTarget];
        if (typeof rv === 'number' && !isNaN(rv) && typeof tv === 'number' && !isNaN(tv)) {
            refSum += rv;
            targetSum += tv;
            count++;
        }
    });

    if (count > 1) {
        const refMean = refSum / count;
        const targetMean = targetSum / count;
        let refVar = 0, targetVar = 0;

        dataToUse.forEach(r => {
            const rv = r.allSamples?.[scaleReference];
            const tv = r.allSamples?.[scaleTarget];
            if (typeof rv === 'number' && !isNaN(rv) && typeof tv === 'number' && !isNaN(tv)) {
                refVar += Math.pow(rv - refMean, 2);
                targetVar += Math.pow(tv - targetMean, 2);
            }
        });

        if (targetVar > 0) {
            // Using Standard Deviation Ratio (RMS Ratio of centered signal)
            // This is more robust for purely multiplicative scaling issues in tide measurement
            const scale = Math.sqrt(refVar / targetVar);
            setScaleFactor(parseFloat(scale.toFixed(4)));
        } else {
            alert("Varian target adalah nol, tidak bisa menghitung rasio.");
        }
    } else {
        alert("Tidak ada cukup titik data valid dari kedua sensor yang bertumpukan di area ini.");
    }
  };

  const handleDownload = async (format: 'png' | 'jpeg' | 'pdf') => {
    if (!chartRef.current) return;
    setIsExporting(true);
    // Allow state update and DOM repaint
    await new Promise(resolve => setTimeout(resolve, 100));

    const node = chartRef.current;
    if (!node) {
      setIsExporting(false);
      return;
    }

    const filter = (el: HTMLElement) => !el.classList?.contains('export-exclude');
    try {
      const cleanTitle = (title || 'Chart').trim().replace(/[/\\?%*:|"<> ]/g, '-');
      const filenameBase = `BIG-Tidal-Analysis-${cleanTitle}`;

      // Calculate export dimensions based on the node's current bounding rect or a clean proportional canvas
      const width = Math.max(node.scrollWidth, node.offsetWidth, 1200);
      const height = Math.max(node.scrollHeight, node.offsetHeight, 700);

      const exportOptions = {
        backgroundColor: '#ffffff',
        filter,
        pixelRatio: 2, // High DPI for crisp and sharp text/lines
        width,
        height
      };

      if (format === 'png') {
        const dataUrl = await htmlToImage.toPng(node, exportOptions);
        download(dataUrl, `${filenameBase}.png`);
      } else if (format === 'jpeg') {
        const dataUrl = await htmlToImage.toJpeg(node, { ...exportOptions, quality: 0.98 });
        download(dataUrl, `${filenameBase}.jpg`);
      } else if (format === 'pdf') {
        const dataUrl = await htmlToImage.toPng(node, exportOptions);
        const pdf = new jsPDF({ 
          orientation: width > height ? 'landscape' : 'portrait', 
          unit: 'pt', 
          format: [width, height] 
        });
        pdf.addImage(dataUrl, 'PNG', 0, 0, width, height);
        pdf.save(`${filenameBase}.pdf`);
      }
    } catch (error) { 
      console.error('Gagal mengunduh grafik:', error instanceof Error ? error.message : String(error)); 
    } finally {
      setIsExporting(false);
    }
  };

  const moonEvents = useMemo(() => getMoonEvents(displayData), [displayData]);

  const yDomain = useMemo(() => {
    if (yZoomDomain) {
      const center = (yZoomDomain.max + yZoomDomain.min) / 2;
      const span = (yZoomDomain.max - yZoomDomain.min) / 2;
      return [
        center - (span / vZoom),
        center + (span / vZoom)
      ];
    }
    if (!displayData.length) return ['auto', 'auto'];
    
    let min = Number.MAX_VALUE;
    let max = -Number.MAX_VALUE;
    displayData.forEach(d => {
        if (!isNaN(d.raw)) {
            if (d.raw < min) min = d.raw;
            if (d.raw > max) max = d.raw;
        }
        if (!isNaN(d.filtered)) {
            if (d.filtered < min) min = d.filtered;
            if (d.filtered > max) max = d.filtered;
        }
    });
    if (datums) {
        if (datums.lat < min) min = datums.lat;
        if (datums.hat > max) max = datums.hat;
    }
    
    if (min === Number.MAX_VALUE) return ['auto', 'auto'];
    
    const pad = Math.max(0.05, (max - min) * 0.1);
    const boundedMin = min - pad;
    const boundedMax = max + pad;
    
    const center = (boundedMax + boundedMin) / 2;
    const span = (boundedMax - boundedMin) / 2;
    
    return [
        center - (span / vZoom),
        center + (span / vZoom)
    ];
  }, [displayData, datums, vZoom, yZoomDomain]);

  latestChartBoundsRef.current = {
    xMin: zoomDomain ? zoomDomain.start : (records[0]?.timestamp?.getTime() || 0),
    xMax: zoomDomain ? zoomDomain.end : (records[records.length - 1]?.timestamp?.getTime() || 0),
    yMin: Array.isArray(yDomain) && typeof yDomain[0] === 'number' ? yDomain[0] : 0,
    yMax: Array.isArray(yDomain) && typeof yDomain[1] === 'number' ? yDomain[1] : 1,
    hasY: Array.isArray(yDomain) && typeof yDomain[0] === 'number' && typeof yDomain[1] === 'number',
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

      setViewState((prev: DashboardViewState) => ({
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
        setViewState((prev: DashboardViewState) => ({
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row gap-6">
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-5">
            <StatCard 
              label="Z0 (MSL)" 
              value={`${isNaN(z0) ? "---" : z0.toFixed(3)} m`} 
              trend="Least Squares Fit" 
            />
            <div className="relative group h-full">
                <StatCard 
                  label="Sea Level Trend" 
                  value={`${trend ? (((trend.ssaTrend ? trend.ssaTrend.rateYear : (trend.stlTrend ? trend.stlTrend.rateYear : trend.rateYear))) * 1000).toFixed(2) : "0.00"} mm/y`} 
                  trend={trend?.ssaTrend ? "Iterative SSA" : (trend?.stlTrend ? "STL Decomposition" : (isDeTiding ? "De-tided Regr" : "Linear Regr"))} 
                  trendColor={trend ? (((trend.ssaTrend ? trend.ssaTrend.rateYear : (trend.stlTrend ? trend.stlTrend.rateYear : trend.rateYear))) > 0 ? "text-red-500" : "text-emerald-500") : "text-slate-500"} 
                  valueClassName="pl-[3px] pr-[6px]"
                />
                <div className="absolute top-1 right-2 opacity-0 group-hover:opacity-100 transition-opacity z-10 pointer-events-none">
                    <div className="bg-slate-800 shadow-2xl border border-slate-700 p-3 rounded-xl text-[10px] font-medium text-slate-300 min-w-[150px]">
                        <div className="border-b border-slate-600 pb-1.5 mb-2 text-slate-400 font-bold uppercase tracking-wider">Trend Methods</div>
                        <div className="space-y-1.5">
                            {trend?.ssaTrend && (
                              <div className="flex justify-between items-center gap-3">
                                 <span>Iterative SSA:</span>
                                 <span className="text-white font-mono">{(trend.ssaTrend.rateYear * 1000).toFixed(2)} mm/y</span>
                              </div>
                            )}
                            {trend?.robustStlTrend && (
                              <div className="flex justify-between items-center gap-3">
                                 <span>Robust STL:</span>
                                 <span className="text-white font-mono">{(trend.robustStlTrend.rateYear * 1000).toFixed(2)} mm/y</span>
                              </div>
                            )}
                            {trend?.stlTrend && (
                              <div className="flex justify-between items-center gap-3">
                                 <span>STL Decomp:</span>
                                 <span className="text-white font-mono">{(trend.stlTrend.rateYear * 1000).toFixed(2)} mm/y</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center gap-3">
                               <span>Linear Regr:</span>
                               <span className="text-white font-mono">{( (trend?.rateYear || 0) * 1000).toFixed(2)} mm/y</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <StatCard 
              label="HAT / LAT" 
              value={
                <div className="flex flex-col items-center justify-center w-full py-1">
                  <span className="block leading-none font-black text-3xl sm:text-4xl xl:text-[2.6rem] 2xl:text-5xl tracking-tight">{datums ? datums.hat.toFixed(2) : '--'}</span>
                  <div className="w-14 sm:w-16 border-t-2 border-indigo-200/80 my-1.5" />
                  <span className="block leading-none font-black text-3xl sm:text-4xl xl:text-[2.6rem] 2xl:text-5xl tracking-tight">{datums ? datums.lat.toFixed(2) : '--'}</span>
                </div>
              }
              trend="Highest/Lowest (m)" 
              valueClassName="w-full flex justify-center"
            />
            <StatCard 
              label="MHWS / MLWS" 
              value={
                <div className="flex flex-col items-center justify-center w-full py-1">
                  <span className="block leading-none font-black text-3xl sm:text-4xl xl:text-[2.6rem] 2xl:text-5xl tracking-tight">{datums ? datums.mhws.toFixed(2) : '--'}</span>
                  <div className="w-14 sm:w-16 border-t-2 border-indigo-200/80 my-1.5" />
                  <span className="block leading-none font-black text-3xl sm:text-4xl xl:text-[2.6rem] 2xl:text-5xl tracking-tight">{datums ? datums.mlws.toFixed(2) : '--'}</span>
                </div>
              }
              trend="High/Low Springs (GeoTide Std)"
              valueClassName="w-full flex justify-center"
            />
          </div>

          <div className={cn("bg-white rounded-2xl border border-slate-200 shadow-sm transition-all duration-300", isControlsOpen ? "w-full xl:w-80 p-5 space-y-4" : "w-full xl:w-16 p-2 h-20 overflow-hidden flex flex-col items-center")}>
             <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2 cursor-pointer" onClick={() => setIsControlsOpen(!isControlsOpen)} title="Toggle Dashboard Controls">
                    <Settings size={16} className="text-slate-400" />
                    {isControlsOpen && <h4 className="text-xs font-black text-slate-700 uppercase tracking-widest whitespace-nowrap">Dashboard Controls</h4>}
                </div>
                {isControlsOpen ? (
                    <button onClick={() => setIsControlsOpen(false)} className="p-1 hover:bg-slate-100 rounded text-slate-400">
                        <PanelRightClose size={14} />
                    </button>
                ) : (
                    <button onClick={() => setIsControlsOpen(true)} className="p-1 hover:bg-slate-100 rounded text-slate-400">
                        <PanelRightOpen size={14} />
                    </button>
                )}
             </div>
             {isControlsOpen && (
               <div className="space-y-4 animate-in fade-in duration-300">
                 {/* General Offsets */}
                 <div className="grid grid-cols-2 gap-2 mb-4">
                 <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Global V-Offset</label>
                    <input 
                        type="number" step="0.01"
                        value={verticalOffset === 0 ? '' : verticalOffset}
                        onChange={(e) => setVerticalOffset(parseFloat(e.target.value) || 0)}
                        onBlur={() => {
                            runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, modifiers, isDeTiding, combinationSettings, interpolationSettings);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.currentTarget.blur();
                            }
                        }}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 flex-1 text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-slate-200"
                        placeholder="0.00 m"
                    />
                 </div>
                 <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Global T-Offset</label>
                    <input 
                        type="number" step="0.5"
                        value={timeOffset === 0 ? '' : timeOffset}
                        onChange={(e) => setTimeOffset(parseFloat(e.target.value) || 0)}
                        onBlur={() => {
                            runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, modifiers, isDeTiding, combinationSettings, interpolationSettings);
                        }}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.currentTarget.blur();
                            }
                        }}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 flex-1 text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-slate-200"
                        placeholder="0.0 Hr"
                    />
                 </div>
             </div>

             {/* Partial Time Offset */}
             <div className="space-y-2 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl relative">
                <label className="text-[10px] font-bold text-indigo-700 flex items-center justify-between">
                    <span>Targeted Time Offset (Hr)</span>
                    <Clock size={12}/>
                </label>
                <div className="flex gap-2">
                    <input 
                        type="number" step="0.5"
                        value={Number.isNaN(localTimeOffset) ? '' : localTimeOffset}
                        onChange={(e) => setLocalTimeOffset(parseFloat(e.target.value))}
                        className="min-w-0 flex-1 bg-white border border-indigo-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 outline-none"
                        placeholder="Offset (Hr)"
                    />
                    <button onClick={applyLocalTimeOffset} className="flex-none p-1 px-3 bg-indigo-600 text-white rounded-lg text-[9px] font-extrabold hover:bg-indigo-700 transition-colors shadow-sm">FIX</button>
                </div>
             </div>
             
             {/* Scaling */}
             <div className="space-y-2 p-3 bg-sky-50/50 border border-sky-100 rounded-xl">
                <label className="text-[10px] font-bold text-sky-700">Scaling Correction</label>
                <div className="grid grid-cols-2 gap-2">
                    <select 
                        value={scaleReference} 
                        onChange={(e) => setScaleReference(e.target.value)}
                        className="bg-white border border-sky-200 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-600 outline-none"
                    >
                        <option value="">Reference...</option>
                        {availableSensors.map((s: string) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select 
                        value={scaleTarget} 
                        onChange={(e) => setScaleTarget(e.target.value)}
                        className="bg-white border border-sky-200 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-600 outline-none"
                    >
                        <option value="">Target...</option>
                        {availableSensors.map((s: string) => <option key={s} value={s}>{s}</option>)}
                    </select>
                </div>
                <div className="flex gap-1.5">
                    <input 
                        type="number" step="0.0001"
                        value={Number.isNaN(scaleFactor) ? '' : scaleFactor}
                        onChange={(e) => setScaleFactor(parseFloat(e.target.value))}
                        className="min-w-0 flex-1 bg-white border border-sky-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 outline-none"
                        placeholder="Factor"
                    />
                    <button onClick={computeScalingFactor} className="flex-none p-1 px-2 border border-sky-200 text-sky-600 rounded-lg text-[9px] font-extrabold bg-white hover:bg-sky-100 transition-colors" title="Auto Compute Factor">AUTO</button>
                    <button onClick={applyScaling} className="flex-none p-1 px-3 bg-sky-600 text-white rounded-lg text-[9px] font-extrabold hover:bg-sky-700 transition-colors shadow-sm">FIX</button>
                </div>
             </div>

             {/* Partial Offset */}
             <div className="space-y-2 p-3 bg-amber-50/50 border border-amber-100 rounded-xl relative">
                <label className="text-[10px] font-bold text-amber-700 flex items-center justify-between">
                    <span>Partial Offset (m)</span>
                    <Clock size={12}/>
                </label>
                
                <div className="grid grid-cols-2 gap-2 mt-1">
                   <select 
                       value={offsetReference} 
                       onChange={(e) => setOffsetReference(e.target.value)}
                       className="bg-white border border-amber-200 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-600 outline-none"
                   >
                       <option value="">Ref Sensor...</option>
                       {availableSensors.map((s: string) => <option key={s} value={s}>{s}</option>)}
                   </select>
                   <select 
                       value={offsetTarget} 
                       onChange={(e) => setOffsetTarget(e.target.value)}
                       className="bg-white border border-amber-200 rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-600 outline-none"
                   >
                       <option value="">Tgt Sensor...</option>
                       {availableSensors.map((s: string) => <option key={s} value={s}>{s}</option>)}
                   </select>
                </div>
                <div className="flex gap-2">
                    <input 
                        type="number" step="0.001"
                        value={Number.isNaN(localOffset) ? '' : localOffset}
                        onChange={(e) => setLocalOffset(parseFloat(e.target.value))}
                        className="w-[140.5px] bg-white border border-amber-200 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-amber-200"
                        placeholder="Offset (m)"
                    />
                    <button onClick={computePartialOffset} className="px-2 py-1.5 border border-amber-300 text-amber-700 bg-white rounded-lg text-[10px] font-black hover:bg-amber-100 transition-colors shadow-sm" title="Auto Align Vertical Means">AUTO</button>
                    <button onClick={applyPartialOffset} className="px-4 py-1.5 bg-amber-500 text-white rounded-lg text-xs font-bold hover:bg-amber-600 transition-colors shadow-sm uppercase tracking-tighter">FIX</button>
                </div>
                <div className="flex items-center justify-between mt-1">
                    <p className="text-[9px] text-amber-600/70 italic leading-tight">Apply to zoomed area.</p>
                    {modifiers.length > 0 && (
                        <div className="flex items-center gap-1">
                            <button onClick={undoModifier} className="text-[9px] font-bold px-1.5 py-0.5 bg-amber-200/50 text-amber-700 rounded hover:bg-amber-200 transition-colors">Undo</button>
                            <button onClick={resetModifiers} className="text-[9px] font-bold px-1.5 py-0.5 bg-rose-100 text-rose-600 rounded hover:bg-rose-200 transition-colors">Reset</button>
                        </div>
                    )}
                </div>
             </div>

             {/* Trend Analysis Settings */}
             <div className="space-y-1.5 pt-3 border-t border-slate-100">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">Trend & Sync Analysis</label>
                
                <button 
                    onClick={() => setShowCombinationModal(true)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl border transition-all ${combinationSettings.enabled ? 'bg-sky-50 border-sky-200 text-sky-600 shadow-sm' : 'bg-slate-50 border-slate-100 text-slate-500 hover:bg-slate-100'}`}
                >
                    <div className={`p-1.5 rounded-lg ${combinationSettings.enabled ? 'bg-sky-500 text-white' : 'bg-slate-200 text-slate-500'}`}>
                        <Layers size={14} />
                    </div>
                    <div className="flex flex-col items-start text-left">
                        <span className="text-[10px] font-black uppercase tracking-tight">Sensor Combination</span>
                        <span className="text-[9px] font-bold opacity-70 leading-none">{combinationSettings.enabled ? 'Active (Gap Filling)' : 'Click to combine sensors'}</span>
                    </div>
                </button>

                <div className="flex flex-col gap-2 mt-2">
                    <button 
                        onClick={() => {
                            const newVal = { ...interpolationSettings, enabled: true };
                            setInterpolationSettings(newVal);
                            runInterpolation(newVal);
                        }}
                        className="w-full py-2 bg-rose-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 hover:bg-rose-700 transition-colors shadow-sm"
                    >
                        Hitung Interpolasi
                    </button>
                    <div className="p-2 bg-rose-50/70 border border-rose-200/80 rounded-lg space-y-1.5">
                        <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-rose-900">Maks Gap Interpolasi:</span>
                            <span className="font-mono font-bold text-rose-700">
                              {interpolationSettings.maxGapMinutes <= 0 ? 'Semua Gap' : `${interpolationSettings.maxGapMinutes} mnt`}
                            </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                            {[
                              { val: 60, label: '1j' },
                              { val: 360, label: '6j' },
                              { val: 1440, label: '24j' },
                              { val: 0, label: 'Semua' }
                            ].map(opt => (
                              <button
                                key={opt.val}
                                type="button"
                                onClick={() => {
                                  const next = { ...interpolationSettings, maxGapMinutes: opt.val };
                                  setInterpolationSettings(next);
                                  if (next.enabled) {
                                    runInterpolation(next);
                                  }
                                }}
                                className={`py-1 rounded text-[10px] font-bold transition-colors ${
                                  interpolationSettings.maxGapMinutes === opt.val
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-white text-rose-800 border border-rose-200 hover:bg-rose-100'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                        </div>
                    </div>
                </div>
             </div>

             {/* Multi-sensor toggles & selection */}
             <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-center justify-between">
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Multi-Sensor Overlay</label>
                    <div className="flex gap-1 text-[9px] font-bold">
                        <button 
                            onClick={() => {
                                setVisibleSensors([...availableSensors]);
                                setHiddenLines(prev => {
                                    const next = { ...prev };
                                    availableSensors.forEach(s => { next[s] = false; });
                                    return next;
                                });
                            }}
                            className="text-sky-600 hover:underline px-1"
                        >
                            Semua
                        </button>
                        <span className="text-slate-300">|</span>
                        <button 
                            onClick={() => setVisibleSensors([])}
                            className="text-slate-500 hover:underline px-1"
                        >
                            Reset
                        </button>
                    </div>
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {availableSensors.map((s: string, idx: number) => {
                        const palette = ['#3E9BFE', '#059669', '#ff00ff', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#f97316'];
                        const color = palette[idx % palette.length];
                        const isVisible = visibleSensors.includes(s) && !hiddenLines[s];
                        const isPrimary = s === selectedSensor;
                        return (
                            <div 
                                key={s} 
                                className={cn(
                                    "flex items-center justify-between p-1.5 rounded-lg border transition-all text-xs",
                                    isPrimary ? "bg-white border-sky-400 shadow-sm" : "bg-white/70 border-slate-200 hover:bg-white"
                                )}
                            >
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                                    <span className="font-bold text-slate-700 text-[11px] truncate max-w-[85px]" title={s}>{s}</span>
                                    {isPrimary && (
                                        <span className="px-1.5 py-0.5 bg-sky-100 text-sky-700 font-black text-[8px] rounded uppercase flex-shrink-0">Utama</span>
                                    )}
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0">
                                    {!isPrimary && onSelectSensor && (
                                        <button
                                            onClick={() => onSelectSensor(s)}
                                            className="px-1.5 py-0.5 text-[9px] font-bold text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors"
                                            title="Jadikan sensor utama untuk analisis"
                                        >
                                            Pilih
                                        </button>
                                    )}
                                    <button 
                                        onClick={() => {
                                            if (!visibleSensors.includes(s)) {
                                                setVisibleSensors(prev => [...prev, s]);
                                                setHiddenLines(prev => ({ ...prev, [s]: false }));
                                            } else {
                                                setHiddenLines(prev => ({ ...prev, [s]: !prev[s] }));
                                            }
                                        }}
                                        className={cn(
                                            "px-2 py-0.5 rounded text-[9px] font-black transition-all",
                                            isVisible ? "bg-emerald-500 text-white shadow-xs" : "bg-slate-200 text-slate-500 hover:bg-slate-300"
                                        )}
                                        title={isVisible ? "Sembunyikan dari grafik" : "Tampilkan pada grafik"}
                                    >
                                        {isVisible ? 'ON' : 'OFF'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
             </div>
             {availableSensors.length > 1 && (
                 <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    <label className="flex items-center gap-2 px-2 py-1.5 bg-slate-50 rounded-lg border border-slate-100 cursor-pointer hover:bg-slate-100 transition-colors">
                       <input 
                          type="checkbox" 
                          checked={showDifferences} 
                          onChange={(e) => setShowDifferences(e.target.checked)}
                          className="w-3.5 h-3.5 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                       />
                       <div className="flex flex-col">
                          <span className="text-[10px] font-bold text-slate-700 uppercase">Tampilkan Grafik Beda Sensor</span>
                       </div>
                    </label>
                 </div>
             )}
             </div>
             )}
          </div>
      </div>

      {/* Select By Date Feature */}
      <div className="flex justify-end mb-2">
         <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
             <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1">Select By Date :</span>
             <input 
                type="datetime-local" 
                value={selectDateStart}
                className="text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 outline-none"
                onChange={(e) => {
                   const val = e.target.value;
                   setSelectDateStart(val);
                   if (val) {
                       const start = new Date(val + 'Z').getTime();
                       setZoomDomain(prev => prev ? { ...prev, start } : { start, end: records[records.length-1]?.timestamp.getTime() || start });
                   }
                }}
             />
             <span className="text-slate-400 text-xs font-bold">-</span>
             <input 
                type="datetime-local" 
                value={selectDateEnd}
                className="text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 outline-none"
                onChange={(e) => {
                   const val = e.target.value;
                   setSelectDateEnd(val);
                   if (val) {
                       const end = new Date(val + 'Z').getTime();
                       setZoomDomain(prev => prev ? { ...prev, end } : { start: records[0]?.timestamp.getTime() || end, end });
                   }
                }}
             />
             {zoomDomain && (
                <button onClick={zoomOut} className="px-2 py-1 hover:bg-slate-200 rounded bg-slate-100 text-slate-500"><X size={14}/></button>
             )}
         </div>
      </div>

      <div ref={chartRef} className="bg-white rounded-2xl border border-slate-200/90 pb-6 pt-5 px-3 sm:px-5 lg:px-6 shadow-sm relative w-full overflow-hidden">
        {/* Title for Export and UI */}
        <div className="w-full text-center pb-4 mb-4 border-b border-slate-200 relative">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-800 font-display tracking-tight uppercase">
            {title}
          </h2>
          <div className="w-16 h-1 bg-sky-500 mx-auto mt-2 rounded-full"></div>
          
          <div className="absolute top-0 right-0 flex flex-wrap items-center justify-end gap-1.5 export-exclude">
            <button 
                onClick={onReset}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors shadow-sm border border-rose-100"
                title="Reset all corrections (Offsets, Modifiers, Scaling)"
            >
                <RefreshCw size={14} />
                General Reset
            </button>
            {zoomHistory.length > 0 && (
              <button onClick={stepBackZoom} className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors shadow-sm border border-slate-200" title="Kembali ke level zoom sebelumnya">
                <Undo2 size={13} /> Zoom Back
              </button>
            )}
            {(zoomDomain || yZoomDomain || vZoom !== 1) && (
              <button onClick={zoomOut} className="px-3 py-1.5 bg-sky-100 hover:bg-sky-200 text-sky-700 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors shadow-sm border border-sky-200" title="Reset Zoom X & Y (atau double-click grafik)"><ZoomOut size={14} /> Reset Zoom</button>
            )}
            
            <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button onClick={() => setDragAction('zoom')} className={`px-2.5 py-1 text-[10px] font-bold rounded uppercase tracking-wider transition-colors flex items-center gap-1 ${dragAction === 'zoom' ? 'bg-white shadow-sm text-sky-700' : 'text-slate-500 hover:text-slate-700'}`} title="Drag kotak pada grafik untuk Zoom Window (X & Y)"><Scan size={11} /> Zoom Window</button>
              <button onClick={() => setDragAction('pan')} className={`px-2.5 py-1 text-[10px] font-bold rounded uppercase tracking-wider transition-colors flex items-center gap-1 ${dragAction === 'pan' ? 'bg-white shadow-sm text-sky-700' : 'text-slate-500 hover:text-slate-700'}`} title="Geser tampilan grafik"><Move size={11} /> Geser</button>
              <button onClick={() => setDragAction('delete')} className={`px-2.5 py-1 text-[10px] font-bold rounded uppercase tracking-wider transition-colors ${dragAction === 'delete' ? 'bg-rose-500 shadow-sm text-white' : 'text-slate-500 hover:text-slate-700'}`}>Delete</button>
            </div>

            {modifiers.length > 0 && (
              <button onClick={undoModifier} className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-600 text-xs font-bold rounded-lg flex items-center gap-1 transition-colors shadow-sm border border-amber-200">
                Undo Delete/Mod
              </button>
            )}
            
            <button onClick={() => handleDownload('png')} className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors"><Download size={14} /> PNG</button>
            <button onClick={() => handleDownload('jpeg')} className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors"><Download size={14} /> JPG</button>
            <button onClick={() => handleDownload('pdf')} className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors"><Download size={14} /> PDF</button>
          </div>
        </div>

        {/* Interactive Sensor & Line Toggle Bar on Dashboard Chart */}
        <div className="mb-4 pb-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 export-exclude bg-slate-50/70 p-3 rounded-xl border">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Layers size={13} className="text-slate-400" />
              Plot Sensor:
            </span>
            {availableSensors.map((s: string, idx: number) => {
              const palette = ['#3E9BFE', '#059669', '#ff00ff', '#7c3aed', '#0891b2', '#db2777', '#4b5563', '#1e40af'];
              const color = palette[idx % palette.length];
              const isVisible = visibleSensors.includes(s) && !hiddenLines[s];
              const isPrimary = s === selectedSensor;
              return (
                <div key={s} className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
                  <button
                    onClick={() => {
                      if (!visibleSensors.includes(s)) {
                        setVisibleSensors((prev: string[]) => [...prev, s]);
                        setHiddenLines(prev => ({ ...prev, [s]: false }));
                      } else {
                        setHiddenLines(prev => ({ ...prev, [s]: !prev[s] }));
                      }
                    }}
                    className={cn(
                      "px-2.5 py-1 text-[11px] font-bold flex items-center gap-1.5 transition-all",
                      isVisible ? "text-slate-800" : "text-slate-400 opacity-40 line-through bg-slate-100"
                    )}
                    title={`Klik untuk toggle visibilitas sensor ${s}`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: isVisible ? color : '#94a3b8' }} />
                    <span>{s}</span>
                  </button>
                  {isPrimary ? (
                    <span className="px-2 py-1 bg-sky-500 text-white text-[9px] font-black uppercase tracking-tight" title="Sensor Utama Analisis">
                      Utama
                    </span>
                  ) : onSelectSensor ? (
                    <button
                      onClick={() => onSelectSensor(s)}
                      className="px-2 py-1 bg-slate-100 hover:bg-sky-100 text-slate-600 hover:text-sky-700 text-[9px] font-bold uppercase transition-colors border-l border-slate-200"
                      title="Klik untuk jadikan Sensor Utama (Analisis)"
                    >
                      Pilih
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Garis Analisis:</span>
            {[
              { key: 'filtered', label: 'Valid', color: '#ec7017' },
              { key: 'predictedLevel', label: 'Predicted', color: '#0a0a0a' },
              { key: 'trendline', label: 'Sea Level Trend', color: '#ef4444' },
              { key: 'combined', label: 'Combined', color: '#F5BF03' },
              { key: 'interpolated', label: 'Interpolated', color: '#800000' }
            ].map(item => {
              const isHidden = !!hiddenLines[item.key];
              return (
                <button
                  key={item.key}
                  onClick={() => setHiddenLines(prev => ({ ...prev, [item.key]: !prev[item.key] }))}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1.5",
                    !isHidden 
                      ? "bg-white border-slate-300 text-slate-700 shadow-xs" 
                      : "bg-slate-100 border-slate-200 text-slate-400 opacity-40 line-through"
                  )}
                  title={`Klik untuk toggle garis ${item.label}`}
                >
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: !isHidden ? item.color : '#94a3b8' }} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div 
            ref={chartScrollRef}
            className="relative h-[600px] sm:h-[650px] lg:h-[700px] 2xl:h-[760px] w-full mt-[-5px] group bg-white pt-2 pb-4"
            onMouseDown={(e) => {
                if (e.button !== 0 || contextMenu || !records.length) return;
                if (dragAction !== 'zoom' && dragAction !== 'pan') return;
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
          {contextMenu && (
            <div 
              className="fixed z-[9999] bg-[#f8fafc] rounded-xl shadow-2xl border border-slate-200 py-1.5 w-[236px] text-[12px] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              style={{ top: contextMenu.y, left: contextMenu.x }}
              onClick={(e) => e.stopPropagation()}
            >
              <button 
                className="w-full text-left px-4 py-2.5 font-bold text-sky-700 bg-sky-50/80 hover:bg-sky-100 hover:text-sky-900 transition-colors flex items-center gap-2.5 border-b border-slate-200/80"
                onClick={() => {
                  if (onNavigateToValidate) {
                    onNavigateToValidate();
                  }
                  setContextMenu(null);
                }}
              >
                <Search size={14} className="text-sky-600" />
                <span>Buka Panel Validate</span>
              </button>

              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  setShowCombinationModal(true);
                  setContextMenu(null);
                }}
              >
                <Layers size={14} className="text-sky-600" />
                <span>Sensor Combination</span>
              </button>

              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-rose-100 hover:text-rose-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  const newVal = { ...interpolationSettings, enabled: true };
                  setInterpolationSettings(newVal);
                  runInterpolation(newVal);
                  setContextMenu(null);
                }}
              >
                <Waves size={14} className="text-rose-600" />
                <span>Hitung Interpolasi</span>
              </button>

              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors flex items-center gap-2"
                onClick={() => {
                  handleOpenDbExportModal();
                  setContextMenu(null);
                }}
              >
                <Database size={14} className="text-emerald-600" />
                <span>Ekspor ke basisdata</span>
              </button>

              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2 border-t border-slate-100"
                onClick={() => {
                  handleCalculateMSL();
                  setContextMenu(null);
                }}
              >
                <span>Hitung Muka Laut Rerata</span>
              </button>
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors flex items-center justify-between gap-2"
                onClick={() => {
                  handleFitToPrediction();
                  setContextMenu(null);
                }}
              >
                <span className="flex items-center gap-2">
                  <TrendingUp size={14} className="text-indigo-600 shrink-0" />
                  <span>Fitting ke prediksi</span>
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                  {zoomDomain ? 'Zoom' : 'Semua'}
                </span>
              </button>
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-rose-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  onReset();
                  setContextMenu(null);
                }}
              >
                <span>General Reset</span>
              </button>
              {(zoomDomain || yZoomDomain || vZoom !== 1) && (
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  zoomOut();
                  setContextMenu(null);
                }}
              >
                <span>Reset Zoom</span>
              </button>
              )}
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-rose-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  let startMs, endMs;
                  if (zoomDomain) {
                      startMs = zoomDomain.start;
                      endMs = zoomDomain.end;
                  } else if (records.length > 0) {
                      startMs = records[0].timestamp.getTime();
                      endMs = records[records.length - 1].timestamp.getTime();
                  }
                  if (startMs !== undefined && endMs !== undefined) {
                      const newMods = [...modifiers, { startMs, endMs, sensor: selectedSensor, offset: 0, scale: 1, action: 'delete' as const }];
                      setModifiers(newMods);
                      runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods, isDeTiding);
                  }
                  setContextMenu(null);
                }}
              >
                <span>Delete</span>
              </button>
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-sky-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  setDragAction('pan');
                  setContextMenu(null);
                }}
              >
                <span>Geser</span>
              </button>
              {modifiers.length > 0 && (
              <button 
                className="w-full text-left px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 hover:text-amber-600 transition-colors flex items-center gap-2"
                onClick={() => {
                  undoModifier();
                  setContextMenu(null);
                }}
              >
                <span>Undo Delete/Mod</span>
              </button>
              )}
            </div>
          )}
          {dragAction === 'delete' && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-rose-50 border border-rose-200 px-4 py-2 rounded-full shadow-lg z-20 flex items-center gap-2 animate-in slide-in-from-top duration-300">
               <Trash2 size={16} className="text-rose-600" />
               <span className="text-[10px] font-black text-rose-700 uppercase tracking-widest">Delete Mode Aktif: Klik atau Drag untuk menghapus data</span>
               <button onClick={() => setDragAction('zoom')} className="ml-2 hover:bg-rose-200 p-1 rounded-full transition-colors" title="Batal (Kembali ke Zoom)">
                  <X size={14} className="text-rose-700" />
               </button>
            </div>
          )}
          {dragAction === 'pan' && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-sky-50 border border-sky-200 px-4 py-2 rounded-full shadow-lg z-20 flex items-center gap-2 animate-in slide-in-from-top duration-300">
               <span className="text-[10px] font-black text-sky-700 uppercase tracking-widest">Geser Mode Aktif: Drag pointer mouse (Move shape) untuk menggeser grafik</span>
               <button onClick={() => setDragAction('zoom')} className="ml-2 hover:bg-sky-200 p-1 rounded-full transition-colors" title="Batal (Kembali ke Zoom)">
                  <X size={14} className="text-sky-700" />
               </button>
            </div>
          )}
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

          <div className="export-exclude absolute right-2 top-2 flex flex-col gap-1 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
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
            <ComposedChart 
                className="ml-0 mt-[-30px] pl-0 pt-0"
                data={displayData} 
                margin={{ bottom: 10, left: 20, right: 110, top: 20 }} 
                style={{ cursor: dragAction === 'pan' ? (isPanningChart ? 'grabbing' : 'grab') : (dragAction === 'delete' ? 'copy' : 'crosshair'), userSelect: 'none' }}
                onMouseDown={(e: any) => {
                    if (dragAction === 'delete' && e && e.activeLabel) {
                        setRefAreaLeft(e.activeLabel);
                    }
                }}
                onMouseMove={(e: any) => {
                    if (dragAction === 'delete' && refAreaLeft && e && e.activeLabel) {
                        setRefAreaRight(e.activeLabel);
                    }
                }}
                onMouseUp={() => {
                   if (dragAction === 'delete') {
                       handleDragAction();
                   }
                }}
                onClick={(e: any) => {
                    if (dragAction === 'delete' && e && e.activeLabel) {
                        const ts = Number(e.activeLabel);
                        if (!isNaN(ts)) {
                            const newMods = [...modifiers, { startMs: ts, endMs: ts, sensor: selectedSensor, offset: 0, scale: 1, action: 'delete' as const }];
                            setModifiers(newMods);
                            runAnalysis(rawData, selectedSensor, verticalOffset, timeOffset, newMods, isDeTiding);
                        }
                    }
                }}
            >
              <CartesianGrid fill="transparent" strokeDasharray="3 3" vertical={true} stroke="#f1f5f9" />
              <XAxis 
                dataKey="timeMs" 
                type="number"
                scale="time"
                domain={zoomDomain ? [zoomDomain.start, zoomDomain.end] : ['dataMin', 'dataMax']}
                allowDataOverflow
                tick={<CustomXAxisTick />}
                minTickGap={30}
                axisLine={false} 
                tickMargin={10}
                height={65}
                label={{ value: 'Waktu (UTC)', position: 'insideBottom', offset: -15, style: { fontSize: '14px', fontWeight: 'bold', fill: '#475569' } }}
              />
              <YAxis 
                tickFormatter={(val: number) => val.toFixed(3)}
                label={{ value: 'Tinggi Muka Laut (m)', angle: -90, position: 'insideLeft', offset: -5, style: { fontSize: '14px', fontWeight: 'bold', fill: '#475569' } }}
                tick={{fontSize: 9, fill:'#64748b'}} 
                axisLine={false} 
                domain={yDomain}
                allowDataOverflow
                width={80}
              />
              <Tooltip 
                cursor={{ stroke: '#94a3b8', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                content={({ active, payload, label }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-white/95 backdrop-blur-sm border border-slate-200 p-3 rounded-xl shadow-lg ring-1 ring-black/5 pointer-events-none min-w-[200px]">
                        <p className="font-bold text-slate-700 text-xs mb-2 pb-2 border-b border-slate-100">Waktu: {formatUTC(new Date(Number(label)), 'dd/MM/yyyy HH:mm:ss')}</p>
                        <div className="space-y-2 w-full">
                          {data.filtered !== undefined && !isNaN(data.filtered) && (
                              <div className="flex items-center justify-between gap-6 text-[11px]">
                                <div className="flex items-center gap-2">
                                  <div className="w-2.5 h-2.5 rounded-sm bg-[#ec7017]" />
                                  <span className="font-semibold text-slate-600">Valid</span>
                                </div>
                                <span className="font-bold text-slate-800 font-mono">
                                  {data.filtered.toFixed(3)} m
                                </span>
                              </div>
                          )}

                          {data.predictedLevel !== undefined && !isNaN(data.predictedLevel) && (
                              <div className="flex items-center justify-between gap-6 text-[11px]">
                                <div className="flex items-center gap-2">
                                  <div className="w-2.5 h-2.5 rounded-sm bg-[#0a0a0a]" />
                                  <span className="font-semibold text-slate-600">Predicted</span>
                                </div>
                                <span className="font-bold text-slate-800 font-mono">
                                  {data.predictedLevel.toFixed(3)} m
                                </span>
                              </div>
                          )}

                          {data.combined !== undefined && !isNaN(data.combined) && (
                            <div className="flex items-center justify-between gap-6 text-[11px]">
                              <div className="flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-sm bg-[#F5BF03]" />
                                <span className="font-semibold text-slate-600">Combined</span>
                              </div>
                              <span className="font-bold text-slate-800 font-mono">
                                {typeof data.combined === 'number' ? data.combined.toFixed(3) : 'NaN'} m
                              </span>
                            </div>
                          )}

                          {data.interpolated !== undefined && !isNaN(data.interpolated) && (
                            <div className="flex items-center justify-between gap-6 text-[11px]">
                              <div className="flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-sm bg-[#800000]" />
                                <span className="font-semibold text-slate-600">Interpolated</span>
                              </div>
                              <span className="font-bold text-slate-800 font-mono">
                                {typeof data.interpolated === 'number' ? data.interpolated.toFixed(3) : 'NaN'} m
                              </span>
                            </div>
                          )}
                          
                          {visibleSensors.map((s, idx) => {
                             const palette = ['#3E9BFE', '#059669', '#ff00ff', '#7c3aed', '#0891b2', '#db2777', '#4b5563', '#1e40af'];
                             const color = palette[availableSensors.indexOf(s) % palette.length];
                             return (
                               <div key={s} className="flex items-center justify-between gap-6 text-[11px]">
                                 <div className="flex items-center gap-2">
                                   <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: color }} />
                                   <span className="font-semibold text-slate-600">{s} (Raw)</span>
                                 </div>
                                 <span className="font-bold text-slate-800 font-mono">
                                   {typeof data.allSamples?.[s] === 'number' ? data.allSamples[s].toFixed(3) : 'NaN'} m
                                 </span>
                               </div>
                             );
                          })}

                          {data.trendline !== undefined && !isNaN(data.trendline) && (
                              <div className="flex items-center justify-between gap-6 text-[11px]">
                                <div className="flex items-center gap-2">
                                  <div className="w-2.5 h-2.5 rounded-sm bg-[#ef4444]" />
                                  <span className="font-semibold text-slate-600">Sea Level Trend</span>
                                </div>
                                <span className="font-bold text-slate-800 font-mono">
                                  {data.trendline.toFixed(3)} m
                                </span>
                              </div>
                          )}
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Legend 
                verticalAlign="top" 
                height={50} 
                wrapperStyle={{fontSize: '10px', textTransform: 'uppercase', fontWeight: 'bold', cursor: 'pointer', paddingBottom: '20px'}} 
                onClick={handleLegendClick}
                formatter={(value: string) => {
                  let isHidden = false;
                  if (value === "Valid") isHidden = !!hiddenLines["filtered"];
                  else if (value === "Predicted") isHidden = !!hiddenLines["predictedLevel"];
                  else if (value === "Combined") isHidden = !!hiddenLines["combined"];
                  else if (value === "Interpolated") isHidden = !!hiddenLines["interpolated"];
                  else if (value === "Sea Level Trend") isHidden = !!hiddenLines["trendline"];
                  else if (availableSensors.includes(value)) {
                    isHidden = !visibleSensors.includes(value) || !!hiddenLines[value];
                  }
                  return (
                    <span className={cn("transition-all select-none", isHidden ? "line-through text-slate-400 opacity-40" : "text-slate-700")}>
                      {value} {value === selectedSensor ? "(Utama)" : ""}
                    </span>
                  );
                }}
              />
              
              {datums && (
                <>
                  <ReferenceLine 
                    y={datums.hat} 
                    ifOverflow="hidden"
                    label={{ position: 'right', value: `HAT (${datums.hat.toFixed(3)} m)`, fontSize: 10, fontWeight: 700, fill: '#64748b' }} 
                    stroke="#64748b" 
                    strokeDasharray="4 4" 
                    strokeWidth={1.5}
                  />
                  <ReferenceLine 
                    y={datums.lat} 
                    ifOverflow="hidden"
                    label={{ position: 'right', value: `LAT (${datums.lat.toFixed(3)} m)`, fontSize: 10, fontWeight: 700, fill: '#64748b' }} 
                    stroke="#64748b" 
                    strokeDasharray="4 4" 
                    strokeWidth={1.5}
                  />
                  <ReferenceLine 
                    y={z0} 
                    ifOverflow="hidden"
                    label={{ position: 'right', value: `MSL (${z0.toFixed(3)} m)`, fontSize: 10, fontWeight: 700, fill: '#0284c7' }} 
                    stroke="#0284c7" 
                    strokeDasharray="5 5" 
                    strokeWidth={1.5}
                    opacity={0.8} 
                  />
                </>
              )}

              {moonEvents.map((me, i) => (
                <ReferenceLine key={i} x={me.time} ifOverflow="hidden" stroke="none" label={{ position: 'top', value: me.symbol, fontSize: 18 }} />
              ))}
              
              {dragAction === 'delete' && refAreaLeft && refAreaRight ? (
                <ReferenceArea x1={refAreaLeft} x2={refAreaRight} strokeOpacity={0.3} fill="#ef4444" fillOpacity={0.18} />
              ) : null}

              {availableSensors.map((sensor, idx) => {
                  const palette = ['#3E9BFE', '#059669', '#ff00ff', '#7c3aed', '#0891b2', '#db2777', '#4b5563', '#1e40af'];
                  const color = palette[idx % palette.length];
                  if (!visibleSensors.includes(sensor)) return null;
                  return (
                    <Line 
                      key={sensor}
                      hide={hiddenLines[sensor]} 
                      dataKey={`allSamples.${sensor}`}
                      stroke={color}
                      strokeWidth={1.5}
                      dot={renderLineDot(color, displayData.length <= 720)}
                      activeDot={{ r: 3, fill: color }}
                      type="monotone"
                      name={sensor} 
                      isAnimationActive={false} 
                      connectNulls={false}
                    />
                  );
              })}
              <Line hide={hiddenLines.predictedLevel} type="monotone" dataKey="predictedLevel" stroke="#0a0a0a" strokeWidth={1.5} dot={renderLineDot('#0a0a0a', false)} name="Predicted" isAnimationActive={false} connectNulls={false} />
              <Line hide={hiddenLines.trendline} type="monotone" dataKey="trendline" stroke="#ef4444" strokeWidth={2} strokeDasharray="5 5" dot={false} name="Sea Level Trend" isAnimationActive={false} connectNulls={false} />
              <Line hide={hiddenLines.interpolated} type="monotone" dataKey="interpolated" stroke="#800000" strokeWidth={2} dot={renderLineDot('#800000', false)} name="Interpolated" isAnimationActive={false} connectNulls={false} />
              <Line hide={hiddenLines.combined} type="monotone" dataKey="combined" stroke="#F5BF03" strokeWidth={2} dot={renderLineDot('#F5BF03', false)} name="Combined" isAnimationActive={false} connectNulls={false} />
              <Line hide={hiddenLines.filtered} type="monotone" dataKey="filtered" stroke="#ec7017" strokeOpacity={0.80} strokeWidth={2.5} dot={renderLineDot('#ec7017', false, 0.8)} name="Valid" isAnimationActive={false} />
              
              <Brush 
                {...{data: brushData} as any}
                dataKey="timeMs" 
                tickFormatter={(val: number) => formatUTC(new Date(val), 'MMM yyyy')}
                height={30} 
                stroke="#cbd5e1" 
                travellerWidth={10} 
                fill="#f8fafc" 
                onChange={(e: any) => {
                  if (e && e.startIndex !== undefined && e.endIndex !== undefined) {
                    const startMs = brushData[e.startIndex]?.timeMs;
                    const endMs = brushData[e.endIndex]?.timeMs;
                    if (startMs && endMs) {
                      setZoomDomain({ start: startMs, end: endMs });
                    }
                  }
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        
        {showDifferences && availableSensors.length > 1 && (
            <div className="mt-6 border-t border-slate-100 pt-6">
                <h4 className="text-sm font-black text-slate-700 uppercase tracking-widest text-center mb-4">Grafik Selisih Sensor (m)</h4>
                <div className="relative h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={displayData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis 
                                dataKey="timeMs" 
                                type="number" 
                                domain={['dataMin', 'dataMax']} 
                                tick={<CustomXAxisTick />}
                                height={45}
                            />
                            <YAxis stroke="#94a3b8" fontSize={10} width={45} tickFormatter={(val) => val.toFixed(2)} />
                            <Tooltip
                                labelFormatter={(label: number) => formatUTC(new Date(label), 'dd MMM yyyy HH:mm:ss')}
                                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                itemStyle={{ fontSize: '11px', fontWeight: 'bold' }}
                                formatter={(val: number, name: string) => [val.toFixed(3) + ' m', name]}
                            />
                            <Legend 
                                wrapperStyle={{ paddingTop: '10px', fontSize: '10px', cursor: 'pointer' }}
                                onClick={handleLegendClick}
                            />
                            {(() => {
                                const diffLines = [];
                                const palette = ['#dc2626', '#d97706', '#65a30d', '#0891b2', '#4f46e5', '#db2777'];
                                let colorIdx = 0;
                                for (let i = 0; i < availableSensors.length; i++) {
                                    for (let j = i + 1; j < availableSensors.length; j++) {
                                        const s1 = availableSensors[i];
                                        const s2 = availableSensors[j];
                                        const lineName = `${s1} - ${s2}`;
                                        const color = palette[colorIdx % palette.length];
                                        colorIdx++;
                                        diffLines.push(
                                            <Line 
                                                key={`diff_${s1}_${s2}`}
                                                hide={hiddenLines[lineName]}
                                                type="monotone" 
                                                dataKey={(d: any) => {
                                                    if (!validCache) return null;
                                                    const idx = d.originalIndex;
                                                    const arr1 = validCache[s1];
                                                    const arr2 = validCache[s2];
                                                    const v1 = arr1 && idx < arr1.length ? arr1[idx] : NaN;
                                                    const v2 = arr2 && idx < arr2.length ? arr2[idx] : NaN;
                                                    if (!isNaN(v1) && !isNaN(v2)) {
                                                        return v1 - v2;
                                                    }
                                                    return null;
                                                }}
                                                name={lineName}
                                                stroke={color}
                                                strokeWidth={1.5}
                                                dot={renderLineDot(color, false)}
                                                isAnimationActive={false}
                                            />
                                        );
                                    }
                                }
                                return diffLines;
                            })()}
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            </div>
        )}

        {!isExporting && (
          <div className="flex items-center gap-2 justify-center mt-2 mb-2 export-exclude">
               <div className="px-2 py-0.5 bg-slate-100 text-slate-400 text-[9px] font-bold rounded uppercase tracking-widest whitespace-nowrap">Visual Optimization: Hourly Sampling Active</div>
          </div>
        )}
      </div>

        {/* --- MSL Result Modal --- */}
        {mslResult && (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            Hasil Hitung MSL
                        </h3>
                        <button onClick={() => setMslResult(null)} className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 p-2 rounded-xl transition-colors">
                            <X size={18} />
                        </button>
                    </div>
                    <div className="p-8 flex flex-col items-center justify-center text-center">
                        {mslResult.includes(' | ') ? (
                            <>
                                <div className="text-base font-bold text-slate-600 mb-2">{mslResult.split(':')[0]}:</div>
                                <div className="text-3xl font-black text-sky-600 font-mono tracking-tight mb-4">
                                    {mslResult.split('|')[0].split(':')[1]?.trim() || mslResult.split('|')[0]}
                                </div>
                                <div className="text-sm font-bold text-slate-500">{mslResult.split('|')[1].split(':')[0]?.trim()}:</div>
                                <div className="text-xl font-black text-emerald-600 font-mono tracking-tight">
                                    {mslResult.split('|')[1].split(':')[1]?.trim()}
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="text-base font-bold text-slate-600 mb-2">{mslResult.split(':')[0]}:</div>
                                <div className="text-3xl font-black text-sky-600 font-mono tracking-tight">
                                    {mslResult.split(':')[1]?.trim() || mslResult}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>
        )}

        {/* --- Fitting to Prediction Result Modal --- */}
        {fitResult && (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200">
                    <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/70">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            <TrendingUp size={16} className="text-indigo-600" />
                            <span>Fitting ke Prediksi</span>
                        </h3>
                        <button onClick={() => setFitResult(null)} className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 p-2 rounded-xl transition-colors">
                            <X size={18} />
                        </button>
                    </div>
                    <div className="p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold border border-indigo-100">
                                {fitResult.scopeLabel}
                            </span>
                            <span className="font-mono font-bold text-slate-600">{fitResult.sensor}</span>
                        </div>
                        {fitResult.success ? (
                            <>
                                {fitResult.sourceLabel && (
                                    <div className="text-[11px] font-semibold text-slate-500">
                                        Acuan prediksi: <span className="text-slate-700 font-bold">{fitResult.sourceLabel}</span>
                                    </div>
                                )}
                                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                                    <div>
                                        <div className="text-[11px] font-bold text-slate-500 uppercase">Rerata Pengamatan</div>
                                        <div className="text-base font-black text-sky-600 font-mono">{fitResult.obsMean?.toFixed(4)} m</div>
                                    </div>
                                    <div>
                                        <div className="text-[11px] font-bold text-slate-500 uppercase">Rerata Prediksi</div>
                                        <div className="text-base font-black text-emerald-600 font-mono">{fitResult.predMean?.toFixed(4)} m</div>
                                    </div>
                                </div>
                                <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4 text-center">
                                    <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider mb-1">
                                        Offset Diterapkan (Prediksi - Pengamatan)
                                    </div>
                                    <div className="text-2xl font-black text-indigo-700 font-mono">
                                        {(fitResult.offset ?? 0) >= 0 ? `+${(fitResult.offset ?? 0).toFixed(4)}` : (fitResult.offset ?? 0).toFixed(4)} m
                                    </div>
                                </div>
                                {fitResult.message && (
                                    <p className="text-xs font-medium text-slate-600 text-center">{fitResult.message}</p>
                                )}
                            </>
                        ) : (
                            <p className="text-sm font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-2xl p-4">
                                {fitResult.message}
                            </p>
                        )}
                        <div className="flex justify-end pt-1">
                            <button
                                onClick={() => setFitResult(null)}
                                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
                            >
                                Jalankan
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* --- Database Export Modal (Table validdata / validdata2) --- */}
        {showDbExportModal && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
              {/* Modal Header */}
              <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-50/70 via-teal-50/40 to-slate-50">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-emerald-600 text-white rounded-2xl shadow-sm">
                    <Database size={22} />
                  </div>
                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-slate-800 font-display tracking-tight flex items-center gap-2">
                      Ekspor ke Basis Data
                      <span className="text-xs px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-mono font-bold rounded-lg">{dbTargetTable}</span>
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Pilih data untuk diekspor ke tabel SQL <code className="font-mono text-emerald-700 font-bold">{dbTargetTable}</code> (Maks. 3 Sensor, 1 Combined, 1 Interpolated).
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowDbExportModal(false)} 
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Modal Scrollable Body */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 text-xs">

                {/* Target Table Selector */}
                <div className="p-3.5 bg-slate-50/90 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Pilih Tabel SQL Tujuan</span>
                    {isDbConnected && (
                      <span className="text-[10px] font-mono text-slate-500">
                        {isLoadingSchema
                          ? 'Memeriksa skema tabel...'
                          : liveTableSchema && liveTableSchema.table === dbTargetTable
                            ? liveTableSchema.exists
                              ? `Skema MySQL terdeteksi (${liveTableSchema.columns.length} kolom)`
                              : `Tabel '${dbTargetTable}' belum ada (akan dibuat otomatis)`
                            : `Template standar ${dbTargetTable}`}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDbTargetTable('validdata2');
                        setDbValidationMsg('');
                        setDirectExportSuccess(null);
                        setDirectExportError(null);
                        if (isDbConnected) fetchTargetTableSchema('validdata2');
                      }}
                      className={cn(
                        "p-3 rounded-xl border text-left transition-all",
                        dbTargetTable === 'validdata2'
                          ? "bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300 text-emerald-950"
                          : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-black text-xs">validdata2</span>
                        {dbTargetTable === 'validdata2' && (
                          <span className="text-[9px] font-bold px-2 py-0.5 bg-emerald-600 text-white rounded-full">Dipilih</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1 leading-snug">
                        Kolom: <span className="font-mono">RecId, StationId, TimeStamp, combination, Interpolation, Sensor1..3, Source, Operator, Remark</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDbTargetTable('validdata');
                        setDbValidationMsg('');
                        setDirectExportSuccess(null);
                        setDirectExportError(null);
                        if (isDbConnected) fetchTargetTableSchema('validdata');
                      }}
                      className={cn(
                        "p-3 rounded-xl border text-left transition-all",
                        dbTargetTable === 'validdata'
                          ? "bg-sky-50 border-sky-400 ring-1 ring-sky-300 text-sky-950"
                          : "bg-white border-slate-200 hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-black text-xs">validdata</span>
                        {dbTargetTable === 'validdata' && (
                          <span className="text-[9px] font-bold px-2 py-0.5 bg-sky-600 text-white rounded-full">Dipilih</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1 leading-snug">
                        Kolom: <span className="font-mono">recID (Kode+TS), StationID, TimeStamp, Sensor1..3, Intp, combination, Prediction, CreateData/By, Last_Update/By</span>
                      </div>
                    </button>
                  </div>
                </div>
                
                {/* Live MySQL Database Connection Banner */}
                {isDbConnected ? (
                  <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-emerald-900 shadow-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-emerald-600 text-white rounded-xl shadow-xs">
                        <CheckCircle2 size={16} />
                      </div>
                      <div>
                        <div className="font-black text-xs flex items-center gap-2">
                          <span>Terhubung ke Basis Data MySQL</span>
                          <span className="px-2 py-0.5 text-[9px] bg-emerald-200 text-emerald-900 rounded-full font-mono font-black tracking-wide">ONLINE</span>
                        </div>
                        <div className="text-[10px] text-emerald-700 font-mono mt-0.5">
                          Host: <span className="font-bold">{dbCredentials?.host || 'Server .env'}:{dbCredentials?.port || '3306'}</span> &bull; Tabel: <span className="font-bold">{dbTargetTable}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => checkDbConnectionStatus(true, dbTargetTable)}
                      disabled={isCheckingDbConn}
                      title="Uji ulang status koneksi ke MySQL"
                      className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-[10px] font-bold shadow-xs transition-colors flex items-center gap-1.5 self-end sm:self-center shrink-0"
                    >
                      <RotateCw size={12} className={cn(isCheckingDbConn && "animate-spin text-emerald-600")} />
                      <span>{isCheckingDbConn ? 'Memeriksa...' : 'Cek Status'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-slate-700 shadow-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-amber-500 text-white rounded-xl shadow-xs">
                        <AlertCircle size={16} />
                      </div>
                      <div>
                        <div className="font-black text-xs text-slate-800 flex items-center gap-2">
                          <span>Belum Terhubung ke Basis Data MySQL</span>
                          <span className="px-2 py-0.5 text-[9px] bg-slate-200 text-slate-700 rounded-full font-mono font-black tracking-wide">OFFLINE</span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Fitur ekspor langsung aktif jika Anda telah terhubung ke database di panel Connect.
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      <button
                        onClick={() => checkDbConnectionStatus(true)}
                        disabled={isCheckingDbConn}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-[10px] font-bold shadow-xs transition-colors flex items-center gap-1.5"
                      >
                        <RotateCw size={12} className={cn(isCheckingDbConn && "animate-spin text-sky-600")} />
                        <span>{isCheckingDbConn ? 'Memeriksa...' : 'Tes Koneksi'}</span>
                      </button>
                      {onNavigateToConnect && (
                        <button
                          onClick={() => {
                            setShowDbExportModal(false);
                            onNavigateToConnect();
                          }}
                          className="px-2.5 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-[10px] font-bold shadow-xs transition-colors flex items-center gap-1.5"
                        >
                          <Server size={12} />
                          <span>Panel Connect</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Direct Export Success Message */}
                {directExportSuccess && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3.5 rounded-2xl flex items-center justify-between gap-2 text-xs font-bold animate-in slide-in-from-top-1 shadow-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                      <span>{directExportSuccess}</span>
                    </div>
                    <button onClick={() => setDirectExportSuccess(null)} className="text-emerald-600 hover:text-emerald-900 p-1 rounded-lg">
                      <X size={15} />
                    </button>
                  </div>
                )}

                {/* Direct Export Error Message */}
                {directExportError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-900 p-3.5 rounded-2xl flex items-center justify-between gap-2 text-xs font-bold animate-in slide-in-from-top-1 shadow-xs">
                    <div className="flex items-center gap-2">
                      <AlertCircle size={18} className="text-rose-600 shrink-0" />
                      <span>{directExportError}</span>
                    </div>
                    <button onClick={() => setDirectExportError(null)} className="text-rose-600 hover:text-rose-900 p-1 rounded-lg">
                      <X size={15} />
                    </button>
                  </div>
                )}
                
                {/* Validation Message Box if any */}
                {dbValidationMsg && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-900 p-3 rounded-xl flex items-center gap-2 text-xs font-bold animate-in slide-in-from-top-1">
                    <AlertCircle size={16} className="text-amber-600 shrink-0" />
                    <span>{dbValidationMsg}</span>
                  </div>
                )}

                {/* Status Quota Badges */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className={cn(
                    "p-3 rounded-2xl border transition-all flex flex-col items-center text-center",
                    selectedSensorKeys.length > 0 ? "bg-sky-50 border-sky-200 text-sky-900" : "bg-slate-50 border-slate-200 text-slate-500"
                  )}>
                    <span className="text-[10px] font-black uppercase tracking-wider">Sensor (Raw/Valid)</span>
                    <span className="text-lg font-black font-mono mt-0.5">{selectedSensorKeys.length} / 3</span>
                    <span className="text-[9px] text-slate-400 font-medium">Mapped to Sensor1..3</span>
                  </div>

                  <div className={cn(
                    "p-3 rounded-2xl border transition-all flex flex-col items-center text-center",
                    selectedCombinedKeys.length > 0 ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-slate-50 border-slate-200 text-slate-500"
                  )}>
                    <span className="text-[10px] font-black uppercase tracking-wider">Combined Data</span>
                    <span className="text-lg font-black font-mono mt-0.5">{selectedCombinedKeys.length} / 1</span>
                    <span className="text-[9px] text-slate-400 font-medium">Mapped to combination</span>
                  </div>

                  <div className={cn(
                    "p-3 rounded-2xl border transition-all flex flex-col items-center text-center",
                    selectedInterpolatedKeys.length > 0 ? "bg-rose-50 border-rose-200 text-rose-900" : "bg-slate-50 border-slate-200 text-slate-500"
                  )}>
                    <span className="text-[10px] font-black uppercase tracking-wider">Interpolated Data</span>
                    <span className="text-lg font-black font-mono mt-0.5">{selectedInterpolatedKeys.length} / 1</span>
                    <span className="text-[9px] text-slate-400 font-medium">Mapped to {dbTargetTable === 'validdata' ? 'Intp' : 'Interpolation'}</span>
                  </div>
                </div>

                {/* Mapping Overview Card */}
                <div className="p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-2">
                  <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider flex items-center justify-between">
                    <span>Pemetaan Kolom Tabel SQL ({dbTargetTable}):</span>
                    <span className="font-mono text-[9px] text-slate-400">
                      {dbTargetTable === 'validdata'
                        ? `recID: ${extractStationNumericCode(dbStationId || resolveDefaultStationId())} + YYYYMMDDHHmmss`
                        : 'MySQL Schema Engine: MyISAM'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-[11px]">
                    <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
                      <div className="text-[9px] font-bold text-slate-400 uppercase">Sensor1</div>
                      <div className="font-mono font-bold text-sky-700 truncate mt-0.5" title={selectedSensorKeys[0] || 'NULL'}>
                        {selectedSensorKeys[0] || <span className="text-slate-300 font-normal">NULL</span>}
                      </div>
                    </div>
                    <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
                      <div className="text-[9px] font-bold text-slate-400 uppercase">Sensor2</div>
                      <div className="font-mono font-bold text-sky-700 truncate mt-0.5" title={selectedSensorKeys[1] || 'NULL'}>
                        {selectedSensorKeys[1] || <span className="text-slate-300 font-normal">NULL</span>}
                      </div>
                    </div>
                    <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
                      <div className="text-[9px] font-bold text-slate-400 uppercase">Sensor3</div>
                      <div className="font-mono font-bold text-sky-700 truncate mt-0.5" title={selectedSensorKeys[2] || 'NULL'}>
                        {selectedSensorKeys[2] || <span className="text-slate-300 font-normal">NULL</span>}
                      </div>
                    </div>
                    <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
                      <div className="text-[9px] font-bold text-slate-400 uppercase">combination</div>
                      <div className="font-mono font-bold text-emerald-700 truncate mt-0.5" title={selectedCombinedKeys[0] || 'NULL'}>
                        {selectedCombinedKeys[0] || <span className="text-slate-300 font-normal">NULL</span>}
                      </div>
                    </div>
                    <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
                      <div className="text-[9px] font-bold text-slate-400 uppercase">{dbTargetTable === 'validdata' ? 'Intp' : 'Interpolation'}</div>
                      {(() => {
                        const interpColMeta = getActiveValidDataSchemaColumns().find((c: any) => {
                          const fl = c.Field.toLowerCase();
                          return fl === 'intp' || fl === 'interpolation';
                        });
                        const fallbackDisp = interpColMeta?.Null === 'NO' ? '0.0 (NOT NULL)' : 'NULL';
                        return (
                          <div className="font-mono font-bold text-rose-700 truncate mt-0.5" title={selectedInterpolatedKeys[0] || fallbackDisp}>
                            {selectedInterpolatedKeys[0] || <span className="text-slate-300 font-normal">{fallbackDisp}</span>}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  {(() => {
                    const activeCols = getActiveValidDataSchemaColumns();
                    const interpColMeta = activeCols.find((c: any) => c.Field.toLowerCase() === 'interpolation' || c.Field.toLowerCase() === 'intp');
                    return (
                      <>
                        {interpColMeta?.Null === 'NO' && (
                          <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[10.5px] text-amber-900 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <strong>Catatan Skema DB:</strong> Kolom <code className="font-mono font-bold">{interpColMeta.Field}</code> pada tabel <code className="font-mono font-bold">{dbTargetTable}</code> di database Anda saat ini bertipe <code className="font-mono font-bold">NOT NULL</code>, sehingga sisa gap yang belum terinterpolasi akan ditulis sebagai <code className="font-mono font-bold">0</code> (berbeda dengan <code className="font-mono font-bold">combination</code> yang mengizinkan <code className="font-mono font-bold">NULL</code>).
                            </div>
                            {isDbConnected && (
                              <button
                                type="button"
                                disabled={isUpdatingNullableCol}
                                onClick={handleMakeInterpNullable}
                                className="shrink-0 px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-[10px] font-bold transition-colors disabled:opacity-60"
                              >
                                {isUpdatingNullableCol ? 'Mengubah...' : `Ubah ${interpColMeta.Field} ke DEFAULT NULL`}
                              </button>
                            )}
                          </div>
                        )}
                        {dbTargetTable === 'validdata' && (
                          <div className="text-[10px] text-slate-500 font-mono pt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>Kolom aktif:</span>
                            <span className="text-slate-700 font-semibold">
                              {activeCols.map(c => c.Field).join(', ')}
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Metadata & SQL Parameters Form */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Parameter Metadata & SQL</div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 block">
                        {dbTargetTable === 'validdata' ? 'StationID (Maks 10 Kar)' : 'StationId (Maks 10 Kar)'}
                      </label>
                      <input 
                        type="text" 
                        maxLength={10}
                        value={dbStationId}
                        onChange={(e) => setDbStationId(e.target.value)}
                        placeholder="Contoh: STA01"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 block">
                        {dbTargetTable === 'validdata' ? 'CreateBy / UpdateBy' : 'Operator (Maks 20 Kar)'}
                      </label>
                      <input 
                        type="text" 
                        maxLength={20}
                        value={dbOperator}
                        onChange={(e) => setDbOperator(e.target.value)}
                        placeholder="Operator"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 block">Source (Maks 20 Kar)</label>
                      <input 
                        type="text" 
                        maxLength={20}
                        value={dbSource}
                        onChange={(e) => setDbSource(e.target.value)}
                        placeholder="TideTool"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 block">Query SQL Mode</label>
                      <select 
                        value={dbSqlMode}
                        onChange={(e: any) => setDbSqlMode(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200"
                      >
                        <option value="INSERT">INSERT INTO</option>
                        <option value="REPLACE">REPLACE INTO</option>
                        <option value="INSERT_IGNORE">INSERT IGNORE INTO</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 block">Rentang Waktu Ekspor</label>
                      <div className="flex items-center gap-2">
                        <input 
                          type="datetime-local" 
                          value={dbExportStart}
                          onChange={(e) => setDbExportStart(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-emerald-200"
                        />
                        <span className="text-slate-400 font-bold">-</span>
                        <input 
                          type="datetime-local" 
                          value={dbExportEnd}
                          onChange={(e) => setDbExportEnd(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-emerald-200"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 block">Remark / Catatan</label>
                      <input 
                        type="text" 
                        value={dbRemark}
                        onChange={(e) => setDbRemark(e.target.value)}
                        placeholder="Contoh: Validasi Pasut BIG 2026"
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200"
                      />
                    </div>
                  </div>
                </div>

                {/* Checklist Selection Sections (Identik dengan Export to Hydras) */}
                <div className="space-y-4">
                  
                  {/* Raw Sensor Data Checklist */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                        1. Raw Sensor Data (Sensor1..3)
                      </div>
                      <span className="text-[10px] font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded-md">
                        Maks. 3 sensor (Raw/Valid)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableSensors.map((s: string) => {
                        const isChecked = !!dbExportSelections[s];
                        return (
                          <label 
                            key={s} 
                            className={cn(
                              "flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all",
                              isChecked ? "bg-sky-50/70 border-sky-300 ring-1 ring-sky-200" : "bg-white border-slate-200 hover:bg-slate-50"
                            )}
                          >
                            <input 
                              type="checkbox" 
                              checked={isChecked} 
                              onChange={() => toggleDbExportSelection(s, 'sensor')}
                              className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                            />
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-slate-800">{s}</span>
                              <span className="text-[10px] text-slate-500 font-medium">Data sensor mentah</span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Valid Sensor Data Checklist */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                        2. Valid Sensor Data (Sensor1..3)
                      </div>
                      <span className="text-[10px] font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded-md">
                        Maks. 3 sensor (Raw/Valid)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableSensors.map((s: string) => {
                        const key = `${s} (Valid)`;
                        const isChecked = !!dbExportSelections[key];
                        return (
                          <label 
                            key={key} 
                            className={cn(
                              "flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all",
                              isChecked ? "bg-sky-50/90 border-sky-400 ring-1 ring-sky-300" : "bg-sky-50/30 border-sky-200 hover:bg-sky-50"
                            )}
                          >
                            <input 
                              type="checkbox" 
                              checked={isChecked} 
                              onChange={() => toggleDbExportSelection(key, 'sensor')}
                              className="w-4 h-4 rounded text-sky-600 border-sky-300 focus:ring-sky-600"
                            />
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-sky-950">{s} (Valid)</span>
                              <span className="text-[10px] text-sky-600 font-medium">Dataset terfilter & terkalibrasi</span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Combined Sensor Data Checklist */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <div className="text-[10px] font-black text-emerald-800 uppercase tracking-widest">
                        3. Combined Sensor Data (combination)
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                        Maks. 1 data
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableSensors.map((s: string) => {
                        const key = `${s} (Combined)`;
                        const isChecked = !!dbExportSelections[key];
                        return (
                          <label 
                            key={key} 
                            className={cn(
                              "flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all",
                              isChecked ? "bg-emerald-50/90 border-emerald-400 ring-1 ring-emerald-300" : "bg-emerald-50/30 border-emerald-200 hover:bg-emerald-50"
                            )}
                          >
                            <input 
                              type="checkbox" 
                              checked={isChecked} 
                              onChange={() => toggleDbExportSelection(key, 'combined')}
                              className="w-4 h-4 rounded text-emerald-600 border-emerald-300 focus:ring-emerald-600"
                            />
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-emerald-950">{s} (Combined)</span>
                              <span className="text-[10px] text-emerald-600 font-medium">Data gabungan (Gap-filling)</span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interpolated Data Checklist */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <div className="text-[10px] font-black text-rose-800 uppercase tracking-widest">
                        4. Interpolated Data ({dbTargetTable === 'validdata' ? 'Intp' : 'Interpolation'})
                      </div>
                      <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md">
                        Maks. 1 data
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableSensors.map((s: string) => {
                        const key = `${s} (Interpolated)`;
                        const isChecked = !!dbExportSelections[key];
                        return (
                          <label 
                            key={key} 
                            className={cn(
                              "flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all",
                              isChecked ? "bg-rose-50/90 border-rose-400 ring-1 ring-rose-300" : "bg-rose-50/30 border-rose-200 hover:bg-rose-50"
                            )}
                          >
                            <input 
                              type="checkbox" 
                              checked={isChecked} 
                              onChange={() => toggleDbExportSelection(key, 'interpolated')}
                              className="w-4 h-4 rounded text-rose-600 border-rose-300 focus:ring-rose-600"
                            />
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-rose-950">{s} (Interpolated)</span>
                              <span className="text-[10px] text-rose-600 font-medium">Hasil interpolasi gap</span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                </div>

                {/* SQL Query Live Preview */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between px-1">
                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                      <Code size={13} className="text-slate-600" />
                      Preview Query SQL (Tabel {dbTargetTable})
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">10 Baris Pertama</span>
                  </div>
                  <div className="bg-slate-900 text-slate-100 p-3.5 rounded-2xl font-mono text-[11px] leading-relaxed overflow-x-auto max-h-36 shadow-inner">
                    <pre className="whitespace-pre">{generateValidData2Sql(10) || '-- Pilih kolom data untuk melihat preview query SQL'}</pre>
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-[11px] text-slate-500 font-medium text-center sm:text-left">
                  Tabel target: <span className="font-mono font-bold text-slate-700">{dbTargetTable}</span> ({records.length} data points)
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                  <button 
                    onClick={() => setShowDbExportModal(false)} 
                    className="px-3.5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-xl transition-colors"
                  >
                    Tutup
                  </button>
                  
                  <button 
                    onClick={handleCopyDbSql}
                    className="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5"
                  >
                    {dbExportCopied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                    <span>{dbExportCopied ? 'Tersalin!' : 'Salin SQL'}</span>
                  </button>

                  <button 
                    onClick={handleDownloadDbSql}
                    className="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5"
                  >
                    <Download size={15} />
                    <span>Download .sql</span>
                  </button>

                  <button 
                    onClick={handleDirectExportToMysql}
                    disabled={!isDbConnected || isDirectExporting}
                    title={!isDbConnected ? "Hubungkan database di panel Connect terlebih dahulu untuk mengaktifkan ekspor langsung." : `Ekspor langsung ke database ${dbTargetTable}`}
                    className={cn(
                      "px-5 py-2.5 text-xs font-black rounded-xl shadow-sm transition-all flex items-center gap-2",
                      isDbConnected && !isDirectExporting
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200/50 hover:shadow-md cursor-pointer active:scale-95"
                        : "bg-slate-200 text-slate-400 border border-slate-200 cursor-not-allowed"
                    )}
                  >
                    {isDirectExporting ? (
                      <>
                        <RotateCw size={16} className="animate-spin text-white" />
                        <span>Mengekspor ke Database...</span>
                      </>
                    ) : (
                      <>
                        <Database size={16} className={isDbConnected ? "text-emerald-100" : "text-slate-400"} />
                        <span>Ekspor Langsung ke Database</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}

function OutlierView({ records, threshold, setThreshold, manualMin, setManualMin, manualMax, setManualMax, useZScoreOutlier, setUseZScoreOutlier, useManualOutlier, setUseManualOutlier, onUpdate }: any) {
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

          <button 
            onClick={onUpdate}
            className="w-full py-4 bg-[#1e293b] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-3 hover:bg-black transition-all shadow-md active:scale-95 uppercase tracking-wider"
          >
            <RefreshCw size={16} /> Update Outlier Check
          </button>
        </div>

        <div className="flex flex-col gap-3 justify-center">
            <div className="bg-white p-4 rounded-xl border-2 border-slate-100 text-center shadow-sm">
                <div className="text-[9px] font-black text-slate-400 uppercase mb-3 tracking-widest font-display">Statistik Outlier</div>
                <div className="flex flex-col divide-y divide-slate-100">
                   <div className="pb-4">
                       <div className="text-3xl font-mono font-black text-slate-800 leading-none">{records.filter((r:any) => r.isOutlier).length}</div>
                       <div className="text-[10px] font-black text-amber-500 uppercase mt-2 tracking-widest">Data Dibuang</div>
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

function FilterView({ type, setType, window, setWindow, medianWindow, setMedianWindow, cutoff, setCutoff, onUpdate }: any) {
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

function HarmonicView({ 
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

function PredictionView({ predictions, startDate, endDate, setStartDate, setEndDate, predInterval, setPredInterval, onGenerate, onExport, isLoading, title, hasInsufficientData, useTrendInPrediction, setUseTrendInPrediction, viewState, setViewState }: any) {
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
  const setZoomHistory = setPredField('zoomHistory');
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
  const [isExporting, setIsExporting] = useState(false);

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
    if (!predictions.length) return [];
    if (typeof predictions[0]?.timeMs === 'number') return predictions;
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

function CombinationModal({ availableSensors, onApply, onCancel, currentSettings }: any) {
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

function StatCard({ label, value, trend, trendColor, valueClassName, rightElement }: { label: string, value: React.ReactNode, trend: string, trendColor?: string, valueClassName?: string, rightElement?: React.ReactNode }) {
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
