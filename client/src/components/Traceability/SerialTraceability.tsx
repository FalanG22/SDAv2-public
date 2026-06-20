import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useToast } from '../Toast';
import {
    Search, Package, MapPin, Clock, ArrowRight, Circle, ShoppingCart,
    Truck, Factory, Printer, X, ChevronLeft, ChevronRight, Layers
} from 'lucide-react';

interface SerialItem {
    id: number; serial_number: string; variant_id: number | null;
    article_name: string | null; article_sku: string | null;
    color_name: string | null; size_code: string | null;
    barcode: string | null; input_name: string | null; input_sku: string | null;
    status: string; warehouse_name: string | null; location_code: string | null;
    production_order_id: number | null; remito_id: number | null;
    sale_id: number | null; customer_id: number | null;
    notes: string | null; created_at: string; updated_at: string;
    product_name: string | null; sku: string | null;
    customer_name: string | null;
}

interface SerialMovement {
    id: number; serial_number: string;
    from_status: string | null; to_status: string | null;
    from_warehouse_id: number | null; to_warehouse_id: number | null;
    from_location_id: number | null; to_location_id: number | null;
    movement_type: string | null; reference_type: string | null;
    reference_id: number | null; notes: string | null; created_at: string;
    customer_name: string | null; production_code: string | null;
    remito_code: string | null; sale_number: number | null;
    sale_order_number: number | null;
}

