import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Lock, Unlock, AlertCircle, RefreshCw, Send, DollarSign, Tag, FileText, CheckCircle2, ArrowRight } from 'lucide-react';

interface CashManagementProps {
    onShiftVerified: (hasShift: boolean) => void;
}

export const CashManagement: React.FC<CashManagementProps> = ({ onShiftVerified }) => {
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState<any>(null);
    const [openingBalance, setOpeningBalance] = useState('');
    
    // Withdraw states
    const [showWithdraw, setShowWithdraw] = useState(false);
    const [wAmount, setWAmount] = useState('');
    const [wCategory, setWCategory] = useState('');
    const [wNotes, setWNotes] = useState('');
    
    // Close states
    const [showClose, setShowClose] = useState(false);
    const [realBalance, setRealBalance] = useState('');
    const [digitalReal, setDigitalReal] = useState('');
    const [closeError, setCloseError] = useState<any>(null);
    const [justification, setJustification] = useState('');

    const [statusError, setStatusError] = useState(false);

    useEffect(() => {
        checkStatus();
    }, []);

    const checkStatus = async () => {
        setLoading(true);
        setStatusError(false);
        try {
            const res = await api.get('/dailycash/status');
            setStatus(res.data);
            
            // If strictly managed and no shift, user cannot pass
            if (res.data.isStrict && !res.data.shift) {
                onShiftVerified(false);
            } else {
                onShiftVerified(true);
            }
        } catch(e) {
            console.error(e);
            setStatusError(true);
            onShiftVerified(false); // Default deny if API fails
        } finally {
            setLoading(false);
        }
    };

    const handleOpenShift = async () => {
        if (!openingBalance || Number(openingBalance) < 0) return alert('Ingrese un fondo inicial válido');
        try {
            await api.post('/dailycash/open', { openingBalance: Number(openingBalance) });
            checkStatus();
        } catch(e: any) {
            alert(e.response?.data?.error || 'Error al abrir caja');
        }
    };

    const handleWithdraw = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!wAmount || !wCategory) return alert('Monto y categoría requeridos');
        try {
            await api.post('/dailycash/withdraw', { 
                amount: Number(wAmount), 
                category: wCategory, 
                notes: wNotes 
            });
            alert('Retiro registrado correctamente');
            setShowWithdraw(false);
            setWAmount(''); setWCategory(''); setWNotes('');
        } catch(e: any) {
            alert(e.response?.data?.error || 'Error al registrar retiro');
        }
    };

    const handleCloseShift = async (force: boolean = false) => {
        try {
            const res = await api.post('/dailycash/close', {
                realBalance: Number(realBalance),
                digitalReal: Number(digitalReal || 0),
                justification: justification,
                force
            });
            alert('Turno cerrado correctamente. PDF enviado a supervisores.');
            setShowClose(false);
            setRealBalance(''); setDigitalReal(''); setJustification(''); setCloseError(null);
            checkStatus();
        } catch(e: any) {
            if (e.response?.data?.requiresJustification) {
                setCloseError(e.response.data);
            } else {
                alert(e.response?.data?.error || 'Error al cerrar caja');
            }
        }
    };

    if (loading) return null;

    if (statusError) {
        return (
            <div className="fixed inset-0 bg-slate-900 z-[9999] flex flex-col items-center justify-center p-4">
                <div className="bg-white max-w-md w-full p-8 rounded-3xl shadow-2xl animate-in zoom-in duration-300 text-center">
                    <AlertCircle size={48} className="text-red-500 mx-auto mb-4" />
                    <h2 className="text-2xl font-bold text-slate-800 mb-2">Error de Conexión</h2>
                    <p className="text-slate-500 font-medium">No se pudo verificar el estado de la caja con el servidor. Actualice la página.</p>
                </div>
            </div>
        );
    }

    // Strict Mode: Block if no shift
    if (status?.isStrict && !status?.shift) {
        return (
            <div className="fixed inset-0 bg-slate-900 z-[9999] flex flex-col items-center justify-center p-4">
                <div className="bg-white max-w-md w-full p-8 rounded-3xl shadow-2xl animate-in zoom-in duration-300">
                    <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-6 mx-auto">
                        <Lock size={32} />
                    </div>
                    <h2 className="text-2xl font-bold text-center text-slate-800 mb-2">Caja Cerrada</h2>
                    <p className="text-center text-slate-500 mb-8 font-medium">El Protocolo Estricto requiere abrir un turno de caja para operar el Punto de Venta.</p>
                    
                    <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Fondo Inicial (Cambio en Gaveta)</label>
                    <div className="relative mb-8">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input 
                            type="number" 
                            className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl py-4 pl-12 pr-4 text-xl font-bold text-slate-700 outline-none focus:border-blue-500 transition-colors"
                            placeholder="0.00"
                            value={openingBalance}
                            onChange={e => setOpeningBalance(e.target.value)}
                            autoFocus
                        />
                    </div>
                    
                    <button 
                        onClick={handleOpenShift}
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2"
                    >
                        <Unlock size={20} /> ABRIR CAJA
                    </button>
                </div>
            </div>
        );
    }

    return (
        <>
            {/* Action Buttons for Topbar */}
            <div className="flex items-center gap-2">
                <button 
                    onClick={() => setShowWithdraw(true)}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 text-xs font-bold rounded-lg border border-slate-600 flex items-center gap-2 transition-colors"
                >
                    <RefreshCw size={14} /> RETIRO
                </button>
                
                {status?.isStrict && status?.shift && (
                    <button 
                        onClick={() => setShowClose(true)}
                        className="bg-rose-500 hover:bg-rose-600 text-white px-4 py-2 text-xs font-bold rounded-lg shadow-md flex items-center gap-2 transition-all"
                    >
                        <Lock size={14} /> CERRAR CAJA
                    </button>
                )}
            </div>

            {/* WITHDRAW MODAL */}
            {showWithdraw && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <form onSubmit={handleWithdraw} className="bg-white max-w-md w-full p-6 rounded-3xl shadow-2xl animate-in zoom-in slide-in-from-bottom-4">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><RefreshCw size={24} className="text-blue-500" /> Registrar Egreso</h2>
                            <button type="button" onClick={() => setShowWithdraw(false)} className="text-slate-400 hover:text-red-500">✕</button>
                        </div>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Monto a retirar ($)</label>
                                <input required type="number" step="0.01" value={wAmount} onChange={e=>setWAmount(e.target.value)} className="w-full p-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-xl outline-none focus:border-blue-500" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Categoría</label>
                                <select required value={wCategory} onChange={e=>setWCategory(e.target.value)} className="w-full p-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-slate-700 outline-none focus:border-blue-500">
                                    <option value="">Seleccione...</option>
                                    <option value="Pago Proveedor">Pago a Proveedor</option>
                                    <option value="Viáticos">Viáticos / Comida</option>
                                    <option value="Limpieza">Limpieza / Insumos</option>
                                    <option value="Sueldos">Adelanto Sueldos</option>
                                    <option value="Otros">Otros</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Comentarios</label>
                                <input value={wNotes} onChange={e=>setWNotes(e.target.value)} className="w-full p-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-medium outline-none focus:border-blue-500" placeholder="Opcional..." />
                            </div>
                            
                            <button type="submit" className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition-colors mt-4 shadow-lg shadow-blue-200">
                                GUARDAR RETIRO
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* BLIND CLOSE MODAL */}
            {showClose && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex flex-col items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white max-w-lg w-full p-8 rounded-[2rem] shadow-2xl animate-in zoom-in slide-in-from-bottom-8">
                        <div className="w-16 h-16 bg-slate-100 text-slate-800 rounded-full flex items-center justify-center mb-6 mx-auto shadow-inner">
                            <Lock size={32} />
                        </div>
                        <h2 className="text-3xl font-bold text-center text-slate-800 mb-2 uppercase tracking-tighter">Arqueo Ciego</h2>
                        <p className="text-center text-slate-500 mb-8 font-medium">Cuente el dinero físico en la caja e ingrese el total exacto.</p>

                        {!closeError ? (
                            <div className="space-y-6">
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Efectivo Físico Contado ($)</label>
                                    <input 
                                        type="number" step="0.01" 
                                        className="w-full bg-slate-50 border-2 border-slate-200 rounded-2xl py-4 px-6 text-2xl font-bold text-emerald-700 outline-none focus:border-emerald-500 transition-colors text-center"
                                        placeholder="0.00"
                                        value={realBalance} onChange={e=>setRealBalance(e.target.value)}
                                        autoFocus
                                    />
                                </div>
                                
                                {status?.isAuditDigital && (
                                    <div>
                                        <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Lotes Tarjetas / Transferencias ($)</label>
                                        <input 
                                            type="number" step="0.01" 
                                            className="w-full bg-slate-50 border-2 border-slate-200 rounded-2xl py-4 px-6 text-xl font-bold text-blue-700 outline-none focus:border-blue-500 transition-colors text-center"
                                            placeholder="0.00"
                                            value={digitalReal} onChange={e=>setDigitalReal(e.target.value)}
                                        />
                                    </div>
                                )}
                                
                                <div className="flex gap-4 pt-4">
                                    <button onClick={() => setShowClose(false)} className="flex-1 py-4 font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition-colors">Cancelar</button>
                                    <button onClick={() => handleCloseShift(false)} className="flex-[2] bg-slate-900 text-white font-bold py-4 rounded-xl shadow-xl hover:bg-black transition-colors">VERIFICAR Y CERRAR</button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-6 animate-in slide-in-from-right-4">
                                <div className="bg-rose-50 p-4 rounded-xl border border-rose-200 text-center">
                                    <AlertCircle className="text-rose-500 mx-auto mb-2" size={32} />
                                    <h3 className="text-rose-800 font-bold text-lg">Diferencia de Caja Detectada</h3>
                                    <p className="text-rose-600 font-medium text-sm mt-1">Efectivo: <b className="font-mono">{closeError.delta > 0 ? '+' : ''}${closeError.delta.toFixed(2)}</b></p>
                                    {status?.isAuditDigital && <p className="text-rose-600 font-medium text-sm">Digital: <b className="font-mono">{closeError.digitalDelta > 0 ? '+' : ''}${closeError.digitalDelta.toFixed(2)}</b></p>}
                                </div>
                                
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Justificación Obligatoria</label>
                                    <textarea 
                                        className="w-full bg-slate-50 border-2 border-rose-200 focus:border-rose-500 rounded-xl p-4 font-medium text-slate-800 outline-none h-24 resize-none transition-colors"
                                        placeholder="Explique el motivo del faltante o sobrante..."
                                        value={justification} onChange={e=>setJustification(e.target.value)}
                                        autoFocus
                                    />
                                </div>
                                
                                <div className="flex gap-4">
                                    <button onClick={() => setCloseError(null)} className="flex-1 py-4 font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition-colors">Recontar</button>
                                    <button onClick={() => handleCloseShift(true)} className="flex-[2] bg-rose-600 text-white font-bold py-4 rounded-xl shadow-xl shadow-rose-200 hover:bg-rose-700 transition-colors flex items-center justify-center gap-2">
                                        <ArrowRight size={18} /> CONFIRMAR CIERRE
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
};
