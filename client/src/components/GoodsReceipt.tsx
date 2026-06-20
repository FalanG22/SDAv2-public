import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Package, Search, ChevronRight, CheckCircle2, AlertCircle, ArrowLeft, RefreshCw, Truck } from 'lucide-react';

const GoodsReceipt = () => {
    const [pending, setPending] = useState<any[]>([]);
    const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);

    // Delivery state
    const [deliveryItems, setDeliveryItems] = useState<any[]>([]);

    useEffect(() => {
        fetchPending();
    }, []);

    const fetchPending = async () => {
        setLoading(true);
        try {
            const res = await api.get('/purchases/pending-deliveries');
            setPending(res.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectPurchase = (p: any) => {
        setSelectedPurchase(p);
        // Initialize delivery items with full pending quantity by default
        const items = p.items.map((it: any) => ({
            itemId: it.id,
            description: it.description,
            variantId: it.variantId,
            inputId: it.inputId,
            unitPrice: it.unitPrice,
            ordered: it.quantity,
            received: it.received,
            pending: Number(it.quantity) - Number(it.received),
            qtyToReceive: Number(it.quantity) - Number(it.received)
        }));
        setDeliveryItems(items);
    };

    const handleUpdateQty = (idx: number, val: string) => {
        const newItems = [...deliveryItems];
        const num = Number(val);
        if (num > newItems[idx].pending) {
            alert('La cantidad no puede superar lo pendiente');
            return;
        }
        newItems[idx].qtyToReceive = num;
        setDeliveryItems(newItems);
    };

    const handleConfirm = async () => {
        if (!selectedPurchase) return;
        setProcessing(true);
        try {
            await api.post('/purchases/receive-delivery', {
                purchaseId: selectedPurchase.purchase_id,
                items: deliveryItems.filter(i => i.qtyToReceive > 0)
            });
            alert('Stock actualizado con éxito');
            setSelectedPurchase(null);
            fetchPending();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al procesar el ingreso');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <div className="space-y-5 animate-in fade-in duration-500">
            <header className="flex items-center justify-between">
                <div>
                    <h1 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <Package size={20} className="text-emerald-600" /> Recepción de Mercadería
                    </h1>
                    <p className="text-gray-400 text-sm font-medium mt-1">Gestione el ingreso físico de órdenes con entrega posterior</p>
                </div>
                {selectedPurchase && (
                    <button
                        onClick={() => setSelectedPurchase(null)}
                        className="flex items-center gap-2 text-slate-400 hover:text-slate-800 font-bold transition-all text-sm uppercase tracking-widest"
                    >
                        <ArrowLeft size={16} /> Volver al listado
                    </button>
                )}
            </header>

            {!selectedPurchase ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {loading ? (
                        <div className="col-span-full h-64 flex flex-col items-center justify-center text-slate-300 gap-4">
                            <RefreshCw size={24} className="animate-spin" />
                            <span className="font-bold uppercase tracking-widest text-xs">Buscando Facturas Pendientes...</span>
                        </div>
                    ) : pending.length === 0 ? (
                        <div className="col-span-full bg-white rounded-2xl p-20 border-2 border-dashed border-slate-100 flex flex-col items-center text-center">
                            <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-200 mb-4">
                                <Search size={20} />
                            </div>
                            <h3 className="font-bold text-slate-400 uppercase tracking-widest mb-1">No hay entregas pendientes</h3>
                            <p className="text-slate-300 text-sm italic">Todas las compras cargadas como 'Posterior' han sido recibidas.</p>
                        </div>
                    ) : (
                        pending.map(p => (
                            <div
                                key={p.purchase_id}
                                className="bg-white rounded-2xl p-5 shadow-xl shadow-slate-200/50 border border-slate-100 hover:border-emerald-500/50 transition-all cursor-pointer group relative overflow-hidden"
                                onClick={() => handleSelectPurchase(p)}
                            >
                                <div className="absolute top-0 right-0 p-5 opacity-5 group-hover:opacity-10 transition-opacity">
                                    <Truck size={120} />
                                </div>
                                <div className="flex items-center justify-between mb-4">
                                    <span className="text-[10px] font-bold uppercase tracking-widest bg-emerald-50 text-emerald-600 px-3 py-1 rounded-full">Pendiente</span>
                                    <span className="text-xs font-bold text-slate-400">{new Date(p.docdate).toLocaleDateString()}</span>
                                </div>
                                <h4 className="text-lg font-bold text-slate-800 mb-1">{p.provider_name}</h4>
                                <p className="text-sm font-mono text-slate-400 mb-4">{p.docnumber}</p>

                                <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-bold text-slate-300 uppercase">Items Pendientes</span>
                                        <span className="font-bold text-slate-700">{p.items.length} Tipos</span>
                                    </div>
                                    <div className="w-10 h-10 bg-slate-50 group-hover:bg-emerald-500 group-hover:text-white rounded-xl flex items-center justify-center transition-all">
                                        <ChevronRight size={16} />
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            ) : (
                <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden animate-in slide-in-from-right-8 duration-500">
                    <div className="p-5 bg-slate-900 text-white flex justify-between items-center">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center">
                                <RefreshCw size={16} />
                            </div>
                            <div>
                                <h2 className="text-base font-bold">Procesar Ingreso de Mercadería</h2>
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Factura: {selectedPurchase.docnumber} | Proveedor: {selectedPurchase.provider_name}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="text-right">
                                <span className="text-[10px] font-bold text-slate-500 uppercase block">Total de Items</span>
                                <span className="text-2xl font-bold font-mono">{deliveryItems.length}</span>
                            </div>
                            <button
                                onClick={handleConfirm}
                                disabled={processing}
                                className="bg-emerald-500 hover:bg-emerald-600 px-5 py-3 rounded-xl font-bold text-sm uppercase tracking-widest shadow-xl shadow-emerald-900/50 transition-all active:scale-95 disabled:opacity-50"
                            >
                                {processing ? 'PROCESANDO...' : 'CONFIRMAR INGRESO'}
                            </button>
                        </div>
                    </div>

                    <div className="p-5 overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">
                                    <th className="p-4">Descripción del Artículo</th>
                                    <th className="p-4 text-center">Pedido</th>
                                    <th className="p-4 text-center">Ya Recibido</th>
                                    <th className="p-4 text-center bg-emerald-50 text-emerald-600 rounded-t-2xl">Pendiente</th>
                                    <th className="p-4 w-48 text-center">Ingresar Ahora</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {deliveryItems.map((it, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="p-4">
                                            <div className="flex flex-col">
                                                <span className="text-sm font-bold text-slate-800">{it.description}</span>
                                                <span className="text-[10px] font-bold text-slate-400 uppercase font-mono">{it.variantId ? 'Variante: ' + it.variantId : 'Sin ID'}</span>
                                            </div>
                                        </td>
                                        <td className="p-4 text-center font-bold text-slate-400">{it.ordered}</td>
                                        <td className="p-4 text-center font-bold text-slate-400">{it.received}</td>
                                        <td className="p-4 text-center font-bold text-emerald-600 bg-emerald-50/30">{it.pending}</td>
                                        <td className="p-4">
                                            <input
                                                type="number"
                                                className="w-full p-2.5 bg-white border-2 border-emerald-100 rounded-2xl outline-none focus:border-emerald-500 font-bold text-center text-emerald-700 transition-all shadow-sm"
                                                value={it.qtyToReceive}
                                                onChange={e => handleUpdateQty(idx, e.target.value)}
                                                max={it.pending}
                                                min={0}
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="p-5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-3 text-emerald-600">
                            <AlertCircle size={16} />
                            <p className="text-xs font-bold leading-relaxed">
                                Al confirmar el ingreso, el stock se incrementará automáticamente en los depósitos seleccionados.<br />
                                Si solo recibe una parte, el comprobante quedará habilitado para futuros ingresos.
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <CheckCircle2 size={16} className="text-slate-300" />
                            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Validación de Cantidad Activa</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GoodsReceipt;

