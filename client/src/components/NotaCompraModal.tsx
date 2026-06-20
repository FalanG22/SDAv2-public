import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Save, AlertCircle, Package, DollarSign, X } from 'lucide-react';

interface NotaCompraModalProps {
    purchase: any;
    type: 'NC' | 'ND';
    onClose: () => void;
    onSuccess: () => void;
}

const NotaCompraModal = ({ purchase, type, onClose, onSuccess }: NotaCompraModalProps) => {
    const [items, setItems] = useState<any[]>([]);
    const [motiveType, setMotiveType] = useState<'Fisico' | 'Financiero'>('Financiero');
    const [formData, setFormData] = useState({
        docNumber: '',
        docDate: new Date().toISOString().split('T')[0],
        notes: '',
    });
    const [total, setTotal] = useState(0);

    useEffect(() => {
        // Cargar ítems de la factura origen
        setItems(purchase.items.map((it: any) => ({
            ...it,
            qty: 0,
            unitPrice: Number(it.unitprice),
            ivaRate: Number(it.ivarate),
            lineTotal: 0,
            originalQty: Number(it.quantity),
            originalPrice: Number(it.unitprice)
        })));
    }, [purchase]);

    const handleUpdateItem = (idx: number, field: string, value: number) => {
        const newItems = [...items];
        newItems[idx][field] = value;
        
        // Calcular ajuste
        const qty = newItems[idx].qty;
        const price = newItems[idx].unitPrice;
        const rate = newItems[idx].ivaRate;
        
        // Lógica de cálculo según motivo
        if (motiveType === 'Fisico') {
            newItems[idx].lineTotal = (qty * price) * (1 + rate / 100);
        } else {
            // Ajuste por precio: (Precio original - nuevo precio) * qty original
            const diff = (newItems[idx].originalPrice - price);
            newItems[idx].lineTotal = (newItems[idx].originalQty * diff) * (1 + rate / 100);
        }
        
        setItems(newItems);
        setTotal(newItems.reduce((acc, it) => acc + it.lineTotal, 0));
    };

    const handleSubmit = async () => {
        try {
            await api.post('/purchases/nota', {
                parentPurchaseId: purchase.id,
                tipoDocumentoId: type === 'NC' ? 13 : 12, // Ejemplo, ajustar según AFIP
                docType: type === 'NC' ? 'Nota de Crédito' : 'Nota de Débito',
                docNumber: formData.docNumber,
                docDate: formData.docDate,
                neto: items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unitPrice || 0), 0),
                iva: items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.unitPrice || 0) * (Number(it.ivaRate || 0) / 100), 0),
                total: total,
                items,
                notes: formData.notes,
                motiveType
            });
            onSuccess();
        } catch (e: any) { alert(e.response?.data?.error || 'Error al registrar nota'); }
    };

    return (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md">
            <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full p-5 space-y-6">
                <div className="flex justify-between items-center">
                    <h2 className="text-base font-bold text-slate-800">Cargar {type === 'NC' ? 'Nota de Crédito' : 'Nota de Débito'}</h2>
                    <button onClick={onClose}><X /></button>
                </div>

                <div className="flex gap-4">
                    <button className={`p-4 rounded-xl flex-1 font-bold ${motiveType === 'Fisico' ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`} onClick={() => setMotiveType('Fisico')}>Devolución Física</button>
                    <button className={`p-4 rounded-xl flex-1 font-bold ${motiveType === 'Financiero' ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`} onClick={() => setMotiveType('Financiero')}>Ajuste Financiero</button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <input type="text" placeholder="Nro Nota" className="p-3 border rounded-xl" value={formData.docNumber} onChange={e => setFormData({...formData, docNumber: e.target.value})} />
                    <input type="date" className="p-3 border rounded-xl" value={formData.docDate} onChange={e => setFormData({...formData, docDate: e.target.value})} />
                </div>

                <table className="w-full">
                    <thead><tr className="text-xs uppercase font-bold text-slate-400"><th>Ítem</th><th>Cant</th><th>Precio</th><th>Total</th></tr></thead>
                    <tbody>
                        {items.map((it, idx) => (
                            <tr key={idx}>
                                <td>{it.description}</td>
                                <td><input type="number" className="w-20 p-2 border rounded" value={it.qty} onChange={e => handleUpdateItem(idx, 'qty', Number(e.target.value))} /></td>
                                <td><input type="number" className="w-20 p-2 border rounded" value={it.unitPrice} onChange={e => handleUpdateItem(idx, 'unitPrice', Number(e.target.value))} /></td>
                                <td>${it.lineTotal.toFixed(2)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                <div className="text-right text-base font-bold">${total.toFixed(2)}</div>

                <button onClick={handleSubmit} className="w-full p-4 bg-slate-900 text-white rounded-xl font-bold">CONFIRMAR NOTA</button>
            </div>
        </div>
    );
};

export default NotaCompraModal;
