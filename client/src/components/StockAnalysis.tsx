import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { 
    Search, Package, MapPin, History, ArrowUpRight, ArrowDownLeft, 
    Layers, Warehouse, Box, AlertCircle, ChevronRight,
    TrendingUp, Filter, RefreshCw, X, ChevronLeft, ChevronRight as ChevronRightIcon
} from 'lucide-react';

interface WarehouseStock {
    warehouse_id: number;
    warehouse_name: string;
    warehouse_type: string;
    stock_quantity: number;
    physical_quantity?: number;
    reserved_quantity?: number;
    available_quantity?: number;
    has_stock: boolean;
    locations_count: number;
    locations?: any[];
}

interface StockSummary {
    total_physical?: number;
    total_reserved?: number;
    total_available?: number;
    total_stock?: number;
}

interface Movement {
    ref_id: string;
    item_name: string;
    item_category: string;
    date: string;
    direction: 'ENTRADA' | 'SALIDA';
    type: string;
    document: string;
    quantity: number;
    entity_name: string;
    user_name: string;
    warehouse_name: string;
    sku: string;
    barcode: string;
}

export default function StockAnalysis() {
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [selectedItem, setSelectedItem] = useState<any | null>(null);
    const [warehouseStock, setWarehouseStock] = useState<WarehouseStock[]>([]);
    const [movements, setMovements] = useState<Movement[]>([]);
    const [selectedWarehouse, setSelectedWarehouse] = useState<WarehouseStock | null>(null);
    const [loading, setLoading] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [error, setError] = useState('');
    const [movementPage, setMovementPage] = useState(1);
    const [movementLimit] = useState(10);
    const [movementTotal, setMovementTotal] = useState(0);
    const [movementTotalPages, setMovementTotalPages] = useState(0);
    const [movementWhFilter, setMovementWhFilter] = useState('');
    const [showMovementsModal, setShowMovementsModal] = useState(false);
    const [modalMovements, setModalMovements] = useState<Movement[]>([]);
    const [modalPage, setModalPage] = useState(1);
    const [modalLimit, setModalLimit] = useState(25);
    const [modalTotal, setModalTotal] = useState(0);
    const [modalTotalPages, setModalTotalPages] = useState(0);
    const [modalWhFilter, setModalWhFilter] = useState('');
    const [modalLoading, setModalLoading] = useState(false);
    const [variantIdCache, setVariantIdCache] = useState<number | null>(null);
    const [inputIdCache, setInputIdCache] = useState<number | null>(null);
    const [stockSummary, setStockSummary] = useState<StockSummary | null>(null);

    useEffect(() => {
        if (searchQuery.length > 2) {
            const t = setTimeout(() => performSearch(), 300);
            return () => clearTimeout(t);
        }
        setSearchResults([]);
    }, [searchQuery]);

    const performSearch = async () => {
        setLoading(true);
        try {
            const res = await api.get(`/articles/search?q=${searchQuery}`);
            setSearchResults(res.data);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    const fetchMovements = async (variantId: number | null, inputId: number | null, page: number, limit: number, warehouseName: string) => {
        try {
            const params: any = { page, limit };
            if (variantId) params.variantId = variantId;
            if (inputId) params.inputId = inputId;
            if (warehouseName) params.warehouseName = warehouseName;
            const res = await api.get('/inventory/movements', { params });
            return res.data;
        } catch (e) {
            return { data: [], pagination: { total: 0, totalPages: 0 } };
        }
    };

    const loadMovements = async (page: number, limit: number, whFilter: string) => {
        const res = await fetchMovements(variantIdCache, inputIdCache, page, limit, whFilter);
        setMovements(res.data || []);
        setMovementTotal(res.pagination?.total || 0);
        setMovementTotalPages(res.pagination?.totalPages || 0);
    };

    const handleSelectItem = async (item: any) => {
        setSelectedItem(item);
        setSelectedWarehouse(null);
        setDetailLoading(true);
        setWarehouseStock([]);
        setMovements([]);
        setMovementPage(1);
        setMovementWhFilter('');
        setError('');

        const sku = item.barcode || item.sku || item.article_sku;
        if (!sku) { setError('El artículo seleccionado no tiene un SKU válido'); setDetailLoading(false); return; }

        try {
            const stockRes = await api.get('/stock-query', { params: { sku, variantId: item.variant_id, inputId: item.input_id } });
            const variantId = item.variant_id;
            const inputId = item.input_id;
            setVariantIdCache(variantId);
            setInputIdCache(inputId);

            const result = stockRes.data.results.find((r: any) =>
                (variantId && r.item.variant_id === variantId) || (inputId && r.item.input_id === inputId)
            ) || stockRes.data.results[0];

            if (result) {
                setWarehouseStock(result.stock_by_warehouse || []);
                setStockSummary(result.summary || null);
                const res = await fetchMovements(variantId, inputId, 1, movementLimit, '');
                setMovements(res.data || []);
                setMovementTotal(res.pagination?.total || 0);
                setMovementTotalPages(res.pagination?.totalPages || 0);
            } else {
                setStockSummary(null);
                setError('No se encontró información de stock para este artículo');
            }
        } catch { setError('Error al cargar detalles de stock'); setStockSummary(null); }
        finally { setDetailLoading(false); }
    };

    const handleMovementPageChange = (np: number) => {
        if (np < 1 || np > movementTotalPages) return;
        setMovementPage(np);
        loadMovements(np, movementLimit, movementWhFilter);
    };

    const openMovementsModal = async () => {
        setShowMovementsModal(true);
        setModalPage(1);
        setModalWhFilter('');
        setModalLoading(true);
        const res = await fetchMovements(variantIdCache, inputIdCache, 1, modalLimit, '');
        setModalMovements(res.data || []);
        setModalTotal(res.pagination?.total || 0);
        setModalTotalPages(res.pagination?.totalPages || 0);
        setModalLoading(false);
    };

    const loadModalMovements = async (page: number, limit: number, wh: string) => {
        setModalLoading(true);
        const res = await fetchMovements(variantIdCache, inputIdCache, page, limit, wh);
        setModalMovements(res.data || []);
        setModalTotal(res.pagination?.total || 0);
        setModalTotalPages(res.pagination?.totalPages || 0);
        setModalLoading(false);
    };

    const fmt = (val: number | string | null | undefined) => Number(val || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const whPhysical = (w: WarehouseStock) => Number(w.physical_quantity ?? w.stock_quantity ?? 0);
    const whReserved = (w: WarehouseStock) => Number(w.reserved_quantity ?? 0);
    const whAvailable = (w: WarehouseStock) => Number(w.available_quantity ?? w.stock_quantity ?? 0);
    const activeStock = warehouseStock.filter(w => whPhysical(w) > 0 || whReserved(w) > 0);

    return (
        <div className="flex h-[calc(100vh-64px)] bg-slate-50 text-slate-900 overflow-hidden">
            {/* Sidebar */}
            <div className="w-72 border-r border-slate-200 bg-white flex flex-col shrink-0">
                <div className="p-4 border-b border-slate-100">
                    <h2 className="text-sm font-bold flex items-center gap-2 mb-3 text-indigo-600">
                        <Warehouse className="w-4 h-4" /> Análisis Stock
                    </h2>
                    <div className="relative">
                        <input type="text" placeholder="SKU, Nombre o Código..." value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 outline-none" />
                        <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                        {loading && <RefreshCw className="absolute right-2.5 top-2.5 w-3.5 h-3.5 text-indigo-500 animate-spin" />}
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {searchResults.length > 0 ? searchResults.map(item => (
                        <button key={item.id} onClick={() => handleSelectItem(item)}
                            className={`w-full text-left p-3 rounded-xl transition-all border ${selectedItem?.id === item.id ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-indigo-50'}`}>
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center shrink-0 overflow-hidden border border-slate-200">
                                    {item.ImageURL ? <img src={item.ImageURL} alt="" className="w-full h-full object-cover" /> :
                                        <Package className={`w-4 h-4 ${selectedItem?.id === item.id ? 'text-white' : 'text-slate-400'}`} />}
                                </div>
                                <div className="min-w-0">
                                    <p className={`text-xs font-bold truncate ${selectedItem?.id === item.id ? 'text-white' : 'text-slate-900'}`}>{item.name}</p>
                                    <p className={`text-[9px] font-mono ${selectedItem?.id === item.id ? 'text-indigo-100' : 'text-slate-500'}`}>{item.barcode || item.sku || item.article_sku}</p>
                                </div>
                            </div>
                        </button>
                    )) : searchQuery.length > 2 && !loading ? (
                        <div className="text-center py-8"><AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" /><p className="text-xs font-bold text-slate-500">Sin resultados</p></div>
                    ) : (
                        <div className="text-center py-8"><Search className="w-8 h-8 text-slate-200 mx-auto mb-2" /><p className="text-xs font-bold text-slate-400">Buscar artículos</p></div>
                    )}
                </div>
            </div>

            {/* Main */}
            <div className="flex-1 overflow-y-auto bg-slate-50">
                {error && <div className="m-4 p-3 bg-red-100 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 text-xs font-bold"><AlertCircle className="w-4 h-4" />{error}</div>}

                {!selectedItem ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-300">
                        <Warehouse className="w-32 h-32 opacity-10 mb-4" />
                        <p className="text-lg font-bold tracking-tight opacity-20">STOCK ANALYTICS</p>
                        <p className="text-xs opacity-20 mt-1">Seleccione un producto</p>
                    </div>
                ) : (
                    <div className="p-5 max-w-7xl mx-auto space-y-5">
                        {/* Header */}
                        <div className="bg-white rounded-xl p-5 border border-slate-200 flex items-start justify-between gap-5">
                            <div className="flex items-center gap-4">
                                <div className="w-16 h-16 bg-slate-50 rounded-xl flex items-center justify-center overflow-hidden border border-slate-200 shrink-0">
                                    {selectedItem.ImageURL ? <img src={selectedItem.ImageURL} alt="" className="w-full h-full object-cover" /> :
                                        <Package className="w-6 h-6 text-slate-300" />}
                                </div>
                                <div>
                                    <h1 className="text-lg font-bold text-slate-900">{selectedItem.name}</h1>
                                    <div className="flex flex-wrap gap-2 mt-1">
                                        <span className="px-2.5 py-0.5 bg-slate-100 rounded-lg text-[9px] font-bold text-slate-600">SKU: {selectedItem.article_sku || selectedItem.sku}</span>
                                        <span className="px-2.5 py-0.5 bg-indigo-50 rounded-lg text-[9px] font-bold text-indigo-600">EAN: {selectedItem.barcode}</span>
                                        {selectedItem.origin === 'Insumo' && <span className="px-2.5 py-0.5 bg-amber-50 rounded-lg text-[9px] font-bold text-amber-600">INSUMO</span>}
                                    </div>
                                </div>
                            </div>
                            <div className="bg-indigo-600 rounded-xl px-5 py-4 text-white min-w-[200px]">
                                <p className="text-[8px] uppercase font-bold tracking-wider opacity-80 text-center mb-2">Stock Global</p>
                                <div className="grid grid-cols-3 gap-2 text-center">
                                    <div>
                                        <p className="text-[7px] opacity-70 uppercase font-bold">Físico</p>
                                        <p className="text-sm font-bold tabular-nums">{fmt(stockSummary?.total_physical ?? activeStock.reduce((a, w) => a + whPhysical(w), 0))}</p>
                                    </div>
                                    <div>
                                        <p className="text-[7px] opacity-70 uppercase font-bold">Reserv.</p>
                                        <p className="text-sm font-bold tabular-nums text-amber-200">{fmt(stockSummary?.total_reserved ?? activeStock.reduce((a, w) => a + whReserved(w), 0))}</p>
                                    </div>
                                    <div>
                                        <p className="text-[7px] opacity-70 uppercase font-bold">Disp.</p>
                                        <p className="text-sm font-bold tabular-nums">{fmt(stockSummary?.total_available ?? activeStock.reduce((a, w) => a + whAvailable(w), 0))}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="grid lg:grid-cols-12 gap-5">
                            {/* Left Col */}
                            <div className="lg:col-span-8 space-y-5">
                                {/* Warehouse Grid */}
                                <div className="bg-white rounded-xl p-5 border border-slate-200">
                                    <h3 className="text-sm font-bold flex items-center gap-2 mb-4 text-slate-800">
                                        <div className="w-7 h-7 bg-indigo-50 rounded-lg flex items-center justify-center"><Warehouse className="w-3.5 h-3.5 text-indigo-600" /></div>
                                        Distribución por Depósito
                                    </h3>
                                    <div className="grid md:grid-cols-2 gap-3">
                                        {activeStock.map(wh => (
                                            <button key={wh.warehouse_id} onClick={() => setSelectedWarehouse(wh)}
                                                className={`p-4 rounded-xl border transition-all text-left ${selectedWarehouse?.warehouse_id === wh.warehouse_id ? 'bg-indigo-50 border-indigo-200' : 'bg-slate-50 border-slate-200 hover:border-indigo-200'}`}>
                                                <div className="flex justify-between items-start mb-2">
                                                    <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center border border-slate-200"><Box className="w-4 h-4 text-slate-400" /></div>
                                                    <span className="text-lg font-bold tabular-nums text-emerald-600">{fmt(whAvailable(wh))}</span>
                                                    <p className="text-[8px] text-slate-400 font-bold mt-0.5">fís. {fmt(whPhysical(wh))} · res. {fmt(whReserved(wh))}</p>
                                                </div>
                                                <p className="font-bold text-slate-800 uppercase text-[10px] tracking-wider">#{wh.warehouse_id} {wh.warehouse_name}</p>
                                                <p className="text-[9px] text-slate-400 font-bold mt-0.5 uppercase tracking-tighter">{wh.warehouse_type}</p>
                                                {wh.locations && wh.locations.length > 0 && (
                                                    <div className="mt-3 pt-3 border-t border-slate-200 flex gap-1.5 overflow-x-auto pb-0.5">
                                                        {wh.locations.map((loc: any) => (
                                                            <span key={loc.location_id} className="px-1.5 py-0.5 bg-white border border-slate-100 rounded text-[8px] font-bold text-slate-500 whitespace-nowrap">{loc.location_code}: {fmt(loc.quantity_in_location)}</span>
                                                        ))}
                                                    </div>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Movements */}
                                <div className="bg-white rounded-xl p-5 border border-slate-200">
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="text-sm font-bold flex items-center gap-2 text-slate-800">
                                            <div className="w-7 h-7 bg-indigo-50 rounded-lg flex items-center justify-center"><History className="w-3.5 h-3.5 text-indigo-600" /></div>
                                            Movimientos
                                        </h3>
                                        <button onClick={openMovementsModal} className="text-[9px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 uppercase tracking-wider">Ver todos <ChevronRight size={12} /></button>
                                    </div>
                                    <div className="flex gap-2 mb-3">
                                        <select value={movementWhFilter} onChange={e => { setMovementWhFilter(e.target.value); setMovementPage(1); loadMovements(1, movementLimit, e.target.value); }}
                                            className="text-[9px] p-1.5 border border-slate-200 rounded-lg bg-white font-bold text-slate-600">
                                            <option value="">Todos los depósitos</option>
                                            {activeStock.map(w => <option key={w.warehouse_id} value={w.warehouse_name}>{w.warehouse_name}</option>)}
                                        </select>
                                        <span className="text-[9px] font-bold text-slate-400 self-center ml-auto">{movementTotal} registros</span>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-separate border-spacing-y-1">
                                            <thead>
                                                <tr className="text-slate-400 font-bold uppercase text-[9px] tracking-widest">
                                                    <th className="px-3 py-2">Fecha</th>
                                                    <th className="px-3 py-2">Operación</th>
                                                    <th className="px-3 py-2">Referencia</th>
                                                    <th className="px-3 py-2">Depósito</th>
                                                    <th className="px-3 py-2 text-right">Cant.</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {movements.length > 0 ? movements.map((mov, idx) => (
                                                    <tr key={idx} className="bg-slate-50 hover:bg-slate-100 transition-colors">
                                                        <td className="px-3 py-2 rounded-l-lg font-bold text-slate-500 whitespace-nowrap text-[10px]">{new Date(mov.date).toLocaleDateString()}</td>
                                                        <td className="px-3 py-2">
                                                            <div className="flex items-center gap-1.5">
                                                                <div className={`w-5 h-5 rounded flex items-center justify-center ${mov.direction === 'ENTRADA' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                                                                    {mov.direction === 'ENTRADA' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownLeft className="w-3 h-3" />}
                                                                </div>
                                                                <span className="font-bold text-[9px] uppercase tracking-wider text-slate-700">{mov.type}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-2 font-mono text-[9px] font-bold text-slate-400">{mov.document}</td>
                                                        <td className="px-3 py-2"><span className="flex items-center gap-1 text-[9px] font-bold text-slate-600"><MapPin className="w-2.5 h-2.5 text-indigo-400" />{mov.warehouse_name || '-'}</span></td>
                                                        <td className={`px-3 py-2 rounded-r-lg text-right font-bold text-xs tabular-nums ${mov.direction === 'ENTRADA' ? 'text-green-600' : 'text-red-600'}`}>
                                                            {mov.direction === 'ENTRADA' ? '+' : '-'}{fmt(mov.quantity)}
                                                        </td>
                                                    </tr>
                                                )) : (
                                                    <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-400 italic text-[10px] bg-slate-50 rounded-lg">Sin movimientos</td></tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    {movementTotalPages > 1 && (
                                        <div className="flex items-center justify-center gap-3 mt-3">
                                            <button onClick={() => handleMovementPageChange(movementPage - 1)} disabled={movementPage <= 1} className="p-1 rounded bg-slate-100 text-slate-500 disabled:opacity-30 hover:bg-slate-200 transition"><ChevronLeft size={14} /></button>
                                            <span className="text-[9px] font-bold text-slate-500">Pág. {movementPage} de {movementTotalPages}</span>
                                            <button onClick={() => handleMovementPageChange(movementPage + 1)} disabled={movementPage >= movementTotalPages} className="p-1 rounded bg-slate-100 text-slate-500 disabled:opacity-30 hover:bg-slate-200 transition"><ChevronRightIcon size={14} /></button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Right Col */}
                            <div className="lg:col-span-4 space-y-5">
                                {/* Intelligence */}
                                <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-xl p-5 text-white">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center"><TrendingUp className="w-4 h-4" /></div>
                                        <div><p className="font-bold text-sm leading-none">Inteligencia</p><p className="text-[8px] opacity-70 uppercase tracking-wider font-bold mt-0.5">Status de Inventario</p></div>
                                    </div>
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center py-2 border-b border-white/10">
                                            <span className="text-[10px] font-bold opacity-80 uppercase tracking-wider">Dispersión</span>
                                            <span className="font-bold bg-white/20 px-2 py-0.5 rounded text-[10px]">{activeStock.length > 1 ? 'ALTA' : 'BAJA'}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-2">
                                            <span className="text-[10px] font-bold opacity-80 uppercase tracking-wider">Estado</span>
                                            <span className="px-2 py-0.5 bg-green-400 text-indigo-900 rounded text-[9px] font-bold uppercase">SALUDABLE</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Properties */}
                                <div className="bg-white rounded-xl p-5 border border-slate-200 space-y-4">
                                    <h4 className="text-sm font-bold flex items-center gap-2 text-slate-800">
                                        <div className="w-7 h-7 bg-slate-50 rounded-lg flex items-center justify-center"><Layers className="w-3.5 h-3.5 text-slate-400" /></div>
                                        Propiedades
                                    </h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                            <p className="text-[8px] text-slate-400 uppercase font-bold tracking-wider mb-1">Color</p>
                                            <p className="text-xs font-bold text-slate-900 uppercase truncate">{selectedItem.color_name || 'N/A'}</p>
                                        </div>
                                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                            <p className="text-[8px] text-slate-400 uppercase font-bold tracking-wider mb-1">Talle</p>
                                            <p className="text-xs font-bold text-slate-900 uppercase truncate">{selectedItem.size_code || 'N/A'}</p>
                                        </div>
                                    </div>
                                    <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
                                        <p className="text-[8px] text-indigo-400 uppercase font-bold tracking-wider mb-0.5">Origen</p>
                                        <p className="text-xs font-bold text-indigo-900 uppercase flex items-center gap-1.5"><Filter className="w-3 h-3" />{selectedItem.origin}</p>
                                    </div>
                                </div>

                                {/* Stock per Warehouse */}
                                <div className="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
                                    <h4 className="text-sm font-bold flex items-center gap-2 text-slate-800">
                                        <div className="w-7 h-7 bg-indigo-50 rounded-lg flex items-center justify-center"><Box className="w-3.5 h-3.5 text-indigo-600" /></div>
                                        Stock por Depósito
                                    </h4>
                                    {activeStock.length > 0 ? activeStock.map(wh => {
                                        const physical = whPhysical(wh);
                                        const reserved = whReserved(wh);
                                        const available = whAvailable(wh);
                                        return (
                                            <div key={wh.warehouse_id} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                                <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">#{wh.warehouse_id} {wh.warehouse_name}</p>
                                                <div className="grid grid-cols-3 gap-1.5 text-center">
                                                    <div className="p-1.5 bg-white rounded-lg border border-slate-200"><p className="text-[7px] font-bold text-slate-400 uppercase tracking-wider">Físico</p><p className="text-xs font-bold text-indigo-600">{fmt(physical)}</p></div>
                                                    <div className="p-1.5 bg-white rounded-lg border border-slate-200"><p className="text-[7px] font-bold text-slate-400 uppercase tracking-wider">Reservado</p><p className="text-xs font-bold text-amber-600">{fmt(reserved)}</p></div>
                                                    <div className="p-1.5 bg-white rounded-lg border border-slate-200"><p className="text-[7px] font-bold text-slate-400 uppercase tracking-wider">Disponible</p><p className="text-xs font-bold text-emerald-600">{fmt(available)}</p></div>
                                                </div>
                                            </div>
                                        );
                                    }) : <p className="text-center text-[9px] font-bold text-slate-400 py-3">Sin stock</p>}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Modal */}
                {showMovementsModal && (
                    <div className="fixed inset-0 z-[900] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
                        <div className="bg-white p-5 rounded-xl w-full max-w-5xl max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-sm font-bold flex items-center gap-2 text-slate-800"><History className="w-4 h-4 text-indigo-600" />Todos los Movimientos</h3>
                                <button onClick={() => setShowMovementsModal(false)} className="p-1.5 hover:bg-slate-100 rounded-lg transition"><X size={16} /></button>
                            </div>
                            <div className="flex gap-2 mb-3 flex-wrap items-center">
                                <select value={modalWhFilter} onChange={e => { setModalWhFilter(e.target.value); setModalPage(1); loadModalMovements(1, modalLimit, e.target.value); }}
                                    className="text-[9px] p-1.5 border border-slate-200 rounded-lg bg-white font-bold text-slate-600">
                                    <option value="">Todos los depósitos</option>
                                    {activeStock.map(w => <option key={w.warehouse_id} value={w.warehouse_name}>{w.warehouse_name}</option>)}
                                </select>
                                <select value={modalLimit} onChange={e => { const v = Number(e.target.value); setModalLimit(v); setModalPage(1); loadModalMovements(1, v, modalWhFilter); }}
                                    className="text-[9px] p-1.5 border border-slate-200 rounded-lg bg-white font-bold text-slate-600">
                                    <option value={10}>10 págs</option>
                                    <option value={25}>25 págs</option>
                                    <option value={50}>50 págs</option>
                                    <option value={100}>100 págs</option>
                                </select>
                                <span className="text-[9px] font-bold text-slate-400">{modalTotal} registros</span>
                            </div>
                            {modalLoading ? (
                                <div className="text-center py-8"><RefreshCw className="w-6 h-6 animate-spin text-indigo-500 mx-auto" /></div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-separate border-spacing-y-0.5">
                                        <thead><tr className="text-slate-400 font-bold uppercase text-[8px] tracking-widest"><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Operación</th><th className="px-3 py-2">Ref.</th><th className="px-3 py-2">Depósito</th><th className="px-3 py-2 text-right">Cant.</th></tr></thead>
                                        <tbody>
                                            {modalMovements.length > 0 ? modalMovements.map((mov, idx) => (
                                                <tr key={idx} className="bg-slate-50 hover:bg-slate-100 transition-colors">
                                                    <td className="px-3 py-2 rounded-l-lg font-bold text-slate-500 whitespace-nowrap text-[10px]">{new Date(mov.date).toLocaleDateString()}</td>
                                                    <td className="px-3 py-2"><div className="flex items-center gap-1.5"><div className={`w-5 h-5 rounded flex items-center justify-center ${mov.direction === 'ENTRADA' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>{mov.direction === 'ENTRADA' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownLeft className="w-3 h-3" />}</div><span className="font-bold text-[8px] uppercase tracking-wider text-slate-700">{mov.type}</span></div></td>
                                                    <td className="px-3 py-2 font-mono text-[8px] font-bold text-slate-400">{mov.document}</td>
                                                    <td className="px-3 py-2 text-[9px] font-bold text-slate-600">{mov.warehouse_name || '-'}</td>
                                                    <td className={`px-3 py-2 rounded-r-lg text-right font-bold text-xs tabular-nums ${mov.direction === 'ENTRADA' ? 'text-green-600' : 'text-red-600'}`}>{mov.direction === 'ENTRADA' ? '+' : '-'}{fmt(mov.quantity)}</td>
                                                </tr>
                                            )) : <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-400 italic text-[10px]">Sin movimientos</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            {modalTotalPages > 1 && (
                                <div className="flex items-center justify-center gap-3 mt-3">
                                    <button onClick={() => { const p = modalPage - 1; setModalPage(p); loadModalMovements(p, modalLimit, modalWhFilter); }} disabled={modalPage <= 1} className="p-1 rounded bg-slate-100 text-slate-500 disabled:opacity-30 hover:bg-slate-200 transition"><ChevronLeft size={14} /></button>
                                    <span className="text-[9px] font-bold text-slate-500">Pág. {modalPage} de {modalTotalPages}</span>
                                    <button onClick={() => { const p = modalPage + 1; setModalPage(p); loadModalMovements(p, modalLimit, modalWhFilter); }} disabled={modalPage >= modalTotalPages} className="p-1 rounded bg-slate-100 text-slate-500 disabled:opacity-30 hover:bg-slate-200 transition"><ChevronRightIcon size={14} /></button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

