import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { X } from 'lucide-react';

interface BulkPaymentModalProps {
    onClose: () => void;
    onSuccess: () => void;
}

const BulkPaymentModal = ({ onClose, onSuccess }: BulkPaymentModalProps) => {
    const [providers, setProviders] = useState<any[]>([]);
    const [cajas, setCajas] = useState<any[]>([]);
    const [form, setForm] = useState({ providerId: '', amount: '', cajaId: '', paymentMethod: 'EFECTIVO', notes: '' });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [pRes, cRes] = await Promise.all([api.get('/providers'), api.get('/movimientos/cajas')]);
            setProviders(pRes.data.data || []);
            setCajas(cRes.data);
            if (cRes.data.length > 0) setForm(prev => ({ ...prev, cajaId: String(cRes.data[0].id) }));
        } catch (e) { console.error(e); }
    };

    const handlePay = async () => {
        try {
            await api.post('/purchases/bulk-pay', form);
            onSuccess();
        } catch (e: any) { alert(e.response?.data?.error || 'Error al procesar pago masivo'); }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[700]">
            <div className="bg-white p-6 rounded-lg w-full max-w-sm">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl font-bold">Pago Masivo</h2>
                    <button onClick={onClose}><X size={20}/></button>
                </div>
                <select className="w-full p-2 border rounded mb-4" value={form.providerId} onChange={e => setForm({...form, providerId: e.target.value})}>
                    <option value="">Seleccione Proveedor</option>
                    {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select className="w-full p-2 border rounded mb-4" value={form.cajaId} onChange={e => setForm({...form, cajaId: e.target.value})}>
                    {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                <input type="number" className="w-full p-2 border rounded mb-4" placeholder="Monto Total" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} />
                <button onClick={handlePay} className="w-full bg-emerald-600 text-white p-2 rounded">Confirmar Pago Masivo</button>
            </div>
        </div>
    );
};
export default BulkPaymentModal;
