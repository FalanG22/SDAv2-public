import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, extractRows } from '../services/api';
import { Search, ChevronLeft, ChevronRight, Download, Package, PackageOpen, LayoutGrid, CalendarDays, ArrowRightLeft, ChevronDown, Plus, X, Settings2 } from 'lucide-react';
import PrintableInvoice from './PrintableInvoice';
import PrintableRemito from './PrintableRemito';
import ProductionOrderModal from './ProductionOrderModal';
import * as XLSX from 'xlsx';

const StockMovements = () => {
    const navigate = useNavigate();
    const [movements, setMovements] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    
    // Filters & Pagination
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const [search, setSearch] = useState('');
    const [type, setType] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [viewingSaleId, setViewingSaleId] = useState<number | null>(null);
    const [viewingRemitoId, setViewingRemitoId] = useState<number | null>(null);
    const [viewingOrderId, setViewingOrderId] = useState<number | null>(null);
    const [viewingAdjustDocument, setViewingAdjustDocument] = useState<string | null>(null);
    const [viewingAdjustData, setViewingAdjustData] = useState<any>(null);
    const limit = 50;

    const [warehouses, setWarehouses] = useState<any[]>([]);
    const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');

    // Fetch warehouses on mount
    useEffect(() => {
        const fetchWarehouses = async () => {
            try {
                const res = await api.get('/warehouses');
                setWarehouses(res.data);
                if (res.data.length > 0 && !selectedWarehouseId) {
                    setSelectedWarehouseId(res.data[0].id.toString());
                }
            } catch (e) { console.error('Error fetching warehouses:', e); }
        };
        fetchWarehouses();
    }, []);

// Adjustment Modal State
    const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
    const [adjustSearch, setAdjustSearch] = useState('');
    const [adjustResults, setAdjustResults] = useState<any[]>([]);
    const [selectedAdjustItem, setSelectedAdjustItem] = useState<any>(null);
    const [realStockInput, setRealStockInput] = useState<number | string>('');
    const [adjustReason, setAdjustReason] = useState('Diferencia de Inventario');
    const [adjustNotes, setAdjustNotes] = useState('');
    const [itemLocations, setItemLocations] = useState<any[]>([]);
    const [selectedLocationId, setSelectedLocationId] = useState<string>('');
    const [showLocationSelector, setShowLocationSelector] = useState(false);
    const [allLocations, setAllLocations] = useState<any[]>([]);

    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
    const [isTransferMode, setIsTransferMode] = useState(false);
    const [selectedTargetWarehouseId, setSelectedTargetWarehouseId] = useState<string>('');
    const [sourceLocations, setSourceLocations] = useState<any[]>([]);
    const [targetLocations, setTargetLocations] = useState<any[]>([]);
    const [selectedSourceLocationId, setSelectedSourceLocationId] = useState<string>('');
    const [selectedTargetLocationId, setSelectedTargetLocationId] = useState<string>('');
    const [loadingSourceLocations, setLoadingSourceLocations] = useState(false);
    const [loadingTargetLocations, setLoadingTargetLocations] = useState(false);
    const [placementSuggestions, setPlacementSuggestions] = useState<any[]>([]);
    const [suggestionMessage, setSuggestionMessage] = useState('');
    const [showSuggestionPanel, setShowSuggestionPanel] = useState(false);

    useEffect(() => {
        fetchMovements();
    }, [page, type, startDate, endDate]);

    // Handle search debounce
    useEffect(() => {
        const timer = setTimeout(() => {
            if (page === 1) fetchMovements();
            else setPage(1); // changing page will trigger fetch
        }, 500);
        return () => clearTimeout(timer);
    }, [search]);

useEffect(() => {
        if (viewingAdjustDocument) {
            api.get(`/inventory/adjustments/${viewingAdjustDocument}`)
                .then(r => setViewingAdjustData(r.data))
                .catch(() => setViewingAdjustData(null));
        } else {
            setViewingAdjustData(null);
        }
    }, [viewingAdjustDocument]);

    // Fetch item locations when an item is selected
    useEffect(() => {
        if (!selectedAdjustItem) {
            setItemLocations([]);
            setSelectedLocationId('');
            setShowLocationSelector(false);
            setSelectedWarehouseId('');
            return;
        }

        const fetchLocations = async () => {
            try {
                const itemType = selectedAdjustItem.itemType;
                const itemId = itemType === 'VARIANT' ? (selectedAdjustItem.variant_id || selectedAdjustItem.variantid) : selectedAdjustItem.input_id;
                const res = await api.get('/inventory/item-locations', {
                    params: { itemType, itemId }
                });
                const locs = Array.isArray(res.data) ? res.data : (res.data?.items || []);
                setItemLocations(locs);
                if (locs.length > 0) {
                    setSelectedWarehouseId(locs[0].warehouse_id.toString());
                }
            } catch (e) {
                console.error('Error fetching item locations:', e);
                setItemLocations([]);
            }
        };

        fetchLocations();
    }, [selectedAdjustItem]);

    // Fetch all warehouse locations for manual selection
    useEffect(() => {
        if (!showLocationSelector) return;
        
        const fetchAllLocations = async () => {
            try {
                const res = await api.get('/inventory/locations');
                setAllLocations(res.data);
            } catch (e) {
                console.error('Error fetching locations:', e);
            }
        };

        fetchAllLocations();
    }, [showLocationSelector]);

    // Fetch WMS locations for source warehouse in transfer mode
    useEffect(() => {
        if (!isTransferMode || !selectedAdjustItem || !selectedWarehouseId) {
            setSourceLocations([]);
            setSelectedSourceLocationId('');
            return;
        }
        const fetchSourceLocations = async () => {
            setLoadingSourceLocations(true);
            try {
                const itemType = selectedAdjustItem.itemType;
                const itemId = itemType === 'VARIANT' ? selectedAdjustItem.variant_id : selectedAdjustItem.input_id;
                const res = await api.get('/inventory/stock-by-location', {
                    params: { itemType, itemId, warehouseId: selectedWarehouseId }
                });
                const locs = Array.isArray(res.data) ? res.data : (res.data?.items || []);
                setSourceLocations(locs.filter((l: any) => Number(l.quantity) > 0));
            } catch (e) {
                console.error('Error fetching source locations:', e);
                setSourceLocations([]);
            } finally {
                setLoadingSourceLocations(false);
            }
        };
        fetchSourceLocations();
    }, [isTransferMode, selectedAdjustItem, selectedWarehouseId]);

    // Fetch WMS locations for target warehouse in transfer mode
    useEffect(() => {
        if (!isTransferMode || !selectedAdjustItem || !selectedTargetWarehouseId) {
            setTargetLocations([]);
            setSelectedTargetLocationId('');
            return;
        }
        const fetchTargetLocations = async () => {
            setLoadingTargetLocations(true);
            try {
                const itemType = selectedAdjustItem.itemType;
                const itemId = itemType === 'VARIANT' ? selectedAdjustItem.variant_id : selectedAdjustItem.input_id;
                const res = await api.get('/inventory/stock-by-location', {
                    params: { itemType, itemId, warehouseId: selectedTargetWarehouseId }
                });
                const locs = Array.isArray(res.data) ? res.data : (res.data?.items || []);
                setTargetLocations(locs);
            } catch (e) {
                console.error('Error fetching target locations:', e);
                setTargetLocations([]);
            } finally {
                setLoadingTargetLocations(false);
            }
        };
        fetchTargetLocations();
    }, [isTransferMode, selectedAdjustItem, selectedTargetWarehouseId]);

    // Fetch placement suggestions when panel is shown
    useEffect(() => {
        if (!showSuggestionPanel || !selectedAdjustItem || !selectedTargetWarehouseId) return;

        const fetchSuggestions = async () => {
            try {
                const itemType = selectedAdjustItem.itemType;
                const itemId = itemType === 'VARIANT' ? selectedAdjustItem.variant_id : selectedAdjustItem.input_id;
                const res = await api.get('/inventory/suggest-placement', {
                    params: { itemType, itemId, warehouseId: selectedTargetWarehouseId }
                });
                setPlacementSuggestions(res.data.suggestions || []);
                setSuggestionMessage(res.data.message || '');
                // Auto-select first suggestion if exists
                const suggestions = res.data.suggestions || [];
                if (suggestions.length > 0) {
                    setSelectedTargetLocationId(suggestions[0].location_id.toString());
                }
            } catch (e) {
                console.error('Error fetching suggestions:', e);
                setPlacementSuggestions([]);
                setSuggestionMessage('Error al obtener sugerencias de ubicación');
            }
        };
        fetchSuggestions();
    }, [showSuggestionPanel, selectedAdjustItem, selectedTargetWarehouseId]);

    const fetchMovements = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                page: String(page),
                limit: String(limit),
                ...(search && { search }),
                ...(type && { type }),
                ...(startDate && { startDate }),
                ...(endDate && { endDate })
            });

            const res = await api.get(`/inventory/movements?${params.toString()}`);
            setMovements(extractRows(res.data));
            
            const pag = res.data.pagination || res.data;
            const total = pag.total || 0;
            const limitVal = pag.limit || limit;
            setTotalPages(pag.totalPages || Math.ceil(total / limitVal) || 1);
            setTotalItems(total);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleAdjustSearch = async (q: string) => {
        setAdjustSearch(q);
        if (q.length < 2) return setAdjustResults([]);
        try {
            const [variantsRes, inputsRes] = await Promise.all([
                api.get('/articles/search', { params: { q, limit: 10 } }),
                api.get('/production/inputs', { params: { q, limit: 10 } })
            ]);
            const combined = [
                ...variantsRes.data.map((v: any) => ({ ...v, itemType: 'VARIANT' })),
                ...inputsRes.data.data.map((i: any) => ({ ...i, itemType: 'INPUT' }))
            ];
            setAdjustResults(combined.slice(0, 10));
        } catch (e) {
            console.error(e);
        }
    };

    const submitAdjustment = async (executionMode?: string) => {
        if (!selectedAdjustItem) return alert('Seleccione un artículo');

        if (isTransferMode) {
            if (!selectedWarehouseId) return alert('Seleccione el depósito de origen');
            if (!selectedTargetWarehouseId) return alert('Seleccione el depósito de destino');
            if (!realStockInput || Number(realStockInput) <= 0) return alert('Ingrese la cantidad a transferir');

            // Si target tiene WMS y no se eligió ubicación destino, mostrar sugerencias
            const targetWh = warehouses.find(w => w.id.toString() === selectedTargetWarehouseId);
            if (targetWh?.uses_wms && !selectedTargetLocationId && executionMode === undefined) {
                setShowSuggestionPanel(true);
                return;
            }

            try {
                const payload: any = {
                    itemId: selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.variant_id : selectedAdjustItem.input_id,
                    itemType: selectedAdjustItem.itemType,
                    sourceWarehouseId: Number(selectedWarehouseId),
                    targetWarehouseId: Number(selectedTargetWarehouseId),
                    quantity: Number(realStockInput),
                    notes: adjustNotes,
                    sourceLocationId: selectedSourceLocationId ? Number(selectedSourceLocationId) : null,
                    targetLocationId: selectedTargetLocationId ? Number(selectedTargetLocationId) : null
                };

                if (executionMode) {
                    payload.executionMode = executionMode;
                }

                await api.post('/inventory/transfer', payload);
                setIsAdjustModalOpen(false);
                fetchMovements();
                if (executionMode === 'pick_task') {
                    alert('Tarea de picking generada. El operario deberá confirmar el movimiento.');
                } else {
                    alert('Transferencia completada exitosamente.');
                }
            } catch (e: any) {
                alert(e.response?.data?.error || 'Error al realizar transferencia');
            }
        } else {
            if (realStockInput === '') return alert('Ingrese el stock real');
            if (!adjustReason) return alert('Seleccione un motivo');
            if (!selectedWarehouseId) return alert('Seleccione el depósito donde se realizará el ajuste');

            const whStock = itemLocations.find(l => l.warehouse_id.toString() === selectedWarehouseId)?.stock_quantity || 0;
            const currentStock = Number(whStock);
            if (Number(realStockInput) === currentStock) {
                return alert('El stock real ingresado es igual al sistema. No hay ajuste.');
            }

            try {
                await api.post('/inventory/adjust', {
                    itemId: selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.variant_id : selectedAdjustItem.input_id,
                    itemType: selectedAdjustItem.itemType,
                    currentStock: currentStock,
                    realStock: Number(realStockInput),
                    reason: adjustReason,
                    notes: adjustNotes,
                    warehouseId: Number(selectedWarehouseId),
                    locationId: selectedLocationId ? Number(selectedLocationId) : null
                });
                setIsAdjustModalOpen(false);
                fetchMovements();
                alert('Ajuste de inventario completado exitosamente.');
            } catch (e: any) {
                alert(e.response?.data?.error || 'Error al ajustar inventario');
            }
        }
    };

    const getTypeColor = (tipo: string) => {
        switch (tipo) {
            case 'VENTA': return 'bg-purple-100 text-purple-700 border-purple-300';
            case 'NC': return 'bg-rose-100 text-rose-700 border-rose-300';
            case 'ND': return 'bg-orange-100 text-orange-700 border-orange-300';
            case 'COMPRA': return 'bg-emerald-100 text-emerald-700 border-emerald-300';
            case 'REMITO': return 'bg-blue-100 text-blue-700 border-blue-300';
            case 'PRODUCCION': return 'bg-amber-100 text-amber-700 border-amber-300';
            case 'CONSUMO_PROD': return 'bg-rose-50 text-rose-600 border-rose-200';
            case 'AJUSTE_MANUAL': return 'bg-cyan-100 text-cyan-700 border-cyan-300';
            default: return 'bg-slate-100 text-slate-700 border-slate-300';
        }
    };

    return (
        <div className="space-y-5 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
<h1 className="text-lg font-bold text-gray-800 flex items-center gap-3">
                        <ArrowRightLeft size={20} className="text-indigo-600" /> Movimientos de Stock
                    </h1>
                    <p className="text-gray-400 text-xs font-medium mt-0.5">Historial unificado de entradas y salidas de artículos e insumos</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => {
                            setIsTransferMode(true);
                            setAdjustReason('Transferencia entre Depósitos');
                            setAdjustNotes('');
                            setRealStockInput('');
                            setSelectedAdjustItem(null);
                            setAdjustSearch('');
                            setAdjustResults([]);
                            setSelectedTargetWarehouseId('');
                            setSourceLocations([]);
                            setTargetLocations([]);
                            setSelectedSourceLocationId('');
                            setSelectedTargetLocationId('');
                            setIsAdjustModalOpen(true);
                        }}
