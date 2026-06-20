import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { X, Search, Package, Trash2, Plus, Truck, Save } from 'lucide-react';

interface NewPurchaseModalProps {
    onClose: () => void;
    onSuccess: () => void;
    providers: any[];
}

const NewPurchaseModal = ({ onClose, onSuccess, providers }: NewPurchaseModalProps) => {
    const [formData, setFormData] = useState({
        providerId: '', docType: 'Factura A', docNumber: '', docDate: new Date().toISOString().split('T')[0],
        total: 0, notes: '', deliveryType: 'Inmediata', linkedremitoid: '', neto: 0, iva: 0
    });
    const [items, setItems] = useState<any[]>([]);
    const [pendingRemitos, setPendingRemitos] = useState<any[]>([]);

    useEffect(() => {
        if (formData.providerId) fetchPendingRemitos(formData.providerId);
    }, [formData.providerId]);

    const fetchPendingRemitos = async (pId: string) => {
        try {
            const res = await api.get(`/purchases/manual-remitos/pending?providerId=${pId}`);
            setPendingRemitos(res.data);
        } catch (e) { console.error(e); }
    };

    const handleDocNumberBlur = () => {
        let val = formData.docNumber.replace(/[^0-9-]/g, '').trim();
        if (!val) return;

        let prefix = '00000';
        let num = '00000000';

        if (val.includes('-')) {
            const parts = val.split('-');
            prefix = parts[0].padStart(5, '0').slice(-5);
            num = parts[1].padStart(8, '0').slice(-8);
        } else {
            if (val.length > 8) {
                num = val.slice(-8);
                prefix = val.slice(0, -8).padStart(5, '0').slice(-5);
            } else {
                num = val.padStart(8, '0').slice(-8);
            }
        }
        setFormData({ ...formData, docNumber: `${prefix}-${num}` });
    };

    const handleLinkRemito = (id: string) => {
        const remito = pendingRemitos.find(r => String(r.id) === id);
        if (remito) {
            setFormData(prev => ({ ...prev, linkedremitoid: id }));
            const newItems = remito.items.map((it: any) => ({
                description: it.description, qty: it.qty, unitPrice: it.unitPrice, 
                ivaRate: it.ivaRate, 
                lineTotal: (it.unitPrice * it.qty) * (1 + it.ivaRate/100),
                ivaAmount: (it.unitPrice * it.qty) * it.ivaRate / (100 + it.ivaRate)
            }));
            setItems(newItems);
        }
    };

    const handleAddItem = () => {
        const newItem = {
            description: '', qty: 1, unitPrice: 0, ivaRate: 21, 
            lineTotal: 0, ivaAmount: 0
        };
        setItems([...items, newItem]);
    };

    const handleItemChange = (index: number, field: string, value: any) => {
        const updatedItems = [...items];
        updatedItems[index] = { ...updatedItems[index], [field]: value };
        
        // Recalculate lineTotal and ivaAmount
        const qty = Number(updatedItems[index].qty || 0);
        const unitPrice = Number(updatedItems[index].unitPrice || 0);
        const ivaRate = Number(updatedItems[index].ivaRate || 21);
        updatedItems[index].lineTotal = qty * unitPrice * (1 + ivaRate/100);
        updatedItems[index].ivaAmount = qty * unitPrice * ivaRate / 100;
        
        setItems(updatedItems);
    };

    // Calculate totals from items
    const neto = items.reduce((acc, it) => acc + (Number(it.qty || 0) * Number(it.unitPrice || 0)), 0);
    const iva = items.reduce((acc, it) => acc + (Number(it.qty || 0) * Number(it.unitPrice || 0) * (Number(it.ivaRate || 0) / 100)), 0);
    const total = neto + iva;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.providerId) {
            alert('Debe seleccionar un proveedor');
            return;
        }
        if (!formData.docNumber) {
            alert('Debe ingresar el número de factura');
            return;
        }
        if (formData.docType === 'Factura A' && (!iva || iva <= 0)) {
            alert('La Factura A exige discriminar el IVA');
            return;
        }
        if (items.length === 0) {
            alert('Debe agregar al menos un item');
            return;
        }
        try {
            await api.post('/purchases', {
                providerId: formData.providerId,
                docType: formData.docType,
                docNumber: formData.docNumber,
                docDate: formData.docDate,
                neto: neto,
                iva: iva,
                total: total,
                notes: formData.notes,
                deliveryType: formData.deliveryType,
                linkedremitoid: formData.linkedremitoid,
                items: items
            });
            onSuccess();
        } catch (e: any) { alert(e.response?.data?.error || 'Error al registrar'); }
    };

    return (
        <div className="fixed inset-0 z-[800] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md">
            <div className="bg-white p-4 rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-base font-bold">Nueva Factura de Proveedor</h2>
                    <button onClick={onClose}><X/></button>
                </div>
                <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="col-span-1 space-y-4">
                        <select className="w-full p-2 border rounded" value={formData.providerId} onChange={e => setFormData({...formData, providerId: e.target.value})}>
                            <option value="">Seleccione Proveedor...</option>
                            {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <select className="w-full p-2 border rounded" value={formData.linkedremitoid} onChange={e => handleLinkRemito(e.target.value)} disabled={!formData.providerId}>
                            <option value="">Vincular a Remito...</option>
                            {pendingRemitos.map(r => <option key={r.id} value={r.id}>Remito {r.internal_number ? `${r.internal_number} ${r.remitonumber ? `(${r.remitonumber})` : ''}` : `#${r.remitonumber || r.id}`}</option>)}
                        </select>
                        <select className="w-full p-2 border rounded" value={formData.docType} onChange={e => setFormData({...formData, docType: e.target.value})}>
                            <option value="Factura A">Factura A</option>
                            <option value="Factura B">Factura B</option>
                            <option value="Nota de Crédito A">Nota de Crédito A</option>
                            <option value="Nota de Crédito B">Nota de Crédito B</option>
                        </select>
                        <input type="text" className="w-full p-2 border rounded" placeholder="Nro Factura (Ej: 00012-00000123)" value={formData.docNumber} onChange={e => setFormData({...formData, docNumber: e.target.value})} onBlur={handleDocNumberBlur} />
                        <input type="date" className="w-full p-2 border rounded" value={formData.docDate} onChange={e => setFormData({...formData, docDate: e.target.value})} />
                        {formData.docType === 'Factura A' && (
                            <div className="bg-blue-50 p-3 rounded border border-blue-200">
                                <label className="block text-xs font-bold text-blue-600 mb-1">IVA</label>
                                <input 
                                    type="text" 
                                    className="w-full p-2 border rounded font-mono font-bold text-blue-800 bg-white" 
                                    value={iva.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })} 
                                    readOnly
                                />
                            </div>
                        )}
                    </div>
                    <div className="col-span-2 space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold text-sm">Items</h3>
                            <button type="button" onClick={handleAddItem} className="text-xs bg-blue-500 text-white px-3 py-1 rounded flex items-center gap-1">
                                <Plus size={14}/> Agregar
                            </button>
                        </div>
                        <table className="w-full border-collapse">
                            <thead><tr className="bg-slate-50 text-xs text-slate-500 uppercase">
                                <th className="p-2">Ítem</th><th>Cant</th><th>Unit</th><th>IVA</th><th>Total</th><th></th>
                            </tr></thead>
                            <tbody>
                                {items.map((it, i) => (
                                    <tr key={i} className="border-b">
                                        <td className="p-1">
                                            <input type="text" className="w-full p-1 border rounded text-sm" value={it.description} onChange={e => handleItemChange(i, 'description', e.target.value)} placeholder="Descripción"/>
                                        </td>
                                        <td className="p-1">
                                            <input type="number" className="w-full p-1 border rounded text-sm" value={it.qty} onChange={e => handleItemChange(i, 'qty', Number(e.target.value))}/>
                                        </td>
                                        <td className="p-1">
                                            <input type="number" className="w-full p-1 border rounded text-sm" value={it.unitPrice} onChange={e => handleItemChange(i, 'unitPrice', Number(e.target.value))}/>
                                        </td>
                                        <td className="p-1">
                                            <select className="w-full p-1 border rounded text-sm" value={it.ivaRate} onChange={e => handleItemChange(i, 'ivaRate', Number(e.target.value))}>
                                                <option value={0}>0%</option>
                                                <option value={10.5}>10.5%</option>
                                                <option value={21}>21%</option>
                                                <option value={27}>27%</option>
                                            </select>
                                        </td>
                                        <td className="p-2 text-sm font-bold">${Number(it.lineTotal || 0).toFixed(2)}</td>
                                        <td className="p-1">
                                            <button type="button" onClick={() => setItems(items.filter((_, idx) => idx !== i))} className="text-red-500 hover:text-red-700">
                                                <X size={14}/>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                {items.length === 0 && (
                                    <tr><td colSpan={6} className="p-4 text-center text-slate-400 text-sm">No hay items agregados</td></tr>
                                )}
                            </tbody>
                        </table>
                        <div className="flex justify-end space-x-6 text-sm">
                            <div><span className="text-slate-500">Neto:</span> <span className="font-bold">${neto.toFixed(2)}</span></div>
                            <div><span className="text-slate-500">IVA:</span> <span className="font-bold">${iva.toFixed(2)}</span></div>
                            <div><span className="text-slate-500">Total:</span> <span className="font-bold text-green-600">${total.toFixed(2)}</span></div>
                        </div>
                        <textarea className="w-full p-2 border rounded" placeholder="Notas / Observaciones" value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} />
                    </div>
                    <button type="submit" className="col-span-3 bg-green-600 text-white p-3 rounded font-bold flex items-center justify-center gap-2">
                        <Save size={16}/> Confirmar Ingreso
                    </button>
                </form>
            </div>
        </div>
    );
};
export default NewPurchaseModal;
