import dotenv from "dotenv";
import fs from "fs";
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import mysql from "mysql2/promise";
import cors from "cors";
import { ProxyAgent, setGlobalDispatcher } from "undici";

const envCandidates = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "..", ".env"),
];
for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

// Configure proxy for native fetch if environment variables are set
const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
if (proxyUrl) {
  try {
    const proxyAgent = new ProxyAgent(proxyUrl);
    setGlobalDispatcher(proxyAgent);
    console.log(`[Proxy] Configured native fetch to use proxy: ${proxyUrl}`);
  } catch (error) {
    console.error("[Proxy] Failed to configure proxy agent:", error);
  }
}

// MySQL Connection Pool (Lazy initialized or created on demand based on connection details)

function isPrivateHost(host: string): boolean {
  if (!host) return false;
  const trimmed = String(host).trim().toLowerCase();
  if (trimmed === 'localhost' || trimmed === '127.0.0.1' || trimmed === '::1') return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(trimmed)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(trimmed)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(trimmed)) return true;
  return false;
}

function formatDbErrorMessage(error: any, host: string, port: any): string {
  const isPriv = isPrivateHost(host);
  const msg = String(error?.message || '');
  if (msg.toLowerCase().includes('marked as crashed') || error.errno === 145 || error.errno === 1194 || error.errno === 144) {
    return `${msg}. File tabel MyISAM rusak (crashed). Anda dapat memperbaikinya secara langsung menggunakan tombol 'Perbaiki Tabel' (REPAIR TABLE).`;
  }
  if (error.code === 'ER_NO_SUCH_TABLE') {
    return `Tabel tidak ditemukan di database (${msg}). Silakan periksa nama tabel atau buat tabel baru.`;
  }
  if (error.code === 'ETIMEDOUT') {
    if (isPriv) {
      return `Koneksi timeout (ETIMEDOUT) ke ${host}:${port}. Alamat '${host}' adalah IP jaringan privat lokal (LAN/intranet). Jika aplikasi berjalan di cloud, gunakan tunnel atau jalankan aplikasi di localhost.`;
    }
    return `Koneksi timeout (ETIMEDOUT) ke ${host}:${port}. Pastikan database aktif dan port ${port} terbuka di firewall internet publik.`;
  }
  if (error.code === 'ECONNREFUSED') {
    return `Koneksi ditolak (ECONNREFUSED) pada ${host}:${port}. Pastikan layanan MySQL sedang berjalan dan mengizinkan koneksi (bind-address 0.0.0.0 atau localhost).`;
  }
  if (error.code === 'ER_ACCESS_DENIED_ERROR') {
    return `Akses ditolak (ER_ACCESS_DENIED_ERROR). Periksa kembali username dan password database MySQL.`;
  }
  if (error.code === 'ENOTFOUND') {
    return `Host '${host}' tidak ditemukan (ENOTFOUND). Pastikan hostname atau alamat IP sudah benar.`;
  }
  return error.message || 'Gagal terhubung ke database';
}

function resolveDbConfig(body: any = {}) {
  const host = (typeof body?.host === 'string' && body.host.trim())
    ? body.host.trim()
    : (process.env.DB_HOST || '').trim();
  const rawPort = (body?.port !== undefined && body?.port !== null && String(body.port).trim())
    ? String(body.port).trim()
    : (process.env.DB_PORT || '3306').trim();
  const port = parseInt(rawPort, 10) || 3306;
  const hasExplicitUser = typeof body?.user === 'string' && body.user.trim().length > 0;
  const user = hasExplicitUser
    ? body.user.trim()
    : (process.env.DB_USER || '').trim();
  const password = (hasExplicitUser && typeof body?.password === 'string')
    ? body.password
    : ((typeof body?.password === 'string' && body.password.length > 0)
      ? body.password
      : (process.env.DB_PASSWORD ?? ''));
  const database = (typeof body?.database === 'string' && body.database.trim())
    ? body.database.trim()
    : (process.env.DB_NAME || '').trim();
  return { host, port, user, password, database };
}

function validateDbConfig(cfg: ReturnType<typeof resolveDbConfig>): string | null {
  if (!cfg.host) return "Alamat host MySQL belum diisi. Isi Alamat Host di Panel Connect atau atur DB_HOST di file .env.";
  if (!cfg.user) return "Kredensial DB_USER belum dikonfigurasi di file .env. Silakan atur DB_USER di file .env atau masukkan User MySQL langsung di Panel Connect.";
  if (!cfg.database) return "Nama database DB_NAME belum dikonfigurasi di file .env. Silakan atur DB_NAME di file .env atau masukkan Nama Database langsung di Panel Connect.";
  return null;
}