const STATUS_CFG: Record<string, { label: string; cls: string }> = {
    in_stock: { label: 'EN STOCK', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    sold: { label: 'VENDIDO', cls: 'bg-rose-100 text-rose-700 border-rose-200' },
    assigned: { label: 'ASIGNADO', cls: 'bg-amber-100 text-amber-700 border-amber-200' },
    picked: { label: 'PICKED', cls: 'bg-blue-100 text-blue-700 border-blue-200' },
    write_off: { label: 'BAJA', cls: 'bg-red-100 text-red-700 border-red-200' },
};

const fmtDate = (d: string) => d ? new Date(d).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : '-';

export default function SerialTraceability() {
    const { showToast } = useToast();
    const [tab, setTab] = useState<'list' | 'search'>('list');
    const [items, setItems] = useState<SerialItem[]>([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    // Detail state
    const [detailSerial, setDetailSerial] = useState<string | null>(null);
    const [detailItem, setDetailItem] = useState<SerialItem | null>(null);
    const [detailMovements, setDetailMovements] = useState<SerialMovement[]>([]);
    const [detailLabel, setDetailLabel] = useState<any>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    useEffect(() => { fetchList(); }, [page, statusFilter]);

    const fetchList = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ page: String(page), limit: '25' });
            if (search) params.set('search', search);
            if (statusFilter) params.set('status', statusFilter);
            const res = await api.get(`/production/serials?${params}`);
            setItems(res.data.items || []);
            setTotalPages(res.data.pagination?.totalPages || 1);
            setTotal(res.data.pagination?.total || 0);
        } catch (e: any) {
            showToast('Error al cargar seriales', 'error');
        } finally { setLoading(false); }
    };

    const handleSearch = () => { setPage(1); fetchList(); };

    const openDetail = async (serial: string) => {
        setDetailSerial(serial);
        setDetailLoading(true);
        setDetailItem(null);
        setDetailMovements([]);
        setDetailLabel(null);
        try {
            const res = await api.get(`/production/trace/${encodeURIComponent(serial)}`);
            setDetailItem(res.data.item);
            setDetailLabel(res.data.label);
            setDetailMovements(res.data.movements || []);
        } catch (e: any) {
            showToast('Error al obtener detalle', 'error');
        } finally { setDetailLoading(false); }
    };

    const StatusBadge = ({ status }: { status: string }) => {
        const cfg = STATUS_CFG[status] || { label: status, cls: 'bg-slate-100 text-slate-500 border-slate-200' };
        return <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${cfg.cls}`}>{cfg.label}</span>;
    };

    if (detailSerial) return (
        <div className="p-6 max-w-4xl mx-auto">
            <button onClick={() => { setDetailSerial(null); }} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 mb-4 transition-colors">
                <ChevronLeft size={14} /> Volver a lista
            </button>

            {detailLoading ? (
                <div className="flex items-center justify-center py-16 text-xs text-slate-400 animate-pulse">Cargando detalle...</div>
            ) : detailItem ? (
                <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
                        <div className="flex items-start justify-between mb-4">
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <Package size={16} className="text-indigo-600" />
                                    <span className="font-mono text-sm font-bold text-slate-800">{detailItem.serial_number}</span>
                                </div>
                                <h2 className="text-base font-bold text-slate-800">{detailItem.product_name || 'Producto'}</h2>
                                {(detailItem.color_name || detailItem.size_code) && (
                                    <p className="text-xs text-slate-500 mt-0.5">{[detailItem.color_name, detailItem.size_code].filter(Boolean).join(' / ')}</p>
                                )}
                                <p className="text-[11px] text-slate-400 font-mono mt-0.5">SKU: {detailItem.sku || detailItem.barcode || '-'}</p>
                            </div>
                            <StatusBadge status={detailItem.status} />
                        </div>
                        <div className="grid grid-cols-3 gap-4 p-3 bg-slate-50 rounded-xl">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Ubicación</p>
                                <p className="text-sm font-semibold text-slate-700">{detailItem.warehouse_name || '—'}</p>
                                {detailItem.location_code && <p className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5"><MapPin size={11} className="text-indigo-400" /> {detailItem.location_code}</p>}
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Creado</p>
                                <p className="text-xs text-slate-600">{fmtDate(detailItem.created_at)}</p>
                                {detailItem.notes && <p className="text-[10px] text-slate-400 mt-0.5 italic">{detailItem.notes}</p>}
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Referencias</p>
                                <div className="space-y-0.5">
                                    {detailItem.production_order_id && <p className="text-[11px] text-slate-600 flex items-center gap-1"><Factory size={11} className="text-indigo-400" /> OP #{detailItem.production_order_id}</p>}
                                    {detailItem.remito_id && <p className="text-[11px] text-slate-600 flex items-center gap-1"><Truck size={11} className="text-indigo-400" /> Remito #{detailItem.remito_id}</p>}
                                    {detailItem.sale_id && <p className="text-[11px] text-slate-600 flex items-center gap-1"><ShoppingCart size={11} className="text-indigo-400" /> Venta #{detailItem.sale_id}</p>}
                                    {detailItem.customer_name && <p className="text-[11px] text-slate-600">Cliente: {detailItem.customer_name}</p>}
                                    {!detailItem.production_order_id && !detailItem.remito_id && !detailItem.sale_id && <span className="text-xs text-slate-400">Sin referencias</span>}
                                </div>
                            </div>
                        </div>
                        {detailLabel && (
                            <div className="mt-3 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                                <div className="flex items-center gap-2 mb-1"><Printer size={13} className="text-indigo-500" /><span className="text-[10px] font-bold uppercase tracking-widest text-indigo-500">Etiqueta</span></div>
                                <p className="text-xs text-slate-600">Impresa el {fmtDate(detailLabel.printed_at)} · Origen: {detailLabel.source_type} {detailLabel.source_id ? `#${detailLabel.source_id}` : '—'}</p>
                            </div>
                        )}
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
                        <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
                            <Clock size={15} className="text-indigo-600" />
                            Historial de Movimientos <span className="bg-slate-100 text-slate-500 text-[10px] font-bold px-1.5 py-0.5 rounded">{detailMovements.length}</span>
                        </h3>
                        {detailMovements.length === 0 ? (
                            <div className="text-center py-8 text-xs text-slate-400">Sin movimientos registrados</div>
                        ) : (
                            <div className="relative">
                                <div className="absolute left-[11px] top-2 bottom-2 w-0.5 bg-slate-200" />
                                {detailMovements.map((m, i) => (
                                    <div key={m.id || i} className="relative flex gap-4 pb-4 last:pb-0">
                                        <div className="relative z-10 flex-shrink-0 w-6 h-6 flex items-center justify-center">
                                            <div className={`w-2.5 h-2.5 rounded-full border-2 ${i === 0 ? 'bg-indigo-500 border-indigo-200' : 'bg-white border-slate-300'}`} />
                                        </div>
                                        <div className="flex-1 min-w-0 pt-0.5">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-semibold text-slate-700">{m.movement_type || 'Movimiento'}</span>
                                                <span className="text-[10px] text-slate-400">{fmtDate(m.created_at)}</span>
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                                                {m.from_status && <span className="text-amber-600">{STATUS_CFG[m.from_status]?.label || m.from_status}</span>}
                                                {m.to_status && m.from_status && <ArrowRight size={11} className="text-slate-400" />}
                                                {m.to_status && <span className="text-emerald-600">{STATUS_CFG[m.to_status]?.label || m.to_status}</span>}
                                            </div>
                                            {m.notes && <p className="text-[10px] text-slate-400 italic mt-0.5">{m.notes}</p>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
                    <p className="text-sm text-slate-500 font-medium">Serial no encontrado</p>
                </div>
            )}
        </div>
    );

    // LIST VIEW
    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-indigo-100 rounded-2xl shadow-inner flex items-center justify-center">
                        <Layers size={18} className="text-indigo-600" />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold text-slate-800">Trazabilidad por Serie</h1>
                        <p className="text-xs text-slate-400">{total} seriales registrados</p>
                    </div>
                </div>
                <div className="flex bg-slate-100 p-0.5 rounded-xl">
                    <button onClick={() => setTab('list')} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${tab === 'list' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Historial</button>
                    <button onClick={() => setTab('search')} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${tab === 'search' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Buscar x Serie</button>
                </div>
            </div>

            {tab === 'search' && (
                <div className="bg-white rounded-2xl border border-slate-100 p-4 mb-6 shadow-sm">
                    <div className="flex gap-2">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                autoFocus value={search} onChange={e => setSearch(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                                placeholder="Escaneá o ingresá un número de serie..."
                                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300/50 focus:border-indigo-400 transition-all"
                            />
                        </div>
                        <button onClick={handleSearch} className="px-5 py-2.5 bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200">Buscar</button>
                    </div>
                </div>
            )}

            {tab === 'list' && (
                <>
                    {/* Filters */}
                    <div className="flex gap-2 mb-4 flex-wrap">
                        {['', 'in_stock', 'assigned', 'picked', 'sold', 'write_off'].map(s => (
                            <button key={s} onClick={() => { setStatusFilter(s); setPage(1); }}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${statusFilter === s ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                                {s === '' ? 'TODOS' : (STATUS_CFG[s]?.label || s)}
                            </button>
                        ))}
                        <div className="relative ml-auto">
                            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSearch()}
                                placeholder="Buscar serie/producto..."
                                className="w-48 pl-8 pr-3 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300" />
                        </div>
                    </div>

                    {/* Table */}
                    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-100">
                                        <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Serial</th>
                                        <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Producto</th>
                                        <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">SKU</th>
                                        <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Estado</th>
                                        <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Ubicación</th>
                                        <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Cliente</th>
                                        <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Creado</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr><td colSpan={7} className="text-center py-12 text-slate-400">Cargando...</td></tr>
                                    ) : items.length === 0 ? (
                                        <tr><td colSpan={7} className="text-center py-12 text-slate-400">Sin seriales</td></tr>
                                    ) : items.map(item => (
                                        <tr key={item.id} onClick={() => openDetail(item.serial_number)}
                                            className="border-b border-slate-50 hover:bg-indigo-50/30 cursor-pointer transition-colors">
                                            <td className="p-3">
                                                <span className="font-mono font-bold text-slate-800">{item.serial_number}</span>
                                            </td>
                                            <td className="p-3 font-medium text-slate-700">{item.product_name || '-'}</td>
                                            <td className="p-3 font-mono text-slate-500">{item.sku || item.barcode || '-'}</td>
                                            <td className="p-3"><StatusBadge status={item.status} /></td>
                                            <td className="p-3">
                                                <span className="text-slate-600">{item.warehouse_name || '-'}</span>
                                                {item.location_code && <span className="text-slate-400 ml-1 font-mono">({item.location_code})</span>}
                                            </td>
                                            <td className="p-3 text-slate-500">{item.customer_name || '-'}</td>
                                            <td className="p-3 text-slate-400">{fmtDate(item.created_at)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Pagination */}
                    <div className="flex items-center justify-between mt-4">
                        <span className="text-xs text-slate-400">{total} seriales · Pág. {page} de {totalPages}</span>
                        <div className="flex items-center gap-1">
                            <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                                className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 transition-all">
                                <ChevronLeft size={14} />
                            </button>
                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let p: number;
                                if (totalPages <= 5) p = i + 1;
                                else if (page <= 3) p = i + 1;
                                else if (page >= totalPages - 2) p = totalPages - 4 + i;
                                else p = page - 2 + i;
                                return (
                                    <button key={p} onClick={() => setPage(p)}
                                        className={`w-7 h-7 rounded-lg text-[11px] font-bold transition-all ${page === p ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100'}`}>
                                        {p}
                                    </button>
                                );
                            })}
                            <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
                                className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 transition-all">
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
