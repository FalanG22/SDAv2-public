import { useState, useEffect, useMemo } from 'react';
import { api } from '../services/api';
import {
    AlertTriangle, TrendingUp, TrendingDown, Minus,
    Search, RefreshCw, Download, ChevronDown, ChevronUp,
    BarChart2, Package, Zap, ArrowUpRight, ArrowDownRight,
    Activity
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface DeviationRow {
    purchase_id: number;
    docnumber: string;
    docdate: string;
    provider_name: string;
    product_name: string;
    color: string;
    size: string;
    actual_price: number;
    reference_price: number;
    reference_source: string;
    deviation_percentage: number;
}

const THRESHOLD_WARNING = 5;
const THRESHOLD_CRITICAL = 15;

const fmt = (n: number) =>
    `$${Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const DeviationBadge = ({ pct }: { pct: number }) => {
    const abs = Math.abs(pct);
    if (abs < THRESHOLD_WARNING) {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold uppercase tracking-wide">
                <Minus size={9} /> OK
            </span>
        );
    }
    if (pct > 0) {
        const isCrit = abs >= THRESHOLD_CRITICAL;
        return (
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide ${isCrit ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                }`}>
                <ArrowUpRight size={10} /> +{pct.toFixed(1)}%
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold tracking-wide">
            <ArrowDownRight size={10} /> {pct.toFixed(1)}%
        </span>
    );
};

/* ---------- KPI Card ---------- */
interface KpiCardProps {
    label: string; value: string; sub: string;
    iconBg: string; iconColor: string; accent: string;
    icon: React.ReactNode;
}
const KpiCard = ({ label, value, sub, iconBg, iconColor, accent, icon }: KpiCardProps) => (
    <div className={`bg-white rounded-lg shadow border-t-4 ${accent} p-4 flex flex-col gap-2`}>
        <div className={`w-9 h-9 rounded-lg ${iconBg} flex items-center justify-center`}>
            <span className={iconColor}>{icon}</span>
        </div>
        <div>
            <div className="text-lg font-bold text-gray-900 tracking-tight">{value}</div>
            <div className="text-[9px] font-bold text-gray-400 uppercase tracking-[0.2em] mt-0.5">{label}</div>
            <div className="text-[9px] text-gray-400 mt-1">{sub}</div>
        </div>
    </div>
);