className="flex shrink-0 items-center justify-center gap-2 bg-emerald-600 text-white px-4 py-2.5 rounded-lg font-bold text-[10px] uppercase tracking-[0.1em] shadow hover:bg-emerald-700 active:scale-95 transition-all whitespace-nowrap"
                    >
                        <ArrowRightLeft size={14} /> TRANSFERIR
                    </button>
                    <button
                        onClick={() => {
                            setIsTransferMode(false);
                            setAdjustReason('Diferencia de Inventario');
                            setAdjustNotes('');
                            setRealStockInput('');
                            setSelectedAdjustItem(null);
                            setAdjustSearch('');
                            setAdjustResults([]);
                            setIsAdjustModalOpen(true);
                        }}
className="flex shrink-0 items-center justify-center gap-2 bg-indigo-600 text-white px-4 py-2.5 rounded-lg font-bold text-[10px] uppercase tracking-[0.1em] shadow hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap"
                    >
                        <Plus size={14} /> AJUSTE MANUAL
                    </button>
                </div>
            </header>

            {/* Filters Bar */}
            <div className="bg-white p-3 rounded-xl shadow border border-slate-100 flex flex-col md:flex-row gap-3 items-center">
                <div className="relative flex-1 group w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={14} />
                    <input
                        placeholder="Buscar por Nombre, Doc, SKU..."
                        className="w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 focus:bg-white font-bold text-xs transition-all"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    <select
                        className="flex-1 md:w-40 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 font-bold text-xs text-slate-600 appearance-none"
                        value={type}
                        onChange={(e) => setType(e.target.value)}
                    >
                        <option value="">Tipo: Todos</option>
                        <option value="VENTA">Ventas</option>
                        <option value="NC">Notas Crédito</option>
                        <option value="COMPRA">Compras</option>
                        <option value="REMITO">Remitos</option>
                        <option value="PRODUCCION">Producción</option>
                        <option value="AJUSTE">Ajustes Manuales</option>
                    </select>
                    
                    <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200">
                        <input
                            type="date"
                            className="bg-transparent outline-none text-[10px] font-bold p-1.5"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                        />
                        <span className="text-slate-300 text-[9px]">/</span>
                        <input
                            type="date"
                            className="bg-transparent outline-none text-[10px] font-bold p-1.5"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            {/* Mobile Cards Feed */}
            <div className="md:hidden space-y-3 px-4">
                {loading && movements.length === 0 ? (
                    <div className="py-16 text-center animate-pulse font-bold text-slate-300 uppercase tracking-widest">Cargando movimientos...</div>
                ) : movements.length === 0 ? (
                    <div className="py-16 text-center text-slate-300 font-bold italic">No se encontraron movimientos</div>
                ) : (
                    movements.map((m, idx) => {
                        const isExpanded = expandedCardId === idx;
                        const isPositive = m.direction === 'ENTRADA';
                        
                        return (
                            <div key={idx} className="bg-white rounded-xl border shadow-sm overflow-hidden transition-all duration-300">
                                {/* VISTA CERRADA (CABECERA) */}
                                <div 
                                    onClick={() => setExpandedCardId(isExpanded ? null : idx)}
                                    className="p-3 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                                >
                                    <div className="flex flex-col min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-[11px] font-bold text-slate-800 tracking-tight">
                                                {new Date(m.date).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-md border text-[8px] font-bold uppercase tracking-widest ${getTypeColor(m.type)}`}>
                                                {m.type}
                                            </span>
                                        </div>
                                        <span className="text-[12px] font-bold text-slate-600 uppercase tracking-tight truncate w-[200px]">
                                            {m.item_name}
                                        </span>
                                    </div>
                                    
                                    <div className="flex items-center gap-3 shrink-0">
                                        <span className={`text-lg font-bold font-mono ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                                            {isPositive ? '+' : '-'}{Number(m.quantity || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                        <div className={`transition-transform duration-300 text-slate-300 ${isExpanded ? 'rotate-180' : ''}`}>
                                            <ChevronDown size={18} />
                                        </div>
                                    </div>
                                </div>

                                {/* VISTA ABIERTA (CONTENIDO EXPANDIDO) */}
                                <div className={`grid transition-all duration-300 ease-in-out bg-slate-50/50 ${isExpanded ? 'grid-rows-[1fr] opacity-100 border-t border-slate-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                    <div className="overflow-hidden">
                                        <div className="p-3 space-y-3">
                                            
                                            {/* Fila 1: Operación y Almacén */}
                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="flex flex-col">
                                                    <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Comprobante</span>
                                                    
                                                    {m.type === 'PRODUCCION' || m.type === 'CONSUMO_PROD' ? (
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); navigate(`/production?tab=orders&search=${m.document.replace('OP-', '')}`); }}
                                                            className="text-[11px] font-mono font-bold text-indigo-600 underline text-left truncate max-w-full"
                                                        >
                                                            {m.document}
                                                        </button>
                                                    ) : m.type === 'COMPRA' ? (
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); navigate(`/purchases?tab=orders&search=${m.document}`); }}
                                                            className="text-[11px] font-mono font-bold text-emerald-600 underline text-left truncate max-w-full"
                                                        >
                                                            {m.document}
                                                        </button>
                                                    ) : ['VENTA', 'NC', 'ND'].includes(m.type) && m.ref_id ? (
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); setViewingSaleId(parseInt(m.ref_id)); }}
                                                            className="text-[11px] font-mono font-bold text-purple-600 underline text-left truncate max-w-full"
                                                        >
                                                            {m.document}
                                                        </button>
                                                    ) : m.type === 'REMITO' && m.ref_id ? (
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); setViewingRemitoId(parseInt(m.ref_id)); }}
                                                            className="text-[11px] font-mono font-bold text-blue-600 underline text-left truncate max-w-full"
                                                        >
                                                            {m.document}
                                                        </button>
                                                    ) : (
                                                        <span className="text-[11px] font-mono font-bold text-slate-700 truncate max-w-full" title={m.document}>{m.document}</span>
                                                    )}
                                                </div>
                                                <div className="flex flex-col border-l border-slate-200 pl-4">
                                                    <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Locación / Depósito</span>
                                                    <div className="flex items-center gap-1.5">
                                                        <Package size={12} className="text-slate-400" />
                                                        <span className="text-xs font-bold text-slate-700 truncate">{m.warehouse_name || 'Almacén Principal'}</span>
                                                    </div>
                                                </div>
                                            </div>
                                                
                                            <div className="flex flex-col">
                                                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Entidad</span>
                                                <span className="text-[11px] font-bold text-slate-700 uppercase truncate">{m.entity_name || m.user_name || 'Sistema'}</span>
                                            </div>

                                            {/* Fila 2: Etiquetas del Producto */}
                                            <div className="flex flex-col pt-2 border-t border-slate-100">
                                                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Identificadores</span>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-[9px] font-bold text-slate-500">{m.item_category}</span>
                                                    {m.sku && <span className="font-mono text-[9px] font-bold text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">SKU: {m.sku}</span>}
                                                    {m.barcode && <span className="font-mono text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">CB: {m.barcode}</span>}
                                                </div>
                                            </div>

                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block bg-white rounded-xl shadow border border-slate-100 overflow-hidden flex flex-col">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                <th className="px-4 py-2">Fecha / Usuario</th>
                                <th className="px-4 py-2 text-center">Tipo / Ref</th>
                                <th className="px-4 py-2">Artículo / Insumo</th>
                                <th className="px-4 py-2">Depósito & Entidad</th>
                                <th className="px-4 py-2 text-right">Cantidad</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {loading && movements.length === 0 ? (
                                <tr><td colSpan={5} className="p-12 text-center text-slate-400 animate-pulse font-bold">Cargando historial de movimientos...</td></tr>
                            ) : movements.length === 0 ? (
                                <tr><td colSpan={5} className="p-12 text-center text-slate-300 italic">No se encontraron movimientos para los filtros seleccionados</td></tr>
                            ) : (
                                  movements.map((m, idx) => (
                                    <tr key={idx} className="hover:bg-indigo-50/40 transition-colors group border-b border-slate-50">
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] font-bold text-slate-800 tracking-tight">{new Date(m.date).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest hidden lg:block">• {m.user_name || 'Sistema'}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex items-center justify-center gap-2">
                                                <div 
                                                  onClick={() => {
                                                      if (['VENTA', 'NC', 'ND'].includes(m.type) && m.ref_id) {
                                                          setViewingSaleId(parseInt(m.ref_id));
                                                      } else if (m.type === 'REMITO' && m.ref_id) {
                                                          setViewingRemitoId(parseInt(m.ref_id));
                                                      } else if ((m.type === 'PRODUCCION' || m.type === 'CONSUMO_PROD') && m.document) {
                                                          setViewingOrderId(parseInt(m.document.replace('OP-', '')));
                                                      } else if (m.type === 'AJUSTE_MANUAL' && m.document) {
                                                          setViewingAdjustDocument(m.document);
                                                      }
                                                  }}
                                                  className={`px-2 py-0.5 rounded-md border text-[9px] font-bold uppercase tracking-widest flex items-center gap-1 transition-all shrink-0 ${getTypeColor(m.type)} ${['VENTA', 'NC', 'ND', 'REMITO', 'PRODUCCION', 'CONSUMO_PROD', 'AJUSTE_MANUAL'].includes(m.type) ? 'cursor-pointer hover:shadow-md active:scale-95' : ''}`}
                                                >
                                                    {m.type}
                                                </div>
                                                {m.type === 'PRODUCCION' || m.type === 'CONSUMO_PROD' ? (
                                                    <button 
                                                        onClick={() => setViewingOrderId(parseInt(m.document.replace('OP-', '')))}
                                                        className="text-[10px] font-mono font-bold text-indigo-600 hover:text-indigo-800 underline whitespace-nowrap active:scale-95 transition-transform truncate max-w-[100px]"
                                                        title="Ver detalles de la Orden de Producción"
                                                    >
                                                        {m.document}
                                                    </button>
                                                ) : m.type === 'COMPRA' ? (
                                                    <button 
                                                        onClick={() => navigate(`/purchases?tab=orders&search=${m.document}`)}
                                                        className="text-[10px] font-mono font-bold text-emerald-600 hover:text-emerald-800 underline whitespace-nowrap active:scale-95 transition-transform truncate max-w-[100px]"
                                                        title="Ver detalles de la Orden de Compra"
                                                    >
                                                        {m.document}
                                                    </button>
                                                ) : m.type === 'AJUSTE_MANUAL' ? (
                                                    <button 
                                                        onClick={() => setViewingAdjustDocument(m.document)}
                                                        className="text-[10px] font-mono font-bold text-cyan-600 hover:text-cyan-800 underline whitespace-nowrap active:scale-95 transition-transform truncate max-w-[100px]"
                                                        title="Ver detalles del Ajuste"
                                                    >
                                                        {m.document}
                                                    </button>
                                                ) : (
                                                    <span className="text-[10px] font-mono font-bold text-slate-500 whitespace-nowrap truncate max-w-[100px]">{m.document}</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-2">
                                                <div className="shrink-0">
                                                    {m.item_category === 'PT/SE' ? <Package size={14} className="text-indigo-400" /> : <PackageOpen size={14} className="text-emerald-400" /> }
                                                </div>
                                                <span className="text-[11px] font-bold text-slate-800 uppercase tracking-tight truncate max-w-[200px] lg:max-w-[300px]">{m.item_name}</span>
                                                <div className="hidden md:flex items-center gap-1 shrink-0 ml-1">
                                                    <span className="text-[8px] font-bold text-slate-400">{m.item_category}</span>
                                                    {m.sku ? <span className="font-mono text-[8px] font-bold text-indigo-500 bg-indigo-50 px-1 py-0.5 rounded border border-indigo-100">SKU: {m.sku}</span> : null}
                                                    {m.barcode ? <span className="font-mono text-[8px] font-bold text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded border border-emerald-100">CB: {m.barcode}</span> : null}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex flex-col">
                                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest truncate max-w-[150px] block">{m.entity_name || '-'}</span>
                                                <span className="text-[8px] font-bold text-indigo-500 truncate max-w-[150px] block bg-indigo-50 px-1 py-0.5 rounded w-fit mt-0.5 border border-indigo-100">{m.warehouse_name || 'Almacén Principal'}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2 text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <span className={`text-[12px] font-bold font-mono ${m.direction === 'ENTRADA' ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                    {m.direction === 'ENTRADA' ? '+' : '-'}{Number(m.quantity || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                
                {/* Pagination Controls */}
                <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">
                        Mostrando <span className="text-slate-800 font-bold">{movements.length}</span> de <span className="text-slate-800 font-bold">{totalItems}</span> registros
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button 
                            disabled={page === 1}
                            onClick={() => setPage(page - 1)}
                            className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-indigo-600 hover:border-indigo-600 disabled:opacity-50 transition-all active:scale-95"
                        >
                            <ChevronLeft size={14} />
                        </button>
                        
                        <div className="flex items-center gap-1 mx-2">
                            {[...Array(totalPages)].map((_, i) => {
                                const p = i + 1;
                                if (p === 1 || p === totalPages || (p >= page - 2 && p <= page + 2)) {
                                    return (
                                        <button
                                            key={p}
                                            onClick={() => setPage(p)}
                                            className={`w-8 h-8 rounded-lg font-bold text-[10px] transition-all ${
                                                page === p ? 'bg-indigo-600 text-white shadow' : 'bg-white border border-slate-200 text-slate-500 hover:border-indigo-200'
                                            }`}
                                        >
                                            {p}
                                        </button>
                                    );
                                }
                                if (p === 2 || p === totalPages - 1) return <span key={p} className="text-slate-300 text-[9px]">...</span>;
                                return null;
                            })}
                        </div>

                        <button 
                            disabled={page >= totalPages}
                            onClick={() => setPage(page + 1)}
                            className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-indigo-600 hover:border-indigo-600 disabled:opacity-50 transition-all active:scale-95"
                        >
                            <ChevronRight size={14} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Voucher Preview Modals */}
            {viewingAdjustDocument && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[80] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-xl w-full max-w-lg shadow border border-slate-100 flex flex-col animate-in zoom-in-95 duration-300">
                        <div className="px-4 py-3 border-b border-slate-50 flex justify-between items-center z-10 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-cyan-50 rounded-lg flex items-center justify-center text-cyan-600 shadow-inner">
                                    <Settings2 size={14} />
                                </div>
                                <div>
                                    <h2 className="text-base font-bold text-slate-800 tracking-tight">Comprobante de Ajuste</h2>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{viewingAdjustDocument}</p>
                                </div>
                            </div>
                            <button onClick={() => setViewingAdjustDocument(null)} className="w-9 h-9 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-lg flex items-center justify-center transition-all focus:outline-none"><X size={14} /></button>
                        </div>

                        <div className="p-4">
                            {viewingAdjustData ? (
                                <div className="space-y-3">
                                    <div className="flex justify-between items-center bg-slate-50 p-3 rounded-xl">
                                        <div>
                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Fecha y Hora</p>
                                            <p className="text-xs font-bold text-slate-700">{new Date(viewingAdjustData.created_at).toLocaleString()}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Auditor a Cargo</p>
                                            <p className="text-xs font-bold text-slate-700">{viewingAdjustData.user_name}</p>
                                        </div>
                                    </div>

                                    <div className="border border-slate-100 rounded-xl p-3 relative overflow-hidden">
                                        <div className={`absolute top-0 left-0 w-1 h-full ${viewingAdjustData.direction === 'IN' ? 'bg-emerald-500' : 'bg-rose-500'}`}></div>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 flex items-center gap-2">
                                            <span className={`px-1.5 py-0.5 rounded-md text-[9px] ${viewingAdjustData.item_category === 'MP/Insumo' ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'}`}>{viewingAdjustData.item_category}</span>
                                            {viewingAdjustData.sku && <span className="font-mono">SKU: {viewingAdjustData.sku}</span>}
                                        </p>
                                        <p className="text-sm font-bold text-slate-800 mb-3 leading-tight">{viewingAdjustData.item_name}</p>
                                        
                                        <div className="flex justify-between items-end border-t border-slate-100 pt-3 mt-1">
                                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Ajuste Aplicado</p>
                                            <p className={`text-2xl font-mono font-bold ${viewingAdjustData.direction === 'IN' ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                {viewingAdjustData.direction === 'IN' ? '+' : '-'}{Number(viewingAdjustData.quantity || 0).toLocaleString()}
                                            </p>
                                        </div>
                                    </div>

                                    <div>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Motivo y Notas Registradas</p>
                                        <div className="bg-slate-50 border border-slate-100 p-3 rounded-lg">
                                            <p className="text-xs font-bold text-slate-700 leading-relaxed">{viewingAdjustData.notes || 'Sin detalles'}</p>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="h-32 flex items-center justify-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">Cargando detalles...</div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {viewingSaleId && (
                <PrintableInvoice 
                    saleId={viewingSaleId} 
                    onClose={() => setViewingSaleId(null)} 
                />
            )}
            {viewingRemitoId && (
                <PrintableRemito
                    remitoId={viewingRemitoId}
                    onClose={() => setViewingRemitoId(null)}
                />
            )}
            {viewingOrderId && (
                <ProductionOrderModal
                    orderId={viewingOrderId}
                    onClose={() => setViewingOrderId(null)}
                />
            )}

            {/* ADJUSTMENT MODAL */}
            {isAdjustModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[80] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-xl w-full max-w-xl shadow-lg border border-slate-100 flex flex-col animate-in zoom-in-95 duration-300 overflow-visible max-h-[90vh] my-auto">
                        <div className="px-4 py-3 border-b border-slate-50 flex justify-between items-center z-10 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600 shadow-inner">
                                    <Settings2 size={14} />
                                </div>
                                <div>
                                    <h2 className="text-base font-bold text-slate-800 tracking-tight">{isTransferMode ? 'Transferencia de Stock' : 'Ajuste de Inventario'}</h2>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{isTransferMode ? 'Movimiento interno entre depósitos' : 'Corrección manual de desviaciones'}</p>
                                </div>
                            </div>
                            <button onClick={() => setIsAdjustModalOpen(false)} className="w-9 h-9 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-lg flex items-center justify-center transition-all focus:outline-none"><X size={14} /></button>
                        </div>

                        <div className="p-4 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
                            {!selectedAdjustItem ? (
                                <div className="space-y-2 relative z-[100]" style={{ minHeight: '280px' }}>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Buscar Artículo o Insumo</label>
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                                        <input 
                                            type="text" 
                                            className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-indigo-500 focus:bg-white transition-all text-xs font-bold"
                                            placeholder="Escriba SKU, nombre o código..."
                                            value={adjustSearch}
                                            onChange={e => handleAdjustSearch(e.target.value)}
                                        />
                                        {adjustResults.length > 0 && (
                                            <div className="absolute top-[105%] left-0 w-full bg-white border border-slate-100 shadow-lg rounded-lg overflow-hidden z-[200]" style={{ maxHeight: '260px', overflowY: 'auto' }}>
                                                {adjustResults.map(r => (
                                                    <button 
                                                        key={`${r.itemType}-${r.id}`}
                                                        onClick={() => { setSelectedAdjustItem(r); setAdjustResults([]); setAdjustSearch(''); }}
                                                        className="w-full text-left px-3 py-2 hover:bg-indigo-50 flex items-center justify-between border-b border-slate-50 last:border-none transition-colors"
                                                    >
                                                        <div>
                                                            <p className="text-xs font-bold text-slate-700">{r.name}</p>
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{r.sku || 'S/N'}</span>
                                                                <span className={`text-[7px] font-bold uppercase px-1 py-0.5 rounded ${r.itemType === 'VARIANT' ? 'bg-indigo-100 text-indigo-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                                    {r.itemType === 'VARIANT' ? 'PT/SE' : 'Insumo'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-[8px] uppercase font-bold text-slate-400 mb-0.5">Stock Sistémico</p>
                                                            <p className="text-xs font-bold text-slate-800">{Number(r.stock || r.stock_available || r.stockquantity || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3 animate-in slide-in-from-right-4 duration-500">
                                    {/* SELECCIONADO HEADER */}
                                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 relative">
                                        <button onClick={() => setSelectedAdjustItem(null)} className="absolute top-3 right-3 text-[9px] font-bold text-indigo-500 hover:text-indigo-700 uppercase tracking-widest">Cambiar</button>
                                        <p className="text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Ítem Seleccionado</p>
                                        <div className="flex items-center gap-2">
                                            <div className={`p-2 rounded-lg ${selectedAdjustItem.itemType === 'VARIANT' ? 'bg-indigo-100 text-indigo-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                <Package size={14} />
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-slate-800 leading-tight">{selectedAdjustItem.name}</p>
                                                <p className="text-[10px] font-bold text-slate-500 mt-0.5">{selectedAdjustItem.sku || 'Sin SKU'}</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* STOCK OVERVIEW CARDS */}
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="bg-slate-900 text-white rounded-lg p-3 shadow relative overflow-hidden group">
                                            <div className="absolute -right-3 -bottom-3 text-white/5 group-hover:scale-110 transition-transform duration-500">
                                                <Package size={60} />
                                            </div>
                                            <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-indigo-300 mb-1">Stock Sistémico Global</p>
                                            <p className="text-xl font-bold font-mono">
                                                {Number((selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.stock_available : (selectedAdjustItem.stockquantity || selectedAdjustItem.stock_available)) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        </div>
                                        <div className="bg-white border border-indigo-200 rounded-lg p-3 shadow-sm flex flex-col justify-center">
                                            <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-1">
                                                {isTransferMode ? 'Stock en Depósito Origen' : 'Stock en Depósito Selec.'}
                                            </p>
                                            <p className="text-xl font-bold font-mono text-indigo-600">
                                                {selectedWarehouseId ? 
                                                    Number(itemLocations.find(l => l.warehouse_id.toString() === selectedWarehouseId)?.stock_quantity || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 
                                                    '0,00'
                                                }
                                            </p>
                                        </div>
                                    </div>

                                    {/* SELECCIÓN DE DEPÓSITO */}
                                    <div className={`${isTransferMode ? 'bg-amber-50 border-amber-200' : 'bg-indigo-50 border-indigo-200'} border rounded-lg p-3 animate-in fade-in duration-300`}>
                                        <p className={`text-[9px] font-bold ${isTransferMode ? 'text-amber-600' : 'text-indigo-600'} uppercase tracking-widest mb-3 flex items-center gap-1.5`}>
                                            <LayoutGrid size={13} /> {isTransferMode ? '1. Depósito de Origen' : 'Depósito de Ajuste *'}
                                        </p>
                                        <div className="grid grid-cols-1 gap-1.5 max-h-[180px] overflow-y-auto pr-1 custom-scrollbar">
                                            {itemLocations.length > 0 ? itemLocations.map((loc, idx) => (
                                                <button
                                                    key={idx}
                                                    onClick={() => setSelectedWarehouseId(loc.warehouse_id.toString())}
                                                    className={`w-full text-left p-3 rounded-lg border transition-all flex items-center justify-between ${
                                                        selectedWarehouseId === loc.warehouse_id.toString()
                                                            ? `${isTransferMode ? 'border-amber-400 bg-amber-100' : 'border-indigo-400 bg-indigo-100'}`
                                                            : 'border-slate-100 bg-white hover:border-slate-200'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-7 h-7 rounded-md flex items-center justify-center text-[10px] font-bold ${selectedWarehouseId === loc.warehouse_id.toString() ? 'bg-white text-slate-800' : 'bg-slate-50 text-slate-400'}`}>
                                                            {loc.warehouse_type.substring(0, 2).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] font-bold text-slate-700">#{loc.warehouse_id} {loc.warehouse_name}</p>
                                                            <p className="text-[8px] font-bold text-slate-400">Stock: {Number(loc.stock_quantity || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                        </div>
                                                    </div>
                                                    {selectedWarehouseId === loc.warehouse_id.toString() && (
                                                        <div className={`w-1.5 h-1.5 rounded-full ${isTransferMode ? 'bg-amber-500' : 'bg-indigo-500'} animate-pulse`} />
                                                    )}
                                                </button>
                                            )) : (
                                                <div className="py-3 text-center text-slate-400 text-[10px] font-bold italic">
                                                    No se encontró stock en ningún depósito. 
                                                    {!isTransferMode && (
                                                        <button onClick={() => setShowLocationSelector(true)} className="ml-1 text-indigo-500 underline">Seleccionar manual</button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* TRANSFER DESTINATION */}
                                    {isTransferMode && (
                                        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 animate-in slide-in-from-bottom-4 duration-500">
                                            <p className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                                <ArrowRightLeft size={13} /> 2. Depósito de Destino
                                            </p>
                                            <select 
                                                className="w-full p-3 bg-white border border-emerald-200 rounded-lg text-xs font-bold focus:border-emerald-500 outline-none transition-all appearance-none cursor-pointer"
                                                value={selectedTargetWarehouseId}
                                                onChange={e => setSelectedTargetWarehouseId(e.target.value)}
                                            >
                                                <option value="">Destino del Stock...</option>
                                                {warehouses
                                                    .filter(w => w.id.toString() !== selectedWarehouseId)
                                                    .map((w: any) => (
                                                    <option key={w.id} value={w.id}>
                                                                        {w.name} ({w.type}) #{w.id}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {/* WMS ORIGIN LOCATIONS */}
                                    {isTransferMode && selectedWarehouseId && sourceLocations.length > 0 && (
                                        <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 animate-in fade-in duration-300">
                                            <p className="text-[9px] font-bold text-sky-700 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                                                <Package size={13} /> Ubicación WMS de Origen
                                            </p>
                                            <p className="text-[8px] text-sky-500 font-bold mb-2">Seleccione de dónde descontar</p>
                                            <div className="grid grid-cols-2 gap-1.5 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                                                {sourceLocations.map((loc: any) => (
                                                    <button
                                                        key={loc.location_id}
                                                        onClick={() => setSelectedSourceLocationId(loc.location_id.toString())}
                                                        className={`p-2.5 rounded-lg border text-left transition-all ${
                                                            selectedSourceLocationId === loc.location_id.toString()
                                                                ? 'border-sky-500 bg-sky-100'
                                                                : 'border-slate-100 bg-white hover:border-sky-200'
                                                        }`}
                                                    >
                                                        <p className="text-[10px] font-bold text-slate-700">{loc.code}</p>
                                                        <p className="text-[8px] font-bold text-slate-400">{loc.location_name}</p>
                                                        <p className="text-[8px] font-bold text-sky-600 mt-0.5">Stock: {Number(loc.quantity || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</p>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* WMS DESTINATION LOCATIONS */}
                                    {isTransferMode && selectedTargetWarehouseId && targetLocations.length > 0 && (
                                        <div className="bg-teal-50 border border-teal-200 rounded-lg p-3 animate-in fade-in duration-300">
                                            <p className="text-[9px] font-bold text-teal-700 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                                                <Package size={13} /> Ubicación WMS de Destino
                                            </p>
                                            <p className="text-[8px] text-teal-500 font-bold mb-2">Seleccione rack/ubicación destino</p>
                                            <div className="grid grid-cols-2 gap-1.5 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                                                {targetLocations.map((loc: any) => (
                                                    <button
                                                        key={loc.location_id}
                                                        onClick={() => setSelectedTargetLocationId(loc.location_id.toString())}
                                                        className={`p-2.5 rounded-lg border text-left transition-all ${
                                                            selectedTargetLocationId === loc.location_id.toString()
                                                                ? 'border-teal-500 bg-teal-100'
                                                                : 'border-slate-100 bg-white hover:border-teal-200'
                                                        }`}
                                                    >
                                                        <p className="text-[10px] font-bold text-slate-700">{loc.code}</p>
                                                        <p className="text-[8px] font-bold text-slate-400">{loc.location_name}</p>
                                                        <p className="text-[8px] font-bold text-teal-600 mt-0.5">Stock: {Number(loc.quantity || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</p>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* SUGERENCIA DE UBICACIÓN WMS */}
                                    {isTransferMode && showSuggestionPanel && (
                                        <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 animate-in fade-in duration-500">
                                            <p className="text-[9px] font-bold text-indigo-700 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                                                <Package size={13} /> Sugerencia de Ubicación
                                            </p>
                                            <p className="text-[8px] text-indigo-500 font-bold mb-3">{suggestionMessage}</p>
                                            
                                            <div className="bg-white rounded-lg p-2.5 mb-2 border border-indigo-100">
                                                <p className="text-[7px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Desde</p>
                                                <p className="text-[10px] font-bold text-slate-700">
                                                    {selectedWarehouseId ? itemLocations.find(l => l.warehouse_id.toString() === selectedWarehouseId)?.warehouse_name || 'Origen' : 'Origen'}
                                                    {selectedSourceLocationId ? ` → ${sourceLocations.find(l => l.location_id.toString() === selectedSourceLocationId)?.code || ''}` : ''}
                                                </p>
                                            </div>
                                            
                                            <div className="bg-white rounded-lg p-2.5 mb-2 border border-indigo-100">
                                                <p className="text-[7px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Hacia</p>
                                                <p className="text-[10px] font-bold text-slate-700">
                                                    {warehouses.find(w => w.id.toString() === selectedTargetWarehouseId)?.name || 'Destino'}
                                                </p>
                                            </div>

                                            {placementSuggestions.length > 0 && (
                                                <div>
                                                    <p className="text-[7px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                                                        {placementSuggestions[0]?.suggestion_type === 'EXISTING' 
                                                            ? 'Ubicaciones con stock existente (recomendado consolidar)'
                                                            : 'Ubicaciones disponibles'}
                                                    </p>
                                                    <div className="grid grid-cols-2 gap-1.5 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                                                        {placementSuggestions.map((loc: any) => (
                                                            <button
                                                                key={loc.location_id}
                                                                onClick={() => setSelectedTargetLocationId(loc.location_id.toString())}
                                                                className={`p-2.5 rounded-lg border text-left transition-all ${
                                                                    selectedTargetLocationId === loc.location_id.toString()
                                                                        ? 'border-indigo-500 bg-indigo-100'
                                                                        : 'border-slate-100 bg-white hover:border-indigo-200'
                                                                }`}
                                                            >
                                                                <p className="text-[11px] font-bold text-slate-700">{loc.code}</p>
                                                                <p className="text-[9px] font-bold text-slate-400">{loc.location_name}</p>
                                                                <p className="text-[9px] font-bold text-indigo-600 mt-1">
                                                                    {loc.suggestion_type === 'EXISTING' 
                                                                        ? `Stock actual: ${Number(loc.current_quantity).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                                                                        : 'Vacío / Disponible'}
                                                                </p>
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {placementSuggestions.length === 0 && (
                                                <p className="text-[10px] font-bold text-slate-500 text-center py-3 italic">
                                                    No hay ubicaciones disponibles. Seleccione manualmente o cancele.
                                                </p>
                                            )}
                                        </div>
                                    )}

                                    {/* INPUT QUANTITY */}
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="w-full max-w-xs space-y-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em] block text-center">
                                                {isTransferMode ? 'CANTIDAD A TRANSFERIR' : 'STOCK REAL FÍSICO'}
                                            </label>
                                            <input 
                                                type="number"
                                                placeholder="0"
                                                autoFocus
                                                className={`w-full text-center text-3xl font-bold font-mono py-4 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white transition-all ${isTransferMode ? 'focus:border-emerald-500 text-emerald-600' : 'focus:border-indigo-500 text-indigo-600'}`}
                                                value={realStockInput}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    if (isTransferMode && selectedWarehouseId) {
                                                        const sourceStock = itemLocations.find(l => l.warehouse_id.toString() === selectedWarehouseId)?.stock_quantity || 0;
                                                        if (Number(val) > Number(sourceStock)) {
                                                            setRealStockInput(sourceStock.toString());
                                                            return;
                                                        }
                                                    }
                                                    setRealStockInput(val);
                                                }}
                                            />
                                        </div>
                                    </div>

                                    {/* MOTIVOS Y NOTAS */}
                                    <div className="space-y-3 pt-3 border-t border-slate-100">
                                        {!isTransferMode && (
                                            <div>
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest block mb-1.5">Motivo de Ajuste *</label>
                                                <select className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 font-bold text-xs outline-none focus:border-indigo-500" value={adjustReason} onChange={e => setAdjustReason(e.target.value)}>
                                                    <option value="Diferencia de Inventario">Diferencia de Inventario (Conteo)</option>
                                                    <option value="Merma no declarada">Merma / Scrap no declarado</option>
                                                    <option value="Rotura / Pérdida">Rotura / Pérdida</option>
                                                    <option value="Error de Despacho">Error de Remito/Despacho</option>
                                                    <option value="Otros">Otros</option>
                                                </select>
                                            </div>
                                        )}
                                        <div>
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest block mb-1.5">Notas {isTransferMode ? 'de Transferencia' : '(Opcional)'}</label>
                                            <input 
                                                type="text" 
                                                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 font-bold text-xs outline-none focus:border-indigo-500"
                                                placeholder={isTransferMode ? "Ej: Movimiento para planta..." : "Ej: Encontrado en estantería B..."}
                                                value={adjustNotes}
                                                onChange={e => setAdjustNotes(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="px-4 py-3 border-t border-slate-50 flex items-center justify-between shrink-0">
                            <button onClick={() => { setIsAdjustModalOpen(false); setShowSuggestionPanel(false); }} className="px-3 py-1.5 text-xs font-bold text-slate-400 hover:text-rose-500 uppercase tracking-widest transition-colors">Cancelar</button>
                            
                            {isTransferMode && showSuggestionPanel ? (
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => submitAdjustment('pick_task')}
                                        disabled={!selectedTargetLocationId}
                                        className="px-4 py-2.5 bg-amber-600 text-white rounded-lg font-bold text-[10px] uppercase tracking-[0.1em] shadow hover:bg-amber-700 active:scale-95 transition-all disabled:opacity-50"
                                    >
                                        <span className="flex items-center gap-1.5">📋 GENERAR TAREA PICKING</span>
                                    </button>
                                    <button
                                        onClick={() => submitAdjustment('immediate')}
                                        disabled={!selectedTargetLocationId}
                                        className="px-4 py-2.5 bg-emerald-600 text-white rounded-lg font-bold text-[10px] uppercase tracking-[0.1em] shadow hover:bg-emerald-700 active:scale-95 transition-all disabled:opacity-50"
                                    >
                                        <span className="flex items-center gap-1.5">✓ CONFIRMAR (RÁPIDO)</span>
                                    </button>
                                </div>
                            ) : (
                                <button 
                                    onClick={() => submitAdjustment()}
                                    disabled={!selectedAdjustItem || (isTransferMode && (!selectedWarehouseId || !selectedTargetWarehouseId || !realStockInput)) || (!isTransferMode && (!selectedWarehouseId || realStockInput === ''))}
                                    className={`px-4 py-2.5 ${isTransferMode ? 'bg-emerald-600' : 'bg-indigo-600'} text-white rounded-lg font-bold text-[10px] uppercase tracking-[0.2em] shadow hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:grayscale disabled:scale-100`}
                                >
                                    {isTransferMode ? 'PROCESAR TRANSFERENCIA' : 'APLICAR AJUSTE'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StockMovements;

