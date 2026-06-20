import { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../services/api';
import { Trash2, Edit, Search, Package, Plus, Factory, Zap, Eye, LayoutGrid, List, TrendingUp, X, ChevronRight, Layers, MapPin, Download, Upload, FileSpreadsheet, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const ArticleList = () => {
    const [articles, setArticles] = useState<any[]>([]);
    const [query, setQuery] = useState('');
    const [viewMode, setViewMode] = useState<'gallery' | 'costs'>('gallery');
    const [selectedArticleFull, setSelectedArticleFull] = useState<any>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [variantWarehouses, setVariantWarehouses] = useState<Record<number, any[]>>({});
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [isBulkMarkupModalOpen, setIsBulkMarkupModalOpen] = useState(false);
    const [bulkMarkup, setBulkMarkup] = useState<number>(0);
    const [expandedId, setExpandedId] = useState<number | null>(null);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [importData, setImportData] = useState<any[]>([]);
    const [importErrors, setImportErrors] = useState<string[]>([]);
    const [isImporting, setIsImporting] = useState(false);
    const [importResult, setImportResult] = useState<any>(null);
    const [refData, setRefData] = useState<any>({ taxonomies: {}, paletas: [], curvas: [], providers: [], warehouses: [] });
    const [importConfig, setImportConfig] = useState<any>({
        type: 'PT',
        comportamiento: 'Unico',
        brandId: '',
        familyId: '',
        subfamilyId: '',
        providerId: '',
        curvaId: '',
        paletaId: '',
        unidadMedidaId: '',
        ivaVentasId: '',
        ivaComprasId: '',
        temporadaId: '',
        materialId: '',
        lineaId: '',
        grupoId: '',
        warehouseId: '',
        costBase: 'Reposicion',
        landedCost: 1.0,
        isEcommerce: false,
    });
    const navigate = useNavigate();

    useEffect(() => {
        fetchArticles();
    }, []);

    const fetchArticles = async (searchQuery = '') => {
        try {
            const res = await api.get('/articles', { params: { q: searchQuery, limit: 100 } });
            // The backend returns { data: any[], pagination: any }
            if (res.data && Array.isArray(res.data.data)) {
                setArticles(res.data.data);
            } else if (Array.isArray(res.data)) {
                setArticles(res.data);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const fetchArticleDetail = async (id: number) => {
        try {
            const res = await api.get(`/articles/${id}`);
            setSelectedArticleFull(res.data);
            setIsDetailModalOpen(true);
            
            // Fetch stock by warehouse for each variant
            if (res.data.variants && res.data.variants.length > 0) {
                const whPromises = res.data.variants.map((v: any) => 
                    api.get(`/inventory/item-locations?itemType=VARIANT&itemId=${v.id}`).catch(() => ({ data: { items: [] } }))
                );
                const whResults = await Promise.all(whPromises);
                const finalMap: Record<number, any[]> = {};
                for (let i = 0; i < res.data.variants.length; i++) {
                    const v = res.data.variants[i];
                    const whRes = whResults[i];
                    // The endpoint returns { items: [...], summary: {...} }
                    const items = whRes.data?.items || whRes.data?.data || [];
                    finalMap[v.id] = items.filter((w: any) => Number(w.stock_quantity) > 0);
                }
                setVariantWarehouses(finalMap);
            }
        } catch (e) {
            alert('Error al cargar detalle');
        }
    };

    const fmtCost = (n: any) => `$${Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const handleDelete = async (id: number) => {
        if (!window.confirm('¿Seguro que desea eliminar este artículo y todas sus variantes?')) return;
        try {
            await api.delete(`/articles/${id}`);
            fetchArticles();
        } catch (e) {
            alert('Error al eliminar');
        }
    };

    const handleBulkMarkup = async () => {
        if (selectedIds.length === 0) return;
        try {
            await api.post('/articles/bulk-markup', {
                ids: selectedIds,
                markup: bulkMarkup
            });
            alert('Márgenes actualizados correctamente');
            setIsBulkMarkupModalOpen(false);
            setSelectedIds([]);
            fetchArticles();
        } catch (e) {
            alert('Error al actualizar márgenes');
        }
    };

    const handleExportExcel = async () => {
        try {
            const res = await api.get('/articles/export-all');
            const data = res.data;
            const rows = data.map((i: any) => ({
                'SKU': i.sku,
                'Nombre': i.name,
                'Descripción': i.description || '',
                'Tipo': i.type,
                'Comportamiento': i.comportamiento,
                'Marca': i.brand_name || '',
                'Familia': i.family_name || '',
                'Subfamilia': i.subfamily_name || '',
                'Proveedor': i.provider_name || '',
                'Color': i.color_name,
                'Talle': i.size_code,
                'Código Barras': i.barcode || '',
                'Precio Venta': i.manual_price || 0,
                'Costo Reposición': i.costo_reposicion || 0,
                'Stock': i.stock_quantity || 0,
                'Stock Mínimo': i.minstock || 0,
                'Stock Máximo': i.maxstock || 0,
                'Markup %': i.markup || 0,
                'Peso (kg)': i.weight_kg || 0,
                'Volumen (m3)': i.volume_m3 || 0,
                'Costo Base': i.cost_base || '',
                'eCommerce': i.is_ecommerce ? 'SI' : 'NO',
            }));
            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Artículos');
            XLSX.writeFile(wb, `articulos_${new Date().toISOString().split('T')[0]}.xlsx`);
        } catch (e) {
            alert('Error al exportar artículos');
        }
    };

    const fetchReferenceData = async () => {
        try {
            const [taxRes, palRes, curvRes, provRes, whRes] = await Promise.all([
                api.get('/meta/taxonomies'),
                api.get('/meta/paletas'),
                api.get('/meta/curvas'),
                api.get('/providers?limit=1000'),
                api.get('/warehouses'),
            ]);
            setRefData({
                taxonomies: taxRes.data || {},
                paletas: palRes.data || [],
                curvas: curvRes.data || [],
                providers: provRes.data?.data || provRes.data || [],
                warehouses: whRes.data || [],
            });
        } catch (e) {
            console.error('Error fetching reference data:', e);
        }
    };

    const handleDownloadTemplate = () => {
        const headers = [
            ['SKU', 'Nombre', 'Descripción', 'Color', 'Talle', 'Código Barras',
             'Precio Venta', 'Costo Reposición', 'Markup %', 'Peso (kg)', 'Volumen (m3)']
        ];
        const example = [
            ['P-001', 'Producto Ejemplo', 'Descripción del producto', 'Rojo', 'M', 'BARCODE001',
             '15000', '8000', '30', '0.5', '0.01']
        ];
        const ws = XLSX.utils.aoa_to_sheet([...headers, ...example]);
        ws['!colwidths'] = [15, 30, 30, 12, 8, 18, 12, 12, 8, 8, 8];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Modelo');
        XLSX.writeFile(wb, 'modelo_importacion_articulos.xlsx');
    };

    const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImportErrors([]);
        setImportResult(null);
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target?.result as ArrayBuffer);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet);
                if (jsonData.length === 0) {
                    setImportErrors(['El archivo no contiene datos']);
                    return;
                }
                setImportData(jsonData);
            } catch (err) {
                setImportErrors(['Error al leer el archivo. Verifique el formato.']);
            }
        };
        reader.onerror = () => setImportErrors(['Error al leer el archivo']);
        reader.readAsArrayBuffer(file);
    };

    const handleProcessImport = async () => {
        if (importData.length === 0) return;
        setIsImporting(true);
        setImportErrors([]);
        setImportResult(null);
        // Map Spanish column headers to English field names for the backend
        const mappedItems = importData.map((row: any) => ({
            sku: row.SKU || row.sku || '',
            name: row.Nombre || row.name || '',
            description: row.Descripción || row.descripcion || row.description || '',
            color_name: row.Color || row.color_name || '',
            size_code: row.Talle || row.size_code || '',
            barcode: row['Código Barras'] || row.barcode || '',
            manual_price: parseFloat(row['Precio Venta'] || row.precio_venta || row.manual_price || row.price || 0),
            costo_reposicion: parseFloat(row['Costo Reposición'] || row.costo_reposicion || 0),
            markup: parseFloat(row['Markup %'] || row.markup || 0),
            weight_kg: parseFloat(row['Peso (kg)'] || row.weight_kg || 0),
            volume_m3: parseFloat(row['Volumen (m3)'] || row.volume_m3 || 0),
            last_buy_cost: parseFloat(row['Último Costo'] || row.last_buy_cost || 0),
            production_cost: parseFloat(row['Costo Producción'] || row.production_cost || 0),
        }));
        try {
            const res = await api.post('/articles/import', { items: mappedItems, config: importConfig });
            setImportResult(res.data);
            if (res.data.errors === 0) {
                alert(`${res.data.imported} artículos/variantes importados correctamente.`);
                setIsImportModalOpen(false);
                setImportData([]);
                fetchArticles();
            }
        } catch (e: any) {
            const msg = e.response?.data?.error || 'Error al importar artículos';
            setImportErrors([msg]);
        } finally {
            setIsImporting(false);
        }
    };

    const toggleSelect = (id: number) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    // Server-side filtering is better for paginated datasets
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchArticles(query);
        }, 300);
        return () => clearTimeout(timer);
    }, [query]);

    const filtered = articles;

    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h1 className="text-base md:text-lg font-bold text-slate-800 flex items-center gap-3" style={{ color: 'var(--text-primary)' }}>
                    <Package size={18} style={{ color: 'var(--brand-primary)' }} /> Gestión de Artículos
                </h1>
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        onClick={handleDownloadTemplate}
                        className="bg-white border border-slate-200 text-slate-600 px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition hover:bg-slate-50"
                        title="Descargar modelo Excel para importar"
                    >
                        <FileSpreadsheet size={14} /> <span className="hidden sm:inline">MODELO</span>
                    </button>
                    <button
                        onClick={() => { setIsImportModalOpen(true); fetchReferenceData(); }}
                        className="bg-white border border-slate-200 text-slate-600 px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition hover:bg-slate-50"
                    >
                        <Upload size={14} /> <span className="hidden sm:inline">IMPORTAR</span>
                    </button>
                    <button
                        onClick={handleExportExcel}
                        className="bg-white border border-slate-200 text-slate-600 px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition hover:bg-slate-50"
                    >
                        <Download size={14} /> <span className="hidden sm:inline">EXPORTAR</span>
                    </button>
                    <button
                        onClick={() => navigate('/articles/new')}
                        className="text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 transition"
                        style={{ background: 'var(--brand-primary)', boxShadow: 'var(--shadow-sm)' }}
                    >
                        <Plus size={16} /> <span className="hidden sm:inline">NUEVO ARTÍCULO</span>
                        <span className="sm:hidden">NUEVO</span>
                    </button>
                </div>
            </div>

            <div className="flex flex-col md:flex-row gap-3 items-center bg-white p-3 rounded-2xl shadow-sm border border-slate-100" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                <div className="relative flex-1 group w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 transition-colors" size={18} style={{ color: 'var(--brand-primary)', opacity: 0.6 }} />
                    <input
                        className="w-full pl-10 pr-3 py-1 outline-none text-base font-medium bg-transparent"
                        style={{ color: 'var(--text-primary)' }}
                        placeholder="Buscar por SKU o Nombre..."
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                    />
                </div>
                
                <div className="flex bg-slate-100 p-1 rounded-xl items-center shadow-inner w-full sm:w-auto" style={{ background: 'var(--bg-main)' }}>
                    <button 
                        onClick={() => setViewMode('gallery')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${viewMode === 'gallery' ? 'bg-white shadow-md' : 'opacity-60'}`}
                        style={{ color: viewMode === 'gallery' ? 'var(--brand-primary)' : 'var(--text-secondary)' }}
                    >
                        <LayoutGrid size={16} /> Galería
                    </button>
                    <button 
                        onClick={() => setViewMode('costs')}
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${viewMode === 'costs' ? 'bg-white shadow-md' : 'opacity-60'}`}
                        style={{ color: viewMode === 'costs' ? 'var(--brand-primary)' : 'var(--text-secondary)' }}
                    >
                        <TrendingUp size={16} /> Tabular
                    </button>
                </div>
            </div>

            {/* MOBILE VIEW: CARDS (Collapsed/Expanded) */}
            <div className="md:hidden space-y-3">
                {filtered.map(a => {
                    const isExpanded = expandedId === a.id;
                    let listPrice = Number(a.avg_repo_variant || 0) * (Number(a.landed_cost_coefficient || 1.0)) * (1 + (Number(a.markup || 0) / 100));
                    let hasPriceRange = a.min_variant_price > 0 && a.max_variant_price > 0 && a.min_variant_price !== a.max_variant_price;

                    if (a.is_manual_price) {
                        listPrice = Number(a.avg_manual_price || 0);
                        hasPriceRange = a.min_manual_price > 0 && a.max_manual_price > 0 && a.min_manual_price !== a.max_manual_price;
                    }
                    
                    return (
                        <div key={a.id} className="bg-white rounded-xl border shadow-sm overflow-hidden transition-all duration-300" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                            <div 
                                onClick={() => setExpandedId(isExpanded ? null : a.id)}
                                className="p-5 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                            >
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center" style={{ background: 'var(--bg-main)' }}>
                                        <Package size={20} style={{ color: 'var(--brand-primary)' }} />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="font-bold text-sm uppercase tracking-tight" style={{ color: 'var(--text-primary)' }}>{a.name}</span>
                                        <span className="text-[10px] font-bold text-slate-400 font-mono tracking-widest">{a.sku}</span>
                                    </div>
                                </div>
                                <div className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                                    <TrendingUp size={18} style={{ color: 'var(--text-secondary)' }} />
                                </div>
                            </div>
                            
                            <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                <div className="overflow-hidden">
                                    <div className="p-5 pt-0 space-y-4 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                        <div className="grid grid-cols-2 gap-4 mt-4">
                                            <div className="space-y-1">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Pricing</p>
                                                <p className="text-sm font-bold text-emerald-600">{fmtCost(listPrice)}</p>
                                            </div>
                                            <div className="space-y-1">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Margen</p>
                                                <p className="text-sm font-bold" style={{ color: 'var(--brand-secondary)' }}>{a.markup}%</p>
                                            </div>
                                            <div className="col-span-2 space-y-1">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Comportamiento</p>
                                                <p className="text-xs font-bold text-slate-700">{a.comportamiento}</p>
                                            </div>
                                            {a.trazable && (
                                                <div className="col-span-2">
                                                    <span className="text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
                                                        TRAZABLE (SERIAL)
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                        
                                        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                            <button onClick={(e) => { e.stopPropagation(); navigate(`/articles/edit/${a.id}`); }} className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shadow-sm">
                                                <Edit size={20} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleDelete(a.id); }} className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center shadow-sm">
                                                <Trash2 size={20} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); fetchArticleDetail(a.id); }} className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm">
                                                <Eye size={20} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* DESKTOP VIEW: TABLE */}
            <div className="hidden md:block">
                {viewMode === 'gallery' ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3 md:gap-4">
                    {filtered.map(article => (
                        <div key={article.id} className="rounded-xl shadow-sm border overflow-hidden hover:shadow-md transition group" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                            <div className="aspect-[4/3] w-full relative flex items-center justify-center" style={{ background: 'var(--bg-main)' }}>
                                <input
                                    type="checkbox"
                                    checked={selectedIds.includes(article.id)}
                                    onChange={() => toggleSelect(article.id)}
                                    className="absolute top-3 right-3 z-20 w-5 h-5 rounded-lg border-2 cursor-pointer shadow-sm"
                                    onClick={e => e.stopPropagation()}
                                />
                                {article.imageurl ? (
                                    <img src={article.imageurl} alt={article.name} className="w-full h-full object-cover" />
                                ) : (
                                    <Package size={40} style={{ opacity: 0.1, color: 'var(--text-primary)' }} />
                                )}
                                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-sm" style={{ background: 'rgba(0,0,0,0.7)', color: '#fff' }}>
                                    {article.sku}
                                </div>
                            </div>
                            <div className="p-4">
                                <h3 className="font-bold text-base mb-1 truncate" style={{ color: 'var(--text-primary)' }}>{article.name}</h3>
                                <p className="text-xs mb-3 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{article.description || 'Sin descripción'}</p>
                                <div className="flex justify-between items-center">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider" style={{ background: 'var(--accent-glow)', color: 'var(--brand-primary)' }}>
                                            {article.comportamiento}
                                        </span>
                                        {article.trazable && (
                                            <span className="text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-emerald-100 text-emerald-700 border border-emerald-200">
                                                SERIAL
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => fetchArticleDetail(article.id)} className="p-2.5 rounded-xl transition hover:bg-slate-100 flex items-center justify-center" style={{ color: 'var(--text-secondary)' }}><Eye size={16} /></button>
                                        <button onClick={() => navigate(`/articles/edit/${article.id}`)} className="p-2.5 rounded-xl transition hover:bg-slate-100 flex items-center justify-center" style={{ color: 'var(--brand-primary)' }}><Edit size={16} /></button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
                ) : (
                    <div className="rounded-xl shadow-sm border overflow-hidden w-full overflow-x-auto" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                        <table className="w-full text-left whitespace-nowrap">
                            <thead className="border-b" style={{ background: 'var(--bg-main)', borderColor: 'var(--border-color)' }}>
                                <tr className="text-[9px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                                    <th className="px-3 py-2 w-10">
                                        <input type="checkbox" checked={selectedIds.length === filtered.length && filtered.length > 0} onChange={() => { if (selectedIds.length === filtered.length) setSelectedIds([]); else setSelectedIds(filtered.map(f => f.id)); }} className="w-4 h-4 rounded" />
                                    </th>
                                    <th className="px-3 py-2">Artículo</th>
                                    <th className="px-3 py-2">Costo Promedio</th>
                                    <th className="px-3 py-2">Costo Últ. Compra</th>
                                    <th className="px-3 py-2">Precio de lista</th>
                                    <th className="px-3 py-2 text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                                {filtered.map(a => {
                                    const costRepo = Number(a.last_buy_cost || 0);
                                    const costCpp = Number(a.avg_cpp || 0) || Number(a.avg_production_cost || 0);
                                    const costLast = Number(a.avg_last_buy_variant || 0);
                                    const markup = Number(a.markup || 0);
                                    const base = a.cost_base || 'Reposicion';
                                    const landedMultiplier = Number(a.landed_cost_coefficient || 1.0);
                                    
                                    let effectiveCost = Number(a.avg_repo_variant || costRepo);
                                    if (base === 'CPP') effectiveCost = costCpp;
                                    if (base === 'UltimaCompra') effectiveCost = costLast;

                                    let listPrice = effectiveCost * landedMultiplier * (1 + markup / 100);
                                    let hasPriceRange = a.min_variant_price > 0 && a.max_variant_price > 0 && a.min_variant_price !== a.max_variant_price;

                                    if (a.is_manual_price) {
                                        listPrice = Number(a.avg_manual_price || 0);
                                        hasPriceRange = a.min_manual_price > 0 && a.max_manual_price > 0 && a.min_manual_price !== a.max_manual_price;
                                    }
                                    
                                    return (
                                        <tr key={a.id} className="transition-colors border-b hover:opacity-80" style={{ borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}>
                                            <td className="px-3 py-2 w-10">
                                                <input type="checkbox" checked={selectedIds.includes(a.id)} onChange={() => toggleSelect(a.id)} className="w-4 h-4 rounded" />
                                            </td>
                                            <td className="px-3 py-2">
                                                <div className="flex items-center gap-2">
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-xs">{a.name}</span>
                                                        <span className="text-[9px] font-mono opacity-60 font-bold">{a.sku}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-2">
                                                <span className="font-mono text-xs font-bold">{fmtCost(costCpp)}</span>
                                            </td>
                                            <td className="px-3 py-2">
                                                <span className="font-mono text-xs font-bold">{fmtCost(costLast)}</span>
                                            </td>
                                            <td className="px-3 py-2">
                                                <div className="flex flex-col">
                                                    <span className="font-mono text-xs font-bold" style={{ color: 'var(--brand-primary)' }}>
                                                        {hasPriceRange ? `${fmtCost(a.min_variant_price)} - ${fmtCost(a.max_variant_price)}` : fmtCost(listPrice)}
                                                    </span>
                                                    <div className="flex items-center gap-1 mt-0.5">
                                                        <span className="text-[8px] font-bold flex items-center gap-0.5" style={{ color: 'var(--brand-secondary)' }}>
                                                            <ChevronRight size={8} /> {markup}% Mkp
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-2 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button onClick={() => navigate(`/articles/edit/${a.id}`)} className="p-2.5 rounded-xl transition hover:bg-slate-100" style={{ color: 'var(--brand-primary)' }}><Edit size={16} /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* SHARED PAGINATION FOOTER */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6 py-8 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em]">
                    Mostrando <span className="text-slate-800" style={{ color: 'var(--text-primary)' }}>{filtered.length}</span> de entradas
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                    <button className="flex-1 sm:flex-none px-5 py-3 bg-slate-100 text-slate-400 rounded-xl font-bold text-xs uppercase tracking-widest transition active:scale-95">
                        Anterior
                    </button>
                    <button 
                        className="flex-1 sm:flex-none px-5 py-3 bg-blue-600 text-white rounded-xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-blue-100 transition active:scale-95"
                        style={{ background: 'var(--brand-primary)' }}
                    >
                        Siguiente
                    </button>
                </div>
            </div>

            {filtered.length === 0 && (
                <div className="text-center py-20 bg-gray-50 rounded-xl border-2 border-dashed border-gray-200 text-gray-400">
                    <Package size={32} className="mx-auto mb-4 opacity-10" />
                    <p className="text-xl font-medium">No se encontraron artículos</p>
                </div>
            )}

            {/* DETAIL MODAL (READ-ONLY) */}
            {isDetailModalOpen && selectedArticleFull && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col">
                        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b flex justify-between items-center">
                            <div className="flex items-center gap-4">
                                <div className="p-2.5 bg-blue-600 rounded-xl text-white shadow-lg shadow-blue-200">
                                    <Package size={16} />
                                </div>
                                <div className="flex items-center gap-6">
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5 tracking-widest">Artículo</p>
                                        <h2 className="text-xl font-bold text-slate-800 leading-tight">{selectedArticleFull.name}</h2>
                                    </div>
                                    <div className="border-l-2 border-blue-200 pl-6">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5 tracking-widest">Código / SKU</p>
                                        <span className="text-lg font-bold text-blue-600 font-mono tracking-wider">{selectedArticleFull.sku}</span>
                                    </div>
                                </div>
                            </div>
                            <button onClick={() => setIsDetailModalOpen(false)} className="p-2 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-full transition-colors">
                                <X size={16} />
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-5 space-y-5">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                <div className="col-span-1">
                                    <div className="aspect-square bg-slate-100 rounded-xl overflow-hidden shadow-inner flex items-center justify-center border border-slate-200">
                                        {selectedArticleFull.imageurl ? (
                                            <img src={selectedArticleFull.imageurl} className="w-full h-full object-cover" alt="" />
                                        ) : (
                                            <Package size={32} className="text-slate-200" />
                                        )}
                                    </div>
                                </div>
                                <div className="col-span-2 space-y-6">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Comportamiento</p>
                                            <p className="font-bold text-slate-700">{selectedArticleFull.comportamiento}</p>
                                        </div>
                                        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Información Base</p>
                                            <p className="font-bold text-slate-700 truncate">{selectedArticleFull.brand_name || 'Genérico'} / {selectedArticleFull.family_name || 'Sin Categoría'}</p>
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Descripción</p>
                                        <p className="text-slate-600 text-sm leading-relaxed bg-white border border-slate-50 p-4 rounded-xl shadow-sm italic">{selectedArticleFull.description || 'Sin descripción detallada disponible.'}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="flex justify-between items-center">
                                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                        <List size={18} className="text-blue-600" /> Detalle de Variantes y Stock
                                    </h3>
                                    <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-3 py-1 rounded-full uppercase">
                                        {selectedArticleFull.variants?.length || 0} Variantes Disponibles
                                    </span>
                                </div>
                                <div className="rounded-2xl border border-slate-100 overflow-hidden shadow-sm bg-white">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                                            <tr>
                                                <th className="p-3">Color</th>
                                                <th className="p-3">Talle</th>
                                                <th className="p-3">Código de Barras</th>
                                                <th className="p-3 text-right">Stock Físico</th>
                                                <th className="p-3">Depósito</th>
                                                <th className="p-3 text-right text-gray-400 font-medium">Costo ({selectedArticleFull.cost_base === 'Reposicion' ? 'Repo.' : selectedArticleFull.cost_base === 'CPP' ? 'CPP' : 'Factura'})</th>
                                                <th className="p-3 text-right">Precio de lista (Neto)</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {selectedArticleFull.variants?.map((v: any) => (
                                                <tr key={v.id} className="hover:bg-blue-50/30 transition-colors">
                                                    <td className="p-3 flex items-center gap-2">
                                                        <span className="w-3 h-3 rounded-full border shadow-sm" style={{ backgroundColor: v.colorname || '#eee' }}></span>
                                                        <span className="font-medium text-slate-700">{v.colorname || 'Sin color'}</span>
                                                    </td>
                                                    <td className="p-3">
                                                        <span className="px-2 py-0.5 bg-slate-100 rounded text-[10px] font-bold font-mono text-slate-600 border border-slate-200">{v.sizecode}</span>
                                                    </td>
                                                    <td className="p-2">
                                                        {(() => {
                                                            const variantSku = selectedArticleFull.comportamiento === 'Matrical'
                                                                ? `${selectedArticleFull.sku}-${v.colorcode || v.colorid}-${v.sizecode}`
                                                                : selectedArticleFull.sku;
                                                            return variantSku ? (
                                                                <span className="font-mono text-[10px] text-slate-600 uppercase tracking-tighter font-bold">{variantSku}</span>
                                                            ) : (
                                                                <span className="text-red-300 italic text-[9px]">Sin código</span>
                                                            );
                                                        })()}
                                                    </td>
                                                          <td className="p-3 text-right">
                                                              <span className={`font-bold ${Number(v.stockquantity || 0) > 0 ? 'text-slate-700' : 'text-red-400'}`}>
                                                                  {new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(Number(v.stockquantity || 0))}
                                                              </span>
                                                          </td>
                                                          <td className="p-3">
                                                              <div className="flex flex-col gap-1">
                                                                  {variantWarehouses[v.id] && variantWarehouses[v.id].length > 0 ? (
                                                                      variantWarehouses[v.id].map((wh: any, idx: number) => (
                                                                          <div key={idx} className="flex items-center gap-1.5">
                                                                              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${
                                                                                  wh.warehouse_type === 'PT' ? 'bg-indigo-100 text-indigo-700' :
                                                                                  wh.warehouse_type === 'MP' ? 'bg-amber-100 text-amber-700' :
                                                                                  wh.warehouse_type === 'SE' ? 'bg-purple-100 text-purple-700' :
                                                                                  'bg-slate-100 text-slate-600'
                                                                              }`}>
                                                                                  {wh.warehouse_type}
                                                                              </span>
                                                                              <span className="text-[10px] font-bold text-slate-600 truncate max-w-[120px]">
                                                                                  {wh.warehouse_id ? `#${wh.warehouse_id} ${wh.warehouse_name}` : wh.warehouse_name}
                                                                              </span>
                                                                              <span className="text-[9px] font-mono text-slate-400">
                                                                                  ({Number(wh.stock_quantity).toLocaleString('es-AR', { minimumFractionDigits: 0 })})
                                                                              </span>
                                                                          </div>
                                                                      ))
                                                                  ) : (
                                                                      <span className="text-[10px] text-slate-400 italic">Sin ubicación</span>
                                                                  )}
                                                              </div>
                                                          </td>
                                                    <td className="p-3 text-right">
                                                        <span className="text-[11px] font-mono text-slate-400">
                                                            {(() => {
                                                                const base = selectedArticleFull.cost_base || 'Reposicion';
                                                                const landedMult = Number(selectedArticleFull.landed_cost_coefficient || 1.0);
                                                                 let vCost = Number(v.costo_reposicion || v.cost || 0) || Number(v.production_cost || 0) || Number(selectedArticleFull.last_buy_cost || 0);
                                                                if (base === 'CPP') vCost = Number(v.costo_promedio || 0) || vCost;
                                                                if (base === 'UltimaCompra') vCost = Number(v.costo_ultima_compra || 0) || vCost;
                                                                 return fmtCost(vCost * landedMult);
                                                                return fmtCost(vCost);
                                                            })()}
                                                        </span>
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <span className="font-bold text-blue-600">
                                                            {(() => {
                                                                if (selectedArticleFull.is_manual_price) {
                                                                    return fmtCost(Number(v.manual_price || 0));
                                                                }
                                                                
                                                                const base = selectedArticleFull.cost_base || 'Reposicion';
                                                                const landedMult = Number(selectedArticleFull.landed_cost_coefficient || 1.0);
                                                                let vCost = Number(v.costo_reposicion || v.cost || 0) || Number(v.production_cost || 0) || Number(selectedArticleFull.last_buy_cost || 0);
                                                                if (base === 'CPP') vCost = Number(v.costo_promedio || 0) || vCost;
                                                                if (base === 'UltimaCompra') vCost = Number(v.costo_ultima_compra || 0) || vCost;
                                                                
                                                                const vMarkup = Number(selectedArticleFull.markup || 0);
                                                                return fmtCost(vCost * landedMult * (1 + vMarkup / 100));
                                                            })()}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                        
                        <div className="p-4 bg-slate-50 border-t flex justify-end gap-3">
                            <button 
                                onClick={() => setIsDetailModalOpen(false)} 
                                className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold rounded-xl transition-all shadow-sm"
                            >
                                Cerrar
                            </button>
                            <button 
                                onClick={() => { setIsDetailModalOpen(false); navigate(`/articles/edit/${selectedArticleFull.id}`); }} 
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-200 flex items-center gap-2 transition-all active:scale-95"
                            >
                                <Edit size={16} /> Editar Artículo
                            </button>
                         </div>
                    </div>
                </div>
            )}

            {/* Floating Bulk Menu */}
            {selectedIds.length > 0 && (
                <div className="fixed bottom-4 md:bottom-8 left-1/2 -translate-x-1/2 text-white px-4 py-3 rounded-xl shadow-2xl flex flex-col sm:flex-row items-center gap-4 sm:gap-4 z-50 backdrop-blur-xl w-[90%] sm:w-auto" style={{ background: 'var(--text-primary)' }}>
                    <div className="flex flex-col text-center sm:text-left">
                        <span className="text-[9px] font-bold uppercase tracking-widest opacity-80">Acciones Lote</span>
                        <span className="text-xs font-bold">{selectedIds.length} seleccionados</span>
                    </div>
                    <div className="hidden sm:block h-6 w-[1px] bg-white/20"></div>
                    <button
                        onClick={() => setIsBulkMarkupModalOpen(true)}
                        className="px-4 py-2 rounded-xl font-bold text-[10px] transition-all flex items-center justify-center gap-2 w-full sm:w-auto"
                        style={{ background: 'var(--brand-primary)', color: '#fff' }}
                    >
                        <TrendingUp size={14} /> MARGEN (%)
                    </button>
                    <button
                        onClick={() => setSelectedIds([])}
                        className="absolute right-4 top-4 sm:static opacity-50 hover:opacity-100 transition-colors"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Bulk Markup Modal */}
            {isBulkMarkupModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-5 space-y-4">
                            <div className="flex items-center gap-4 text-blue-600 mb-2">
                                <div className="p-2.5 bg-blue-50 rounded-xl"><TrendingUp size={16} /></div>
                                <h2 className="text-lg font-bold text-slate-800 tracking-tight">Carga Masiva de Margen</h2>
                            </div>
                            
                            <p className="text-sm text-slate-500 font-medium pb-4 border-b">
                                Se aplicará el siguiente porcentaje de ganancia a los {selectedIds.length} artículos seleccionados.
                            </p>

                            <div className="space-y-4">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Margen de Ganancia (%)</label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        value={bulkMarkup}
                                        onChange={e => setBulkMarkup(Number(e.target.value))}
                                        className="w-full p-4 bg-slate-50 border-2 border-transparent focus:border-blue-500 rounded-2xl outline-none font-mono text-2xl font-bold text-blue-600 transition-all text-center"
                                        placeholder="0"
                                        autoFocus
                                    />
                                    <span className="absolute right-6 top-1/2 -translate-y-1/2 text-slate-300 font-bold text-2xl">%</span>
                                </div>
                                <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100/50 text-blue-600 flex items-start gap-3">
                                    <Zap size={16} className="mt-1 flex-shrink-0" />
                                    <p className="text-[11px] font-bold leading-relaxed">
                                        El precio de lista se actualizará automáticamente según la fórmula: <br/>
                                        <span className="font-mono bg-white px-2 py-0.5 rounded border border-blue-100">Costo Base + Markup %</span>
                                    </p>
                                </div>
                            </div>

                            <div className="flex gap-4 pt-4">
                                <button
                                    onClick={() => setIsBulkMarkupModalOpen(false)}
                                    className="flex-1 py-3 bg-slate-100 text-slate-500 font-bold rounded-xl hover:bg-slate-200 transition-all"
                                >
                                    CANCELAR
                                </button>
                                <button
                                    onClick={handleBulkMarkup}
                                    className="flex-[2] py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg shadow-blue-200 hover:bg-blue-700 transition-all active:scale-95"
                                >
                                    APLICAR A {selectedIds.length} ARTÍCULOS
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* Import Excel Modal */}
            {isImportModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-3xl max-h-[95vh] rounded-xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col">
                        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
                            <div className="flex items-center gap-4">
                                <div className="p-2.5 bg-indigo-600 rounded-xl text-white shadow-lg">
                                    <Upload size={16} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-slate-800">Importar Artículos Masivamente</h2>
                                    <p className="text-xs text-slate-500">Configure los datos comunes y suba el Excel con las variantes</p>
                                </div>
                            </div>
                            <button onClick={() => { setIsImportModalOpen(false); setImportData([]); setImportErrors([]); setImportResult(null); }} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                                <X size={16} className="text-slate-400" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-4">
                            {!importResult ? (
                                <>
                                    {/* CONFIGURATION SECTION */}
                                    <div className="bg-indigo-50/40 rounded-xl p-4 border border-indigo-100 space-y-4">
                                        <h3 className="text-xs font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-2">
                                            <FileSpreadsheet size={14} /> Configuración General (se aplica a todos los artículos)
                                        </h3>
                                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Tipo</label>
                                                <select value={importConfig.type} onChange={e => setImportConfig({...importConfig, type: e.target.value})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="PT">PT - Producto Terminado</option>
                                                    <option value="MP">MP - Materia Prima</option>
                                                    <option value="SE">SE - Semielaborado</option>
                                                    <option value="Servicio">Servicio</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Comportamiento</label>
                                                <select value={importConfig.comportamiento} onChange={e => setImportConfig({...importConfig, comportamiento: e.target.value})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="Unico">Único</option>
                                                    <option value="Matrical">Matrical</option>
                                                    <option value="Servicio">Servicio</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Costo Base</label>
                                                <select value={importConfig.costBase} onChange={e => setImportConfig({...importConfig, costBase: e.target.value})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="Reposicion">Reposición</option>
                                                    <option value="CPP">CPP - Costo Promedio</option>
                                                    <option value="UltimaCompra">Última Compra</option>
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Marca</label>
                                                <select value={importConfig.brandId} onChange={e => setImportConfig({...importConfig, brandId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {(refData.taxonomies['Brand'] || refData.taxonomies['Marca'] || []).map((t: any) => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Familia</label>
                                                <select value={importConfig.familyId} onChange={e => setImportConfig({...importConfig, familyId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {(refData.taxonomies['Family'] || refData.taxonomies['Familia'] || []).map((t: any) => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Subfamilia</label>
                                                <select value={importConfig.subfamilyId} onChange={e => setImportConfig({...importConfig, subfamilyId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {(refData.taxonomies['SubFamily'] || refData.taxonomies['Subfamilia'] || []).map((t: any) => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Proveedor</label>
                                                <select value={importConfig.providerId} onChange={e => setImportConfig({...importConfig, providerId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {refData.providers.map((p: any) => (
                                                        <option key={p.id} value={p.id}>{p.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Curva de Talles</label>
                                                <select value={importConfig.curvaId} onChange={e => setImportConfig({...importConfig, curvaId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {refData.curvas.map((c: any) => (
                                                        <option key={c.id} value={c.id}>{c.nombre}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Paleta de Colores</label>
                                                <select value={importConfig.paletaId} onChange={e => setImportConfig({...importConfig, paletaId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {refData.paletas.map((p: any) => (
                                                        <option key={p.id} value={p.id}>{p.nombre}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Unidad de Medida</label>
                                                <select value={importConfig.unidadMedidaId} onChange={e => setImportConfig({...importConfig, unidadMedidaId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {(refData.taxonomies['Unit'] || refData.taxonomies['Unidad'] || []).map((t: any) => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">IVA Ventas</label>
                                                <select value={importConfig.ivaVentasId} onChange={e => setImportConfig({...importConfig, ivaVentasId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {(refData.taxonomies['IVA'] || []).map((t: any) => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">IVA Compras</label>
                                                <select value={importConfig.ivaComprasId} onChange={e => setImportConfig({...importConfig, ivaComprasId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Seleccionar...</option>
                                                    {(refData.taxonomies['IVA'] || []).map((t: any) => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Depósito</label>
                                                <select value={importConfig.warehouseId} onChange={e => setImportConfig({...importConfig, warehouseId: Number(e.target.value) || ''})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500">
                                                    <option value="">Por defecto del sistema</option>
                                                    {refData.warehouses.map((w: any) => (
                                                        <option key={w.id} value={w.id}>{w.name} ({w.type})</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase">Costo Logístico (Landed) %</label>
                                                <input type="number" step="0.1" value={((importConfig.landedCost - 1) * 100).toFixed(1)} onChange={e => setImportConfig({...importConfig, landedCost: 1 + (Number(e.target.value) / 100)})} className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500" />
                                            </div>
                                            <div className="space-y-1 flex items-end">
                                                <label className="flex items-center gap-2 text-[9px] font-bold text-slate-500 uppercase cursor-pointer">
                                                    <input type="checkbox" checked={importConfig.isEcommerce} onChange={e => setImportConfig({...importConfig, isEcommerce: e.target.checked})} className="w-4 h-4 rounded border-slate-300" />
                                                    eCommerce
                                                </label>
                                            </div>
                                        </div>
                                    </div>

                                    {/* FILE UPLOAD */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Archivo Excel con datos variables por artículo</label>
                                        <div className="relative border-2 border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center justify-center hover:border-indigo-300 transition-all bg-slate-50/50">
                                            <Upload size={32} className="text-slate-300 mb-3" />
                                            <span className="text-sm font-semibold text-slate-400">
                                                {importData.length > 0 ? `${importData.length} filas cargadas` : 'Arrastre o seleccione archivo .xlsx'}
                                            </span>
                                            <span className="text-[10px] text-slate-300 mt-1">Use el botón MODELO para descargar la plantilla</span>
                                            <input type="file" accept=".xlsx, .xls" onChange={handleImportFile} className="absolute inset-0 opacity-0 cursor-pointer" />
                                        </div>
                                    </div>

                                    {importErrors.length > 0 && (
                                        <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
                                            {importErrors.map((err, i) => (
                                                <p key={i} className="text-xs font-medium text-red-600 flex items-center gap-2">
                                                    <AlertTriangle size={14} /> {err}
                                                </p>
                                            ))}
                                        </div>
                                    )}

                                    {importData.length > 0 && (
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Vista Previa ({importData.length} filas)</label>
                                            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200">
                                                <table className="w-full text-left text-xs">
                                                    <thead className="bg-slate-50 text-slate-500 font-bold sticky top-0">
                                                        <tr>
                                                            <th className="p-2">SKU</th>
                                                            <th className="p-2">Nombre</th>
                                                            <th className="p-2">Color</th>
                                                            <th className="p-2">Talle</th>
                                                            <th className="p-2 text-right">Precio</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {importData.slice(0, 50).map((row, idx) => (
                                                            <tr key={idx} className="hover:bg-slate-50">
                                                                <td className="p-2 font-mono font-bold text-slate-700">{row.SKU || row.sku}</td>
                                                                <td className="p-2 text-slate-600">{row.Nombre || row.name}</td>
                                                                <td className="p-2 text-slate-500">{row.Color || row.color_name || ''}</td>
                                                                <td className="p-2 text-slate-500">{row.Talle || row.size_code || ''}</td>
                                                                <td className="p-2 text-right font-mono text-slate-600">
                                                                    {row['Precio Venta'] || row.precio_venta || row.manual_price || 0}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                        {importData.length > 50 && (
                                                            <tr><td colSpan={5} className="p-2 text-center text-slate-400 italic">... y {importData.length - 50} filas más</td></tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className="space-y-4">
                                    <div className={`p-6 rounded-xl ${importResult.errors > 0 ? 'bg-amber-50 border border-amber-200' : 'bg-emerald-50 border border-emerald-200'}`}>
                                        <div className="flex items-center gap-3 mb-3">
                                            {importResult.errors > 0 ? (
                                                <AlertTriangle size={24} className="text-amber-600" />
                                            ) : (
                                                <CheckCircle2 size={24} className="text-emerald-600" />
                                            )}
                                            <div>
                                                <h3 className="font-bold text-slate-800">
                                                    {importResult.errors > 0 ? 'Importación parcial' : 'Importación completada'}
                                                </h3>
                                                <p className="text-xs text-slate-500">
                                                    {importResult.imported} ítems procesados, {importResult.errors} errores
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                    {importResult.errorDetails && importResult.errorDetails.length > 0 && (
                                        <div className="space-y-1 max-h-40 overflow-y-auto">
                                            <p className="text-[10px] font-bold text-red-400 uppercase">Errores:</p>
                                            {importResult.errorDetails.map((err: any, i: number) => (
                                                <p key={i} className="text-xs text-red-600 bg-red-50 p-2 rounded-lg">
                                                    SKU: {err.sku} - {err.error}
                                                </p>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="p-5 border-t border-slate-100 flex justify-end gap-3">
                            <button
                                onClick={() => { setIsImportModalOpen(false); setImportData([]); setImportErrors([]); setImportResult(null); }}
                                className="px-4 py-2 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl hover:bg-slate-50 transition-all"
                            >
                                CANCELAR
                            </button>
                            {!importResult && importData.length > 0 && (
                                <button
                                    onClick={handleProcessImport}
                                    disabled={isImporting}
                                    className="px-6 py-2 bg-indigo-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all disabled:opacity-50 flex items-center gap-2"
                                >
                                    {isImporting ? 'PROCESANDO...' : <><Upload size={14} /> IMPORTAR {importData.length} ARTÍCULOS</>}
                                </button>
                            )}
                            {importResult && (
                                <button
                                    onClick={() => { setIsImportModalOpen(false); setImportData([]); setImportErrors([]); setImportResult(null); fetchArticles(); }}
                                    className="px-6 py-2 bg-indigo-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all"
                                >
                                    FINALIZAR
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
};

export default ArticleList;

