import React, { useState, useEffect, useRef } from 'react';
import { Database, AlertCircle, CheckCircle2, RotateCw, Table as TableIcon, Calendar, Clock, Layers, MapPin, Download, ChevronDown, Search, Server, Radio, Wrench, AlertTriangle, ShieldCheck, Terminal, Copy, Check, Sparkles, PlusCircle } from 'lucide-react';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, subHours, subDays, subMonths, startOfDay, endOfDay } from 'date-fns';
import { registerDbStations, getAllStations, syncStationListFromDb, findStationByNameOrId } from './tideStations';

function extractStationCode(st: string): string {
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
  return trimmed;
}

function to14Digits(val: string, isEnd = false): string {
  if (!val || !val.trim()) {
    const now = new Date();
    if (isEnd) {
      return format(now, 'yyyyMMddHHmmss');
    } else {
      return format(subDays(now, 30), 'yyyyMMddHHmmss');
    }
  }
  const digits = val.replace(/\D/g, '');
  if (digits.length >= 14) return digits.slice(0, 14);
  if (digits.length === 12) {
    return digits + (isEnd && digits.endsWith('59') ? '59' : '00');
  }
  if (digits.length === 8) {
    return digits + (isEnd ? '235959' : '000000');
  }
  return digits.padEnd(14, '0');
}

