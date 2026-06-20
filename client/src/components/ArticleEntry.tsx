import { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, extractRows } from '../services/api';
import { Package, Tag, FileText, Image as ImageIcon, Save, ArrowLeft, CheckCircle2, AlertCircle, TrendingUp, Zap, ChevronRight, List, ShoppingCart, Printer, Trash2, MapPin } from 'lucide-react';
import LabelsModal from './Labels';

const ArticleEntry = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('general');

    // Master Data from DB
    const [dbCurvas, setDbCurvas] = useState<any[]>([]);
    const [dbPaletas, setDbPaletas] = useState<any[]>([]);
    const [dbTaxonomies, setDbTaxonomies] = useState<any>({});
    const [dbProviders, setDbProviders] = useState<any[]>([]);

    // State for ALL Fields
    const [formData, setFormData] = useState({
        sku: '',
        name: '',
        description: '',
        comportamiento: 'Matrical',
        brandId: '',
        familyId: '',
        subFamilyId: '',
        providerId: '',
        unidadMedidaId: '',
        weight_kg: 0,
        volume_m3: 0,
        temporadaId: '',
        anio: new Date().getFullYear(),
        materialId: '',
        lineaId: '',
        grupoId: '',
        categoryId: '',
        clasificacionId: '',
        tipoId: '',
        idCurva: '',
        idPaleta: '',
        restringirDevolucion: false,
        ivaVentasId: '',
        ivaComprasId: '',
        impuestoInterno: 0,
        codigoARBA: '',
        noComercializableDesde: '',
        imprimeDespacho: false,
        observaciones: '',
        imageUrl: '',
        markup: 0,
        last_buy_cost: 0,
        isInternal: false,
        isEcommerce: false,
        trazable: true,
        costBase: 'Reposicion',
        landed_multiplier: 1.0,
        is_manual_price: false,
        defaultWarehouseId: '',
        type: 'PT' // Default: Producto Terminado
    });

    const [warehouses, setWarehouses] = useState<any[]>([]);
    const [stockByWarehouse, setStockByWarehouse] = useState<any[]>([]);

