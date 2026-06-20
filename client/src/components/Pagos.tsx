import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { Search, Calculator, Check, ArrowRight, X, FileText, ChevronRight, DollarSign, Wallet, CalendarDays, Banknote, Briefcase, Printer, Link as LinkIcon, BadgeAlert, CheckSquare, Plus, Zap, History, AlertTriangle } from 'lucide-react';
import { useToast } from './Toast';
import PrintablePago from './PrintablePago';

interface Proveedor {
    id: number;
    name: string;
    taxid: string;
    saldo: number;
    total_deuda: number;
    total_pagado: number;
    saldo_a_favor: number;
    deuda_real: number;
}

interface Factura {
    cc_id: number;
    purchase_id?: number;
    production_order_id?: number;
    docnumber: string;
    docdate: string;
    concepto: string;
    total_factura: number;
    monto_pagado: number;
    saldo_pendiente: number;
    estado: string;
    antiguedad_dias: number;
    matchAlert?: string;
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

export default function Pagos() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(false);
    
    const [proveedoresDeuda, setProveedoresDeuda] = useState<Proveedor[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProveedor, setSelectedProveedor] = useState<Proveedor | null>(null);
    
    const [facturas, setFacturas] = useState<Factura[]>([]);
    const [bolsaPagos, setBolsaPagos] = useState(0);
    const [usarSaldoAFavor, setUsarSaldoAFavor] = useState(true);
    const [facturasSelected, setFacturasSelected] = useState<Record<number, number>>({});
    
    const [cajas, setCajas] = useState<Caja[]>([]);
    const [pagos, setPagos] = useState<PagoItem[]>([]);
    const [activeTab, setActiveTab] = useState<'nueva' | 'historial'>('nueva');
    const [historialOPs, setHistorialOPs] = useState<any[]>([]);
    const [historialSearch, setHistorialSearch] = useState('');
    
    const [nuevoPago, setNewPago] = useState<{caja_id: number|'', metodo: string, monto: number|'', referencia: string}>({
        caja_id: '', metodo: 'Transferencia', monto: '', referencia: ''
    });

    const [opGenerada, setOpGenerada] = useState<{ id: number; proveedor: Proveedor; facturas: any[]; pagos: any[]; total: number, anticipo: number, order_number: string } | null>(null);

    const location = useLocation();
    const queryParams = new URLSearchParams(location.search);
    const initialProveedorId = queryParams.get('proveedor');
    const autoSelectedRef = useRef(false);

    useEffect(() => {
        fetchProveedores();
        fetchCajas();
    }, []);

    const fetchProveedores = async () => {
        setLoading(true);
        try {
            const res = await api.get('/pagos/proveedores');
            setProveedoresDeuda(res.data);
            
            if (initialProveedorId && !autoSelectedRef.current) {
                autoSelectedRef.current = true;
                const p = res.data.find((x: any) => String(x.id) === initialProveedorId);
                if (p) {
                    selectProveedor(p);
                    window.history.replaceState({}, '', '/pagos');
                }
            }
        } catch (e: any) {
            showToast('Error cargando proveedores', 'error');
        } finally {
            setLoading(false);
        }
    };

    const fetchCajas = async () => {
        try {
            const res = await api.get('/cobranzas/cajas'); // Reusing the same endpoint for cashboxes
            setCajas(res.data);
        } catch (e) {
            console.error(e);
        }
    };

    const fetchHistorial = async () => {
        setLoading(true);
        try {
            const endpoint = selectedProveedor 
                ? `/pagos/historial?q=${encodeURIComponent(historialSearch)}&proveedor_id=${selectedProveedor.id}`
                : `/pagos/historial?q=${encodeURIComponent(historialSearch)}`;
            const res = await api.get(endpoint);
            setHistorialOPs(res.data);
        } catch (e: any) {
            showToast('Error cargando historial de OPs', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (activeTab === 'historial') {
            fetchHistorial();
        }
    }, [activeTab, selectedProveedor]);

    const selectProveedor = async (proveedor: Proveedor) => {
        setSelectedProveedor(proveedor);
        setLoading(true);
        setFacturasSelected({});
        setPagos([]);
        try {
            const res = await api.get(`/pagos/facturas/${proveedor.id}`);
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
            if (current[f.cc_id] && !customMonto) {
                delete current[f.cc_id];
            } else {
                current[f.cc_id] = customMonto || f.saldo_pendiente;
            }
            return current;
        });
    };

