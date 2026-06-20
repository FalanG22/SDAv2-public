import { useState, useEffect } from 'react';
import { api, extractRows } from '../services/api';
import ThermalLabelModal from './ThermalLabelModal';
import { Truck, Plus, Calendar, DollarSign, Trash2, Search, Package, List, CheckCircle2, AlertCircle, ShoppingCart, CreditCard, Clock, MoreVertical, X, ChevronDown } from 'lucide-react';
import PrintableRemito from './PrintableRemito';
import NotaCompraModal from './NotaCompraModal';
import BulkPaymentModal from './BulkPaymentModal';
import NewPurchaseModal from './NewPurchaseModal';

// Mapa de colores por tipo de comprobante
const COMPROBANTE_COLORS: any = {
    'P0': 'border-indigo-500',
    'P1': 'border-blue-500',
    'P2': 'border-orange-500',
    'P3': 'border-amber-500',
    'NC': 'border-red-500',
    'ND': 'border-red-600',
};

const PurchaseCard = ({ p, onDetail, onPay }: { p: any, onDetail: () => void, onPay: () => void }) => {
    const [expanded, setExpanded] = useState(false);
    const total = Number(p.total);
    const pagado = Number(p.total_pagado || 0);
    const debe = total - pagado;
    const isNC = p.doctype?.includes('Nota de Crédito');
    const borderColor = COMPROBANTE_COLORS[p.tipo_corto || 'P3'] || 'border-slate-300';

    return (
        <div className={`bg-white rounded-lg shadow-sm border-l-4 ${borderColor} overflow-hidden mb-3`}>
            <div onClick={() => setExpanded(!expanded)} className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-50">
                <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-400">{new Date(p.docdate).toLocaleDateString()}</span>
                    <span className="bg-slate-100 text-slate-800 text-[10px] font-bold px-2 py-1 rounded-full uppercase">{p.doctype}</span>
                    <span className="text-sm font-bold text-slate-700">{p.provider_name}</span>
                </div>
                <div className="flex items-center gap-4">
                    <span className={`text-lg font-bold ${isNC ? 'text-red-600' : 'text-slate-900'}`}>
                        {isNC ? '-' : ''}${Math.abs(total).toLocaleString()}
                    </span>
                    <ChevronDown size={18} className={`text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </div>
            </div>
            {expanded && (
                <div className="p-4 border-t border-slate-100 bg-slate-50/50 grid grid-cols-2 gap-4 text-xs">
                    <div>
                        <p className="text-slate-400 font-bold uppercase">Nro Documento</p>
                        <p className="font-mono font-bold text-slate-700">{p.docnumber}</p>
                    </div>
                    <div>
                        <p className="text-slate-400 font-bold uppercase">Estado Pago</p>
                        <span className={`px-2 py-0.5 rounded font-bold flex items-center justify-center gap-1 w-fit ${debe > 0.01 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                            {debe > 0.01 ? `Debe $${debe.toLocaleString()}` : <><CheckCircle2 size={14} /> Pagado</>}
                        </span>
                    </div>
                    <div className="col-span-2 flex justify-end gap-2 mt-2">
                        <button onClick={onDetail} className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase">Detalle</button>
                    </div>
                </div>
            )}
        </div>
    );
};