// Matrix State
    const [matrix, setMatrix] = useState<Record<string, Record<string, any>>>({});
    const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
    const [showLabelsModal, setShowLabelsModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteConfirmText, setDeleteConfirmText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    const [empresaInfo, setEmpresaInfo] = useState<{ name: string; logo_url: string } | null>(null);

const fmtCost = (v: number) => v.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

    useEffect(() => {
        const fetchEmpresaInfo = async () => {
            try {
                const res = await api.get('/production/empresa-info');
                setEmpresaInfo(res.data);
            } catch (err) { console.error('Error fetching empresa info:', err); }
        };
        fetchEmpresaInfo();
    }, []);

    useEffect(() => {
        if (formData.comportamiento === 'Unico' && !formData.sku && formData.name) {
            const base = formData.name.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 10);
            const timestamp = Date.now().toString().slice(-6);
            setFormData(prev => ({ ...prev, sku: `${base}-${timestamp}` }));
        }
    }, [formData.comportamiento]);

    useEffect(() => {
        if (formData.comportamiento === 'Unico' && !formData.sku && formData.name.length >= 3) {
            const base = formData.name.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 10);
            const timestamp = Date.now().toString().slice(-6);
            setFormData(prev => ({ ...prev, sku: `${base}-${timestamp}` }));
        }
    }, [formData.name]);

    // Fetch Master Data
    useEffect(() => {
        const fetchMasterData = async () => {
            try {
                const [curvas, paletas, taxo, prov, wh] = await Promise.all([
                    api.get('/meta/curvas'),
                    api.get('/meta/paletas'),
                    api.get('/meta/taxonomies').catch(() => ({ data: {} })),
                    api.get('/providers'),
                    api.get('/warehouses')
                ]);

                setDbCurvas(curvas.data);
                setDbPaletas(paletas.data);
                setDbProviders(extractRows(prov.data));
                setDbTaxonomies(taxo.data);
                setWarehouses(wh.data);

                if (id) {
                    const articleRes = await api.get(`/articles/${id}`);
                    const a = articleRes.data;
                    setFormData({
                        trazable: a.trazable !== undefined ? a.trazable : true,
                        sku: a.sku || '',
                        weight_kg: Number(a.weight_kg) || 0,
                        volume_m3: Number(a.volume_m3) || 0,
                        name: a.name || '',
                        description: a.description || '',
                        comportamiento: a.comportamiento || 'Matrical',
                        brandId: a.brandid || '',
                        familyId: a.familyid || '',
                        subFamilyId: a.subfamilyid || '',
                        providerId: a.providerid || '',
                        unidadMedidaId: a.unidadmedidaid || '',
                        temporadaId: a.temporadaid || '',
                        anio: a.anio || new Date().getFullYear(),
                        materialId: a.materialid || '',
                        lineaId: a.lineaid || '',
                        grupoId: a.grupoid || '',
                        categoryId: a.categoryid || '',
                        clasificacionId: a.clasificacionid || '',
                        tipoId: a.tipoid || '',
                        idCurva: a.sizegridid || '',
                        idPaleta: a.paletaid || '',
                        restringirDevolucion: a.restringirdevolucion || false,
                        ivaVentasId: a.ivaventasid || '',
                        ivaComprasId: a.ivacomprasid || '',
                        impuestoInterno: a.impuestointerno || 0,
                        codigoARBA: a.codigoarba || '',
                        noComercializableDesde: a.nocomercializabledesde ? a.nocomercializabledesde.split('T')[0] : '',
                        imprimeDespacho: a.imprimedespacho || false,
                        observaciones: a.observaciones || '',
                        imageUrl: a.imageurl || '',
                        markup: a.markup ?? 0,
                        last_buy_cost: a.last_buy_cost || 0,
                        isInternal: a.is_internal || false,
                        isEcommerce: a.is_ecommerce || false,
                        costBase: a.cost_base || 'Reposicion',
                        landed_multiplier: a.landed_cost_coefficient || 1.0,
                        is_manual_price: a.is_manual_price || false,
                        defaultWarehouseId: a.default_warehouse_id || '',
                        type: a.type || 'PT'
                    });

                    if (a.variants) {
                        const newMatrix: Record<string, Record<string, any>> = {};
                        a.variants.forEach((v: any) => {
                            if (!newMatrix[v.colorid]) newMatrix[v.colorid] = {};
                            newMatrix[v.colorid][v.sizecode] = {
                                stock: (v.stockquantity || 0).toString(),
                                cost: v.production_cost || v.costo_reposicion || v.last_real_cost || 0,
                                costo_reposicion: v.costo_reposicion || 0,
                                costo_promedio: v.costo_promedio || 0,
                                costo_ultima_compra: v.costo_ultima_compra || v.last_real_cost || 0,
                                last_buy_cost: v.costo_ultima_compra || 0,
                                manual_price: v.manual_price || 0,
                                sizeId: v.sizeid
                            };
                        });
                        setMatrix(newMatrix);
                    }

                    // Fetch stock by warehouse for this article
                    if (a.variants && a.variants.length > 0) {
                        try {
                            const stockPromises = a.variants.map((v: any) => 
                                api.get(`/inventory/item-locations?itemType=VARIANT&itemId=${v.id}`).catch(() => ({ data: [] }))
                            );
                            const stockResults = await Promise.all(stockPromises);
                            const allStock: any[] = [];
                            stockResults.forEach((res, idx) => {
                                const variant = a.variants[idx];
                                // The endpoint returns { items: [...], summary: {...} }
                                const items = res.data?.items || res.data?.data || [];
                                if (Array.isArray(items)) {
                                    items
                                        .filter((wh: any) => Number(wh.stock_quantity) > 0)
                                        .forEach((wh: any) => {
                                            allStock.push({
                                                variantId: variant.id,
                                                colorName: variant.color_name,
                                                colorCode: variant.color_code,
                                                sizeCode: variant.size_code,
                                                warehouseName: wh.warehouse_name,
                                                warehouseId: wh.warehouse_id,
                                                warehouseType: wh.warehouse_type,
                                                quantity: wh.stock_quantity,
                                                hasStock: wh.has_stock
                                            });
                                        });
                                }
                            });
                            setStockByWarehouse(allStock);
                        } catch (e) {
                            console.error('Error fetching stock by warehouse:', e);
                        }
                    }
                } else {
                    // Defaults for new article
                    if (curvas.data.length > 0) setFormData(prev => ({ ...prev, idCurva: curvas.data[0].id }));
                    if (paletas.data.length > 0) setFormData(prev => ({ ...prev, idPaleta: paletas.data[0].id }));
                }
            } catch (error) {
                console.error('Error masters:', error);
            }
        };
        fetchMasterData();
    }, [id]);

    // Derived matrix info
    const selectedCurva = dbCurvas.find(c => c.id === Number(formData.idCurva));
    const selectedPaleta = dbPaletas.find(p => p.id === Number(formData.idPaleta));
    
    let SIZES = selectedCurva?.talles || [];
    let COLORS = selectedPaleta?.colores || [];

    // Auto-inject UNICO/UNICO for Unico and Servicio behaviors
    if (formData.comportamiento === 'Unico' || formData.comportamiento === 'Servicio') {
        const unicoPaleta = dbPaletas.find(p => p.nombre === 'ÚNICO');
        const unicoCurva = dbCurvas.find(c => c.nombre === 'ÚNICO');
        COLORS = unicoPaleta?.colores || [{ id: 99999, name: 'ÚNICO', code: 'UNICO', hexValue: '#ffffff' }];
        SIZES = unicoCurva?.talles || [{ id: 99999, code: 'UNICO' }];
    }

    const syncWithPurchases = async () => {
        if (!id) return;
        try {
            const res = await api.get(`/articles/${id}/latest-purchase-info`);
            if (res.data.found) {
                setFormData(prev => ({
                    ...prev,
                    last_buy_cost: res.data.unitPrice,
                    markup: res.data.markup || prev.markup
                }));
                // Also update variants in matrix if they have 0 cost
                const updatedMatrix = { ...matrix };
                Object.keys(updatedMatrix).forEach(colorId => {
                    Object.keys(updatedMatrix[colorId]).forEach(sizeCode => {
                        if (Number(updatedMatrix[colorId][sizeCode].cost) === 0) {
                            updatedMatrix[colorId][sizeCode].cost = res.data.unitPrice;
                        }
                        if (Number(updatedMatrix[colorId][sizeCode].costo_ultima_compra) === 0) {
                            updatedMatrix[colorId][sizeCode].costo_ultima_compra = res.data.unitPrice;
                        }
                    });
                });
                setMatrix(updatedMatrix);
                alert(`Sincronizado con ${res.data.docNumber} (${new Date(res.data.docDate).toLocaleDateString()}): $${res.data.unitPrice}`);
            } else {
                alert('No se encontraron órdenes de compra o facturas recientes para este artículo.');
            }
        } catch (e) {
            console.error(e);
            alert('Error al sincronizar con compras.');
        }
    };

    
    const handleDelete = async () => {
        if (deleteConfirmText !== formData.sku) {
            alert('El código no coincide. Ingrese el SKU exacto para confirmar.');
            return;
        }
        setIsDeleting(true);
        try {
            await api.delete(`/articles/${id}`);
            alert('Artículo eliminado exitosamente.');
            navigate('/articles');
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al eliminar el artículo.');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleSave = async () => {
        if (!formData.name || !formData.sku) {
            alert('Por favor complete Nombre y SKU del artículo');
            return;
        }
        try {
            const variants: any[] = [];
            
            // Generate variants array based on selected matrices
            if (formData.comportamiento === 'Matrical') {
                COLORS.forEach((color: any) => {
                    SIZES.forEach((size: any) => {
                        const data = matrix[color.id]?.[size.code] || {};
                        const qtyStr = typeof data === 'object' ? data.stock : data;
                        const manualPriceStr = typeof data === 'object' ? data.manual_price : 0;
                        const qty = parseInt(qtyStr || '0');
                        
                        // We push all variants for Matrical to ensure db gets all manual prices
                        // Even if qty is 0 or NaN, we still want to save the price variant
                        if (color.id !== 99999 && size.id !== 99999) {
                            variants.push({ 
                                colorId: color.id, 
                                sizeId: size.id, 
                                stock: isNaN(qty) ? 0 : qty, 
                                manual_price: Number(manualPriceStr || 0) 
                            });
                        }
                    });
                });
            } else {
                // Unico or Servicio
                const colorId = COLORS[0]?.id;
                const sizeId = SIZES[0]?.id;
                const data = matrix[colorId]?.[SIZES[0]?.code] || {};
                const manualPriceStr = typeof data === 'object' ? data.manual_price : 0;
                
                if (colorId && sizeId && colorId !== 99999 && sizeId !== 99999) {
                    variants.push({
                        colorId: colorId,
                        sizeId: sizeId,
                        stock: 0, // Unico / Servicio handle stock implicitly or skip it
                        manual_price: Number(manualPriceStr || 0)
                    });
                }
            }

            const payload = { ...formData, variants };
            const response = id ? await api.put(`/articles/${id}`, payload) : await api.post('/articles', payload);

            if (response.data) {
                navigate('/articles');
            }
        } catch (error: any) {
            console.error('Save error:', error);
            const msg = error.response?.data?.details || error.response?.data?.error || 'Error al guardar artículo.';
            alert(`Error: ${msg}`);
        }
    };

    const renderField = (label: string, name: string, type: 'text' | 'number' | 'select' | 'checkbox' | 'date' | 'textarea' = 'text', options: any[] = [], disabled: boolean = false) => {
        const commonClasses = `w-full p-2 border rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm ${disabled ? 'bg-gray-50 text-gray-400 cursor-not-allowed' : ''}`;

        if (type === 'checkbox') {
            return (
                <div className="flex items-center gap-2 p-2">
                    <input
                        type="checkbox"
                        checked={!!(formData as any)[name]}
                        onChange={e => setFormData({ ...formData, [name]: e.target.checked })}
                        className="w-4 h-4 text-blue-600 rounded"
                    />
                    <label className="text-sm text-gray-600 font-medium">{label}</label>
                </div>
            );
        }

        return (
            <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter ml-1">{label}</label>
                {type === 'select' ? (
                    <select
                        value={(formData as any)[name]}
                        onChange={e => setFormData({ ...formData, [name]: e.target.value })}
                        className={commonClasses}
                        disabled={disabled}
                    >
                        <option value="">Seleccione...</option>
                        {options.map(opt => (
                            <option key={opt.id || opt.ID} value={opt.id || opt.ID}>{opt.nombre || opt.Name || opt.name}</option>
                        ))}
                    </select>
                ) : type === 'textarea' ? (
                    <textarea
                        value={(formData as any)[name]}
                        onChange={e => setFormData({ ...formData, [name]: e.target.value })}
                        className={`${commonClasses} h-20 resize-none`}
                        disabled={disabled}
                    />
                ) : (
                    <input
                        type={type}
                        value={(formData as any)[name]}
                        onChange={e => setFormData({ ...formData, [name]: e.target.value })}
                        className={commonClasses}
                        disabled={disabled}
                    />
                )}
            </div>
        );
    };

    const TabButton = ({ id, label, icon: Icon }: any) => (
        <button
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-2 px-5 py-3 font-bold transition-all border-b-2 text-sm ${activeTab === id ? 'border-blue-600 text-blue-600 bg-blue-50/50' : 'border-transparent text-gray-400 hover:text-gray-600'
                }`}
        >
            <Icon size={16} />
            {label}
        </button>
    );

    return (
        <>
            <div className="p-3 md:p-6 min-h-screen w-full" style={{ background: 'var(--bg-main)' }}>
                <div className="max-w-[1600px] w-full mx-auto">
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                    <div className="flex items-center gap-3">
                        <button onClick={() => navigate('/articles')} className="p-3 rounded-full transition shadow-sm border flex items-center justify-center" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}><ArrowLeft size={18} /></button>
                        <div>
                            <h1 className="text-base md:text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>{id ? 'Editar Artículo' : 'Nuevo Artículo'}</h1>
                            <p className="text-[11px] md:text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Gestión Profesional de Inventario</p>
                        </div>
                    </div>
                    <div className="flex gap-2 w-full md:w-auto">
                        {id && (
                            <button
                                onClick={() => setShowDeleteModal(true)}
                                className="flex items-center justify-center gap-3 text-red-600 bg-red-50 hover:bg-red-100 px-4 py-3 rounded-xl font-bold transition-all active:scale-95 text-xs tracking-widest border border-red-100"
                            >
                                <Trash2 size={16} />
                            </button>
                        )}
                        <button
                            onClick={handleSave}
                            className="flex items-center justify-center gap-3 text-white px-5 py-3 rounded-xl font-bold shadow-lg flex-1 md:flex-none transition-all active:scale-95 text-xs tracking-widest"
                            style={{ background: 'var(--brand-primary)', boxShadow: 'var(--shadow-md)' }}
                        >
                            <Save size={16} />
                            GUARDAR CAMBIOS
                        </button>
                    </div>
                </div>

                {/* Tabs Navigation */}
                <div className="flex overflow-x-auto whitespace-nowrap rounded-t-xl border-b shadow-sm scrollbar-hide" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
<TabButton id="general" label="GENERAL" icon={Package} />
                    <TabButton id="tipificacion" label="TIPIFICACIÓN" icon={Tag} />
                    <TabButton id="fiscal" label="FISCAL / OTROS" icon={FileText} />
                    <TabButton id="stock" label="STOCK MATRÍZ" icon={CheckCircle2} />
                    <TabButton id="costos" label="PRECIOS" icon={TrendingUp} />
                    <TabButton id="labels" label="ETIQUETAS" icon={Printer} />
                </div>

                <div className="p-4 md:p-5 rounded-b-xl shadow-xl min-h-[500px]" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                    {activeTab === 'general' && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {renderField('NOMBRE DEL ARTÍCULO', 'name', 'text', [], !!id)}
                                {renderField('CÓDIGO / SKU PADRE', 'sku', 'text', [], !!id)}
                                {renderField('DESCRIPCIÓN LARGA', 'description')}
                                
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="flex flex-col gap-1">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Abastecimiento</label>
                                            <div className="flex bg-slate-100 p-1 rounded-xl">
                                                <button 
                                                    type="button" 
                                                    onClick={() => {
                                                        const internalProv = dbProviders.find(p => p.name === 'PRODUCCIÓN PROPIA');
                                                        setFormData({ ...formData, isInternal: true, providerId: internalProv?.id || (formData as any).providerId });
                                                    }}
                                                    className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${formData.isInternal ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                                                >
                                                    PROPIO
                                                </button>
                                                <button 
                                                    type="button" 
                                                    onClick={() => setFormData({ ...formData, isInternal: false })}
                                                    className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${!formData.isInternal ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                                                >
                                                    EXTERNO
                                                </button>
                                            </div>
                                        </div>
                                        {renderField('PROVEEDOR', 'providerId', 'select', dbProviders, formData.isInternal)}
                                    </div>
                                </div>

                                {renderField('TEMPORADA', 'temporadaId', 'select', dbTaxonomies.Season || [])}
                                {renderField('AÑO', 'anio', 'number')}
                                {renderField('PESO (Kg)', 'weight_kg', 'number')}
                                {renderField('VOLUMEN (m³)', 'volume_m3', 'number')}
                                {renderField('UNIDAD DE MEDIDA', 'unidadMedidaId', 'select', dbTaxonomies.Unit || [], !!id)}
                                
                                {renderField('COMPORTAMIENTO', 'comportamiento', 'select', [
                                    { id: 'Matrical', nombre: 'Matrical (Talle/Color)' },
                                    { id: 'Unico', nombre: 'Único (Unitario)' },
                                    { id: 'Servicio', nombre: 'Servicio (Sin Stock)' }
                                ], !!id)}
                                {renderField('RESTRINGIR DEVOLUCIÓN', 'restringirDevolucion', 'checkbox')}
                                {renderField('MOSTRAR EN E-COMMERCE', 'isEcommerce', 'checkbox')}
                                {renderField('TRAZABLE (SERIAL TRACKING)', 'trazable', 'checkbox')}
                            </div>
                            <div className="md:col-span-1 space-y-4">
                                <div className="p-4 md:p-5 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center" style={{ background: 'var(--bg-main)', borderColor: 'var(--border-color)' }}>
                                    {formData.imageUrl ? (
                                        <img src={formData.imageUrl} className="w-full h-40 md:h-48 object-contain rounded-xl mb-4" alt="Preview" />
                                    ) : (
                                        <div className="w-full h-40 md:h-48 flex flex-col items-center justify-center rounded-xl mb-4 opacity-50" style={{ background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}>
                                            <ImageIcon size={32} strokeWidth={1} />
                                            <span className="text-xs mt-2 italic">Sin Imagen</span>
                                        </div>
                                    )}
                                    {renderField('URL DE IMAGEN (Opcional)', 'imageUrl')}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'tipificacion' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 animate-in fade-in slide-in-from-left-2 duration-300">
                            {renderField('MARCA', 'brandId', 'select', dbTaxonomies.Brand || [])}
                            {renderField('FAMILIA', 'familyId', 'select', dbTaxonomies.Family || [])}
                            {renderField('SUB-FAMILIA', 'subFamilyId', 'select', dbTaxonomies.SubFamily || [])}
                            <div className="col-span-3 border-t my-2"></div>
                            {renderField('MATERIAL', 'materialId', 'select', dbTaxonomies.Material || [])}
                            {renderField('LÍNEA', 'lineaId', 'select', dbTaxonomies.Line || [])}
                            {renderField('GRUPO', 'grupoId', 'select', dbTaxonomies.Group || [])}
                            {renderField('CATEGORÍA', 'categoryId', 'select', dbTaxonomies.Category || [])}
                            {renderField('CLASIFICACIÓN', 'clasificacionId', 'select', dbTaxonomies.Classification || [])}
                            {renderField('TIPO', 'tipoId', 'select', dbTaxonomies.Type || [])}
                        </div>
                    )}

                    {activeTab === 'fiscal' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 animate-in fade-in slide-in-from-right-2 duration-300">
                            <div className="space-y-4 p-4 rounded-xl border" style={{ borderColor: 'var(--border-color)', background: 'var(--bg-main)' }}>
                                <h3 className="text-xs font-bold uppercase border-b pb-2" style={{ color: 'var(--brand-primary)', borderColor: 'var(--border-color)' }}>Datos Fiscales</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {renderField('IVA VENTAS %', 'ivaVentasId', 'select', dbTaxonomies.IVA || [])}
                                    {renderField('IVA COMPRAS %', 'ivaComprasId', 'select', dbTaxonomies.IVA || [])}
                                </div>
                                {renderField('IMPUESTO INTERNO %', 'impuestoInterno', 'number')}
                                {renderField('CÓD. NOMENCLADOR ARBA', 'codigoARBA')}
                                {renderField('IMPRIME DESPACHO', 'imprimeDespacho', 'checkbox')}
                            </div>
                            <div className="space-y-4 p-4 rounded-xl border" style={{ borderColor: 'var(--border-color)' }}>
                                <h3 className="text-xs font-bold uppercase border-b pb-2" style={{ color: 'var(--brand-primary)', borderColor: 'var(--border-color)' }}>Disponibilidad y Notas</h3>
                                {renderField('NO COMERCIALIZABLE DESDE', 'noComercializableDesde', 'date')}
                                {renderField('OBSERVACIONES GENERALES', 'observaciones', 'textarea')}
                            </div>
                        </div>
                    )}

                    {activeTab === 'stock' && (
                        <div className="space-y-5 animate-in fade-in slide-in-from-top-2 duration-300">
                            {formData.comportamiento === 'Matrical' ? (
                                <>
                                    <div className="p-4 md:p-5 rounded-xl border grid grid-cols-1 sm:grid-cols-2 gap-4" style={{ background: 'var(--accent-glow)', borderColor: 'var(--border-color)' }}>
                                        {renderField('CURVA DE TALLES', 'idCurva', 'select', dbCurvas, !!id)}
                                        {renderField('PALETA DE COLORES', 'idPaleta', 'select', dbPaletas, !!id)}
                                    </div>

                                    <div className="overflow-x-auto rounded-xl border shadow-sm" style={{ borderColor: 'var(--border-color)' }}>
                                        <table className="w-full border-collapse">
                                            <thead className="border-b" style={{ background: 'var(--bg-main)', borderColor: 'var(--border-color)' }}>
                                                <tr>
                                                    <th className="p-4 text-left text-[10px] font-bold uppercase w-48" style={{ color: 'var(--text-secondary)' }}>Color \ Talle</th>
                                                    {SIZES.map((s: any) => (
                                                        <th key={s.id} className="p-4 text-center text-[10px] font-bold uppercase w-20 font-mono" style={{ color: 'var(--brand-primary)', background: 'var(--accent-glow)' }}>{s.code}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {COLORS.map((color: any) => (
                                                    <tr key={color.id} className="border-b last:border-0 hover:opacity-80 transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                                                        <td className="p-4 font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                                                            <span className="w-5 h-5 rounded-full border shadow-sm" style={{ backgroundColor: color.hexValue || color.code }}></span>
                                                            <div className="flex flex-col">
                                                                <span className="text-xs">{color.name}</span>
                                                                <span className="text-[9px] font-mono tracking-tighter uppercase" style={{ color: 'var(--text-secondary)' }}>{color.code}</span>
                                                            </div>
                                                        </td>
                                                        {SIZES.map((size: any, idx: number) => (
                                                            <td key={size.id} className="p-0 border-l group" style={{ borderColor: 'var(--border-color)' }}>
                                                                <input
                                                                    ref={el => { inputRefs.current[`${color.id}-${size.code}`] = el }}
                                                                    className="w-full h-full py-5 md:py-6 text-center bg-transparent outline-none font-mono text-xs md:text-sm transition-all caret-transparent disabled:opacity-50 disabled:cursor-not-allowed"
                                                                    style={{ color: 'var(--text-primary)' }}
                                                                    type="number"
                                                                    min="0"
                                                                    disabled={!!id}
                                                                    placeholder="0"
                                                                    value={matrix[color.id]?.[size.code]?.stock || matrix[color.id]?.[size.code] || ''}
                                                                    onChange={(e) => {
                                                                        const val = e.target.value;
                                                                        const existing = matrix[color.id]?.[size.code] || {};
                                                                        const isObj = typeof existing === 'object' ? existing : { stock: existing }; // Ensure it's an object
                                                                        setMatrix(prev => ({
                                                                            ...prev,
                                                                            [color.id]: { 
                                                                                ...(prev[color.id] || {}), 
                                                                                [size.code]: { ...isObj, stock: val } 
                                                                            }
                                                                        }));
                                                                    }}
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter' || e.key === 'ArrowRight') {
                                                                            e.preventDefault();
                                                                            const nextSize = idx + 1;
                                                                            if (nextSize < SIZES.length) inputRefs.current[`${color.id}-${SIZES[nextSize].code}`]?.focus();
                                                                            else {
                                                                                const nci = COLORS.findIndex((c: any) => c.id === color.id) + 1;
                                                                                if (nci < COLORS.length) inputRefs.current[`${COLORS[nci].id}-${SIZES[0].code}`]?.focus();
                                                                            }
                                                                        }
                                                                        // Add other arrow keys if needed
                                                                    }}
                                                                />
                                                            </td>
                                                        ))}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            ) : (
                                <div className="h-64 flex flex-col items-center justify-center text-slate-400 gap-4 border-2 border-dashed rounded-xl">
                                    <AlertCircle size={32} strokeWidth={1} />
                                    <p className="font-medium italic">Este comportamiento ({formData.comportamiento}) no utiliza grilla de talles.</p>
                                </div>
                            )}

                            {id && stockByWarehouse.length > 0 && (
                                <div className="p-4 md:p-5 rounded-xl border bg-blue-50/50 border-blue-200">
                                    <div className="flex items-center gap-2 mb-4">
                                        <MapPin size={18} className="text-blue-600" />
                                        <h3 className="font-bold text-xs uppercase tracking-wide text-blue-800">UBICACIÓN EN DEPÓSITOS</h3>
                                    </div>
                                    <p className="text-xs text-blue-600 mb-4">
                                        Detalle de dónde se encuentra físicamente cada variante del artículo.
                                    </p>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead>
                                                <tr className="border-b border-blue-200">
                                                    <th className="text-left py-2 px-3 text-[10px] font-bold uppercase text-blue-700">Variante</th>
                                                    <th className="text-left py-2 px-3 text-[10px] font-bold uppercase text-blue-700">Depósito</th>
                                                    <th className="text-right py-2 px-3 text-[10px] font-bold uppercase text-blue-700">Stock</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {stockByWarehouse
                                                    .sort((a, b) => {
                                                        // Group by variant, then by warehouse
                                                        if (a.variantId !== b.variantId) return a.variantId - b.variantId;
                                                        return a.warehouseName.localeCompare(b.warehouseName);
                                                    })
                                                    .map((item, idx) => (
                                                        <tr key={idx} className="border-b border-blue-100 last:border-0 hover:bg-blue-100/50 transition-colors">
                                                            <td className="py-2 px-3">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-xs font-bold text-slate-700">
                                                                        {item.colorName} ({item.colorCode})
                                                                    </span>
                                                                    <span className="text-[10px] font-mono text-slate-400">
                                                                        / {item.sizeCode}
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td className="py-2 px-3">
                                                                <div className="flex items-center gap-2">
                                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                                        item.warehouseType === 'PT' ? 'bg-indigo-100 text-indigo-700' :
                                                                        item.warehouseType === 'MP' ? 'bg-amber-100 text-amber-700' :
                                                                        item.warehouseType === 'SE' ? 'bg-purple-100 text-purple-700' :
                                                                        'bg-slate-100 text-slate-600'
                                                                    }`}>
                                                                        {item.warehouseType}
                                                                    </span>
                                                                    <span className="text-xs font-bold text-slate-700">
                                                                        {item.warehouseId ? `#${item.warehouseId} ${item.warehouseName}` : item.warehouseName}
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td className="py-2 px-3 text-right">
                                                                <span className={`text-sm font-bold font-mono ${
                                                                    Number(item.quantity) > 0 ? 'text-emerald-600' : 'text-slate-400'
                                                                }`}>
                                                                    {Number(item.quantity).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            <div className="p-4 md:p-5 rounded-xl border bg-emerald-50 border-emerald-200">
                                <div className="flex items-center gap-2 mb-4">
                                    <Package size={18} className="text-emerald-600" />
                                    <h3 className="font-bold text-xs uppercase tracking-wide text-emerald-800">DEPÓSITO DEFAULT</h3>
                                </div>
                                <p className="text-xs text-emerald-600 mb-4">
                                    El stock de este artículo se gestionará en el depósito seleccionado. Al crear remitos de recepción, el sistema usará este depósito por defecto.
                                </p>
                                <div className="mb-3">
                                    <label className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block mb-1">Tipo de Artículo</label>
                                    <div className="flex gap-2">
                                        {[
                                            { value: 'PT', label: 'Producto Terminado' },
                                            { value: 'MP', label: 'Materia Prima' },
                                            { value: 'SE', label: 'Semielaborado' },
                                            { value: 'Servicio', label: 'Servicio' }
                                        ].map(t => (
                                            <button
                                                key={t.value}
                                                type="button"
                                                onClick={() => setFormData(prev => ({ ...prev, type: t.value }))}
                                                className={`flex-1 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                                                    formData.type === t.value
                                                        ? 'bg-emerald-600 text-white shadow-md'
                                                        : 'bg-white text-emerald-600 border border-emerald-200 hover:bg-emerald-100'
                                                }`}
                                            >
                                                {t.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <select
                                    className="w-full p-3 border-2 border-emerald-200 rounded-xl font-bold text-sm bg-white focus:border-emerald-500 outline-none"
                                    value={formData.defaultWarehouseId}
                                    onChange={e => setFormData({ ...formData, defaultWarehouseId: e.target.value })}
                                >
                                    <option value="">Seleccionar depósito...</option>
                                    {[...warehouses]
                                        .sort((a, b) => {
                                            // Prioritize warehouses matching article type
                                            const aMatch = a.type === formData.type ? 0 : 1;
                                            const bMatch = b.type === formData.type ? 0 : 1;
                                            if (aMatch !== bMatch) return aMatch - bMatch;
                                            // Then by is_default
                                            if (a.is_default && !b.is_default) return -1;
                                            if (!a.is_default && b.is_default) return 1;
                                            return 0;
                                        })
                                        .map((w: any) => (
                                            <option key={w.id} value={w.id}>
                                                {w.name} {w.is_default ? '(Default)' : ''} - {w.type}
                                                {w.type === formData.type ? ' ★' : ''}
                                            </option>
                                        ))}
                                </select>
                            </div>
                        </div>
                    )}

                    {activeTab === 'costos' && (
                        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
                             <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                <div className="md:col-span-1 space-y-4">
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                        <div className="flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                                            <div className="p-2 rounded-lg" style={{ background: 'var(--accent-glow)', color: 'var(--brand-primary)' }}><TrendingUp size={18} /></div>
                                            <h3 className="font-bold text-xs md:text-sm uppercase tracking-tight">Regla de Margen (Estrategia)</h3>
                                        </div>
                                        {id && (
                                            <button 
                                                onClick={syncWithPurchases}
                                                className="text-[9px] font-bold text-white px-3 py-1.5 w-full sm:w-auto rounded-full transition flex items-center justify-center gap-1.5 shadow-md active:scale-95"
                                                style={{ background: 'var(--brand-primary)' }}
                                            >
                                                <ShoppingCart size={10} /> SINCRONIZAR
                                            </button>
                                        )}
                                    </div>
                                    <div className="p-4 md:p-5 rounded-xl border space-y-4 shadow-inner" style={{ background: 'var(--bg-main)', borderColor: 'var(--border-color)' }}>
                                        <div className="space-y-1">
                                            <label className="text-[10px] font-bold uppercase tracking-widest pl-1" style={{ color: 'var(--text-secondary)' }}>Costo de Reposición (Manual / Compra)</label>
                                            <div className="relative group">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-xs" style={{ color: 'var(--text-secondary)' }}>$</span>
                                                <input 
                                                    type="number"
                                                    value={formData.last_buy_cost}
                                                    onChange={(e) => setFormData({...formData, last_buy_cost: Number(e.target.value)})}
                                                    className="w-full pl-8 pr-4 py-3 border rounded-xl text-base md:text-lg font-bold outline-none transition shadow-sm"
                                                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)', color: 'var(--brand-primary)' }}
                                                />
                                            </div>
                                            <p className="text-[9px] text-slate-400 italic leading-tight px-1">
                                                * Valor base sincronizado. Los cambios aquí afectan el cálculo de rentabilidad en todo el sistema.
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            {renderField('MARGEN DE GANANCIA (MARKUP %)', 'markup', 'number')}
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Fijar Precios Manualmente</label>
                                            <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-xl shadow-sm">
                                                <div 
                                                    onClick={() => setFormData({ ...formData, is_manual_price: !(formData as any).is_manual_price })}
                                                    className={`w-12 h-6 rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                                                        (formData as any).is_manual_price ? 'bg-emerald-500' : 'bg-slate-300'
                                                    }`}
                                                >
                                                    <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform duration-300 ${
                                                        (formData as any).is_manual_price ? 'translate-x-6' : 'translate-x-0'
                                                    }`} />
                                                </div>
                                                <span className={`text-xs font-bold ${(formData as any).is_manual_price ? 'text-emerald-600' : 'text-slate-500'}`}>
                                                    {(formData as any).is_manual_price ? 'ACTIVADO (Ignora Costo + Margen)' : 'DESACTIVADO (Automático)'}
                                                </span>
                                            </div>
                                            <p className="text-[9px] text-slate-400 italic px-1">
                                                * Al activar esto, podrás escribir el precio de venta final directamente en la tabla de abajo.
                                            </p>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Logística / Landed (+%)</label>
                                            <div className="relative">
                                                <input 
                                                    type="number"
                                                    value={( (formData.landed_multiplier - 1) * 100).toFixed(1)}
                                                    onChange={(e) => setFormData({...formData, landed_multiplier: 1 + (Number(e.target.value) / 100)})}
                                                    className="w-full pl-8 pr-12 py-3 bg-white border border-slate-200 rounded-xl text-lg font-bold text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none transition shadow-sm"
                                                />
                                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">%</span>
                                            </div>
                                        </div>
                                        
                                        <div className="space-y-1 pt-2 border-t border-slate-200/50">
                                            {renderField('Base de Costo para Cálculo', 'costBase', 'select', [
                                                { id: 'Reposicion', name: 'Costo Reposición (Lista)' },
                                                { id: 'CPP', name: 'Costo Promedio (CPP)' },
                                                { id: 'UltimaCompra', name: 'Última Factura Compra' }
                                            ])}
                                            <p className="text-[9px] text-slate-400 italic px-1">
                                                * Define qué valor se tomará como "Costo Real" para aplicar el margen.
                                            </p>
                                        </div>

                                        <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 text-[10px] text-blue-600 font-bold flex gap-2">
                                            <Zap size={14} className="flex-shrink-0" />
                                            <span>El markup se aplicará sobre la base seleccionada para cada SKU hijo.</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="md:col-span-2 space-y-4">
                                    <h3 className="text-sm font-bold flex items-center gap-2 px-1 uppercase tracking-tight" style={{ color: 'var(--text-primary)' }}>
                                        <List size={18} style={{ color: 'var(--brand-primary)' }} /> Matriz por Variante
                                    </h3>
                                    <div className="rounded-xl border overflow-hidden shadow-sm overflow-x-auto" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                                        <table className="w-full text-left text-[11px] whitespace-nowrap">
                                            <thead className="font-bold border-b uppercase tracking-widest" style={{ background: 'var(--bg-main)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                                                <tr>
                                                    <th className="p-3 text-left">Color / Talle</th>
                                                    <th className="p-3 text-right">Costo Base Propio</th>
                                                    <th className="p-3 text-right" style={{ color: 'var(--brand-primary)' }}>Prec. Sugerido (Neto)</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                                                {COLORS.length === 0 || SIZES.length === 0 ? (
                                                    <tr><td colSpan={3} className="p-10 text-center font-bold italic font-mono" style={{ color: 'var(--text-secondary)' }}>Seleccione una Paleta y Curva válidas.</td></tr>
                                                ) : (
                                                    COLORS.map((colorObj: any) => {
                                                        return SIZES.map((sizeObj: any) => {
                                                            const colorId = String(colorObj.id);
                                                            const sizeCode = sizeObj.code;
                                                            const data = matrix[colorId]?.[sizeCode] || {};
                                                            
                                                            let baseCost = 0;
                                                            if (formData.costBase === 'Reposicion') {
                                                                baseCost = Number(data?.costo_reposicion || 0) || Number(data?.cost || 0) || Number(formData.last_buy_cost || 0);
                                                            } else if (formData.costBase === 'CPP') {
                                                                baseCost = Number(data?.costo_promedio || 0) || Number(formData.last_buy_cost || 0);
                                                            } else if (formData.costBase === 'UltimaCompra') {
                                                                baseCost = Number(data?.costo_ultima_compra || 0) || Number(formData.last_buy_cost || 0);
                                                            }
                                                            const cost = baseCost * (formData.landed_multiplier || 1);
                                                            const listPrice = cost * (1 + (formData.markup / 100));
                                                            
                                                            const isManual = !!(formData as any).is_manual_price;

                                                            return (
                                                                <tr key={`${colorId}-${sizeCode}`} className="hover:bg-slate-50/50 transition-colors">
                                                                    <td className="p-3 flex items-center gap-2 border-r border-slate-50 font-mono">
                                                                        <span className="w-2.5 h-2.5 rounded-full border shadow-sm" style={{ backgroundColor: colorObj?.hexValue || colorObj?.code || '#eee' }}></span>
                                                                        <span className="font-bold text-slate-600 uppercase">{colorObj?.name || (sizeCode === 'UNICO' ? 'ÚNICO' : 'S/Col')}</span>
                                                                        <span className="text-[9px] text-slate-300">/ {sizeCode}</span>
                                                                    </td>
                                                                    <td className="p-3 text-right font-mono text-slate-400 font-bold tracking-tighter">
                                                                        {cost > 0 ? fmtCost(cost) : '$0,00'}
                                                                    </td>
                                                                    <td className={`p-3 text-right font-bold ${isManual ? 'bg-amber-50' : 'bg-blue-50/10 text-blue-600'} text-[13px]`}>
                                                                        {isManual ? (
                                                                            <div className="flex items-center justify-end gap-1">
                                                                                <span className="text-amber-600 font-bold">$</span>
                                                                                <input 
                                                                                    type="number"
                                                                                    className="w-24 text-right bg-white border border-amber-200 outline-none text-amber-700 placeholder-amber-200 font-mono rounded-lg px-2 py-1 shadow-inner focus:ring-2 focus:ring-amber-400"
                                                                                    placeholder={listPrice.toFixed(2)}
                                                                                    value={data?.manual_price || ''}
                                                                                    onChange={(e) => {
                                                                                        const val = e.target.value;
                                                                                        setMatrix(prev => ({
                                                                                            ...prev,
                                                                                            [colorId]: {
                                                                                                ...(prev[colorId] || {}),
                                                                                                [sizeCode]: { ...(prev[colorId]?.[sizeCode] || {}), manual_price: val }
                                                                                            }
                                                                                        }));
                                                                                    }}
                                                                                />
                                                                            </div>
                                                                        ) : (
                                                                            fmtCost(listPrice)
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        });
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                    <p className="text-[9px] text-slate-400 italic px-2">
                                        * Los precios de lista se calculan automáticamente: (Base Seleccionada) x (1 + Markup del padre).
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'labels' && (
                        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <div className="text-center py-12">
                                <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-6">
                                    <Printer className="w-10 h-10 text-indigo-600" />
                                </div>
                                <h3 className="text-xl font-bold text-slate-800 mb-2">Herramientas de Etiquetas</h3>
                                <p className="text-slate-500 mb-8 max-w-md mx-auto">
                                    Genere etiquetas con código de barras y QR para este artículo. 
                                    Seleccione la cantidad y plantilla deseada.
                                </p>
                                {id ? (
                                    <button
                                        onClick={() => setShowLabelsModal(true)}
                                        className="px-5 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-bold transition-all shadow-lg shadow-indigo-200 active:scale-95 inline-flex items-center gap-2"
                                    >
                                        <Printer size={16} />
                                        Generar Etiquetas
                                    </button>
                                ) : (
                                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 inline-block">
                                        <p className="text-amber-700 font-semibold text-sm">
                                            Guarde el artículo primero para poder generar etiquetas
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>

        <LabelsModal
            isOpen={showLabelsModal}
            onClose={() => setShowLabelsModal(false)}
            source="article"
            sourceId={id ? parseInt(id) : undefined}
            companyName={empresaInfo?.name || 'TalleColor'}
            companyLogoUrl={empresaInfo?.logo_url}
            articleData={id ? { id: parseInt(id), name: formData.name, sku: formData.sku, barcode: formData.sku } : undefined}
        />

            {showDeleteModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl p-5 max-w-md w-full shadow-2xl border border-slate-100">
                        <div className="flex flex-col items-center text-center gap-4">
                            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-2">
                                <Trash2 size={32} />
                            </div>
                            <h3 className="text-xl font-bold text-slate-800 tracking-tight">¿Eliminar Artículo Permanentemente?</h3>
                            <p className="text-sm font-medium text-slate-500 mb-2">
                                Está a punto de eliminar el artículo <b className="text-slate-800">{formData.name}</b> y todas sus variantes de talle/color. Esta acción no se puede deshacer y liberará cualquier stock asignado.
                            </p>
                            
                            <div className="w-full space-y-2 text-left bg-slate-50 p-4 rounded-xl border border-slate-100">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Escriba el SKU <span className="text-slate-800 select-all">{formData.sku}</span> para confirmar</label>
                                <input 
                                    type="text" 
                                    value={deleteConfirmText}
                                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                                    className="w-full p-4 bg-white border-2 border-red-100 rounded-xl focus:border-red-500 outline-none font-bold text-slate-800 transition-all text-center"
                                    placeholder={formData.sku}
                                />
                            </div>

                            <div className="flex gap-3 w-full mt-4">
                                <button 
                                    onClick={() => { setShowDeleteModal(false); setDeleteConfirmText(''); }}
                                    className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold text-[11px] uppercase tracking-widest transition-all"
                                >
                                    Cancelar
                                </button>
                                <button 
                                    onClick={handleDelete}
                                    disabled={deleteConfirmText !== formData.sku || isDeleting}
                                    className="flex-1 py-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-[11px] uppercase tracking-widest transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-red-200"
                                >
                                    {isDeleting ? 'ELIMINANDO...' : 'ELIMINAR'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

        </>
    );
};

export default ArticleEntry;