function sanitizeTableName(table: any, fallback = ''): string {
  if (typeof table === 'string' && /^[a-zA-Z0-9_]+$/.test(table.trim())) {
    return table.trim();
  }
  return fallback;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Non-sensitive database endpoint metadata (never exposes user, password, or database name)
  app.get("/api/db/config", (_req, res) => {
    const host = (process.env.DB_HOST || '').trim();
    const port = (process.env.DB_PORT || '3306').trim();
    const configured = Boolean(
      host &&
      (process.env.DB_USER || '').trim() &&
      (process.env.DB_NAME || '').trim()
    );
    res.json({ success: true, host, port, configured });
  });

  // API POST route to test database connection
  app.post("/api/db/test", async (req, res) => {
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }
    let connection;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database || undefined,
        connectTimeout: 4000,
        dateStrings: true
      });
      await connection.execute("SELECT 1");
      res.json({ success: true, message: "Koneksi berhasil.", host: cfg.host, port: String(cfg.port) });
    } catch (error: any) {
      console.warn(`[DB Test] ${error.code || 'FAIL'}: ${error.message} (${cfg.host}:${cfg.port})`);
      const errMsg = formatDbErrorMessage(error, cfg.host, cfg.port);
      res.json({ success: false, error: errMsg, code: error.code });
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  });

