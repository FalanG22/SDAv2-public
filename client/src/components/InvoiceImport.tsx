import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Upload, CheckCircle2, FileText, Loader2, AlertTriangle, ArrowRight, Settings2, Trash2, CheckSquare, ChevronLeft, ChevronRight } from 'lucide-react';

const Pagination = ({ pagination, onPageChange }: any) => {
    return (
        <div className="p-8 bg-slate-50/50 border-t border-slate-100 flex justify-between items-center shrink-0 rounded-b-3xl">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em]">
                Página {pagination.page} de {pagination.totalPages || 1}
            </div>
            <div className="flex items-center gap-3">
                <button 
                    disabled={pagination.page === 1}
                    onClick={() => onPageChange(pagination.page - 1)}
                    className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20 translate-z-0"
                >
                    <ChevronLeft size={20} />
                </button>
                <div className="bg-white border border-slate-200 px-6 py-2.5 rounded-[1.25rem] shadow-inner text-xs font-bold text-slate-700 ring-2 ring-slate-100 ring-offset-2">
                    {pagination.page} / {pagination.totalPages || 1}
                </div>
                <button 
                    disabled={pagination.page === pagination.totalPages || pagination.totalPages === 0}
                    onClick={() => onPageChange(pagination.page + 1)}
                    className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20 translate-z-0"
                >
                    <ChevronRight size={20} />
                </button>
            </div>
        </div>
    );
};

interface ParsedInvoice {
    id: string;
    file: File;
    status: 'pending' | 'parsing' | 'ready' | 'submitting' | 'success' | 'error';
    data?: any;
    errorMsg?: string;
    saleId?: number;
    externalReceipt?: string;
    customerDni?: string;
    noIdRequired: boolean;
    payMethod: 'Cash' | 'Card';
    isExpanded: boolean;
}

