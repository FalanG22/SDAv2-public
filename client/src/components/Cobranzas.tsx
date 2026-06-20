import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { Search, Calculator, Check, ArrowRight, X, FileText, ChevronRight, DollarSign, Wallet, CalendarDays, Banknote, Briefcase, Printer, Link as LinkIcon, BadgeAlert, CheckSquare, Plus, Zap, History } from 'lucide-react';
import { useToast } from './Toast';
import PrintableCobranza from './PrintableCobranza';

interface Cliente {
    id: number;
    name: string;
    taxid: string;
    saldo: number;
    total_deuda: number;
    total_pagado: number;
}

interface Factura {
    cc_id: number;
    sale_id: number;
    docnumber: string;
    docdate: string;
    concepto: string;
    total_factura: number;
    monto_pagado: number;
    saldo_pendiente: number;
    estado: string;
    antiguedad_dias: number;
}

interface Caja {
    id: number;
    nombre: string;
    tipo: string;
    saldo_actual: number;
}

interface PagoItem {
    id: number;
    caja_id: number;
    caja_nombre: string;
    metodo: string;
    monto: number;
    referencia: string;
}

export default function Cobranzas() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    
    const [clientesDeuda, setClientesDeuda] = useState<Cliente[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCliente, setSelectedCliente] = useState<Cliente | null>(null);
    
    const [facturas, setFacturas] = useState<Factura[]>([]);
    const [bolsaPagos, setBolsaPagos] = useState(0);
    const [facturasSelected, setFacturasSelected] = useState<Record<number, number>>({});
    
    const [cajas, setCajas] = useState<Caja[]>([]);
    const [pagos, setPagos] = useState<PagoItem[]>([]);
    const [activeTab, setActiveTab] = useState<'nueva' | 'historial'>('nueva');
    const [historialRecibos, setHistorialRecibos] = useState<any[]>([]);
    const [historialSearch, setHistorialSearch] = useState('');
    const [reciboARevertir, setReciboARevertir] = useState<any | null>(null);
    const [motivoReversion, setMotivoReversion] = useState('');
    const [revirtiendo, setRevirtiendo] = useState(false);
    
    const [nuevoPago, setNewPago] = useState<{caja_id: number|'', metodo: string, monto: number|'', referencia: string}>({
        caja_id: '', metodo: 'Efectivo', monto: '', referencia: ''
    });

    const [reciboGenerado, setReciboGenerado] = useState<{ id: number; cliente: Cliente; facturas: any[]; pagos: any[]; total: number, anticipo: number } | null>(null);

    const location = useLocation();
    const queryParams = new URLSearchParams(location.search);
    const initialClienteId = queryParams.get('cliente');
    const autoSelectedRef = useRef(false);

    useEffect(() => {
        fetchClientes();
        fetchCajas();
    }, []);

    const fetchClientes = async () => {
        setLoading(true);
        try {
            const res = await api.get('/cobranzas/deudores');
            setClientesDeuda(res.data);
            
            if (initialClienteId && !autoSelectedRef.current) {
                autoSelectedRef.current = true;
                const c = res.data.find((x: any) => String(x.id) === initialClienteId);
                if (c) {
                    selectCliente(c);
                    // Limpiar url
                    window.history.replaceState({}, '', '/cobranzas');
                }
            }
        } catch (e: any) {
            showToast('Error cargando deudores', 'error');
        } finally {
            setLoading(false);
        }
    };

    const fetchCajas = async () => {
        try {
            const res = await api.get('/cobranzas/cajas');
            setCajas(res.data);
        } catch (e) {
            console.error(e);
        }
    };

    const fetchHistorial = async () => {
        setLoading(true);
        try {
            const endpoint = selectedCliente 
                ? `/cobranzas/recibos?q=${encodeURIComponent(historialSearch)}&cliente_id=${selectedCliente.id}`
                : `/cobranzas/recibos?q=${encodeURIComponent(historialSearch)}`;
            const res = await api.get(endpoint);
            setHistorialRecibos(res.data);
        } catch (e: any) {
            showToast('Error cargando historial de recibos', 'error');
        } finally {
            setLoading(false);
        }
    };

    const fetchHistorialRecibos = async () => {
        try {
            const endpoint = selectedCliente 
                ? `/cobranzas/recibos?q=${encodeURIComponent(historialSearch)}&cliente_id=${selectedCliente.id}`
                : `/cobranzas/recibos?q=${encodeURIComponent(historialSearch)}`;
            const res = await api.get(endpoint);
            setHistorialRecibos(res.data);
        } catch (e: any) {
            console.error('Error cargando historial', e);
        }
    };

    useEffect(() => {
        if (activeTab === 'historial') {
            fetchHistorial();
        }
    }, [activeTab, selectedCliente]);

    const selectCliente = async (cliente: Cliente) => {
        setSelectedCliente(cliente);
        setUsarSaldoAFavor(true);
        setLoading(true);
        setFacturasSelected({});
        setPagos([]);
        try {
            const res = await api.get(`/cobranzas/facturas/${cliente.id}`);
            setFacturas(res.data.facturas);
            setBolsaPagos(res.data.saldo_a_favor || 0);
        } catch (e: any) {
            showToast('Error cargando facturas', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleSelectFactura = (f: Factura, isFull: boolean = true, customMonto?: number) => {
        setFacturasSelected(prev => {
            const current = { ...prev };
            const monto = customMonto !== undefined ? Math.round(customMonto * 100) / 100 : Math.round(f.saldo_pendiente * 100) / 100;
            if (current[f.cc_id] && !customMonto) {
                delete current[f.cc_id];
            } else {
                current[f.cc_id] = monto;
            }
            return current;
        });
    };

    const [usarSaldoAFavor, setUsarSaldoAFavor] = useState(true);

    const totalFacturasSeleccionadas = Math.round(Object.values(facturasSelected).reduce((a,b) => a+b, 0) * 100) / 100;
    const totalPagos = Math.round(pagos.reduce((a, b) => a + b.monto, 0) * 100) / 100;
    
    const poderDeCompra = Math.round((totalPagos + (usarSaldoAFavor ? bolsaPagos : 0)) * 100) / 100;
    
    const saldoRestanteAPagar = Math.max(0, totalFacturasSeleccionadas - poderDeCompra);
    const requiresMoreFunds = saldoRestanteAPagar > 0.01;
    
    const porcionPagadaConBolsa = usarSaldoAFavor ? Math.min(bolsaPagos, totalFacturasSeleccionadas) : 0;
    const deudaAPagarConDineroNuevo = totalFacturasSeleccionadas - porcionPagadaConBolsa;
    const anticipoGenerado = Math.max(0, Math.round((totalPagos - deudaAPagarConDineroNuevo) * 100) / 100);

    const saldoAFavorUsado = Math.round(porcionPagadaConBolsa * 100) / 100;

    const agregarPago = () => {
        if (!nuevoPago.caja_id || !nuevoPago.monto || Number(nuevoPago.monto) <= 0) {
            showToast('Complete caja y monto', 'error');
            return;
        }
        const caja = cajas.find(c => c.id === Number(nuevoPago.caja_id));
        setPagos([...pagos, {
            id: Date.now(),
            caja_id: Number(nuevoPago.caja_id),
            caja_nombre: caja?.nombre || '',
            metodo: nuevoPago.metodo,
            monto: Number(nuevoPago.monto),
            referencia: nuevoPago.referencia
        }]);
        setNewPago({ ...nuevoPago, monto: '', referencia: '' });
    };

    const autocompletarFactura = (f: Factura) => {
        const sumOtherFacturas = Object.entries(facturasSelected)
            .filter(([id]) => Number(id) !== f.cc_id)
            .reduce((a, [_, monto]) => a + monto, 0);
            
        const disponible = Math.round((poderDeCompra - sumOtherFacturas) * 100) / 100;
        
        if (disponible <= 0) {
            showToast('No hay fondos disponibles (valores + saldo a favor) para asignar', 'warning');
            return;
        }
        
        handleSelectFactura(f, false, Math.min(f.saldo_pendiente, disponible));
        showToast('Monto calculado y asignado', 'success');
    };

    const autocompletarTodas = () => {
        const disponible = totalPagos + (usarSaldoAFavor ? bolsaPagos : 0);
        if (disponible <= 0) {
            showToast('No hay fondos disponibles para distribuir', 'warning');
            return;
        }

        let restante = disponible;
        const newSelected: Record<number, number> = {};
        for (const f of facturas) {
            if (restante <= 0) break;
            const monto = Math.min(f.saldo_pendiente, Math.round(restante * 100) / 100);
            if (monto > 0.01) newSelected[f.cc_id] = Math.round(monto * 100) / 100;
            restante = Math.round((restante - monto) * 100) / 100;
        }

        setFacturasSelected(newSelected);
        const cantFacturas = Object.keys(newSelected).length;
        if (restante > 0.01) {
            showToast(`Se asignaron ${fmtMoney(Math.round((disponible - restante) * 100) / 100)} a ${cantFacturas} factura(s). Queda ${fmtMoney(restante)} sin aplicar`, 'info');
        } else {
            showToast(`Distribuidos ${fmtMoney(disponible)} en ${cantFacturas} factura(s)`, 'success');
        }
    };

    const confirmarCobro = async () => {
        // Auto-distribuir a facturas más antiguas si no hay selección manual pero hay valores ingresados
        let selected = facturasSelected;
        if (totalFacturasSeleccionadas === 0 && totalPagos > 0) {
            const disponible = totalPagos + (usarSaldoAFavor ? bolsaPagos : 0);
            let restante = disponible;
            const autoSelected: Record<number, number> = {};
            for (const f of facturas) {
                if (restante <= 0) break;
                const monto = Math.min(f.saldo_pendiente, Math.round(restante * 100) / 100);
                if (monto > 0.01) autoSelected[f.cc_id] = Math.round(monto * 100) / 100;
                restante = Math.round((restante - monto) * 100) / 100;
            }
            selected = autoSelected;
            setFacturasSelected(autoSelected);
        }

        const totalSelected = Math.round(Object.values(selected).reduce((a, b) => a + b, 0) * 100) / 100;
        if (totalPagos === 0 && totalSelected === 0) return showToast('No hay ninguna operación para realizar (seleccione deuda o agregue valores)', 'error');
        if (totalSelected > totalPagos + (usarSaldoAFavor ? bolsaPagos : 0)) return showToast('El monto de los pagos y el saldo a favor no cubren las facturas seleccionadas', 'error');

        const facturasPayload = Object.entries(selected).map(([cc_id, monto]) => {
            const f = facturas.find(x => x.cc_id === Number(cc_id));
            return {
                cc_id: Number(cc_id),
                sale_id: f?.sale_id,
                monto_aplicado: monto,
                docnumber: f?.docnumber,
                saldo_pendiente_restante: Math.max(0, (f?.saldo_pendiente || 0) - monto)
            };
        });

        try {
            setLoading(true);
            const res = await api.post('/cobranzas/cobrar', {
                cliente_id: selectedCliente?.id,
                total_pagado: totalPagos, // IMPORTANT: Backend expects strictly new money to insert into Cajas
                facturas_a_cancelar: facturasPayload,
                pagos: pagos
            });
            showToast('Cobranza registrada y aplicada', 'success');
            
            setReciboGenerado({
                id: res.data.reciboId,
                cliente: selectedCliente!,
                facturas: facturasPayload,
                pagos: pagos,
                total: totalPagos > 0 ? totalPagos : totalFacturasSeleccionadas,
                anticipo: anticipoGenerado
            });
            
            fetchClientes();
            setSelectedCliente(null);
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al procesar cobro', 'error');
        } finally {
            setLoading(false);
        }
    };

    const revertirRecibo = async () => {
        if (!motivoReversion.trim()) {
            showToast('Debe ingresar un motivo para la reversión', 'warning');
            return;
        }

        if (!reciboARevertir?.id) {
            showToast('Error: ID de recibo no encontrado', 'error');
            return;
        }

        setRevirtiendo(true);
        try {
            await api.post('/cobranzas/revertir', {
                reciboId: reciboARevertir.id,
                motivo: motivoReversion
            });
            
            showToast('Recibo revertido exitosamente', 'success');
            setReciboARevertir(null);
            setMotivoReversion('');
            fetchHistorialRecibos();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al revertir recibo', 'error');
        } finally {
            setRevirtiendo(false);
        }
    };

    const fmtMoney = (n: number) => '$' + Number(n).toLocaleString('es-AR', {minimumFractionDigits: 2});

    // Modal de reversión tiene prioridad sobre el PDF del recibo
    if (reciboARevertir) {
        return (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 backdrop-blur-sm">
                <div className="bg-white rounded-xl shadow-2xl max-w-md w-full mx-4 overflow-hidden">
                    <div className="border-b border-slate-100 px-4 py-3 flex justify-between items-center">
                        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                            <X size={16} /> Revertir Recibo
                        </h3>
                        <button onClick={() => setReciboARevertir(null)} className="text-slate-400 hover:text-slate-600">
                            <X size={16} />
                        </button>
                    </div>
                    <div className="p-4">
                        <div className="bg-slate-50 rounded-lg p-3 mb-4">
                            <p className="text-[10px] font-bold text-slate-400 uppercase">Recibo</p>
                            <p className="text-sm font-bold text-slate-800">{reciboARevertir.order_number || reciboARevertir.receipt_number}</p>
                            <p className="text-[10px] font-bold text-slate-400 mt-2">Cliente</p>
                            <p className="text-xs font-bold text-slate-700">{reciboARevertir.customer_name}</p>
                            <p className="text-[10px] font-bold text-slate-400 mt-2">Monto</p>
                            <p className="text-base font-bold text-emerald-600">{fmtMoney(reciboARevertir.total)}</p>
                            <p className="text-[10px] font-bold text-slate-400 mt-2">Fecha</p>
                            <p className="text-xs font-bold text-slate-600">{new Date(reciboARevertir.created_at).toLocaleString()}</p>
                        </div>
                        
                        <div className="mb-4">
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1.5">
                                Motivo de la reversión *
                            </label>
                            <textarea 
                                value={motivoReversion}
                                onChange={(e) => setMotivoReversion(e.target.value)}
                                placeholder="Ej: Error en el monto cobrado, cliente devolvió el pago..."
                                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:border-rose-300 focus:ring-2 focus:ring-rose-100 outline-none text-xs font-medium resize-none"
                                rows={3}
                            />
                        </div>

                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 mb-4">
                            <p className="text-[10px] font-bold text-amber-800">
                                Esta acción revertirá todos los pagos a la caja original, eliminará los abonos de la cuenta corriente y marcará el recibo como anulado. Esta acción no se puede deshacer.
                            </p>
                        </div>

                        <div className="flex gap-2">
                            <button 
                                onClick={() => setReciboARevertir(null)}
                                className="flex-1 py-2 rounded-lg font-bold uppercase text-xs border border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-600 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={revertirRecibo}
                                disabled={revirtiendo || !motivoReversion.trim()}
                                className={`flex-1 py-2 rounded-lg font-bold uppercase text-xs flex items-center justify-center gap-2 transition-all ${revirtiendo || !motivoReversion.trim() ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-rose-500 text-white hover:bg-rose-600 shadow-sm'}`}
                            >
                                {revirtiendo ? (
                                    <>
                                        <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        Revirtiendo...
                                    </>
                                ) : (
                                    <>Confirmar Reversión</>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (reciboGenerado) {
        return <PrintableCobranza data={reciboGenerado} onClose={() => setReciboGenerado(null)} />;
    }

    return (
        <div className="flex h-[calc(100vh-80px)] -m-4">
            <div className="w-1/3 min-w-[350px] bg-white border-r border-slate-100 flex flex-col z-10 shadow-xl shadow-slate-200/20">
                <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-base font-bold text-slate-800 tracking-tight flex items-center gap-2">
                            <Wallet className="text-indigo-600" size={18} /> Cobranzas
                        </h2>
                    </div>

                    {/* Tabs */}
                    <div className="flex bg-slate-200/50 p-0.5 rounded-lg mb-3">
                        <button 
                            onClick={() => setActiveTab('nueva')}
                            className={`flex-1 py-1 px-3 text-[10px] font-bold uppercase tracking-widest rounded-md transition-all ${activeTab === 'nueva' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            Nueva
                        </button>
                        <button 
                            onClick={() => setActiveTab('historial')}
                            className={`flex-1 py-1 px-3 text-[10px] font-bold uppercase tracking-widest rounded-md transition-all flex justify-center items-center gap-1 ${activeTab === 'historial' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            <History size={12} /> Historial
                        </button>
                    </div>

                    {activeTab === 'nueva' ? (
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2.5 text-slate-400" size={14} />
                            <input 
                                type="text" 
                                placeholder="Buscar cliente (A-Z)..." 
                                className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold shadow-sm focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />
                        </div>
                    ) : (
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="absolute left-2.5 top-2.5 text-slate-400" size={14} />
                                <input 
                                    type="text" 
                                    placeholder={selectedCliente ? "Buscar en este cliente..." : "Buscar N° o cliente..."}
                                    className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold shadow-sm focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all"
                                    value={historialSearch}
                                    onChange={e => setHistorialSearch(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && fetchHistorial()}
                                />
                            </div>
                            <button 
                                onClick={fetchHistorial}
                                className="bg-indigo-600 text-white px-2.5 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
                            >
                                <Search size={14} />
                            </button>
                        </div>
                    )}
                </div>
                
                {/* List Container */}
                <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                    {activeTab === 'nueva' ? (
                        <>
                            {loading && !selectedCliente ? (
                                <div className="p-8 text-center animate-pulse text-slate-400 font-bold text-xs">Cargando cuentas corrientes...</div>
                            ) : clientesDeuda.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()) || c.taxid.includes(searchTerm)).map(c => {
                                const esAcreedor = c.saldo < 0;
                                return (
                                    <div key={c.id} onClick={() => selectCliente(c)} className={`p-3 rounded-lg cursor-pointer border transition-all duration-200 ${selectedCliente?.id === c.id ? 'bg-indigo-600 text-white border-indigo-700 shadow-md scale-[1.01]' : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-sm text-slate-700'}`}>
                                        <div className="flex justify-between items-start mb-1">
                                            <h3 className="font-bold truncate pr-2 text-sm tracking-tight">{c.name}</h3>
                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${selectedCliente?.id === c.id ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-500'}`}>{c.taxid}</span>
                                        </div>
                                        <div className="flex justify-between items-end">
                                            <div>
                                                <p className={`text-[9px] font-bold uppercase tracking-widest ${selectedCliente?.id === c.id ? 'text-indigo-200' : 'text-slate-400'}`}>{esAcreedor ? 'Saldo a Favor' : c.saldo > 0 ? 'Deuda Exigible' : 'Al día'}</p>
                                                <p className={`text-sm font-bold tracking-tighter ${selectedCliente?.id === c.id ? 'text-white' : esAcreedor ? 'text-emerald-600' : c.saldo > 0 ? 'text-rose-600' : 'text-slate-500'}`}>{fmtMoney(Math.abs(c.saldo))}</p>
                                            </div>
                                            <ChevronRight size={14} className={selectedCliente?.id === c.id ? 'text-white' : 'text-slate-300'} />
                                        </div>
                                    </div>
                                )
                            })}
                        </>
                    ) : (
                        <>
                            {loading ? (
                                <div className="p-8 text-center animate-pulse text-slate-400 font-bold text-xs">Buscando historial...</div>
                            ) : (
                                <>
                                    {selectedCliente && (
                                        <div className="p-2 mb-1.5 bg-indigo-50 border border-indigo-100 rounded-lg text-[10px] font-bold text-indigo-700 flex justify-between items-center">
                                            Filtrando por: {selectedCliente.name}
                                            <button onClick={() => {setSelectedCliente(null); setHistorialSearch('')}} className="text-indigo-400 hover:text-indigo-600"><X size={12}/></button>
                                        </div>
                                    )}
                                    {historialRecibos.map(r => {
                                        const isAnulado = r.status === 'anulado' || r.record_type === 'LEGACY';
                                        return (
                                            <div 
                                                key={r.id} 
                                                onClick={() => !isAnulado && setReciboGenerado(r.data)}
                                                className={`p-3 rounded-lg border transition-all duration-200 bg-white hover:shadow-sm text-slate-700 ${isAnulado ? 'border-slate-100 opacity-60' : 'border-slate-200 hover:border-indigo-300 cursor-pointer'}`}
                                            >
                                                <div className="flex justify-between items-start mb-1">
                                                    <h3 className="font-bold truncate pr-2 text-sm tracking-tight">{r.customer_name}</h3>
                                                    <div className="flex gap-1">
                                                        {isAnulado && (
                                                            <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-600 border border-rose-200">
                                                                ANULADO
                                                            </span>
                                                        )}
                                                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 border border-indigo-100">
                                                            {r.order_number || r.receipt_number}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="flex justify-between items-end">
                                                    <div>
                                                        <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Total Recibo</p>
                                                        <p className="text-sm font-bold tracking-tighter text-emerald-600">{fmtMoney(r.total)}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-[9px] font-bold text-slate-400">{new Date(r.created_at).toLocaleDateString()}</p>
                                                        {!isAnulado && (
                                                            <button 
                                                                onClick={(e) => { 
                                                                    e.stopPropagation(); 
                                                                    setReciboARevertir(r); 
                                                                }}
                                                                className="text-[10px] font-bold text-rose-600 mt-0.5 flex items-center gap-1 hover:text-rose-700"
                                                            >
                                                                <X size={10}/> Revertir
                                                            </button>
                                                        )}
                                                        {isAnulado && r.cancellation_reason && (
                                                            <p className="text-[9px] font-bold text-slate-400 mt-0.5 max-w-[80px] truncate" title={r.cancellation_reason}>
                                                                {r.cancellation_reason}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {historialRecibos.length === 0 && !loading && (
                                        <div className="text-center p-8">
                                            <FileText className="mx-auto text-slate-300 mb-2" size={30} />
                                            <p className="text-xs font-bold text-slate-500">No hay recibos.</p>
                                        </div>
                                    )}
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>
            <div className="flex-1 bg-slate-50 flex flex-col h-full overflow-hidden">
                {!selectedCliente ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                        <Calculator size={30} className="text-slate-300 mb-4" />
                        <h2 className="text-base font-bold text-slate-700 mb-1">Cuenta Corriente</h2>
                        <p className="text-xs font-medium">Seleccione un cliente para iniciar el cobro / anticipo</p>
                    </div>
                ) : (
                    <>
                        <div className="bg-white px-5 py-4 border-b border-slate-200 shadow-sm z-10 shrink-0">
                            <div className="flex justify-between items-start">
                                <div><h2 className="text-lg font-bold text-slate-800 tracking-tight">{selectedCliente.name}</h2></div>
                                <div className="text-right">
                                    {selectedCliente.saldo > 0 ? (
                                        <p className="text-xl font-bold text-rose-600 tracking-tighter">{fmtMoney(selectedCliente.saldo)}</p>
                                    ) : selectedCliente.saldo < 0 ? (
                                        <p className="text-xl font-bold text-emerald-600 tracking-tighter">{fmtMoney(Math.abs(selectedCliente.saldo))} <span className="text-[10px]">a favor</span></p>
                                    ) : (
                                        <p className="text-xl font-bold text-slate-600 tracking-tighter">{fmtMoney(selectedCliente.saldo)}</p>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between mb-2">
                                        <h3 className="text-xs font-bold text-slate-800 uppercase flex items-center gap-2">
                                            <FileText size={14} className="text-indigo-600" /> Facturas Pendientes
                                        </h3>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                onClick={autocompletarTodas}
                                                disabled={totalPagos === 0 && bolsaPagos === 0}
                                                className={`text-[8px] font-bold uppercase px-2 py-1 rounded-lg transition-colors flex items-center gap-1 ${totalPagos === 0 && bolsaPagos === 0 ? 'text-slate-300 cursor-not-allowed' : 'bg-indigo-100 text-indigo-700 hover:bg-indigo-600 hover:text-white'}`}
                                            >
                                                <Zap size={10} /> Auto Aplicar
                                            </button>
                                            <span className="bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-bold">{facturas.length}</span>
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-2">
                                    {facturas.map(f => {
                                        const isSelected = !!facturasSelected[f.cc_id];
                                        const isVencida = f.antiguedad_dias > 30;
                                        return (
                                            <div key={f.cc_id} className={`p-3 rounded-xl border transition-all flex flex-col gap-2 ${isSelected ? 'bg-indigo-50/50 border-indigo-500 shadow-sm shadow-indigo-100' : 'bg-white border-slate-100 hover:border-slate-300'}`}>
                                                <div className="flex items-start justify-between">
                                                    <div className="flex gap-2">
                                                        <button onClick={() => handleSelectFactura(f)} className={`mt-1 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${isSelected ? 'bg-indigo-600 border-indigo-600' : 'bg-slate-50 border-slate-300'}`}>{isSelected && <Check size={12} className="text-white font-bold" />}</button>
                                                        <div>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-bold text-slate-800 text-sm">{f.docnumber || f.concepto}</span>
                                                                {f.estado === 'Parcial' && <span className="text-[8px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded uppercase">Parcial</span>}
                                                            </div>
                                                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-bold text-slate-500">
                                                                {new Date(f.docdate).toLocaleDateString()} <span className="text-slate-300">|</span> <span className={isVencida ? 'text-rose-500 font-bold' : 'text-slate-400'}>{f.antiguedad_dias} días {isVencida && 'atraso'}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className={`text-sm font-bold tracking-tight ${isSelected ? 'text-indigo-700' : 'text-slate-700'}`}>{fmtMoney(f.saldo_pendiente)}</p>
                                                        {f.estado === 'Parcial' && <p className="text-[9px] font-bold text-slate-400">Orig: {fmtMoney(f.total_factura)}</p>}
                                                    </div>
                                                </div>
                                                {isSelected && (
                                                    <div className="ml-7 p-1.5 bg-white rounded-lg border border-indigo-100 flex items-center justify-between">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[10px] font-bold text-indigo-800 uppercase tracking-widest pl-1">A cancelar:</span>
                                                            <div className="flex items-center gap-0.5">
                                                                <span className="text-slate-400 font-bold text-xs">$</span>
                                                                <input type="number" className="w-20 text-right font-bold text-indigo-700 bg-indigo-50 border-none rounded py-1 px-1.5 outline-none text-xs focus:ring-2 focus:ring-indigo-300 transition-shadow" value={facturasSelected[f.cc_id]} onChange={e => handleSelectFactura(f, false, Number(e.target.value))} max={f.saldo_pendiente} />
                                                            </div>
                                                        </div>
                                                        <button 
                                                            onClick={() => autocompletarFactura(f)}
                                                            className="text-[8px] bg-indigo-100 text-indigo-700 px-2 py-1 rounded-lg font-bold uppercase hover:bg-indigo-600 hover:text-white transition-colors flex items-center gap-1"
                                                            title="Calcular y aplicar automáticamente el saldo disponible"
                                                        >
                                                            <Zap size={10} /> Auto
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                    {facturas.length === 0 && !loading && (
                                        <div className="text-center p-6 bg-white rounded-xl border border-slate-200 border-dashed">
                                            <CheckSquare className="mx-auto text-emerald-400 mb-1.5" size={24} />
                                            <p className="text-xs font-bold text-slate-500">Cliente al día. Los pagos se tomarán como Adelantos a Cuenta.</p>
                                        </div>
                                    )}
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Seleccionado (Deuda)</h3>
                                        <div className="text-2xl font-bold tracking-tighter mb-3 text-slate-800">{fmtMoney(totalFacturasSeleccionadas)}</div>
                                        
                                        <div className="space-y-2 border-t border-slate-100 pt-3">
                                            {bolsaPagos > 0 && (
                                                <div className="flex justify-between items-center text-xs bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                                                    <label className="flex items-center gap-1.5 cursor-pointer">
                                                        <input 
                                                            type="checkbox" 
                                                            checked={usarSaldoAFavor}
                                                            onChange={(e) => setUsarSaldoAFavor(e.target.checked)}
                                                            className="w-3.5 h-3.5 text-emerald-500 rounded border-emerald-300 focus:ring-emerald-500"
                                                        />
                                                        <span className="text-emerald-700 font-bold">Usar saldo a favor ({fmtMoney(bolsaPagos)})</span>
                                                    </label>
                                                    <span className="font-bold text-emerald-600">
                                                        {usarSaldoAFavor ? `-${fmtMoney(saldoAFavorUsado)}` : '$0,00'}
                                                    </span>
                                                </div>
                                            )}
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="text-slate-500 font-bold">Valores Ingresados:</span>
                                                <span className="font-bold text-indigo-600">+{fmtMoney(totalPagos)}</span>
                                            </div>
                                            
                                            <div className="border-t border-slate-100 my-1.5"></div>
                                            
                                            <div className="flex justify-between items-center pt-1">
                                                {requiresMoreFunds ? (
                                                    <>
                                                        <span className="text-[9px] font-bold uppercase tracking-widest text-rose-500">Falta Cobrar:</span>
                                                        <span className="text-base font-bold text-rose-500">{fmtMoney(saldoRestanteAPagar)}</span>
                                                    </>
                                                ) : anticipoGenerado > 0.01 ? (
                                                    <>
                                                        <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-600 flex items-center gap-1"><CheckSquare size={10}/> Genera Saldo a Favor:</span>
                                                        <span className="text-base font-bold text-emerald-600">+{fmtMoney(anticipoGenerado)}</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">Balance:</span>
                                                        <span className="text-base font-bold text-indigo-600">Saldado ✓</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-widest flex items-center gap-2 mb-3"><Banknote size={14} className="text-emerald-600" /> Ingreso de Valores / Anticipos</h3>
                                        <div className="space-y-3">
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Destino</label>
                                                    <select className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.caja_id} onChange={e => setNewPago({...nuevoPago, caja_id: Number(e.target.value)})}>
                                                        <option value="">Seleccione destino...</option>
                                                        {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre} ({fmtMoney(c.saldo_actual)})</option>)}
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Método</label>
                                                    <select className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.metodo} onChange={e => setNewPago({...nuevoPago, metodo: e.target.value})}>
                                                        <option value="Efectivo">Efectivo</option>
                                                        <option value="Transferencia">Transferencia</option>
                                                        <option value="Cheque">Cheque a depositar</option>
                                                        <option value="Retencion">Cert. Retención</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-5 gap-3">
                                                <div className="col-span-2">
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Monto a cobrar</label>
                                                    <div className="relative"><DollarSign className="absolute left-2 top-2 text-slate-400" size={13} /><input type="number" className="w-full pl-7 pr-2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.monto} onChange={e => setNewPago({...nuevoPago, monto: e.target.value ? Number(e.target.value) : ''})} /></div>
                                                </div>
                                                <div className="col-span-3">
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Referencia / Comprobante</label>
                                                    <div className="flex gap-1.5"><input type="text" className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.referencia} onChange={e => setNewPago({...nuevoPago, referencia: e.target.value})} placeholder="Ej: TR-001929" /><button onClick={agregarPago} className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-lg font-bold shadow-sm active:scale-95 transition-all"><Plus size={16} /></button></div>
                                                </div>
                                            </div>
                                        </div>
                                        {pagos.length > 0 && (
                                            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
                                                {pagos.map(p => (
                                                    <div key={p.id} className="flex items-center justify-between p-2 bg-emerald-50 rounded-lg border border-emerald-100">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-6 h-6 bg-emerald-100 rounded flex items-center justify-center text-emerald-600"><Check size={12} /></div>
                                                            <div><p className="text-xs font-bold text-emerald-900 leading-tight">{p.metodo} <span className="text-emerald-600 mx-1">→</span> {p.caja_nombre}</p>
                                                            {p.referencia && <p className="text-[9px] font-bold text-emerald-600 font-mono mt-0.5">Ref: {p.referencia}</p>}</div>
                                                        </div>
                                                        <div className="flex items-center gap-3"><p className="text-sm font-bold text-emerald-700 tracking-tight">{fmtMoney(p.monto)}</p><button onClick={() => setPagos(pagos.filter(x => x.id !== p.id))} className="text-emerald-400 hover:text-rose-500 transition-colors"><X size={14} /></button></div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <button onClick={confirmarCobro} disabled={(totalFacturasSeleccionadas === 0 && totalPagos === 0) || requiresMoreFunds || loading} className={`w-full py-3 rounded-xl font-bold uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${(totalFacturasSeleccionadas === 0 && totalPagos === 0) || requiresMoreFunds || loading ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' : 'bg-emerald-500 text-white shadow-emerald-200 hover:bg-emerald-600'}`}><Printer size={16} /> Procesar y Emitir Recibo Oficial</button>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}