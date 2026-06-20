import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { MapPin, X, AlertCircle, Save, CheckCircle2 } from 'lucide-react';

interface StorageLocationModalProps {
    isOpen: boolean;
    items: { variantId?: number; inputId?: number; sku?: string; description: string; qty: number }[];
    onClose: () => void;
    onSuccess: () => void;
}

const StorageLocationModal: React.FC<StorageLocationModalProps> = ({ isOpen, items, onClose, onSuccess }) => {
    const [locations, setLocations] = useState<any[]>([]);
    const [assignments, setAssignments] = useState<{ [key: number]: number }>({});
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        if (isOpen) {
            fetchLocations();
            // Assign default empty structure
            const initial: any = {};
            items.forEach((it, idx) => {
                initial[idx] = '';
            });
            setAssignments(initial);
            setSuccess(false);
            setError(null);
        }
    }, [isOpen, items]);

    const fetchLocations = async () => {
        try {
            const res = await api.get('/logistics/locations');
            setLocations(res.data);
        } catch (err) {
            console.error('Error fetching locations:', err);
        }
    };

    const handleAssign = (index: number, locationId: number) => {
        setAssignments(prev => ({ ...prev, [index]: locationId }));
    };

    const handleSubmit = async () => {
        setError(null);
        
        // Validar que todos tienen ubicacion
        for (let i = 0; i < items.length; i++) {
            if (!assignments[i]) {
                setError('Por favor asigne una ubicación a todos los artículos.');
                return;
            }
        }

        setLoading(true);
        try {
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const location_id = assignments[i];
                
                await api.post('/logistics/storage', {
                    location_id,
                    variant_id: item.variantId || null,
                    input_id: item.inputId || null,
                    sku: item.sku,
                    quantity: item.qty
                });
            }
            
            setSuccess(true);
            setTimeout(() => {
                onSuccess();
            }, 2000);
            
        } catch (err: any) {
            setError(err.response?.data?.error || 'Error al guardar stock en WMS.');
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    if (success) {
        return (
            <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
                <div className="bg-white rounded-[40px] shadow-2xl max-w-sm w-full p-10 flex flex-col items-center text-center">
                    <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mb-8">
                        <CheckCircle2 size={48} className="text-green-600" />
                    </div>
                    <h2 className="text-xl font-bold text-slate-800 mb-2">¡Stock Ubicado!</h2>
                    <p className="text-slate-500 font-bold text-sm">Los artículos ya están en el WMS listos para Picking.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-white w-full max-w-3xl rounded-[40px] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
                <div className="bg-slate-900 p-8 text-white flex justify-between items-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-10">
                        <MapPin size={120} />
                    </div>
                    <div className="relative z-10">
                        <h2 className="text-2xl font-bold uppercase tracking-tight">Resolver Stock Físico (WMS)</h2>
                        <p className="text-slate-400 font-bold text-sm tracking-widest mt-1">
                            Asigne un estante o pasillo a cada artículo recibido
                        </p>
                    </div>
                    <button onClick={onClose} className="bg-white/10 hover:bg-white/20 p-3 rounded-2xl relative z-10 transition">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-8 overflow-y-auto max-h-[60vh] bg-slate-50">
                    {error && (
                        <div className="mb-6 p-4 bg-red-50 text-red-600 rounded-2xl border border-red-100 flex items-center gap-3 font-bold text-sm">
                            <AlertCircle size={20} className="shrink-0" />
                            {error}
                        </div>
                    )}

                    <div className="space-y-4">
                        {items.map((item, idx) => (
                            <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-4 justify-between hover:border-slate-300 transition shadow-sm">
                                <div className="flex-1">
                                    <h4 className="font-bold text-slate-800 text-sm">{item.description}</h4>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                                        REF: {item.variantId || item.sku || 'S/D'} | CANTI: {item.qty}
                                    </p>
                                </div>
                                <div className="w-full md:w-64 shrink-0">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-1 block">
                                        Ubicación Faltante
                                    </label>
                                    <select
                                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-indigo-500 focus:ring-1 ring-indigo-500 transition-all"
                                        value={assignments[idx] || ''}
                                        onChange={(e) => handleAssign(idx, Number(e.target.value))}
                                    >
                                        <option value="">Seleccione Ubicación...</option>
                                        {locations.map(loc => (
                                            <option key={loc.id} value={loc.id}>
                                                {loc.code} - {loc.name} ({loc.warehouse_name})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="p-6 bg-white border-t border-slate-100 flex justify-end gap-3">
                    <button 
                        onClick={onClose} 
                        className="px-6 py-3 rounded-2xl font-bold text-xs uppercase tracking-widest text-slate-500 hover:bg-slate-100 transition"
                    >
                        OMITIR POR AHORA
                    </button>
                    <button 
                        onClick={handleSubmit}
                        disabled={loading}
                        className="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition flex items-center gap-2 disabled:opacity-50"
                    >
                        {loading ? 'GUARDANDO...' : <><Save size={16} /> CONFIRMAR UBICACIONES</>}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default StorageLocationModal;

