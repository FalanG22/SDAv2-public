import React, { useState, useEffect, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../services/api';
import {
    Package, Save, TrendingUp, AlertTriangle, Search,
    Download, Upload, FileSpreadsheet, Plus, X,
    Calendar, CheckCircle2, Info, Power, PowerOff,
    ChevronLeft, ChevronRight, Calculator, RefreshCcw,
    Truck, Tag, LayoutGrid, Eye, Filter
} from 'lucide-react';

const StockPriceABM = () => {
    // Articles State
    const [articles, setArticles] = useState<any[]>([]);
    const [selectedArticle, setSelectedArticle] = useState<any>(null);
    const [variants, setVariants] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [loadingArticles, setLoadingArticles] = useState(true);
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);

    // Pagination State (Main Articles)
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 15,
        total: 0,
        totalPages: 1
    });

    // Variants Pagination
    const [variantPage, setVariantPage] = useState(1);
    const variantsPerPage = 6;

    // Price Lists State
    const [priceLists, setPriceLists] = useState<any[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [newListName, setNewListName] = useState('');
    const [newListFrom, setNewListFrom] = useState(new Date().toISOString().split('T')[0]);
    const [newListTo, setNewListTo] = useState('');
    const [importData, setImportData] = useState<any[]>([]);
    const [selectedPriceList, setSelectedPriceList] = useState<number | 'default'>(0);

    const [activeListType, setActiveListType] = useState<'Sales' | 'Purchase'>('Sales');
    const [newListType, setNewListType] = useState<'Sales' | 'Purchase'>('Sales');
    const [newListProviderId, setNewListProviderId] = useState('');
    const [providers, setProviders] = useState<any[]>([]);

    // Advanced Pricing State
    const [pricingSettings, setPricingSettings] = useState({
        base: 'reposicion' as 'reposicion' | 'cpp' | 'ultima',
        landedMultiplier: 1.0,
        targetMarkup: 30
    });
    const [showCostInfo, setShowCostInfo] = useState(false);
    const [statusModal, setStatusModal] = useState<{
        show: boolean;
        title: string;
        message: string;
        type: 'success' | 'error' | 'info';
    }>({ show: false, title: '', message: '', type: 'info' });

    const showStatus = (title: string, message: string, type: 'success' | 'error' | 'info' = 'success') => {
        setStatusModal({ show: true, title, message, type });
        if (type === 'success') {
            setTimeout(() => setStatusModal(prev => ({ ...prev, show: false })), 3000);
        }
    };

    const fetchArticles = useCallback(async () => {
        setLoadingArticles(true);
        try {
            const res = await api.get(`/articles?page=${pagination.page}&limit=${pagination.limit}&q=${encodeURIComponent(searchTerm)}`);
            setArticles(res.data.data);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingArticles(false);
        }
    }, [pagination.page, pagination.limit, searchTerm]);

    const fetchPriceLists = async () => {
        try {
            const res = await api.get(`/prices/lists?type=${activeListType}`);
            setPriceLists(res.data);
            if (res.data.length > 0 && selectedPriceList === 0) {
                const defaultList = res.data.find((l: any) => l.isDefault) || res.data[0];
                setSelectedPriceList(defaultList.id);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const fetchProviders = async () => {
        try {
            const res = await api.get('/providers?limit=1000'); // Get all providers for catalog
            setProviders(res.data.data || []);
        } catch (e) { console.error(e); }
    };

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchArticles();
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [fetchArticles]);

    useEffect(() => {
        fetchPriceLists();
        fetchProviders();
    }, [activeListType]);

    const fetchVariants = async (id: number) => {
        try {
            const res = await api.get(`/articles/${id}`);
            setVariants(res.data.variants || []);
            setSelectedArticle(res.data);
            setVariantPage(1);
            
            setPricingSettings(prev => ({
                ...prev,
                targetMarkup: Number(res.data.markup ?? 0),
                landedMultiplier: Number(res.data.landed_cost_coefficient || 1.0),
                base: (res.data.cost_base?.toLowerCase() === 'cpp' ? 'cpp' : 
                       res.data.cost_base?.toLowerCase() === 'ultimacompra' ? 'ultima' : 'reposicion') as any
            }));
        } catch (e) {
            console.error(e);
        }
    };

  const handleUpdateVariant = async (v: any) => {
      try {
          await api.put(`/articles/variants/${v.id}`, {
              minStock: v.minstock,
              maxStock: v.maxstock,
              stock: v.stockquantity,
              price: v.price,
              margenSeguridad: v.margen_seguridad,
              costoReposicion: v.costo_reposicion,
              costoPromedio: v.costo_promedio,
              costoUltimaCompra: v.costo_ultima_compra,
              landedMultiplier: v.landed_cost_coefficient || pricingSettings.landedMultiplier,
              manual_price: v.manual_price // Aseguramos enviar el precio manual
          });
          showStatus('¡DATOS ACTUALIZADOS!', 'Los costos y precios han sido registrados correctamente.', 'success');
      } catch (e: any) {
          const msg = e.response?.data?.details || e.response?.data?.error || 'Error al actualizar precios';
          showStatus('ERROR AL GUARDAR', msg, 'error');
      }
  };

    const handleSaveAllVariants = async () => {
        try {
            await api.put('/prices/bulk-variants', { variants: variants.map(v => ({
                ...v,
                landed_cost_coefficient: v.landed_cost_coefficient || pricingSettings.landedMultiplier,
                manual_price: v.manual_price || 0
            })) });
            showStatus('PROCESO COMPLETADO', 'Precios y niveles de seguridad actualizados masivamente.', 'success');
            if (selectedArticle) fetchVariants(selectedArticle.id);
        } catch (e) {
            showStatus('ERROR MASIVO', 'Hubo un problema al aplicar los cambios a todas las variantes.', 'error');
        }
    };

    const handleApplyAllSuggested = () => {
        const updated = variants.map(v => ({
            ...v,
            price: calculateSuggestedPrice(v).toFixed(2)
        }));
        setVariants(updated);
    };

    const handleToggleListStatus = async (id: number, currentStatus: boolean) => {
        if (!window.confirm(`¿Seguro desea ${currentStatus ? 'deshabilitar' : 'habilitar'} esta lista?`)) return;
        try {
            await api.patch(`/prices/lists/${id}/status`, { active: !currentStatus });
            fetchPriceLists();
        } catch (e) {
            showStatus('ERROR', 'No se pudo cambiar el estado de la lista.', 'error');
        }
    };

    const handleCreatePriceList = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await api.post('/prices/lists', {
                name: newListName,
                validFrom: newListFrom,
                validTo: newListTo || null,
                type: newListType,
                providerId: newListType === 'Purchase' ? newListProviderId : null
            });
            setNewListName('');
            setNewListProviderId('');
            setShowModal(false);
            fetchPriceLists();
        } catch (e) {
            showStatus('ERROR', 'Hubo un problema al crear la lista de precios.', 'error');
        }
    };

    const handleExport = async () => {
        try {
            const res = await api.get('/prices/export');
            const data = res.data;

            const worksheetData = data.map((i: any) => ({
                'ID Variante': i.variant_id,
                'SKU Articulo': i.article_sku,
                'Barcode': i.variant_barcode,
                'Nombre': i.article_name,
                'Color': i.color_name,
                'Talle': i.size_code,
                'Precio Actual': i.current_price
            }));

            const worksheet = XLSX.utils.json_to_sheet(worksheetData);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Articulos y Precios");

            const filename = `articulos_precios_${new Date().toISOString().split('T')[0]}.xlsx`;
            XLSX.writeFile(workbook, filename);
        } catch (e) {
            showStatus('ERROR', 'No se pudo generar el archivo Excel.', 'error');
        }
    };

    const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const data = new Uint8Array(event.target?.result as ArrayBuffer);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet);

            const result = jsonData.map(row => ({
                variant_id: row['ID Variante'],
                sku: row['SKU Articulo'],
                name: row['Nombre'],
                new_price: parseFloat(row['Precio Actual'])
            })).filter(i => !isNaN(i.variant_id) && !isNaN(i.new_price));

            setImportData(result);
        };
        reader.readAsArrayBuffer(file);
    };

    const processImport = async () => {
        if (selectedPriceList === 0) return alert('Seleccione una lista de precios');
        try {
            await api.post('/prices/import', {
                priceListId: selectedPriceList,
                items: importData.map(i => ({ variant_id: i.variant_id, new_price: i.new_price }))
            });
            alert('Precios actualizados con éxito');
            setShowImportModal(false);
            setImportData([]);
            if (selectedArticle) fetchVariants(selectedArticle.id);
        } catch (e) {
            showStatus('ERROR DE IMPORTACIÓN', 'Verifique el formato del archivo y que las variantes existan.', 'error');
        }
    };

    const calculateLandedPrice = (v: any) => {
        let baseCost = 0;
        if (pricingSettings.base === 'reposicion') {
            baseCost = Number(v.costo_reposicion || 0) || Number(v.production_cost || 0) || Number(selectedArticle?.last_buy_cost || 0);
        } else if (pricingSettings.base === 'cpp') {
            baseCost = Number(v.costo_promedio || 0) || Number(selectedArticle?.last_buy_cost || 0);
        } else if (pricingSettings.base === 'ultima') {
            baseCost = Number(v.costo_ultima_compra || 0) || Number(selectedArticle?.last_buy_cost || 0);
        }
        
        return baseCost * pricingSettings.landedMultiplier;
    };

    const calculateSuggestedPrice = (v: any) => {
        if (selectedArticle?.is_manual_price) return Number(v.manual_price || 0);
        const landed = calculateLandedPrice(v);
        return landed * (1 + (pricingSettings.targetMarkup / 100));
    };

    // Variants Pagination
    const totalVariantPages = Math.ceil(variants.length / variantsPerPage);
    const paginatedVariants = variants.slice(
        (variantPage - 1) * variantsPerPage,
        variantPage * variantsPerPage
    );

    return (
        <div className="space-y-4 animate-in fade-in duration-500 max-w-full">
            {/* Header Section */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                    <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <TrendingUp size={20} className="text-indigo-600" /> Stock / Precios
                    </h1>
                    <p className="text-slate-400 text-xs mt-0.5">Control de inventario, márgenes y listas de precios</p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={handleExport}
                        className="flex items-center gap-1.5 bg-white border border-slate-200 px-3 py-2 rounded-lg text-[10px] font-bold text-slate-600 hover:bg-slate-50 active:scale-95 transition-all"
                    >
                        <FileSpreadsheet size={14} className="text-indigo-600" /> EXPORTAR
                    </button>
                    <button
                        onClick={() => setShowImportModal(true)}
                        className="flex items-center gap-1.5 bg-indigo-600 text-white px-3 py-2 rounded-lg text-[10px] font-bold hover:bg-indigo-700 active:scale-95 transition-all"
                    >
                        <Upload size={14} /> IMPORTAR
                    </button>
                </div>
            </header>

            {/* Layout Main Container */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                
                {/* Left Panel: Article Navigation (xl:col-span-3) */}
                <aside className="xl:col-span-3 space-y-4">
                    <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-[calc(100vh-16rem)] overflow-hidden">
                        {/* Search & Header */}
                        <div className="p-4 pb-3 border-b border-slate-100">
                            <h2 className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                <Package size={12} /> Artículos
                            </h2>
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                                <input
                                    type="text"
                                    placeholder="Buscar por SKU, nombre..."
                                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-transparent rounded-lg text-[11px] font-medium outline-none focus:border-indigo-500 focus:bg-white transition-all"
                                    value={searchTerm}
                                    onChange={e => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
                                />
                            </div>
                        </div>

                        {/* Article List */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-1.5">
                            {loadingArticles ? (
                                Array(6).fill(0).map((_, i) => (
                                    <div key={i} className="h-12 bg-slate-50 rounded-lg animate-pulse"></div>
                                ))
                            ) : articles.length === 0 ? (
                                <div className="p-8 text-center text-slate-300 italic text-xs">No se encontraron artículos</div>
                            ) : (
                                articles.map(a => (
                                    <button
                                        key={a.id}
                                        onClick={() => fetchVariants(a.id)}
                                        className={`w-full text-left p-3 rounded-lg border transition-all ${
                                            selectedArticle?.id === a.id 
                                            ? 'bg-indigo-600 border-indigo-600' 
                                            : 'bg-white border-slate-100 hover:border-indigo-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        <div className={`text-[8px] font-bold uppercase tracking-tighter mb-0.5 ${selectedArticle?.id === a.id ? 'text-indigo-200' : 'text-indigo-600'}`}>
                                            {a.sku}
                                        </div>
                                        <div className={`text-[11px] font-semibold truncate ${selectedArticle?.id === a.id ? 'text-white' : 'text-slate-800'}`}>
                                            {a.name}
                                        </div>
                                        <div className={`text-[9px] font-medium mt-0.5 ${selectedArticle?.id === a.id ? 'text-indigo-300' : 'text-slate-400'}`}>
                                            {a.has_recipe ? 'Producción' : 'Comercial'}
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>

                        {/* Navigation Footer */}
                        <div className="p-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                            <button 
                                disabled={pagination.page === 1}
                                onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                                className="p-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-30 hover:bg-slate-100 transition-all"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <div className="flex flex-col items-center">
                                <span className="text-[10px] font-semibold text-slate-700">{pagination.page} / {pagination.totalPages}</span>
                                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-tight">{pagination.total} total</span>
                            </div>
                            <button 
                                disabled={pagination.page === pagination.totalPages}
                                onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                                className="p-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-30 hover:bg-slate-100 transition-all"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                </aside>

                {/* Right Panel: Working Area (xl:col-span-9) */}
                <main className="xl:col-span-9 space-y-4">
                    {selectedArticle ? (
                        <div className="space-y-4 animate-in slide-in-from-right-1 duration-500">
                            {/* Strategy Card */}
                            <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
                                    <div className="lg:col-span-4 p-5 border-b lg:border-b-0 lg:border-r border-slate-100">
                                        <div className="flex items-center gap-2 mb-3">
                                            <Tag size={14} className="text-indigo-600" />
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Modelo de Rentabilidad</span>
                                        </div>
                                        <h2 className="text-lg font-bold text-slate-900 leading-tight">{selectedArticle.name}</h2>
                                        <p className="text-slate-400 font-mono text-xs">{selectedArticle.sku}</p>
                                        
                                        <div className="mt-4 flex flex-wrap gap-2">
                                            <button onClick={handleApplyAllSuggested} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-all active:scale-95">
                                                <RefreshCcw size={12} /> Aplicar Sugeridos
                                            </button>
                                            <button onClick={handleSaveAllVariants} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-indigo-600 text-white hover:bg-indigo-700 transition-all active:scale-95">
                                                <Save size={12} /> Guardar Todo
                                            </button>
                                        </div>
                                    </div>

                                    <div className="lg:col-span-8 p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div className="space-y-2">
                                            <div className="flex justify-between items-center">
                                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Base de Valor</label>
                                                <button onClick={() => setShowCostInfo(!showCostInfo)} className="text-slate-300 hover:text-indigo-600 transition"><Info size={12}/></button>
                                            </div>
                                            <select 
                                                value={pricingSettings.base}
                                                onChange={(e) => setPricingSettings({...pricingSettings, base: e.target.value as any})}
                                                className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 px-3 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white transition-all appearance-none cursor-pointer"
                                            >
                                                <option value="reposicion">Costo Reposición (Lista)</option>
                                                <option value="cpp">Costo Promedio (CPP)</option>
                                                <option value="ultima">Última Compra (Factura)</option>
                                            </select>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Logística / Landed (+%)</label>
                                            <div className="relative">
                                                <input 
                                                    type="number"
                                                    value={( (pricingSettings.landedMultiplier - 1) * 100).toFixed(1)}
                                                    onChange={(e) => setPricingSettings({...pricingSettings, landedMultiplier: 1 + (Number(e.target.value) / 100)})}
                                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 pl-3 pr-8 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white transition-all text-right"
                                                />
                                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] font-bold text-slate-400">%</span>
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Mark-up Objetivo</label>
                                            <div className="relative">
                                                <input 
                                                    type="number"
                                                    value={pricingSettings.targetMarkup}
                                                    onChange={(e) => setPricingSettings({...pricingSettings, targetMarkup: Number(e.target.value)})}
                                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 pl-3 pr-8 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white transition-all text-right"
                                                />
                                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] font-bold text-slate-400">%</span>
                                            </div>
                                        </div>

                                        {showCostInfo && (
                                            <div className="md:col-span-3 bg-indigo-50 border border-indigo-100 p-4 rounded-xl text-[10px] space-y-3 animate-in fade-in slide-in-from-top-2">
                                                <div className="flex items-center justify-between">
                                                    <span className="font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5"><Calculator size={12}/> Lógica de Escandallos</span>
                                                    <button onClick={() => setShowCostInfo(false)} className="text-indigo-300 hover:text-indigo-600"><X size={12}/></button>
                                                </div>
                                                <div className="grid md:grid-cols-3 gap-4 leading-relaxed text-slate-600">
                                                    <p><strong className="text-slate-800 block mb-0.5 uppercase text-[9px]">REPOSICIÓN</strong> Valor de lista actual del proveedor. Ideal para mercados volátiles.</p>
                                                    <p><strong className="text-slate-800 block mb-0.5 uppercase text-[9px]">CPP</strong> Valor real de tu capital inmovilizado. Ideal para balances contables precisos.</p>
                                                    <p><strong className="text-slate-800 block mb-0.5 uppercase text-[9px]">ÚLTIMA</strong> Valor del último remito/factura. Detecta saltos de precio inmediatos.</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Variants Table */}
                            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                            {/* MOBILE VIEW: VARIANT CARDS */}
                            <div className="md:hidden space-y-2 p-3">
                                {paginatedVariants.map(v => {
                                    const landed = calculateLandedPrice(v);
                                    const suggested = calculateSuggestedPrice(v);
                                    const realMargin = v.price > 0 ? ((v.price / landed) - 1) * 100 : 0;
                                    const marginShortfall = realMargin < (pricingSettings.targetMarkup - 0.01);
                                    const stockAvailable = (parseFloat(v.stockquantity) - parseFloat(v.stock_reserved || 0));
                                    const stockAlert = stockAvailable <= parseFloat(v.minstock);
                                    const isExpanded = expandedCardId === v.id;
                                    const isService = selectedArticle?.comportamiento === 'Servicio' || selectedArticle?.isservice;

                                    return (
                                        <div key={v.id} className={`bg-white rounded-lg border ${marginShortfall ? 'border-red-100' : 'border-slate-200'}`}>
                                            <div 
                                                onClick={() => setExpandedCardId(isExpanded ? null : v.id)}
                                                className="p-3 flex items-center justify-between cursor-pointer active:bg-slate-50"
                                            >
                                                <div className="flex items-center gap-3">
                                                    {isService ? (
                                                        <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[9px] font-bold bg-slate-50 text-slate-400 border border-slate-200">
                                                            —
                                                        </div>
                                                    ) : (
                                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-[9px] font-bold ${stockAlert ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-indigo-50 text-indigo-600 border border-indigo-100'}`}>
                                                            {stockAvailable.toFixed(0)}
                                                        </div>
                                                    )}
                                                    <div>
                                                        <span className="text-[11px] font-bold text-slate-800">
                                                            {v.colorname} / {v.sizecode}
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-[8px] text-slate-400 font-mono uppercase">{v.barcode}</span>
                                                            <span className={`text-[7px] font-semibold px-1 py-0.5 rounded uppercase ${marginShortfall ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                                                {realMargin.toFixed(1)}%
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <Tag size={14} className={marginShortfall ? 'text-red-300' : 'text-slate-300'} />
                                            </div>

                                            {isExpanded && (
                                                <div className="p-3 pt-0 border-t border-slate-100">
                                                    <div className="grid grid-cols-2 gap-3 mt-3">
                                                        <div>
                                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider">Costo Landed</p>
                                                            <p className="text-[11px] font-semibold text-slate-700">${landed.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-wider">Sugerido</p>
                                                            <p className="text-[11px] font-bold text-indigo-600">${suggested.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                                                        </div>
                                                    </div>

                                                    <div className="mt-3 bg-slate-50 p-3 rounded-lg border border-slate-100">
                                                        <div className="flex items-center justify-between mb-2">
                                                            <label className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">Precio Venta</label>
                                                            <button onClick={() => setVariants(variants.map(vi => vi.id === v.id ? { ...vi, price: suggested.toFixed(2) } : vi))} className="text-indigo-600 font-bold text-[8px] uppercase flex items-center gap-1"><RefreshCcw size={9}/> Sugerido</button>
                                                        </div>
                                                        <div className="relative">
                                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-[11px]">$</span>
                                                            <input
                                                                type="number"
                                                                className="w-full bg-white border focus:border-indigo-500 rounded-lg py-2 pl-6 pr-3 text-xs font-bold text-slate-800 outline-none"
                                                                value={v.price || 0}
                                                                onChange={e => setVariants(variants.map(vi => vi.id === v.id ? { ...vi, price: e.target.value } : vi))}
                                                            />
                                                        </div>
                                                    </div>

                                                    <button onClick={() => handleUpdateVariant(v)} className="w-full mt-3 py-2.5 bg-indigo-600 text-white rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all">
                                                        <Save size={13} /> Guardar
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* DESKTOP VIEW: TABLE */}
                            <div className="hidden md:block">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                            <th className="px-4 py-3">Combinación</th>
                                            <th className="px-3 py-3 text-center">Costo Landed</th>
                                            <th className="px-3 py-3 text-center">Margen</th>
                                            <th className="px-3 py-3 text-center">Stock Neto</th>
                                            <th className="px-4 py-3 text-right">Sugerido / Venta</th>
                                            <th className="px-4 py-3 text-right"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {paginatedVariants.map(v => {
                                            const landed = calculateLandedPrice(v);
                                            const suggested = calculateSuggestedPrice(v);
                                            const realMargin = v.price > 0 ? ((v.price / landed) - 1) * 100 : 0;
                                            const marginShortfall = realMargin < (pricingSettings.targetMarkup - 0.01);
                                            const stockAvailable = (parseFloat(v.stockquantity) - parseFloat(v.stock_reserved || 0));
                                            const stockAlert = stockAvailable <= parseFloat(v.minstock);
                                            const isService = selectedArticle?.comportamiento === 'Servicio' || selectedArticle?.isservice;

                                            return (
                                                <tr key={v.id} className={`hover:bg-slate-50 transition-colors ${marginShortfall ? 'bg-red-50/30' : ''}`}>
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className={`w-1.5 h-6 rounded-full ${marginShortfall ? 'bg-red-500' : 'bg-indigo-500'}`}></div>
                                                            <div>
                                                                <div className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                                                                    {v.colorname} / {v.sizecode}
                                                                    {selectedArticle?.is_manual_price && <span className="text-[7px] bg-amber-100 text-amber-700 px-1 rounded font-bold uppercase">Manual</span>}
                                                                </div>
                                                                <div className="text-[9px] font-mono text-slate-400 uppercase">{v.barcode}</div>
                                                            </div>
                                                            {marginShortfall && <AlertTriangle size={12} className="text-red-500 ml-1" />}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3 text-center">
                                                        <div className="text-[11px] font-bold text-slate-500">${landed.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                                                    </td>
                                                    <td className="px-3 py-3 text-center">
                                                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase ${marginShortfall ? 'bg-red-100 text-red-600' : 'bg-indigo-100 text-indigo-600'}`}>
                                                            {realMargin.toFixed(1)}%
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-3 text-center">
                                                        {isService ? (
                                                            <span className="text-[11px] font-bold text-slate-400">—</span>
                                                        ) : (
                                                            <span className={`text-[11px] font-bold ${stockAlert ? 'text-red-600' : 'text-indigo-700'}`}>
                                                                {stockAvailable.toFixed(0)}
                                                                {stockAvailable > 0 && parseFloat(v.stock_reserved || 0) > 0 && (
                                                                    <span className="text-[8px] text-orange-500 ml-1">(-{parseFloat(v.stock_reserved).toFixed(0)})</span>
                                                                )}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            <div className="text-[8px] font-bold text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded uppercase whitespace-nowrap">
                                                                Sug: ${suggested.toLocaleString(undefined, { minimumFractionDigits: 0 })}
                                                                {!selectedArticle?.is_manual_price && (
                                                                    <button onClick={() => setVariants(variants.map(vi => vi.id === v.id ? { ...vi, price: suggested.toFixed(2) } : vi))} className="ml-1 hover:scale-125 transition-transform align-middle"><RefreshCcw size={9} /></button>
                                                                )}
                                                            </div>
                                                            <div className="relative w-28">
                                                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-300 font-bold text-[10px]">$</span>
                                                                <input
                                                                    type="number"
                                                                    className={`w-full bg-slate-50 border ${selectedArticle?.is_manual_price ? 'border-amber-200 focus:border-amber-500 text-amber-700 bg-amber-50' : marginShortfall ? 'border-red-200 focus:border-red-500' : 'border-transparent focus:border-indigo-500'} rounded-lg py-1.5 pl-4 pr-2 text-[11px] font-bold text-slate-800 outline-none transition-all text-right`}
                                                                    value={v.price || 0}
                                                                    onChange={e => setVariants(variants.map(vi => vi.id === v.id ? { ...vi, price: e.target.value } : vi))}
                                                                />
                                                            </div>
                                                            <button 
                                                                onClick={() => handleUpdateVariant(v)}
                                                                className="p-1.5 bg-white border border-slate-200 text-slate-400 hover:text-indigo-600 hover:border-indigo-100 rounded-lg transition-all"
                                                            >
                                                                <Save size={14} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                                {/* Variants Pagination */}
                                {totalVariantPages > 1 && (
                                    <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{variants.length} variantes</p>
                                        <div className="flex items-center gap-2">
                                            <button 
                                                disabled={variantPage === 1}
                                                onClick={() => setVariantPage(p => p - 1)}
                                                className="p-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-30 hover:bg-slate-100 transition-all"
                                            >
                                                <ChevronLeft size={14} />
                                            </button>
                                            <span className="text-[10px] font-bold text-indigo-600">{variantPage} / {totalVariantPages}</span>
                                            <button 
                                                disabled={variantPage === totalVariantPages}
                                                onClick={() => setVariantPage(p => p + 1)}
                                                className="p-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-30 hover:bg-slate-100 transition-all"
                                            >
                                                <ChevronRight size={14} />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center p-12 bg-white rounded-xl border-2 border-dashed border-slate-200 text-center animate-in fade-in duration-500">
                             <div className="w-16 h-16 bg-slate-50 rounded-xl flex items-center justify-center text-slate-300 mb-4 border border-slate-100">
                                <LayoutGrid size={28} />
                            </div>
                            <h3 className="text-base font-bold text-slate-700">Consola de Rentabilidad</h3>
                            <p className="text-slate-400 max-w-sm mt-2 text-xs leading-relaxed">Selecciona un producto del panel lateral para administrar su estructura de costos, márgenes y niveles de stock de seguridad.</p>
                        </div>
                    )}

                    {/* Price List Management Section */}
                    <section className="bg-white rounded-xl border border-slate-200 shadow-sm">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 pb-0">
                            <div className="flex items-center gap-4">
                                <div>
                                    <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                        <FileSpreadsheet size={16} className="text-indigo-600" /> Listas de Precios
                                    </h2>
                                </div>
                                <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                                    <button
                                        onClick={() => setActiveListType('Sales')}
                                        className={`px-3 py-1.5 rounded-md text-[9px] font-bold uppercase tracking-wider transition-all ${activeListType === 'Sales' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                                    >
                                        Ventas
                                    </button>
                                    <button
                                        onClick={() => setActiveListType('Purchase')}
                                        className={`px-3 py-1.5 rounded-md text-[9px] font-bold uppercase tracking-wider transition-all ${activeListType === 'Purchase' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                                    >
                                        Compras
                                    </button>
                                </div>
                            </div>
                            <button
                                onClick={() => { setNewListType(activeListType); setShowModal(true); }}
                                className="flex items-center gap-1.5 bg-indigo-50 text-indigo-600 px-3 py-2 rounded-lg text-[9px] font-bold uppercase tracking-wider hover:bg-indigo-100 transition border border-indigo-100"
                            >
                                <Plus size={14} /> NUEVA LISTA
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-5">
                            {priceLists.map(pl => (
                                <div key={pl.id} className={`p-4 rounded-lg border transition-all ${pl.active ? 'border-slate-200 bg-white shadow-sm' : 'border-slate-100 bg-slate-50 opacity-60 grayscale'}`}>
                                    <div className="flex justify-between items-start mb-3">
                                        <div className="flex items-center gap-2.5">
                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-[9px] font-bold ${pl.active ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-400'}`}>
                                                #{pl.id}
                                            </div>
                                            <div>
                                                <h3 className="text-xs font-semibold text-slate-800 truncate max-w-[120px] leading-none mb-0.5">{pl.name}</h3>
                                                <span className={`text-[8px] font-semibold px-1.5 py-0.5 rounded-full uppercase ${pl.active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200 text-slate-500'}`}>
                                                    {pl.active ? 'VIGENTE' : 'CADUCADA'}
                                                </span>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => handleToggleListStatus(pl.id, pl.active)}
                                            className={`p-1.5 rounded-lg transition-all ${pl.active ? 'text-slate-300 hover:text-red-400 hover:bg-red-50' : 'text-slate-300 hover:text-indigo-400 hover:bg-indigo-50'}`}
                                        >
                                            {pl.active ? <PowerOff size={14} /> : <Power size={14} />}
                                        </button>
                                    </div>
                                    <div className="flex items-center justify-between text-[9px] text-slate-400 font-semibold uppercase tracking-wider border-t border-slate-100 pt-2.5">
                                        <div className="flex items-center gap-1">
                                            <Calendar size={10} className="text-slate-300" />
                                            {new Date(pl.validFrom).toLocaleDateString()}
                                        </div>
                                        {pl.isDefault && <span className="text-indigo-600 font-bold">Default</span>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </main>
            </div>

            {/* Modal: New Price List */}
            {showModal && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-md rounded-xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">Nueva Lista de Precios</h2>
                                <p className="text-[10px] text-slate-400 font-medium">Definir nueva matriz de precios</p>
                            </div>
                            <button onClick={() => setShowModal(false)} className="p-2 hover:bg-slate-100 rounded-lg transition"><X size={16} className="text-slate-400"/></button>
                        </div>
                        <form onSubmit={handleCreatePriceList} className="p-5 space-y-3">
                            <div className="space-y-1">
                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Tipo de Lista</label>
                                <select
                                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 focus:bg-white outline-none text-xs font-semibold text-slate-700 transition-all"
                                    value={newListType}
                                    onChange={e => setNewListType(e.target.value as any)}
                                >
                                    <option value="Sales">Ventas (Consumidor Final / Mayorista)</option>
                                    <option value="Purchase">Compras (Proveedores / Logística)</option>
                                </select>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Nombre</label>
                                <input
                                    required
                                    placeholder="Ej: Temporada Invierno 2024"
                                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 focus:bg-white outline-none text-xs font-semibold text-slate-700 transition-all"
                                    value={newListName}
                                    onChange={e => setNewListName(e.target.value)}
                                />
                            </div>
                             {newListType === 'Purchase' && (
                                <div className="space-y-1">
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Proveedor Vinculado</label>
                                    <select
                                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 focus:bg-white outline-none text-xs font-semibold text-slate-700"
                                        value={newListProviderId}
                                        onChange={e => setNewListProviderId(e.target.value)}
                                    >
                                        <option value="">Seleccione Proveedor...</option>
                                        {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                </div>
                            )}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Vigencia Desde</label>
                                    <input type="date" className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 focus:bg-white outline-none text-xs font-semibold text-slate-700" value={newListFrom} onChange={e => setNewListFrom(e.target.value)} />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Vigencia Hasta</label>
                                    <input type="date" className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 focus:bg-white outline-none text-xs font-semibold text-slate-700" value={newListTo} onChange={e => setNewListTo(e.target.value)} />
                                </div>
                            </div>
                            <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
                                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-600 transition-all">Descartar</button>
                                <button type="submit" className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all">
                                    <CheckCircle2 size={14} /> Crear Lista
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Import Planilla */}
            {showImportModal && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-lg rounded-xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">Importar Precios</h2>
                                <p className="text-[10px] text-slate-400 font-medium">Actualización masiva de precios</p>
                            </div>
                            <button onClick={() => setShowImportModal(false)} className="p-2 hover:bg-slate-100 rounded-lg transition"><X size={16} className="text-slate-400"/></button>
                        </div>
                        <div className="p-5 space-y-4">
                             <div className="space-y-2">
                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">1. Archivo (.xlsx)</label>
                                <div className="relative border-2 border-dashed border-slate-200 rounded-lg p-6 flex flex-col items-center justify-center hover:border-indigo-300 transition-all bg-slate-50/50">
                                     <Upload size={24} className="text-slate-300 group-hover:text-indigo-500 mb-3 transition-colors" />
                                     <span className="text-[10px] font-semibold text-slate-400">{importData.length > 0 ? `${importData.length} ítems cargados` : 'Arrastre o seleccione planilla'}</span>
                                     <input type="file" accept=".xlsx, .xls" onChange={handleImportFile} className="absolute inset-0 opacity-0 cursor-pointer" />
                                </div>
                             </div>

                             <div className="space-y-2">
                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">2. Lista de Precios Destino</label>
                                <select className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:border-indigo-500 focus:bg-white outline-none text-xs font-semibold text-slate-700" onChange={e => setSelectedPriceList(Number(e.target.value))}>
                                    <option value={0}>Seleccione lista...</option>
                                    {priceLists.map(pl => <option key={pl.id} value={pl.id}>{pl.name}</option>)}
                                </select>
                             </div>

                             <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                                <button type="button" onClick={() => setShowImportModal(false)} className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-600 transition-all">Cancelar</button>
                                <button onClick={processImport} disabled={importData.length === 0 || selectedPriceList === 0} className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-30">
                                    <CheckCircle2 size={14} /> Procesar
                                </button>
                             </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Global Status Toast */}
            {statusModal.show && (
                <div className="fixed bottom-6 right-6 z-[999] animate-in slide-in-from-right-10 duration-500 pointer-events-none">
                    <div className={`
                        pointer-events-auto
                        ${statusModal.type === 'success' ? 'bg-emerald-600' : statusModal.type === 'error' ? 'bg-red-600' : 'bg-indigo-600'} 
                        text-white px-5 py-3 rounded-lg shadow-lg flex items-center gap-3
                    `}>
                        {statusModal.type === 'success' ? <CheckCircle2 size={18} /> : statusModal.type === 'error' ? <AlertTriangle size={18} /> : <Info size={18} />}
                        <div>
                            <p className="text-[9px] font-bold uppercase tracking-wider opacity-70">{statusModal.title}</p>
                            <p className="text-xs font-semibold">{statusModal.message}</p>
                        </div>
                        <button onClick={() => setStatusModal(prev => ({ ...prev, show: false }))} className="ml-2 hover:opacity-50 transition"><X size={14} /></button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StockPriceABM;
