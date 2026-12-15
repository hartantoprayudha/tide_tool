import React, { useState } from 'react';
import { Upload, FileText, Download, Trash2, CheckCircle2, AlertCircle, Wrench } from 'lucide-react';
import download from 'downloadjs';

export default function UtilitiesView() {
    const [files, setFiles] = useState<File[]>([]);
    const [sourceTimezone, setSourceTimezone] = useState<number>(0);
    const [mergeFiles, setMergeFiles] = useState<File[]>([]);
    const [converting, setConverting] = useState(false);
    const [merging, setMerging] = useState(false);
    const [results, setResults] = useState<{ name: string, content: string | Blob }[]>([]);

    const triggerResultDownload = (res: { name: string, content: string | Blob }) => {
        if (res.content instanceof Blob) {
            const url = URL.createObjectURL(res.content);
            const a = document.createElement('a');
            a.href = url;
            a.download = res.name;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } else {
            download(res.content, res.name, "text/plain");
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setFiles(Array.from(e.target.files));
        }
    };

    const handleMergeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setMergeFiles(Array.from(e.target.files));
        }
    };

    const mergeHydrasFiles = async () => {
        if (mergeFiles.length === 0) return;
        setMerging(true);

        const allEntries: { ts: number, line: string }[] = [];
        const CHUNK_SIZE = 4 * 1024 * 1024;

        for (const file of mergeFiles) {
            try {
                let carry = '';
                for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
                    const chunkText = await file.slice(offset, offset + CHUNK_SIZE).text();
                    const combined = carry + chunkText;
                    const len = combined.length;
                    let lineStart = 0;

                    while (lineStart < len) {
                        const nlIdx = combined.indexOf('\n', lineStart);
                        if (nlIdx === -1) {
                            carry = combined.slice(lineStart);
                            break;
                        }
                        const lineEnd = (nlIdx > lineStart && combined.charCodeAt(nlIdx - 1) === 13) ? nlIdx - 1 : nlIdx;
                        const trimmed = combined.slice(lineStart, lineEnd).trim();
                        lineStart = nlIdx + 1;
                        if (!trimmed) continue;

                        const tabIdx = trimmed.indexOf('\t');
                        if (tabIdx === -1) continue;
                        const dateTimeStr = trimmed.slice(0, tabIdx);
                        const spaceIdx = dateTimeStr.indexOf(' ');
                        if (spaceIdx === -1) continue;
                        const datePart = dateTimeStr.slice(0, spaceIdx);
                        const timePart = dateTimeStr.slice(spaceIdx + 1);
                        const dParts = datePart.split('/');
                        const tParts = timePart.split(':');
                        if (dParts.length !== 3 || tParts.length < 2) continue;

                        const ts = new Date(
                            Number(dParts[2]),
                            Number(dParts[1]) - 1,
                            Number(dParts[0]),
                            Number(tParts[0]),
                            Number(tParts[1]),
                            Number(tParts[2] || 0)
                        ).getTime();
                        if (!isNaN(ts)) {
                            allEntries.push({ ts, line: trimmed });
                        }
                    }
                    if (lineStart >= len) carry = '';
                    await new Promise<void>(resolve => setTimeout(resolve, 0));
                }

                const lastTrimmed = carry.trim();
                if (lastTrimmed) {
                    const tabIdx = lastTrimmed.indexOf('\t');
                    if (tabIdx !== -1) {
                        const dateTimeStr = lastTrimmed.slice(0, tabIdx);
                        const spaceIdx = dateTimeStr.indexOf(' ');
                        if (spaceIdx !== -1) {
                            const dParts = dateTimeStr.slice(0, spaceIdx).split('/');
                            const tParts = dateTimeStr.slice(spaceIdx + 1).split(':');
                            if (dParts.length === 3 && tParts.length >= 2) {
                                const ts = new Date(
                                    Number(dParts[2]),
                                    Number(dParts[1]) - 1,
                                    Number(dParts[0]),
                                    Number(tParts[0]),
                                    Number(tParts[1]),
                                    Number(tParts[2] || 0)
                                ).getTime();
                                if (!isNaN(ts)) {
                                    allEntries.push({ ts, line: lastTrimmed });
                                }
                            }
                        }
                    }
                }
            } catch (err) {
                console.error("Error reading file for merge:", file.name, err);
            }
        }

        if (allEntries.length > 0) {
            allEntries.sort((a, b) => a.ts - b.ts);
            const blobParts: string[] = [];
            let linesChunk: string[] = [];
            const total = allEntries.length;
            for (let i = 0; i < total; i++) {
                linesChunk.push(i < total - 1 ? `${allEntries[i].line}\n` : allEntries[i].line);
                allEntries[i] = null as any;
                if (linesChunk.length >= 4000) {
                    blobParts.push(linesChunk.join(''));
                    linesChunk = [];
                }
            }
            if (linesChunk.length > 0) {
                blobParts.push(linesChunk.join(''));
            }
            const outputBlob = new Blob(blobParts, { type: 'text/plain' });
            const outputName = "merged_hydras_" + new Date().getTime() + ".txt";
            setResults(prev => [...prev, { name: outputName, content: outputBlob }]);
        }

        setMerging(false);
    };

    const convertTogaToHydras = async () => {
        if (files.length === 0) return;
        setConverting(true);
        const newResults: { name: string, content: string | Blob }[] = [];

        for (const file of files) {
            try {
                const text = await file.text();
                const lines = text.split(/\r?\n/);
                if (lines.length < 3) continue;

                // Line 1: Month Year
                // Example: " 1 1985 042 C"
                const header1 = lines[0].trim().split(/\s+/);
                const monthOrig = parseInt(header1[0]);
                const yearOrig = parseInt(header1[1]);

                if (isNaN(monthOrig) || isNaN(yearOrig)) {
                    console.error("Invalid TOGA header in file:", file.name);
                    continue;
                }

                const blobParts: string[] = [];
                let linesChunk: string[] = [];
                let hasAnyLine = false;
                // Data lines start from index 2
                for (let i = 2; i < lines.length; i++) {
                    const line = lines[i];
                    if (!line.trim()) continue;

                    const dayOrig = i - 1; // Row 3 is Day 1

                    // Parse 24 hourly values
                    for (let hourOrig = 0; hourOrig < 24; hourOrig++) {
                        const start = hourOrig * 4;
                        const chunk = line.substring(start, start + 4).trim();

                        let value: number | null = null;
                        if (chunk === "." || !chunk || chunk.includes(".")) {
                            const valStr = chunk.replace(".", "").trim();
                            if (valStr) {
                                value = parseInt(valStr);
                            }
                        } else {
                            value = parseInt(chunk);
                        }

                        if (value !== null && !isNaN(value)) {
                            const date = new Date(yearOrig, monthOrig - 1, dayOrig, hourOrig, 0, 0);
                            date.setHours(date.getHours() - sourceTimezone);

                            const d = date.getDate().toString().padStart(2, '0');
                            const m = (date.getMonth() + 1).toString().padStart(2, '0');
                            const y = date.getFullYear();
                            const h = date.getHours().toString().padStart(2, '0');
                            const timeStr = `${h}:00:00`;

                            linesChunk.push(`${d}/${m}/${y} ${timeStr}\t${value}\n`);
                            hasAnyLine = true;
                            if (linesChunk.length >= 4000) {
                                blobParts.push(linesChunk.join(''));
                                linesChunk = [];
                            }
                        }
                    }
                }
                if (linesChunk.length > 0) {
                    blobParts.push(linesChunk.join(''));
                }

                if (hasAnyLine) {
                    const outputName = file.name.replace(/\.[^/.]+$/, "") + "_hydras.txt";
                    newResults.push({ name: outputName, content: new Blob(blobParts, { type: 'text/plain' }) });
                }
            } catch (err) {
                console.error("Error converting file:", file.name, err);
            }
        }

        setResults(newResults);
        setConverting(false);
    };

    const downloadAll = () => {
        results.forEach(res => {
            triggerResultDownload(res);
        });
    };

    return (
        <div className="bg-white rounded-2xl border border-[#e2e8f0] p-8 shadow-sm space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <div className="flex items-center gap-4">
                <div className="p-3 bg-sky-50 rounded-xl text-[#0284c7] shadow-inner">
                    <Wrench size={32} />
                </div>
                <div>
                    <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tight">Utilities</h2>
                    <p className="text-sm text-slate-500 font-medium">Tools bantu untuk konversi format data pasang surut.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* TOGA to Hydras Section */}
                <div className="bg-slate-50 rounded-3xl p-6 border border-slate-100 flex flex-col gap-6">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white rounded-lg shadow-sm">
                            <FileText size={20} className="text-[#0284c7]" />
                        </div>
                        <h3 className="font-bold text-slate-700">TOGA to Hydras</h3>
                    </div>

                    <p className="text-[10px] text-slate-500 leading-relaxed font-medium">
                        Konversi format TOGA (.dat) ke Hydras (.txt). 
                        Mendukung input multiple files.
                    </p>

                    <div className="space-y-4">
                        <div className="p-3 bg-white rounded-xl border border-slate-100 space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                Original Timezone (UTC Offset)
                            </label>
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-400">UTC</span>
                                <input 
                                    type="number" 
                                    value={sourceTimezone}
                                    onChange={(e) => setSourceTimezone(parseFloat(e.target.value) || 0)}
                                    className="flex-1 bg-slate-50 border-none rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 focus:ring-1 focus:ring-[#0284c7] outline-none"
                                    placeholder="Contoh: 7"
                                />
                            </div>
                            <p className="text-[9px] text-slate-400 font-medium italic">
                                *Masukan offset jam (misal 7 untuk UTC+7). Hasil konversi akan dikoreksi ke UTC+0.
                            </p>
                        </div>

                        <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl cursor-pointer hover:bg-white hover:border-[#0284c7] transition-all group">
                            <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                <Upload className="w-8 h-8 mb-2 text-slate-400 group-hover:text-[#0284c7]" />
                                <p className="text-xs text-slate-500 font-bold">Upload file TOGA</p>
                            </div>
                            <input type="file" className="hidden" multiple onChange={handleFileChange} accept=".dat,.txt" />
                        </label>

                        {files.length > 0 && (
                            <div className="p-4 bg-white rounded-2xl border border-slate-100 space-y-3">
                                <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-50 pb-2">File ({files.length})</div>
                                <div className="max-h-24 overflow-y-auto space-y-1 pr-2">
                                    {files.map((f, i) => (
                                        <div key={i} className="flex items-center justify-between gap-2 p-1 bg-white rounded-lg border border-slate-50 group/file">
                                            <div className="text-[10px] font-bold text-slate-600 truncate flex-1">{f.name}</div>
                                            <button 
                                                onClick={() => setFiles(prev => prev.filter((_, idx) => idx !== i))}
                                                className="text-slate-300 hover:text-rose-500 transition-colors"
                                            >
                                                <Trash2 size={10} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                                <button 
                                    onClick={convertTogaToHydras}
                                    disabled={converting}
                                    className="w-full py-2 bg-[#1e293b] text-white rounded-xl text-[10px] font-bold flex items-center justify-center gap-2 hover:bg-black transition-all shadow-md active:scale-95 disabled:opacity-50"
                                >
                                    {converting ? <RefreshCw className="animate-spin" size={12} /> : <CheckCircle2 size={12} />}
                                    KONVERSI SEKARANG
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Merge Hydras Section */}
                <div className="bg-slate-50 rounded-3xl p-6 border border-slate-100 flex flex-col gap-6">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white rounded-lg shadow-sm">
                            <Download size={20} className="text-[#0284c7]" />
                        </div>
                        <h3 className="font-bold text-slate-700">Merge Hydras</h3>
                    </div>

                    <p className="text-[10px] text-slate-500 leading-relaxed font-medium">
                        Gabungkan beberapa file Hydras menjadi 1 file tunggal yang terurut secara waktu.
                    </p>

                    <div className="space-y-4">
                        <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl cursor-pointer hover:bg-white hover:border-[#0284c7] transition-all group">
                            <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                <Upload className="w-8 h-8 mb-2 text-slate-400 group-hover:text-[#0284c7]" />
                                <p className="text-xs text-slate-500 font-bold">Upload files untuk di-merge</p>
                            </div>
                            <input type="file" className="hidden" multiple onChange={handleMergeFileChange} accept=".txt" />
                        </label>

                        {mergeFiles.length > 0 && (
                            <div className="p-4 bg-white rounded-2xl border border-slate-100 space-y-3">
                                <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-50 pb-2">File ({mergeFiles.length})</div>
                                <div className="max-h-24 overflow-y-auto space-y-1 pr-2">
                                    {mergeFiles.map((f, i) => (
                                        <div key={i} className="flex items-center justify-between gap-2 p-1 bg-slate-50 rounded-lg group/file">
                                            <div className="text-[10px] font-bold text-slate-600 truncate flex-1">{f.name}</div>
                                            <button 
                                                onClick={() => setMergeFiles(prev => prev.filter((_, idx) => idx !== i))}
                                                className="text-slate-300 hover:text-rose-500 transition-colors"
                                            >
                                                <Trash2 size={10} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                                <button 
                                    onClick={mergeHydrasFiles}
                                    disabled={merging}
                                    className="w-full py-2 bg-[#0284c7] text-white rounded-xl text-[10px] font-bold flex items-center justify-center gap-2 hover:bg-[#0369a1] transition-all shadow-md active:scale-95 disabled:opacity-50"
                                >
                                    {merging ? <RefreshCw className="animate-spin" size={12} /> : <CheckCircle2 size={12} />}
                                    MERGE & URUTKAN
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Results Section */}
                <div className="bg-white rounded-3xl p-6 border border-slate-200 flex flex-col gap-6 shadow-sm ring-4 ring-slate-50 md:col-span-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-emerald-50 rounded-lg shadow-sm">
                                <Download size={20} className="text-emerald-600" />
                            </div>
                            <h3 className="font-bold text-slate-700">Hasil Konversi</h3>
                        </div>
                        {results.length > 0 && (
                            <button onClick={() => setResults([])} className="text-slate-400 hover:text-rose-500 transition-colors">
                                <Trash2 size={16} />
                            </button>
                        )}
                    </div>

                    {results.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 opacity-40">
                            <div className="w-12 h-12 bg-slate-50 rounded-2xl mb-3 flex items-center justify-center">
                                <Download size={24} className="text-slate-300" />
                            </div>
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Belum ada hasil</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="max-h-64 overflow-y-auto space-y-2 pr-2">
                                {results.map((res, i) => (
                                    <div key={i} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between group">
                                        <div className="flex items-center gap-3">
                                            <div className="p-1.5 bg-white rounded-lg shadow-sm text-emerald-600">
                                                <FileText size={14} />
                                            </div>
                                            <span className="text-[11px] font-bold text-slate-600 truncate max-w-[150px]">{res.name}</span>
                                        </div>
                                        <button 
                                            onClick={() => triggerResultDownload(res)}
                                            className="p-2 bg-white text-emerald-600 rounded-lg border border-emerald-100 shadow-sm hover:bg-emerald-600 hover:text-white transition-all opacity-0 group-hover:opacity-100"
                                        >
                                            <Download size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                            <button 
                                onClick={downloadAll}
                                className="w-full py-3 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-emerald-700 transition-all shadow-md active:scale-95 shadow-emerald-100"
                            >
                                <Download size={14} /> DOWNLOAD SEMUA (.TXT)
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Note Section */}
            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 flex items-start gap-3">
                <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                    <p className="text-[11px] font-bold text-amber-800 uppercase tracking-widest">Penting</p>
                    <p className="text-[11px] text-amber-700 leading-relaxed">
                        Pastikan file TOGA Anda memiliki format kolom yang tepat (24 jam per baris). 
                        Aplikasi ini mendeteksi missing data melalui karakter titik (.) dan mengonversinya ke format Hydras dengan pemisah TAB (\t).
                    </p>
                </div>
            </div>
        </div>
    );
}

function RefreshCw({ className, size }: { className?: string, size?: number }) {
    return (
        <svg 
            xmlns="http://www.w3.org/2000/svg" 
            width={size || 24} 
            height={size || 24} 
            viewBox="0 0 24 24" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="2" 
            strokeLinecap="round" 
            strokeLinejoin="round" 
            className={className}
        >
            <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
            <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
            <path d="M3 21v-5h5" />
        </svg>
    )
}