export default function InvoiceImport() {
    const [invoices, setInvoices] = useState<ParsedInvoice[]>([]);
    const [history, setHistory] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<'import' | 'history'>('import');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    
    // Configuración Facturación Contable
    const [topeEfvo, setTopeEfvo] = useState(307000);
    const [topeElec, setTopeElec] = useState(615000);
    const [showConfig, setShowConfig] = useState(false);
    
    useEffect(() => {
        const savedEfvo = localStorage.getItem('afip_tope_efvo');
        const savedElec = localStorage.getItem('afip_tope_elec');
        if (savedEfvo) setTopeEfvo(Number(savedEfvo));
        if (savedElec) setTopeElec(Number(savedElec));
    }, []);

    const saveConfig = (efvo: number, elec: number) => {
        setTopeEfvo(efvo);
        setTopeElec(elec);
        localStorage.setItem('afip_tope_efvo', efvo.toString());
        localStorage.setItem('afip_tope_elec', elec.toString());
        setShowConfig(false);
    };

    const fetchHistory = async () => {
        try {
            const res = await api.get(`/sales`, {
                params: {
                    docType: 'Electronic',
                    hasExternalReceipt: 'true',
                    page: page,
                    limit: 30
                }
            });
            setHistory(res.data.data);
            setTotalPages(Math.ceil(res.data.pagination?.total / 30) || res.data.totalPages || 1);
        } catch (e) {
            console.error('Error fetching history', e);
        }
    };

    useEffect(() => {
        if (activeTab === 'history') {
            fetchHistory();
        }
    }, [activeTab, page]);

    const handleFileChange = async (e: any) => {
        if (!e.target.files || e.target.files.length === 0) return;
        const newFiles = Array.from(e.target.files) as File[];
        
        const newInvoices: ParsedInvoice[] = newFiles.map(f => ({
            id: Math.random().toString(36).substring(2, 9),
            file: f,
            status: 'pending',
            payMethod: 'Card',
            noIdRequired: false,
            isExpanded: newFiles.length === 1 // Auto expand if it's just one file
        }));
        
        setInvoices(prev => [...prev, ...newInvoices]);
        
        // Auto parse them
        for (const inv of newInvoices) {
            parseInvoice(inv);
        }
        
        // clear input so same file can be selected again if removed
        e.target.value = null;
    };

    const updateInvoice = (id: string, updates: Partial<ParsedInvoice>) => {
        setInvoices(prev => prev.map(i => i.id === id ? { ...i, ...updates } : i));
    };

    const removeInvoice = (id: string) => {
        setInvoices(prev => prev.filter(i => i.id !== id));
    };

    const parseInvoice = async (inv: ParsedInvoice) => {
        updateInvoice(inv.id, { status: 'parsing' });
        try {
            const formData = new FormData();
            formData.append('invoice', inv.file);
            const res = await api.post('/import/parse-pdf', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            updateInvoice(inv.id, { 
                status: 'ready', 
                data: res.data.data, 
                externalReceipt: res.data.data.receiptId,
                errorMsg: undefined
            });
        } catch (e: any) {
             updateInvoice(inv.id, { 
                status: 'error', 
                errorMsg: e.response?.data?.error || e.message 
             });
        }
    };

    const submitInvoice = async (id: string) => {
        const inv = invoices.find(i => i.id === id);
        if (!inv || !inv.data) return;
        
        updateInvoice(inv.id, { status: 'submitting' });
        
        try {
            const mappedItems = inv.data.items.map((i: any) => ({
                variantId: i.variantId || null,
                description: `(${i.article_code}) ${i.article_name}`, 
                qty: i.quantity,
                price: i.unit_price,
                total: i.subtotal,
                ivaRate: i.iva_rate
            }));

            const limit = inv.payMethod === 'Cash' ? topeEfvo : topeElec;
            const exceedsLimit = inv.data.total > limit;
            
            if (!inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7)) {
                updateInvoice(inv.id, { status: 'error', errorMsg: 'Ingrese DNI/CUIT o marque No lleva DNI', isExpanded: true });
                return;
            }

            const response = await api.post('/sales', {
                items: mappedItems,
                total: inv.data.total,
                subtotal: inv.data.subtotal,
                iva: inv.data.iva,
                customerId: null,
                manualCustomerName: inv.data.clientName,
                paymentMethod: inv.payMethod,
                isElectronicInvoice: true,
                bypassStock: true,
                externalReceipt: inv.externalReceipt || inv.data.receiptId,
                afipData: {
                    docTipo: (!inv.noIdRequired && inv.customerDni) ? 96 : 99,
                    docNro: (!inv.noIdRequired && inv.customerDni) ? inv.customerDni : '0',
                    tipoComprobante: (inv.data.condicionIva === 'Monotributo' || inv.data.condicionIva === 'Exento') ? 11 : 6 
                }
            });

            updateInvoice(inv.id, { status: 'success', saleId: response.data.docNumber, isExpanded: false });
        } catch (e: any) {
            const detail = e.response?.data?.details ? ` (Detalle: ${e.response.data.details})` : '';
            updateInvoice(inv.id, { status: 'error', errorMsg: (e.response?.data?.error || e.message) + detail });
        }
    };

    const submitAllReady = async () => {
        const readyInvoices = invoices.filter(i => i.status === 'ready' || (i.status === 'error' && i.data));
        
        for (const inv of readyInvoices) {
            const limit = inv.payMethod === 'Cash' ? topeEfvo : topeElec;
            const exceedsLimit = inv.data.total > limit;
            
            if (!inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7)) {
                updateInvoice(inv.id, { isExpanded: true, status: 'error', errorMsg: 'Ingrese DNI/CUIT o marque No lleva DNI' });
                continue;
            }
            await submitInvoice(inv.id);
        }
    };

    const readyCount = invoices.filter(i => i.status === 'ready' || (i.status === 'error' && i.data)).length;

    return (
        <div className="p-8 max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500">
            <header className="flex justify-between items-start">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3"><Upload className="text-blue-600" /> Importador Masivo Facturas X</h1>
                    <p className="text-slate-500 font-medium mt-1">Extrae PDF y emite Factura AFIP (Consumidor Final) en lote sin afectar el stock.</p>
                </div>
                <div className="flex gap-4">
                    <button onClick={() => setShowConfig(!showConfig)} className="p-3 bg-slate-100 rounded-xl hover:bg-slate-200 text-slate-600 transition">
                        <Settings2 size={24} />
                    </button>
                </div>
            </header>

            {/* TABS */}
            <div className="flex gap-2 border-b border-slate-200 pb-2">
                <button 
                    onClick={() => setActiveTab('import')}
                    className={`px-6 py-3 font-bold text-xs uppercase tracking-widest rounded-xl transition-all ${activeTab === 'import' ? 'bg-slate-900 text-white shadow-lg' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                >
                    Subir Archivos
                </button>
                <button 
                    onClick={() => setActiveTab('history')}
                    className={`px-6 py-3 font-bold text-xs uppercase tracking-widest rounded-xl transition-all ${activeTab === 'history' ? 'bg-slate-900 text-white shadow-lg' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                >
                    Historial de Importados
                </button>
            </div>

            {showConfig && (
                <div className="bg-white p-6 rounded-2xl shadow-xl border border-slate-200 grid grid-cols-2 gap-6 animate-in fade-in zoom-in duration-200">
                    <div className="col-span-2"><h3 className="font-bold text-slate-800 uppercase tracking-widest text-sm">Configuración de Topes AFIP (Consumidor Final)</h3></div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Tope en Efectivo ($)</label>
                        <input type="number" value={topeEfvo} onChange={e => setTopeEfvo(Number(e.target.value))} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold" />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Tope Electrónico ($)</label>
                        <input type="number" value={topeElec} onChange={e => setTopeElec(Number(e.target.value))} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold" />
                    </div>
                    <div className="col-span-2 flex justify-end">
                        <button onClick={() => saveConfig(topeEfvo, topeElec)} className="px-6 py-2 bg-blue-600 text-white font-bold rounded-lg shadow-lg">Guardar y Cerrar</button>
                    </div>
                </div>
            )}

            {activeTab === 'history' && (
                <div className="bg-white rounded-3xl p-6 shadow-xl shadow-slate-200/50 border border-slate-100 animate-in fade-in slide-in-from-right-4">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-lg font-bold text-slate-800 uppercase tracking-widest">Comprobantes Históricos</h2>
                    </div>
                    <div className="overflow-x-auto rounded-2xl border border-slate-100">
                        <table className="w-full text-left text-xs whitespace-nowrap">
                            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-widest text-[9px]">
                                <tr>
                                    <th className="p-4">Fecha Subida</th>
                                    <th className="p-4">Comprobante AFIP</th>
                                    <th className="p-4">Ref. Origen (AR017-SC)</th>
                                    <th className="p-4">Cliente Original</th>
                                    <th className="p-4 text-right">Total Facturado</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {history.length === 0 ? (
                                    <tr><td colSpan={5} className="p-8 text-center text-slate-400 italic">No hay registros de importaciones recientes.</td></tr>
                                ) : history.map((row, i) => (
                                    <tr key={i} className="hover:bg-slate-50/50">
                                        <td className="p-4 text-slate-600 font-bold">{new Date(row.created_at).toLocaleString('es-AR')}</td>
                                        <td className="p-4 font-bold text-indigo-600">{row.afip_tipocpbt === 11 ? 'Factura C' : row.afip_tipocpbt === 6 ? 'Factura B' : 'Recibo'} {row.docNumber || row.numero_comprobante || ''}</td>
                                        <td className="p-4 text-slate-500 font-mono tracking-tighter bg-slate-100 px-2 py-1 rounded w-fit inline-block">{row.external_receipt}</td>
                                        <td className="p-4 font-bold truncate max-w-[200px]" title={row.customer_name}>{row.customer_name}</td>
                                        <td className="p-4 text-right font-mono font-bold text-slate-800">${Number(row.total).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {totalPages > 1 && (
                        <div className="mt-4">
                            <Pagination pagination={{ page, totalPages, limit: 30, total: 0 }} onPageChange={(p: number) => setPage(p)} />
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'import' && invoices.length === 0 && (
                <div className="bg-white rounded-[2rem] p-16 shadow-xl border border-slate-100 flex flex-col items-center justify-center text-center border-dashed border-2">
                    <div className="w-24 h-24 bg-blue-50 rounded-full flex items-center justify-center mb-6">
                        <FileText size={48} className="text-blue-500" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">No hay comprobantes</h3>
                    <p className="text-slate-500 font-medium max-w-sm mb-6">Selecciona uno o múltiples archivos PDF para comenzar a digitalizarlos.</p>
                    <label className="cursor-pointer px-8 py-4 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-2xl shadow-lg transition-all active:scale-95">
                        SELECCIONAR ARCHIVOS
                        <input type="file" multiple accept=".pdf" className="hidden" onChange={handleFileChange} />
                    </label>
                </div>
            )}

            {activeTab === 'import' && invoices.length > 0 && (
                <div className="space-y-4">
                    <div className="flex justify-between items-center bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <div className="flex items-center gap-4">
                            <span className="font-bold text-slate-600">{invoices.length} archivos en cola</span>
                            <label className="cursor-pointer px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 font-bold rounded-lg text-[10px] uppercase tracking-widest transition-all">
                                + AÑADIR MÁS
                                <input type="file" multiple accept=".pdf" className="hidden" onChange={handleFileChange} />
                            </label>
                        </div>
                        {readyCount > 0 && (
                            <button onClick={submitAllReady} className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 active:scale-95 transition-all text-white font-bold rounded-lg shadow-md flex items-center gap-2">
                                <CheckSquare size={18} /> FACTURAR {readyCount} COMPROBANTES
                            </button>
                        )}
                    </div>

                    {invoices.map((inv) => (
                        <div key={inv.id} className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden transition-all">
                            {/* Card Header (Summary) */}
                            <div 
                                className={`p-4 flex items-center justify-between cursor-pointer ${inv.isExpanded ? 'bg-slate-50 border-b border-slate-200' : 'hover:bg-slate-50'} ${inv.data && !inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7) ? 'border-l-4 border-l-amber-500' : ''}`}
                                onClick={() => updateInvoice(inv.id, { isExpanded: !inv.isExpanded })}
                            >
                                <div className="flex items-center gap-4 flex-1">
                                    <div className="w-10 flex justify-center">
                                        {inv.status === 'pending' || inv.status === 'parsing' ? <Loader2 className="animate-spin text-blue-500" /> :
                                         inv.status === 'success' ? <CheckCircle2 className="text-emerald-500" /> :
                                         inv.status === 'error' ? <AlertTriangle className="text-red-500" /> :
                                         (inv.data && !inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7)) ? <Settings2 className="text-amber-500 animate-pulse" /> :
                                         <FileText className="text-blue-500" />}
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2">
                                            <h4 className="font-bold text-slate-800">{inv.file.name}</h4>
                                            {inv.data && !inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7) && (
                                                <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[10px] font-bold rounded uppercase tracking-tighter border border-amber-200">Requiere Identificación</span>
                                            )}
                                        </div>
                                        {inv.data ? (
                                            <p className="text-sm font-medium text-slate-500">{inv.data.clientCode} - {inv.data.clientName} | {inv.data.date}</p>
                                        ) : (
                                            <p className="text-sm font-medium text-slate-400">{(inv.file.size / 1024).toFixed(1)} KB</p>
                                        )}
                                    </div>
                                    {inv.data && (
                                        <div className="text-right px-8">
                                            <span className="block text-xl font-bold text-slate-900 font-mono">${inv.data.total.toLocaleString('es-AR', {minimumFractionDigits: 2})}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="flex items-center gap-4">
                                    {inv.status === 'success' && <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-full">{inv.saleId}</span>}
                                    {inv.status === 'error' && <span className="px-3 py-1 bg-red-100 text-red-800 font-bold text-[10px] rounded-xl max-w-sm" title={inv.errorMsg}>{inv.errorMsg}</span>}
                                    <button onClick={(e) => { e.stopPropagation(); removeInvoice(inv.id); }} className="p-2 text-slate-400 hover:text-red-500 transition-colors">
                                        <Trash2 size={20} />
                                    </button>
                                </div>
                            </div>

                            {/* Card Expanded Content */}
                            {inv.isExpanded && inv.data && (
                                <div className="p-0 animate-in slide-in-from-top-2 duration-300">
                                    <div className="bg-blue-50/30 p-4 border-b border-slate-100 flex flex-col gap-2">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-4 text-blue-800">
                                                <span className="text-xs font-bold uppercase tracking-wider">Ref ID:</span>
                                                <input 
                                                    className="bg-white border border-blue-200 rounded px-2 py-1 text-sm font-mono font-bold w-48 text-blue-900 outline-none focus:border-blue-500"
                                                    value={inv.externalReceipt || ''}
                                                    onChange={e => updateInvoice(inv.id, { externalReceipt: e.target.value })}
                                                />
                                            </div>
                                            <div className="flex items-center gap-2 text-blue-800">
                                                <input type="checkbox" checked={inv.noIdRequired} onChange={e => updateInvoice(inv.id, { noIdRequired: e.target.checked })} />
                                                <span className="text-xs font-bold uppercase tracking-wider">No lleva DNI/CUIT</span>
                                            </div>
                                            <div className="flex items-center gap-2 text-blue-800">
                                                <span className="text-xs font-bold uppercase tracking-wider">CUIT/DNI:</span>
                                                <input 
                                                    className="bg-white border border-blue-200 rounded px-2 py-1 text-sm font-mono font-bold w-48 text-blue-900 outline-none focus:border-blue-500"
                                                    value={inv.customerDni || ''}
                                                    placeholder="Ingrese DNI o CUIT"
                                                    disabled={inv.noIdRequired}
                                                    onChange={e => updateInvoice(inv.id, { customerDni: e.target.value })}
                                                />
                                            </div>
                                        </div>
                                        {/* DEBUG INFO SI FALLA AR017 */}
                                        {inv.data?.rawTextPreview && !inv.externalReceipt?.startsWith('AR017') && (
                                            <div className="mt-2 text-[8px] font-mono text-slate-400 bg-slate-100 p-2 rounded max-h-16 overflow-y-auto w-full break-all">
                                                <strong className="text-rose-500 block mb-1">Muestra de texto leído (El código no se encontró aquí):</strong>
                                                {inv.data.rawTextPreview}
                                            </div>
                                        )}
                                    </div>

                                    <table className="w-full text-left bg-white">
                                        <thead>
                                            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                                                <th className="p-3 pl-6">SKU</th>
                                                <th className="p-3 text-center">Cant</th>
                                                <th className="p-3 text-right">Precio Un</th>
                                                <th className="p-3 text-right pr-6">Subtotal</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {inv.data.items.map((i: any, idx: number) => (
                                                <tr key={idx} className="border-b border-slate-50">
                                                    <td className="p-3 pl-6 font-mono text-xs font-bold text-slate-600">{i.article_code} - {i.article_name}</td>
                                                    <td className="p-3 text-center font-bold">{i.quantity}</td>
                                                    <td className="p-3 text-right font-medium">${i.unit_price.toLocaleString('es-AR', {minimumFractionDigits: 2})}</td>
                                                    <td className="p-3 text-right pr-6 font-bold text-slate-900">${i.subtotal.toLocaleString('es-AR', {minimumFractionDigits: 2})}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>

                                    {inv.status !== 'success' && (
                                        <div className="bg-slate-50 p-4 flex justify-between items-center border-t border-slate-200">
                                            <div className="flex items-center gap-6">
                                                <div>
                                                    <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1">Medio Pago</label>
                                                    <select value={inv.payMethod} onChange={e => updateInvoice(inv.id, { payMethod: e.target.value as any })} className="bg-white border border-slate-300 rounded p-1.5 text-sm font-bold w-32">
                                                        <option value="Card">Electrónico</option>
                                                        <option value="Cash">Efectivo</option>
                                                    </select>
                                                </div>
                                                

                                                <div className="flex items-center gap-2">
                                                    <input type="checkbox" checked={inv.noIdRequired} onChange={e => updateInvoice(inv.id, { noIdRequired: e.target.checked })} />
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">No lleva DNI</span>
                                                </div>
                                                {!inv.noIdRequired && (
                                                    <div>
                                                        <label className="block text-[10px] text-red-500 font-bold uppercase mb-1 flex items-center gap-1">DNI del Cliente</label>
                                                        <input 
                                                            placeholder="Ingrese DNI" 
                                                            value={inv.customerDni || ''} 
                                                            onChange={e => updateInvoice(inv.id, { customerDni: e.target.value })} 
                                                            className="w-32 bg-white text-red-700 border border-red-300 rounded p-1.5 text-sm font-bold" 
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                            
                                            <button 
                                                onClick={() => submitInvoice(inv.id)}
                                                disabled={inv.status === 'submitting' || (!inv.noIdRequired && (inv.customerDni?.length || 0) < 7)}
                                                className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                                            >
                                                {inv.status === 'submitting' ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
                                                FACTURAR INDIVIDUAL
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