    const totalFacturasSeleccionadas = Object.values(facturasSelected).reduce((a,b) => a+b, 0);
    const totalPagos = pagos.reduce((a, b) => a + b.monto, 0);
    
    const poderDeCompra = totalPagos + (usarSaldoAFavor ? bolsaPagos : 0);
    const saldoRestanteAPagar = Math.max(0, totalFacturasSeleccionadas - poderDeCompra);
    const requiresMoreFunds = saldoRestanteAPagar > 0.01;
    
    const porcionPagadaConBolsa = usarSaldoAFavor ? Math.min(bolsaPagos, totalFacturasSeleccionadas) : 0;
    const deudaAPagarConDineroNuevo = totalFacturasSeleccionadas - porcionPagadaConBolsa;
    const anticipoGenerado = Math.max(0, totalPagos - totalFacturasSeleccionadas);
    const saldoAFavorUsado = usarSaldoAFavor ? Math.min(bolsaPagos, Math.max(0, totalFacturasSeleccionadas - totalPagos)) : 0;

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
            
        const disponible = poderDeCompra - sumOtherFacturas;
        
        if (disponible <= 0) {
            showToast('No hay fondos disponibles (valores + saldo a favor) para asignar', 'warning');
            return;
        }
        
        handleSelectFactura(f, false, Math.min(f.saldo_pendiente, disponible));
        showToast('Monto calculado y asignado', 'success');
    };

    const confirmarPago = async () => {
        if (totalPagos === 0 && totalFacturasSeleccionadas === 0) return showToast('No hay ninguna operación para realizar (seleccione deuda o agregue valores)', 'error');
        if (requiresMoreFunds) return showToast('El monto de los pagos y el saldo a favor no cubren las facturas seleccionadas', 'error');

        const facturasPayload = Object.entries(facturasSelected).map(([cc_id, monto]) => {
            const f = facturas.find(x => x.cc_id === Number(cc_id));
            return {
                cc_id: Number(cc_id),
                purchase_id: f?.purchase_id || null,
                production_order_id: f?.production_order_id || null,
                monto_aplicado: monto,
                docnumber: f?.docnumber || `OP #${f?.production_order_id || 'Mano Obra'}`,
                saldo_pendiente_restante: (f?.saldo_pendiente || 0) - Number(monto)
            };
        });

        try {
            setLoading(true);
            const res = await api.post('/pagos/pagar', {
                proveedor_id: selectedProveedor?.id,
                proveedor_data: selectedProveedor,
                total_pagado: totalPagos, 
                facturas_a_cancelar: facturasPayload,
                pagos: pagos,
                anticipo: anticipoGenerado
            });
            showToast('Orden de Pago registrada y aplicada', 'success');
            
            setOpGenerada({
                id: res.data.opId,
                order_number: res.data.opData.order_number,
                proveedor: selectedProveedor!,
                facturas: facturasPayload,
                pagos: pagos,
                total: totalPagos > 0 ? totalPagos : totalFacturasSeleccionadas,
                anticipo: anticipoGenerado
            });
            
            fetchProveedores();
            setSelectedProveedor(null);
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al procesar pago', 'error');
        } finally {
            setLoading(false);
        }
    };

    const fmtMoney = (n: number) => '$' + Number(n).toLocaleString('es-AR', {minimumFractionDigits: 2});

    if (opGenerada) {
        return <PrintablePago data={opGenerada} onClose={() => setOpGenerada(null)} />;
    }

    return (
        <div className="flex h-[calc(100vh-80px)] -m-4">
            <div className="w-1/3 min-w-[350px] bg-white border-r border-slate-100 flex flex-col z-10 shadow-xl shadow-slate-200/20">
                <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-base font-bold text-slate-800 tracking-tight flex items-center gap-2">
                            <Briefcase className="text-indigo-600" size={18} /> Pagos a Proveedores
                        </h2>
                    </div>

                    <div className="flex bg-slate-200/50 p-0.5 rounded-lg mb-3">
                        <button 
                            onClick={() => setActiveTab('nueva')}
                            className={`flex-1 py-1 px-3 text-[10px] font-bold uppercase tracking-widest rounded-md transition-all ${activeTab === 'nueva' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            Nueva OP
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
                                placeholder="Buscar proveedor..." 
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
                                    placeholder={selectedProveedor ? "Buscar en este proveedor..." : "Buscar OP o proveedor..."}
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
                
                <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                    {activeTab === 'nueva' ? (
                        <>
                            {loading && !selectedProveedor ? (
                                <div className="p-8 text-center animate-pulse text-slate-400 font-bold text-xs">Cargando cuentas corrientes...</div>
                            ) : proveedoresDeuda.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.taxid.includes(searchTerm)).map(p => {
                                return (
                                    <div key={p.id} onClick={() => selectProveedor(p)} className={`p-3 rounded-lg cursor-pointer border transition-all duration-200 ${selectedProveedor?.id === p.id ? 'bg-indigo-600 text-white border-indigo-700 shadow-md scale-[1.01]' : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-sm text-slate-700'}`}>
                                        <div className="flex justify-between items-start mb-1">
                                            <h3 className="font-bold truncate pr-2 text-sm tracking-tight">{p.name}</h3>
                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${selectedProveedor?.id === p.id ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-500'}`}>{p.taxid}</span>
                                        </div>
                                        <div className="flex justify-between items-end">
                                            <div className="flex flex-col gap-0.5">
                                                {Number(p.deuda_real) > 0 && (
                                                    <div>
                                                        <p className={`text-[9px] leading-tight font-bold uppercase tracking-widest ${selectedProveedor?.id === p.id ? 'text-indigo-200' : 'text-slate-400'}`}>Deuda a Pagar</p>
                                                        <p className={`text-sm leading-tight font-bold tracking-tighter ${selectedProveedor?.id === p.id ? 'text-white' : 'text-rose-600'}`}>{fmtMoney(Number(p.deuda_real))}</p>
                                                    </div>
                                                )}
                                                {Number(p.saldo_a_favor) > 0 && (
                                                    <div>
                                                        <p className={`text-[9px] leading-tight font-bold uppercase tracking-widest ${selectedProveedor?.id === p.id ? 'text-indigo-200' : 'text-slate-400'}`}>Saldo a Favor</p>
                                                        <p className={`text-sm leading-tight font-bold tracking-tighter ${selectedProveedor?.id === p.id ? 'text-white' : 'text-emerald-600'}`}>{fmtMoney(Number(p.saldo_a_favor))}</p>
                                                    </div>
                                                )}
                                                {Number(p.deuda_real) <= 0 && Number(p.saldo_a_favor) <= 0 && (
                                                    <div>
                                                        <p className={`text-[9px] leading-tight font-bold uppercase tracking-widest ${selectedProveedor?.id === p.id ? 'text-indigo-200' : 'text-slate-400'}`}>Al día</p>
                                                        <p className={`text-sm leading-tight font-bold tracking-tighter ${selectedProveedor?.id === p.id ? 'text-white' : 'text-slate-500'}`}>$0,00</p>
                                                    </div>
                                                )}
                                            </div>
                                            <ChevronRight size={14} className={selectedProveedor?.id === p.id ? 'text-white' : 'text-slate-300'} />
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
                                    {selectedProveedor && (
                                        <div className="p-2 mb-1.5 bg-indigo-50 border border-indigo-100 rounded-lg text-[10px] font-bold text-indigo-700 flex justify-between items-center">
                                            Filtrando por: {selectedProveedor.name}
                                            <button onClick={() => {setSelectedProveedor(null); setHistorialSearch('')}} className="text-indigo-400 hover:text-indigo-600"><X size={12}/></button>
                                        </div>
                                    )}
                                    {historialOPs.map(r => (
                                        <div 
                                            key={r.id} 
                                            onClick={() => setOpGenerada(r.data)}
                                            className="p-3 rounded-lg cursor-pointer border transition-all duration-200 bg-white border-slate-200 hover:border-indigo-300 hover:shadow-sm text-slate-700"
                                        >
                                            <div className="flex justify-between items-start mb-1">
                                                <h3 className="font-bold truncate pr-2 text-sm tracking-tight">{r.provider_name}</h3>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 border border-indigo-100">
                                                    {r.order_number}
                                                </span>
                                            </div>
                                            <div className="flex justify-between items-end">
                                                <div>
                                                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Total OP</p>
                                                    <p className="text-sm font-bold tracking-tighter text-emerald-600">{fmtMoney(r.total)}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[9px] font-bold text-slate-400">{new Date(r.created_at).toLocaleDateString()}</p>
                                                    <p className="text-[10px] font-bold text-indigo-600 mt-0.5 flex items-center gap-1"><Printer size={10}/> Ver PDF</p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {historialOPs.length === 0 && !loading && (
                                        <div className="text-center p-8">
                                            <FileText className="mx-auto text-slate-300 mb-2" size={30} />
                                            <p className="text-xs font-bold text-slate-500">No hay Órdenes de Pago.</p>
                                        </div>
                                    )}
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>

            <div className="flex-1 bg-slate-50 flex flex-col h-full overflow-hidden">
                {!selectedProveedor ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                        <Calculator size={30} className="text-slate-300 mb-4" />
                        <h2 className="text-base font-bold text-slate-700 mb-1">Cuenta Corriente</h2>
                        <p className="text-xs font-medium">Seleccione un proveedor para emitir una OP</p>
                    </div>
                ) : (
                    <>
                        <div className="bg-white px-5 py-4 border-b border-slate-200 shadow-sm z-10 shrink-0">
                            <div className="flex justify-between items-start">
                                <div><h2 className="text-lg font-bold text-slate-800 tracking-tight">{selectedProveedor.name}</h2></div>
                                <div className="text-right flex flex-col items-end gap-0.5">
                                    {Number(selectedProveedor.deuda_real) > 0 && (
                                        <p className="text-xl leading-tight font-bold text-rose-600 tracking-tighter">{fmtMoney(Number(selectedProveedor.deuda_real))} <span className="text-[10px]">deuda</span></p>
                                    )}
                                    {Number(selectedProveedor.saldo_a_favor) > 0 && (
                                        <p className="text-xl leading-tight font-bold text-emerald-600 tracking-tighter">{fmtMoney(Number(selectedProveedor.saldo_a_favor))} <span className="text-[10px]">a favor</span></p>
                                    )}
                                    {Number(selectedProveedor.deuda_real) <= 0 && Number(selectedProveedor.saldo_a_favor) <= 0 && (
                                        <p className="text-xl font-bold text-slate-500 tracking-tighter">$0,00</p>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                                
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between mb-2">
                                        <h3 className="text-xs font-bold text-slate-800 uppercase flex items-center gap-2">
                                            <FileText size={14} className="text-indigo-600" /> Comprobantes Pendientes
                                        </h3>
                                        <span className="bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-bold">{facturas.length}</span>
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
                                                                {new Date(f.docdate || f.docdate).toLocaleDateString()} <span className="text-slate-300">|</span> <span className={isVencida ? 'text-rose-500 font-bold' : 'text-slate-400'}>{f.antiguedad_dias} días {isVencida && 'atraso'}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className={`text-sm font-bold tracking-tight ${isSelected ? 'text-indigo-700' : 'text-slate-700'}`}>{fmtMoney(f.saldo_pendiente)}</p>
                                                        {f.estado === 'Parcial' && <p className="text-[9px] font-bold text-slate-400">Orig: {fmtMoney(f.total_factura)}</p>}
                                                    </div>
                                                </div>
                                                
                                                {f.matchAlert && (
                                                    <div className="mx-1 p-1.5 bg-amber-50 rounded-lg border border-amber-200 flex items-start gap-1.5">
                                                        <AlertTriangle size={12} className="text-amber-600 mt-0.5 shrink-0" />
                                                        <p className="text-[9px] font-bold text-amber-800">{f.matchAlert}</p>
                                                    </div>
                                                )}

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
                                            <p className="text-xs font-bold text-slate-500">Proveedor al día. Los pagos emitidos serán Anticipos.</p>
                                        </div>
                                    )}
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Seleccionado (A Pagar)</h3>
                                        <div className="text-2xl font-bold tracking-tighter mb-3 text-slate-800">{fmtMoney(totalFacturasSeleccionadas)}</div>
                                        
                                        <div className="space-y-2 border-t border-slate-100 pt-3">
                                            {bolsaPagos > 0 && (
                                                <div className="flex justify-between items-center text-xs bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                                                    <label className="text-emerald-700 font-bold flex items-center gap-1.5 cursor-pointer">
                                                        <input 
                                                            type="checkbox" 
                                                            checked={usarSaldoAFavor}
                                                            onChange={(e) => setUsarSaldoAFavor(e.target.checked)}
                                                            className="w-3.5 h-3.5 text-emerald-500 rounded border-emerald-300 focus:ring-emerald-500"
                                                        /> 
                                                        Usar saldo a favor: {fmtMoney(bolsaPagos)}
                                                    </label>
                                                    {usarSaldoAFavor && (
                                                        <span className="font-bold text-emerald-600">-{fmtMoney(saldoAFavorUsado)}</span>
                                                    )}
                                                </div>
                                            )}
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="text-slate-500 font-bold">Valores Emitidos:</span>
                                                <span className="font-bold text-indigo-600">+{fmtMoney(totalPagos + saldoAFavorUsado)}</span>
                                            </div>
                                            
                                            <div className="border-t border-slate-100 my-1.5"></div>
                                            
                                            <div className="flex justify-between items-center pt-1">
                                                {requiresMoreFunds ? (
                                                    <>
                                                        <span className="text-[9px] font-bold uppercase tracking-widest text-rose-500">Falta Cubrir:</span>
                                                        <span className="text-base font-bold text-rose-500">{fmtMoney(saldoRestanteAPagar)}</span>
                                                    </>
                                                ) : anticipoGenerado > 0.01 ? (
                                                    <>
                                                        <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-600 flex items-center gap-1"><CheckSquare size={10}/> Genera Anticipo:</span>
                                                        <span className="text-base font-bold text-emerald-600">+{fmtMoney(anticipoGenerado)}</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span className="text-[9px] font-bold uppercase tracking-widest text-indigo-600">Balance:</span>
                                                        <span className="text-base font-bold text-indigo-600">Cuadrado ✓</span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-widest flex items-center gap-2 mb-3"><Banknote size={14} className="text-emerald-600" /> Emisión de Valores</h3>
                                        <div className="space-y-3">
                                            <div className="grid grid-cols-2 gap-3">
                                                <div>
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Origen (Caja/Banco)</label>
                                                    <select className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.caja_id} onChange={e => setNewPago({...nuevoPago, caja_id: Number(e.target.value)})}>
                                                        <option value="">Seleccione origen...</option>
                                                        {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre} ({fmtMoney(c.saldo_actual)})</option>)}
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Método</label>
                                                    <select className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.metodo} onChange={e => setNewPago({...nuevoPago, metodo: e.target.value})}>
                                                        <option value="Transferencia">Transferencia Bancaria</option>
                                                        <option value="Cheque Propio">Cheque Propio</option>
                                                        <option value="Cheque Terceros">Cheque de Terceros</option>
                                                        <option value="Efectivo">Efectivo</option>
                                                        <option value="Retencion">Cert. Retención</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-5 gap-3">
                                                <div className="col-span-2">
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Monto a Pagar</label>
                                                    <div className="relative"><DollarSign className="absolute left-2 top-2 text-slate-400" size={13} /><input type="number" className="w-full pl-7 pr-2 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.monto} onChange={e => setNewPago({...nuevoPago, monto: e.target.value ? Number(e.target.value) : ''})} /></div>
                                                </div>
                                                <div className="col-span-3">
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Comprobante / N° Cheque</label>
                                                    <div className="flex gap-1.5"><input type="text" className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-400 focus:bg-white transition-colors" value={nuevoPago.referencia} onChange={e => setNewPago({...nuevoPago, referencia: e.target.value})} placeholder="N° de operación..." /><button onClick={agregarPago} className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-lg font-bold shadow-sm active:scale-95 transition-all"><Plus size={16} /></button></div>
                                                </div>
                                            </div>
                                        </div>
                                        {pagos.length > 0 && (
                                            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
                                                {pagos.map(p => (
                                                    <div key={p.id} className="flex items-center justify-between p-2 bg-emerald-50 rounded-lg border border-emerald-100">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-6 h-6 bg-emerald-100 rounded flex items-center justify-center text-emerald-600"><Check size={12} /></div>
                                                            <div><p className="text-xs font-bold text-emerald-900 leading-tight">{p.metodo} <span className="text-emerald-600 mx-1">desde</span> {p.caja_nombre}</p>
                                                            {p.referencia && <p className="text-[9px] font-bold text-emerald-600 font-mono mt-0.5">Ref: {p.referencia}</p>}</div>
                                                        </div>
                                                        <div className="flex items-center gap-3"><p className="text-sm font-bold text-emerald-700 tracking-tight">{fmtMoney(p.monto)}</p><button onClick={() => setPagos(pagos.filter(x => x.id !== p.id))} className="text-emerald-400 hover:text-rose-500 transition-colors"><X size={14} /></button></div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <button onClick={confirmarPago} disabled={(totalFacturasSeleccionadas === 0 && totalPagos === 0) || requiresMoreFunds || loading} className={`w-full py-3 rounded-xl font-bold uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${(totalFacturasSeleccionadas === 0 && totalPagos === 0) || requiresMoreFunds || loading ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' : 'bg-emerald-500 text-white shadow-emerald-200 hover:bg-emerald-600'}`}><Printer size={16} /> Emitir Orden de Pago (OP)</button>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}