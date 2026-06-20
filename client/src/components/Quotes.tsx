import { useState, useEffect } from 'react';
import { api, extractRows } from '../services/api';
import { Plus, Trash2, ChevronDown, FileText, Search, CheckCircle } from 'lucide-react';
import QuotesABM from './QuotesABM';
import { useToast } from './Toast';

const QuoteCard = ({ q, onEdit, onDelete, sectorName }: { q: any, onEdit: (quote: any) => void, onDelete: () => void, sectorName?: string }) => {
    const [expanded, setExpanded] = useState(false);
    const [items, setItems] = useState<any[]>([]);
    const [loadingItems, setLoadingItems] = useState(false);
    
    const handleExpand = async () => {
        if (!expanded && items.length === 0) {
            setLoadingItems(true);
            try {
                const res = await api.get(`/quotes/${q.id}`);
                setItems(res.data.items || []);
            } catch (e) {
                console.error('Error loading items:', e);
            } finally {
                setLoadingItems(false);
            }
        }
        setExpanded(!expanded);
    };

    const handleAdjudicate = async (providerId: string) => {
        if (!confirm('¿Está seguro de adjudicar a este proveedor? Se creará una Orden de Compra (P1).')) return;
        try {
            const res = await api.post(`/quotes/${q.id}/adjudicate`, { provider_id: providerId });
            alert(`Orden de Compra creada: ${res.data.orderNumber}`);
            window.location.reload();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al adjudicar');
        }
    };
    
    const prioridadColor: Record<string, string> = {
        'Baja': 'bg-slate-100 text-slate-600',
        'Media': 'bg-amber-100 text-amber-700',
        'Critica': 'bg-red-100 text-red-700'
    };
    
    const StatusStepper = ({ quote }: { quote: any }) => {
        const steps = [
            { key: 'solicitud', label: 'Solicitud' },
            { key: 'presupuesto', label: 'Presupuesto' },
            { key: 'aprobacion', label: 'Aprobación' },
            { key: 'oc', label: 'O. Compra' },
        ];
        const getState = (step: string) => {
            if (step === 'solicitud') return 'completed';
            if (step === 'presupuesto') return quote.has_presupuesto ? 'completed' : 'waiting';
            if (step === 'aprobacion') {
                if (quote.approval_status === 'aprobado') return 'completed';
                if (quote.approval_status === 'pendiente') return 'waiting';
                if (quote.approval_status === 'rechazado') return 'rejected';
                return 'future';
            }
            if (step === 'oc') {
                if (quote.oc_deleted) return 'rejected';
                return quote.oc_number ? 'completed' : 'future';
            }
            return 'future';
        };
        const icon: Record<string, string> = { completed: '✓', waiting: '⏳', rejected: '✕', future: '○' };
        const colors: Record<string, string> = { completed: 'bg-emerald-100 text-emerald-700', waiting: 'bg-amber-100 text-amber-700', rejected: 'bg-red-100 text-red-600', future: 'bg-slate-100 text-slate-300' };
        const tooltip: Record<string, string> = {
            solicitud: 'Solicitud creada',
            presupuesto: quote.has_presupuesto ? 'Presupuesto de proveedor cargado' : 'Esperando carga de presupuesto',
            aprobacion: quote.approval_status === 'pendiente' ? `Esperando aprobación de ${quote.approval_user_name || 'pendiente'}` : quote.approval_status === 'aprobado' ? 'Aprobado' : quote.approval_status === 'rechazado' ? 'Rechazado' : 'No enviado a aprobación',
            oc: quote.oc_deleted ? 'OC eliminada' : quote.oc_number ? `OC: ${quote.oc_number}` : 'OC pendiente',
        };
        return (
            <div className="flex items-center gap-0.5">
                {steps.map((s, i) => {
                    const state = getState(s.key);
                    return (
                        <div key={s.key} className="flex items-center">
                            <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-bold leading-none ${colors[state]}`} title={tooltip[s.key]}>
                                {icon[state]} {s.label}
                            </span>
                            {i < steps.length - 1 && (
                                <span className={`mx-0.5 w-3 h-[2px] ${getState(steps[i+1].key) === 'completed' ? 'bg-emerald-400' : 'bg-slate-200'}`} />
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };
    const borderColor = q.approval_status === 'rechazado' ? 'border-l-4 border-red-500' : 
                        q.approval_status === 'aprobado' ? 'border-l-4 border-emerald-500' :
                        'border-l-4 border-indigo-500';
    
    return (
        <div className={`bg-white rounded-lg shadow-sm ${borderColor} overflow-hidden mb-3`}>
            <div onClick={handleExpand} className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-50">
                <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-400">{new Date(q.fecha_creacion).toLocaleDateString()}</span>
                    <span className="text-sm font-bold text-slate-700 font-mono">#{q.solicitud_nro}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${prioridadColor[q.prioridad] || 'bg-slate-100'}`}>
                        {q.prioridad}
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 hidden md:inline">{sectorName || 'Sin sector'}</span>
                    <StatusStepper quote={q} />
                    <ChevronDown size={18} className={`text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </div>
            </div>
            {expanded && (
                <div className="p-4 border-t border-slate-100 bg-slate-50/50 grid grid-cols-2 gap-4 text-xs">
                    {q.approval_status === 'rechazado' && q.approval_comments && (
                        <div className="col-span-2 bg-red-50 border border-red-200 rounded-lg p-3 mb-2">
                            <p className="text-red-700 font-bold text-[10px] uppercase">Motivo de Rechazo:</p>
                            <p className="text-red-800">{q.approval_comments}</p>
                        </div>
                    )}
                    <div>
                        <p className="text-slate-400 font-bold uppercase">Sector</p>
                        <p className="font-bold text-slate-700">{sectorName || 'Sin sector'}</p>
                    </div>
                    <div>
                        <p className="text-slate-400 font-bold uppercase">Tipo Destino</p>
                        <p className="font-bold text-slate-700">{q.tipo_destino === 'Reposicion' ? 'Reposición Stock' : 'Consumo Interno'}</p>
                    </div>
                    <div>
                        <p className="text-slate-400 font-bold uppercase">Fecha Vencimiento</p>
                        <p className="font-bold text-slate-700">{q.fecha_validez ? new Date(q.fecha_validez).toLocaleDateString() : 'Sin fecha'}</p>
                    </div>
                    {q.oc_deleted && (
                        <div className="col-span-2 bg-red-100 border border-red-300 rounded-lg p-3">
                            <p className="text-red-800 font-bold text-xs uppercase tracking-wider flex items-center gap-2">
                                <Trash2 size={16} /> Orden de Compra Anulada / Eliminada — Se puede re-adjudicar
                            </p>
                        </div>
                    )}
                    {q.oc_number && !q.oc_deleted && (
                        <div className="col-span-2 bg-emerald-100 border border-emerald-300 rounded-lg p-3">
                            <p className="text-emerald-800 font-bold text-xs uppercase tracking-wider flex items-center gap-2">
                                <CheckCircle size={16} /> Orden de Compra Generada: <span className="text-sm font-mono">{q.oc_number}</span>
                            </p>
                        </div>
                    )}
                    
                    {/* Items Table */}
                    <div className="col-span-2 mt-4">
                        <p className="text-slate-400 font-bold uppercase text-xs mb-2">Items Solicitados ({items.length})</p>
                        {loadingItems ? (
                            <p className="text-slate-400 text-sm">Cargando...</p>
                        ) : items.length > 0 ? (
                            <div className="border rounded-lg overflow-hidden">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-100">
                                        <tr>
                                            <th className="p-2 text-left font-bold text-slate-600">Descripción</th>
                                            <th className="p-2 text-center font-bold text-slate-600">Cantidad</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((item: any, idx: number) => (
                                            <tr key={idx} className="border-t border-slate-100">
                                                <td className="p-2">{item.description || item.variant_name || 'Sin descripción'}</td>
                                                <td className="p-2 text-center font-bold">{item.quantity}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="text-slate-400 text-sm">No hay items</p>
                        )}
                    </div>
                    
                    {q.approval_status === 'aprobado' && (!q.oc_number || q.oc_deleted) && items.length > 0 && (() => {
                        const provTotals: Record<number, { name: string; total: number }> = {};
                        const itemBest: { desc: string; bestPrice: number; bestProvider: string }[] = [];
                        items.forEach((item: any) => {
                            const prices = item.prices || [];
                            const valid = prices.filter((p: any) => p.price_unit && p.price_unit > 0);
                            const best = valid.length > 0 ? valid.reduce((min: any, p: any) => p.price_unit < min.price_unit ? p : min) : null;
                            if (best) itemBest.push({ desc: item.description, bestPrice: best.price_unit, bestProvider: best.provider_name });
                            valid.forEach((p: any) => {
                                if (p.provider_id && p.price_unit > 0) {
                                    if (!provTotals[p.provider_id]) provTotals[p.provider_id] = { name: p.provider_name || 'Proveedor', total: 0 };
                                    provTotals[p.provider_id].total += p.price_unit * item.quantity;
                                }
                            });
                        });
                        const entries = Object.entries(provTotals);
                        const bestOverall = entries.length > 0 ? entries.reduce((min, curr) => curr[1].total < min[1].total ? curr : min) : null;
                        return bestOverall && itemBest.length > 0 ? (
                            <div className="col-span-2 bg-emerald-50 border border-emerald-300 rounded-lg p-3 mb-2">
                                <p className="font-bold text-emerald-800 text-[10px] uppercase mb-1">✓ Cotizaciones Recibidas y Aprobadas</p>
                                <ul className="text-[10px] text-emerald-700 space-y-0.5 mb-2">
                                    {itemBest.map((ib, idx) => (
                                        <li key={idx}><strong>{ib.desc}</strong>: Mejor ${Number(ib.bestPrice).toLocaleString()} — <strong>{ib.bestProvider}</strong></li>
                                    ))}
                                </ul>
                                <div className="bg-emerald-100 rounded px-2 py-1 mb-2 inline-block">
                                    <span className="text-[10px] font-bold text-emerald-800">Mejor cotización global: {bestOverall[1].name} — Total ${bestOverall[1].total.toLocaleString()}</span>
                                </div>
                                <button onClick={() => handleAdjudicate(bestOverall[0])} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-lg font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow">
                                    <CheckCircle size={16} /> CREAR OC — {bestOverall[1].name}
                                </button>
                            </div>
                        ) : null;
                    })()}

                    <div className="col-span-2 flex justify-end gap-2 mt-2">
                        {(q.status !== 'Adjudicado' || q.approval_status === 'rechazado' || q.oc_deleted) && (
                            <button onClick={() => onEdit(q)} className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase">
                                {q.approval_status === 'rechazado' ? 'Editar y Reenviar' : q.oc_deleted ? 'Re-adjudicar' : 'Editar/Evaluar'}
                            </button>
                        )}
                        <button onClick={onDelete} className="bg-red-500 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase"><Trash2 size={12}/></button>
                    </div>
                </div>
            )}
        </div>
    );
};

const Quotes = () => {
    const [quotes, setQuotes] = useState<any[]>([]);
    const [sectors, setSectors] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showABM, setShowABM] = useState(false);
    const [selectedQuote, setSelectedQuote] = useState<any>(null);
    const [filters, setFilters] = useState({ search: '', sectorId: '', status: '' });
    
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
    const defaultSectorId = currentUser?.default_sector_id;
    const { showToast } = useToast();

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        console.log('Fetching quotes...');
        try {
            const params = new URLSearchParams();
            if (filters.search) params.append('search', filters.search);
            if (filters.sectorId) params.append('sectorId', filters.sectorId);
            if (filters.status) params.append('status', filters.status);
            
            const [quotesRes, sectorsRes] = await Promise.all([
                api.get(`/quotes?${params.toString()}`),
                api.get('/production/sectors')
            ]);
            console.log('Quotes response:', quotesRes.data);
            console.log('Sectors response:', sectorsRes.data);
            setQuotes(quotesRes.data);
            setSectors(extractRows(sectorsRes.data));
        } catch (e) { console.error('Error fetching quotes:', e); } finally { setLoading(false); }
    };

    const applyFilters = () => {
        fetchData();
    };

    const handleDelete = async (id: number) => {
        if (!confirm('¿Eliminar solicitud?')) return;
        try {
            await api.delete(`/quotes/${id}`);
            showToast('Solicitud eliminada correctamente', 'success');
            fetchData();
        } catch (e: any) { showToast(e.response?.data?.error || 'Error al eliminar', 'error'); }
    };

    const handleEdit = async (quote: any) => {
        try {
            const res = await api.get(`/quotes/${quote.id}`);
            console.log('Loaded quote data:', res.data);
            setSelectedQuote(res.data);
            setShowABM(true);
        } catch (e) { console.error('Error loading quote details:', e); }
    };

    return (
        <div className="space-y-4 md:space-y-5 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <FileText size={20} className="text-indigo-600" /> Solicitudes de Cotización (P0)
                    </h1>
                    <p className="text-gray-400 text-sm font-medium mt-1">Gestión de solicitudes de presupuesto a proveedores</p>
                </div>
                <button 
                    onClick={() => { setSelectedQuote(null); setShowABM(true); }} 
                    className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center gap-2"
                >
                    <Plus size={16} /> NUEVA SOLICITUD
                </button>
            </header>

            {/* Filtros */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-5 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Buscar</label>
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                        <input 
                            type="text" 
                            className="w-full pl-9 p-2.5 border border-slate-200 rounded-xl text-sm font-medium" 
                            placeholder="Nro solicitud..."
                            value={filters.search}
                            onChange={e => setFilters({...filters, search: e.target.value})}
                            onKeyDown={e => e.key === 'Enter' && applyFilters()}
                        />
                    </div>
                </div>
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Sector</label>
                    <select 
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                        value={filters.sectorId}
                        onChange={e => setFilters({...filters, sectorId: e.target.value})}
                    >
                        <option value="">Todos</option>
                        {sectors.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                </div>
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Estado</label>
                    <select 
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                        value={filters.status}
                        onChange={e => setFilters({...filters, status: e.target.value})}
                    >
                        <option value="">Todos</option>
                        <option value="Pendiente">Pendiente</option>
                        <option value="Adjudicado">Adjudicado</option>
                    </select>
                </div>
                <div className="flex items-end">
                    <button onClick={applyFilters} className="w-full bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-700 transition-all">Filtrar</button>
                </div>
            </div>
            
            <div className="space-y-1">
                {quotes.map(q => {
                    const sector = sectors.find(s => s.id === q.sector_id);
                    return (
                        <QuoteCard 
                            key={q.id} 
                            q={q} 
                            sectorName={sector?.name}
                            onEdit={handleEdit} 
                            onDelete={() => handleDelete(q.id)} 
                        />
                    );
                })}
            </div>

            {showABM && (
                <QuotesABM
                    quote={selectedQuote}
                    defaultSectorId={!selectedQuote ? defaultSectorId : undefined}
                    sectors={sectors}
                    onClose={() => setShowABM(false)}
                    onSuccess={() => { setShowABM(false); fetchData(); }}
                />
            )}
        </div>
    );
};
export default Quotes;