export default function CostDeviationReport() {
    const [data, setData] = useState<DeviationRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [sortField, setSortField] = useState<keyof DeviationRow>('deviation_percentage');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
    const [filterProvider, setFilterProvider] = useState('');
    const [filterDirection, setFilterDirection] = useState<'all' | 'over' | 'under'>('all');
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);

    const fetchData = async () => {
        setLoading(true);
        try {
            const res = await api.get('/purchases/cost-deviations');
            setData(res.data);
        } catch (e) { console.error(e); }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchData(); }, []);

    const providers = useMemo(() => [...new Set(data.map(d => d.provider_name))], [data]);

    const filtered = useMemo(() => {
        let rows = data;
        if (search) {
            const q = search.toLowerCase();
            rows = rows.filter(r =>
                r.product_name.toLowerCase().includes(q) ||
                r.docnumber?.toLowerCase().includes(q) ||
                r.provider_name.toLowerCase().includes(q)
            );
        }
        if (filterProvider) rows = rows.filter(r => r.provider_name === filterProvider);
        if (filterDirection === 'over') rows = rows.filter(r => r.deviation_percentage > THRESHOLD_WARNING);
        if (filterDirection === 'under') rows = rows.filter(r => r.deviation_percentage < -THRESHOLD_WARNING);
        return [...rows].sort((a, b) => {
            const va = a[sortField], vb = b[sortField];
            return sortDir === 'asc'
                ? String(va) > String(vb) ? 1 : -1
                : String(vb) > String(va) ? 1 : -1;
        });
    }, [data, search, filterProvider, filterDirection, sortField, sortDir]);

    const kpis = useMemo(() => {
        const overPaid = data.filter(r => r.deviation_percentage > THRESHOLD_WARNING);
        const underPaid = data.filter(r => r.deviation_percentage < -THRESHOLD_WARNING);
        const totalImpact = data.reduce((acc, r) =>
            acc + (Number(r.actual_price) - Number(r.reference_price)), 0);
        return { overPaid: overPaid.length, underPaid: underPaid.length, totalImpact };
    }, [data]);

    const handleSort = (f: keyof DeviationRow) => {
        if (sortField === f) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setSortField(f); setSortDir('desc'); }
    };

    const handleExport = () => {
        const rows = filtered.map(r => ({
            Proveedor: r.provider_name, Referencia: r.reference_source,
            Factura: r.docnumber, Fecha: new Date(r.docdate).toLocaleDateString('es-AR'),
            Producto: r.product_name, Color: r.color, Talle: r.size,
            Precio_Referencia: Number(r.reference_price),
            Precio_Facturado: Number(r.actual_price),
            Desvio_Pct: Number(Number(r.deviation_percentage).toFixed(2)),
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Desvíos');
        XLSX.writeFile(wb, `desvios_costo_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    const SortIcon = ({ field }: { field: keyof DeviationRow }) =>
        sortField !== field ? <ChevronDown size={11} className="opacity-30" /> :
            sortDir === 'asc' ? <ChevronUp size={11} className="text-violet-600" /> :
                <ChevronDown size={11} className="text-violet-600" />;

    const providerColor = (name: string) => {
        const palette = ['bg-violet-500', 'bg-cyan-500', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-indigo-500', 'bg-pink-500'];
        return palette[(name?.charCodeAt(0) ?? 0) % palette.length];
    };

    const COLS = [
        { field: 'provider_name', label: 'Proveedor' },
        { field: 'product_name', label: 'Producto' },
        { field: 'docnumber', label: 'Factura' },
        { field: 'docdate', label: 'Fecha' },
        { field: 'reference_price', label: 'Referencia' },
        { field: 'actual_price', label: 'Facturado' },
        { field: 'deviation_percentage', label: 'Desvío %' },
    ] as const;

    return (
        <div className="space-y-5 animate-in fade-in duration-500">

            {/* ── Header ───────────────────────────────────────── */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.25em] text-violet-600 bg-violet-50 border border-violet-100 px-2.5 py-1 rounded-full">
                            <Activity size={8} /> Inteligencia de Costos
                        </span>
                    </div>
                    <h1
                        className="text-lg font-bold tracking-tight"
                        style={{ background: 'linear-gradient(135deg,#4f46e5 0%,#7c3aed 50%,#2563eb 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}
                    >
                        Desvíos de Costo
                    </h1>
                    <p className="text-gray-400 text-xs mt-0.5 font-medium">
                        Lista de Proveedor vs Compra Anterior vs Precio Facturado Real
                    </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        onClick={fetchData}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white text-gray-600 text-[10px] font-bold hover:bg-gray-50 transition shadow"
                    >
                        <RefreshCw size={12} className={loading ? 'animate-spin text-violet-500' : ''} />
                        Actualizar
                    </button>
                    <button
                        onClick={handleExport}
                        disabled={filtered.length === 0}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[10px] font-bold text-white transition disabled:opacity-40"
                        style={{ background: 'linear-gradient(135deg,#4f46e5,#7c3aed)', boxShadow: '0 4px 14px rgba(79,70,229,0.35)' }}
                    >
                        <Download size={12} /> Exportar Excel
                    </button>
                </div>
            </div>

            {/* ── KPI Strip ────────────────────────────────────── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <KpiCard label="Total Registros" value={String(data.length)} sub="con desvío detectable"
                    accent="border-indigo-500" iconBg="bg-indigo-50" iconColor="text-indigo-500"
                    icon={<BarChart2 size={16} />} />
                <KpiCard label="Pagados de Más" value={String(kpis.overPaid)} sub={`desvío > ${THRESHOLD_WARNING}%`}
                    accent="border-rose-500" iconBg="bg-rose-50" iconColor="text-rose-500"
                    icon={<TrendingUp size={16} />} />
                <KpiCard label="Pagados de Menos" value={String(kpis.underPaid)} sub={`desvío < -${THRESHOLD_WARNING}%`}
                    accent="border-emerald-500" iconBg="bg-emerald-50" iconColor="text-emerald-500"
                    icon={<TrendingDown size={16} />} />
                <KpiCard
                    label="Impacto Total Neto"
                    value={(kpis.totalImpact >= 0 ? '+' : '') + fmt(kpis.totalImpact)}
                    sub="vs precio de referencia"
                    accent={kpis.totalImpact > 0 ? 'border-rose-500' : 'border-emerald-500'}
                    iconBg={kpis.totalImpact > 0 ? 'bg-rose-50' : 'bg-emerald-50'}
                    iconColor={kpis.totalImpact > 0 ? 'text-rose-500' : 'text-emerald-500'}
                    icon={<Zap size={16} />}
                />
            </div>

            {/* ── Info Banner ──────────────────────────────────── */}
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-indigo-50 border border-indigo-100 text-[10px] text-indigo-700">
                <Zap size={13} className="mt-0.5 shrink-0 text-indigo-500" />
                <p>
                    Comparación automática sin configuración: <strong>1)</strong> vs&nbsp;Lista activa del Proveedor &nbsp;|&nbsp;
                    <strong>2)</strong> vs Precio de la Compra Anterior del mismo artículo.
                    La columna <strong>Fuente</strong> muestra cuál se usó para cada fila.
                </p>
            </div>

            {/* ── Filters ──────────────────────────────────────── */}
            <div className="flex flex-col md:flex-row gap-2.5">
                <div className="relative flex-1">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Buscar por producto, factura o proveedor..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-400 outline-none shadow transition"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                </div>
                <select
                    className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-600 outline-none shadow min-w-[180px] focus:ring-2 focus:ring-indigo-400"
                    value={filterProvider}
                    onChange={e => setFilterProvider(e.target.value)}
                >
                    <option value="">Todos los Proveedores</option>
                    {providers.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                <div className="flex bg-gray-100 p-0.5 rounded-lg gap-0.5">
                    {([
                        { val: 'all', label: 'Todos' },
                        { val: 'over', label: '▲ Más caro' },
                        { val: 'under', label: '▼ Más barato' },
                    ] as const).map(opt => (
                        <button
                            key={opt.val}
                            onClick={() => setFilterDirection(opt.val)}
                            className={`px-3 py-1.5 rounded-md font-bold text-[9px] uppercase tracking-widest transition-all whitespace-nowrap ${filterDirection === opt.val
                                    ? 'bg-white text-indigo-600 shadow'
                                    : 'text-gray-400 hover:text-gray-600'
                                }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── Table ────────────────────────────────────────── */}
            {/* ── Mobile Perspective ── */}
            <div className="md:hidden space-y-3">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <div className="w-8 h-8 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Analizando...</span>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="py-16 text-center text-slate-300 font-bold italic">Sin desvíos detectados</div>
                ) : (
                    filtered.slice(0, 50).map((row, idx) => {
                        const isExpanded = expandedCardId === idx;
                        const pct = Number(row.deviation_percentage);
                        const isCrit = pct > THRESHOLD_CRITICAL;
                        const isWarn = pct > THRESHOLD_WARNING;
                        
                        return (
                            <div key={idx} className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden transition-all duration-300">
                                <div 
                                    onClick={() => setExpandedCardId(isExpanded ? null : idx)}
                                    className="p-3 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold transition-transform ${isExpanded ? 'scale-110 shadow' : ''} ${isCrit ? 'bg-rose-100 text-rose-600 border border-rose-200' : isWarn ? 'bg-amber-100 text-amber-600 border border-amber-200' : 'bg-slate-50 text-slate-400'}`}>
                                            {isCrit || isWarn ? <AlertTriangle size={20} /> : <Package size={20} />}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <span className="font-bold text-[11px] uppercase tracking-tighter text-slate-800 line-clamp-1">{row.product_name}</span>
                                            <div className="flex items-center gap-2 mt-0.5">
                                               <span className="text-[9px] font-bold text-slate-400 font-mono tracking-tighter truncate">{row.provider_name}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-end shrink-0">
                                        <div className="flex items-center gap-1">
                                            <DeviationBadge pct={pct} />
                                        </div>
                                        <ChevronDown size={12} className={`text-slate-300 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
                                    </div>
                                </div>

                                <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                    <div className="overflow-hidden">
                                        <div className="p-3 pt-0 border-t border-slate-50 space-y-3">
                                            <div className="grid grid-cols-2 gap-2 mt-3">
                                                <div className="bg-slate-50 p-2.5 rounded-lg">
                                                    <p className="text-[7px] font-bold text-slate-400 uppercase tracking-widest">Ref ({row.reference_source})</p>
                                                    <p className="text-[10px] font-bold text-slate-600 font-mono tracking-tighter mt-0.5">{fmt(row.reference_price)}</p>
                                                </div>
                                                <div className="bg-indigo-50/50 p-2.5 rounded-lg border border-indigo-100">
                                                    <p className="text-[7px] font-bold text-indigo-400 uppercase tracking-widest">Facturado Real</p>
                                                    <p className="text-[10px] font-bold text-indigo-600 font-mono tracking-tighter mt-0.5">{fmt(row.actual_price)}</p>
                                                </div>
                                            </div>

                                            <div className="bg-slate-900 p-3 rounded-lg flex items-center justify-between text-white">
                                                <div className="flex flex-col">
                                                    <span className="text-[7px] font-bold text-white/40 uppercase tracking-widest leading-none mb-0.5">Impacto Unitario</span>
                                                    <span className="text-[10px] font-bold font-mono tracking-tighter">
                                                        {(Number(row.actual_price) - Number(row.reference_price) >= 0 ? '+' : '') + fmt(Number(row.actual_price) - Number(row.reference_price))}
                                                    </span>
                                                </div>
                                                <div className="flex flex-col items-end">
                                                    <span className="text-[7px] font-bold text-white/40 uppercase tracking-widest mb-0.5">Factura N°</span>
                                                    <span className="text-[9px] font-mono font-bold text-indigo-300">{row.docnumber || '—'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* ── Table (Desktop Only) ────────────────────────── */}
            <div className="hidden md:block bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <div className="w-8 h-8 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin" />
                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-[0.3em] animate-pulse">Analizando variaciones de costo...</span>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3">
                        <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center">
                            <Package size={20} className="text-gray-300" />
                        </div>
                        <div className="text-center">
                            <p className="font-bold text-gray-600 text-sm">Sin desvíos detectados</p>
                            <p className="text-[10px] mt-1.5 text-gray-400 max-w-xs">Necesitás al menos 2 compras del mismo artículo al mismo proveedor para detectar variaciones.</p>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-gradient-to-r from-indigo-600 to-violet-600 text-[8px] font-bold text-white uppercase tracking-[0.2em]">
                                        {COLS.map(col => (
                                            <th
                                                key={col.field}
                                                className="px-3 py-2.5 cursor-pointer hover:bg-white/10 transition select-none"
                                                onClick={() => handleSort(col.field as keyof DeviationRow)}
                                            >
                                                <div className="flex items-center gap-1">
                                                    {col.label}
                                                    <SortIcon field={col.field as keyof DeviationRow} />
                                                </div>
                                            </th>
                                        ))}
                                        <th className="px-3 py-2.5">Fuente</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filtered.map((row, idx) => {
                                        const pct = Number(row.deviation_percentage);
                                        const isCrit = pct > THRESHOLD_CRITICAL;
                                        const isWarn = pct > THRESHOLD_WARNING;

                                        return (
                                            <tr
                                                key={idx}
                                                className={`border-b border-gray-50 transition-colors hover:bg-indigo-50/30 group ${isCrit
                                                        ? 'border-l-[3px] border-l-rose-500 bg-rose-50/30'
                                                        : isWarn
                                                            ? 'border-l-[3px] border-l-amber-400'
                                                            : idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'
                                                    }`}
                                            >
                                                {/* Provider */}
                                                <td className="px-3 py-2.5">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-6 h-6 rounded-md ${providerColor(row.provider_name)} flex items-center justify-center text-[10px] font-bold text-white shrink-0`}>
                                                            {row.provider_name?.charAt(0).toUpperCase()}
                                                        </div>
                                                        <span className="text-[10px] font-bold text-gray-800 whitespace-nowrap">{row.provider_name}</span>
                                                    </div>
                                                </td>

                                                {/* Product */}
                                                <td className="px-3 py-2.5">
                                                    <div className="text-xs font-bold text-gray-900">{row.product_name}</div>
                                                    <div className="text-[9px] text-gray-400 font-bold mt-0.5">{row.color} / {row.size}</div>
                                                </td>

                                                {/* Invoice */}
                                                <td className="px-3 py-2.5">
                                                    <span className="font-mono text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-md">
                                                        {row.docnumber || '—'}
                                                    </span>
                                                </td>

                                                {/* Date */}
                                                <td className="px-3 py-2.5 text-[10px] text-gray-500 font-bold whitespace-nowrap">
                                                    {new Date(row.docdate).toLocaleDateString('es-AR')}
                                                </td>

                                                {/* Reference price */}
                                                <td className="px-3 py-2.5">
                                                    <span className="font-mono text-xs font-bold text-gray-600">
                                                        {fmt(row.reference_price)}
                                                    </span>
                                                </td>

                                                {/* Actual price */}
                                                <td className="px-3 py-2.5">
                                                    <span className={`font-mono text-xs font-bold ${isCrit ? 'text-rose-600' :
                                                            isWarn ? 'text-amber-600' :
                                                                pct < -THRESHOLD_WARNING ? 'text-emerald-600' :
                                                                    'text-gray-800'
                                                        }`}>
                                                        {fmt(row.actual_price)}
                                                    </span>
                                                </td>

                                                {/* Deviation */}
                                                <td className="px-3 py-2.5">
                                                    <div className="flex flex-col gap-1">
                                                        <DeviationBadge pct={pct} />
                                                        {isCrit && (
                                                            <span className="flex items-center gap-1 text-[7px] font-bold text-rose-500 uppercase tracking-wider animate-pulse">
                                                                <AlertTriangle size={7} /> Crítico
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Source */}
                                                <td className="px-3 py-2.5">
                                                    <span className={`text-[8px] font-bold px-2 py-0.5 rounded-full border ${row.reference_source?.startsWith('Lista')
                                                            ? 'bg-violet-50 text-violet-600 border-violet-200'
                                                            : 'bg-gray-100 text-gray-500 border-gray-200'
                                                        }`}>
                                                        {row.reference_source || '—'}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Footer */}
                        <div className="px-4 py-2.5 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between">
                            <span className="text-[8px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                                {filtered.length} registros · Scroll horizontal disponible
                            </span>
                            <div className="flex items-center gap-4">
                                {[
                                    { color: 'bg-rose-500', label: `Crítico >  ${THRESHOLD_CRITICAL}%` },
                                    { color: 'bg-amber-400', label: `Atención > ${THRESHOLD_WARNING}%` },
                                    { color: 'bg-emerald-500', label: 'Ahorro' },
                                    { color: 'bg-violet-500', label: 'Fuente: Lista' },
                                ].map(l => (
                                    <div key={l.label} className="flex items-center gap-1">
                                        <div className={`w-1.5 h-1.5 rounded-full ${l.color}`} />
                                        <span className="text-[8px] font-bold text-gray-400 uppercase tracking-wider">{l.label}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