const Purchases = () => {
    const [purchases, setPurchases] = useState<any[]>([]);
    const [providers, setProviders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showDetailModal, setShowDetailModal] = useState(false);
    const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
    const [showNoteModal, setShowNoteModal] = useState<{show: boolean, purchase: any, type: 'NC' | 'ND' | ''}>({show: false, purchase: null, type: ''});
    const [showPaymentModal, setShowPaymentModal] = useState<{show: boolean, purchase: any}>({show: false, purchase: null});
    const [showBulkPaymentModal, setShowBulkPaymentModal] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [cajas, setCajas] = useState<any[]>([]);
    const [paymentForm, setPaymentForm] = useState({ cajaId: '', amount: '', paymentMethod: 'EFECTIVO', notes: '' });
    const [showThermalLabels, setShowThermalLabels] = useState<{isOpen: boolean, items: any[]}>({isOpen: false, items: []});
    const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
    const [filters, setFilters] = useState({ search: '', providerId: '', status: '' });

    useEffect(() => {
        fetchData();
        fetchCajas();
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
            
            const res = await api.get(`/purchases?${params.toString()}`);
            setPurchases(res.data.data || []);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
        } catch (e) { console.error(e); } finally { setLoading(false); }
    };

    const applyFilters = () => {
        setPagination(prev => ({ ...prev, page: 1 }));
        fetchData();
    };

    const fetchCajas = async () => {
        try {
            const res = await api.get('/movimientos/cajas');
            setCajas(res.data);
            if (res.data.length > 0) setPaymentForm(prev => ({ ...prev, cajaId: String(res.data[0].id) }));
        } catch (e) {}
    };

    const fetchProviders = async () => {
        try {
            const res = await api.get('/providers');
            setProviders(extractRows(res.data));
        } catch (e) { console.error(e); }
    };

    const handleView = async (id: number) => {
        try {
            const res = await api.get(`/purchases/${id}`);
            setSelectedPurchase(res.data);
            setShowDetailModal(true);
        } catch (e) { alert('Error al cargar detalle'); }
    };

    const handlePay = async (purchase: any) => {
        try {
            const cleanedPaymentForm = {
                ...paymentForm,
                amount: paymentForm.amount.replace(/[^0-9]/g, '')
            };
            await api.post(`/purchases/${purchase.id}/pay`, cleanedPaymentForm);
            setShowPaymentModal({ show: false, purchase: null });
            setPaymentForm({ cajaId: paymentForm.cajaId, amount: '', paymentMethod: 'EFECTIVO', notes: '' });
            fetchData();
        } catch (e: any) { alert(e.response?.data?.error || 'Error al procesar pago'); }
    };

    const handleDeletePurchase = async (purchase: any) => {
        if (!confirm(`¿Está seguro de eliminar la factura ${purchase.docnumber}? Esta acción no se puede deshacer.`)) {
            return;
        }
        try {
            await api.delete(`/purchases/${purchase.id}`);
            alert('Factura eliminada correctamente');
            setShowDetailModal(false);
            fetchData();
        } catch (e: any) { 
            alert(e.response?.data?.error || e.response?.data?.details?.remito ? 'La factura tiene comprobantes vinculados y no puede eliminarse' : 'Error al eliminar factura');
        }
    };

    return (
        <div className="space-y-4 md:space-y-5 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <CreditCard size={20} className="text-emerald-600" /> Facturas de Compra (P3)
                    </h1>
                    <p className="text-gray-400 text-sm font-medium mt-1">Gestión de facturas y pagos a proveedores</p>
                </div>
                <div className="flex gap-2">
                    <button 
                        onClick={() => setShowAddModal(true)} 
                        className="bg-emerald-600 text-white px-4 py-2 rounded-xl font-bold shadow-lg shadow-emerald-100 hover:bg-emerald-700 transition-all flex items-center gap-2"
                    >
                        <Plus size={16} /> NUEVA COMPRA
                    </button>
                </div>
            </header>

            {/* Filtros */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-5 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Buscar documento</label>
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                        <input 
                            type="text" 
                            className="w-full pl-9 p-2.5 border border-slate-200 rounded-xl text-sm font-medium" 
                            placeholder="Nro documento..."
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
                        <option value="paid">Pagado</option>
                        <option value="unpaid">Pendiente</option>
                    </select>
                </div>
                <div className="flex items-end">
                    <button onClick={applyFilters} className="w-full bg-emerald-600 text-white px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-emerald-700 transition-all">Filtrar</button>
                </div>
            </div>

            <div className="space-y-1">
                {purchases.map(p => (
                    <PurchaseCard 
                        key={p.id} 
                        p={p} 
                        onDetail={() => handleView(p.id)} 
                        onPay={() => setShowPaymentModal({ show: true, purchase: p })} 
                    />
                ))}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between p-4 bg-white border-t">
                <button disabled={pagination.page === 1} onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))} className="px-4 py-2 bg-gray-200 rounded disabled:opacity-50">Anterior</button>
                <span className="text-sm font-bold">Página {pagination.page} de {pagination.totalPages}</span>
                <button disabled={pagination.page >= pagination.totalPages} onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))} className="px-4 py-2 bg-gray-200 rounded disabled:opacity-50">Siguiente</button>
            </div>

            {/* Modals */}
            {showAddModal && <NewPurchaseModal onClose={() => setShowAddModal(false)} onSuccess={() => { setShowAddModal(false); fetchData(); }} providers={providers} />}
            {showBulkPaymentModal && <BulkPaymentModal onClose={() => setShowBulkPaymentModal(false)} onSuccess={() => { setShowBulkPaymentModal(false); fetchData(); }} />}
            {showNoteModal.show && showNoteModal.type && <NotaCompraModal purchase={showNoteModal.purchase} type={showNoteModal.type} onClose={() => setShowNoteModal({ show: false, purchase: null, type: '' })} onSuccess={() => { setShowNoteModal({ show: false, purchase: null, type: '' }); fetchData(); }} />}
            
            {showPaymentModal.show && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[700]">
                    <div className="bg-white p-5 rounded-lg w-full max-w-sm">
                        <h2 className="text-base font-bold mb-4">Registrar Pago</h2>
                        <div className="mb-4 p-2 bg-slate-50 border rounded text-sm font-bold text-slate-700">
                            Deuda actual: ${Number(showPaymentModal.purchase.total - (showPaymentModal.purchase.total_pagado || 0)).toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                        </div>
                        <input type="text" className="w-full p-2 border rounded mb-4" placeholder="Monto" value={paymentForm.amount} onChange={e => setPaymentForm({...paymentForm, amount: e.target.value})} />
                        <div className="flex gap-2">
                            <button onClick={() => setShowPaymentModal({ show: false, purchase: null })} className="flex-1 bg-gray-200 p-2 rounded">Cancelar</button>
                            <button onClick={() => handlePay(showPaymentModal.purchase)} className="flex-1 bg-emerald-600 text-white p-2 rounded">Confirmar</button>
                        </div>
                    </div>
                </div>
            )}

            {showDetailModal && selectedPurchase && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[500] animate-in fade-in">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="bg-slate-900 text-white p-5 flex justify-between items-center">
                            <div>
                                <h2 className="text-base font-bold">Factura {selectedPurchase.docnumber}</h2>
                                <p className="text-slate-400 text-xs font-bold tracking-widest uppercase">{selectedPurchase.provider_name}</p>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={() => setShowDetailModal(false)} className="bg-white/10 hover:bg-white/20 px-4 py-2 rounded-xl text-xs font-bold uppercase text-white">Cerrar</button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-5 space-y-4">
                            {/* Cards de resumen (Total, Pagado, Deuda) */}
                            <div className="grid grid-cols-3 gap-4">
<div className="bg-slate-50 p-3 rounded-xl border"><p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total</p><p className="text-xl font-bold">${Number(selectedPurchase.total).toLocaleString('es-AR', {minimumFractionDigits: 2})}</p></div>
                                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100"><p className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Pagado</p><p className="text-xl font-bold text-emerald-700">${Number(selectedPurchase.total_pagado || 0).toLocaleString('es-AR', {minimumFractionDigits: 2})}</p></div>
                                <div className="bg-amber-50 p-3 rounded-xl border border-amber-100"><p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1">Deuda</p><p className="text-xl font-bold text-amber-700">${(Number(selectedPurchase.total) - Number(selectedPurchase.total_pagado || 0)).toLocaleString('es-AR', {minimumFractionDigits: 2})}</p></div>
                            </div>
                            
                            {/* Trazabilidad / Comprobantes Vinculados */}
                            <div>
                                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Trazabilidad / Comprobantes Vinculados</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    {/* Remito */}
                                    <div className={`p-3 rounded-xl border-2 ${selectedPurchase.linkedremitoid ? 'border-blue-500 bg-blue-50' : 'border-dashed border-slate-200 bg-slate-50'}`}>
                                        <div className="flex items-center gap-2 mb-2">
                                            <Truck size={16} className={selectedPurchase.linkedremitoid ? 'text-blue-600' : 'text-slate-400'} />
                                            <span className="text-xs font-bold uppercase tracking-widest">Remito</span>
                                        </div>
                                        {selectedPurchase.linkedremitoid ? (
                                            <p className="font-bold text-blue-700">
                                                {selectedPurchase.linked_internal_number 
                                                    ? `${selectedPurchase.linked_internal_number} ${selectedPurchase.linked_remito_number ? `(${selectedPurchase.linked_remito_number})` : ''}` 
                                                    : (selectedPurchase.linked_remito_number || 'N° ' + selectedPurchase.linkedremitoid)}
                                            </p>
                                        ) : (
                                            <p className="text-xs text-slate-400 italic">Sin vincular</p>
                                        )}
                                    </div>
                                    
                                    {/* Orden de Compra */}
                                    <div className={`p-3 rounded-xl border-2 ${selectedPurchase.purchase_order_number ? 'border-purple-500 bg-purple-50' : 'border-dashed border-slate-200 bg-slate-50'}`}>
                                        <div className="flex items-center gap-2 mb-2">
                                            <ShoppingCart size={16} className={selectedPurchase.purchase_order_number ? 'text-purple-600' : 'text-slate-400'} />
                                            <span className="text-xs font-bold uppercase tracking-widest">Orden de Compra</span>
                                        </div>
                                        {selectedPurchase.purchase_order_number ? (
                                            <p className="font-bold text-purple-700">{selectedPurchase.purchase_order_number}</p>
                                        ) : (
                                            <p className="text-xs text-slate-400 italic">Sin vincular</p>
                                        )}
                                    </div>
                                </div>
                                
                                {/* Botón eliminar si no tiene vínculos */}
                                {!selectedPurchase.has_links && (
                                    <div className="mt-4 flex justify-end">
                                        <button 
                                            onClick={() => handleDeletePurchase(selectedPurchase)}
                                            className="text-xs bg-red-100 text-red-600 px-4 py-2 rounded-lg font-bold hover:bg-red-200 flex items-center gap-2"
                                        >
                                            <Trash2 size={14} /> Eliminar Factura
                                        </button>
                                    </div>
                                )}
                            </div>
                            
                            {/* Pagos / OPs list */}
                            {selectedPurchase.pagos_aplicados && selectedPurchase.pagos_aplicados.length > 0 && (
                                <div>
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Historial de Pagos / OPs Aplicadas</h3>
                                    <div className="border rounded-xl overflow-hidden mb-4">
                                        <table className="w-full text-left text-xs">
                                            <thead className="bg-slate-50">
                                                <tr className="text-slate-500">
                                                    <th className="p-3">Fecha</th>
                                                    <th className="p-3">Concepto (OP)</th>
                                                    <th className="p-3 text-right">Monto Aplicado</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {selectedPurchase.pagos_aplicados.map((pa: any, i: number) => (
                                                    <tr key={i} className="hover:bg-slate-50">
                                                        <td className="p-3 font-bold text-slate-600">{new Date(pa.created_at).toLocaleDateString('es-AR')}</td>
                                                        <td className="p-3 font-medium text-slate-800">{pa.concepto}</td>
                                                        <td className="p-3 text-right font-bold text-emerald-600">
                                                            ${Number(pa.monto).toLocaleString('es-AR', {minimumFractionDigits: 2})}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {/* Items list */}
                            <div>
                                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Artículos Facturados</h3>
                                <div className="border rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-50"><tr className="text-slate-500"><th className="p-3">Artículo</th><th className="p-3 text-center">Cant</th><th className="p-3 text-right">Unitario</th><th className="p-3 text-right">Subtotal</th></tr></thead>
                                        <tbody className="divide-y">{selectedPurchase.items?.map((it: any, i: number) => (<tr key={i}><td className="p-3 font-bold">{it.description}</td><td className="p-3 text-center">{Number(it.quantity)}</td><td className="p-3 text-right">${Number(it.unitprice).toLocaleString('es-AR', {minimumFractionDigits: 2})}</td><td className="p-3 text-right">${Number(it.linetotal).toLocaleString('es-AR', {minimumFractionDigits: 2})}</td></tr>))}</tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
export default Purchases;

