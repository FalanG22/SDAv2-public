import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useToast } from './Toast';
import { Package, Search, ChevronLeft, ChevronRight, ToggleLeft, ToggleRight, Box } from 'lucide-react';

export default function InputsManager() {
    const { showToast } = useToast();
    const [items, setItems] = useState<any[]>([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [toggling, setToggling] = useState<number | null>(null);

    useEffect(() => { fetchInputs(); }, [page, typeFilter]);

    const fetchInputs = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ page: String(page), limit: '25' });
            if (search) params.set('q', search);
            if (typeFilter) params.set('type', typeFilter);
            const res = await api.get(`/production/inputs?${params}`);
            setItems(res.data.data || []);
            setTotalPages(res.data.pagination?.totalPages || 1);
            setTotal(res.data.pagination?.total || 0);
        } catch (e) { showToast('Error al cargar insumos', 'error'); }
        finally { setLoading(false); }
    };

    const toggleTrazable = async (id: number, current: boolean) => {
        setToggling(id);
        try {
            const item = items.find(i => i.id === id);
            await api.put(`/production/inputs/${id}`, {
                ...item,
                trazable: !current
            });
            setItems(prev => prev.map(i => i.id === id ? { ...i, trazable: !current } : i));
            showToast(`Trazabilidad ${!current ? 'activada' : 'desactivada'}`, 'success');
        } catch (e) { showToast('Error al actualizar', 'error'); }
        finally { setToggling(null); }
    };

    const handleSearch = () => { setPage(1); fetchInputs(); };

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-11 h-11 bg-indigo-100 rounded-2xl shadow-inner flex items-center justify-center">
                    <Package size={18} className="text-indigo-600" />
                </div>
                <div>
                    <h1 className="text-lg font-bold text-slate-800">Insumos / Materia Prima</h1>
                    <p className="text-xs text-slate-400">{total} insumos registrados</p>
                </div>
            </div>

            {/* Filters */}
            <div className="flex gap-2 mb-4 flex-wrap items-center">
                {['', 'MP', 'SE'].map(t => (
                    <button key={t} onClick={() => { setTypeFilter(t); setPage(1); }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${typeFilter === t ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                        {t === '' ? 'TODOS' : t === 'MP' ? 'MATERIA PRIMA' : 'SEMIELABORADO'}
                    </button>
                ))}
                <div className="relative ml-auto">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSearch()}
                        placeholder="Buscar insumo..."
                        className="w-48 pl-8 pr-3 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300" />
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">SKU</th>
                                <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Nombre</th>
                                <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Tipo</th>
                                <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Stock</th>
                                <th className="text-left p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Depósito</th>
                                <th className="text-center p-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Trazabilidad</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={6} className="text-center py-12 text-slate-400">Cargando...</td></tr>
                            ) : items.length === 0 ? (
                                <tr><td colSpan={6} className="text-center py-12 text-slate-400">Sin insumos</td></tr>
                            ) : items.map(item => (
                                <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                                    <td className="p-3 font-mono font-bold text-slate-700">{item.sku || '-'}</td>
                                    <td className="p-3 font-medium text-slate-800">{item.name}</td>
                                    <td className="p-3">
                                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${item.type === 'MP' ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-purple-100 text-purple-700 border-purple-200'}`}>
                                            {item.type || 'MP'}
                                        </span>
                                    </td>
                                    <td className="p-3 font-semibold text-slate-600">{item.stock_quantity || 0}</td>
                                    <td className="p-3 text-slate-500">{item.warehouse_name || '-'}</td>
                                    <td className="p-3 text-center">
                                        <button onClick={() => toggleTrazable(item.id, item.trazable)}
                                            disabled={toggling === item.id}
                                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${item.trazable ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-200'}`}>
                                            {toggling === item.id ? (
                                                <span className="animate-pulse">...</span>
                                            ) : item.trazable ? (
                                                <><ToggleRight size={14} /> ACTIVA</>
                                            ) : (
                                                <><ToggleLeft size={14} /> INACTIVA</>
                                            )}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between mt-4">
                <span className="text-xs text-slate-400">{total} insumos · Pág. {page} de {totalPages}</span>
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
        </div>
    );
}
