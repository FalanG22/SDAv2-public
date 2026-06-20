import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Truck, Calendar, List, X, FileText, ShoppingCart, Package } from 'lucide-react';

interface PrintableRemitoProps {
    remitoId: number;
    source?: string;
    onClose: () => void;
}

const PrintableRemito = ({ remitoId, source = 'ManualRemito', onClose }: PrintableRemitoProps) => {
    const [selectedRemito, setSelectedRemito] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchRemito();
    }, [remitoId]);

    const fetchRemito = async () => {
        setLoading(true);
        try {
            const endpoint = source === 'ManualRemito' ? `/purchases/manual-remitos/${remitoId}` : `/purchases/${remitoId}`;
            const res = await api.get(endpoint);
            
            // Normalize data for Purchases
            let normalizedData = res.data;
            if (source === 'Purchase') {
               normalizedData = {
                  ...res.data,
                  remitonumber: res.data.remitonumber || res.data.remitoNumber || res.data.docnumber,
                  docdate: res.data.docdate || res.data.docDate,
                  status: 'Finalizado',
                  source: 'Purchase',
                  linked_invoice_number: res.data.docnumber
               };
            }
            
            setSelectedRemito(normalizedData);
        } catch (e) {
            console.error('Error al cargar detalle del remito:', e);
            alert('Error al cargar detalle del remito');
            onClose();
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md">
                <div className="bg-white rounded-[40px] p-20 text-center animate-pulse">
                    <Truck size={48} className="text-orange-500 mx-auto mb-4 animate-bounce" />
                    <p className="text-slate-400 font-black uppercase tracking-widest text-xs">Cargando Remito...</p>
                </div>
            </div>
        );
    }

    if (!selectedRemito) return null;

    return (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-white rounded-[40px] shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
                <div className="bg-orange-600 p-8 text-white flex justify-between items-center shrink-0">
                    <div>
                        <h2 className="text-2xl font-black uppercase tracking-tight">Detalle del Remito (RR)</h2>
                        <p className="text-orange-100 font-bold text-sm tracking-widest flex items-center gap-2 mt-1">
                            <span>#{selectedRemito.remitonumber || selectedRemito.remitoNumber}</span>
                            <span>â€¢</span>
                            <span>{selectedRemito.provider_name}</span>
                        </p>
                    </div>
                    <button onClick={onClose} className="bg-white/10 hover:bg-white/20 p-4 rounded-2xl transition font-black text-xs uppercase tracking-widest">
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-10 space-y-10">
                    <section className="grid grid-cols-2 md:grid-cols-4 gap-8 border-b border-slate-100 pb-10">
                        <div className="space-y-1">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Fecha Remito</span>
                            <div className="flex items-center gap-2 text-slate-700 font-bold">
                                <Calendar size={16} className="text-orange-500" />
                                {new Date(selectedRemito.docdate || selectedRemito.docDate).toLocaleDateString()}
                            </div>
                        </div>
                        <div className="space-y-1">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Estado</span>
                            <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full ${selectedRemito.status === 'Pending' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>
                                    {selectedRemito.status === 'Pending' ? 'Pendiente Factura' : 'Vinculado a Factura'}
                                </span>
                            </div>
                        </div>
                        <div className="space-y-1">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Flete Prorrateado</span>
                            <div className="flex items-center gap-2 text-slate-700 font-bold">
                                <Truck size={16} className="text-orange-500" />
                                ${Number(selectedRemito.freight || 0).toLocaleString()}
                            </div>
                        </div>
                        <div className="space-y-1">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">VÃ­nculo OC</span>
                            <div className="flex items-center gap-2 text-slate-700 font-bold">
                                <ShoppingCart size={16} className="text-orange-500" />
                                {selectedRemito.poid ? `#${selectedRemito.poid}` : 'Directo'}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                            <List size={14} className="text-orange-500" /> ArtÃ­culos Recibidos
                        </h3>
                        <div className="bg-slate-50/50 rounded-3xl p-2 border border-slate-100 overflow-hidden">
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">
                                        <th className="px-4 py-2">ArtÃ­culo / Variante</th>
                                        <th className="px-4 py-2 text-center">Cantidad</th>
                                        <th className="px-4 py-2 text-right">Costo Unit. (Pactado)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {selectedRemito.items?.map((it: any, i: number) => (
                                        <tr key={i}>
                                            <td className="px-4 py-2 text-sm font-bold text-slate-700">{it.description}</td>
                                            <td className="px-4 py-2 text-center text-sm font-black text-slate-600">{it.quantity || it.qty}</td>
                                            <td className="px-4 py-2 text-right text-sm font-bold text-slate-400">
                                                ${Number(it.unitprice || it.unitPrice || 0).toLocaleString()}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {(selectedRemito.linked_invoice_number || selectedRemito.notes) && (
                        <section className="grid md:grid-cols-2 gap-8">
                            {selectedRemito.linked_invoice_number && (
                                <div className="space-y-2">
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Factura Vinculada</span>
                                    <div className="bg-emerald-50 text-emerald-700 p-4 rounded-2xl flex items-center gap-3 font-black text-xs border border-emerald-100 uppercase tracking-widest">
                                        <FileText size={18} /> {selectedRemito.linked_invoice_number}
                                    </div>
                                </div>
                            )}
                            <div className="space-y-2">
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Observaciones</span>
                                <div className="bg-slate-50 rounded-2xl p-6 text-slate-500 text-sm italic border border-slate-100">
                                    {selectedRemito.notes || 'Sin observaciones.'}
                                </div>
                            </div>
                        </section>
                    )}
                </div>
                
                <div className="p-8 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
                     <button
                        onClick={() => window.print()}
                        className="bg-slate-900 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-xl hover:bg-slate-800 transition-all flex items-center gap-3 active:scale-95"
                    >
                        Imprimir / Descargar <FileText size={18} />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PrintableRemito;
