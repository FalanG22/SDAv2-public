import { useState, useEffect } from 'react';
import { api, extractRows } from '../services/api';
import { ClipboardList, Plus, Calendar, Search, Package, Trash2, ShoppingCart, Truck, CheckCircle2, AlertCircle, Clock, Edit, Eye, User, FileText, ChevronLeft, ChevronRight, ChevronDown, ChevronUp } from 'lucide-react';

const PurchaseOrders = () => {
    const [orders, setOrders] = useState<any[]>([]);
    const [providers, setProviders] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedPO, setSelectedPO] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [editingId, setEditingId] = useState<number | null>(null);

    // Pagination State
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1
    });

    // New Order State
    const [formData, setFormData] = useState({
        providerId: '',
        orderNumber: '',
        docDate: new Date().toISOString().split('T')[0],
        deliveryDate: '',
        notes: '',
        totalNeto: 0,
        totalIva: 0,
        totalFinal: 0
    });
    const [successModal, setSuccessModal] = useState({ show: false, title: '', message: '' });
    const [confirmModal, setConfirmModal] = useState({ show: false, title: '', message: '', onConfirm: () => { } });

    const [items, setItems] = useState<any[]>([]);
    const [itemQuery, setItemQuery] = useState('');
    const [itemResults, setItemResults] = useState<any[]>([]);
    const [showItemResults, setShowItemResults] = useState(false);
    const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
    const [filters, setFilters] = useState({ search: '', providerId: '', status: '' });

    useEffect(() => {
        fetchData();
        fetchProviders();
    }, [pagination.page]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                page: String(pagination.page),
                limit: String(pagination.limit)
            });
            if (filters.search) params.append('search', filters.search);
            if (filters.providerId) params.append('providerId', filters.providerId);
            if (filters.status) params.append('status', filters.status);
            
            const res = await api.get(`/purchases/purchase-orders?${params.toString()}`);
            setOrders(res.data.data);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
        } catch (e) { console.error(e); }
        finally { setLoading(false); }
    };

    const applyFilters = () => {
        setPagination(prev => ({ ...prev, page: 1 }));
        fetchData();
    };

    const fetchProviders = async () => {
        try {
            const res = await api.get('/providers');
            setProviders(extractRows(res.data));
        } catch (e) { console.error(e); }
    };

    const searchItems = async (q: string) => {
        if (!formData.providerId || q.length < 2) {
            setItemResults([]);
            setShowItemResults(false);
            return;
        }
        try {
            const res = await api.get(`/purchases/search-articles?providerId=${formData.providerId}&q=${encodeURIComponent(q)}`);
            setItemResults(res.data);
            setShowItemResults(true);
        } catch (e) { 
            console.error(e);
            setItemResults([]);
            setShowItemResults(false);
        }
    };

    const addItem = (item: any) => {
        const newItem = {
            variantId: item.variant_id || item.variantid || null,
            input_id: item.input_id || null,
            description: item.description,
            barcode: item.barcode,
            qty: 1,
            unitPrice: Number(item.price) || 0,
            ivaRate: 21,
            lineTotal: 0
        };
        newItem.lineTotal = newItem.unitPrice * newItem.qty;
        setItems([...items, newItem]);
        setItemQuery('');
        setShowItemResults(false);
        calculateTotals([...items, newItem]);
    };

    const updateItem = (index: number, field: string, value: any) => {
        const newItems = [...items];
        newItems[index][field] = value;
        newItems[index].lineTotal = Number(newItems[index].unitPrice) * Number(newItems[index].qty);
        setItems(newItems);
        calculateTotals(newItems);
    };

    const calculateTotals = (currentItems: any[]) => {
        const neto = currentItems.reduce((acc, it) => acc + (Number(it.unitPrice) * Number(it.qty)), 0);
        const iva = currentItems.reduce((acc, it) => acc + (Number(it.unitPrice) * Number(it.qty) * (Number(it.ivaRate) / 100)), 0);
        setFormData(prev => ({
            ...prev,
            totalNeto: neto,
            totalIva: iva,
            totalFinal: neto + iva
        }));
    };

    const fetchNextNumber = async () => {
        try {
            const res = await api.get('/purchases/purchase-orders/next-number');
            setFormData(prev => ({ ...prev, orderNumber: res.data.nextNumber }));
        } catch (e) { console.error(e); }
    };

    useEffect(() => {
        if (showAddModal) fetchNextNumber();
    }, [showAddModal]);

    const handleView = async (id: number) => {
        try {
            const res = await api.get(`/purchases/purchase-orders/${id}`);
            setSelectedPO(res.data);
            setShowDetailModal(true);
        } catch (e) {
            console.error(e);
            alert('Error al cargar detalle de OC');
        }
    };

    const handleEdit = async (id: number) => {
        try {
            const res = await api.get(`/purchases/purchase-orders/${id}`);
            const po = res.data;
            setFormData({
                providerId: String(po.providerid),
                orderNumber: po.ordernumber,
                docDate: po.docdate.split('T')[0],
                deliveryDate: po.delivery_date ? po.delivery_date.split('T')[0] : '',
                notes: po.notes || '',
                totalNeto: Number(po.total_neto),
                totalIva: Number(po.total_iva),
                totalFinal: Number(po.total_final)
            });
            setItems(po.items.map((it: any) => ({
                variantId: it.variantid,
                input_id: it.input_id,
                description: it.description,
                qty: it.quantity,
                unitPrice: it.unit_price,
                ivaRate: it.iva_rate,
                lineTotal: it.linetotal
            })));
            setEditingId(id);
            setShowAddModal(true);
        } catch (e) { console.error(e); alert('Error al cargar OC'); }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.providerId || items.length === 0) {
            alert('Complete todos los campos obligatorios y cargue items.');
            return;
        }

        try {
            if (editingId) {
                await api.put(`/purchases/purchase-orders/${editingId}`, { ...formData, items });
                setSuccessModal({ show: true, title: '¡ORDEN ACTUALIZADA!', message: 'La orden de compra se actualizó correctamente.' });
            } else {
                await api.post('/purchases/purchase-orders', { ...formData, items });
                setSuccessModal({ show: true, title: '¡ORDEN GENERADA!', message: 'La orden de compra se registró correctamente y ya está disponible para su recepción.' });
            }
            setShowAddModal(false);
            resetForm();
            fetchData();
        } catch (e: any) {
            console.error(e);
            alert(`Error al registrar orden: ${e.response?.data?.error || 'Error desconocido'}`);
        }
    };

    const handleDelete = async (id: number) => {
        setConfirmModal({
            show: true,
            title: '¿ELIMINAR ORDEN?',
            message: '¿Está seguro de eliminar esta Orden de Compra? Esta acción no se puede deshacer.',
            onConfirm: async () => {
                try {
                    await api.delete(`/purchases/purchase-orders/${id}`);
                    setConfirmModal(prev => ({ ...prev, show: false }));
                    fetchData(); // Changed from fetchOrders to fetchData to match existing function
                } catch (e: any) {
                    alert(e.response?.data?.error || 'Error al eliminar');
                }
            }
        });
    };

    const resetForm = () => {
        setFormData({
            providerId: '', orderNumber: 'AUTO', docDate: new Date().toISOString().split('T')[0],
            deliveryDate: '', notes: '', totalNeto: 0, totalIva: 0, totalFinal: 0
        });
        setItems([]);
        setEditingId(null);
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Pending': return 'bg-amber-50 text-amber-600 border-amber-100';
            case 'PartiallyReceived': return 'bg-blue-50 text-blue-600 border-blue-100';
            case 'Received': return 'bg-emerald-50 text-emerald-600 border-emerald-100';
            case 'Cancelled': return 'bg-slate-50 text-slate-400 border-slate-100';
            default: return 'bg-slate-50 text-slate-600';
        }
    };

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'Pending': return 'PENDIENTE';
            case 'PartiallyReceived': return 'PARCIAL';
            case 'Received': return 'RECIBIDO';
            case 'Invoiced': return 'FACTURADO';
            case 'Cancelled': return 'ANULADO';
            default: return status;
        }
    };

    return (
        <div className="space-y-4 md:space-y-5 animate-in fade-in duration-500 overflow-x-hidden box-border max-w-full px-2 md:px-0">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <ClipboardList size={20} className="text-indigo-600 shrink-0" /> Órdenes de Compra (OC)
                    </h1>
                    <p className="text-gray-400 text-sm font-medium mt-1">Planificación y compromiso de compra con proveedores</p>
                </div>
                {/* Mobile FAB or standard button */}
                <button
                    onClick={() => { resetForm(); setShowAddModal(true); }}
                    className="fixed md:static bottom-6 right-6 md:bottom-auto md:right-auto z-50 md:z-auto flex items-center justify-center gap-2 bg-indigo-600 text-white px-4 md:px-4 py-3 md:py-2 rounded-full md:rounded-xl font-bold shadow-2xl shadow-indigo-600/50 hover:bg-indigo-700 transition-all active:scale-95"
                >
                    <Plus size={20} className="md:w-5 md:h-5 shrink-0" /> 
                    <span className="hidden md:inline">NUEVA ORDEN</span>
                </button>
            </header>

            {/* Filtros */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-5 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Buscar orden</label>
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                        <input 
                            type="text" 
                            className="w-full pl-9 p-2.5 border border-slate-200 rounded-xl text-sm font-medium" 
                            placeholder="Nro orden..."
                            value={filters.search}
                            onChange={e => setFilters({...filters, search: e.target.value})}
                            onKeyDown={e => e.key === 'Enter' && applyFilters()}
                        />
                    </div>
                </div>
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Proveedor</label>
                    <select 
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                        value={filters.providerId}
                        onChange={e => setFilters({...filters, providerId: e.target.value})}
                    >
                        <option value="">Todos</option>
                        {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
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
                        <option value="Pending">Pendiente</option>
                        <option value="Partial">Parcial</option>
                        <option value="Completed">Completo</option>
                        <option value="Cancelled">Cancelado</option>
                    </select>
                </div>
                <div className="flex items-end">
                    <button onClick={applyFilters} className="w-full bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-indigo-700 transition-all">Filtrar</button>
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden">
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            <th className="px-4 py-3">Fecha</th>
                            <th className="px-4 py-3">Nro Orden</th>
                            <th className="px-4 py-3">Remito Asoc.</th>
                            <th className="px-4 py-3">SC Origen</th>
                            <th className="px-4 py-3">Proveedor</th>
                            <th className="px-4 py-3 text-center">Estado</th>
                            <th className="px-4 py-3 text-center">Entrega Est.</th>
                            <th className="px-4 py-3 text-right">Total</th>
                            <th className="px-4 py-3 text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {loading ? (
                            <tr><td colSpan={9} className="px-6 py-20 text-center text-slate-400 animate-pulse font-bold">Cargando órdenes...</td></tr>
                        ) : orders.length === 0 ? (
                            <tr><td colSpan={9} className="px-6 py-20 text-center text-slate-300 italic">No hay órdenes de compra registradas</td></tr>
                        ) : (
                            orders.map(o => (
                                <tr key={o.id} className="hover:bg-indigo-50/20 transition-colors group">
                                    <td className="px-4 py-2 text-sm font-bold text-slate-600">{new Date(o.docdate).toLocaleDateString()}</td>
                                    <td className="px-4 py-2 font-mono font-bold text-slate-800 uppercase text-xs">{o.ordernumber}</td>
                                    <td className="px-4 py-2 text-xs font-bold text-slate-600">
                                        {o.remito_numbers ? (
                                            <span className="text-emerald-600 bg-emerald-50 px-2 py-1 rounded font-mono">{o.remito_numbers}</span>
                                        ) : (
                                            <span className="text-amber-500 italic text-[10px]">Pendiente</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-2">
                                        {o.quote_solicitud_nro ? (
                                            <span className="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold">#{o.quote_solicitud_nro}</span>
                                        ) : (
                                            <span className="text-slate-300 text-[10px]">-</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-2 font-bold text-slate-700 text-sm">{o.provider_name}</td>
                                    <td className="px-4 py-2 text-center">
                                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(o.status)}`}>
                                            {getStatusLabel(o.status)}
                                        </span>
                                    </td>
                                    <td className="px-4 py-2 text-center font-bold text-slate-400 text-[10px]">
                                        {o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : '-'}
                                    </td>
                                    <td className="px-4 py-2 text-right font-bold text-slate-900 font-mono text-sm">${Number(o.total_final).toLocaleString()}</td>
                                    <td className="px-4 py-2 text-right">
                                        <div className="flex justify-end gap-1.5">
                                            <button 
                                                onClick={() => handleView(o.id)}
                                                className="p-1.5 text-slate-400 hover:text-indigo-600 transition-colors bg-slate-50 rounded-lg"
                                                title="Ver Detalle"
                                            >
                                                <Eye size={14} />
                                            </button>
                                            {o.status === 'Pending' && Number(o.total_received || 0) === 0 && (
                                                <>
                                                    <button 
                                                        onClick={() => handleEdit(o.id)}
                                                        className="p-1.5 text-slate-400 hover:text-indigo-600 transition-colors bg-slate-50 rounded-lg"
                                                        title="Editar"
                                                    >
                                                        <Edit size={14} />
                                                    </button>
                                                    <button 
                                                        onClick={() => handleDelete(o.id)}
                                                        className="p-1.5 text-slate-400 hover:text-red-600 transition-colors bg-slate-50 rounded-lg"
                                                        title="Eliminar"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
                </div>

                {/* Mobile Cards View (Menor a 768px) */}
                <div className="block md:hidden p-2 sm:p-4 space-y-3 bg-slate-50/30">
                    {loading ? (
<div className="p-5 text-center text-slate-400 animate-pulse font-bold uppercase tracking-widest text-xs">Cargando órdenes...</div>
                    ) : orders.length === 0 ? (
                        <div className="p-5 text-center text-slate-300 italic font-medium">No hay órdenes de compra registradas</div>
                    ) : (
                        orders.map(o => (
                            <div key={`order-${o.id}`} className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden transition-all duration-300 ease-in-out box-border">
                                <button 
                                    onClick={() => setExpandedCardId(expandedCardId === `order-${o.id}` ? null : `order-${o.id}`)}
                                    className="w-full p-4 flex items-center justify-between gap-3 text-left active:bg-slate-50 transition-colors"
                                >
                                    <div className="flex flex-col min-w-0 flex-1">
                                        <div className="flex items-center justify-between mb-1 gap-2">
                                            <span className="font-mono font-bold text-slate-800 uppercase text-[10px] shrink-0">{o.ordernumber}</span>
                                            <span className={`shrink-0 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border ${getStatusColor(o.status)}`}>
                                                {getStatusLabel(o.status)}
                                            </span>
                                        </div>
                                        <span className="text-[clamp(1rem,4vw,1.2rem)] font-bold text-slate-800 truncate" title={o.provider_name}>
                                            {o.provider_name}
                                        </span>
                                    </div>
                                    <div className="shrink-0 flex items-center justify-center">
                                        {expandedCardId === `order-${o.id}` ? <ChevronUp size={20} className="text-indigo-400" /> : <ChevronDown size={20} className="text-slate-400" />}
                                    </div>
                                </button>
                                
                                <div className={`overflow-hidden transition-all duration-300 ease-in-out ${expandedCardId === `order-${o.id}` ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
                                    <div className="p-4 pt-0 bg-slate-50/50 border-t border-slate-50 space-y-4">
                                        {/* 2-Column Grid */}
                                        <div className="grid grid-cols-2 gap-4 pt-4">
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Fecha Emisión</span>
                                                <span className="font-bold text-slate-700 text-xs">{new Date(o.docdate).toLocaleDateString()}</span>
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Entrega Estimada</span>
                                                <span className="font-bold text-slate-600 text-xs">{o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : 'Sin fecha'}</span>
                                            </div>
                                            <div className="col-span-2 mt-1">
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Total Final</span>
                                                <span className="font-mono font-bold text-lg text-indigo-700 bg-indigo-50 px-3 py-1 rounded-lg inline-block border border-indigo-100">
                                                    ${Number(o.total_final).toLocaleString()}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex gap-2 pt-2">
                                            <button 
                                                onClick={() => handleView(o.id)}
                                                className="flex-1 flex items-center justify-center gap-2 min-h-[44px] bg-white border border-indigo-200 text-indigo-600 rounded-xl text-xs font-bold uppercase tracking-widest active:bg-indigo-50 transition-all shadow-sm shrink-0"
                                            >
                                                <Eye size={16} className="shrink-0" /> <span className="max-[360px]:hidden">Ver Detalle</span>
                                            </button>
                                            
                                            {o.status === 'Pending' && Number(o.total_received || 0) === 0 && (
                                                <>
                                                    <button 
                                                        onClick={() => handleEdit(o.id)}
                                                        className="flex items-center justify-center w-[44px] h-[44px] bg-white border border-slate-200 text-slate-500 rounded-xl hover:text-indigo-600 active:bg-slate-50 transition-all shadow-sm shrink-0"
                                                    >
                                                        <Edit size={16} className="shrink-0" />
                                                    </button>
                                                    <button 
                                                        onClick={() => handleDelete(o.id)}
                                                        className="flex items-center justify-center w-[44px] h-[44px] bg-red-50 border border-red-100 text-red-500 rounded-xl hover:text-red-600 active:bg-red-100 transition-all shadow-sm shrink-0"
                                                    >
                                                        <Trash2 size={16} className="shrink-0" />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Pagination Footer */}
                {!loading && (orders.length > 0 || pagination.page > 1) && (
                    <div className="bg-slate-50 p-5 border-t border-slate-100 flex items-center justify-between">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            Mostrando {orders.length} de {pagination.total} registros
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setPagination(p => ({ ...p, page: Math.max(1, p.page - 1) }))}
                                disabled={pagination.page === 1}
                                className="p-2 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-400 transition-all shadow-sm"
                            >
                                <ChevronLeft size={18} />
                            </button>
                            
                            <div className="flex gap-1">
                                {[...Array(pagination.totalPages)].map((_, i) => (
                                    <button
                                        key={i + 1}
                                        onClick={() => setPagination(p => ({ ...p, page: i + 1 }))}
                                        className={`w-10 h-10 rounded-xl font-bold text-xs transition-all ${
                                            pagination.page === i + 1
                                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100'
                                                : 'bg-white text-slate-400 hover:bg-slate-50 border border-slate-200'
                                        }`}
                                    >
                                        {i + 1}
                                    </button>
                                ))}
                            </div>

                            <button
                                onClick={() => setPagination(p => ({ ...p, page: Math.min(pagination.totalPages, p.page + 1) }))}
                                disabled={pagination.page === pagination.totalPages}
                                className="p-2 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-400 transition-all shadow-sm"
                            >
                                <ChevronRight size={18} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {showAddModal && (
                <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[100] flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-6xl h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in duration-300">
<div className="bg-indigo-950 p-5 text-white flex justify-between items-center">
                            <div className="flex items-center gap-4">
                                <div className="p-2 bg-indigo-600 rounded-xl shadow-lg">
                                    <ShoppingCart size={20} />
                                </div>
                                <div>
                                    <h2 className="text-base font-bold">{editingId ? 'Editar' : 'Nueva'} Orden de Compra</h2>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{editingId ? 'Modificando presupuesto existente' : 'Documento de compromiso y reserva de mercadería'}</p>
                                </div>
                            </div>
                            <button onClick={() => setShowAddModal(false)} className="bg-white/10 hover:bg-white/20 p-2 rounded-xl transition font-bold text-xs uppercase">Cerrar</button>
                        </div>

                        <div className="flex-1 flex flex-col md:flex-row divide-x divide-slate-100 overflow-hidden">
                            <div className="w-80 p-5 space-y-4 bg-slate-50/50 overflow-y-auto shrink-0">
                                <section className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Proveedor</label>
                                    <select
className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-indigo-500 outline-none font-bold text-sm shadow-sm"
                                        value={formData.providerId}
                                        onChange={e => setFormData({ ...formData, providerId: e.target.value })}
                                    >
                                        <option value="">Seleccione...</option>
                                        {providers.map(pr => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                                    </select>
                                </section>

                                <section className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Nro de Orden</label>
                                        <span className="text-[8px] font-bold bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded">AUTO-NUMÉRICO</span>
                                    </div>
                                    <input
                                        className="w-full p-3 bg-slate-100 border-2 border-slate-100 rounded-xl font-mono text-sm text-slate-500 cursor-not-allowed outline-none"
                                        placeholder="OC-000001"
                                        value={formData.orderNumber}
                                        readOnly
                                    />
                                </section>

                                <div className="grid grid-cols-2 gap-4">
                                    <section className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Fecha Emisión</label>
                                        <input
                                            type="date"
                                            className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl font-bold text-xs"
                                            value={formData.docDate}
                                            onChange={e => setFormData({ ...formData, docDate: e.target.value })}
                                        />
                                    </section>
                                    <section className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">F. Entrega Est.</label>
                                        <input
                                            type="date"
                                            className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl font-bold text-xs"
                                            value={formData.deliveryDate}
                                            onChange={e => setFormData({ ...formData, deliveryDate: e.target.value })}
                                        />
                                    </section>
                                </div>

                                <section className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Notas / Observaciones</label>
                                    <textarea
                                        className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm focus:border-indigo-500 outline-none h-32 resize-none"
                                        value={formData.notes}
                                        onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                    />
                                </section>
                            </div>

                            <div className="flex-1 flex flex-col bg-white overflow-hidden">
<div className="p-5 border-b border-slate-100 bg-slate-50 relative">
                                    <div className="relative group">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                        <input
                                            placeholder={formData.providerId ? "Buscar artículos para pedir..." : "⚠️ Seleccione un proveedor primero"}
                                            className="w-full pl-10 pr-3 py-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-indigo-500 font-bold transition-all shadow-sm"
                                            value={itemQuery}
                                            onChange={e => { setItemQuery(e.target.value); searchItems(e.target.value); }}
                                            disabled={!formData.providerId}
                                        />
                                        {showItemResults && itemResults.length > 0 && (
                                            <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-slate-100 max-h-80 overflow-y-auto z-50">
                                                {itemResults.map(v => (
                                                    <button key={v.variant_id || v.variantid || v.input_id || Math.random()} onClick={() => addItem(v)} className="w-full p-3 flex items-center justify-between hover:bg-indigo-50 text-left border-b last:border-0 border-slate-50">
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-bold text-slate-800">{v.description}</span>
                                                            <span className="text-[10px] font-bold text-slate-400 font-mono tracking-tighter uppercase">{v.barcode} | {v.origin}</span>
                                                        </div>
                                                        <span className="text-xs font-bold text-indigo-600">PEDIR</span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="flex-1 overflow-y-auto">
                                    <table className="w-full border-collapse">
                                        <thead className="sticky top-0 bg-white shadow-sm z-10">
                                            <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100">
<th className="p-3 text-left">Artículo / Variante</th>
                                                <th className="p-3 w-24">Cant.</th>
                                                <th className="p-3 w-32">P. Unitario</th>
                                                <th className="p-3 text-right">Subtotal</th>
                                                <th className="p-3 w-12"></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {items.map((item, idx) => (
                                                <tr key={idx} className="hover:bg-slate-50/50">
<td className="p-3">
                                                        <div className="flex flex-col">
                                                            <span className="text-xs font-bold text-slate-800">{item.description}</span>
                                                            <span className="text-[10px] font-bold text-slate-400 font-mono">{item.barcode}</span>
                                                        </div>
                                                    </td>
                                                    <td className="p-3">
                                                        <input
                                                            type="number" className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-center"
                                                            value={item.qty} onChange={e => updateItem(idx, 'qty', e.target.value)}
                                                        />
                                                    </td>
                                                    <td className="p-3">
                                                        <input
                                                            type="number" className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-center"
                                                            value={item.unitPrice} onChange={e => updateItem(idx, 'unitPrice', e.target.value)}
                                                        />
                                                    </td>
                                                    <td className="p-3 text-right font-mono text-sm font-bold text-slate-900">${(item.unitPrice * item.qty).toLocaleString()}</td>
                                                    <td className="p-3 text-center">
                                                        <button onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-slate-300 hover:text-red-500 transition"><Trash2 size={16} /></button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

<div className="bg-slate-50 p-5 border-t border-slate-200 flex justify-between items-center shrink-0">
                            <div className="flex gap-5 items-center text-slate-400">
                                <div className="flex items-center gap-2">
                                    <Clock size={16} className="text-amber-500" />
                                    <div className="flex-1">
                                        <h2 className="text-lg font-bold text-white/90">NUEVA ORDEN DE COMPRA</h2>
                                        <p className="text-[10px] text-white/50 font-bold tracking-widest uppercase mt-1 px-1">PASO 1: Planificación y Compromiso</p>
                                    </div>
                                </div>
                            </div>
<div className="flex items-center gap-5">
                                <div className="text-right mr-4">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Total Estimado (Neto)</span>
                                    <span className="text-lg font-bold font-mono tracking-tighter text-indigo-900">${formData.totalNeto.toLocaleString()}</span>
                                </div>
                                <button
                                    onClick={handleSubmit}
                                    className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold shadow-2xl hover:bg-indigo-700 active:scale-95 transition-all uppercase tracking-widest text-sm"
                                >
                                    {editingId ? 'Actualizar' : 'Confirmar'} Orden de Compra
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Éxito Moderno */}
            {successModal.show && (
                <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
<div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-5 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
                        <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mb-5 animate-bounce">
                            <CheckCircle2 size={32} className="text-indigo-600" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-800 mb-4">{successModal.title}</h2>
<p className="text-slate-500 font-bold text-sm leading-relaxed mb-5">
                            {successModal.message}
                        </p>
                        <button
                            onClick={() => setSuccessModal({ ...successModal, show: false })}
                            className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-slate-800 active:scale-95 transition-all shadow-xl"
                        >
                            ENTENDIDO
                        </button>
                    </div>
                </div>
            )}

            {/* Modal de Confirmación Moderno */}
            {confirmModal.show && (
                <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
<div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-5 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
                        <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mb-5 animate-pulse">
                            <AlertCircle size={32} className="text-amber-600" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-800 mb-4">{confirmModal.title}</h2>
<p className="text-slate-500 font-bold text-sm leading-relaxed mb-5">
                            {confirmModal.message}
                        </p>
                        <div className="grid grid-cols-2 gap-4 w-full">
                            <button
                                onClick={() => setConfirmModal({ ...confirmModal, show: false })}
className="bg-slate-100 text-slate-400 py-3 rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-slate-200 transition-all font-mono"
                                                            >
                                                                CANCELAR
                                                            </button>
                                                            <button
                                                                onClick={confirmModal.onConfirm}
                                                                className="bg-amber-600 text-white py-3 rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-amber-700 active:scale-95 transition-all shadow-lg shadow-amber-200 font-mono"
                            >
                                CONFIRMAR
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Modal de Detalle Moderno */}
            {showDetailModal && selectedPO && (
                <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-300">
<div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="bg-indigo-600 p-5 text-white flex justify-between items-center relative overflow-hidden shrink-0">
                            <div className="absolute top-0 right-0 p-4 opacity-10">
                                <FileText size={80} />
                            </div>
                            <div className="relative">
                                <h2 className="text-lg font-bold mb-2">Orden de Compra</h2>
                                <p className="text-indigo-100 font-bold text-sm tracking-widest flex items-center gap-2">
                                    <span className="bg-white/20 px-3 py-1 rounded-lg">{selectedPO.ordernumber}</span>
                                    <span>•</span>
                                    <span>{selectedPO.provider_name}</span>
                                    {selectedPO.quote_solicitud_nro && (
                                        <>
                                            <span>•</span>
                                            <span className="bg-indigo-400/30 px-2 py-1 rounded">SC: #{selectedPO.quote_solicitud_nro}</span>
                                        </>
                                    )}
                                </p>
                            </div>
<button onClick={() => setShowDetailModal(false)} className="bg-white/20 hover:bg-white/30 p-3 rounded-xl transition font-bold text-xs uppercase tracking-widest relative z-10">Cerrar</button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-4">
                            <section className="grid grid-cols-2 md:grid-cols-4 gap-5">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Fecha Emisión</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                                        <Calendar size={16} className="text-indigo-500" />
                                        {new Date(selectedPO.docdate).toLocaleDateString()}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Entrega Estimada</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                                        <Truck size={16} className="text-indigo-500" />
                                        {selectedPO.delivery_date ? new Date(selectedPO.delivery_date).toLocaleDateString() : 'Sin Fecha'}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Generado Por</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold capitalize">
                                        <User size={16} className="text-indigo-500" />
                                        {selectedPO.creator_name || 'Sistema'}
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Hora Creación</span>
                                    <div className="flex items-center gap-2 text-slate-700 font-bold">
                                        <Clock size={16} className="text-indigo-500" />
                                        {new Date(selectedPO.created_at).toLocaleTimeString()}
                                    </div>
                                </div>
                            </section>

                            <section className="bg-slate-50/50 rounded-xl p-2 border border-slate-100 overflow-hidden">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="text-[9px] font-bold text-slate-400 uppercase tracking-widest border-b border-indigo-50">
<th className="p-3">Artículo / Descripción</th>
                                            <th className="p-3 text-center">Cantidad</th>
                                            <th className="p-3 text-right">Unitario</th>
                                            <th className="p-3 text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-indigo-50/30">
                                        {selectedPO.items?.map((it: any) => (
                                            <tr key={it.id}>
<td className="p-3 text-sm font-bold text-slate-700">{it.description}</td>
                                                <td className="p-3 text-center text-sm font-bold text-slate-500">{it.quantity}</td>
                                                <td className="p-3 text-right text-sm font-bold text-slate-400">${Number(it.unit_price).toLocaleString()}</td>
                                                <td className="p-3 text-right text-sm font-bold text-indigo-900 font-mono">${Number(it.linetotal).toLocaleString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </section>

<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Notas</span>
                                    <div className="bg-slate-50 rounded-xl p-4 text-slate-500 text-sm italic border border-slate-100 min-h-[100px]">
                                        {selectedPO.notes || 'Sin observaciones adicionales.'}
                                    </div>
                                </div>
<div className="bg-indigo-900 rounded-xl p-5 text-white flex flex-col justify-center shadow-2xl shadow-indigo-200">
                                    <div className="flex justify-between items-center mb-4 pb-4 border-b border-white/10 opacity-60">
                                        <span className="text-xs font-bold uppercase tracking-widest">Subtotal Neto</span>
                                        <span className="text-base font-mono">${Number(selectedPO.total_neto).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-bold uppercase tracking-widest">TOTAL FINAL</span>
                                        <span className="text-2xl font-bold font-mono tracking-tighter">${Number(selectedPO.total_final).toLocaleString()}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PurchaseOrders;

