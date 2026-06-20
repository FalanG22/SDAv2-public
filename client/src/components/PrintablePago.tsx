import { useEffect, useState } from 'react';
import { X, Printer, CheckCircle, Store, Link as LinkIcon, Mail } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../services/api';
import { useToast } from './Toast';

export default function PrintablePago({ data, onClose }: { data: any, onClose: () => void }) {
    const { showToast } = useToast();
    const [showEmailModal, setShowEmailModal] = useState(false);
    const [email, setEmail] = useState(data.proveedor.email || '');
    const [mensaje, setMensaje] = useState('Estimado proveedor, adjuntamos el comprobante de pago por las facturas pendientes.');
    const [sending, setSending] = useState(false);

    const handlePrint = () => {
        window.print();
    };

    const handleSendEmail = async () => {
        if (!email) {
            showToast('Ingrese un correo electrónico válido', 'error');
            return;
        }
        setSending(true);
        try {
            await api.post('/pagos/enviar-op', { email, mensaje, data });
            showToast('Orden de Pago enviada correctamente', 'success');
            setShowEmailModal(false);
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al enviar email', 'error');
        } finally {
            setSending(false);
        }
    };

    const fmtMoney = (n: number) => '$' + Number(n).toLocaleString('es-AR', {minimumFractionDigits: 2});

    return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-white w-[800px] max-w-full rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
                {/* Header Action Bar */}
                <div className="print:hidden p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-2xl shrink-0">
                    <div className="flex items-center gap-2 text-emerald-600 font-bold">
                        <CheckCircle size={20} />
                        Orden de Pago Generada Exitosamente
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={() => setShowEmailModal(true)} className="bg-white text-indigo-600 border border-indigo-100 shadow-sm px-4 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-50 transition-colors">
                            <Mail size={18} /> Enviar por Email
                        </button>
                        <button onClick={handlePrint} className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-700 transition-colors">
                            <Printer size={18} /> Imprimir OP
                        </button>
                        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-xl transition-colors">
                            <X size={20} />
                        </button>
                    </div>
                </div>

                {/* Printable Content */}
                <div className="p-10 overflow-y-auto flex-1 custom-scrollbar printable-area">
                    {/* Header */}
                    <div className="flex justify-between items-start mb-10 pb-8 border-b-2 border-slate-900">
                        <div>
                            <div className="flex items-center gap-3 mb-2">
                                <div className="w-12 h-12 bg-slate-900 text-white rounded-xl flex items-center justify-center">
                                    <Store size={24} />
                                </div>
                                <h1 className="text-3xl font-bold tracking-tighter text-slate-900">ORDEN DE PAGO</h1>
                            </div>
                            <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">Documento Oficial de Pago</p>
                        </div>
                        <div className="text-right">
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Orden N°</p>
                            <p className="text-2xl font-mono font-bold text-indigo-600 mb-2">{data.order_number}</p>
                            <p className="text-sm font-bold text-slate-500">{new Date().toLocaleDateString('es-AR', {year:'numeric', month:'long', day:'numeric'})}</p>
                        </div>
                    </div>

                    {/* Provider Info */}
                    <div className="bg-slate-50 p-6 rounded-2xl mb-8 border border-slate-100">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Pagamos a</p>
                        <div className="flex justify-between items-end">
                            <div>
                                <p className="text-2xl font-bold text-slate-800 tracking-tight">{data.proveedor.name}</p>
                                <p className="text-sm font-bold text-slate-500 mt-1">CUIT: {data.proveedor.taxid}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">La suma de pesos</p>
                                <p className="text-3xl font-bold text-slate-900 tracking-tighter">{fmtMoney(data.total)}</p>
                            </div>
                        </div>
                    </div>

                    {/* Facturas aplicadas */}
                    <div className="mb-8">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <LinkIcon size={14} /> Imputado a Comprobantes
                        </h3>
                        <table className="w-full text-left">
                            <thead>
                                <tr className="border-b-2 border-slate-200">
                                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Comprobante</th>
                                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Monto Aplicado</th>
                                    <th className="pb-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Saldo Restante</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {(data.facturas || []).map((f: any, i: number) => (
                                    <tr key={i}>
                                        <td className="py-4 font-bold text-slate-800">{f.docnumber || 'Saldo Inicial / Varios'}</td>
                                        <td className="py-4 font-bold text-emerald-600 text-right">{fmtMoney(f.monto_aplicado)}</td>
                                        <td className="py-4 font-bold text-slate-500 text-right">{fmtMoney(f.saldo_pendiente_restante)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Valores Emitidos */}
                    <div className="mb-10">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Detalle de Valores / Pagos Emitidos</h3>
                        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="p-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Método</th>
                                        <th className="p-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Referencia / Banco</th>
                                        <th className="p-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Importe</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(data.pagos || []).map((p: any, i: number) => (
                                        <tr key={i}>
                                            <td className="p-3 font-bold text-slate-700">{p.metodo}</td>
                                            <td className="p-3 font-mono text-sm text-slate-500">{p.referencia || '-'}</td>
                                            <td className="p-3 font-bold text-slate-900 text-right">{fmtMoney(p.monto)}</td>
                                        </tr>
                                    ))}
                                    {data.anticipo > 0 && (
                                        <tr>
                                            <td className="py-4 font-bold text-emerald-600 px-3">Anticipo / Saldo a Favor del Proveedor</td>
                                            <td className="py-4 font-bold text-slate-500 px-3">-</td>
                                            <td className="py-4 font-bold text-emerald-600 text-right px-3">{fmtMoney(data.anticipo)}</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Footer / Firmas */}
                    <div className="flex justify-between items-end pt-10 border-t border-slate-200">
                        <div className="flex items-center gap-4">
                            <QRCodeSVG value={`OP-${data.order_number}-${data.total}`} size={80} />
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Verificación Digital</p>
                                <p className="text-xs font-bold text-slate-500 max-w-[200px] leading-tight">Escanee este código QR para verificar la validez de este comprobante.</p>
                            </div>
                        </div>
                        <div className="text-center w-64">
                            <div className="border-b border-slate-400 h-10 mb-2"></div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Firma y Aclaración</p>
                        </div>
                    </div>
                </div>

                <style>{`
                    @media print {
                        body * { visibility: hidden; }
                        .printable-area, .printable-area * { visibility: visible; }
                        .printable-area { position: absolute; left: 0; top: 0; width: 100%; padding: 0 !important; }
                    }
                `}</style>
            </div>

            {/* Email Modal */}
            {showEmailModal && (
                <div className="fixed inset-0 z-[200] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                <Mail className="text-indigo-600" size={18} />
                                Enviar OP por Email
                            </h3>
                            <button onClick={() => setShowEmailModal(false)} className="text-slate-400 hover:text-slate-600">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div>
                                <label className="text-[10px] font-bold uppercase text-slate-400 tracking-widest mb-1 block">Email Destino</label>
                                <input 
                                    type="email" 
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    placeholder="ejemplo@proveedor.com"
                                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:border-indigo-400 transition-colors"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold uppercase text-slate-400 tracking-widest mb-1 block">Mensaje Adjunto</label>
                                <textarea 
                                    value={mensaje}
                                    onChange={e => setMensaje(e.target.value)}
                                    rows={4}
                                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:border-indigo-400 transition-colors resize-none"
                                />
                            </div>
                        </div>
                        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                            <button onClick={() => setShowEmailModal(false)} className="px-4 py-2 font-bold text-slate-500 hover:bg-slate-200 rounded-xl transition-colors">
                                Cancelar
                            </button>
                            <button 
                                onClick={handleSendEmail} 
                                disabled={sending || !email}
                                className={`px-6 py-2 rounded-xl font-bold flex items-center gap-2 transition-all ${sending || !email ? 'bg-indigo-300 text-white cursor-not-allowed' : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-md shadow-indigo-200'}`}
                            >
                                {sending ? (
                                    <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"/> Enviando...</>
                                ) : (
                                    <><Mail size={16} /> Enviar</>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
