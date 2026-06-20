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
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Cargando Remito...</p>
                </div>
            </div>
        );
    }

    if (!selectedRemito) return null;

    return (
        <div className="fixed inset-0 z-[5000] overflow-y-auto bg-slate-900/90 backdrop-blur-md animate-in fade-in duration-300 pt-10 pb-20 px-4 print:p-0 print:bg-white print:backdrop-blur-none">
            {/* Toolbar Superior */}
            <div className="max-w-[21cm] mx-auto mb-6 flex justify-between items-center print:hidden">
                <button onClick={onClose} className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white rounded-2xl font-bold text-xs uppercase tracking-widest transition-all flex items-center gap-2">
                    <X size={16} /> Cerrar
                </button>
                <div className="flex gap-3">
                    <button onClick={() => window.print()} className="px-6 py-3 bg-white text-slate-900 rounded-2xl font-bold text-xs uppercase tracking-[0.2em] shadow-xl hover:bg-slate-100 transition-all flex items-center gap-2 active:scale-95">
                        Imprimir A4 <FileText size={16} />
                    </button>
                </div>
            </div>

            {/* Contenedor del Documento A4 (Visible en pantalla y al imprimir) */}
            <div className="w-full max-w-[21cm] mx-auto bg-white min-h-[29.7cm] p-12 text-slate-900 shadow-2xl rounded-lg print:rounded-none print:shadow-none print:m-0 print:p-8">
                {/* Cabecera */}
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-8 mb-8">
                    <div className="flex items-center gap-4">
                        <div className="w-20 h-20 bg-slate-900 text-white rounded-2xl flex items-center justify-center">
                            <Truck size={40} />
                        </div>
                        <div>
                            <h1 className="text-3xl font-bold uppercase tracking-tighter text-slate-900">Remito de Recepción</h1>
                            <p className="text-lg font-bold text-slate-500 mt-1">Nº {selectedRemito.remitonumber || selectedRemito.remitoNumber}</p>
                        </div>
                    </div>
                    <div className="text-right flex flex-col items-end">
                        <div className="w-16 h-16 border-4 border-slate-900 flex items-center justify-center text-3xl font-bold mb-2 text-slate-900">R</div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Documento no válido como factura</p>
                    </div>
                </div>

                {/* Datos Principales */}
                <div className="grid grid-cols-2 gap-12 mb-12 bg-slate-50 p-6 rounded-2xl print:bg-transparent print:p-0">
                    <div>
                        <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Datos del Proveedor</h3>
                        <p className="text-xl font-bold uppercase text-slate-800">{selectedRemito.provider_name}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-6">
                        <div>
                            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Fecha</h3>
                            <p className="text-lg font-bold text-slate-700">{new Date(selectedRemito.docdate || selectedRemito.docDate).toLocaleDateString()}</p>
                        </div>
                        <div>
                            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Origen</h3>
                            <p className="text-lg font-bold text-slate-700">
                                {selectedRemito.items?.some((i:any) => i.poid) ? 'Órdenes de Compra (Múltiples)' : 'Directo / Sin OC'}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Tabla de Artículos */}
                <div className="mb-12">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b-2 border-slate-900 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                                <th className="py-4 px-2 w-24 text-center">Cant.</th>
                                <th className="py-4 px-2">Descripción del Artículo / Variante</th>
                                <th className="py-4 px-2 text-center">Depósito Ingreso</th>
                                <th className="py-4 px-2 text-center">Orden de Compra</th>
                                <th className="py-4 px-2 text-right">Costo Acordado</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {selectedRemito.items?.map((it: any, i: number) => (
                                <tr key={i} className="hover:bg-slate-50 transition-colors print:hover:bg-transparent">
                                    <td className="py-4 px-2 text-center text-lg font-bold text-slate-700 bg-slate-50/50 print:bg-transparent">{it.quantity || it.qty}</td>
                                    <td className="py-4 px-4 text-sm font-bold text-slate-800">{it.description}</td>
                                    <td className="py-4 px-2 text-center text-xs font-bold text-slate-600">
                                        {it.warehouse_name || (it.warehouse_id ? `Dep. #${it.warehouse_id}` : '-')}
                                    </td>
                                    <td className="py-4 px-2 text-center text-xs font-bold text-indigo-600">
                                        {it.po_number || it.po_number_label || (it.poid ? `#${it.poid}` : '-')}
                                    </td>
                                    <td className="py-4 px-2 text-sm font-mono text-right text-slate-500">${Number(it.unitprice || it.unitPrice || 0).toLocaleString()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Observaciones y Vínculos */}
                {(selectedRemito.linked_invoice_number || selectedRemito.notes) && (
                    <div className="grid grid-cols-2 gap-8 mb-12">
                        {selectedRemito.linked_invoice_number && (
                            <div className="bg-slate-50 p-4 rounded-xl print:bg-transparent print:p-0 print:border-b print:border-slate-200 print:rounded-none">
                                <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Factura Vinculada</h3>
                                <p className="text-sm font-bold text-slate-700 flex items-center gap-2">
                                    <FileText size={16} /> {selectedRemito.linked_invoice_number}
                                </p>
                            </div>
                        )}
                        {selectedRemito.notes && (
                            <div className="bg-slate-50 p-4 rounded-xl print:bg-transparent print:p-0 print:border-b print:border-slate-200 print:rounded-none">
                                <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Observaciones</h3>
                                <p className="text-sm font-medium text-slate-600 italic">{selectedRemito.notes}</p>
                            </div>
                        )}
                    </div>
                )}

                {/* Firmas */}
                <div className="grid grid-cols-2 gap-12 mt-32 pt-10 border-t-2 border-slate-100">
                    <div className="text-center">
                        <div className="border-b border-slate-400 w-64 mx-auto mb-2"></div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Firma Recepción (Empresa)</p>
                    </div>
                    <div className="text-center">
                        <div className="border-b border-slate-400 w-64 mx-auto mb-2"></div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Firma Entrega (Transporte/Proveedor)</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PrintableRemito;