function parseStrictIntString(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function buildFetchSchedulePreview(intervalMinutes: number, targetMinute: number, startDateStr: string): string {
  let baseHour = 0;
  if (startDateStr) {
    const match = startDateStr.match(/T(\d{2})/);
    if (match && match[1]) {
      baseHour = Number(match[1]) || 0;
    }
  }
  const samples: string[] = [];
  const baseTotalMins = baseHour * 60 + targetMinute;
  const step = Math.max(1, intervalMinutes);
  for (let i = 0; i < 4; i++) {
    const totalMins = (baseTotalMins + i * step) % 1440;
    const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    samples.push(`${hh}:${mm}`);
  }
  return samples.join(', ');
}

interface WaterColumnOption {
  col: string;
  label: string;
  subtitle?: string;
}

const NON_WATER_LEVEL_COLS = new Set([
  'recid', 'stationid', 'timestamp',
  'createdata', 'createby', 'last_update', 'updateby',
  'prediction', 'source', 'operator', 'remark'
]);

const DEFAULT_WATER_COLUMNS_BY_TABLE: Record<string, WaterColumnOption[]> = {
  validdata: [
    { col: 'Sensor1', label: 'Sensor 1', subtitle: 'Sensor1' },
    { col: 'Sensor2', label: 'Sensor 2', subtitle: 'Sensor2' },
    { col: 'Sensor3', label: 'Sensor 3', subtitle: 'Sensor3' },
    { col: 'combination', label: 'Combination', subtitle: 'combination' },
    { col: 'Intp', label: 'Intp', subtitle: 'Intp' }
  ],
  validdata2: [
    { col: 'Sensor1', label: 'Sensor 1', subtitle: 'Sensor1' },
    { col: 'Sensor2', label: 'Sensor 2', subtitle: 'Sensor2' },
    { col: 'Sensor3', label: 'Sensor 3', subtitle: 'Sensor3' },
    { col: 'combination', label: 'Combination', subtitle: 'combination' },
    { col: 'Interpolation', label: 'Intp', subtitle: 'Interpolation' }
  ],
  data_vsat5: [
    { col: 'Sensor1', label: 'Sensor 1', subtitle: 'Sensor1' },
    { col: 'Sensor2', label: 'Sensor 2', subtitle: 'Sensor2' },
    { col: 'Sensor3', label: 'Sensor 3', subtitle: 'Sensor3' },
    { col: 'combination', label: 'Combination', subtitle: 'combination' }
  ]
};

function formatWaterColumnOption(fieldName: string): WaterColumnOption {
  const lower = fieldName.toLowerCase();
  if (lower === 'sensor1') return { col: fieldName, label: 'Sensor 1', subtitle: fieldName };
  if (lower === 'sensor2') return { col: fieldName, label: 'Sensor 2', subtitle: fieldName };
  if (lower === 'sensor3') return { col: fieldName, label: 'Sensor 3', subtitle: fieldName };
  if (lower === 'combination') return { col: fieldName, label: 'Combination', subtitle: fieldName };
  if (lower === 'intp') return { col: fieldName, label: 'Intp', subtitle: fieldName };
  if (lower === 'interpolation') return { col: fieldName, label: 'Intp', subtitle: fieldName };
  return { col: fieldName, label: fieldName, subtitle: fieldName };
}

function extractWaterColumnsFromDescribe(columns: any[]): WaterColumnOption[] {
  const result: WaterColumnOption[] = [];
  for (const row of columns) {
    const fieldName = String(row?.Field || '').trim();
    if (!fieldName) continue;
    const lower = fieldName.toLowerCase();
    if (NON_WATER_LEVEL_COLS.has(lower) || lower.startsWith('ercd')) continue;
    const fieldType = String(row?.Type || '').toLowerCase();
    const isStandardWaterCol = /^(sensor\d+|combination|intp|interpolation)$/i.test(fieldName);
    const isNumericCol = !fieldType || fieldType.includes('double') || fieldType.includes('float') || fieldType.includes('decimal') || fieldType.includes('real') || fieldType.includes('numeric') || fieldType.includes('int');
    if (isStandardWaterCol || isNumericCol) {
      result.push(formatWaterColumnOption(fieldName));
    }
  }
  return result;
}

export default function ConnectView({ 
  onDataLoaded, 
  onStationMetaLoaded,
  onConnectionChange
}: { 
  onDataLoaded: (data: any[], selectedSensorName?: string, options?: { excludeGeneralOutlier?: boolean; sqlQuery?: string }) => void, 
  onStationMetaLoaded: (name: string, lat: string, lon: string, stationId?: string) => void,
  onConnectionChange?: (isConnected: boolean, creds: { host: string, port: string, user?: string, password?: string, database?: string }) => void
}) {
  const [host, setHost] = useState('');
  const [port, setPort] = useState('3306');
  const [envDefaultHost, setEnvDefaultHost] = useState('');
  const [envDefaultPort, setEnvDefaultPort] = useState('3306');
  const [envConfigured, setEnvConfigured] = useState<boolean | null>(null);
  const [showManualCreds, setShowManualCreds] = useState(false);
  const [sessionDatabase, setSessionDatabase] = useState('');
  const [sessionUser, setSessionUser] = useState('');
  const [sessionPassword, setSessionPassword] = useState('');
  
  const [selectedTable, setSelectedTable] = useState('validdata');
  const [stationQuery, setStationQuery] = useState('0020BLPP02');
  const [stationSearch, setStationSearch] = useState('');
  const [isStationDropdownOpen, setIsStationDropdownOpen] = useState(false);
  const [stations, setStations] = useState<{id: string, name: string}[]>([]);
  const [startDate, setStartDate] = useState('2025-01-01T00:00');
  const [endDate, setEndDate] = useState('2026-01-01T00:00');
  const [activePreset, setActivePreset] = useState<string>('year_2025');
  const [useSecondRange, setUseSecondRange] = useState<boolean>(false);
  const [startDate2, setStartDate2] = useState('2024-01-01T00:00');
  const [endDate2, setEndDate2] = useState('2025-01-01T00:00');
  const [activePreset2, setActivePreset2] = useState<string>('year_2024');
  const [useIntervalFilter, setUseIntervalFilter] = useState<boolean>(true);
  const [intervalPreset, setIntervalPreset] = useState<string>('60');
  const [intervalMinutesInput, setIntervalMinutesInput] = useState<string>('60');
  const [targetMinuteInput, setTargetMinuteInput] = useState<string>('0');
  const [availableWaterColumns, setAvailableWaterColumns] = useState<WaterColumnOption[]>(DEFAULT_WATER_COLUMNS_BY_TABLE.validdata);
  const [selectedDataColumns, setSelectedDataColumns] = useState<string[]>(DEFAULT_WATER_COLUMNS_BY_TABLE.validdata.map(c => c.col));
  const [excludeGeneralOutlier, setExcludeGeneralOutlier] = useState<boolean>(false);
  const [isLoadingColumns, setIsLoadingColumns] = useState(false);
  const customIntervalInputRef = useRef<HTMLInputElement | null>(null);
  const [isCustomQuery, setIsCustomQuery] = useState(false);
  const [customQueryText, setCustomQueryText] = useState('');
  
  const [isLoading, setIsLoading] = useState(false);
  const [fetchProgress, setFetchProgress] = useState(0);
  const [fetchStage, setFetchStage] = useState('Menghubungkan ke database...');
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [connStatus, setConnStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [timePresetMenuPos, setTimePresetMenuPos] = useState<{ x: number, y: number } | null>(null);
  const [timePresetTargetRange, setTimePresetTargetRange] = useState<1 | 2>(1);

  const parsedIntervalMinutes = parseStrictIntString(intervalMinutesInput);
  let intervalValidationError = '';
  if (useIntervalFilter) {
    if (!intervalMinutesInput.trim()) {
      intervalValidationError = 'Interval data wajib diisi (angka integer minimal 1 menit).';
    } else if (parsedIntervalMinutes === null) {
      intervalValidationError = 'Interval tidak valid: hanya angka bulat (integer) positif yang diperbolehkan.';
    } else if (parsedIntervalMinutes < 1 || parsedIntervalMinutes > 43200) {
      intervalValidationError = 'Interval harus antara 1 sampai 43200 menit.';
    }
  }

  const parsedTargetMinute = parseStrictIntString(targetMinuteInput);
  let targetMinuteValidationError = '';
  if (useIntervalFilter) {
    if (!targetMinuteInput.trim()) {
      targetMinuteValidationError = 'Menit target wajib diisi (angka integer 0–59).';
    } else if (parsedTargetMinute === null) {
      targetMinuteValidationError = 'Menit target tidak valid: hanya angka bulat (integer) 0–59 yang diperbolehkan.';
    } else if (parsedTargetMinute < 0 || parsedTargetMinute > 59) {
      targetMinuteValidationError = 'Menit target harus berupa integer antara 0 sampai 59.';
    }
  }

  const effectiveIntervalMinutes = useIntervalFilter && !intervalValidationError && parsedIntervalMinutes !== null ? parsedIntervalMinutes : 60;
  const effectiveTargetMinute = useIntervalFilter && !targetMinuteValidationError && parsedTargetMinute !== null ? parsedTargetMinute : 0;

  const isAllWaterColumnsSelected =
    availableWaterColumns.length > 0 &&
    availableWaterColumns.every(opt => selectedDataColumns.includes(opt.col));
  const columnsValidationError = selectedDataColumns.length === 0
    ? 'Pilih minimal 1 kolom data tinggi muka untuk difetching.'
    : '';

  // Perhitungan syntax query MySQL dinamis cepat (range scan index recID + filter interval opsional + kolom terpilih)
  const currentStCode = extractStationCode(stationQuery);
  const currentStartDigits = to14Digits(startDate, false);
  const currentEndDigits = to14Digits(endDate, true);
  const currentStartRecId = `${currentStCode}${currentStartDigits}`;
  const currentEndRecId = `${currentStCode}${currentEndDigits}`;
  const currentStartDigits2 = to14Digits(startDate2, false);
  const currentEndDigits2 = to14Digits(endDate2, true);
  const currentStartRecId2 = `${currentStCode}${currentStartDigits2}`;
  const currentEndRecId2 = `${currentStCode}${currentEndDigits2}`;

  let intervalSqlClause = '';
  if (useIntervalFilter) {
    if (effectiveIntervalMinutes === 60) {
      intervalSqlClause = ` AND MINUTE(TimeStamp) = ${effectiveTargetMinute}`;
    } else if (effectiveIntervalMinutes > 1 && 60 % effectiveIntervalMinutes === 0) {
      intervalSqlClause = ` AND MOD(MINUTE(TimeStamp) - ${effectiveTargetMinute} + 60, ${effectiveIntervalMinutes}) = 0`;
    } else if (effectiveIntervalMinutes > 1) {
      const startMatch = startDate.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2})/);
      const anchorPreview = startMatch
        ? `${startMatch[1]} ${startMatch[2]}:${String(effectiveTargetMinute).padStart(2, '0')}:00`
        : `2000-01-01 00:${String(effectiveTargetMinute).padStart(2, '0')}:00`;
      intervalSqlClause = ` AND MOD(TIMESTAMPDIFF(MINUTE, '${anchorPreview}', DATE_FORMAT(TimeStamp, '%Y-%m-%d %H:%i:00')), ${effectiveIntervalMinutes}) = 0`;
    }
  }
  const selectPreviewCols = isAllWaterColumnsSelected || selectedDataColumns.length === 0
    ? '*'
    : `${selectedTable === 'validdata2' ? 'RecId, StationId, TimeStamp' : 'recID, StationID, TimeStamp'}, ${selectedDataColumns.join(', ')}`;
  const activeOutlierPreviewCols = (isAllWaterColumnsSelected || selectedDataColumns.length === 0)
    ? availableWaterColumns.map(c => c.col)
    : selectedDataColumns;
  const outlierSqlClause = excludeGeneralOutlier && activeOutlierPreviewCols.length > 0
    ? ` AND (${activeOutlierPreviewCols.map(c => `(${c} IS NOT NULL AND ${c} BETWEEN -200 AND 900)`).join(' OR ')})`
    : '';
  const recIdWherePreview = useSecondRange
    ? `((recID BETWEEN '${currentStartRecId}' AND '${currentEndRecId}') OR (recID BETWEEN '${currentStartRecId2}' AND '${currentEndRecId2}'))`
    : `recID BETWEEN '${currentStartRecId}' AND '${currentEndRecId}'`;
  const dynamicValidDataQuery = `select ${selectPreviewCols} FROM ${selectedTable} WHERE ${recIdWherePreview}${intervalSqlClause}${outlierSqlClause} ORDER BY recID ASC`;
  const currentValidDataQuery = isCustomQuery && customQueryText.trim() ? customQueryText.trim() : dynamicValidDataQuery;

  // Table Repair & Maintenance States
  const [isRepairing, setIsRepairing] = useState(false);
  const [isCreatingTable, setIsCreatingTable] = useState(false);
  const [isCrashedError, setIsCrashedError] = useState(false);
  const [tableNotFound, setTableNotFound] = useState(false);
  const [repairReport, setRepairReport] = useState<{ message: string, details?: any } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const isLocalhostApp = typeof window !== 'undefined' && 
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname === '0.0.0.0');

  const isPrivateHost = (h: string) => {
    if (!h) return false;
    const trimmed = h.trim().toLowerCase();
    return trimmed === 'localhost' || trimmed === '127.0.0.1' || trimmed === '::1' ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(trimmed) ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(trimmed) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(trimmed);
  };

  // Load saved credentials & initial stations on mount
  useEffect(() => {
    const initialList = getAllStations();
    if (initialList.length > 0) {
      setStations(initialList.map(s => ({ id: s.id, name: s.name })));
    }

    // Lakukan sync latar belakang jika ada kredensial tersimpan
    syncStationListFromDb().then(updated => {
      if (updated && updated.length > 0) {
        setStations(updated.map(s => ({ id: s.id, name: s.name })));
      }
    });

    const handleStationsUpdated = () => {
      const updated = getAllStations();
      setStations(updated.map(s => ({ id: s.id, name: s.name })));
    };
    window.addEventListener('tide_stations_updated', handleStationsUpdated);

    let hasSavedHost = false;
    const saved = localStorage.getItem('tide_db_credentials');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.host) {
          setHost(String(parsed.host));
          hasSavedHost = true;
        }
        if (parsed.port) setPort(String(parsed.port));
        // Bersihkan kredensial sensitif lama dari localStorage jika pernah tersimpan
        if ('user' in parsed || 'password' in parsed || 'database' in parsed) {
          localStorage.setItem('tide_db_credentials', JSON.stringify({
            host: parsed.host || '',
            port: parsed.port || '3306'
          }));
        }
      } catch (e) {}
    }

    fetch('/api/db/config')
      .then(res => res.json())
      .then(cfg => {
        if (cfg && cfg.success) {
          setEnvConfigured(Boolean(cfg.configured));
          if (!cfg.configured) {
            setShowManualCreds(true);
          }
          if (cfg.host) setEnvDefaultHost(String(cfg.host));
          if (cfg.port) setEnvDefaultPort(String(cfg.port));
          if (!hasSavedHost && cfg.host) {
            setHost(String(cfg.host));
            if (cfg.port) setPort(String(cfg.port));
          }
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('tide_stations_updated', handleStationsUpdated);
    };
  }, []);

  useEffect(() => {
      const handleClickOutside = () => setTimePresetMenuPos(null);
      window.addEventListener('click', handleClickOutside);
      return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  const handleTimeContextMenu = (e: React.MouseEvent, targetRange: 1 | 2 = 1) => {
      e.preventDefault();
      
      const menuWidth = 192; // 48 * 4 (w-48)
      const menuHeight = 360; // Approximate height of the menu
      
      let x = e.clientX;
      let y = e.clientY;
      
      if (x + menuWidth > window.innerWidth) {
          x = window.innerWidth - menuWidth - 10;
      }
      
      if (y + menuHeight > window.innerHeight) {
          y = window.innerHeight - menuHeight - 10;
      }
      
      setTimePresetTargetRange(targetRange);
      setTimePresetMenuPos({ x, y });
  };

  const applyTimePreset = (preset: string, targetRange: 1 | 2 = timePresetTargetRange) => {
      if (targetRange === 2) {
          setActivePreset2(preset);
      } else {
          setActivePreset(preset);
      }
      setIsCustomQuery(false);
      const now = new Date();
      let start: Date | null = null;
      let end: Date | null = now;

      try {
          switch(preset) {
              case '24h':
                  start = subHours(now, 24);
                  break;
              case '1w':
              case '7d':
                  start = subDays(now, 7);
                  break;
              case '1m':
              case '30d':
                  start = subDays(now, 30);
                  break;
              case 'today':
                  start = startOfDay(now);
                  end = endOfDay(now);
                  break;
              case 'this_week':
                  start = startOfWeek(now, { weekStartsOn: 1 });
                  end = endOfWeek(now, { weekStartsOn: 1 });
                  break;
              case 'this_month':
                  start = startOfMonth(now);
                  end = endOfMonth(now);
                  break;
              case 'this_year':
                  start = startOfYear(now);
                  end = endOfYear(now);
                  break;
              case 'year_2025':
                  start = new Date(2025, 0, 1, 0, 0, 0);
                  end = new Date(2026, 0, 1, 0, 0, 0);
                  break;
              case 'year_2024':
                  start = new Date(2024, 0, 1, 0, 0, 0);
                  end = new Date(2025, 0, 1, 0, 0, 0);
                  break;
              case 'specific_day': {
                  const input = prompt("Masukkan tanggal (YYYY-MM-DD):", format(now, 'yyyy-MM-dd'));
                  if (!input) return;
                  const d = new Date(input + "T00:00:00");
                  if (!isNaN(d.getTime())) {
                      start = startOfDay(d);
                      end = endOfDay(d);
                  }
                  break;
              }
              case 'specific_month': {
                  const input = prompt("Masukkan bulan (YYYY-MM):", format(now, 'yyyy-MM'));
                  if (!input) return;
                  const [y, m] = input.split('-');
                  const d = new Date(Number(y), Number(m) - 1, 1);
                  if (!isNaN(d.getTime())) {
                      start = startOfMonth(d);
                      end = endOfMonth(d);
                  }
                  break;
              }
              case 'specific_year': {
                  const input = prompt("Masukkan tahun (YYYY):", format(now, 'yyyy'));
                  if (!input) return;
                  const d = new Date(Number(input), 0, 1);
                  if (!isNaN(d.getTime())) {
                      start = startOfYear(d);
                      end = endOfYear(d);
                  }
                  break;
              }
              default: return;
          }
          
          if (start && end) {
              if (targetRange === 2) {
                  setStartDate2(format(start, "yyyy-MM-dd'T'HH:mm"));
                  setEndDate2(format(end, "yyyy-MM-dd'T'HH:mm"));
              } else {
                  setStartDate(format(start, "yyyy-MM-dd'T'HH:mm"));
                  setEndDate(format(end, "yyyy-MM-dd'T'HH:mm"));
              }
          }
      } catch (err) {
          console.warn("Invalid preset selection");
      }
      setTimePresetMenuPos(null);
  };

  const saveCredentials = () => {
    localStorage.setItem('tide_db_credentials', JSON.stringify({ host, port }));
  };

  const buildAuthPayload = (targetHost = host, targetPort = port) => {
    const hasManualCreds = Boolean(sessionUser.trim() || sessionDatabase.trim() || sessionPassword);
    return {
      host: targetHost,
      port: targetPort,
      ...(sessionUser.trim() ? { user: sessionUser.trim() } : {}),
      ...(hasManualCreds ? { password: sessionPassword } : {}),
      ...(sessionDatabase.trim() ? { database: sessionDatabase.trim() } : {})
    };
  };

  const loadTableWaterColumns = async (tableName: string, authOverride?: any) => {
    const fallbackCols = DEFAULT_WATER_COLUMNS_BY_TABLE[tableName] || DEFAULT_WATER_COLUMNS_BY_TABLE.validdata;
    setIsLoadingColumns(true);
    try {
      const res = await fetch('/api/db/describe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(authOverride || buildAuthPayload()),
          table: tableName
        })
      });
      const descData = await res.json();
      if (descData?.success && descData?.exists && Array.isArray(descData.columns)) {
        const discovered = extractWaterColumnsFromDescribe(descData.columns);
        if (discovered.length > 0) {
          setAvailableWaterColumns(discovered);
          setSelectedDataColumns(discovered.map(c => c.col));
          return;
        }
      }
      setAvailableWaterColumns(fallbackCols);
      setSelectedDataColumns(fallbackCols.map(c => c.col));
    } catch {
      setAvailableWaterColumns(fallbackCols);
      setSelectedDataColumns(fallbackCols.map(c => c.col));
    } finally {
      setIsLoadingColumns(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setConnStatus('idle');
    setError('');
    saveCredentials();

    try {
      const res = await fetch('/api/db/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildAuthPayload())
      });
      const data = await res.json();
      if (data.success) {
        const effectiveHost = data.host || host;
        const effectivePort = data.port || port;
        if (effectiveHost && !host) setHost(effectiveHost);
        if (effectivePort && !port) setPort(effectivePort);
        setConnStatus('success');
        setError('');
        localStorage.setItem('tide_db_connected', 'true');
        onConnectionChange?.(true, buildAuthPayload(effectiveHost, effectivePort));
        
        await Promise.all([
          (async () => {
            try {
              const stationRes = await fetch('/api/db/connect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...buildAuthPayload(effectiveHost, effectivePort), table: 'stationlist', limit: 1000 })
              });
              const stationData = await stationRes.json();
              if (stationData.success && Array.isArray(stationData.data)) {
                registerDbStations(stationData.data);
                const updated = getAllStations();
                setStations(updated.map((s: any) => ({ id: s.id, name: s.name })));
              }
            } catch (e) {
              console.warn("Could not fetch station list:", e);
            }
          })(),
          loadTableWaterColumns(selectedTable, buildAuthPayload(effectiveHost, effectivePort))
        ]);
      } else {
        setConnStatus('error');
        setError(data.error || 'Gagal terhubung ke database.');
        if (data.code === 'ENV_NOT_CONFIGURED') {
          setEnvConfigured(false);
          setShowManualCreds(true);
        }
      }
    } catch (e: any) {
      setConnStatus('error');
      setError(e.message || 'Gagal menghubungi server.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleFetchData = async () => {
    const queryOverride = (isCustomQuery && customQueryText.trim())
      ? customQueryText.trim()
      : undefined;
    const executedSqlQuery = queryOverride || currentValidDataQuery;

    if (!queryOverride) {
      if (useIntervalFilter && (intervalValidationError || (parsedIntervalMinutes !== 1 && targetMinuteValidationError))) {
        setError(intervalValidationError || targetMinuteValidationError);
        return;
      }
      if (columnsValidationError) {
        setError(columnsValidationError);
        return;
      }
      if (startDate && endDate && new Date(startDate).getTime() > new Date(endDate).getTime()) {
        setError('Rentang 1: Tanggal mulai harus sebelum atau sama dengan tanggal akhir.');
        return;
      }
      if (useSecondRange && startDate2 && endDate2 && new Date(startDate2).getTime() > new Date(endDate2).getTime()) {
        setError('Rentang 2: Tanggal mulai harus sebelum atau sama dengan tanggal akhir.');
        return;
      }
    }

    setIsLoading(true);
    setFetchProgress(8);
    setFetchStage(`Mengambil data dari tabel ${selectedTable}...`);
    setError('');
    setSuccessMsg('');
    saveCredentials();

    const progressTimer = window.setInterval(() => {
      setFetchProgress(prev => {
        if (prev >= 82) return prev;
        const step = Math.max(1, Math.round((82 - prev) * 0.14));
        return Math.min(82, prev + step);
      });
    }, 150);

    let formattedStart = undefined;
    let formattedEnd = undefined;
    let formattedStart2 = undefined;
    let formattedEnd2 = undefined;

    if (startDate) {
        formattedStart = format(new Date(startDate), 'yyyy-MM-dd HH:mm:ss');
    }
    if (endDate) {
        const endD = new Date(endDate);
        formattedEnd = format(endD, 'yyyy-MM-dd HH:mm:ss');
    }
    if (useSecondRange) {
        if (startDate2) formattedStart2 = format(new Date(startDate2), 'yyyy-MM-dd HH:mm:ss');
        if (endDate2) formattedEnd2 = format(new Date(endDate2), 'yyyy-MM-dd HH:mm:ss');
    }

    try {
      // Fetch stationlist (if needed) and main data query concurrently
      const stationFetchPromise = fetch('/api/db/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...buildAuthPayload(), table: 'stationlist', limit: 1000 })
      })
        .then(r => r.json())
        .catch(e => {
          console.warn("Could not fetch station list:", e);
          return null;
        });

      const dataFetchPromise = fetch('/api/db/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            ...buildAuthPayload(),
            table: selectedTable,
            station: stationQuery,
            startDate: formattedStart,
            endDate: formattedEnd,
            ...(useSecondRange ? {
              useSecondRange: true,
              startDate2: formattedStart2,
              endDate2: formattedEnd2,
            } : {}),
            useIntervalFilter,
            excludeGeneralOutlier,
            ...(queryOverride ? { queryOverride } : {
              ...(useIntervalFilter ? {
                intervalMinutes: parsedIntervalMinutes ?? 60,
                targetMinute: parsedIntervalMinutes === 1 ? 0 : (parsedTargetMinute ?? 0),
              } : {}),
              ...(!isAllWaterColumnsSelected ? { selectedColumns: selectedDataColumns } : {})
            })
        })
      }).then(r => r.json());

      const [stationData, data] = await Promise.all([stationFetchPromise, dataFetchPromise]);
      window.clearInterval(progressTimer);
      setFetchProgress(86);
      setFetchStage('Menyusun data & metadata stasiun...');

      let stationMap: Record<string, any> = {};
      if (stationData?.success && Array.isArray(stationData.data)) {
        stationData.data.forEach((st: any) => {
          const stId = st.StationID || st.StationId || st.stationid || st.id;
          if (stId) {
            stationMap[stId] = st;
          }
        });
        registerDbStations(stationData.data);
        const updated = getAllStations();
        setStations(updated.map((s: any) => ({ id: s.id, name: s.name })));
      }
      
      if (data.success) {
        localStorage.setItem('tide_db_connected', 'true');
        onConnectionChange?.(true, buildAuthPayload());
        setIsCrashedError(false);
        setTableNotFound(false);

        if (!data.data || data.data.length === 0) {
          setError(`Tabel '${selectedTable}' kosong atau tidak ditemukan baris data yang cocok dengan filter yang dipilih.`);
          setIsLoading(false);
          return;
        }
        
        let stationIdFound = "";
        const excludeKeys = new Set([
          'RecId', 'recID', 'recId', 'RECID',
          'StationID', 'StationId',
          'TimeStamp', 'Timestamp',
          'CreateData', 'CreateBy', 'Last_Update', 'UpdateBy',
          'Prediction', 'Source', 'Operator', 'Remark',
          'Interpolation', 'combination', 'Intp'
        ]);
        const sampleKeys = Object.keys(data.data[0]);
        const sensorKeysToCopy = sampleKeys.filter(k => !excludeKeys.has(k) && !k.startsWith('ErCd'));
        const hasInterpolationCol = sampleKeys.includes('Interpolation') && selectedTable !== 'data_vsat5';
        const hasIntpCol = sampleKeys.includes('Intp');
        const hasCombinationCol = sampleKeys.includes('combination');

        let isSorted = true;
        let prevTsStr = "";
        let hasSensor1 = false;
        let hasIntp = false;
        let hasCombination = false;
        const firstNonEmptyOther: Record<string, boolean> = {};
        const mappedData: any[] = new Array(data.data.length);

        for (let i = 0; i < data.data.length; i++) {
          const row = data.data[i];
          const newRow: any = {};

          if (row.StationID) stationIdFound = row.StationID;
          else if (row.StationId) stationIdFound = row.StationId;

          const rawTs = row.TimeStamp || row.Timestamp;
          if (rawTs) {
            const tsStr = rawTs instanceof Date ? format(rawTs, 'yyyy-MM-dd HH:mm:ss') : String(rawTs);
            newRow['Timestamp'] = tsStr;
            if (prevTsStr && tsStr < prevTsStr) {
              isSorted = false;
            }
            prevTsStr = tsStr;
          }

          if (hasIntpCol && row.Intp !== undefined && row.Intp !== null) {
            newRow['Intp'] = row.Intp;
            if (row.Intp !== '') hasIntp = true;
          } else if (hasInterpolationCol && row.Interpolation !== undefined && row.Interpolation !== null) {
            newRow['Intp'] = row.Interpolation;
            if (row.Interpolation !== '') hasIntp = true;
          }

          if (hasCombinationCol && row.combination !== undefined && row.combination !== null) {
            newRow['combination'] = row.combination;
            if (row.combination !== '') hasCombination = true;
          }

          for (let kIdx = 0; kIdx < sensorKeysToCopy.length; kIdx++) {
            const k = sensorKeysToCopy[kIdx];
            const v = row[k];
            newRow[k] = v;
            if (v != null && v !== '') {
              if (k === 'Sensor1') hasSensor1 = true;
              else firstNonEmptyOther[k] = true;
            }
          }

          mappedData[i] = newRow;
        }

        if (!isSorted) {
          mappedData.sort((a: any, b: any) => {
            const tsA = typeof a.Timestamp === 'string' ? a.Timestamp : String(a.Timestamp || '');
            const tsB = typeof b.Timestamp === 'string' ? b.Timestamp : String(b.Timestamp || '');
            return tsA < tsB ? -1 : (tsA > tsB ? 1 : 0);
          });
        }

        // Call station meta loader if we found a station ID (from rows or active filter)
        const resolvedStationId = String(stationIdFound || stationQuery || "").trim();
        if (resolvedStationId) {
            if (stationMap[resolvedStationId]) {
                const st = stationMap[resolvedStationId];
                onStationMetaLoaded(
                    st.StationName || resolvedStationId,
                    (st.Latitude || "").toString(),
                    (st.Longitude || "").toString(),
                    String(st.StationID || st.StationId || st.id || resolvedStationId).trim()
                );
            } else {
                const found = findStationByNameOrId(resolvedStationId);
                if (found) {
                    onStationMetaLoaded(
                        found.name,
                        found.lat.toString(),
                        found.lon.toString(),
                        String(found.StationID || found.id || resolvedStationId).trim()
                    );
                } else {
                    onStationMetaLoaded("", "", "", resolvedStationId);
                }
            }
        }

        const tableNames: Record<string, string> = {
          data_vsat5: 'Raw Data (data_vsat5)',
          validdata: 'Valid Data (validdata)',
          validdata2: 'Valid Data 2 (validdata2)'
        };
        const currentTableLabel = tableNames[selectedTable] || selectedTable;

        if (data.autoRepaired) {
          setSuccessMsg(data.repairNotice || `Tabel ${currentTableLabel} otomatis diperbaiki dan berhasil memuat ${mappedData.length} baris data!`);
        } else {
          setSuccessMsg(`Berhasil memuat ${mappedData.length} baris dari tabel ${currentTableLabel}`);
        }
        
        // Determine preferred sensor without extra full-array scans
        const sampleRow = mappedData[0] || {};
        const sensorColumns = Object.keys(sampleRow).filter(k => k !== 'Timestamp');
        
        let preferredSensor = '';
        if (hasSensor1) {
          preferredSensor = 'Sensor1';
        } else if (hasIntp) {
          preferredSensor = 'Intp';
        } else if (hasCombination) {
          preferredSensor = 'combination';
        } else {
          preferredSensor = sensorColumns.find((c: any) => firstNonEmptyOther[c]) || sensorColumns[0] || 'Sensor1';
        }
        
        setFetchProgress(100);
        setFetchStage('Menampilkan grafik di Dashboard...');
        onDataLoaded(mappedData, preferredSensor, { excludeGeneralOutlier, sqlQuery: executedSqlQuery });

      } else {
        const errMsg = data.error || 'Gagal terhubung ke database.';
        setError(errMsg);
        if (data.code === 'ENV_NOT_CONFIGURED') {
          setEnvConfigured(false);
          setShowManualCreds(true);
        }
        if (data.isCrashedTable || errMsg.toLowerCase().includes('marked as crashed') || errMsg.toLowerCase().includes('should be repaired')) {
          setIsCrashedError(true);
        }
        if (data.tableNotFound || data.code === 'ER_NO_SUCH_TABLE') {
          setTableNotFound(true);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan jaringan.');
    } finally {
      window.clearInterval(progressTimer);
      setIsLoading(false);
      setFetchProgress(0);
    }
  };

  const handleRepairTable = async (tableToRepair = selectedTable, mode = 'extended') => {
    setIsRepairing(true);
    setRepairReport(null);
    setError('');
    saveCredentials();

    try {
      const res = await fetch('/api/db/repair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildAuthPayload(),
          table: tableToRepair,
          mode
        })
      });

      const data = await res.json();
      if (data.success) {
        setIsCrashedError(false);
        setRepairReport({
          message: data.message || `Perbaikan tabel ${tableToRepair} selesai.`,
          details: data.repairResult
        });
        setSuccessMsg(`Tabel '${tableToRepair}' berhasil diperbaiki. Mengambil ulang data...`);
        // Otomatis tarik data kembali
        setTimeout(() => {
          handleFetchData();
        }, 1200);
      } else {
        setError(data.error || `Gagal memperbaiki tabel ${tableToRepair}.`);
        if (data.code === 'ENV_NOT_CONFIGURED') {
          setEnvConfigured(false);
          setShowManualCreds(true);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Gagal mengirim permintaan perbaikan tabel.');
    } finally {
      setIsRepairing(false);
    }
  };

  const handleCreateTable = async (targetTable = selectedTable) => {
    setIsCreatingTable(true);
    setError('');
    saveCredentials();

    try {
      const res = await fetch('/api/db/create-table', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...buildAuthPayload(),
          table: targetTable
        })
      });

      const data = await res.json();
      if (data.success) {
        setTableNotFound(false);
        setSuccessMsg(data.message || `Tabel '${targetTable}' berhasil dibuat di basis data.`);
        setTimeout(() => {
          handleFetchData();
        }, 800);
      } else {
        setError(data.error || `Gagal membuat tabel ${targetTable}.`);
        if (data.code === 'ENV_NOT_CONFIGURED') {
          setEnvConfigured(false);
          setShowManualCreds(true);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Gagal mengirim perintah pembuatan tabel.');
    } finally {
      setIsCreatingTable(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCmd(id);
    setTimeout(() => setCopiedCmd(null), 2500);
  };

  return (
    <div className="p-6">
      <div className="flex flex-col gap-6 max-w-4xl mx-auto">
        
        <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
          <div className="w-12 h-12 rounded-xl bg-sky-100 flex items-center justify-center text-sky-600">
            <Database size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight font-display">Koneksi Database MySQL</h1>
            <p className="text-slate-500 font-medium">Hubungkan aplikasi ke database MySQL lokal atau cloud untuk menarik data pasang surut.</p>
          </div>
        </div>

        {/* Credentials Section */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                <Server size={18} />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">Credentials & Server</h2>
                <p className="text-xs text-slate-500 font-medium">Pengaturan alamat host dan port koneksi MySQL</p>
              </div>
            </div>
            {connStatus === 'success' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-full text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Terhubung
              </span>
            )}
            {connStatus === 'error' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-50 text-red-700 border border-red-200/80 rounded-full text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                Gagal
              </span>
            )}
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Alamat Host
              </label>
              <div className="relative">
                <input 
                  type="text" 
                  value={host} 
                  onChange={e => setHost(e.target.value)} 
                  placeholder="e.g. localhost atau IP / domain server MySQL"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-mono text-slate-700 outline-none focus:bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-100 transition-all placeholder:text-slate-400" 
                />
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Port
              </label>
              <input 
                type="text" 
                value={port} 
                onChange={e => setPort(e.target.value)} 
                placeholder="3306"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-mono text-slate-700 outline-none focus:bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-100 transition-all text-center sm:text-left placeholder:text-slate-400" 
              />
            </div>
          </div>

          {showManualCreds ? (
            <div className="mt-4 p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs text-amber-900">
                  <span className="font-bold block">
                    {envConfigured === false
                      ? 'File .env belum dikonfigurasi pada mode offline/lokal ini'
                      : 'Override Kredensial Sesi MySQL'}
                  </span>
                  <span className="text-amber-800">
                    {envConfigured === false
                      ? 'Salin .env.example menjadi .env (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME), atau isi sementara untuk sesi aktif di bawah ini (tidak disimpan permanen di browser).'
                      : 'Kosongkan kolom di bawah jika ingin kembali menggunakan kredensial dari file .env.'}
                  </span>
                </div>
                {envConfigured === true && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowManualCreds(false);
                      setSessionDatabase('');
                      setSessionUser('');
                      setSessionPassword('');
                    }}
                    className="text-[11px] font-bold text-amber-800 hover:text-amber-950 underline shrink-0"
                  >
                    Tutup
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Nama Database
                  </label>
                  <input
                    type="text"
                    value={sessionDatabase}
                    onChange={e => setSessionDatabase(e.target.value)}
                    placeholder="Nama database MySQL"
                    className="w-full bg-white border border-amber-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    User MySQL
                  </label>
                  <input
                    type="text"
                    value={sessionUser}
                    onChange={e => setSessionUser(e.target.value)}
                    placeholder="Username MySQL"
                    className="w-full bg-white border border-amber-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    value={sessionPassword}
                    onChange={e => setSessionPassword(e.target.value)}
                    placeholder="Password (kosongkan jika tidak ada)"
                    className="w-full bg-white border border-amber-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                  />
                </div>
              </div>
            </div>
          ) : envConfigured === true && (
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <ShieldCheck size={14} />
                Kredensial user, password &amp; database dimuat aman dari file <code className="font-mono">.env</code> server.
              </span>
              <button
                type="button"
                onClick={() => setShowManualCreds(true)}
                className="text-sky-700 hover:text-sky-900 font-semibold underline cursor-pointer"
              >
                Gunakan kredensial sesi lain
              </button>
            </div>
          )}

          {isLocalhostApp ? (
            <div className="mt-4 p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 animate-pulse"></span>
                <div>
                  <span className="font-bold text-slate-800">Mode Server Lokal (Localhost):</span>{' '}
                  <span className="text-slate-600">Aplikasi berjalan pada server lokal. Koneksi langsung ke database MySQL pada mesin ini didukung penuh.</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => setHost('localhost')}
                  className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition border ${host === 'localhost' ? 'bg-sky-600 text-white border-sky-600' : 'bg-white hover:bg-sky-100 text-sky-700 border-sky-200'}`}
                >
                  localhost
                </button>
                <button
                  type="button"
                  onClick={() => setHost('127.0.0.1')}
                  className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition border ${host === '127.0.0.1' ? 'bg-sky-600 text-white border-sky-600' : 'bg-white hover:bg-sky-100 text-sky-700 border-sky-200'}`}
                >
                  127.0.0.1
                </button>
                {envDefaultHost && envDefaultHost !== 'localhost' && envDefaultHost !== '127.0.0.1' && (
                  <button
                    type="button"
                    onClick={() => {
                      setHost(envDefaultHost);
                      if (envDefaultPort) setPort(envDefaultPort);
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition border ${host === envDefaultHost ? 'bg-sky-600 text-white border-sky-600' : 'bg-white hover:bg-sky-100 text-sky-700 border-sky-200'}`}
                  >
                    Default (.env)
                  </button>
                )}
              </div>
            </div>
          ) : isPrivateHost(host) && (
            <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200/90 text-amber-800 text-xs flex items-start gap-3">
              <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={18} />
              <div className="space-y-1">
                <div className="font-bold text-amber-900">Alamat IP Jaringan Lokal/Privat Terdeteksi ({host})</div>
                <p className="text-amber-800 leading-relaxed">
                  Aplikasi ini berjalan di container cloud (Google Cloud Run) dan tidak dapat terhubung langsung ke IP privat/intranet lokal (10.x.x.x / 192.168.x.x / 127.0.0.1) tanpa tunnel jaringan.
                </p>
                <div className="pt-1 text-amber-900 font-medium">
                  <strong>Opsi Menghubungkan:</strong>
                  <ul className="list-disc pl-4 mt-0.5 space-y-0.5 text-amber-800">
                    <li>Jalankan aplikasi di komputer lokal Anda menggunakan <code>Start-Tide-Tools.bat</code> atau <code>npm run dev</code> untuk terhubung langsung ke localhost.</li>
                    <li>Gunakan tunnel seperti <strong>ngrok</strong> di server lokal Anda (contoh: <code>ngrok tcp 3306</code>) lalu masukkan host & port ngrok di atas.</li>
                    <li>Gunakan IP Publik / domain server yang port 3306-nya telah di-forward / dibuka di firewall.</li>
                    <li>Atau unggah data langsung via menu <strong>Import CSV</strong> untuk analisis instan tanpa perlu koneksi database langsung.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {connStatus === 'error' && error && (
            <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-3">
              <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={18} />
              <div>
                <div className="font-bold text-red-900">Koneksi Database Gagal</div>
                <p className="text-red-700 mt-0.5 leading-relaxed">{error}</p>
              </div>
            </div>
          )}

          {connStatus === 'success' && (
            <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-3">
              <CheckCircle2 className="text-emerald-600 shrink-0 mt-0.5" size={18} />
              <div>
                <div className="font-bold text-emerald-900">Koneksi Database Berhasil</div>
                <p className="text-emerald-700 mt-0.5">Terhubung ke database MySQL di {host}:{port}. Silakan pilih tabel dan stasiun di bawah untuk menarik data.</p>
              </div>
            </div>
          )}

          <div className="mt-5 flex justify-end">
            <button 
              onClick={handleTestConnection}
              disabled={isTesting}
              className={`flex items-center justify-center gap-2 py-2.5 px-6 rounded-xl text-sm font-bold tracking-wide transition-all shadow-sm ${
                connStatus === 'success' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' :
                connStatus === 'error' ? 'bg-red-600 hover:bg-red-700 text-white' :
                'bg-sky-600 hover:bg-sky-700 text-white'
              } disabled:opacity-70 disabled:cursor-not-allowed`}
            >
              {isTesting ? <RotateCw className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
              {isTesting ? 'Menguji Koneksi...' : connStatus === 'success' ? 'Koneksi Terverifikasi (Uji Lagi)' : connStatus === 'error' ? 'Coba Hubungkan Ulang' : 'Uji & Simpan Koneksi'}
            </button>
          </div>
        </div>

        {/* Query Target Section */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-4">Query to Database</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Pilih Tabel Data</label>
              <div className="relative">
                <TableIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <select 
                  value={selectedTable} 
                  onChange={e => {
                    const nextTable = e.target.value;
                    setSelectedTable(nextTable);
                    setIsCustomQuery(false);
                    setError('');
                    setIsCrashedError(false);
                    setTableNotFound(false);
                    const nextDefaults = DEFAULT_WATER_COLUMNS_BY_TABLE[nextTable] || DEFAULT_WATER_COLUMNS_BY_TABLE.validdata;
                    setAvailableWaterColumns(nextDefaults);
                    setSelectedDataColumns(nextDefaults.map(c => c.col));
                    if (connStatus === 'success') {
                      loadTableWaterColumns(nextTable);
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-sky-500 appearance-none cursor-pointer"
                >
                  <option value="data_vsat5">Raw Data (data_vsat5)</option>
                  <option value="validdata">Valid Data (validdata)</option>
                  <option value="validdata2">Valid Data 2 (validdata2)</option>
                </select>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                  <ChevronDown size={16} />
                </div>
              </div>
            </div>
            
            <div className="md:col-span-2 relative">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Filter Nama/ID Stasiun <span className="text-slate-400 font-normal lowercase tracking-normal">(Opsional)</span></label>
              
              <div 
                className="relative cursor-pointer" 
                onClick={() => setIsStationDropdownOpen(!isStationDropdownOpen)}
              >
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 z-10 flex items-center h-full">
                   <MapPin size={16} />
                </div>
                <div className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-10 py-2.5 text-sm text-slate-700 min-h-[42px] flex items-center">
                   {stationQuery ? stations.find(s => s.id === stationQuery)?.name || stationQuery : "Semua Stasiun"}
                </div>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 z-10 flex items-center h-full pointer-events-none">
                   <ChevronDown size={16} />
                </div>
              </div>

              {isStationDropdownOpen && (
                <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
                   <div className="p-2 border-b border-slate-100 bg-slate-50 relative">
                     <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                     <input 
                       type="text" 
                       autoFocus
                       className="w-full bg-white border border-slate-200 rounded px-3 py-1.5 pl-8 text-sm outline-none focus:ring-2 focus:ring-sky-500" 
                       placeholder="Cari stasiun..."
                       value={stationSearch}
                       onChange={e => setStationSearch(e.target.value)}
                       onClick={e => e.stopPropagation()}
                     />
                   </div>
                   <div className="max-h-60 overflow-y-auto">
                     <div 
                       className={`px-3 py-2 text-sm cursor-pointer hover:bg-sky-50 ${!stationQuery ? 'bg-sky-50 font-bold text-sky-700' : 'text-slate-700'}`}
                       onClick={() => { setStationQuery(''); setIsStationDropdownOpen(false); setStationSearch(''); }}
                     >
                        Semua Stasiun
                     </div>
                     {stations.filter(s => s.name.toLowerCase().includes(stationSearch.toLowerCase()) || s.id.toLowerCase().includes(stationSearch.toLowerCase())).map(st => (
                       <div 
                         key={st.id} 
                         className={`px-3 py-2 text-sm cursor-pointer hover:bg-sky-50 ${stationQuery === st.id ? 'bg-sky-50 font-bold text-sky-700' : 'text-slate-700'}`}
                         onClick={() => { 
  setStationQuery(st.id); 
  setIsStationDropdownOpen(false); 
  setStationSearch(""); 
  const found = findStationByNameOrId(st.id) || findStationByNameOrId(st.name);
  if (found) {
    onStationMetaLoaded(found.name, found.lat.toString(), found.lon.toString(), found.StationID || found.id || st.id);
  } else {
    onStationMetaLoaded(st.name, "", "", st.id);
  }
}}
                       >
                         {st.name} <span className="text-slate-400 text-xs ml-1">({st.id})</span>
                       </div>
                     ))}
                     {stations.filter(s => s.name.toLowerCase().includes(stationSearch.toLowerCase()) || s.id.toLowerCase().includes(stationSearch.toLowerCase())).length === 0 && (
                       <div className="px-3 py-4 text-sm text-center text-slate-500 italic">
                         Stasiun tidak ditemukan. Pastikan Anda telah melakukan Test Connection.
                       </div>
                     )}
                   </div>
                </div>
              )}
            </div>

            {/* Fast Presets for Download Time Range 1 */}
            <div className="md:col-span-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar size={14} className="text-sky-600" />
                  <span>{useSecondRange ? 'Rentang Waktu Unduh Data 1 (Dinamis)' : 'Rentang Waktu Unduh Data (Dinamis)'}</span>
                </label>
                <span className="text-[11px] text-slate-500 font-medium">
                  Pilih preset cepat atau atur tanggal secara mandiri di bawah
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-2 bg-slate-100/90 rounded-xl border border-slate-200">
                {[
                  { key: '24h', label: '24 Jam Terakhir' },
                  { key: '7d', label: '7 Hari' },
                  { key: '30d', label: '30 Hari' },
                  { key: 'this_month', label: 'Bulan Ini' },
                  { key: 'year_2025', label: 'Tahun 2025 (Penuh)', title: 'Template 2025: 2025-01-01 s.d. 2026-01-01' },
                  { key: 'year_2024', label: 'Tahun 2024' },
                  { key: 'this_year', label: 'Tahun Ini' }
                ].map(item => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => applyTimePreset(item.key, 1)}
                    title={item.title}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${activePreset === item.key ? 'bg-sky-600 text-white shadow-xs' : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200/60'}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-1" onContextMenu={e => handleTimeContextMenu(e, 1)}>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                {useSecondRange ? 'Mulai Tanggal (Rentang 1)' : 'Mulai Tanggal'}{' '}
                <span className="text-slate-400 font-normal lowercase tracking-normal">(Otomatis/Bebas Diatur)</span>
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                  type="datetime-local" 
                  value={startDate} 
                  onChange={e => {
                    setStartDate(e.target.value);
                    setActivePreset('custom');
                    setIsCustomQuery(false);
                  }} 
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-sky-500" 
                />
              </div>
            </div>

            <div className="md:col-span-1" onContextMenu={e => handleTimeContextMenu(e, 1)}>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                {useSecondRange ? 'Sampai Tanggal (Rentang 1)' : 'Sampai Tanggal'}{' '}
                <span className="text-slate-400 font-normal lowercase tracking-normal">(Otomatis/Bebas Diatur)</span>
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                  type="datetime-local" 
                  value={endDate} 
                  onChange={e => {
                    setEndDate(e.target.value);
                    setActivePreset('custom');
                    setIsCustomQuery(false);
                  }} 
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-sky-500" 
                />
              </div>
            </div>

            {/* Dual Range Toggle & Second Date Range */}
            <div className="md:col-span-2 p-4 bg-slate-50/90 rounded-xl border border-slate-200 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer select-none group">
                <input
                  type="checkbox"
                  checked={useSecondRange}
                  onChange={e => {
                    setUseSecondRange(e.target.checked);
                    setIsCustomQuery(false);
                    setError('');
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"
                />
                <div className="flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider group-hover:text-sky-700 transition-colors">
                      Fetching 2 Rentang Data Sekaligus
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      useSecondRange
                        ? 'bg-sky-100 text-sky-700 border border-sky-200'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}>
                      {useSecondRange ? '2 Rentang Aktif' : 'Nonaktif (1 Rentang)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Centang opsi ini untuk menarik 2 rentang waktu berbeda secara bersamaan dari stasiun yang sama pada tabel terpilih.
                  </p>
                </div>
              </label>

              {useSecondRange && (
                <div className="pt-3 border-t border-slate-200/90 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar size={14} className="text-sky-600" />
                      Rentang Waktu Unduh Data 2
                    </span>
                    <span className="text-[11px] text-slate-500">Klik kanan input tanggal untuk preset cepat Rentang 2</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 p-2 bg-white rounded-xl border border-slate-200">
                    {[
                      { key: '24h', label: '24 Jam Terakhir' },
                      { key: '7d', label: '7 Hari' },
                      { key: '30d', label: '30 Hari' },
                      { key: 'this_month', label: 'Bulan Ini' },
                      { key: 'year_2025', label: 'Tahun 2025 (Penuh)' },
                      { key: 'year_2024', label: 'Tahun 2024' },
                      { key: 'this_year', label: 'Tahun Ini' }
                    ].map(item => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => applyTimePreset(item.key, 2)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${activePreset2 === item.key ? 'bg-sky-600 text-white shadow-xs' : 'bg-slate-50 hover:bg-slate-200 text-slate-700 border border-slate-200/70'}`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div onContextMenu={e => handleTimeContextMenu(e, 2)}>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                        Mulai Tanggal (Rentang 2)
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                          type="datetime-local"
                          value={startDate2}
                          onChange={e => {
                            setStartDate2(e.target.value);
                            setActivePreset2('custom');
                            setIsCustomQuery(false);
                          }}
                          className="w-full bg-white border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                    <div onContextMenu={e => handleTimeContextMenu(e, 2)}>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                        Sampai Tanggal (Rentang 2)
                      </label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                          type="datetime-local"
                          value={endDate2}
                          onChange={e => {
                            setEndDate2(e.target.value);
                            setActivePreset2('custom');
                            setIsCustomQuery(false);
                          }}
                          className="w-full bg-white border border-slate-200 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Interval Data & Custom Target Minute Selector with Toggle Checklist */}
            <div className="md:col-span-2 p-4 bg-slate-50/90 rounded-xl border border-slate-200 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 cursor-pointer select-none group">
                  <input
                    type="checkbox"
                    checked={useIntervalFilter}
                    onChange={e => {
                      setUseIntervalFilter(e.target.checked);
                      setIsCustomQuery(false);
                      setError('');
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 group-hover:text-sky-700 transition-colors">
                    <Clock size={14} className="text-sky-600" />
                    <span>Filter Interval Fetching Data & Menit Target</span>
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    useIntervalFilter
                      ? 'bg-sky-100 text-sky-700 border border-sky-200'
                      : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                  }`}>
                    {useIntervalFilter ? `Aktif (${effectiveIntervalMinutes} mnt)` : 'Nonaktif (Apa Adanya Sesuai Tabel)'}
                  </span>
                </label>
                <span className="text-[11px] font-medium text-slate-500">
                  {!useIntervalFilter
                    ? 'Seluruh titik waktu yang tersedia di tabel diambil apa adanya'
                    : effectiveIntervalMinutes === 1
                    ? 'Mengambil setiap 1 menit (:00 s.d. :59)'
                    : `Setiap ${effectiveIntervalMinutes} menit pada menit ke-${effectiveTargetMinute} (contoh: ${buildFetchSchedulePreview(effectiveIntervalMinutes, effectiveTargetMinute, startDate)})`}
                </span>
              </div>

              {!useIntervalFilter && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] leading-relaxed">
                  <strong>Mode Interval Apa Adanya:</strong> Filter interval waktu tidak aktif. Data pada rentang yang dipilih akan di-fetching seluruhnya sesuai interval dan ketersediaan baris yang tersimpan pada tabel <code className="font-mono font-bold">{selectedTable}</code>.
                </div>
              )}

              <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 transition-opacity ${useIntervalFilter ? '' : 'opacity-45 pointer-events-none select-none'}`}>
                {/* Left: Interval in Minutes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Interval Data (Menit)</span>
                    <span className="text-[10px] text-slate-400 font-medium">Default: 60 menit (Integer &ge; 1)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { value: '1', label: '1 mnt' },
                      { value: '5', label: '5 mnt' },
                      { value: '10', label: '10 mnt' },
                      { value: '15', label: '15 mnt' },
                      { value: '30', label: '30 mnt' },
                      { value: '60', label: '60 mnt' }
                    ].map(opt => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!useIntervalFilter}
                        onClick={() => {
                          setIntervalPreset(opt.value);
                          setIntervalMinutesInput(opt.value);
                          setIsCustomQuery(false);
                          setError('');
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          intervalPreset === opt.value
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={!useIntervalFilter}
                      onClick={() => {
                        setIntervalPreset('custom');
                        setIsCustomQuery(false);
                        setTimeout(() => customIntervalInputRef.current?.focus(), 0);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        intervalPreset === 'custom'
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                      }`}
                    >
                      Custom
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      ref={customIntervalInputRef}
                      type="text"
                      inputMode="numeric"
                      disabled={!useIntervalFilter}
                      value={intervalMinutesInput}
                      onChange={e => {
                        const nextVal = e.target.value;
                        setIntervalMinutesInput(nextVal);
                        setIsCustomQuery(false);
                        const trimmed = nextVal.trim();
                        if (['1', '5', '10', '15', '30', '60'].includes(trimmed)) {
                          setIntervalPreset(trimmed);
                        } else {
                          setIntervalPreset('custom');
                        }
                      }}
                      placeholder="60"
                      className={`w-full bg-white border rounded-lg pl-3 pr-16 py-2 text-sm font-mono font-bold outline-none focus:ring-2 ${
                        intervalValidationError
                          ? 'border-red-400 text-red-700 focus:ring-red-400'
                          : 'border-slate-200 text-slate-700 focus:ring-sky-500'
                      }`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                      menit
                    </span>
                  </div>
                  {intervalValidationError && (
                    <p className="text-[11px] font-semibold text-red-600">{intervalValidationError}</p>
                  )}
                </div>

                {/* Right: Target Minute (menit ke berapa) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Pada Menit Ke- (0–59)</span>
                    <span className="text-[10px] text-slate-400 font-medium">Default: 0 (Integer 0–59)</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { value: '0', label: ':00' },
                      { value: '15', label: ':15' },
                      { value: '30', label: ':30' },
                      { value: '45', label: ':45' }
                    ].map(minOpt => (
                      <button
                        key={minOpt.value}
                        type="button"
                        disabled={!useIntervalFilter || effectiveIntervalMinutes === 1}
                        onClick={() => {
                          setTargetMinuteInput(minOpt.value);
                          setIsCustomQuery(false);
                          setError('');
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
                          targetMinuteInput.trim() === minOpt.value && effectiveIntervalMinutes !== 1
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'bg-white hover:bg-slate-200 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {minOpt.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                      Menit ke-
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={!useIntervalFilter || effectiveIntervalMinutes === 1}
                      value={targetMinuteInput}
                      onChange={e => {
                        setTargetMinuteInput(e.target.value);
                        setIsCustomQuery(false);
                      }}
                      placeholder="0"
                      className={`w-full bg-white border rounded-lg pl-20 pr-24 py-2 text-sm font-mono font-bold outline-none focus:ring-2 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${
                        targetMinuteValidationError && effectiveIntervalMinutes !== 1
                          ? 'border-red-400 text-red-700 focus:ring-red-400'
                          : 'border-slate-200 text-slate-700 focus:ring-sky-500'
                      }`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-semibold text-slate-400 pointer-events-none">
                      (0 s.d. 59)
                    </span>
                  </div>
                  {effectiveIntervalMinutes === 1 ? (
                    <p className="text-[11px] text-slate-500">
                      Pada interval 1 menit, seluruh data tiap menit akan diambil otomatis.
                    </p>
                  ) : targetMinuteValidationError ? (
                    <p className="text-[11px] font-semibold text-red-600">{targetMinuteValidationError}</p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Isi angka integer <code className="font-mono font-bold text-slate-700">0–59</code> untuk menentukan menit pengambilan data.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Water Level Columns Selector */}
            <div className="md:col-span-2 p-4 bg-slate-50/90 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers size={14} className="text-sky-600" />
                  <span>Data Tinggi Muka yang Di-fetch</span>
                  {isLoadingColumns && <RotateCw size={12} className="animate-spin text-sky-600 ml-1" />}
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    {isAllWaterColumnsSelected
                      ? `Semua data pada ${selectedTable} (${availableWaterColumns.length}/${availableWaterColumns.length})`
                      : `${selectedDataColumns.length} dari ${availableWaterColumns.length} kolom dipilih`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDataColumns(availableWaterColumns.map(c => c.col));
                      setIsCustomQuery(false);
                      setError('');
                    }}
                    disabled={isAllWaterColumnsSelected}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                      isAllWaterColumnsSelected
                        ? 'bg-sky-600 text-white shadow-xs cursor-default'
                        : 'bg-white hover:bg-sky-50 text-sky-700 border border-sky-200'
                    }`}
                  >
                    Semua (Default)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {availableWaterColumns.map(opt => {
                  const isChecked = selectedDataColumns.includes(opt.col);
                  return (
                    <button
                      key={opt.col}
                      type="button"
                      onClick={() => {
                        setIsCustomQuery(false);
                        setError('');
                        setSelectedDataColumns(prev => {
                          if (prev.includes(opt.col)) {
                            return prev.filter(c => c !== opt.col);
                          }
                          const nextSet = new Set([...prev, opt.col]);
                          return availableWaterColumns.map(item => item.col).filter(c => nextSet.has(c));
                        });
                      }}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold border transition-all ${
                        isChecked
                          ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          isChecked
                            ? 'bg-white text-sky-600 border-white'
                            : 'bg-slate-50 border-slate-300 text-transparent'
                        }`}
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <span>{opt.label}</span>
                      {opt.subtitle && opt.subtitle !== opt.label && (
                        <span className={`font-mono text-[10px] ${isChecked ? 'text-sky-100' : 'text-slate-400'}`}>
                          ({opt.subtitle})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {columnsValidationError ? (
                <p className="text-[11px] font-semibold text-red-600">{columnsValidationError}</p>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Secara default seluruh kolom tinggi muka pada tabel <code className="font-mono font-bold text-slate-700">{selectedTable}</code> akan ditarik. Klik item di atas jika ingin memilih sensor/kolom tertentu saja.
                </p>
              )}
            </div>

            {/* Exclude General Outlier Checklist Option */}
            <div className="md:col-span-2 p-4 bg-slate-50/90 rounded-xl border border-slate-200">
              <label className="flex items-start gap-3 cursor-pointer select-none group">
                <input
                  type="checkbox"
                  checked={excludeGeneralOutlier}
                  onChange={e => {
                    setExcludeGeneralOutlier(e.target.checked);
                    setIsCustomQuery(false);
                    setError('');
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"
                />
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider group-hover:text-sky-700 transition-colors">
                      Exclude General Outlier
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        excludeGeneralOutlier
                          ? 'bg-sky-100 text-sky-700 border border-sky-200'
                          : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {excludeGeneralOutlier ? 'Aktif' : 'Nonaktif (Default)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {excludeGeneralOutlier
                      ? 'Dicentang: nilai/baris outlier umum dan kode error ekstrem (NULL, 999, -999, 9999, -9999, atau di luar -200 s.d. 900) akan dikecualikan saat fetch dari database.'
                      : 'Tidak dicentang: seluruh data yang tersedia di database akan di-fetch apa adanya sesuai query pengguna tanpa penyaringan general outlier.'}
                  </p>
                </div>
              </label>
            </div>

            {/* SQL Query Syntax Preview for validdata / validdata2 / data_vsat5 */}
            {(selectedTable === 'validdata' || selectedTable === 'validdata2' || selectedTable === 'data_vsat5') && (
              <div className="md:col-span-2 mt-1 p-4 bg-slate-900 rounded-xl border border-slate-800 text-slate-200 shadow-inner">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono mb-2 font-bold uppercase tracking-wider">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="flex items-center gap-1.5 text-sky-400">
                      <Sparkles size={13} />
                      Syntax MySQL Dinamis (B-Tree Primary Key recID):
                    </span>
                    <span className="text-[10px] bg-sky-950 text-sky-300 border border-sky-800 px-2 py-0.5 rounded font-mono font-normal">
                      Stasiun {currentStCode} &bull; {selectedTable}{useSecondRange ? ' • 2 Rentang' : ''}
                    </span>
                    <span className={`text-[10px] border px-2 py-0.5 rounded font-mono font-normal ${useIntervalFilter ? 'bg-slate-800 text-amber-300 border-slate-700' : 'bg-emerald-950 text-emerald-300 border-emerald-800'}`}>
                      {useIntervalFilter
                        ? `Interval ${effectiveIntervalMinutes} mnt${effectiveIntervalMinutes > 1 ? ` • Menit :${String(effectiveTargetMinute).padStart(2, '0')}` : ''}`
                        : 'Interval Apa Adanya (Sesuai Tabel)'}
                    </span>
                    <span className="text-[10px] bg-slate-800 text-emerald-300 border border-slate-700 px-2 py-0.5 rounded font-mono font-normal">
                      {isAllWaterColumnsSelected ? 'Semua Data Tinggi Muka' : `${selectedDataColumns.length} Kolom Terpilih`}
                    </span>
                    <span className={`text-[10px] border px-2 py-0.5 rounded font-mono font-normal ${excludeGeneralOutlier ? 'bg-rose-950/70 text-rose-300 border-rose-800' : 'bg-slate-800 text-slate-300 border-slate-700'}`}>
                      {excludeGeneralOutlier ? 'Exclude General Outlier' : 'Semua Data Query'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400 bg-emerald-950/80 border border-emerald-700/60 px-2 py-0.5 rounded text-[9px] font-mono">
                      ORDER BY recID ASC
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isCustomQuery) {
                          setCustomQueryText(dynamicValidDataQuery);
                        }
                        setIsCustomQuery(!isCustomQuery);
                      }}
                      className="text-xs text-sky-400 hover:text-sky-300 underline font-sans font-semibold cursor-pointer ml-1"
                    >
                      {isCustomQuery ? 'Kembali ke Syntax Dinamis' : 'Edit Query'}
                    </button>
                  </div>
                </div>

                {isCustomQuery ? (
                  <div className="space-y-2">
                    <textarea
                      value={customQueryText}
                      onChange={e => setCustomQueryText(e.target.value)}
                      rows={3}
                      className="w-full font-mono text-xs text-amber-200 bg-slate-950 p-3 rounded-lg border border-amber-500/50 outline-none focus:ring-2 focus:ring-amber-400/50 leading-relaxed"
                    />
                    <div className="flex items-center justify-between text-[10px] text-amber-400/80">
                      <span>*Mode Edit: query di atas akan dieksekusi langsung ke MySQL saat tombol Import Data ditekan.</span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomQuery(false);
                          setCustomQueryText('');
                        }}
                        className="text-sky-400 hover:underline font-bold"
                      >
                        Reset ke Syntax Dinamis
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="font-mono text-xs text-sky-300 break-all bg-slate-950/90 p-3 rounded-lg border border-slate-800 select-all leading-relaxed shadow-inner">
                      {currentValidDataQuery}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400 mt-2.5 pt-2 border-t border-slate-800/80">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-slate-400">{useSecondRange ? 'Rentang 1:' : 'Rentang Waktu Dinamis:'}</span>
                        <code className="text-emerald-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 font-mono">recID Awal: {currentStartRecId}</code>
                        <span className="text-slate-500">&rarr;</span>
                        <code className="text-emerald-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 font-mono">recID Akhir: {currentEndRecId}</code>
                        {useSecondRange && (
                          <>
                            <span className="text-slate-400 ml-1">Rentang 2:</span>
                            <code className="text-sky-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 font-mono">recID Awal: {currentStartRecId2}</code>
                            <span className="text-slate-500">&rarr;</span>
                            <code className="text-sky-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 font-mono">recID Akhir: {currentEndRecId2}</code>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(currentValidDataQuery, 'recid-query')}
                        className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-mono text-[10px] font-bold ml-auto"
                      >
                        {copiedCmd === 'recid-query' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                        <span>{copiedCmd === 'recid-query' ? 'Tersalin' : 'Salin Syntax'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

          </div>

          {/* Table Not Found (ER_NO_SUCH_TABLE) Box */}
          {tableNotFound && (
            <div className="mt-5 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              <div className="flex items-start gap-3">
                <AlertTriangle className="text-amber-600 mt-0.5 shrink-0" size={18} />
                <div className="flex-1 space-y-2">
                  <div>
                    <h4 className="text-sm font-bold text-amber-900">Tabel '{selectedTable}' Belum Ada di Database</h4>
                    <p className="text-amber-800 mt-0.5">
                      Tabel <code className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">{selectedTable}</code> belum ada dalam skema basis data MySQL.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      disabled={isCreatingTable}
                      onClick={() => handleCreateTable(selectedTable)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-bold transition shadow-sm disabled:opacity-50"
                    >
                      {isCreatingTable ? <RotateCw className="animate-spin" size={14} /> : <PlusCircle size={14} />}
                      {isCreatingTable ? 'Sedang Membuat Tabel...' : `Buat Tabel '${selectedTable}' Sekarang (Auto-Create)`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Crashed Table / Repair Tools Panel */}
          {isCrashedError && (
            <div className={`mt-5 p-4 rounded-xl border text-xs ${isCrashedError ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
              <div className="flex items-start gap-3">
                <Wrench className={`${isCrashedError ? 'text-rose-600' : 'text-sky-600'} mt-0.5 shrink-0`} size={20} />
                <div className="flex-1 space-y-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className={`text-sm font-bold ${isCrashedError ? 'text-rose-900' : 'text-slate-900'}`}>
                        {isCrashedError ? `Peringatan: Tabel '${selectedTable}' Ditandai Crashed / Corrupt` : `Alat Perbaikan Tabel MyISAM (${selectedTable})`}
                      </h4>
                      {isCrashedError && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-200 text-rose-800">
                          Error 145 / Crashed
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 leading-relaxed ${isCrashedError ? 'text-rose-800' : 'text-slate-600'}`}>
                      Pada MySQL MyISAM, jika komputer atau layanan MySQL berhenti mendadak saat operasi tulis berlangsung, berkas indeks (<code className="font-mono font-bold">.MYI</code>) dapat mengalami korupsi dan MySQL memunculkan pesan <em className="font-serif">"Table is marked as crashed and should be repaired"</em>. Jalankan perintah perbaikan di bawah untuk memperbaiki tabel secara otomatis:
                    </p>
                  </div>

                  {/* 1-Click Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isRepairing}
                      onClick={() => handleRepairTable(selectedTable, 'extended')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition shadow-sm disabled:opacity-50"
                    >
                      {isRepairing ? <RotateCw className="animate-spin" size={14} /> : <Wrench size={14} />}
                      {isRepairing ? 'Sedang Memperbaiki...' : `Perbaiki '${selectedTable}' Sekarang (REPAIR TABLE EXTENDED)`}
                    </button>

                    <button
                      type="button"
                      disabled={isRepairing}
                      onClick={() => handleRepairTable(selectedTable, 'quick')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold transition disabled:opacity-50"
                    >
                      Perbaikan Cepat (QUICK)
                    </button>

                    <button
                      type="button"
                      disabled={isRepairing}
                      onClick={() => handleRepairTable(selectedTable, 'use_frm')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold transition disabled:opacity-50"
                      title="Gunakan berkas format .frm jika header index rusak parah"
                    >
                      Gunakan Header .frm (USE_FRM)
                    </button>
                  </div>

                  {/* Repair Output Message if available */}
                  {repairReport && (
                    <div className="p-3 bg-white border border-emerald-200 rounded-lg text-emerald-800 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <CheckCircle2 size={15} className="text-emerald-600" />
                        <span>{repairReport.message}</span>
                      </div>
                      {Array.isArray(repairReport.details) && repairReport.details.length > 0 && (
                        <div className="font-mono text-[11px] text-slate-600 bg-slate-50 p-2 rounded border border-slate-200 mt-1">
                          {repairReport.details.map((d: any, idx: number) => (
                            <div key={idx}>
                              {d.Table} &bull; {d.Op} &bull; {d.Msg_type}: <span className="font-bold text-emerald-700">{d.Msg_text}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Manual Commands Accordion for Localhost/Windows/XAMPP */}
                  <div className="pt-2 border-t border-slate-200/80 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <Terminal size={13} />
                      <span>Atau Jalankan Manual di Localhost / XAMPP:</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                      {/* Option A: SQL Query */}
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-col justify-between">
                        <div>
                          <span className="font-bold text-slate-700 block mb-1">Via phpMyAdmin / HeidiSQL / MySQL Console:</span>
                          <code className="block font-mono bg-slate-100 text-slate-800 p-1.5 rounded select-all text-[10.5px]">
                            USE &lt;nama_database&gt;;<br />
                            REPAIR TABLE {selectedTable} EXTENDED;
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(`USE <nama_database>;\nREPAIR TABLE ${selectedTable} EXTENDED;`, 'sql')}
                          className="mt-2 text-[10px] font-bold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 self-end"
                        >
                          {copiedCmd === 'sql' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                          {copiedCmd === 'sql' ? 'Tersalin' : 'Salin Perintah SQL'}
                        </button>
                      </div>

                      {/* Option B: Windows Command Prompt (myisamchk) */}
                      <div className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-col justify-between">
                        <div>
                          <span className="font-bold text-slate-700 block mb-1">Via Windows Command Prompt (myisamchk):</span>
                          <code className="block font-mono bg-slate-100 text-slate-800 p-1.5 rounded select-all text-[10.5px]">
                            myisamchk -r -v "C:\xampp\mysql\data\&lt;nama_database&gt;\{selectedTable}.MYI"
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(`myisamchk -r -v "C:\\xampp\\mysql\\data\\<nama_database>\\${selectedTable}.MYI"`, 'cli')}
                          className="mt-2 text-[10px] font-bold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 self-end"
                        >
                          {copiedCmd === 'cli' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                          {copiedCmd === 'cli' ? 'Tersalin' : 'Salin Perintah CLI'}
                        </button>
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            </div>
          )}
          
          {error && !isCrashedError && !tableNotFound && (
            <div className="mt-6 p-4 rounded-xl bg-red-50 border border-red-100 flex items-start gap-3">
              <AlertCircle className="text-red-500 mt-0.5 shrink-0" size={18} />
              <div>
                <h4 className="text-sm font-bold text-red-800">Gagal Mengambil Data</h4>
                <p className="text-xs text-red-600 mt-1">{error}</p>
              </div>
            </div>
          )}
          
          {successMsg && (
            <div className="mt-6 p-4 rounded-xl bg-emerald-50 border border-emerald-100 flex items-start gap-3">
              <CheckCircle2 className="text-emerald-500 mt-0.5 shrink-0" size={18} />
              <div>
                <h4 className="text-sm font-bold text-emerald-800">Berhasil Ditarik</h4>
                <p className="text-xs text-emerald-600 mt-1">{successMsg}</p>
              </div>
            </div>
          )}

          {isLoading && (
            <div className="mt-6 p-4 rounded-xl bg-sky-50/70 border border-sky-200 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-slate-700 truncate">{fetchStage}</span>
                <span className="text-xs font-black font-mono text-[#0284c7] tabular-nums shrink-0">
                  {Math.min(100, Math.max(0, Math.round(fetchProgress)))}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-sky-200/80">
                <div
                  className="h-full bg-gradient-to-r from-[#0284c7] to-sky-400 rounded-full transition-all duration-200 ease-out"
                  style={{ width: `${Math.min(100, Math.max(0, Math.round(fetchProgress)))}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-3">
            {isCrashedError && (
              <button
                type="button"
                disabled={isRepairing}
                onClick={() => handleRepairTable(selectedTable, 'extended')}
                className="flex items-center gap-2 px-5 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold tracking-wide transition-colors shadow-md disabled:opacity-70"
              >
                {isRepairing ? <RotateCw className="animate-spin" size={18} /> : <Wrench size={18} />}
                {isRepairing ? "Memperbaiki..." : `Perbaiki ${selectedTable}`}
              </button>
            )}
            <button 
              onClick={handleFetchData}
              disabled={isLoading || isRepairing || (!isCustomQuery && Boolean((useIntervalFilter && (intervalValidationError || (parsedIntervalMinutes !== 1 && targetMinuteValidationError))) || columnsValidationError))}
              className="flex items-center gap-2 px-6 py-3 bg-[#1e293b] hover:bg-black text-white rounded-xl text-sm font-black tracking-widest uppercase transition-colors shadow-md disabled:opacity-70 disabled:cursor-not-allowed"
            >
              <Download size={18} />
              {isLoading ? `Mengambil Data (${Math.min(100, Math.max(0, Math.round(fetchProgress)))}%)...` : "Import Data"}
            </button>
          </div>
          
        </div>
      </div>
      
      {/* Context Menu for Time Preset */}
      {timePresetMenuPos && (
          <div 
            className="fixed z-50 bg-white border border-slate-200 rounded-lg shadow-xl w-48 text-sm overflow-hidden flex flex-col"
            style={{ top: timePresetMenuPos.y, left: timePresetMenuPos.x }}
            onClick={e => e.stopPropagation()}
          >
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 font-bold text-slate-500 text-xs tracking-widest uppercase flex items-center justify-center">
                  {useSecondRange ? `Pilih Waktu (R${timePresetTargetRange})` : 'Pilih Waktu'}
              </div>
              <div className="py-1">
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('24h')}>24 jam terakhir</button>
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('1w')}>1 minggu terakhir</button>
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('1m')}>1 Bulan terakhir</button>
              </div>
              <div className="border-t border-slate-100 py-1">
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('today')}>Hari ini</button>
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('this_week')}>Pekan ini</button>
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('this_month')}>Bulan ini</button>
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('this_year')}>Tahun ini</button>
              </div>
              <div className="border-t border-slate-100 py-1">
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('specific_day')}>Satu Hari Tertentu</button>
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('specific_month')}>Satu Bulan Tertentu</button>
                  <button className="w-full text-left px-4 py-1.5 hover:bg-sky-50 text-slate-700 transition" onClick={() => applyTimePreset('specific_year')}>Satu Tahun Tertentu</button>
              </div>
          </div>
      )}
    </div>
  );
}