function getStationCode(station: any): string {
  if (!station || !String(station).trim()) return '20';
  const trimmed = String(station).trim();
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

function formatTo14Digits(dateVal: any, isEnd: boolean = false): string {
  if (!dateVal) {
    const now = new Date();
    if (isEnd) {
      return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    } else {
      const past = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
      return `${past.getFullYear()}${String(past.getMonth() + 1).padStart(2, '0')}${String(past.getDate()).padStart(2, '0')}${String(past.getHours()).padStart(2, '0')}${String(past.getMinutes()).padStart(2, '0')}${String(past.getSeconds()).padStart(2, '0')}`;
    }
  }
  if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dateVal.getFullYear()}${pad(dateVal.getMonth() + 1)}${pad(dateVal.getDate())}${pad(dateVal.getHours())}${pad(dateVal.getMinutes())}${pad(dateVal.getSeconds())}`;
  }
  const digits = String(dateVal).replace(/\D/g, '');
  if (digits.length >= 14) {
    return digits.slice(0, 14);
  }
  if (digits.length === 12) {
    return digits + (isEnd && digits.endsWith('59') ? '59' : '00');
  }
  if (digits.length === 8) {
    return digits + (isEnd ? '235959' : '000000');
  }
  return digits.padEnd(14, '0');
}

function parseStrictInteger(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function normalizeAnchorDatetime(startDateVal: unknown, targetMinute: number): string {
  const safeMin = String(targetMinute).padStart(2, '0');
  if (typeof startDateVal === 'string' && startDateVal.trim()) {
    const m = startDateVal.trim().match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2})/);
    if (m) {
      return `${m[1]} ${m[2]}:${safeMin}:00`;
    }
  }
  return `2000-01-01 00:${safeMin}:00`;
}

function deduplicateRowsByMinute(rows: any[]): any[] {
  if (!Array.isArray(rows) || rows.length <= 1) return rows;
  const result: any[] = [];
  let lastMinuteKey = '';
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const tsRaw = row?.TimeStamp ?? row?.Timestamp;
    if (tsRaw) {
      const minuteKey = String(tsRaw).slice(0, 16);
      if (minuteKey === lastMinuteKey) {
        continue;
      }
      lastMinuteKey = minuteKey;
    }
    result.push(row);
  }
  return result;
}

const NON_WATER_LEVEL_QUERY_COLS = new Set([
  'recid', 'stationid', 'timestamp',
  'createdata', 'createby', 'last_update', 'updateby',
  'prediction', 'source', 'operator', 'remark'
]);

const GENERAL_OUTLIER_MIN = -200;
const GENERAL_OUTLIER_MAX = 900;

function isGeneralOutlierValue(val: unknown): boolean {
  if (val === null || val === undefined || val === '') return true;
  const num = typeof val === 'number'
    ? val
    : parseFloat(String(val).trim().replace(',', '.'));
  if (!Number.isFinite(num)) return true;
  return num === 999 || num === -999 || num === 9999 || num === -9999 || num < GENERAL_OUTLIER_MIN || num > GENERAL_OUTLIER_MAX;
}

function isWaterLevelColumnMeta(row: any): boolean {
  const fieldName = String(row?.Field || '').trim();
  if (!fieldName) return false;
  const lower = fieldName.toLowerCase();
  if (NON_WATER_LEVEL_QUERY_COLS.has(lower) || lower.startsWith('ercd')) return false;
  const fieldType = String(row?.Type || '').toLowerCase();
  const isStandardWaterCol = /^(sensor\d+|combination|intp|interpolation)$/i.test(fieldName);
  const isNumericCol = !fieldType || fieldType.includes('double') || fieldType.includes('float') || fieldType.includes('decimal') || fieldType.includes('real') || fieldType.includes('numeric') || fieldType.includes('int');
  return isStandardWaterCol || isNumericCol;
}

function sanitizeRowForGeneralOutliersInPlace(row: any, waterCols: string[]): boolean {
  if (!row || typeof row !== 'object') return false;
  if (waterCols.length === 0) return true;
  let hasAnyValidVal = false;
  for (let c = 0; c < waterCols.length; c++) {
    const col = waterCols[c];
    if (!(col in row)) continue;
    if (isGeneralOutlierValue(row[col])) {
      row[col] = null;
    } else {
      hasAnyValidVal = true;
    }
  }
  return hasAnyValidVal;
}

  // API POST route to fetch data from dynamic connection with auto-repair support
  app.post("/api/db/connect", async (req, res) => {
    const {
      table,
      station,
      startDate,
      endDate,
      useSecondRange,
      startDate2,
      endDate2,
      useIntervalFilter,
      queryOverride,
      intervalMinutes,
      targetMinute,
      selectedColumns,
      excludeGeneralOutlier
    } = req.body;
    const shouldExcludeGeneralOutliers = excludeGeneralOutlier === true;
    const shouldFilterInterval = useIntervalFilter !== false;
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }

    const safeTable = sanitizeTableName(table);
    if (!safeTable) {
      return res.status(400).json({ success: false, error: "Nama tabel tidak valid." });
    }

    const hasCustomOverride = Boolean(queryOverride && typeof queryOverride === 'string' && queryOverride.trim());
    const isMainTimeSeriesTable = safeTable === 'validdata' || safeTable === 'validdata2' || safeTable === 'data_vsat5';
    const hasSecondRange = useSecondRange === true && !hasCustomOverride && isMainTimeSeriesTable;

    let validIntervalMinutes = 60;
    let validTargetMinute = 0;
    let requestedWaterCols: string[] | null = null;

    if (!hasCustomOverride && isMainTimeSeriesTable) {
      if (shouldFilterInterval) {
        if (intervalMinutes !== undefined && intervalMinutes !== null && intervalMinutes !== '') {
          const parsedInterval = parseStrictInteger(intervalMinutes);
          if (parsedInterval === null || parsedInterval < 1 || parsedInterval > 43200) {
            return res.status(400).json({
              success: false,
              error: "Interval data harus berupa bilangan bulat (integer) minimal 1 menit dan maksimal 43200 menit."
            });
          }
          validIntervalMinutes = parsedInterval;
        }

        if (targetMinute !== undefined && targetMinute !== null && targetMinute !== '') {
          const parsedMinute = parseStrictInteger(targetMinute);
          if (parsedMinute === null || parsedMinute < 0 || parsedMinute > 59) {
            return res.status(400).json({
              success: false,
              error: "Kustomisasi menit ke-berapa harus berupa bilangan bulat (integer) antara 0 sampai 59."
            });
          }
          validTargetMinute = parsedMinute;
        }
      }

      if (selectedColumns !== undefined && selectedColumns !== null) {
        if (!Array.isArray(selectedColumns) || selectedColumns.length === 0) {
          return res.status(400).json({
            success: false,
            error: "Pilih minimal 1 kolom data tinggi muka untuk difetching."
          });
        }
        const normalizedRequested: string[] = [];
        for (const col of selectedColumns) {
          if (typeof col !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(col.trim())) {
            return res.status(400).json({
              success: false,
              error: "Nama kolom data tidak valid."
            });
          }
          const trimmedCol = col.trim();
          if (!normalizedRequested.some(c => c.toLowerCase() === trimmedCol.toLowerCase())) {
            normalizedRequested.push(trimmedCol);
          }
        }
        requestedWaterCols = normalizedRequested;
      }
    }

    let connection: mysql.Connection | undefined;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database || undefined,
        connectTimeout: 5000,
        dateStrings: true
      });

      let query = `SELECT * FROM \`${safeTable}\``;
      const params: any[] = [];

      if (safeTable.toLowerCase() === 'stationlist') {
        let rows;
        try {
          [rows] = await connection.query(`SELECT * FROM \`stationlist\``);
        } catch (e1) {
          try {
            [rows] = await connection.query(`SELECT * FROM \`StationList\``);
          } catch (e2) {
            [rows] = await connection.query(`SELECT * FROM \`station_list\``);
          }
        }
        return res.json({ success: true, data: rows });
      }

      let recIdWhereClause = '';
      let intervalClause = '';
      if (hasCustomOverride) {
        const trimmedOverride = String(queryOverride).trim();
        if (!/^\s*select\b/i.test(trimmedOverride)) {
          return res.status(400).json({ success: false, error: "Hanya query SELECT yang diperbolehkan pada menu Import Data." });
        }
        query = trimmedOverride;
      } else if (isMainTimeSeriesTable) {
        // Syntax MySQL dinamis cepat menggunakan clustered B-Tree primary key recID
        const stCode = getStationCode(station).replace(/[^a-zA-Z0-9_-]/g, '') || '20';
        const startDigits = formatTo14Digits(startDate, false);
        const endDigits = formatTo14Digits(endDate, true);
        const rawStartRecId = `${stCode}${startDigits}`;
        const rawEndRecId = `${stCode}${endDigits}`;
        const [startRecId, endRecId] = rawStartRecId <= rawEndRecId ? [rawStartRecId, rawEndRecId] : [rawEndRecId, rawStartRecId];

        if (hasSecondRange) {
          const startDigits2 = formatTo14Digits(startDate2, false);
          const endDigits2 = formatTo14Digits(endDate2, true);
          const rawStartRecId2 = `${stCode}${startDigits2}`;
          const rawEndRecId2 = `${stCode}${endDigits2}`;
          const [startRecId2, endRecId2] = rawStartRecId2 <= rawEndRecId2 ? [rawStartRecId2, rawEndRecId2] : [rawEndRecId2, rawStartRecId2];
          recIdWhereClause = '((recID BETWEEN ? AND ?) OR (recID BETWEEN ? AND ?))';
          params.push(startRecId, endRecId, startRecId2, endRecId2);
        } else {
          recIdWhereClause = 'recID BETWEEN ? AND ?';
          params.push(startRecId, endRecId);
        }

        if (shouldFilterInterval) {
          if (validIntervalMinutes === 60) {
            intervalClause = ' AND MINUTE(TimeStamp) = ?';
            params.push(validTargetMinute);
          } else if (validIntervalMinutes > 1 && 60 % validIntervalMinutes === 0) {
            intervalClause = ' AND MOD(MINUTE(TimeStamp) - ? + 60, ?) = 0';
            params.push(validTargetMinute, validIntervalMinutes);
          } else if (validIntervalMinutes > 1) {
            const anchorTs = normalizeAnchorDatetime(startDate, validTargetMinute);
            intervalClause = " AND MOD(TIMESTAMPDIFF(MINUTE, ?, DATE_FORMAT(TimeStamp, '%Y-%m-%d %H:%i:00')), ?) = 0";
            params.push(anchorTs, validIntervalMinutes);
          }
        }

        query = `SELECT * FROM \`${safeTable}\` WHERE ${recIdWhereClause}${intervalClause} ORDER BY recID ASC`;
      }

      const prepareMainQuery = async () => {
        let effectiveQuery = query;
        let effectiveParams = [...params];
        let activeWaterCols: string[] = [];

        if (!hasCustomOverride && isMainTimeSeriesTable && ((requestedWaterCols && requestedWaterCols.length > 0) || shouldExcludeGeneralOutliers)) {
          const [descRows]: any = await connection!.query(`DESCRIBE \`${safeTable}\``);
          const descList = Array.isArray(descRows) ? descRows : [];
          const actualCols: string[] = descList.map((r: any) => String(r.Field || '')).filter(Boolean);
          const lowerToActual = new Map<string, string>();
          for (const actualCol of actualCols) {
            lowerToActual.set(actualCol.toLowerCase(), actualCol);
          }

          if (requestedWaterCols && requestedWaterCols.length > 0) {
            const resolvedSelectCols: string[] = [];
            const pushIfActualExists = (candidateLower: string) => {
              const matched = lowerToActual.get(candidateLower);
              if (matched && !resolvedSelectCols.includes(matched)) {
                resolvedSelectCols.push(matched);
              }
            };

            // Sertakan kolom kunci, stasiun, dan waktu agar pemetaan seri waktu tetap utuh
            pushIfActualExists('recid');
            pushIfActualExists('stationid');
            pushIfActualExists('timestamp');

            for (const reqCol of requestedWaterCols) {
              const reqLower = reqCol.toLowerCase();
              let matched = lowerToActual.get(reqLower);
              if (!matched && reqLower === 'intp') {
                matched = lowerToActual.get('interpolation');
              } else if (!matched && reqLower === 'interpolation') {
                matched = lowerToActual.get('intp');
              }
              if (matched) {
                if (!activeWaterCols.includes(matched)) {
                  activeWaterCols.push(matched);
                }
                if (!resolvedSelectCols.includes(matched)) {
                  resolvedSelectCols.push(matched);
                }
              }
            }

            if (activeWaterCols.length === 0) {
              const err: any = new Error(`Kolom data yang dipilih (${requestedWaterCols.join(', ')}) tidak ditemukan pada tabel '${safeTable}'.`);
              err.isColumnValidationError = true;
              throw err;
            }

            const selectColsSql = resolvedSelectCols.map(c => `\`${c}\``).join(', ');
            effectiveQuery = `SELECT ${selectColsSql} FROM \`${safeTable}\` WHERE ${recIdWhereClause}${intervalClause} ORDER BY recID ASC`;
          } else {
            activeWaterCols = descList
              .filter(isWaterLevelColumnMeta)
              .map((r: any) => String(r.Field).trim())
              .filter(Boolean);
          }

          if (shouldExcludeGeneralOutliers && activeWaterCols.length > 0) {
            const outlierSqlParts = activeWaterCols.map(col => {
              effectiveParams.push(GENERAL_OUTLIER_MIN, GENERAL_OUTLIER_MAX);
              return `(\`${col}\` IS NOT NULL AND \`${col}\` BETWEEN ? AND ?)`;
            });
            const outlierWhereClause = ` AND (${outlierSqlParts.join(' OR ')})`;
            effectiveQuery = effectiveQuery.replace(
              /\s+ORDER BY recID ASC$/i,
              `${outlierWhereClause} ORDER BY recID ASC`
            );
          }
        }

        return { effectiveQuery, effectiveParams, activeWaterCols };
      };

      const streamMainQuery = async (extraMeta?: { autoRepaired?: boolean; repairNotice?: string; repairDetails?: any }) => {
        const { effectiveQuery, effectiveParams, activeWaterCols } = await prepareMainQuery();
        const shouldDeduplicate = !hasCustomOverride && isMainTimeSeriesTable && shouldFilterInterval;

        await new Promise<void>((resolve, reject) => {
          const rawConn = (connection as any).connection;
          const queryObj = rawConn.query(effectiveQuery, effectiveParams);
          const rowStream = queryObj.stream({ highWaterMark: 256 });

          let headersStarted = false;
          let emittedAny = false;
          let lastMinuteKey = '';
          let inferredWaterCols: string[] | null = activeWaterCols.length > 0 ? activeWaterCols : null;
          let batchParts: string[] = [];
          let settled = false;
          let aborted = false;

          const cleanup = () => {
            res.off('close', onClientClose);
          };

          const onClientClose = () => {
            if (settled) return;
            aborted = true;
            settled = true;
            cleanup();
            try { rowStream.destroy(); } catch {}
            resolve();
          };
          res.on('close', onClientClose);

          const ensureHeadersStarted = () => {
            if (headersStarted) return;
            headersStarted = true;
            res.status(200);
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.write('{"success":true,"data":[');
          };

          const flushBatch = () => {
            if (batchParts.length === 0) return true;
            ensureHeadersStarted();
            const chunkStr = batchParts.join('');
            batchParts.length = 0;
            return res.write(chunkStr);
          };

          rowStream.on('data', (row: any) => {
            if (aborted || settled) return;
            if (!row || typeof row !== 'object') return;

            if (shouldDeduplicate) {
              const tsRaw = row.TimeStamp ?? row.Timestamp;
              if (tsRaw) {
                const minuteKey = String(tsRaw).slice(0, 16);
                if (minuteKey === lastMinuteKey) return;
                lastMinuteKey = minuteKey;
              }
            }

            if (shouldExcludeGeneralOutliers) {
              if (!inferredWaterCols) {
                inferredWaterCols = Object.keys(row).filter(k => {
                  const kl = k.toLowerCase();
                  return !NON_WATER_LEVEL_QUERY_COLS.has(kl) && !kl.startsWith('ercd');
                });
              }
              if (!sanitizeRowForGeneralOutliersInPlace(row, inferredWaterCols)) {
                return;
              }
            }

            batchParts.push((emittedAny ? ',' : '') + JSON.stringify(row));
            emittedAny = true;

            if (batchParts.length >= 512) {
              const canContinue = flushBatch();
              if (!canContinue && !aborted) {
                rowStream.pause();
                res.once('drain', () => {
                  if (!aborted && !settled) {
                    rowStream.resume();
                  }
                });
              }
            }
          });

          rowStream.on('end', () => {
            if (aborted || settled) return;
            settled = true;
            cleanup();
            ensureHeadersStarted();
            flushBatch();
            let tail = ']';
            if (extraMeta) {
              if (extraMeta.autoRepaired !== undefined) {
                tail += `,"autoRepaired":${JSON.stringify(extraMeta.autoRepaired)}`;
              }
              if (extraMeta.repairNotice !== undefined) {
                tail += `,"repairNotice":${JSON.stringify(extraMeta.repairNotice)}`;
              }
              if (extraMeta.repairDetails !== undefined) {
                tail += `,"repairDetails":${JSON.stringify(extraMeta.repairDetails)}`;
              }
            }
            tail += '}';
            res.end(tail, () => resolve());
          });

          rowStream.on('error', (streamErr: any) => {
            if (aborted || settled) return;
            settled = true;
            cleanup();
            if (headersStarted) {
              console.error('[DB Connect] Stream error after headers sent:', streamErr?.message || streamErr);
              try { res.destroy(streamErr); } catch {}
              resolve();
            } else {
              reject(streamErr);
            }
          });
        });
      };

      console.log(`[DB Connect] Menjalankan query (${safeTable})`);

      try {
        await streamMainQuery();
      } catch (queryErr: any) {
        if (queryErr?.isColumnValidationError) {
          return res.status(400).json({ success: false, error: queryErr.message });
        }

        const errStr = (queryErr.message || '') + ' ' + (queryErr.code || '');
        const isCrashed = errStr.toLowerCase().includes('marked as crashed') ||
                          queryErr.errno === 145 ||
                          queryErr.errno === 1194 ||
                          queryErr.errno === 144;

        if (isCrashed) {
          console.warn(`[Auto-Repair] Table '${safeTable}' is marked as crashed (${queryErr.message}). Menjalankan REPAIR TABLE otomatis...`);
          try {
            const [repairRows]: any = await connection.query(`REPAIR TABLE \`${safeTable}\` EXTENDED`);
            console.log(`[Auto-Repair] Hasil REPAIR TABLE ${safeTable}:`, repairRows);

            await streamMainQuery({
              autoRepaired: true,
              repairNotice: `Tabel '${safeTable}' sebelumnya corrupt (marked as crashed), tetapi telah otomatis diperbaiki menggunakan 'REPAIR TABLE \`${safeTable}\` EXTENDED' dan data berhasil ditarik!`,
              repairDetails: repairRows
            });
            return;
          } catch (repairErr: any) {
            console.error(`[Auto-Repair] Gagal memperbaiki tabel '${safeTable}' secara otomatis:`, repairErr);
            if (!res.headersSent) {
              return res.json({
                success: false,
                error: `Tabel '${safeTable}' ditandai crash/rusak: ${queryErr.message}. Upaya auto-repair gagal (${repairErr.message}). Gunakan tombol 'Perbaiki Tabel' di bawah atau jalankan 'REPAIR TABLE ${safeTable} EXTENDED;' di MySQL.`,
                isCrashedTable: true,
                tableToRepair: safeTable,
                code: queryErr.code
              });
            }
            return;
          }
        }

        if (queryErr.code === 'ER_NO_SUCH_TABLE') {
          return res.json({
            success: false,
            error: `Tabel '${safeTable}' belum ada di basis data '${cfg.database}'. Anda dapat membuatnya secara otomatis dengan klik tombol 'Buat Tabel ${safeTable}'.`,
            tableNotFound: true,
            tableToCreate: safeTable
          });
        }

        throw queryErr;
      }
    } catch (error: any) {
      console.warn(`[DB Connect] ${error.code || 'FAIL'}: ${error.message} (${cfg.host}:${cfg.port})`);
      if (!res.headersSent) {
        const errMsg = formatDbErrorMessage(error, cfg.host, cfg.port);
        const isCrashed = (error.message || '').toLowerCase().includes('marked as crashed') || error.errno === 145 || error.errno === 1194;
        res.json({ 
          success: false, 
          error: errMsg, 
          code: error.code,
          isCrashedTable: isCrashed,
          tableToRepair: safeTable
        });
      }
    } finally {
      if (connection) {
        try {
          await connection.end();
        } catch {}
      }
    }
  });

  // API POST route to repair a crashed MyISAM table (e.g. validdata, validdata2, data_vsat5)
  app.post("/api/db/repair", async (req, res) => {
    const { table, mode } = req.body;
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }
    let connection;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database || undefined,
        connectTimeout: 8000,
        dateStrings: true
      });

      const targetTable = sanitizeTableName(table, 'validdata');
      let repairSql = `REPAIR TABLE \`${targetTable}\` EXTENDED`;
      if (mode === 'quick') {
        repairSql = `REPAIR TABLE \`${targetTable}\` QUICK`;
      } else if (mode === 'use_frm') {
        repairSql = `REPAIR TABLE \`${targetTable}\` USE_FRM`;
      } else if (mode === 'standard') {
        repairSql = `REPAIR TABLE \`${targetTable}\``;
      }

      console.log(`[DB Repair] Menjalankan: ${repairSql}`);
      const [repairResult]: any = await connection.query(repairSql);

      let checkResult: any = [];
      try {
        const [cRes]: any = await connection.query(`CHECK TABLE \`${targetTable}\``);
        checkResult = cRes;
      } catch (e) {}

      res.json({
        success: true,
        message: `Perintah '${repairSql}' berhasil dijalankan.`,
        repairResult,
        checkResult,
        targetTable
      });
    } catch (error: any) {
      console.error(`[DB Repair Error]:`, error);
      const errMsg = formatDbErrorMessage(error, cfg.host, cfg.port);
      res.json({ success: false, error: errMsg, code: error.code });
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  });

  // API POST route to create table structure for validdata or validdata2 if missing
  app.post("/api/db/create-table", async (req, res) => {
    const { table } = req.body;
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }
    let connection;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database || undefined,
        connectTimeout: 8000,
        dateStrings: true
      });

      const targetTable = sanitizeTableName(table, 'validdata2');
      if (targetTable === 'validdata') {
        await connection.query(`
          CREATE TABLE IF NOT EXISTS \`validdata\` (
            \`recID\` bigint(20) NOT NULL,
            \`StationID\` varchar(10) NOT NULL,
            \`TimeStamp\` datetime NOT NULL,
            \`Sensor1\` double DEFAULT NULL,
            \`Sensor2\` double DEFAULT NULL,
            \`Sensor3\` double DEFAULT NULL,
            \`Intp\` double DEFAULT NULL,
            \`combination\` double DEFAULT NULL,
            \`Prediction\` double DEFAULT NULL,
            \`CreateData\` datetime DEFAULT NULL,
            \`CreateBy\` varchar(20) DEFAULT NULL,
            \`Last_Update\` datetime DEFAULT NULL,
            \`UpdateBy\` varchar(20) DEFAULT NULL,
            PRIMARY KEY (\`recID\`)
          ) ENGINE=MyISAM DEFAULT CHARSET=latin1;
        `);
      } else {
        await connection.query(`
          CREATE TABLE IF NOT EXISTS \`${targetTable}\` (
            \`RecId\` bigint(20) NOT NULL AUTO_INCREMENT,
            \`StationId\` varchar(10) NOT NULL,
            \`TimeStamp\` datetime NOT NULL,
            \`combination\` float DEFAULT NULL,
            \`Interpolation\` float DEFAULT NULL,
            \`Sensor1\` float DEFAULT NULL,
            \`Sensor2\` float DEFAULT NULL,
            \`Sensor3\` float DEFAULT NULL,
            \`Source\` varchar(20) DEFAULT NULL,
            \`Operator\` varchar(20) DEFAULT NULL,
            \`Remark\` text,
            PRIMARY KEY (\`RecId\`)
          ) ENGINE=MyISAM DEFAULT CHARSET=latin1;
        `);
      }

      res.json({ 
        success: true, 
        message: `Tabel '${targetTable}' berhasil dibuat di database '${cfg.database}'.` 
      });
    } catch (error: any) {
      console.error(`[DB Create Table Error]:`, error);
      const errMsg = formatDbErrorMessage(error, cfg.host, cfg.port);
      res.json({ success: false, error: errMsg, code: error.code });
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  });
  
  app.post("/api/db/query", async (req, res) => {
    const { query, params } = req.body;
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }
    let connection;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database || undefined,
        connectTimeout: 5000,
        dateStrings: true
      });

      const [rows] = await connection.execute(query, params || []);
      res.json({ success: true, data: rows });
    } catch (error: any) {
      console.warn(`[DB Query] ${error.code || 'FAIL'}: ${error.message} (${cfg.host}:${cfg.port})`);
      const errMsg = formatDbErrorMessage(error, cfg.host, cfg.port);
      res.json({ success: false, error: errMsg, code: error.code });
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  });

  // API POST route to inspect table columns (DESCRIBE)
  app.post("/api/db/describe", async (req, res) => {
    const { table } = req.body;
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }
    const targetTable = sanitizeTableName(table, 'validdata');
    let connection;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        connectTimeout: 5000,
        dateStrings: true
      });
      const [rows]: any = await connection.query(`DESCRIBE \`${targetTable}\``);
      res.json({ success: true, exists: true, table: targetTable, columns: rows });
    } catch (error: any) {
      if (error.code === 'ER_NO_SUCH_TABLE') {
        return res.json({ success: true, exists: false, table: targetTable, columns: [] });
      }
      const errMsg = formatDbErrorMessage(error, cfg.host, cfg.port);
      res.json({ success: false, error: errMsg, code: error.code });
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  });

  // Helper to ensure water-level / interpolation columns allow NULL so uninterpolated empty rows stay NULL instead of 0
  async function ensureNullableDataColumns(connection: mysql.Connection, safeTable: 'validdata' | 'validdata2'): Promise<string[]> {
    const nullableColNames = new Set(['intp', 'interpolation', 'combination', 'sensor1', 'sensor2', 'sensor3', 'prediction']);
    const [descRows]: any = await connection.query(`DESCRIBE \`${safeTable}\``);
    const cols = Array.isArray(descRows) ? descRows : [];
    const alteredCols: string[] = [];

    for (const c of cols) {
      const exactField = String(c?.Field || '').trim();
      if (!exactField) continue;
      const lower = exactField.toLowerCase();
      if (!nullableColNames.has(lower)) continue;
      if (String(c?.Key || '').toUpperCase() === 'PRI') continue;
      if (String(c?.Null || '').toUpperCase() !== 'NO') continue;

      const rawType = String(c?.Type || '').trim();
      const safeType = /^(float|double|decimal(\(\d+,\d+\))?)$/i.test(rawType)
        ? rawType
        : (safeTable === 'validdata' ? 'double' : 'float');

      await connection.query(`ALTER TABLE \`${safeTable}\` MODIFY COLUMN \`${exactField}\` ${safeType} DEFAULT NULL`);
      alteredCols.push(exactField);
    }

    return alteredCols;
  }

  // API POST route to convert NOT NULL data/interpolation columns to DEFAULT NULL on validdata or validdata2
  app.post("/api/db/make-interp-nullable", async (req, res) => {
    const { targetTable } = req.body;
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.status(400).json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }
    if (targetTable !== 'validdata' && targetTable !== 'validdata2') {
      return res.status(400).json({ success: false, error: "Tabel tujuan harus 'validdata' atau 'validdata2'." });
    }
    const safeTable = targetTable;
    let connection;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        connectTimeout: 8000,
        dateStrings: true
      });

      const alteredCols = await ensureNullableDataColumns(connection, safeTable);

      res.json({
        success: true,
        table: safeTable,
        columns: alteredCols,
        message: alteredCols.length > 0
          ? `Kolom (${alteredCols.join(', ')}) pada tabel '${safeTable}' berhasil diubah menjadi DEFAULT NULL.`
          : `Semua kolom data & interpolasi pada tabel '${safeTable}' sudah mengizinkan DEFAULT NULL.`
      });
    } catch (error: any) {
      console.error(`[DB Make Interp Nullable Error]:`, error);
      const errMsg = formatDbErrorMessage(error, cfg.host, cfg.port);
      res.status(500).json({ success: false, error: errMsg, code: error.code });
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  });

  // API POST route to directly export dataset to validdata or validdata2 table
  app.post("/api/db/export-validdata2", async (req, res) => {
    const { sqlStatements, autoCreateTable, targetTable } = req.body;
    const cfg = resolveDbConfig(req.body);
    const configError = validateDbConfig(cfg);
    if (configError) {
      return res.status(400).json({ success: false, error: configError, code: 'ENV_NOT_CONFIGURED' });
    }
    const safeTable = targetTable === 'validdata' ? 'validdata' : 'validdata2';
    let connection;
    try {
      connection = await mysql.createConnection({
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        connectTimeout: 8000,
        multipleStatements: true,
        dateStrings: true
      });

      if (autoCreateTable) {
        if (safeTable === 'validdata') {
          await connection.query(`
            CREATE TABLE IF NOT EXISTS \`validdata\` (
              \`recID\` bigint(20) NOT NULL,
              \`StationID\` varchar(10) NOT NULL,
              \`TimeStamp\` datetime NOT NULL,
              \`Sensor1\` double DEFAULT NULL,
              \`Sensor2\` double DEFAULT NULL,
              \`Sensor3\` double DEFAULT NULL,
              \`Intp\` double DEFAULT NULL,
              \`combination\` double DEFAULT NULL,
              \`Prediction\` double DEFAULT NULL,
              \`CreateData\` datetime DEFAULT NULL,
              \`CreateBy\` varchar(20) DEFAULT NULL,
              \`Last_Update\` datetime DEFAULT NULL,
              \`UpdateBy\` varchar(20) DEFAULT NULL,
              PRIMARY KEY (\`recID\`)
            ) ENGINE=MyISAM DEFAULT CHARSET=latin1;
          `);
        } else {
          await connection.query(`
            CREATE TABLE IF NOT EXISTS \`validdata2\` (
              \`RecId\` bigint(20) NOT NULL,
              \`StationId\` varchar(10) NOT NULL,
              \`TimeStamp\` datetime NOT NULL,
              \`combination\` float DEFAULT NULL,
              \`Interpolation\` float DEFAULT NULL,
              \`Sensor1\` float DEFAULT NULL,
              \`Sensor2\` float DEFAULT NULL,
              \`Sensor3\` float DEFAULT NULL,
              \`Source\` varchar(20) DEFAULT NULL,
              \`Operator\` varchar(20) DEFAULT NULL,
              \`Remark\` text,
              PRIMARY KEY (\`RecId\`)
            ) ENGINE=MyISAM DEFAULT CHARSET=latin1;
          `);
        }

        // Ensure existing tables don't coerce NULL (uninterpolated gaps) to 0 due to legacy NOT NULL columns
        try {
          await ensureNullableDataColumns(connection, safeTable);
        } catch (alterErr: any) {
          console.warn(`[DB Export] Tidak dapat mengubah kolom NOT NULL pada '${safeTable}':`, alterErr?.message || alterErr);
        }
      }

      let executedCount = 0;
      if (Array.isArray(sqlStatements)) {
        for (const statement of sqlStatements) {
          if (statement && statement.trim()) {
            await connection.query(statement);
            executedCount++;
          }
        }
      } else if (typeof sqlStatements === 'string' && sqlStatements.trim()) {
        await connection.query(sqlStatements);
        executedCount++;
      }

      res.json({ success: true, message: `Data berhasil diekspor langsung ke tabel ${safeTable} dalam database ${cfg.database}.`, executedStatements: executedCount, targetTable: safeTable });
    } catch (error: any) {
      console.error("Export to validdata2 error:", error);
      let errMsg = error.message;
      if (error.code === 'ETIMEDOUT') {
        errMsg = `Koneksi timeout (ETIMEDOUT). Pastikan database di ${cfg.host}:${cfg.port} dapat diakses dari server.`;
      } else if (error.code === 'ER_BAD_NULL_ERROR' || error.errno === 1048) {
        errMsg = `Kolom data pada tabel '${safeTable}' di MySQL masih bertipe NOT NULL sehingga menolak nilai kosong (NULL). Klik tombol 'Ubah ke DEFAULT NULL' atau jalankan ALTER TABLE untuk mengubah kolom menjadi DEFAULT NULL.`;
      }
      res.status(500).json({ success: false, error: errMsg });
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  });

  app.get("/api/bmkg/gempa", async (req, res) => {
    try {
      // type can be 'terkini' (60 latest M5+), 'tsunami' (latest tsunami), or 'autogempa' (latest single)
      let file = 'autogempa.xml';
      // BMKG does not have a dedicated gempatsunami.xml. We must fetch gempaterkini.xml
      // which contains the list of latest earthquakes, and filter out the tsunami ones on the client.
      if (req.query.type === 'tsunami' || req.query.type === 'terkini') file = 'gempaterkini.xml';
      else if (req.query.type === 'dirasakan') file = 'gempadirasakan.xml';
      
      const response = await fetch(`https://data.bmkg.go.id/DataMKG/TEWS/${file}`);
      if (!response.ok) throw new Error("Failed to fetch BMKG data");
      const xml = await response.text();
      res.type('application/xml').send(xml);
    } catch (error: any) {
      console.error("BMKG fetch error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  app.get("/api/bmkg/history", async (req, res) => {
    try {
      const response = await fetch("https://www.bmkg.go.id/gempabumi/berpotensi-tsunami");
      if (!response.ok) throw new Error("Failed to fetch BMKG history");
      const html = await response.text();
      res.type('text/html').send(html);
    } catch (error: any) {
      console.error("BMKG history fetch error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  app.get("/api/bmkg/inatews", async (req, res) => {
    try {
      const response = await fetch("https://bmkg-content-inatews.storage.googleapis.com/last30tsunamievent.xml");
      if (!response.ok) throw new Error("Failed to fetch BMKG inatews");
      const xml = await response.text();
      res.type('application/xml').send(xml);
    } catch (error: any) {
      console.error("BMKG inatews fetch error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Ensure unknown /api/* routes and /api/* middleware errors always return JSON (never HTML)
  app.use("/api", (_req, res) => {
    res.status(404).json({ success: false, error: "API endpoint tidak ditemukan." });
  });

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith("/api")) {
      const status = err?.status || err?.statusCode || 500;
      const message =
        err?.type === "entity.too.large"
          ? "Ukuran data ekspor terlalu besar untuk satu permintaan. Silakan perkecil rentang waktu atau perbarui halaman."
          : err?.message || "Terjadi kesalahan pada server API.";
      return res.status(status).json({ success: false, error: message, code: err?.code || err?.type });
    }
    return next(err);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Determine the __dirname equivalent correctly for ES modules or CommonJS
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
