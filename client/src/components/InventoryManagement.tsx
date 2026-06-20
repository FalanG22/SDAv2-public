import { useState, useEffect, useRef } from 'react';
import { api, extractRows } from '../services/api';
import { Truck, Package, DollarSign, Plus, Trash2, CheckCircle, AlertCircle, FileText, Upload, Search, Download } from 'lucide-react';
import * as XLSX from 'xlsx';

const InventoryManagement = () => {
    const [activeTab, setActiveTab] = useState('remitos');
    const [providers, setProviders] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Remitos State
    const [newRemito, setNewRemito] = useState({
        docNumber: '',
        providerId: '',
        observations: '',
        items: [] as any[]
    });
    const [itemQuery, setItemQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);

    // Bulk States
    const [bulkData, setBulkData] = useState('');
    const [bulkType, setBulkType] = useState('prices'); // 'prices' or 'stock'
    const [bulkItems, setBulkItems] = useState<any[]>([]);

    useEffect(() => {
        api.get('/providers').then(res => setProviders(extractRows(res.data))).catch(e => console.error(e));
    }, []);

    const searchItem = async (q: string) => {
        if (q.length < 2) return;
        try {
            const res = await api.get(`/articles/search?q=${q}`);
            setSearchResults(res.data);
        } catch (e) { console.error(e); }
    };

    const addItemToRemito = (item: any) => {
        if (newRemito.items.find(i => i.variantId === item.id)) return;
        setNewRemito({
            ...newRemito,
            items: [...newRemito.items, { variantId: item.id, sku: item.sku, name: item.name, quantity: 1, costPrice: 0 }]
        });
        setItemQuery('');
        setSearchResults([]);
    };

    const handleSaveRemito = async (confirm = false) => {
        if (!newRemito.providerId || newRemito.items.length === 0) {
            alert('Complete proveedor y al menos un item');
            return;
        }
        setLoading(true);
        try {
            const res = await api.post('/shipments', newRemito);
            if (confirm) {
                await api.put(`/shipments/${res.data.shipmentId}/confirm`);
                alert('Remito Confirmado y Stock Actualizado');
            } else {
                alert('Borrador Guardado');
            }
            setNewRemito({ docNumber: '', providerId: '', observations: '', items: [] });
        } catch (e) {
            alert('Error al guardar remito');
        } finally {
            setLoading(false);
        }
    };

    // EXCEL / BULK LOGIC
    const downloadTemplate = () => {
        const wb = XLSX.utils.book_new();
        const data = [
            ['SKU', 'VALOR'],
            ['REM-BASICA-ROJ-S', '1500.50'],
            ['REM-BASICA-NEG-M', '2200.00']
        ];
        const ws = XLSX.utils.aoa_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, "Modelo");
        XLSX.writeFile(wb, `Modelo_Carga_${bulkType}.xlsx`);
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            const bstr = evt.target?.result;
            const wb = XLSX.read(bstr, { type: 'binary' });
            const wsname = wb.SheetNames[0];
            const ws = wb.Sheets[wsname];
            const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[];

            // Expected format: SKU in first col, Value in second col
            const items = data.slice(1) // Skip header
                .filter(row => row[0])
                .map(row => ({
                    sku: String(row[0]).trim(),
                    value: parseFloat(row[1]) || 0
                }));

            setBulkItems(items);
            setBulkData(items.map(i => `${i.sku};${i.value}`).join('\n'));
        };
        reader.readAsBinaryString(file);
    };

    const processBulk = async () => {
        const lines = bulkData.split('\n').filter(l => l.trim().includes(';'));
        if (lines.length === 0) {
            alert('Formato inválido. Use SKU;VALOR o suba un Excel.');
            return;
        }

        setLoading(true);
        try {
            const parsedLines = lines.map(line => {
                const [sku, value] = line.split(';');
                return { sku: sku.trim(), value: parseFloat(value) || 0 };
            });

            // 1. Resolve SKUs to Variant IDs in Bulk
            const skus = parsedLines.map(p => p.sku);
            const lookupRes = await api.post('/articles/bulk-lookup', { skus });

            // Create a case-insensitive map
            const lookupMap = new Map();
            lookupRes.data.forEach((v: any) => {
                lookupMap.set(String(v.sku).toLowerCase(), v.id);
            });

            const updates = parsedLines
                .filter(p => lookupMap.has(p.sku.toLowerCase()))
                .map(p => ({ variantId: lookupMap.get(p.sku.toLowerCase()), value: p.value }));

            if (updates.length === 0) {
                alert('No se encontraron SKUs válidos en el sistema');
                setLoading(false);
                return;
            }

            if (bulkType === 'prices') {
                await api.post('/shipments/bulk-prices', {
                    updates: updates.map(u => ({ variantId: u.variantId, price: u.value }))
                });
            } else {
                await api.post('/shipments/bulk-load', {
                    articles: updates.map(u => ({ sku: '', variantId: u.variantId, stock: u.value }))
                });
            }
            alert(`Carga completada: ${updates.length} items actualizados.`);
            setBulkData('');
            setBulkItems([]);
            if (fileInputRef.current) fileInputRef.current.value = '';
        } catch (e: any) {
            const errorMsg = e.response?.data?.details || e.response?.data?.error || 'Error en carga masiva';
            alert(`Error: ${errorMsg}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex justify-between items-end">
                <div>
                    <h2 className="text-3xl font-bold text-slate-800 tracking-tight">Gestión de Inventario</h2>
                    <p className="text-slate-500 font-medium">Control de stock, remitos y precios masivos</p>
                </div>
                <div className="flex bg-white rounded-2xl p-1 shadow-sm border border-slate-200">
                    <button
                        onClick={() => setActiveTab('remitos')}
                        className={`px-6 py-2.5 rounded-xl font-bold transition-all flex items-center gap-2 ${activeTab === 'remitos' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                        <Truck size={18} /> Remitos
                    </button>
                    <button
                        onClick={() => setActiveTab('bulk')}
                        className={`px-6 py-2.5 rounded-xl font-bold transition-all flex items-center gap-2 ${activeTab === 'bulk' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                        <Upload size={18} /> Carga Masiva
                    </button>
                </div>
            </div>

            {activeTab === 'remitos' ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Formulario Izquierda */}
                    <div className="lg:col-span-1 bg-white p-6 rounded-3xl shadow-xl border border-slate-100 space-y-6">
                        <div className="space-y-4">
                            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 uppercase tracking-wider">
                                <FileText size={20} className="text-blue-500" /> Datos del Remito
                            </h3>
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nº Remito / Factura</label>
                                <input
                                    className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-blue-500 outline-none transition font-bold"
                                    placeholder="Ej: 0001-000523"
                                    value={newRemito.docNumber}
                                    onChange={e => setNewRemito({ ...newRemito, docNumber: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Proveedor</label>
                                <select
                                    className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-blue-500 outline-none transition font-bold"
                                    value={newRemito.providerId}
                                    onChange={e => setNewRemito({ ...newRemito, providerId: e.target.value })}
                                >
                                    <option value="">Seleccione Proveedor...</option>
                                    {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Observaciones</label>
                                <textarea
                                    className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-blue-500 outline-none transition h-24"
                                    value={newRemito.observations}
                                    onChange={e => setNewRemito({ ...newRemito, observations: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Items Derecha */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100 relative">
                            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4 uppercase tracking-wider">
                                <Plus size={20} className="text-emerald-500" /> Agregar Productos
                            </h3>
                            <div className="relative">
                                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                    <Search size={20} />
                                </div>
                                <input
                                    className="w-full pl-12 pr-4 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-emerald-500 outline-none transition font-medium"
                                    placeholder="Buscar por SKU o Nombre..."
                                    value={itemQuery}
                                    onChange={e => { setItemQuery(e.target.value); searchItem(e.target.value); }}
                                />
                                {searchResults.length > 0 && (
                                    <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 overflow-hidden max-h-64 overflow-y-auto">
                                        {searchResults.map(item => (
                                            <button
                                                key={item.id}
                                                onClick={() => addItemToRemito(item)}
                                                className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition border-b border-slate-50"
                                            >
                                                <div className="text-left">
                                                    <div className="font-bold text-slate-800">{item.name}</div>
                                                    <div className="text-[10px] font-mono text-slate-400 uppercase">{item.sku}</div>
                                                </div>
                                                <div className="text-emerald-600 font-bold">+ AÑADIR</div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* MOBILE VIEW: REMITO ITEM CARDS */}
                            <div className="md:hidden space-y-4 mt-8">
                                {newRemito.items.map((item, idx) => (
                                    <div key={idx} className="bg-white rounded-3xl border shadow-sm p-5 space-y-4" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                                        <div className="flex justify-between items-start">
                                            <div className="flex flex-col">
                                                <span className="font-bold text-sm uppercase tracking-tight" style={{ color: 'var(--text-primary)' }}>{item.name}</span>
                                                <span className="text-[10px] font-bold text-slate-400 font-mono tracking-widest">{item.sku}</span>
                                            </div>
                                            <button
                                                onClick={() => {
                                                    setNewRemito({ ...newRemito, items: newRemito.items.filter((_, i) => i !== idx) });
                                                }}
                                                className="w-10 h-10 rounded-full bg-red-50 text-red-500 flex items-center justify-center"
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        </div>
                                        
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-1">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Cantidad</p>
                                                <input
                                                    type="number"
                                                    className="w-full p-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-center font-bold focus:border-blue-500 outline-none"
                                                    value={item.quantity}
                                                    onChange={e => {
                                                        const newItems = [...newRemito.items];
                                                        newItems[idx].quantity = parseFloat(e.target.value) || 0;
                                                        setNewRemito({ ...newRemito, items: newItems });
                                                    }}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Costo Unit.</p>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                                                    <input
                                                        type="number"
                                                        className="w-full pl-7 p-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-center font-bold focus:border-blue-500 outline-none"
                                                        value={item.costPrice}
                                                        onChange={e => {
                                                            const newItems = [...newRemito.items];
                                                            newItems[idx].costPrice = parseFloat(e.target.value) || 0;
                                                            setNewRemito({ ...newRemito, items: newItems });
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* DESKTOP VIEW: TABLE */}
                            <div className="hidden md:block mt-8 overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100">
                                            <th className="pb-4">Producto</th>
                                            <th className="pb-4 text-center">Cantidad</th>
                                            <th className="pb-4 text-center">Costo Unit.</th>
                                            <th className="pb-4 text-right">Acción</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {newRemito.items.map((item, idx) => (
                                            <tr key={idx} className="group">
                                                <td className="py-4">
                                                    <div className="font-bold text-slate-800">{item.name}</div>
                                                    <div className="text-[10px] font-mono text-slate-400">{item.sku}</div>
                                                </td>
                                                <td className="py-4 text-center">
                                                    <input
                                                        type="number"
                                                        className="w-20 p-2 bg-slate-50 border-2 border-slate-100 rounded-lg text-center font-bold focus:border-blue-500 outline-none"
                                                        value={item.quantity}
                                                        onChange={e => {
                                                            const newItems = [...newRemito.items];
                                                            newItems[idx].quantity = parseFloat(e.target.value) || 0;
                                                            setNewRemito({ ...newRemito, items: newItems });
                                                        }}
                                                    />
                                                </td>
                                                <td className="py-4 text-center">
                                                    <div className="flex items-center justify-center gap-1 group/input">
                                                        <span className="text-slate-300 font-bold">$</span>
                                                        <input
                                                            type="number"
                                                            className="w-24 p-2 bg-slate-50 border-2 border-slate-100 rounded-lg text-center font-bold focus:border-blue-500 outline-none"
                                                            value={item.costPrice}
                                                            onChange={e => {
                                                                const newItems = [...newRemito.items];
                                                                newItems[idx].costPrice = parseFloat(e.target.value) || 0;
                                                                setNewRemito({ ...newRemito, items: newItems });
                                                            }}
                                                        />
                                                    </div>
                                                </td>
                                                <td className="py-4 text-right">
                                                    <button
                                                        onClick={() => {
                                                            setNewRemito({ ...newRemito, items: newRemito.items.filter((_, i) => i !== idx) });
                                                        }}
                                                        className="text-slate-300 hover:text-red-500 transition p-2"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                        {newRemito.items.length === 0 && (
                                            <tr>
                                                <td colSpan={4} className="py-20 text-center opacity-30 italic font-medium">No hay items en el remito</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div className="mt-8 flex gap-4">
                                <button
                                    disabled={loading || newRemito.items.length === 0}
                                    onClick={() => handleSaveRemito(false)}
                                    className="flex-1 py-4 bg-slate-800 text-white rounded-2xl font-bold text-sm uppercase tracking-widest hover:bg-slate-900 transition disabled:opacity-50"
                                >
                                    Guardar Borrador
                                </button>
                                <button
                                    disabled={loading || newRemito.items.length === 0}
                                    onClick={() => handleSaveRemito(true)}
                                    className="flex-1 py-4 bg-emerald-600 text-white rounded-2xl font-bold text-sm uppercase tracking-widest hover:bg-emerald-700 shadow-lg shadow-emerald-500/30 transition flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    <CheckCircle size={20} /> Confirmar Ingreso (Stock)
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-10">
                    <div className="md:col-span-1 space-y-6">
                        <div className="flex justify-between items-start">
                            <div>
                                <h3 className="text-xl font-bold text-slate-800 tracking-tight">Carga Avanzada</h3>
                                <p className="text-slate-500 text-sm mt-1">Sube datos masivos pegando o subiendo un Excel.</p>
                            </div>
                            <button
                                onClick={downloadTemplate}
                                className="p-3 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100 transition flex items-center gap-2 font-bold text-xs uppercase"
                                title="Descargar Modelo Excel"
                            >
                                <Download size={16} /> Modelo
                            </button>
                        </div>

                        <div className="space-y-4">
                            <button
                                onClick={() => { setBulkType('prices'); setBulkData(''); setBulkItems([]); }}
                                className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between font-bold ${bulkType === 'prices' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-slate-50 border-transparent text-slate-500 hover:border-slate-200'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <DollarSign size={20} /> Lista de Precios
                                </div>
                                {bulkType === 'prices' && <CheckCircle size={18} />}
                            </button>
                            <button
                                onClick={() => { setBulkType('stock'); setBulkData(''); setBulkItems([]); }}
                                className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between font-bold ${bulkType === 'stock' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-slate-50 border-transparent text-slate-500 hover:border-slate-200'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <Package size={20} /> Carga de Stock
                                </div>
                                {bulkType === 'stock' && <CheckCircle size={18} />}
                            </button>
                        </div>

                        <div className="pt-4">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-2">Subir Archivo Excel</label>
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full p-8 border-2 border-dashed border-slate-200 rounded-3xl hover:border-blue-500 hover:bg-blue-50/50 transition cursor-pointer flex flex-col items-center gap-3 text-slate-400"
                            >
                                <Upload size={32} />
                                <span className="text-xs font-bold uppercase tracking-wider">Cargar .xlsx o .csv</span>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    className="hidden"
                                    accept=".xlsx, .xls, .csv"
                                    onChange={handleFileUpload}
                                />
                            </div>
                        </div>

                        <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 space-y-2">
                            <h4 className="text-xs font-bold text-blue-800 uppercase flex items-center gap-2">
                                <AlertCircle size={14} /> Instrucciones
                            </h4>
                            <p className="text-[11px] text-blue-600 leading-relaxed font-medium">
                                Use el botón de arriba para descargar el modelo.<br />
                                Columna A: <span className="font-bold">SKU</span><br />
                                Columna B: <span className="font-bold">VALOR</span>
                            </p>
                        </div>
                    </div>

                    <div className="md:col-span-2 space-y-6">
                        <div className="relative">
                            <div className="absolute right-4 top-4 z-10">
                                <span className="px-3 py-1 bg-slate-800 text-white text-[10px] font-bold rounded-lg uppercase tracking-widest opacity-50">Vista Previa (Texto)</span>
                            </div>
                            <textarea
                                className="w-full h-[350px] p-6 bg-slate-50 border-2 border-slate-100 rounded-3xl focus:border-blue-500 outline-none transition font-mono text-sm leading-relaxed"
                                placeholder="REMER-AZUL-S;2500&#10;PANT-GRI-42;3400.50&#10;..."
                                value={bulkData}
                                onChange={e => setBulkData(e.target.value)}
                            />
                        </div>
                        <button
                            disabled={loading || !bulkData}
                            onClick={processBulk}
                            className={`w-full py-5 rounded-2xl font-bold text-lg uppercase tracking-widest transition-all shadow-xl active:scale-[0.98] disabled:opacity-50 ${bulkType === 'prices' ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'} text-white flex items-center justify-center gap-3`}
                        >
                            {loading ? (
                                <>
                                    <div className="w-5 h-5 border-4 border-white/30 border-t-white rounded-full animate-spin" />
                                    PROCESANDO...
                                </>
                            ) : (
                                <>
                                    <CheckCircle size={24} />
                                    PROCESAR {bulkType === 'prices' ? 'PRECIOS' : 'STOCK'} MASIVO
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default InventoryManagement;

