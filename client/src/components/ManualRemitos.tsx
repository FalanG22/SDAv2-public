import { useState, useEffect } from 'react';
import { api, extractRows } from '../services/api';
import { Package, Plus, Search, Trash2, Truck, Calendar, ShoppingCart, RefreshCw, FileText, CheckCircle2, AlertCircle, CreditCard, List, X, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Tag, MapPin } from 'lucide-react';
import PrintableRemito from './PrintableRemito';
import LabelsModal from './Labels';
import StorageLocationModal from './Logistics/StorageLocationModal';

const ManualRemitos = () => {
    const [remitos, setRemitos] = useState<any[]>([]);
    const [providers, setProviders] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');
    const [history, setHistory] = useState<any[]>([]);
    const [priceLists, setPriceLists] = useState<any[]>([]);
    const [pendingOrders, setPendingOrders] = useState<any[]>([]);
    const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
    const [showPurchaseModal, setShowPurchaseModal] = useState(false);
    const [selectedRemito, setSelectedRemito] = useState<{ id: number, source: string } | null>(null);
    const [showRemitoDetailModal, setShowRemitoDetailModal] = useState(false);
    const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

    // Pagination State
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1
    });

    const [formData, setFormData] = useState({
        providerId: '',
        remitoNumber: '',
        totalFreight: 0,
        docDate: new Date().toISOString().split('T')[0],
        notes: '',
        priceListId: '',
        poIds: [] as string[]
    });
    const [successModal, setSuccessModal] = useState({ show: false, title: '', message: '', remitoId: null as number | null });
    const [confirmModal, setConfirmModal] = useState({ show: false, title: '', message: '', onConfirm: () => { } });
    const [showLabelsModal, setShowLabelsModal] = useState(false);
    const [lastCreatedRemitoId, setLastCreatedRemitoId] = useState<number | null>(null);
    const [empresaInfo, setEmpresaInfo] = useState<{ name: string; logo_url: string } | null>(null);

    const [items, setItems] = useState<any[]>([]);
    const [itemQuery, setItemQuery] = useState('');
    const [itemResults, setItemResults] = useState<any[]>([]);
    const [showItemResults, setShowItemResults] = useState(false);

    const [showWMSModal, setShowWMSModal] = useState(false);
    const [wmsItems, setWMSItems] = useState<any[]>([]);
    const [autoLocating, setAutoLocating] = useState(false);

    // Sorting State
    const [sort, setSort] = useState({ column: 'docDate', order: 'DESC' });

    // History Filters State
    const [historyFilter, setHistoryFilter] = useState({
        providerId: '',
        startDate: '',
        endDate: '',
        remitoNumber: '',
        internalNumber: '',
        status: ''
    });

    useEffect(() => {
        fetchProviders();
        fetchEmpresaInfo();
        if (activeTab === 'pending') fetchRemitos();
        else fetchHistory();
    }, [activeTab, historyFilter, pagination.page]);

    const fetchEmpresaInfo = async () => {
        try {
            const res = await api.get('/production/empresa-info');
            setEmpresaInfo(res.data);
        } catch (err) { console.error('Error fetching empresa info:', err); }
    };

    useEffect(() => {
        if (formData.providerId) {
            fetchPriceLists(formData.providerId);
            fetchPendingOrders(formData.providerId);
        } else {
            setPriceLists([]);
            setPendingOrders([]);
            setFormData(prev => ({ ...prev, priceListId: '', poIds: [] }));
        }
    }, [formData.providerId]);

    const fetchPendingOrders = async (pId: string) => {
        console.log('[DEBUG] Fetching pending orders for provider:', pId);
        try {
            const res = await api.get(`/purchases/purchase-orders/pending?providerId=${pId}`);
            console.log('[DEBUG] Pending orders received:', res.data);
            setPendingOrders(res.data);
        } catch (e) { console.error(e); }
    };

    const handleSelectPO = (poId: string) => {
        if (!poId) return;
        if (formData.poIds.includes(poId)) return;

        const order = pendingOrders.find(o => String(o.id) === poId);
        if (order) {
            setFormData(prev => ({ ...prev, poIds: [...prev.poIds, poId] }));
            const poItems = order.items.map((it: any) => ({
                variantId: it.variantId,
                inputId: it.input_id,
                input_id: it.input_id,
                poItemId: it.id,
                poId: order.id,
                description: it.description,
                qty: it.pending,
                unitPrice: it.unit_price,
                ivaRate: it.iva_rate
            }));
            setItems(prev => [...prev, ...poItems]);
        }
    };

    const removePO = (poIdToRemove: string) => {
        setFormData(prev => ({ ...prev, poIds: prev.poIds.filter(id => id !== poIdToRemove) }));
        setItems(prev => prev.filter(it => {
            const order = pendingOrders.find(o => String(o.id) === poIdToRemove);
            if (!order) return true;
            return !order.items.some((oi: any) => oi.id === it.poItemId);
        }));
    };

    const fetchRemitos = async () => {
        setLoading(true);
        try {
            // Pending remitos usually don't need pagination but let's keep it consistent
            const res = await api.get('/purchases/manual-remitos');
            const filtered = res.data.filter((r: any) => r.status === 'Pending');
            setRemitos(filtered);
            setPagination(prev => ({ ...prev, total: filtered.length, totalPages: 1 }));
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const fetchHistory = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (historyFilter.providerId) params.append('providerId', historyFilter.providerId);
            if (historyFilter.startDate) params.append('startDate', historyFilter.startDate);
            if (historyFilter.endDate) params.append('endDate', historyFilter.endDate);
            if (historyFilter.remitoNumber) params.append('remitoNumber', historyFilter.remitoNumber);
            if (historyFilter.internalNumber) params.append('internalNumber', historyFilter.internalNumber);
            if (historyFilter.status) params.append('status', historyFilter.status);
            
            const q = params.toString();
            const res = await api.get(`/purchases/receipts-history?page=${pagination.page}&limit=${pagination.limit}${q ? `&${q}` : ''}`);
            setHistory(res.data.data);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const fetchProviders = async () => {
        try {
            const res = await api.get('/providers');
            setProviders(extractRows(res.data));
        } catch (e) { console.error(e); }
    };

    const fetchPriceLists = async (pId: string) => {
        try {
            const res = await api.get(`/prices/lists?type=Purchase&providerId=${pId}`);
            setPriceLists(res.data);
            if (res.data.length > 0) {
                const def = res.data.find((l: any) => l.isDefault) || res.data[0];
                setFormData(prev => ({ ...prev, priceListId: String(def.id) }));
            }
        } catch (e) { console.error(e); }
    };

    const searchItems = async (q: string) => {
        if (!formData.providerId || q.length < 2) return;
        try {
            const res = await api.get(`/purchases/search-articles?providerId=${formData.providerId}&q=${encodeURIComponent(q)}`);
            setItemResults(res.data);
            setShowItemResults(true);
        } catch (e) { console.error(e); }
    };

    const addItem = (v: any) => {
        const newItem = {
            variantId: v.variant_id || null,
            inputId: v.input_id || null,
            description: v.description,
            qty: 1,
            unitPrice: Number(v.price || 0),
            ivaRate: 21,
            poItemId: null
        };
        setItems([...items, newItem]);
        setItemQuery('');
        setShowItemResults(false);
    };

    const updateItem = (idx: number, field: string, val: any) => {
        const newItems = [...items];
        newItems[idx][field] = val;
        setItems(newItems);
    };

    const removeItem = (idx: number) => {
        setItems(items.filter((_, i) => i !== idx));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.remitoNumber) return alert('El número de remito es obligatorio.');
        if (items.length === 0) return alert('Agregue al menos un artículo.');

        try {
            const res = await api.post('/purchases/manual-remitos', {
                ...formData,
                poId: formData.poIds.length > 0 ? formData.poIds[0] : null,
                poIds: formData.poIds,
                items,
                totalFreight: Number(formData.totalFreight || 0)
            });
            const remitoId = res.data?.id || res.data?.remito?.id;
            setLastCreatedRemitoId(remitoId);
            setSuccessModal({
                show: true,
                title: '¡RECEPCIÓN EXITOSA!',
                message: 'El remito ha sido registrado y el stock actualizado correctamente.',
                remitoId
            });
            setWMSItems([...items]);
            setShowAddModal(false);
            resetForm();
            fetchRemitos();
        } catch (e: any) {
            const err = e.response?.data || {};
            alert(`Error al registrar remito: ${err.details || err.error || 'Error desconocido'}${err.code ? ` (Código: ${err.code})` : ''}${err.detail ? `\nDetalle: ${err.detail}` : ''}`);
        }
    };

    const handleViewRemito = (id: number, source: string = 'ManualRemito') => {
        setSelectedRemito({ id, source });
        setShowRemitoDetailModal(true);
    };

    const handleDelete = async (id: number) => {
        setConfirmModal({
            show: true,
            title: '¿ELIMINAR REMITO?',
            message: '¿Está seguro de eliminar este remito? Se descontará el stock ingresado y se revertirán los cambios en la cuenta del proveedor.',
            onConfirm: async () => {
                try {
                    await api.delete(`/purchases/manual-remitos/${id}`);
                    setConfirmModal(prev => ({ ...prev, show: false }));
                    fetchRemitos();
                } catch (e: any) {
                    alert(e.response?.data?.error || 'Error al eliminar');
                }
            }
        });
    };

    const resetForm = () => {
        setFormData({
            providerId: '',
            remitoNumber: '',
            totalFreight: 0,
            docDate: new Date().toISOString().split('T')[0],
            notes: '',
            priceListId: '',
            poIds: []
        });
        setItems([]);
    };

    return (
        <div className="space-y-4 md:space-y-5 animate-in fade-in duration-500 overflow-x-hidden box-border max-w-full px-2 md:px-0">
            <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex flex-col md:flex-row items-start md:items-center gap-4 md:gap-5 w-full md:w-auto">
                    <div>
                        <h1 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                            <Truck size={20} className="text-orange-600" /> Remitos de Recepción (RR)
                        </h1>
                        <p className="text-gray-400 text-sm font-medium mt-1">Ingreso físico y control de pedidos de proveedores</p>
                    </div>

                    <div className="flex bg-slate-100 p-1 rounded-2xl">
                        <button
                            onClick={() => { setActiveTab('pending'); setPagination(p => ({ ...p, page: 1 })); }}
                            className={`px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-widest transition-all ${activeTab === 'pending' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                        >
                            Pendientes
                        </button>
                        <button
                            onClick={() => { setActiveTab('history'); setPagination(p => ({ ...p, page: 1 })); }}
                            className={`px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-widest transition-all ${activeTab === 'history' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                        >
                            Historial
                        </button>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2 md:gap-4 w-full md:w-auto">
                    {activeTab === 'history' && (
                        <button
                            onClick={() => setHistoryFilter({ providerId: '', startDate: '', endDate: '', remitoNumber: '', internalNumber: '', status: '' })}
                            className="flex-1 md:flex-none bg-slate-100 text-slate-400 hover:text-slate-600 px-4 py-3 rounded-2xl font-bold text-xs uppercase tracking-widest transition-all whitespace-nowrap"
                        >
                            Limpiar Filtros
                        </button>
                    )}
                    <button
                        onClick={() => { resetForm(); setShowAddModal(true); }}
                        className="flex-1 md:flex-none justify-center bg-orange-600 text-white px-4 py-3 rounded-2xl font-bold shadow-lg shadow-orange-100 hover:bg-orange-700 transition-all flex items-center gap-2 whitespace-nowrap"
                    >
                        <Plus size={16} className="shrink-0" /> NUEVO INGRESO
                    </button>
                </div>
            </header>

            {/* Global History Filters (Only if History tab active) */}
            {activeTab === 'history' && (
                <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-5 gap-4">
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Proveedor</label>
                        <select 
                            className="w-full p-3 bg-slate-50 border-none rounded-xl text-xs font-bold outline-none focus:ring-2 ring-orange-100"
                            value={historyFilter.providerId}
                            onChange={e => setHistoryFilter({...historyFilter, providerId: e.target.value})}
                        >
                            <option value="">Cualquier Proveedor</option>
                            {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Desde</label>
                        <input 
                            type="date"
                            className="w-full p-3 bg-slate-50 border-none rounded-xl text-xs font-bold outline-none focus:ring-2 ring-orange-100"
                            value={historyFilter.startDate}
                            onChange={e => setHistoryFilter({...historyFilter, startDate: e.target.value})}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Hasta</label>
                        <input 
                            type="date"
                            className="w-full p-3 bg-slate-50 border-none rounded-xl text-xs font-bold outline-none focus:ring-2 ring-orange-100"
                            value={historyFilter.endDate}
                            onChange={e => setHistoryFilter({...historyFilter, endDate: e.target.value})}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Nro Remito</label>
                        <input 
                            className="w-full p-3 bg-slate-50 border-none rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 ring-orange-100"
                            placeholder="0001-..."
                            value={historyFilter.remitoNumber}
                            onChange={e => setHistoryFilter({...historyFilter, remitoNumber: e.target.value})}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Nro Interno</label>
                        <input 
                            className="w-full p-3 bg-slate-50 border-none rounded-xl text-xs font-bold font-mono outline-none focus:ring-2 ring-orange-100"
                            placeholder="R-00001"
                            value={historyFilter.internalNumber}
                            onChange={e => setHistoryFilter({...historyFilter, internalNumber: e.target.value})}
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Estado</label>
                        <select 
                            className="w-full p-3 bg-slate-50 border-none rounded-xl text-xs font-bold outline-none focus:ring-2 ring-orange-100"
                            value={historyFilter.status}
                            onChange={e => setHistoryFilter({...historyFilter, status: e.target.value})}
                        >
                            <option value="">Todos los Estados</option>
                            <option value="Pending">Pendiente Factura</option>
                            <option value="Invoiced">Facturado / Vinculado</option>
                        </select>
                    </div>
                </div>
            )}

            {/* Listado de Remitos */}
            <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50/50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
                                <th 
                                    className="px-4 py-2 cursor-pointer hover:text-orange-600 transition-colors"
                                    onClick={() => setSort({ column: 'docDate', order: sort.order === 'ASC' ? 'DESC' : 'ASC' })}
                                >
                                    Fecha {sort.column === 'docDate' && (sort.order === 'ASC' ? '↑' : '↓')}
                                </th>
                                <th className="px-4 py-2">Proveedor / Origen</th>
                                <th className="px-4 py-2">OC</th>
                                <th 
                                    className="px-4 py-2 cursor-pointer hover:text-orange-600 transition-colors"
                                    onClick={() => setSort({ column: 'remitoNumber', order: sort.order === 'ASC' ? 'DESC' : 'ASC' })}
                                >
                                    Remito Proveedor {sort.column === 'remitoNumber' && (sort.order === 'ASC' ? '↑' : '↓')}
                                </th>
                                <th 
                                    className="px-4 py-2 cursor-pointer hover:text-orange-600 transition-colors"
                                    onClick={() => setSort({ column: 'internalNumber', order: sort.order === 'ASC' ? 'DESC' : 'ASC' })}
                                >
                                    Nro Interno {sort.column === 'internalNumber' && (sort.order === 'ASC' ? '↑' : '↓')}
                                </th>
                                <th 
                                    className="px-4 py-2 text-center cursor-pointer hover:text-orange-600 transition-colors"
                                    onClick={() => setSort({ column: 'status', order: sort.order === 'ASC' ? 'DESC' : 'ASC' })}
                                >
                                    Estado / Factura {sort.column === 'status' && (sort.order === 'ASC' ? '↑' : '↓')}
                                </th>
                                {activeTab === 'pending' && <th className="px-4 py-2 text-right">Acciones</th>}
                                {activeTab === 'history' && <th className="px-4 py-2 text-right">Acciones</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {loading ? (
                                <tr><td colSpan={8} className="p-20 text-center text-slate-400 animate-pulse font-bold uppercase tracking-widest text-xs">Cargando datos...</td></tr>
                            ) : activeTab === 'pending' ? (
                                remitos.length === 0 ? (
                                    <tr><td colSpan={8} className="p-20 text-center text-slate-300 italic font-medium">No hay remitos pendientes de facturación</td></tr>
                                ) : (
                                    remitos.map(r => (
                                    <tr key={r.id} className="hover:bg-orange-50/20 transition-colors group">
                                            <td className="px-4 py-1 text-sm font-bold text-slate-600">
                                                {new Date(r.docdate).toLocaleDateString()}
                                            </td>
                                            <td className="px-4 py-1">
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-slate-800">{r.provider_name}</span>
                                                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{r.poid ? 'DESDE ORDEN DE COMPRA' : 'REMITO DIRECTO'}</span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-1 font-mono text-xs">
                                                {r.oc_number ? (
                                                    <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">{r.oc_number}</span>
                                                ) : (
                                                    <span className="text-slate-300 italic">Sin OC</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-1 font-mono font-bold text-slate-700 text-xs">{r.remitonumber}</td>
                                            <td className="px-4 py-1 font-mono font-bold text-indigo-700 text-xs">{r.internal_number || '-'}</td>
                                            <td className="px-4 py-1 text-center">
                                                <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-amber-50 text-amber-600">
                                                    PENDIENTE FACTURA
                                                </span>
                                            </td>
                                            <td className="px-4 py-1 text-right flex items-center justify-end gap-1.5">
                                                <button 
                                                    onClick={() => handleViewRemito(r.id, 'ManualRemito')}
                                                    className="p-1.5 text-indigo-400 hover:text-indigo-600 transition-colors bg-slate-50 rounded-lg"
                                                    title="Ver Detalle"
                                                >
                                                    <Search size={14} />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(r.id)}
                                                    className="p-1.5 text-slate-300 hover:text-red-500 transition-colors bg-slate-50 rounded-lg"
                                                    title="Eliminar y revertir stock"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )
                            ) : (
                                history.length === 0 ? (
                                    <tr><td colSpan={8} className="p-20 text-center text-slate-300 italic font-medium">No hay historial de ingresos</td></tr>
                                ) : (
                                    [...history].sort((a, b) => {
                                        const valA = a[sort.column];
                                        const valB = b[sort.column];
                                        if (valA < valB) return sort.order === 'ASC' ? -1 : 1;
                                        if (valA > valB) return sort.order === 'ASC' ? 1 : -1;
                                        return 0;
                                    })
                                    .map((h, idx) => (
                                        <tr key={idx} className="hover:bg-slate-50 transition-colors group">
                                            <td className="px-4 py-1 text-sm font-bold text-slate-600">
                                                {new Date(h.docDate).toLocaleDateString()}
                                            </td>
                                            <td className="px-4 py-1">
                                                <div className="flex flex-col">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-bold text-slate-800">{h.provider_name}</span>
                                                        <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded ${h.source === 'ManualRemito' ? 'bg-orange-100 text-orange-600' : 'bg-blue-100 text-blue-600'}`}>
                                                            {h.source === 'ManualRemito' ? 'MANUAL' : 'COMPRA'}
                                                        </span>
                                                    </div>
                                                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider italic line-clamp-1">{h.notes || 'Ingreso de mercadería'}</span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-1 font-mono text-xs">
                                                {h.oc_number ? (
                                                    <span className="font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">{h.oc_number}</span>
                                                ) : (
                                                    <span className="text-slate-300 italic">Sin OC</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-1 font-mono font-bold text-slate-700 text-xs">{h.remitoNumber || '-'}</td>
                                            <td className="px-4 py-1 font-mono font-bold text-indigo-700 text-xs">{h.internalNumber || h.internal_number || '-'}</td>
                                            <td className="px-4 py-1">
                                                <div className="flex flex-col items-center gap-0.5">
                                                    <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${h.status === 'Pending' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>
                                                        {h.status === 'Pending' ? 'PENDIENTE' : 'VINCULADO'}
                                                    </span>
                                                    {h.invoiceNumber && (
                                                        <span className="text-[8px] font-bold text-slate-400">DOC: {h.invoiceNumber}</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-1 text-right flex flex-col gap-0.5 justify-center">
                                                <button 
                                                    onClick={() => handleViewRemito(h.id, h.source)}
                                                    className="text-[10px] font-bold text-orange-600 hover:text-orange-800 uppercase tracking-widest flex items-center gap-1 justify-end transition-colors"
                                                >
                                                    <Search size={12} /> Detalle
                                                </button>
                                                {h.purchaseId && (
                                                    <button 
                                                        onClick={async () => {
                                                            try {
                                                                 const res = await api.get(`/purchases/${h.purchaseId}`);
                                                                 setSelectedPurchase(res.data);
                                                                 setShowPurchaseModal(true);
                                                            } catch (e) { alert('Error al cargar detalle de factura'); }
                                                        }}
                                                        className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 uppercase tracking-widest flex items-center gap-1 justify-end transition-colors"
                                                    >
                                                        <FileText size={12} /> Factura
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile Cards View (Menor a 768px) */}
                <div className="block md:hidden p-2 sm:p-4 space-y-3 bg-slate-50/30">
                    {loading ? (
                        <div className="p-10 text-center text-slate-400 animate-pulse font-bold uppercase tracking-widest text-xs">Cargando datos...</div>
                    ) : activeTab === 'pending' ? (
                        remitos.length === 0 ? (
                            <div className="p-10 text-center text-slate-300 italic font-medium">No hay remitos pendientes</div>
                        ) : (
                            remitos.map(r => (
                                <div key={`pending-${r.id}`} className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden transition-all duration-300 ease-in-out">
                                    <button 
                                        onClick={() => setExpandedCardId(expandedCardId === `pending-${r.id}` ? null : `pending-${r.id}`)}
                                        className="w-full p-4 flex items-center justify-between gap-3 text-left active:bg-slate-50 transition-colors"
                                    >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <span className="text-[11px] font-bold text-slate-400 shrink-0">{new Date(r.docdate).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' })}</span>
                                            <span className="text-sm font-bold text-slate-800 truncate">{r.provider_name}</span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 border border-amber-100/50">
                                                PENDIENTE
                                            </span>
                                            {expandedCardId === `pending-${r.id}` ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                                        </div>
                                    </button>
                                    
                                    <div className={`overflow-hidden transition-all duration-300 ease-in-out ${expandedCardId === `pending-${r.id}` ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
                                        <div className="p-4 pt-0 bg-slate-50/50 border-t border-slate-50 space-y-4">
                                            <div className="grid grid-cols-2 gap-4 pt-4">
                                                <div>
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Nro Remito</span>
                                                    <span className="font-mono font-bold text-slate-700 text-xs">{r.remitonumber}</span>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">OC</span>
                                                    {r.oc_number ? (
                                                        <span className="font-mono font-bold text-blue-600 text-xs">{r.oc_number}</span>
                                                    ) : (
                                                        <span className="font-mono font-bold text-slate-300 text-xs italic">Sin OC</span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-4 pt-2">
                                                <div>
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Origen</span>
                                                    <span className="text-[11px] font-bold text-slate-600 uppercase">{r.poid ? 'Ord. Compra' : 'Directo'}</span>
                                                </div>
                                            </div>
                                            <div className="flex gap-2 pt-2">
                                                <button 
                                                    onClick={() => handleViewRemito(r.id, 'ManualRemito')}
                                                    className="flex-1 flex items-center justify-center gap-2 min-h-[44px] bg-indigo-50 text-indigo-600 rounded-xl text-xs font-bold uppercase tracking-widest active:scale-95 transition-all"
                                                >
                                                    <Search size={14} className="shrink-0" /> <span className="max-[360px]:hidden">Detalle</span>
                                                </button>
                                                <button 
                                                    onClick={() => handleDelete(r.id)}
                                                    className="w-[44px] h-[44px] flex items-center justify-center bg-red-50 text-red-500 rounded-xl active:scale-95 transition-all shrink-0"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )
                    ) : (
                        history.length === 0 ? (
                            <div className="p-10 text-center text-slate-300 italic font-medium">No hay historial</div>
                        ) : (
                            [...history].sort((a, b) => {
                                const valA = a[sort.column];
                                const valB = b[sort.column];
                                if (valA < valB) return sort.order === 'ASC' ? -1 : 1;
                                if (valA > valB) return sort.order === 'ASC' ? 1 : -1;
                                return 0;
                            }).map((h, idx) => (
                                <div key={`history-${idx}`} className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden transition-all duration-300 ease-in-out">
                                    <button 
                                        onClick={() => setExpandedCardId(expandedCardId === `history-${idx}` ? null : `history-${idx}`)}
                                        className="w-full p-4 flex items-center justify-between gap-3 text-left active:bg-slate-50 transition-colors"
                                    >
                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <span className="text-[11px] font-bold text-slate-400 shrink-0">{new Date(h.docDate).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' })}</span>
                                            <span className="text-sm font-bold text-slate-800 truncate">{h.provider_name}</span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border ${h.status === 'Pending' ? 'bg-amber-50 text-amber-600 border-amber-100/50' : 'bg-emerald-50 text-emerald-600 border-emerald-100/50'}`}>
                                                {h.status === 'Pending' ? 'PENDIENTE' : 'VINCULADO'}
                                            </span>
                                            {expandedCardId === `history-${idx}` ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                                        </div>
                                    </button>
                                    
                                    <div className={`overflow-hidden transition-all duration-300 ease-in-out ${expandedCardId === `history-${idx}` ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
                                        <div className="p-4 pt-0 bg-slate-50/50 border-t border-slate-50 space-y-4">
                                            <div className="grid grid-cols-2 gap-4 pt-4">
                                                <div>
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Nro Remito</span>
                                                    <span className="font-mono font-bold text-slate-700 text-xs">{h.remitoNumber || '-'}</span>
                                                </div>
                                                <div>
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Operación</span>
                                                    <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded inline-block ${h.source === 'ManualRemito' ? 'bg-orange-100 text-orange-600' : 'bg-blue-100 text-blue-600'}`}>
                                                        {h.source === 'ManualRemito' ? 'MANUAL' : 'COMPRA'}
                                                    </span>
                                                </div>
                                                {h.invoiceNumber && (
                                                    <div className="col-span-2">
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Doc. Vinculado</span>
                                                        <span className="font-mono font-bold text-slate-600 text-xs bg-white px-2 py-1 rounded border border-slate-100 inline-block">{h.invoiceNumber}</span>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex flex-col sm:flex-row gap-2 pt-2">
                                                <button 
                                                    onClick={() => handleViewRemito(h.id, h.source)}
                                                    className="flex-1 flex items-center justify-center gap-2 min-h-[44px] bg-white border border-orange-200 text-orange-600 rounded-xl text-xs font-bold uppercase tracking-widest active:bg-orange-50 transition-all shadow-sm"
                                                >
                                                    <Search size={14} className="shrink-0" /> <span className="max-[360px]:hidden">Ver Detalle</span>
                                                </button>
                                                {h.purchaseId && (
                                                    <button 
                                                        onClick={async () => {
                                                            try {
                                                                 const res = await api.get(`/purchases/${h.purchaseId}`);
                                                                 setSelectedPurchase(res.data);
                                                                 setShowPurchaseModal(true);
                                                            } catch (e) { alert('Error al cargar detalle de factura'); }
                                                        }}
                                                        className="flex-1 flex items-center justify-center gap-2 min-h-[44px] bg-indigo-600 text-white rounded-xl text-xs font-bold uppercase tracking-widest active:scale-95 transition-all shadow-md shadow-indigo-200"
                                                    >
                                                        <FileText size={14} className="shrink-0" /> <span className="max-[360px]:hidden">Ver Factura</span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )
                    )}
                </div>

                {/* Pagination Footer */}
                {!loading && (activeTab === 'history' && (history.length > 0 || pagination.page > 1)) && (
                    <div className="bg-slate-50 p-4 border-t border-slate-100 flex items-center justify-between">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            Mostrando {history.length} de {pagination.total} registros
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setPagination(p => ({ ...p, page: Math.max(1, p.page - 1) }))}
                                disabled={pagination.page === 1}
                                className="p-2 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-orange-600 disabled:opacity-30 transition-all shadow-sm"
                            >
                                <ChevronLeft size={18} />
                            </button>
                            
                            <div className="flex gap-1">
                                {[...Array(pagination.totalPages)].slice(0, 5).map((_, i) => (
                                    <button
                                        key={i + 1}
                                        onClick={() => setPagination(p => ({ ...p, page: i + 1 }))}
                                        className={`w-10 h-10 rounded-xl font-bold text-xs transition-all ${
                                            pagination.page === i + 1
                                                ? 'bg-orange-600 text-white shadow-lg'
                                                : 'bg-white text-slate-400 hover:bg-slate-50 border border-slate-200'
                                        }`}
                                    >
                                        {i + 1}
                                    </button>
                                ))}
                                {pagination.totalPages > 5 && <span className="p-2 text-slate-400">...</span>}
                            </div>

                            <button
                                onClick={() => setPagination(p => ({ ...p, page: Math.min(pagination.totalPages, p.page + 1) }))}
                                disabled={pagination.page === pagination.totalPages}
                                className="p-2 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-orange-600 disabled:opacity-30 transition-all shadow-sm"
                            >
                                <ChevronRight size={18} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Modal de Detalle de Factura (Copiado de Purchases.tsx para consistencia) */}
            {showPurchaseModal && selectedPurchase && (
                <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="bg-slate-900 p-5 text-white flex justify-between items-center relative overflow-hidden shrink-0">
                            <div className="absolute top-0 right-0 p-4 opacity-10">
                                <CreditCard size={160} />
                            </div>
                            <div className="relative">
                                <h2 className="text-lg font-bold mb-2">Comprobante de Compra</h2>
                                <p className="text-slate-400 font-bold text-sm tracking-widest flex items-center gap-2">
                                    <span className="bg-white/10 px-3 py-1 rounded-lg">{selectedPurchase.doctype} {selectedPurchase.docnumber}</span>
                                    <span>•</span>
                                    <span>{selectedPurchase.provider_name}</span>
                                </p>
                            </div>
                            <button onClick={() => setShowPurchaseModal(false)} className="bg-white/10 hover:bg-white/20 p-4 rounded-2xl transition font-bold text-xs uppercase tracking-widest relative z-10">Cerrar</button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-5">
                            <section className="grid grid-cols-2 md:grid-cols-4 gap-5 border-b border-slate-100 pb-5">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Fecha Emisión</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                                        <Calendar size={16} className="text-indigo-500" />
                                        {new Date(selectedPurchase.docdate).toLocaleDateString()}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Tipo Entrega</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                                        <Package size={16} className="text-indigo-500" />
                                        {selectedPurchase.deliverytype}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Registrado Por</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold capitalize">
                                        <Search size={16} className="text-indigo-500" />
                                        {selectedPurchase.creator_name || 'Sistema'}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Fecha Registro</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                                        <ShoppingCart size={16} className="text-indigo-500" />
                                        {new Date(selectedPurchase.created_at).toLocaleDateString()}
                                    </div>
                                </div>
                            </section>

                            <section className="space-y-4">
                                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <List size={14} className="text-indigo-500" /> Detalle de Ítems
                                </h3>
                                <div className="bg-slate-50/50 rounded-xl p-2 border border-slate-100 overflow-hidden">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="text-[9px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100">
                                                <th className="px-4 py-2">Artículo / Descripción</th>
                                                <th className="px-4 py-2 text-center">Cantidad</th>
                                                <th className="px-4 py-2 text-right">Neto Unit.</th>
                                                <th className="px-4 py-2 text-right">Subtotal</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {selectedPurchase.items?.map((it: any) => (
                                                <tr key={it.id}>
                                                    <td className="px-4 py-2 text-sm font-bold text-slate-700">{it.description}</td>
                                                    <td className="px-4 py-2 text-center text-sm font-bold text-slate-500">{it.quantity}</td>
                                                    <td className="px-4 py-2 text-right text-sm font-bold text-slate-400">${Number(it.unitprice).toLocaleString()}</td>
                                                    <td className="px-4 py-2 text-right text-sm font-bold text-slate-900 font-mono">${Number(it.linetotal).toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Notas</span>
                                        <div className="bg-slate-50 rounded-2xl p-4 text-slate-500 text-sm italic border border-slate-100 min-h-[80px]">
                                            {selectedPurchase.notes || 'Sin observaciones adicionales.'}
                                        </div>
                                    </div>
                                </div>
                                <div className="bg-slate-900 rounded-2xl p-5 text-white flex flex-col justify-center shadow-2xl space-y-4">
                                    <div className="flex justify-between items-center opacity-60">
                                        <span className="text-[10px] font-bold uppercase tracking-widest">Subtotal Neto</span>
                                        <span className="text-lg font-mono">${Number(selectedPurchase.netovalue).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center border-t border-white/20 pt-6 mt-2">
                                        <span className="text-xs font-bold uppercase tracking-widest text-indigo-400">TOTAL FACTURA</span>
                                        <span className="text-4xl font-bold font-mono tracking-tighter">${Number(selectedPurchase.total).toLocaleString()}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Detalle de Remito (Visualización) */}
            {showRemitoDetailModal && selectedRemito && (
                <PrintableRemito
                    remitoId={selectedRemito.id}
                    source={selectedRemito.source}
                    onClose={() => setShowRemitoDetailModal(false)}
                />
            )}

            {showAddModal && (
                <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[100] flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-5xl h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in duration-300">
                        <div className="bg-orange-600 p-5 text-white flex justify-between items-center shrink-0">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-orange-600 rounded-2xl shadow-lg shadow-orange-950/20">
                                    <Truck size={18} />
                                </div>
                                <div className="flex-1">
                                    <h2 className="text-lg font-bold text-white/90">NUEVO REMITO DE RECEPCIÓN</h2>
                                    <p className="text-[10px] text-white/50 font-bold tracking-widest uppercase mt-1 px-1">PASO 2: Ingreso de Mercadería y Control</p>
                                </div>
                            </div>
                            <button onClick={() => setShowAddModal(false)} className="bg-white/10 hover:bg-white/20 p-3 rounded-2xl text-xs font-bold transition-all">CERRAR (ESC)</button>
                        </div>

                        <div className="flex-1 flex flex-col md:flex-row divide-x divide-slate-100 overflow-hidden">
                            <div className="w-80 p-5 space-y-5 bg-slate-50/50 overflow-y-auto shrink-0">
                                <section className="space-y-3">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Proveedor</label>
                                    <select
                                        className="w-full p-2.5 bg-white border-2 border-slate-100 rounded-2xl font-bold text-sm focus:border-orange-500 outline-none transition-all shadow-sm"
                                        value={formData.providerId}
                                        onChange={e => setFormData({ ...formData, providerId: e.target.value })}
                                        required
                                    >
                                        <option value="">Seleccione...</option>
                                        {providers.map(pr => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                                    </select>
                                </section>

                                <section className="space-y-3">
                                    <label className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest ml-1">Vincular a Orden de Compra (OC)</label>
                                    <select
                                        className="w-full p-2.5 bg-indigo-50 border-2 border-indigo-100 rounded-2xl font-bold text-indigo-700 text-sm focus:border-indigo-500 outline-none transition-all shadow-sm disabled:opacity-50"
                                        value=""
                                        onChange={e => handleSelectPO(e.target.value)}
                                        disabled={!formData.providerId || pendingOrders.length === 0}
                                    >
                                        <option value="">{pendingOrders.length > 0 ? 'Seleccione OC para añadir...' : 'No hay OCs pendientes'}</option>
                                        {pendingOrders.filter(oc => !formData.poIds.includes(String(oc.id))).map(oc => <option key={oc.id} value={oc.id}>OC #{oc.ordernumber} ({new Date(oc.docdate).toLocaleDateString()})</option>)}
                                    </select>
                                    {formData.poIds.length > 0 && (
                                        <div className="flex flex-wrap gap-2 mt-2">
                                            {formData.poIds.map(id => {
                                                const order = pendingOrders.find(o => String(o.id) === id);
                                                return order ? (
                                                    <div key={id} className="flex items-center gap-1 bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm">
                                                        <span>OC #{order.ordernumber}</span>
                                                        <button type="button" onClick={() => removePO(id)} className="text-indigo-400 hover:text-indigo-600 ml-1">
                                                            <X size={14} />
                                                        </button>
                                                    </div>
                                                ) : null;
                                            })}
                                        </div>
                                    )}
                                </section>

                                <section className="space-y-3">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Lista de Costos</label>
                                    <select
                                        className="w-full p-2.5 bg-white border-2 border-slate-100 rounded-2xl font-bold text-sm focus:border-orange-500 outline-none transition-all shadow-sm"
                                        value={formData.priceListId}
                                        onChange={e => setFormData({ ...formData, priceListId: e.target.value })}
                                        disabled={!formData.providerId}
                                    >
                                        <option value="">Seleccione Lista...</option>
                                        {priceLists.map(pl => <option key={pl.id} value={pl.id}>{pl.name}</option>)}
                                    </select>
                                    {!formData.providerId && <p className="text-[9px] text-slate-400 italic mt-1 font-bold">Seleccione un proveedor para ver sus listas</p>}
                                </section>
                                <section className="space-y-3">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-3">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2">
                                                Nro Remito <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                className="w-full p-2.5 bg-white border-2 border-slate-100 rounded-2xl font-mono text-sm focus:border-orange-500 outline-none transition-all shadow-sm"
                                                value={formData.remitoNumber}
                                                onChange={e => setFormData({ ...formData, remitoNumber: e.target.value })}
                                                placeholder="EX: 0001-00045123"
                                                required
                                            />
                                        </div>
                                        <div className="space-y-3">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Flete / Gastos $</label>
                                            <div className="relative">
                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                                                <input
                                                    type="number"
                                                    className="w-full pl-8 pr-2.5 py-2.5 bg-white border-2 border-slate-100 rounded-2xl font-bold text-sm text-orange-600 focus:border-orange-500 outline-none transition-all shadow-sm"
                                                    value={formData.totalFreight}
                                                    onChange={e => setFormData({ ...formData, totalFreight: Number(e.target.value) })}
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="space-y-3 mt-4">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Fecha de Documento</label>
                                        <input
                                            type="date"
                                            className="w-full p-2.5 bg-white border-2 border-slate-100 rounded-2xl font-bold text-sm focus:border-orange-500 outline-none transition-all shadow-sm"
                                            value={formData.docDate}
                                            onChange={e => setFormData({ ...formData, docDate: e.target.value })}
                                            required
                                        />
                                    </div>
                                </section>
                            </div>

                            <div className="flex-1 flex flex-col bg-white overflow-hidden">
                                <div className="p-5 bg-slate-100/30 border-b border-slate-100 relative">
                                    <div className="relative group">
                                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-orange-600 transition-colors" size={20} />
                                        <input
                                            placeholder={formData.providerId ? "Buscar artículos para ingresar..." : "Seleccione primero el proveedor"}
                                            className="w-full pl-14 pr-4 py-3 bg-white border-2 border-slate-100 rounded-lg outline-none focus:border-orange-500 font-bold transition-all shadow-sm"
                                            value={itemQuery}
                                            onChange={e => { setItemQuery(e.target.value); searchItems(e.target.value); }}
                                            disabled={!formData.providerId}
                                        />
                                        {showItemResults && itemResults.length > 0 && (
                                            <div className="absolute top-full left-0 right-0 mt-3 bg-white border border-slate-100 rounded-lg shadow-2xl z-50 max-h-96 overflow-y-auto">
                                                {itemResults.map(v => (
                                                    <button key={v.variant_id || v.input_id || Math.random()} onClick={() => addItem(v)} className="w-full px-5 py-3 text-left hover:bg-orange-50 border-b border-slate-50 last:border-0 flex items-center justify-between transition-colors">
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-bold text-slate-800">{v.description}</span>
                                                            <span className="text-[10px] font-bold text-slate-400 font-mono tracking-tighter">{v.barcode || `ID: ${v.variant_id || v.input_id}`}</span>
                                                        </div>
                                                        <Plus size={16} className="text-orange-500" />
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {items.length > 0 ? (
                                    <div className="flex-1 overflow-y-auto p-4">
                                        <table className="w-full border-collapse">
                                            <thead className="sticky top-0 bg-white border-b border-slate-100 text-[10px] uppercase font-bold text-slate-400">
                                                <tr>
                                                    <th className="px-5 py-2 text-left">Artículo / Variante</th>
                                                    <th className="px-5 py-2 w-32 text-center">Cant. a Ingresar</th>
                                                    <th className="px-5 py-2 w-16"></th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-50">
                                                {items.map((it, idx) => (
                                                    <tr key={idx} className="hover:bg-slate-50 transition-colors group">
                                                        <td className="px-5 py-2">
                                                            <div className="flex flex-col">
                                                                <span className="text-xs font-bold text-slate-800">{it.description}</span>
                                                                <span className="text-[9px] font-bold text-slate-400 font-mono uppercase">ID: {it.variantId || it.inputId}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-2">
                                                            <input
                                                                type="number"
                                                                className="w-full p-3 bg-white border border-slate-200 rounded-xl font-bold text-center text-orange-600 shadow-inner"
                                                                value={it.qty}
                                                                onChange={e => updateItem(idx, 'qty', Number(e.target.value))}
                                                                min="1"
                                                            />
                                                        </td>
                                                        <td className="px-5 py-2 text-center">
                                                            <button onClick={() => removeItem(idx)} className="text-slate-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100">
                                                                <Trash2 size={18} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="flex-1 flex flex-col items-center justify-center text-slate-200 gap-4 opacity-50">
                                        <ShoppingCart size={80} strokeWidth={1} />
                                        <p className="font-bold uppercase tracking-[0.3em] text-[10px]">Cargue artículos para ingresar</p>
                                    </div>
                                )}

                                <div className="p-5 bg-slate-900 border-t border-slate-800 flex justify-between items-center shrink-0">
                                    <div className="flex items-center gap-3 text-white/40">
                                        <AlertCircle size={18} />
                                        <p className="text-[10px] font-bold leading-tight">
                                            Al confirmar, el stock se incrementará DE INMEDIATO.<br />
                                            Este comprobante quedará pendiente de vincular a una Factura A, B o C.
                                        </p>
                                    </div>
                                    <button
                                        onClick={handleSubmit}
                                        className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-3 rounded-lg font-bold shadow-2xl shadow-orange-950/40 active:scale-95 transition-all text-sm uppercase tracking-[0.2em]"
                                    >
                                        CONFIRMAR INGRESO FÍSICO
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Éxito Moderno */}
            {successModal.show && (
                <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-5 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
                        <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mb-5 animate-bounce">
                            <CheckCircle2 size={32} className="text-green-600" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-800 mb-4">{successModal.title}</h2>
                        <p className="text-slate-500 font-bold text-sm leading-relaxed mb-4">
                            {successModal.message}
                        </p>
                        {successModal.remitoId && (
                            <button
                                onClick={() => {
                                    setSuccessModal({ ...successModal, show: false });
                                    setShowWMSModal(true);
                                }}
                                className="w-full mb-3 bg-indigo-600 text-white border-2 border-indigo-600 py-3 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-200"
                            >
                                <MapPin size={16} />
                                UBICACIÓN MANUAL
                            </button>
                        )}
                        {successModal.remitoId && (
                            <button
                                onClick={async () => {
                                    setSuccessModal({ ...successModal, show: false });
                                    setAutoLocating(true);
                                    try {
                                        await api.post(`/logistics/remitos/${successModal.remitoId}/auto-locate`);
                                        setShowLabelsModal(true);
                                    } catch (e: any) {
                                        alert(`Error en ubicación automática: ${e.response?.data?.error || e.message}`);
                                    } finally {
                                        setAutoLocating(false);
                                    }
                                }}
                                disabled={autoLocating}
                                className="w-full mb-3 bg-emerald-600 text-white border-2 border-emerald-600 py-3 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-emerald-700 active:scale-95 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-200 disabled:opacity-50"
                            >
                                <MapPin size={16} />
                                {autoLocating ? 'UBICANDO...' : 'UBICACIÓN AUTOMÁTICA'}
                            </button>
                        )}
                        <button
                            onClick={() => setSuccessModal({ ...successModal, show: false })}
                            className="text-slate-400 text-xs font-bold uppercase tracking-widest hover:text-slate-600 transition"
                        >
                            CERRAR
                        </button>
                    </div>
                </div>
            )}

            {/* Modal de Confirmación Moderno */}
            {confirmModal.show && (
                <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-5 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
                        <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center mb-5 animate-pulse">
                            <AlertCircle size={32} className="text-amber-600" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-800 mb-4">{confirmModal.title}</h2>
                        <p className="text-slate-500 font-bold text-sm leading-relaxed mb-10">
                            {confirmModal.message}
                        </p>
                        <div className="grid grid-cols-2 gap-4 w-full">
                            <button
                                onClick={() => setConfirmModal({ ...confirmModal, show: false })}
                                className="bg-slate-100 text-slate-400 py-4 rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-slate-200 transition-all font-mono"
                            >
                                CANCELAR
                            </button>
                            <button
                                onClick={confirmModal.onConfirm}
                                className="bg-amber-600 text-white py-4 rounded-2xl font-bold text-[10px] uppercase tracking-widest hover:bg-amber-700 active:scale-95 transition-all shadow-lg shadow-amber-200 font-mono"
                            >
                                CONFIRMAR
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <LabelsModal
                isOpen={showLabelsModal}
                onClose={() => setShowLabelsModal(false)}
                source="remito"
                sourceId={lastCreatedRemitoId || 0}
                companyName={empresaInfo?.name || 'TalleColor'}
                companyLogoUrl={empresaInfo?.logo_url}
                onSuccess={(total) => {
                    alert(`✅ ¡Impresión enviada exitosamente!\n${total} etiqueta(s) impresa(s).`);
                    setShowLabelsModal(false);
                }}
            />

            <StorageLocationModal
                isOpen={showWMSModal}
                items={wmsItems}
                onClose={() => setShowWMSModal(false)}
                onSuccess={() => {
                    setShowWMSModal(false);
                    setShowLabelsModal(true);
                }}
            />
        </div>
    );
};

export default ManualRemitos;

