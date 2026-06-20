import { useState, useEffect } from 'react';
import { api, extractRows } from '../services/api';
import { X, Plus, CheckCircle, Search, Package, Trash2, FileText, PackageX, Truck, Trash } from 'lucide-react';

interface QuotesABMProps {
    quote: any;
    defaultSectorId?: number;
    sectors?: any[];
    onClose: () => void;
    onSuccess: () => void;
}

const QuotesABM = ({ quote, defaultSectorId, sectors: externalSectors, onClose, onSuccess }: QuotesABMProps) => {
    const [formData, setFormData] = useState({
        solicitud_nro: quote?.solicitud_nro || '',
        fecha_validez: quote?.fecha_validez ? new Date(quote.fecha_validez).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        notes: quote?.notes || '',
        sector_id: quote?.sector_id || defaultSectorId || '',
        tipo_destino: quote?.tipo_destino || 'Reposicion',
        prioridad: quote?.prioridad || 'Media',
        items: quote?.items || [],
        approval_status: quote?.approval_status || null,
        approval_comments: quote?.approval_comments || null
    });
    
    const [selectedProviderId, setSelectedProviderId] = useState<string>('');
    const [itemQuery, setItemQuery] = useState('');
    const [itemResults, setItemResults] = useState<any[]>([]);
    const [showItemResults, setShowItemResults] = useState(false);
    const [newItem, setNewItem] = useState({ 
        description: '', 
        quantity: 1, 
        is_stock: true, 
        variant_id: null as number | null, 
        input_id: null as number | null,
        provider_id: null as number | null,
        price_unit: null as number | null
    });

    const [offers, setOffers] = useState<any[]>(quote?.offers || []);
    const [providers, setProviders] = useState<any[]>([]);
    const [sectors, setSectors] = useState<any[]>([]);
    const [newOffer, setNewOffer] = useState({ provider_id: '', price_unit: 0, delivery_days: 1 });
    const [savedQuotes, setSavedQuotes] = useState<any[]>([]);
    const [priceModalProvider, setPriceModalProvider] = useState<any>(null);
    const [priceModalItems, setPriceModalItems] = useState<any[]>([]);
    const [requestingQuote, setRequestingQuote] = useState<number | null>(null);
    const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' | 'info' }>({ show: false, message: '', type: 'info' });

    const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'info' }), 3000);
    };

    useEffect(() => {
        fetchProviders();
        if (externalSectors && externalSectors.length > 0) {
            setSectors(externalSectors);
        } else {
            fetchSectors();
        }
        if (!quote) fetchNextNumber();
    }, []);

    useEffect(() => {
        if (quote) {
            console.log('Loading quote with items:', quote.items?.length);
            setFormData({
                solicitud_nro: quote.solicitud_nro || '',
                fecha_validez: quote.fecha_validez ? new Date(quote.fecha_validez).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
                notes: quote.notes || '',
                sector_id: quote.sector_id || '',
                tipo_destino: quote.tipo_destino || 'Reposicion',
                prioridad: quote.prioridad || 'Media',
                items: quote.items || [],
                approval_status: quote.approval_status || null,
                approval_comments: quote.approval_comments || null
            });
            
            const savedProviders: any[] = [];
            if (quote.items && quote.items.length > 0) {
                quote.items.forEach((item: any) => {
                    if (item.prices && item.prices.length > 0) {
                        item.prices.forEach((price: any) => {
                            if (price.provider_id && (price.price_unit || price.status === 'pendiente')) {
                                const existing = savedProviders.find(p => p.provider_id === price.provider_id);
                                if (!existing) {
                                    savedProviders.push({
                                        provider_id: price.provider_id,
                                        provider_name: price.provider_name || `Proveedor ${price.provider_id}`,
                                        status: price.status || 'pendiente',
                                        has_prices: true
                                    });
                                }
                            }
                        });
                    }
                });
                setSavedQuotes(savedProviders);
            }
            
            setNewOffer({ provider_id: '', price_unit: 0, delivery_days: 1 });
        }
    }, [quote]);

    useEffect(() => {
        if (selectedProviderId && formData.tipo_destino === 'Reposicion') {
            searchItems('');
        }
    }, [selectedProviderId, formData.tipo_destino]);

    const fetchNextNumber = async () => {
        try {
            const res = await api.get('/quotes/next-number');
            setFormData(prev => ({ ...prev, solicitud_nro: res.data.nextNumber }));
        } catch (e) { console.error(e); }
    };

    const fetchProviders = async () => {
        try {
            const res = await api.get('/providers');
            setProviders(extractRows(res.data));
        } catch (e) { console.error(e); }
    };

    const fetchSectors = async () => {
        try {
            const res = await api.get('/production/sectors');
            setSectors(extractRows(res.data));
        } catch (e) { console.error(e); }
    };

    const searchItems = async (q: string) => {
        try {
            let url = '/purchases/search-articles?';
            if (selectedProviderId) {
                url += `providerId=${selectedProviderId}&`;
            }
            if (q.length >= 2) {
                url += `q=${encodeURIComponent(q)}`;
            }
            console.log('Searching:', url);
            const res = await api.get(url);
            console.log('Search results:', res.data);
            setItemResults(res.data);
            if (res.data.length > 0) setShowItemResults(true);
        } catch (e) { console.error(e); }
    };

    const selectItem = (item: any) => {
        setNewItem({
            description: item.description,
            quantity: 1,
            is_stock: true,
            variant_id: item.variant_id || item.variantid || null,
            input_id: item.input_id || null,
            provider_id: null,
            price_unit: null
        });
        setItemQuery(item.description);
        setShowItemResults(false);
    };

    const addItem = () => {
        if (!formData.sector_id) {
            showToast('Debe seleccionar un Sector Solicitante antes de agregar ítems', 'error');
            return;
        }

        // Si es reposición y no seleccionó de la lista, pero escribió algo en la búsqueda, avisar o tomar el texto
        if (!newItem.description && itemQuery.trim() !== '') {
             showToast('Debe seleccionar un artículo de la lista de inventario', 'error');
             return;
        }

        if (!newItem.description) return;
        const itemToAdd = {
            ...newItem,
            provider_id: null
        };
        setFormData({...formData, items: [...formData.items, itemToAdd]});
        setNewItem({ 
            description: '', 
            quantity: 1, 
            is_stock: formData.tipo_destino === 'Reposicion', 
            variant_id: null, 
            input_id: null,
            provider_id: null,
            price_unit: null
        });
        setItemQuery('');
    };

    const removeItem = (index: number) => {
        setFormData({...formData, items: formData.items.filter((_: any, i: number) => i !== index)});
    };

    const handleTipoDestinoChange = (newTipo: string) => {
        setFormData({...formData, tipo_destino: newTipo});
        setFormData(prev => ({ ...prev, items: [] }));
        setNewItem({ 
            description: '', 
            quantity: 1, 
            is_stock: newTipo === 'Reposicion', 
            variant_id: null, 
            input_id: null,
            provider_id: null,
            price_unit: null
        });
        setItemQuery('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (formData.items.length === 0) {
            showToast('Debe agregar al menos un ítem', 'error');
            return;
        }
        try {
            if (quote) {
                // Check if it's a rejected quote that needs resubmit
                if (quote.approval_status === 'rechazado') {
                    const resubmit = confirm('La solicitud fue rechazada. ¿Desea re-enviar a aprobación?');
                    if (resubmit) {
                        // Save changes first
                        // Then resubmit to approval
                        await api.post(`/quotes/${quote.id}`, formData);
                        await api.post(`/approvals/${quote.id}/resubmit`);
                        showToast('Solicitud re-enviada a aprobación', 'success');
                    }
                } else {
                    await api.post(`/quotes/${quote.id}`, formData);
                    showToast('Solicitud actualizada', 'success');
                }
            } else {
                const payload = {
                    ...formData,
                    items: formData.items.map((item: any) => ({
                        variant_id: item.variant_id,
                        input_id: item.input_id,
                        description: item.description,
                        quantity: item.quantity,
                        is_stock: item.is_stock,
                        provider_id: null,
                        price_unit: null
                    }))
                };
                console.log('Saving quote with items:', payload.items);
                const res = await api.post('/quotes', payload);
                  console.log('Quote saved, id:', res.data);
                  showToast('¡Solicitud generada! En espera de autorización del sector.', 'success');
              }
              onSuccess();
        } catch (e: any) { 
            console.error('Save error:', e);
            showToast(e.response?.data?.error || 'Error al guardar', 'error'); 
        }
    };

    const addOffer = async () => {
        if (!newOffer.provider_id || !newOffer.price_unit) return;
        try {
            await api.post(`/quotes/${quote.id}/offer`, newOffer);
            onSuccess();
        } catch (e: any) { showToast('Error al cargar oferta', 'error'); }
    };

    const sendRFQ = async (providerId: string) => {
        try {
            await api.post(`/quotes/${quote.id}/send-email`, { provider_id: providerId });
            showToast('Email enviado correctamente', 'success');
        } catch (e: any) { showToast('Error al enviar email', 'error'); }
    };

    const adjudicate = async (providerId: string) => {
        // Check approval status first
        if (!formData.approval_status || formData.approval_status !== 'aprobado') {
            showToast('La solicitud debe estar aprobada antes de crear una Orden de Compra', 'error');
            return;
        }
        
        if (!confirm('¿Está seguro de adjudicar a este proveedor? Se creará una Orden de Compra (P1).')) return;
        try {
            const res = await api.post(`/quotes/${quote.id}/adjudicate`, { provider_id: providerId });
            showToast(`Orden de Compra creada: ${res.data.orderNumber}`, 'success');
            onSuccess();
        } catch (e: any) { 
            console.error('Adjudicate error:', e);
            showToast(e.response?.data?.error || 'Error al adjudicar', 'error');
        }
    };

    const deleteQuote = async (providerId: number) => {
        if (!confirm('¿Eliminar esta cotización del proveedor?')) return;
        try {
            await api.delete(`/quotes/${quote.id}/provider/${providerId}`);
            showToast('Cotización eliminada correctamente', 'success');
            const res = await api.get(`/quotes/${quote.id}`);
            setFormData(prev => ({ ...prev, items: res.data.items }));
        } catch (e: any) { 
            showToast('Error al eliminar cotización', 'error'); 
        }
    };

    const requestQuote = async () => {
        if (!newOffer.provider_id) return;
        if (!confirm('¿Enviar solicitud de cotización por email al proveedor?')) return;
        setRequestingQuote(Number(newOffer.provider_id));
        try {
            await api.post(`/quotes/${quote.id}/request-quote`, { provider_id: newOffer.provider_id });
            showToast('Email de solicitud enviado correctamente', 'success');
            
            const res = await api.get(`/quotes/${quote.id}`);
            const updatedQuote = res.data;
            setFormData(prev => ({ ...prev, items: updatedQuote.items }));
            
            const newSavedProviders: any[] = [];
            updatedQuote.items.forEach((item: any) => {
                const prices = item.prices || [];
                prices.forEach((price: any) => {
                    if (price.provider_id && (price.price_unit || price.status === 'pendiente')) {
                        const existing = newSavedProviders.find(p => p.provider_id === price.provider_id);
                        if (!existing) {
                            newSavedProviders.push({
                                provider_id: price.provider_id,
                                provider_name: price.provider_name || `Proveedor ${price.provider_id}`,
                                status: price.status || 'pendiente'
                            });
                        }
                    }
                });
            });
            setSavedQuotes(newSavedProviders);
            setNewOffer({ provider_id: '', price_unit: 0, delivery_days: 1 });
        } catch (e: any) { 
            showToast('Error al enviar solicitud: ' + (e.response?.data?.error || e.message), 'error'); 
        } finally {
            setRequestingQuote(null);
        }
    };

    const openPriceModal = (provider: any) => {
        const itemsWithPrices = formData.items.map((item: any) => {
            const existingPrice = item.prices?.find((p: any) => p.provider_id === provider.provider_id);
            return {
                ...item,
                price_unit: existingPrice?.price_unit || null,
                delivery_days: existingPrice?.delivery_days || 1
            };
        });
        setPriceModalItems(itemsWithPrices);
        setPriceModalProvider(provider);
    };

    const savePriceModal = async () => {
        if (!priceModalProvider || !quote) return;
        try {
            for (const item of priceModalItems) {
                if (item.price_unit && item.price_unit > 0) {
                    await api.put(`/quotes/${quote.id}/item/${item.id}`, {
                        provider_id: priceModalProvider.provider_id,
                        price_unit: item.price_unit,
                        delivery_days: item.delivery_days,
                        status: 'recibido'
                    });
                }
            }
            setPriceModalProvider(null);
            const res = await api.get(`/quotes/${quote.id}`);
            const updatedQuote = res.data;
            setFormData(prev => ({ ...prev, items: updatedQuote.items }));
            
            const newSavedProviders: any[] = [];
            updatedQuote.items.forEach((item: any) => {
                const prices = item.prices || [];
                prices.forEach((price: any) => {
                    if (price.provider_id && (price.price_unit || price.status === 'pendiente')) {
                        const existing = newSavedProviders.find(p => p.provider_id === price.provider_id);
                        if (!existing) {
                            newSavedProviders.push({
                                provider_id: price.provider_id,
                                provider_name: price.provider_name || `Proveedor ${price.provider_id}`,
                                status: price.status || 'pendiente'
                            });
                        }
                    }
                });
            });
            console.log('Updated savedQuotes after modal save:', newSavedProviders);
            setSavedQuotes(newSavedProviders);
            showToast('Precios actualizados correctamente', 'success');
        } catch (e: any) { 
            showToast('Error al guardar precios', 'error'); 
        }
    };

    const isReposicion = formData.tipo_destino === 'Reposicion';

    return (
        <div className="fixed inset-0 z-[800] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md">
            {/* Toast Notification */}
            {toast.show && (
                <div className={`fixed top-4 right-4 z-[900] px-4 py-2 rounded-lg shadow-xl animate-in slide-in-from-right duration-300 flex items-center gap-3 ${
                    toast.type === 'success' ? 'bg-emerald-500 text-white' :
                    toast.type === 'error' ? 'bg-red-500 text-white' :
                    'bg-blue-500 text-white'
                }`}>
                    {toast.type === 'success' && <span className="text-xl">✓</span>}
                    {toast.type === 'error' && <span className="text-xl">✕</span>}
                    {toast.type === 'info' && <span className="text-xl">ℹ</span>}
                    <span className="font-medium">{toast.message}</span>
                </div>
            )}
            <div className="bg-white p-5 rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center mb-4 border-b pb-4">
                    <h2 className="text-base font-bold">{quote ? 'Gestionar Presupuesto' : 'Nueva Solicitud'}</h2>
                    <button onClick={onClose}><X /></button>
                </div>
                
                {/* Banner de rechazo */}
                {formData.approval_status === 'rechazado' && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                        <div className="flex items-start gap-3">
                            <span className="text-red-500 text-xl">✕</span>
                            <div className="flex-1">
                                <p className="font-bold text-red-800">Solicitud Rechazada</p>
                                <p className="text-sm text-red-700 mt-1">
                                    <strong>Motivo:</strong> {formData.approval_comments || 'Sin comentarios'}
                                </p>
                                <p className="text-sm text-red-600 mt-2">
                                    Edita los datos y guarda para re-enviar a aprobación
                                </p>
                            </div>
                        </div>
                    </div>
                )}
                
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                        <input type="text" className="p-2 border rounded bg-slate-100" placeholder="Nro Solicitud" value={formData.solicitud_nro} readOnly />
                        <select 
                            className={`p-2 border rounded ${quote ? 'bg-slate-100 cursor-not-allowed' : ''}`} 
                            value={formData.sector_id} 
                            onChange={e => setFormData({...formData, sector_id: e.target.value})}
                            disabled={!!quote}
                        >
                            <option value="">Sector Solicitante</option>
                            {sectors.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                        <select 
                            className={`p-2 border rounded ${quote ? 'bg-slate-100 cursor-not-allowed' : ''}`} 
                            value={formData.prioridad} 
                            onChange={e => setFormData({...formData, prioridad: e.target.value})}
                            disabled={!!quote}
                        >
                            <option value="Baja">Baja</option>
                            <option value="Media">Media</option>
                            <option value="Critica">Crítica</option>
                        </select>
                        <select 
                            className={`p-2 border rounded ${quote ? 'bg-slate-100 cursor-not-allowed' : ''}`} 
                            value={formData.tipo_destino} 
                            onChange={e => handleTipoDestinoChange(e.target.value)}
                            disabled={!!quote}
                        >
                            <option value="Reposicion">Reposición Stock</option>
                            <option value="Consumo">Consumo Interno</option>
                        </select>
                        <input type="date" className="p-2 border rounded" value={formData.fecha_validez} onChange={e => setFormData({...formData, fecha_validez: e.target.value})} />
                    </div>

                    <div className="border p-3 rounded bg-amber-50 border-amber-200">
                        <div className="flex items-center gap-2 mb-2">
                            <Truck size={18} className="text-amber-600" />
                            <h3 className="font-bold text-amber-800">Filtrar por Proveedor (opcional)</h3>
                        </div>
                        <select 
                            className="w-full p-2 border border-amber-300 rounded bg-white" 
                            value={selectedProviderId}
                            onChange={e => setSelectedProviderId(e.target.value)}
                        >
                            <option value="">Todos los proveedores</option>
                            {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>

                    <div className="border p-3 rounded bg-slate-50">
                        <h3 className="font-bold mb-2">Ítems a Solicitar</h3>
                        {!quote && (
                            <div className="space-y-2">
                                <div className="text-sm text-slate-600 mb-2">
                                    {isReposicion 
                                        ? 'Buscar artículos en el inventario para reposición de stock'
                                        : 'Ingresar descripción del gasto/servicio requerido'}
                                </div>
                                <div className="flex gap-2">
                                    {isReposicion ? (
                                        <div className="flex-1 relative">
                                            <Search className="absolute left-2 top-2 text-slate-400" size={18} />
                                            <input 
                                                type="text" 
                                                className="w-full pl-8 p-2 border rounded" 
                                                placeholder="Buscar artículo en inventario..." 
                                                value={itemQuery} 
                                                onChange={e => { setItemQuery(e.target.value); searchItems(e.target.value); }} 
                                                onFocus={() => { if (selectedProviderId && itemQuery.length >= 2) { searchItems(itemQuery); } else if (!selectedProviderId) { searchItems(''); } }}
                                            />
                                            {showItemResults && itemResults.length > 0 && (
                                                <div className="absolute z-50 w-full bg-white border rounded shadow-lg max-h-48 overflow-y-auto">
                                                    {itemResults.map((r, i) => (
                                                        <div key={i} className="p-2 hover:bg-blue-50 cursor-pointer text-sm border-b last:border-b-0" onClick={() => selectItem(r)}>
                                                            <div className="font-medium">{r.description}</div>
                                                            <div className="text-xs text-slate-500">{r.origin} {r.providerid ? `- Prov: ${r.providerid}` : ''}</div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <input 
                                            type="text" 
                                            className="flex-1 p-2 border rounded" 
                                            placeholder="Descripción del insumo/servicio/gasto..." 
                                            value={newItem.description} 
                                            onChange={e => setNewItem({...newItem, description: e.target.value, is_stock: false})}
                                        />
                                    )}
                                    <input 
                                        type="number" 
                                        className="w-20 p-2 border rounded" 
                                        value={newItem.quantity} 
                                        onChange={e => setNewItem({...newItem, quantity: Number(e.target.value)})}
                                        min="1"
                                    />
                                    <button 
                                        type="button" 
                                        onClick={addItem} 
                                        className="bg-slate-800 text-white px-3 rounded"
                                    >
                                        <Plus />
                                    </button>
                                </div>
                            </div>
                        )}
                        <table className="w-full text-xs mt-2">
                            <thead>
                                <tr className="bg-slate-200">
                                    {!quote && <th className="p-2 text-left">Proveedor</th>}
                                    <th className="p-2 text-left">Tipo</th>
                                    <th className="p-2 text-left">Descripción</th>
                                    <th className="p-2 text-center">Cant</th>
                                    <th className="p-2 text-left">Ref</th>
                                    {!quote && <th className="p-2 text-center">Acc</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {formData.items.map((it: any, i: number) => (
                                    <tr key={i} className="border-b">
                                        {!quote && (
                                            <td className="p-2">
                                                <span className="text-xs bg-slate-200 text-slate-600 px-2 py-1 rounded">
                                                    Pendiente
                                                </span>
                                            </td>
                                        )}
                                        <td className="p-2">
                                            {it.is_stock ? (
                                                <span className="text-blue-600 flex items-center gap-1"><Package size={12}/> Stock</span>
                                            ) : (
                                                <span className="text-orange-600 flex items-center gap-1"><PackageX size={12}/> Gasto</span>
                                            )}
                                        </td>
                                        <td className="p-2">{it.description}</td>
                                        <td className="p-2 text-center">{it.quantity}</td>
                                        <td className="p-2 text-slate-400 text-xs">
                                            {it.variant_id ? `V:${it.variant_id}` : it.input_id ? `I:${it.input_id}` : '-'}
                                        </td>
                                        {!quote && (
                                            <td className="p-2 text-center">
                                                <button onClick={() => removeItem(i)} className="text-red-500 hover:text-red-700"><Trash2 size={14}/></button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                                {formData.items.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="p-4 text-center text-slate-400">
                                            No hay ítems agregados
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    
                    <textarea 
                        className="w-full p-2 border rounded" 
                        placeholder="Observaciones adicionales..." 
                        value={formData.notes}
                        onChange={e => setFormData({...formData, notes: e.target.value})}
                        rows={2}
                    />

                    {!quote && (
                        <button 
                            type="submit" 
                            className="w-full bg-blue-600 text-white p-3 rounded font-bold disabled:opacity-50"
                            disabled={formData.items.length === 0}
                        >
                            Guardar Solicitud de Cotización
                        </button>
                    )}
                </form>

                {quote && (
                    <div className="border-t mt-6 pt-4 space-y-4">
                        <h3 className="font-bold">Cargar Cotización de Proveedor</h3>
                        
                        {(() => {
                            const savedProviderIds = savedQuotes.map(s => s.provider_id);
                            const availableProviders = providers.filter(p => !savedProviderIds.includes(p.id));
                            const isCurrentProviderSaved = savedProviderIds.includes(Number(newOffer.provider_id));
                            
                            return (
                                <>
                                    <div className="flex gap-2 mb-4">
                                        <select 
                                            className="flex-1 p-2 border rounded" 
                                            value={newOffer.provider_id} 
                                            onChange={e => {
                                                const provId = e.target.value;
                                                setNewOffer({...newOffer, provider_id: provId, price_unit: 0, delivery_days: 1});
                                                const newItems = formData.items.map((item: any) => ({
                                                    ...item,
                                                    price_unit: null
                                                }));
                                                setFormData({...formData, items: newItems});
                                            }}
                                        >
                                            <option value="">Seleccione Proveedor para cotizar</option>
                                            {availableProviders.map(p => (
                                                <option key={p.id} value={p.id}>{p.name}</option>
                                            ))}
                                            {savedQuotes.map(sq => (
                                                <option key={sq.provider_id} value={sq.provider_id} disabled>{sq.provider_name} (ya cotizado)</option>
                                            ))}
                                        </select>
                                        {!isCurrentProviderSaved && newOffer.provider_id && (
                                            <div className="flex gap-2">
                                                <button 
                                                    onClick={requestQuote}
                                                    disabled={requestingQuote !== null}
                                                    className="bg-blue-600 text-white px-4 py-2 rounded font-bold disabled:opacity-50 flex items-center gap-2"
                                                >
                                                    {requestingQuote !== null ? (
                                                        <span className="animate-spin">⏳</span>
                                                    ) : (
                                                        '📧'
                                                    )}
                                                    {requestingQuote !== null ? 'Enviando...' : 'Pedir Cotización'}
                                                </button>
                                                <button 
                                                    onClick={async () => {
                                                        try {
                                                            for (const item of formData.items) {
                                                                if (item.price_unit && item.price_unit > 0) {
                                                                    await api.put(`/quotes/${quote.id}/item/${item.id}`, {
                                                                        provider_id: newOffer.provider_id,
                                                                        price_unit: item.price_unit,
                                                                        status: 'manual'
                                                                    });
                                                                }
                                                            }
                                                            const res = await api.get(`/quotes/${quote.id}`);
                                                            const updatedQuote = res.data;
                                                            setFormData(prev => ({ ...prev, items: updatedQuote.items }));
                                                            
                                                            const newSavedProviders: any[] = [];
                                                            updatedQuote.items.forEach((item: any) => {
                                                                const prices = item.prices || [];
                                                                prices.forEach((price: any) => {
                                                                    if (price.provider_id && (price.price_unit || price.status === 'pendiente')) {
                                                                        const existing = newSavedProviders.find(p => p.provider_id === price.provider_id);
                                                                        if (!existing) {
                                                                            newSavedProviders.push({
                                                                                provider_id: price.provider_id,
                                                                                provider_name: price.provider_name || `Proveedor ${price.provider_id}`,
                                                                                status: price.status || 'manual'
                                                                            });
                                                                        }
                                                                    }
                                                                });
                                                            });
                                                            setSavedQuotes(newSavedProviders);
                                                            setNewOffer({ provider_id: '', price_unit: 0, delivery_days: 1 });
                                                        } catch (e: any) { showToast('Error al guardar cotización', 'error'); }
                                                    }}
                                                    className="bg-green-600 text-white px-4 py-2 rounded font-bold"
                                                >
                                                    + Agregar Cotización
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {newOffer.provider_id && formData.items.length > 0 && (
                                        <div className="border rounded-lg overflow-hidden">
                                            <table className="w-full text-sm">
                                                <thead className="bg-slate-100">
                                                    <tr>
                                                        <th className="p-2 text-left">Ítem</th>
                                                        <th className="p-2 text-center">Cant</th>
                                                        <th className="p-2 text-right">Precio Unit</th>
                                                        <th className="p-2 text-right">Subtotal</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {formData.items.map((item: any, idx: number) => (
                                                        <tr key={idx} className="border-t">
                                                            <td className="p-2">{item.description}</td>
                                                            <td className="p-2 text-center">{item.quantity}</td>
                                                            <td className="p-2 text-right">
                                                                <input 
                                                                    type="number" 
                                                                    className="w-24 p-1 border rounded text-right" 
                                                                    placeholder="0"
                                                                    value={item.price_unit || ''}
                                                                    disabled={isCurrentProviderSaved}
                                                                    onChange={e => {
                                                                        const newItems = [...formData.items];
                                                                        newItems[idx] = { ...newItems[idx], price_unit: Number(e.target.value) };
                                                                        setFormData({ ...formData, items: newItems });
                                                                    }}
                                                                />
                                                            </td>
                                                            <td className="p-2 text-right font-bold">
                                                                ${((item.price_unit || 0) * item.quantity).toLocaleString()}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                    <tr className="bg-slate-50 border-t-2">
                                                        <td colSpan={3} className="p-2 text-right font-bold">TOTAL:</td>
                                                        <td className="p-2 text-right font-bold text-lg">
                                                            ${formData.items.reduce((acc: number, item: any) => acc + ((item.price_unit || 0) * item.quantity), 0).toLocaleString()}
                                                        </td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                            {isCurrentProviderSaved && (
                                                <div className="p-2 bg-amber-50 border-t text-amber-700 text-center">
                                                    Este proveedor ya tiene cotización cargada
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            );
                        })()}

                        {formData.approval_status === 'aprobado' && (() => {
                            const itemBestPrices = formData.items.map((item: any) => {
                                const prices = item.prices || [];
                                const valid = prices.filter((p: any) => p.price_unit && p.price_unit > 0);
                                const best = valid.length > 0 ? valid.reduce((min: any, p: any) => p.price_unit < min.price_unit ? p : min, valid[0]) : null;
                                return { item, best };
                            });
                            const provTotals: Record<number, { name: string; total: number }> = {};
                            formData.items.forEach((item: any) => {
                                (item.prices || []).forEach((p: any) => {
                                    if (p.provider_id && p.price_unit > 0) {
                                        if (!provTotals[p.provider_id]) provTotals[p.provider_id] = { name: p.provider_name || 'Proveedor', total: 0 };
                                        provTotals[p.provider_id].total += p.price_unit * item.quantity;
                                    }
                                });
                            });
                            const entries = Object.entries(provTotals);
                            const bestOverall = entries.length > 0 ? entries.reduce((min, curr) => curr[1].total < min[1].total ? curr : min) : null;
                            return bestOverall && itemBestPrices.some((i: any) => i.best) ? (
                                <div className="bg-emerald-50 border-2 border-emerald-300 rounded-lg p-3 mb-4">
                                    <p className="font-bold text-emerald-800 text-sm mb-2">✓ Cotizaciones Recibidas y Aprobadas</p>
                                    <ul className="text-xs text-emerald-700 space-y-1 mb-3">
                                        {itemBestPrices.map((ibp: any, idx: number) => (
                                            <li key={idx}><strong>{ibp.item.description}</strong>: {ibp.best ? <>Mejor ${Number(ibp.best.price_unit).toLocaleString()} — <strong>{ibp.best.provider_name}</strong></> : 'Sin cotización'}</li>
                                        ))}
                                    </ul>
                                    <div className="bg-emerald-100 rounded-lg px-3 py-2 mb-3 inline-block">
                                        <span className="text-sm font-bold text-emerald-800">Mejor cotización global: {bestOverall[1].name} — Total ${bestOverall[1].total.toLocaleString()}</span>
                                    </div>
                                    <button onClick={() => adjudicate(bestOverall[0])} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-lg font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-200">
                                        <CheckCircle size={16} /> CREAR OC — {bestOverall[1].name}
                                    </button>
                                </div>
                            ) : null;
                        })()}

                        <h3 className="font-bold">Comparativa de Precios</h3>
                        {(() => {
                            const providerGroups: Record<number, { name: string; itemsCount: number; total: number; status: string }> = {};
                            formData.items.forEach((item: any) => {
                                const prices = item.prices || [];
                                prices.forEach((price: any) => {
                                    if (price.provider_id && (price.price_unit || price.status === 'pendiente')) {
                                        if (!providerGroups[price.provider_id]) {
                                            providerGroups[price.provider_id] = {
                                                name: price.provider_name || providers.find(p => p.id === price.provider_id)?.name || `Proveedor ${price.provider_id}`,
                                                itemsCount: 0,
                                                total: 0,
                                                status: price.status || 'pendiente'
                                            };
                                        }
                                        providerGroups[price.provider_id].itemsCount += 1;
                                        providerGroups[price.provider_id].total += (price.price_unit * item.quantity);
                                    }
                                });
                            });
                            const comparisonData = Object.entries(providerGroups).map(([pid, data]) => ({
                                provider_id: Number(pid),
                                provider_name: data.name,
                                items_count: data.itemsCount,
                                total: data.total,
                                status: data.status === 'pendiente' ? 'pendiente' : 'recibido'
                            }));
                            const lowestPrice = comparisonData.length > 0 ? Math.min(...comparisonData.map(c => c.total)) : 0;
                            
                            return (
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="bg-slate-100">
                                            <th className="p-2 text-left">Proveedor</th>
                                            <th className="p-2 text-center">Items Cotizados</th>
                                            <th className="p-2 text-right">Total</th>
                                            <th className="p-2 text-center">Mejor Precio</th>
                                            <th className="p-2 text-center">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {comparisonData.map((o: any) => (
                                            <tr key={o.provider_id} className={`border-b ${o.total === lowestPrice && comparisonData.length > 1 ? 'bg-green-50' : ''}`}>
                                                <td className="p-2">
                                                    <div className="font-bold">{o.provider_name}</div>
                                                    <div className={`text-xs px-2 py-0.5 rounded inline-block mt-1 ${o.status === 'pendiente' ? 'bg-blue-100 text-blue-700' : o.status === 'recibido' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                                                        {o.status === 'pendiente' ? '📧 Pedido' : o.status === 'recibido' ? '✓ Recibido' : 'Manual'} [{o.status}]
                                                    </div>
                                                </td>
                                                <td className="p-2 text-center">{o.items_count}</td>
                                                <td className="p-2 text-right font-bold">${o.total.toLocaleString()}</td>
                                                <td className="p-2 text-center">
                                                    {o.total === lowestPrice && comparisonData.length > 1 && (
                                                        <span className="bg-green-500 text-white px-2 py-1 rounded text-xs font-bold">MEJOR PRECIO</span>
                                                    )}
                                                </td>
                                                <td className="p-2 text-center">
                                                    <div className="flex gap-1 justify-center flex-wrap">
                                                        {o.status === 'pendiente' && (
                                                            <button onClick={() => openPriceModal(o)} className="text-blue-600 font-bold flex items-center gap-1 text-xs" title="Cargar Precios">
                                                                <FileText size={14}/> Cargar
                                                            </button>
                                                        )}
                                                        {formData.approval_status === 'aprobado' ? (
                                                            <button 
                                                                onClick={() => adjudicate(o.provider_id)} 
                                                                className={`font-bold flex items-center gap-1 text-xs ${o.status === 'pendiente' ? 'text-slate-300 cursor-not-allowed' : 'text-emerald-600 hover:text-emerald-800'}`} 
                                                                title={o.status === 'pendiente' ? 'Debe cargar los precios primero' : 'Adjudicar y crear OC'}
                                                                disabled={o.status === 'pendiente'}
                                                            >
                                                                <CheckCircle size={14}/>
                                                            </button>
                                                        ) : (
                                                            <span className="text-slate-300 flex items-center gap-1 text-xs" title="Requiere aprobación general"><CheckCircle size={14}/></span>
                                                        )}
                                                        <button onClick={() => deleteQuote(o.provider_id)} className="text-red-600 font-bold flex items-center gap-1 text-xs" title="Eliminar"><Trash size={14}/></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {comparisonData.length === 0 && (
                                            <tr><td colSpan={5} className="p-3 text-center text-slate-400">No hay cotizaciones cargadas</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            );
                        })()}
                    </div>
                )}

                {priceModalProvider && (
                    <div className="fixed inset-0 z-[900] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md">
                        <div className="bg-white p-5 rounded-lg w-full max-w-2xl max-h-[80vh] overflow-y-auto">
                            <div className="flex justify-between items-center mb-4 border-b pb-4">
                                <h2 className="text-base font-bold">Cargar Precios - {priceModalProvider.provider_name}</h2>
                                <button onClick={() => setPriceModalProvider(null)}><X /></button>
                            </div>
                            <table className="w-full text-sm">
                                <thead className="bg-slate-100">
                                    <tr>
                                        <th className="p-2 text-left">Ítem</th>
                                        <th className="p-2 text-center">Cant</th>
                                        <th className="p-2 text-right">Precio Unit</th>
                                        <th className="p-2 text-right">Días Entrega</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {priceModalItems.map((item: any, idx: number) => (
                                        <tr key={idx} className="border-t">
                                            <td className="p-2">{item.description}</td>
                                            <td className="p-2 text-center">{item.quantity}</td>
                                            <td className="p-2 text-right">
                                                <input 
                                                    type="number" 
                                                    className="w-24 p-1 border rounded text-right" 
                                                    value={item.price_unit || ''}
                                                    onChange={e => {
                                                        const newItems = [...priceModalItems];
                                                        newItems[idx] = { ...newItems[idx], price_unit: Number(e.target.value) };
                                                        setPriceModalItems(newItems);
                                                    }}
                                                />
                                            </td>
                                            <td className="p-2 text-right">
                                                <input 
                                                    type="number" 
                                                    className="w-20 p-1 border rounded text-right" 
                                                    value={item.delivery_days || 1}
                                                    onChange={e => {
                                                        const newItems = [...priceModalItems];
                                                        newItems[idx] = { ...newItems[idx], delivery_days: Number(e.target.value) };
                                                        setPriceModalItems(newItems);
                                                    }}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <div className="flex gap-2 mt-4">
                                <button onClick={() => setPriceModalProvider(null)} className="flex-1 bg-slate-200 text-slate-700 px-4 py-2 rounded font-bold">Cancelar</button>
                                <button onClick={savePriceModal} className="flex-1 bg-green-600 text-white px-4 py-2 rounded font-bold">Guardar Precios</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
export default QuotesABM;
