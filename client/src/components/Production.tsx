import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { api, extractRows } from '../services/api';
import {
    Plus, Trash2, Edit2, Check, X, Search,
    Package, BookOpen, Factory, AlertTriangle, ArrowRight, Save, Zap,
    ChevronLeft, ChevronRight, ChevronDown, Layers, Users, Briefcase, Activity,
    Book, List, Filter, Download, Info,     CheckCircle2, Building2, Building, Truck, Eye, LayoutGrid, FileText,
    ClipboardList, DollarSign, Tag, Send, Printer, Network
} from 'lucide-react';
import LabelsModal from './Labels';
import ThermalLabelModal from './ThermalLabelModal';
import StorageLocationModal from './Logistics/StorageLocationModal';

interface Input {
    id: number;
    name: string;
    unit: string;
    stockquantity: string | number;
    minstock: string | number;
    cost: string | number;
    notes: string;
    type?: string;
    allow_negative_stock?: boolean;
    sku?: string;
    warehouse_id?: number;
    warehouse_name?: string;
    warehouse_type?: string;
    conversion_cost?: number;
    stock_reserved?: string | number;
    stock_available?: string | number;
    provider_id?: number | null;
    provider_name?: string;
}

interface RecipeItem {
    id?: number;
    inputid?: number | null;
    input_name?: string;
    input_sku?: string;
    unit?: string;
    cost?: number;
    child_recipeid?: number | null;
    child_recipe_name?: string;
    child_batch?: number;
    child_product_name?: string;
    child_product_sku?: string;
    input_type?: string;
    quantity: number | string;
    input_cost?: number;
};

interface RecipeLabor {
    id?: number;
    labor_id: number;
    labor_name?: string;
    labor_type?: 'Interno' | 'Externo';
    labor_unit_cost?: number;
    labor_cost_type?: 'hour' | 'unit';
    labor_unit?: string;
    sector_name?: string;
    quantity: number;
    notes?: string;
}

interface Recipe {
    id?: number;
    name: string;
    variantid?: number | null;
    recipe_type?: 'PT' | 'SE'; // UI Helper
    product_name?: string;
    color_name?: string;
    size_code?: string;
    qty_produced: number | string;
    cost_per_unit?: number | string;
    notes: string;
    items?: RecipeItem[];
    labor?: RecipeLabor[];
    labor_cost?: number;
    // Para SE
    input_id?: number;
    input_name?: string;
    input_sku?: string;
    input_type?: string;
    product_sku?: string;
}

interface ProductionOrderItem {
    id: number;
    recipeid: number;
    recipe_name: string;
    product_name: string;
    product_sku: string;
    qty_requested: number;
    qty_produced: number | null;
    qty_rejected?: number;
    cost_estimated: number;
    cost_real: number | null;
}

interface ProductionOrder {
    id: number;
    recipeid?: number; // legacy
    recipe_name?: string; // legacy
    product_name?: string; // legacy
    product_sku?: string; // legacy
    qty_requested?: number; // legacy
    qty_produced?: number | null; // legacy
    qty_rejected?: number;
    cost_estimated: number;
    cost_real: number | null;
    status: 'Planificada' | 'Reservada' | 'En Proceso' | 'Completada' | 'Cancelada';
    createdat: string;
    reservation_count?: number;
    sub_orders_count?: number;
    pending_sub_orders?: number;
    parent_order_id?: number | null;
    items?: ProductionOrderItem[];
}

const fmtCost = (n: any) => `$${Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtQty = (n: any, decimals = 2) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: decimals });

const parseLocalFloat = (val: string | number): number => {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    return Number(val.replace(/\./g, '').replace(',', '.')) || 0;
};

const formatCode = (prefix: string, value: string): string => {
    const baseCode = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const padded = baseCode.padEnd(8, 'X');
    return prefix + padded;
};

const Pagination = ({ pagination, onPageChange }: any) => {
    return (
        <div className="p-8 bg-slate-50/50 border-t border-slate-100 flex justify-between items-center shrink-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em]">
                Mostrando {Math.min(pagination.limit, (pagination.total || 0))} de {(pagination.total || 0)} registros activos
            </div>
            <div className="flex items-center gap-3">
                <button 
                    disabled={pagination.page === 1}
                    onClick={() => onPageChange(pagination.page - 1)}
                    className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20 translate-z-0"
                >
                    <ChevronLeft size={20} />
                </button>
                <div className="bg-white border border-slate-200 px-6 py-2.5 rounded-[1.25rem] shadow-inner text-xs font-bold text-slate-700 ring-2 ring-slate-100 ring-offset-2">
                    {pagination.page} / {pagination.totalPages || 1}
                </div>
                <button 
                    disabled={pagination.page === pagination.totalPages}
                    onClick={() => onPageChange(pagination.page + 1)}
                    className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20 translate-z-0"
                >
                    <ChevronRight size={20} />
                </button>
            </div>
        </div>
    );
};

const TreeNode = ({ node }: { node: any }) => {
    const isRoot = node.type === 'PT';
    const isSE = node.type === 'SE';
    const isBottleneck = node.is_bottleneck && !isRoot;
    
    const stock = Number(node.stock_available || 0);
    const reqPerUnit = Number(node.req_per_unit || 0);
    const maxUnitsFromStock = reqPerUnit > 0 ? Math.floor(stock / reqPerUnit) : 999999;
    const utilization = reqPerUnit > 0 && stock > 0 ? Math.min(100, (stock / reqPerUnit) * 10) : 0;
    const isLowStock = maxUnitsFromStock < 10 && !isRoot;
    const leftover = node.leftover === null || node.leftover === undefined ? null : Number(node.leftover);

    return (
        <div className="flex flex-col relative group">
            <div className={`relative z-10 transition-all duration-300 group-hover:scale-[1.02] ${
                isRoot ? 'mt-2' : 'mt-1.5'
            }`}>
                <div className={`rounded-2xl overflow-hidden border-2 transition-all duration-300 ${
                    isBottleneck ? 'border-rose-400 shadow-lg shadow-rose-200/35 ring-1 ring-rose-400/20' :
                    isRoot ? 'border-indigo-400 shadow-lg shadow-indigo-200/30 ring-1 ring-indigo-400/15' :
                    isLowStock ? 'border-amber-400 shadow-md shadow-amber-200/20 ring-1 ring-amber-400/15' :
                    'border-slate-200 shadow-sm hover:border-slate-300 hover:shadow-md ring-1 ring-transparent hover:ring-slate-300/20'
                }`}>
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/70 to-transparent opacity-50" />
                    <div className={`h-1.5 w-full ${
                        isRoot ? 'bg-gradient-to-r from-indigo-500 to-indigo-400' :
                        isBottleneck ? 'bg-gradient-to-r from-rose-500 to-rose-400' :
                        isSE ? 'bg-gradient-to-r from-amber-500 to-amber-400' :
                        'bg-gradient-to-r from-emerald-500 to-emerald-400'
                    }`} />

                    <div className="p-3.5 bg-white">
                        <div className="flex items-start gap-3">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                                isRoot ? 'bg-indigo-100 text-indigo-600' : 
                                isBottleneck ? 'bg-rose-100 text-rose-600' :
                                isSE ? 'bg-amber-100 text-amber-600' : 
                                'bg-emerald-100 text-emerald-600'
                            }`}>
                                {isRoot ? <BookOpen size={17} /> : isSE ? <Layers size={17} /> : <Package size={17} />}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-[9px] font-bold uppercase tracking-wider ${
                                        isRoot ? 'text-indigo-500' : isBottleneck ? 'text-rose-500' : isSE ? 'text-amber-500' : 'text-emerald-500'
                                    }`}>
                                        {isRoot ? 'Prod. Terminado' : isSE ? 'Semielaborado' : 'Materia Prima'}
                                    </span>
                                    {isBottleneck && (
                                        <span className="text-[8px] font-bold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded-full uppercase tracking-widest inline-flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                            Cuello de Botella
                                        </span>
                                    )}
                                    {isLowStock && !isBottleneck && (
                                        <span className="text-[8px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full uppercase tracking-widest">
                                            Stock Bajo
                                        </span>
                                    )}
                                    {node.sku && (
                                        <span className="text-[8px] font-mono font-bold text-slate-300">{node.sku}</span>
                                    )}
                                </div>
                                <p className="text-sm font-bold text-slate-800 leading-tight mt-0.5 truncate" title={node.name}>{node.name}</p>
                                
                                {!isRoot && (
                                    <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                                        <div className="bg-white border border-slate-100 rounded-xl p-2.5 shadow-sm relative overflow-hidden">
                                            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-indigo-400/40 to-indigo-300/20" />
                                            <p className="text-[7px] font-bold text-slate-400 uppercase tracking-[0.12em]">Req./u</p>
                                            <p className="text-sm font-bold text-slate-800 font-mono mt-0.5 leading-none">{reqPerUnit.toFixed(2)} <span className="text-[9px] font-medium text-slate-400">{node.unit}</span></p>
                                        </div>
                                        <div className={`bg-white border rounded-xl p-2.5 shadow-sm relative overflow-hidden ${
                                            isLowStock ? 'border-amber-200' : 'border-slate-100'
                                        }`}>
                                            <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${
                                                isLowStock ? 'from-amber-400/60 to-amber-300/20' : 'from-indigo-400/40 to-indigo-300/20'
                                            }`} />
                                            <p className="text-[7px] font-bold text-slate-400 uppercase tracking-[0.12em]">Stock</p>
                                            <p className={`text-sm font-bold font-mono mt-0.5 leading-none ${isLowStock ? 'text-amber-600' : 'text-slate-800'}`}>
                                                {stock.toFixed(2)} <span className="text-[9px] font-medium text-slate-400">{node.unit}</span>
                                            </p>
                                        </div>
                                        <div className={`bg-white border rounded-xl p-2.5 shadow-sm relative overflow-hidden ${
                                            leftover !== null && leftover >= 0 ? 'border-emerald-200' : 'border-slate-100'
                                        }`}>
                                            <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${
                                                leftover !== null && leftover >= 0 ? 'from-emerald-400/60 to-emerald-300/20' : 'from-slate-300/40 to-slate-200/20'
                                            }`} />
                                            <p className="text-[7px] font-bold text-slate-400 uppercase tracking-[0.12em]">Sobrante</p>
                                            <p className={`text-sm font-bold font-mono mt-0.5 leading-none ${leftover !== null && leftover > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                {leftover !== null ? `${leftover.toFixed(0)}` : '—'}
                                                {leftover !== null && <span className="text-[9px] font-medium text-slate-400 ml-0.5">uds.</span>}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {!isRoot && (
                                <div className="shrink-0 flex flex-col items-center ml-1">
                                    <svg className="w-10 h-10 -rotate-90" viewBox="0 0 36 36">
                                        <circle cx="18" cy="18" r="15" fill="none" stroke="#e2e8f0" strokeWidth="3" />
                                        <circle cx="18" cy="18" r="15" fill="none" 
                                            stroke={isBottleneck ? '#f43f5e' : isLowStock ? '#f59e0b' : '#22c55e'} 
                                            strokeWidth="3" 
                                            strokeDasharray={`${Math.min(100, utilization)} 100`}
                                            strokeLinecap="round"
                                            className="transition-all duration-700"
                                        />
                                    </svg>
                                    <span className={`text-[7px] font-bold mt-0.5 uppercase tracking-wider ${
                                        isBottleneck ? 'text-rose-500' : isLowStock ? 'text-amber-500' : 'text-emerald-500'
                                    }`}>
                                        {isBottleneck ? 'Crítico' : isLowStock ? 'Bajo' : 'OK'}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {node.children && node.children.length > 0 && (
                <div className="relative mt-0 ml-[1.75rem]">
                    {/* Vertical stem */}
                    <div className="absolute left-[5px] top-2 bottom-2 w-[3px] bg-gradient-to-b from-indigo-300/70 via-indigo-300/35 to-transparent rounded-full shadow-[inset_0_1px_1px_rgba(99,102,241,0.08)]" />
                    
                    <div className="space-y-1">
                        {node.children.map((c: any, i: number) => (
                            <div key={i} className="relative pl-[1.625rem]">
                                {/* Horizontal arm */}
                                <div className="absolute left-[5px] top-[2.45rem] w-[1.375rem] h-[3px] bg-gradient-to-r from-indigo-300/70 via-indigo-300/35 to-indigo-200/10 rounded-full" />
                                {/* Joint node */}
                                <div className="absolute left-[5px] top-[2.45rem] -translate-x-1/2 -translate-y-[1.5px] w-[11px] h-[11px] rounded-full border-[2.5px] border-indigo-300 bg-white shadow-sm shadow-indigo-200/30 ring-1 ring-inset ring-indigo-300/10" />
                                <div className="pb-0.5">
                                    <TreeNode node={c} />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default function Production() {
    const location = useLocation();
    const queryParams = new URLSearchParams(location.search);
    const initialTab = (queryParams.get('tab') as any) || 'inputs';
    const initialSearch = queryParams.get('search') || '';
    const initialViewOrder = queryParams.get('viewOrder');

    const [activeTab, setActiveTab] = useState<'inputs' | 'recipes' | 'orders' | 'labor'>(initialTab);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    // Data
    const [inputs, setInputs] = useState<Input[]>([]);
    const [semielaborados, setSemielaborados] = useState<Input[]>([]); // Insumos tipo SE
    const [componentes, setComponentes] = useState<Input[]>([]); // MP + SE para componentes
    const [recipes, setRecipes] = useState<Recipe[]>([]);
    const [orders, setOrders] = useState<ProductionOrder[]>([]);
    const [variants, setVariants] = useState<any[]>([]); // Para el buscador de productos terminados
    const [units, setUnits] = useState<any[]>([]); // Para las unidades de medida
    const [warehouses, setWarehouses] = useState<any[]>([]); // Para los depósitos
    const [providers, setProviders] = useState<any[]>([]); // Para los proveedores

    // Sectores y Mano de Obra
    const [sectors, setSectors] = useState<any[]>([]);
    const [laborOperations, setLaborOperations] = useState<any[]>([]);

    // Forms Sectores
    const [isSectorModalOpen, setIsSectorModalOpen] = useState(false);
    const [sectorForm, setSectorForm] = useState<{ id?: number; name: string; code: string; description: string; active: boolean }>({ name: '', code: '', description: '', active: true });

    // Forms Mano de Obra
    const [isLaborModalOpen, setIsLaborModalOpen] = useState(false);
    const [laborForm, setLaborForm] = useState<{
        id?: number; name: string; code: string; type: 'Interno' | 'Externo';
        sector_id: number | null; provider_id: number | null; cost_type: 'hour' | 'unit';
        cost: number | string; unit: string; notes: string; active: boolean
    }>({ name: '', code: '', type: 'Interno', sector_id: null, provider_id: null, cost_type: 'hour', cost: 0, unit: 'hora', notes: '', active: true });

    // Forms
    const [isInputModalOpen, setIsInputModalOpen] = useState(false);
    const [inputForm, setInputForm] = useState<Partial<Input>>({});

    const [isRecipeModalOpen, setIsRecipeModalOpen] = useState(false);
    const [recipeForm, setRecipeForm] = useState<Partial<Recipe>>({ qty_produced: 1, items: [], labor: [], recipe_type: 'PT' });
    const [recipeSearch, setRecipeSearch] = useState('');
    const [componentSearch, setComponentSearch] = useState(''); // Buscador de componentes
    const [laborSearch, setLaborSearch] = useState(''); // Buscador de mano de obra

    const [isSimulateModalOpen, setIsSimulateModalOpen] = useState(false);
    const [simulateQty, setSimulateQty] = useState<number>(1);
    const [simulationResult, setSimulationResult] = useState<any>(null);
    const [selectedRecipeToSimulate, setSelectedRecipeToSimulate] = useState<Recipe | null>(null);

    const [isFullSimModalOpen, setIsFullSimModalOpen] = useState(false);
    const [fullSimTree, setFullSimTree] = useState<any>(null);
    const [fullSimSearch, setFullSimSearch] = useState('');
    const [fullSimSearchResults, setFullSimSearchResults] = useState<any[]>([]);
    const [selectedFullSimRecipe, setSelectedFullSimRecipe] = useState<Recipe | null>(null);

    const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
    const [orderForm, setOrderForm] = useState<{ notes?: string }>({});
    const [orderItemsToAdd, setOrderItemsToAdd] = useState<{ recipeid: number, qty_requested: number, name?: string, result_name?: string, is_child?: boolean, inputId?: number | null, sku?: string, required?: number, available?: number, unit?: string }[]>([]);
    const [tempOrderItem, setTempOrderItem] = useState({ recipeid: 0, qty_requested: 1 });

    const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
    const [completeOrderId, setCompleteOrderId] = useState<number | null>(null);
    const [qtyProducedForm, setQtyProducedForm] = useState<number | string>('');
    const [itemsToProduce, setItemsToProduce] = useState<any[]>([]);

    const [isQAModalOpen, setIsQAModalOpen] = useState(false);
    const [qaOrderId, setQaOrderId] = useState<number | null>(null);
    const [itemsToQA, setItemsToQA] = useState<any[]>([]);

    // Buscadores en tiempo real para cada pestaña
    // Pagination States
    const [inputsPagination, setInputsPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
    const [recipesPagination, setRecipesPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
    const [ordersPagination, setOrdersPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
    const [laborPagination, setLaborPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });
    const [sectorsPagination, setSectorsPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 });

    // UI State
    const [statusFilter, setStatusFilter] = useState('Todas');
    const [inputTypeFilter, setInputTypeFilter] = useState('Todas');
    const [recipeTypeFilter, setRecipeTypeFilter] = useState('Todas');
    const [inputStockFilter, setInputStockFilter] = useState('Todos');
    const [inputWarehouseFilter, setInputWarehouseFilter] = useState('Todos');
    const [providerFilter, setProviderFilter] = useState('Todos');
    const [laborTypeFilter, setLaborTypeFilter] = useState('Todos');
    const [laborSectorFilter, setLaborSectorFilter] = useState('Todos');
    const [searchInputs, setSearchInputs] = useState('');
    const [searchRecipes, setSearchRecipes] = useState('');
    const [searchOrders, setSearchOrders] = useState(initialTab === 'orders' ? initialSearch : '');
    const [searchLabor, setSearchLabor] = useState('');
    const [searchSectors, setSearchSectors] = useState('');


    // Para ver composición de receta
    const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
    const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([]);

    // Para ver composición de orden
    const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null);
    const [orderRequirements, setOrderRequirements] = useState<any[]>([]);
    const [orderLabor, setOrderLabor] = useState<any[]>([]);
    const [selectedOrderChildren, setSelectedOrderChildren] = useState<{order: ProductionOrder, reqs: any[], labor: any[]}[]>([]);
    const [loadingOrderDetails, setLoadingOrderDetails] = useState(false);

    // Modal de confirmación de eliminación
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deleteRecipeId, setDeleteRecipeId] = useState<number | null>(null);
    const [deleteRecipeName, setDeleteRecipeName] = useState('');

    const [isErrorModalOpen, setIsErrorModalOpen] = useState(false);
    const [errorModalData, setErrorModalData] = useState<{ title: string; items: any[]; message?: string }>({ title: '', items: [] });
    const [insufficientStockItems, setInsufficientStockItems] = useState<any[]>([]);
    const [lineStatus, setLineStatus] = useState<any[]>([]);

    const [isSimulatingStock, setIsSimulatingStock] = useState(false);
    const [showStockWarningInfo, setShowStockWarningInfo] = useState(false);
    const [selectedLineShortage, setSelectedLineShortage] = useState<number | null>(null);
    const [expandedLines, setExpandedLines] = useState<number[]>([]);
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
    const [expandedOrders, setExpandedOrders] = useState<number[]>([]);
    const [subOrdersCache, setSubOrdersCache] = useState<Record<number, any[]>>({});
    const [parentOrderId, setParentOrderId] = useState<number | null>(null);
    const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
    const [successModalData, setSuccessModalData] = useState<{ title: string; message: string; orderId: number | null }>({ title: '', message: '', orderId: null });
    const [showLabelsModal, setShowLabelsModal] = useState(false);
    const [showThermalLabels, setShowThermalLabels] = useState<{isOpen: boolean, items: any[]}>({isOpen: false, items: []});
    const [lastCompletedOrderId, setLastCompletedOrderId] = useState<number | null>(null);
    const [empresaInfo, setEmpresaInfo] = useState<{ name: string; logo_url: string } | null>(null);

    const [showWMSModal, setShowWMSModal] = useState(false);
    const [wmsItems, setWMSItems] = useState<any[]>([]);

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
        if (isOrderModalOpen) {
            const timer = setTimeout(() => {
                simulateStock();
            }, 500);
            return () => clearTimeout(timer);
        } else {
            setInsufficientStockItems([]);
            setLineStatus([]);
            setShowStockWarningInfo(false);
            setSelectedLineShortage(null);
        }
    }, [orderItemsToAdd, isOrderModalOpen]);

    const simulateStock = async () => {
        if (orderItemsToAdd.length === 0) {
            setInsufficientStockItems([]);
            setLineStatus([]);
            return;
        }
        setIsSimulatingStock(true);
        try {
            const res = await api.post('/production/orders/simulate', { items: orderItemsToAdd });
            setInsufficientStockItems(res.data.insufficientItems || []);
            setLineStatus(res.data.itemsStatus || []);
        } catch (e) {
            console.error('Error simulando stock:', e);
        } finally {
            setIsSimulatingStock(false);
        }
    };

    const createOrders = async () => {
        if (orderItemsToAdd.length === 0) return;
        setLoading(true);
        try {
            const payload = {
                items: orderItemsToAdd.map(it => ({
                    recipeid: it.recipeid,
                    qty_requested: it.qty_requested,
                    parent_order_id: parentOrderId,
                    is_child: it.is_child || false
                })),
                notes: orderForm.notes
            };
            const res = await api.post('/production/orders', payload);
            setIsOrderModalOpen(false);
            setOrderItemsToAdd([]);
            setParentOrderId(null);
            setSuccessModalData({
                title: '¡Plan de Producción Lanzado!',
                message: `Se han generado ${res.data.ordersCount || 'las'} órdenes de producción correctamente. Los insumos han sido reservados.`,
                orderId: null
            });
            setIsSuccessModalOpen(true);
            fetchData();
        } catch (e: any) {
            const errorMsg = e.response?.data?.error || 'Error al crear órdenes';
            const insufficientItems = e.response?.data?.insufficientItems;
            if (insufficientItems && insufficientItems.length > 0) {
                setErrorModalData({ title: errorMsg, items: insufficientItems });
            } else {
                setErrorModalData({ title: 'Error al Lanzar', items: [], message: errorMsg });
            }
            setIsErrorModalOpen(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [activeTab, searchInputs, searchRecipes, searchOrders, searchLabor, searchSectors, statusFilter, inputTypeFilter, recipeTypeFilter, 
        inputsPagination.page, recipesPagination.page, ordersPagination.page, laborPagination.page, sectorsPagination.page]);

    const fetchOrderDetails = async (order: ProductionOrder) => {
        let reqs: any[] = [];
        let labor: any[] = [];
        
        try {
            if (order.status === 'Completada') {
                const r = await api.get(`/production/orders/${order.id}/consumptions`);
                reqs = (r.data.materials || []).map((m: any) => ({
                    ...m, input_name: m.name, unit_cost: m.cost, quantity: m.qty,
                    status: 'consumed', input_type: m.isSemielaborado ? 'SE' : 'MP'
                }));
                labor = (r.data.labor || []).map((l: any) => ({
                    ...l, labor_name: l.name, labor_type: l.type, scaled_cost: l.total_cost,
                    scaled_quantity: l.total_qty, sector_name: l.provider_name || 'Interno'
                }));
            } else {
                const [rResv, rLabor] = await Promise.allSettled([
                    api.get(`/production/orders/${order.id}/reservations`),
                    api.get(`/production/orders/${order.id}/labor`)
                ]);
                if (rResv.status === 'fulfilled') reqs = rResv.value.data || [];
                if (rLabor.status === 'fulfilled') labor = rLabor.value.data || [];
            }
        } catch (err) {
            console.error('Error fetching details for order', order.id, err);
        }
        
        return { reqs, labor };
    };

    const viewOrderComposition = async (order: ProductionOrder) => {
        // 1. Open modal immediately with basic order data – never show blank
        setSelectedOrder(order);
        setOrderRequirements([]);
        setOrderLabor([]);
        setSelectedOrderChildren([]);
        setLoadingOrderDetails(true);

        try {
            // 2. Get full order data (with all joined fields) via specific endpoint
            const res = await api.get(`/production/orders/${order.id}`);
            if (res.data) {
                order = res.data;
                setSelectedOrder(order);
            }
        } catch (_) { /* use basic order data already set */ }

        // 3. Fetch details for main order
        const { reqs, labor } = await fetchOrderDetails(order);
        setOrderRequirements(reqs);
        setOrderLabor(labor);
        
        // 4. Fetch sub-orders if it has children
        try {
            const subRes = await api.get(`/production/orders/${order.id}/sub-orders`);
            const subOrders = subRes.data || [];
            if (subOrders.length > 0) {
                const childrenData = await Promise.all(subOrders.map(async (so: any) => {
                    const details = await fetchOrderDetails(so);
                    return { order: so, reqs: details.reqs, labor: details.labor };
                }));
                setSelectedOrderChildren(childrenData);
            }
        } catch (err) {
            console.error('Error fetching sub-orders for modal', err);
        }

        setLoadingOrderDetails(false);
    };

    useEffect(() => {
        if (initialViewOrder) {
            const orderId = parseInt(initialViewOrder);
            if (!isNaN(orderId)) {
                // Fetch the specific order and open modal
                const fetchSpecificOrder = async () => {
                    try {
                        const res = await api.get(`/production/orders/${orderId}`);
                        if (res.data) {
                            viewOrderComposition(res.data);
                        }
                    } catch (err) {
                        console.error('Error fetching order for modal:', err);
                    }
                };
                fetchSpecificOrder();
            }
            // Limpiar parámetro de la URL
            window.history.replaceState({}, '', '/production?tab=orders');
        }
    }, [initialViewOrder]);

    const fetchData = async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            if (activeTab === 'inputs') {
                const res = await api.get('/production/inputs', {
                    params: {
                        page: inputsPagination.page,
                        limit: inputsPagination.limit,
                        q: searchInputs,
                        type: inputTypeFilter === 'Todas' ? undefined : inputTypeFilter
                    }
                });
                setInputs(res.data.data);
                setInputsPagination(prev => ({ ...prev, total: res.data.pagination.total, totalPages: res.data.pagination.totalPages }));
                
                // Fetch auxiliary data only once or on demand (here once)
                if (units.length === 0) {
                    const [resTax, resWarehouses, resProviders] = await Promise.all([
                        api.get('/meta/taxonomies'),
                        api.get('/warehouses'),
                        api.get('/providers')
                    ]);
                    if (resTax.data?.Unit) setUnits(resTax.data.Unit);
                    setWarehouses(extractRows(resWarehouses.data));
                    setProviders(extractRows(resProviders.data));
                }
            } else if (activeTab === 'recipes') {
                const res = await api.get('/production/recipes', {
                    params: {
                        page: recipesPagination.page,
                        limit: recipesPagination.limit,
                        q: searchRecipes,
                        type: recipeTypeFilter === 'Todas' ? undefined : recipeTypeFilter
                    }
                });
                setRecipes(res.data.data);
                setRecipesPagination(prev => ({ ...prev, total: res.data.pagination.total, totalPages: res.data.pagination.totalPages }));
                
                // Fetch components for recipe builder
                if (componentes.length === 0) {
                    const [resSE, resComps] = await Promise.all([
                        api.get('/production/inputs', { params: { type: 'SE', limit: 1000 } }),
                        api.get('/production/inputs', { params: { limit: 1000 } })
                    ]);
                    setSemielaborados(resSE.data.data);
                    setComponentes(resComps.data.data);
                }
            } else if (activeTab === 'orders') {
                const res = await api.get('/production/orders', {
                    params: {
                        page: ordersPagination.page,
                        limit: ordersPagination.limit,
                        q: searchOrders,
                        status: statusFilter === 'Todas' ? undefined : statusFilter
                    }
                });
                setOrders(res.data.data);
                setOrdersPagination(prev => ({ ...prev, total: res.data.pagination.total, totalPages: res.data.pagination.totalPages }));
                if (recipes.length === 0) {
                    const resRecipes = await api.get('/production/recipes', { params: { limit: 500 } });
                    setRecipes(resRecipes.data.data);
                }
                
                if (expandedOrders.length > 0) {
                    expandedOrders.forEach(async (id) => {
                        try {
                            const subRes = await api.get(`/production/orders/${id}/sub-orders`);
                            setSubOrdersCache(prev => ({...prev, [id]: subRes.data}));
                        } catch (e) {}
                    });
                }
            } else if (activeTab === 'labor') {
                const [resSectors, resLabor] = await Promise.all([
                    api.get('/production/sectors', { params: { q: searchSectors, page: sectorsPagination.page, limit: sectorsPagination.limit } }),
                    api.get('/production/labor', { params: { q: searchLabor, page: laborPagination.page, limit: laborPagination.limit } })
                ]);
                setSectors(resSectors.data.data);
                setSectorsPagination(prev => ({ ...prev, total: resSectors.data.pagination.total, totalPages: resSectors.data.pagination.totalPages }));
                
                setLaborOperations(resLabor.data.data);
                setLaborPagination(prev => ({ ...prev, total: resLabor.data.pagination.total, totalPages: resLabor.data.pagination.totalPages }));

                if (providers.length === 0) {
                    const resProv = await api.get('/providers');
                    setProviders(extractRows(resProv.data));
                }
            }
        } catch (e: any) {
            setErrorMsg(e.response?.data?.error || 'Error de conexión');
        } finally {
            setLoading(false);
        }
    };

    // ======= SECTORES =======
    const saveSector = async () => {
        try {
            if (sectorForm.id) {
                await api.put(`/production/sectors/${sectorForm.id}`, sectorForm);
            } else {
                await api.post('/production/sectors', sectorForm);
            }
            setIsSectorModalOpen(false);
            setSectorForm({ name: '', code: '', description: '', active: true });
            fetchData();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al guardar sector');
        }
    };

    const deleteSector = async (id: number) => {
        if (!confirm('¿Eliminar sector?')) return;
        try {
            await api.delete(`/production/sectors/${id}`);
            fetchData();
        } catch (e: any) {
            alert(e.response?.data?.error || 'No se puede eliminar');
        }
    };

    // ======= MANO DE OBRA =======
    const saveLabor = async () => {
        try {
            if (laborForm.id) {
                await api.put(`/production/labor/${laborForm.id}`, laborForm);
            } else {
                await api.post('/production/labor', laborForm);
            }
            setIsLaborModalOpen(false);
            setLaborForm({ name: '', code: '', type: 'Interno', sector_id: null, provider_id: null, cost_type: 'hour', cost: 0, unit: 'hora', notes: '', active: true });
            fetchData();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al guardar operación');
        }
    };

    const deleteLabor = async (id: number) => {
        if (!confirm('¿Eliminar operación de mano de obra?')) return;
        try {
            await api.delete(`/production/labor/${id}`);
            fetchData();
        } catch (e: any) {
            alert(e.response?.data?.error || 'No se puede eliminar');
        }
    };

    // ======= INSUMOS =======
    const saveInput = async () => {
        try {
            const isNew = !inputForm.id;
            let payload = { ...inputForm };

            // Forzar formato de SKU en el guardado para nuevos items
            if (isNew && payload.sku) {
                const prefix = payload.type === 'SE' ? 'SE-' : 'MP-';
                // Limpiar prefijo anterior si existe para evitar duplicación
                const cleanContent = payload.sku.replace(/^MP-|^SE-/, '');
                payload.sku = formatCode(prefix, cleanContent);
            }

            if (inputForm.id) {
                await api.put(`/production/inputs/${inputForm.id}`, payload);
            } else {
                await api.post('/production/inputs', payload);
            }
            setIsInputModalOpen(false);
            fetchData();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al guardar');
        }
    };

    const deleteInput = async (id: number) => {
        if (!confirm('¿Eliminar insumo?')) return;
        try {
            await api.delete(`/production/inputs/${id}`);
            fetchData();
        } catch (e: any) {
            alert(e.response?.data?.error || 'No se puede eliminar (en uso)');
        }
    };

    // ======= RECETAS =======
    const searchVariants = async (q: string) => {
        setRecipeSearch(q);
        if (q.length < 2) return setVariants([]);
        const res = await api.get(`/articles/search?q=${q}&type=${recipeForm.recipe_type}`);
        setVariants(res.data);
    };

    const searchSimRecipes = async (q: string) => {
        setFullSimSearch(q);
        if (q.length < 2) return setFullSimSearchResults([]);
        try {
            const res = await api.get(`/production/recipes`, { params: { q, type: 'PT', limit: 20 } });
            setFullSimSearchResults(res.data.data);
        } catch(e) {
            setFullSimSearchResults([]);
        }
    };

    const saveRecipe = async () => {
        if (!recipeForm.name || !recipeForm.items?.length) {
            return alert('Faltan datos (nombre de receta o componentes)');
        }
        if (recipeForm.recipe_type === 'PT' && !recipeForm.variantid) {
            return alert('Debe seleccionar el producto terminado asociado.');
        }
        if (recipeForm.recipe_type === 'SE' && !recipeForm.input_id) {
            return alert('Debe seleccionar el semielaborado asociado.');
        }
        // REGLA DE NEGOCIO: SE requiere mano de obra
        if (recipeForm.recipe_type === 'SE' && (!recipeForm.labor || recipeForm.labor.length === 0)) {
            return alert('Para Semielaborado es obligatorio agregar al menos una operación de mano de obra');
        }

        const payload = {
            name: recipeForm.name,
            qty_produced: recipeForm.qty_produced,
            notes: recipeForm.notes,
            items: recipeForm.items,
            labor: recipeForm.labor,
            recipe_type: recipeForm.recipe_type,
            variantid: recipeForm.recipe_type === 'PT' ? recipeForm.variantid : null,
            input_id: recipeForm.recipe_type === 'SE' ? recipeForm.input_id : null
        };
        
        console.log('>>> Saving recipe, labor:', JSON.stringify(payload.labor));

        try {
            if (recipeForm.id) {
                await api.put(`/production/recipes/${recipeForm.id}`, payload);
            } else {
                await api.post('/production/recipes', payload);
            }
            setIsRecipeModalOpen(false);
            setSuccessModalData({
                title: '¡Receta Guardada!',
                message: `La receta "${recipeForm.name}" se ha procesado correctamente y sus costos han sido actualizados.`,
                orderId: null
            });
            setIsSuccessModalOpen(true);
            fetchData();
        } catch (e: any) {
            const errorMsg = e.response?.data?.error || 'Error al guardar receta';
            setErrorModalData({ title: 'Error al Guardar', items: [], message: errorMsg });
            setIsErrorModalOpen(true);
        }
    };

    const deleteRecipe = async (id: number) => {
        try {
            await api.delete(`/production/recipes/${id}`);
            setIsDeleteModalOpen(false);
            fetchData();
        } catch (e: any) {
            setIsDeleteModalOpen(false);
            const errorMsg = e.response?.data?.error || 'Error al eliminar receta';
            setErrorModalData({ title: 'Error al eliminar', items: [], message: errorMsg });
            setIsErrorModalOpen(true);
        }
    };

    const viewRecipeComposition = async (recipe: Recipe) => {
        try {
            const res = await api.get(`/production/recipes/${recipe.id}`);
            setRecipeItems(res.data.items || []);
            setSelectedRecipe(res.data); // Usar datos completos del detalle
        } catch (e) {
            alert('Error al cargar composición');
        }
    };

    const editRecipe = async (recipe: Recipe) => {
        console.log('>>> editRecipe called for:', recipe.id, recipe.name);
        try {
            const res = await api.get(`/production/recipes/${recipe.id}`);
            console.log('>>> recipe data:', res.data);
            const data = res.data;
            
            // Buscar nombres para mostrar
            let productName = data.product_name;
            let inputName = data.input_name;
            
            // Si es PT y no tiene product_name, buscar en variants
            if (data.recipe_type === 'PT' && data.variantid && !productName) {
                const vRes = await api.get(`/articles/${data.variantid}`);
                productName = vRes.data?.name;
            }
            // Si es SE y no tiene input_name, buscar en inputs
            if (data.recipe_type === 'SE' && data.input_id && !inputName) {
                const iRes = await api.get(`/production/inputs/${data.input_id}`);
                inputName = iRes.data?.name;
            }
            
            setRecipeForm({
                id: data.id,
                name: data.name,
                variantid: data.variantid,
                input_id: data.input_id,
                product_name: productName,
                input_name: inputName,
                qty_produced: data.qty_produced,
                notes: data.notes,
                recipe_type: data.recipe_type,
                items: data.items || [],
                labor: data.labor || []
            });
            console.log('>>> Recipe form set:', {
                variantid: data.variantid,
                input_id: data.input_id,
                productName,
                inputName,
                laborCount: data.labor?.length
            });
            setRecipeSearch('');
            setComponentSearch('');
            setLaborSearch('');
            setVariants([]);
            fetchData(); // Cargar operaciones de mano de obra
            setIsRecipeModalOpen(true);
            console.log('>>> modal should open now');
        } catch (e: any) {
            console.error('>>> editRecipe error:', e);
            alert('Error al cargar receta: ' + (e.response?.data?.error || e.message));
        }
    };

    
    const approveOrder = async (id: number) => {
        if (!confirm('¿Aprobar calidad de este lote y liberarlo al depósito final?')) return;
        try {
            await api.put(`/production/orders/${id}/approve`);
            setSuccessModalData({ title: 'Aprobado QA', message: 'Lote liberado al depósito destino.', orderId: null });
            setIsSuccessModalOpen(true);
            fetchData();
        } catch(e: any) {
            alert(e.response?.data?.error || 'Error al aprobar lote');
        }
    };

    // ======= ÓRDENES =======
    const createOrder = async () => {
        if (orderItemsToAdd.length === 0) return alert('Debe agregar al menos una receta');
        try {
            const res = await api.post('/production/orders', { 
                items: orderItemsToAdd.map(it => ({ 
                    recipeid: it.recipeid, 
                    qty_requested: it.qty_requested, 
                    is_child: it.is_child || false 
                })),
                notes: orderForm.notes,
                parent_order_id: parentOrderId
            });
            
            if (res.data.warning) {
                alert(res.data.warning);
            }

            setIsOrderModalOpen(false);
            setOrderItemsToAdd([]);
            setParentOrderId(null);
            setSuccessModalData({
                title: '¡Orden Creada!',
                message: res.data.warning || 'La orden de producción ha sido generada exitosamente.',
                orderId: null
            });
            setIsSuccessModalOpen(true);
            fetchData();
        } catch (e: any) {
            const errorMsg = e.response?.data?.error || 'Error al crear orden';
            const insufficientItems = e.response?.data?.insufficientItems;
            if (insufficientItems && insufficientItems.length > 0) {
                setErrorModalData({ title: errorMsg, items: insufficientItems });
                setIsErrorModalOpen(true);
            } else {
                setErrorModalData({ title: 'Error en la Orden', items: [], message: errorMsg });
                setIsErrorModalOpen(true);
            }
        }
    };

    // Funciones del Flujo
    const reserveOrder = async (id: number) => {
        try {
            const res = await api.put(`/production/orders/${id}/reserve`);
            const data = res.data;
            if (data.allFulfilled) {
                setSuccessModalData({
                    title: '¡Reserva Completada!',
                    message: 'Todos los materiales han sido reservados con éxito. La orden ahora está lista para ser iniciada.',
                    orderId: null
                });
                setIsSuccessModalOpen(true);
            } else {
                setParentOrderId(id); // <== FIX: Set parent order ID so P0 quote generator knows what order we're talking about
                const shortageInfo = data.shortages.map((s: any) => `${s.name}: faltan ${s.missing.toFixed(2)}`).join(', ');
                setErrorModalData({ 
                    title: 'Reserva Parcial', 
                    items: data.shortages.map((s: any) => ({ inputId: s.inputId, sku: s.sku, name: s.name, available: s.available, required: s.required, unit: s.unit || '' })), 
                    message: `Se reservaron solo algunos materiales. Faltantes: ${shortageInfo}` 
                });
                setIsErrorModalOpen(true);
            }
            fetchData();
        } catch (e: any) { 
            setErrorModalData({ title: 'Error al Reservar', items: [], message: e.response?.data?.error || 'Error desconocido' });
            setIsErrorModalOpen(true);
        }
    };

    const startOrder = async (id: number) => {
        try {
            await api.put(`/production/orders/${id}/start`);
            setSuccessModalData({
                title: '¡Producción Iniciada!',
                message: 'La orden ha pasado a estado "En Proceso" y se ha liberado para su fabricación.',
                orderId: null
            });
            setIsSuccessModalOpen(true);
            fetchData();
        } catch (e: any) { 
            setErrorModalData({ title: 'Error al Iniciar', items: [], message: e.response?.data?.error || 'No se pudo iniciar la producción.' });
            setIsErrorModalOpen(true);
        }
    };

    const completeOrder = async () => {
        if (itemsToProduce.some(it => !it.qty_produced)) return alert('Ingrese todas las cantidades');
        try {
            await api.put(`/production/orders/${completeOrderId}/complete`, {
                items: itemsToProduce.map(it => ({
                    recipeid: it.recipeid,
                    qty_produced: Number(it.qty_produced)
                }))
            });
            setIsCompleteModalOpen(false);
            setLastCompletedOrderId(completeOrderId);
            
        setSuccessModalData({
            title: '¡Producción Finalizada!',
            message: 'La orden se ha completado. El stock físico ha sido actualizado y los materiales reservados han sido consumidos.',
            orderId: completeOrderId
        });
        
        // Populate Thermal Labels
        const itemsToPrint = itemsToProduce?.map((it: any) => ({
            sku: it.sku || 'N/A',
            name: it.recipe_name || 'Producto',
            quantity: it.qty_produced || 1,
            batchId: 'OP-' + completeOrderId,
            targetWarehouse: 'WIP/SE (DEP. 2) PENDIENTE QA'
        })) || [];
        
        if (itemsToPrint.length > 0) {
            setShowThermalLabels({ isOpen: true, items: itemsToPrint });
        }
    
        setWMSItems(itemsToProduce.map((it: any) => ({
            sku: it.product_sku || it.sku,
            description: it.product_name || it.recipe_name || 'Producto Terminado',
            qty: Number(it.qty_produced)
        })));

            setIsSuccessModalOpen(true);
            fetchData();
        } catch (e: any) {
            const errorMsg = e.response?.data?.error || 'Error al completar orden';
            const insufficientItems = e.response?.data?.insufficientItems;
            if (insufficientItems && insufficientItems.length > 0) {
                setErrorModalData({ title: errorMsg, items: insufficientItems });
                setIsErrorModalOpen(true);
            } else {
                setErrorModalData({ title: 'Error al Finalizar', items: [], message: errorMsg });
                setIsErrorModalOpen(true);
            }
        }
    };

    const handleSimulate = async () => {
        if (!selectedRecipeToSimulate || simulateQty <= 0) return;
        try {
            const res = await api.post('/production/orders/simulate', {
                items: [{ recipeid: selectedRecipeToSimulate.id, qty_requested: simulateQty }]
            });
            setSimulationResult(res.data);
        } catch (e: any) {
            alert('Error al simular disponibilidad de insumos.');
        }
    };

    const handleFullSimulate = async (recipe: Recipe) => {
        setSelectedFullSimRecipe(recipe);
        setFullSimTree(null);
        try {
            const res = await api.get(`/production/recipes/${recipe.id}/yield-tree`);
            setFullSimTree(res.data);
        } catch (e: any) {
            alert('Error al calcular árbol de rendimiento.');
        }
    };

    const cancelOrder = async (id: number) => {
        if (!confirm('¿Cancelar esta orden? No se puede deshacer.')) return;
        try {
            await api.put(`/production/orders/${id}/cancel`);
            setSuccessModalData({
                title: '¡Orden Cancelada!',
                message: 'La orden de producción ha sido anulada y los materiales reservados han sido liberados.',
                orderId: null
            });
            setIsSuccessModalOpen(true);
            fetchData();
        } catch (e) {
            setErrorModalData({ title: 'Error al Cancelar', items: [], message: 'No se pudo cancelar la orden.' });
            setIsErrorModalOpen(true);
        }
    };

    const handleGenerateP0 = async () => {
        if (!errorModalData || errorModalData.items.length === 0) return;
        try {
            const nextP0Num = `P0-PROD-${Math.floor(1000 + Math.random() * 9000)}`;
            const today = new Date();
            today.setDate(today.getDate() + 7);
            const validez = today.toISOString().split('T')[0];

            // Resolve production sector if possible
            let prodSectorId = null;
            try {
                const sectorsRes = await api.get('/production/sectors', { params: { limit: 100 } });
                const rows = extractRows(sectorsRes.data);
                const prodSec = rows.find((s: any) => s.name.toLowerCase().includes('produc'));
                if (prodSec) prodSectorId = prodSec.id;
            } catch (e) { /* ignore */ }

            const itemsToQuote = errorModalData.items.map(it => ({
                input_id: it.inputId || null,
                variant_id: null,
                is_stock: true,
                description: `${it.name} (Faltante OP Madre #${parentOrderId || 'Pendiente'})`,
                quantity: Math.max(0.01, Number(it.required) - Number(it.available))
            }));

            await api.post('/quotes', {
                solicitud_nro: nextP0Num,
                fecha_validez: validez,
                notes: `Generado automáticamente por quiebre de stock al intentar lanzar la OP #${parentOrderId || 'Pendiente'}`,
                tipo_destino: 'Reposicion',
                sector_id: prodSectorId,
                prioridad: 'Critica',
                items: itemsToQuote
            });

            setIsErrorModalOpen(false);
            setSuccessModalData({ title: 'P0 Creada (Solicitud de Cotización)', message: 'Se ha enviado la lista de faltantes al módulo de Compras.', orderId: null });
            setIsSuccessModalOpen(true);
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al enviar a Compras');
        }
    };

    const addAllMissingRecipes = () => {
        const missingLines = lineStatus.filter(ls => ls.hasShortage);
        const newItems = [...orderItemsToAdd];
        let added = false;

        missingLines.forEach(line => {
            if (line.components) {
                line.components.forEach((comp: any) => {
                    if (comp.isMissing && comp.recipeId) {
                        const alreadyAdded = newItems.find(it => it.recipeid === comp.recipeId);
                        if (!alreadyAdded) {
                            const recipe = recipes.find(r => r.id === comp.recipeId);
                            if (recipe) {
                                newItems.push({
                                    recipeid: recipe.id as number,
                                    qty_requested: comp.required - comp.available,
                                    name: recipe.name,
                                    result_name: comp.name,
                                    is_child: true
                                });
                                added = true;
                            }
                        }
                    }
                });
            }
        });

        if (added) {
            setOrderItemsToAdd(newItems);
            setSuccessModalData({
                title: '¡Operación Exitosa!',
                message: 'Se han agregado automáticamente las recetas de los componentes faltantes al lote de producción.',
                orderId: null
            });
            setIsSuccessModalOpen(true);
        } else {
            alert('No se encontraron recetas automáticas para los componentes faltantes.');
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500 max-w-full min-h-screen bg-slate-50/20 p-2 md:p-6 overflow-x-hidden box-border">
            {/* Strategy Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6 px-2 md:px-4">
                <div className="flex items-center gap-3 md:gap-5">
                    <div className="w-12 h-12 md:w-16 md:h-16 shrink-0 bg-slate-900 rounded-2xl md:rounded-[2rem] flex items-center justify-center text-white shadow-xl shadow-slate-200 ring-2 md:ring-4 ring-slate-50">
                        <Factory size={24} className="md:w-8 md:h-8" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-[clamp(1.1rem,4vw,1.4rem)] md:text-3xl font-bold text-slate-800 tracking-tight leading-tight md:leading-normal truncate">Circuito de Producción</h1>
                        <p className="text-slate-400 text-[9px] md:text-[10px] font-bold uppercase tracking-widest md:tracking-[0.2em] mt-0.5 md:mt-1 truncate md:whitespace-nowrap">Gestión estratégica de suministros, fórmulas y lotes</p>
                    </div>
                </div>

                {/* Navigation Controls (Standardized) */}
                <div className="flex justify-center bg-white/50 backdrop-blur-sm p-1 md:p-1.5 rounded-2xl md:rounded-[2rem] border border-slate-100 shadow-sm w-full md:w-fit overflow-x-auto no-scrollbar">
                    {[
                        { id: 'inputs', label: 'Insumos', icon: <Package size={16} className="md:w-[18px] md:h-[18px]" /> },
                        { id: 'recipes', label: 'Recetas', icon: <BookOpen size={16} className="md:w-[18px] md:h-[18px]" /> },
                        { id: 'labor', label: 'Labor', icon: <Users size={16} className="md:w-[18px] md:h-[18px]" /> },
                        { id: 'orders', label: 'Órdenes', icon: <LayoutGrid size={16} className="md:w-[18px] md:h-[18px]" /> }
                    ].map(t => (
                        <button
                            key={t.id}
                            onClick={() => { setActiveTab(t.id as any); setErrorMsg(''); }}
                            className={`flex items-center justify-center flex-1 md:flex-none gap-1.5 md:gap-2.5 px-3 md:px-6 py-2.5 md:py-3.5 rounded-xl md:rounded-[1.5rem] font-bold text-[10px] md:text-[11px] uppercase tracking-wider transition-all duration-300 ${
                                activeTab === t.id 
                                    ? 'bg-slate-900 text-white shadow-lg md:shadow-xl shadow-slate-200 animate-in zoom-in-95' 
                                    : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                            {t.icon}
                            <span className="max-[380px]:hidden">{t.label}</span>
                        </button>
                    ))}
                </div>
            </header>


            {errorMsg && <div className="p-4 bg-red-100 text-red-700 rounded-xl font-bold">{errorMsg}</div>}
            {loading ? (
                <div className="text-gray-400 font-bold animate-pulse text-center py-10">Cargando datos...</div>
            ) : (
                <>
                    {/* ================================== TAB INSUMOS ================================== */}
                    {activeTab === 'inputs' && (
                        <div className="bg-white rounded-[2.5rem] shadow-2xl shadow-slate-200/50 border border-slate-100 overflow-hidden animate-in slide-in-from-bottom-4 duration-500">
                            {/* Insumos Toolbar */}
                            <div className="p-4 md:p-8 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6 bg-slate-50/30">
                                <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4 flex-1">
                                    <div className="relative group w-full md:max-w-md shrink-0">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                        <input
                                            type="text"
                                            placeholder="Buscar por SKU..."
                                            className="w-full pl-10 pr-4 h-10 bg-white border border-slate-200 rounded-xl text-[12px] md:text-[11px] font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all uppercase tracking-tight placeholder:text-sm"
                                            value={searchInputs}
                                            onChange={e => { setSearchInputs(e.target.value); setInputsPagination(p => ({ ...p, page: 1 })); }}
                                        />
                                    </div>
                                    <div className="flex bg-slate-50 p-1 md:p-1.5 rounded-xl md:rounded-[1.25rem] border border-slate-100 shadow-inner overflow-x-auto whitespace-nowrap no-scrollbar w-full md:w-auto">
                                        <select 
                                            className="flex-1 md:flex-none bg-white border border-slate-200 rounded-lg md:rounded-xl text-[10px] md:text-[11px] font-bold uppercase px-3 py-2 md:px-4 md:py-3 h-10 outline-none shadow-sm shrink-0 mr-2 max-w-[50vw] md:max-w-none text-ellipsis"
                                            value={inputTypeFilter}
                                            onChange={e => { setInputTypeFilter(e.target.value); setInputsPagination(p => ({ ...p, page: 1 })); }}
                                        >
                                            <option value="Todas">TIPO: TODOS</option>
                                            <option value="MP">MAT. PRIMA</option>
                                            <option value="SE">SEMI-ELAB.</option>
                                        </select>
                                        <select 
                                            className="flex-1 md:flex-none bg-white border border-slate-200 rounded-lg md:rounded-xl text-[10px] md:text-[11px] font-bold uppercase px-3 py-2 md:px-4 md:py-3 h-10 outline-none shadow-sm shrink-0 max-w-[50vw] md:max-w-none text-ellipsis"
                                            value={inputStockFilter}
                                            onChange={e => setInputStockFilter(e.target.value)}
                                        >
                                            <option value="Todos">STOCK: TODOS</option>
                                            <option value="Bajo">STOCK: BAJO</option>
                                            <option value="Vacio">AGOTADO</option>
                                        </select>
                                    </div>
                                </div>
                                <button
                                    onClick={() => { setInputForm({ type: 'MP', sku: 'MP-', unit: 'unidad' }); setIsInputModalOpen(true); }}
                                    className="w-full md:w-auto justify-center bg-indigo-600 text-white px-6 h-10 md:h-[3.25rem] rounded-xl md:rounded-[1.25rem] font-bold text-xs uppercase tracking-[0.1em] shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap flex items-center gap-2 shrink-0"
                                >
                                    <Plus size={18} /> ALTA INSUMO
                                </button>
                            </div>

                            {/* Mobile Insumos Feed */}
                            <div className="md:hidden space-y-4 p-4">
                                {inputs.length === 0 ? (
                                    <div className="py-20 text-center text-slate-300 font-bold italic">No se encontraron insumos</div>
                                ) : (
                                    inputs.map(i => {
                                        const st = Number(i.stockquantity);
                                        const resv = Number(i.stock_reserved || 0);
                                        const avail = Number(i.stock_available || (st - resv));
                                        const min = Number(i.minstock);
                                        const isLow = avail <= min;
                                        const isDepleted = avail <= 0;
                                        const isExpanded = expandedCardId === i.id;

                                        return (
                                            <div key={i.id} className="bg-white rounded-[2rem] border shadow-sm overflow-hidden transition-all duration-300">
                                                    <div 
                                                        onClick={() => setExpandedCardId(isExpanded ? null : i.id!)}
                                                        className="p-4 md:p-5 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                                                    >
                                                    <div className="flex items-center gap-4 min-w-0">
                                                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold transition-transform ${isExpanded ? 'scale-110 shadow-lg' : ''} ${i.type === 'SE' ? 'bg-amber-100 text-amber-600 border border-amber-200' : 'bg-indigo-100 text-indigo-600 border border-indigo-200'}`}>
                                                            {i.type === 'SE' ? <Layers size={22} /> : <Package size={22} />}
                                                        </div>
                                                        <div className="flex flex-col min-w-0">
                                                                <span className="font-bold text-[13px] uppercase tracking-tighter text-slate-800 truncate">{i.name}</span>
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                <span className="text-[10px] font-bold text-slate-400 font-mono tracking-tighter">{i.sku || 'S/SKU'}</span>
                                                                <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-widest border ${i.type === 'SE' ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-blue-50 text-blue-600 border-blue-200'}`}>
                                                                    {i.type === 'SE' ? 'SE' : 'MP'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col items-end shrink-0">
                                                              <div className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-bold border ${
                                                                  isDepleted ? 'bg-rose-50 text-rose-600 border-rose-100' :
                                                                  isLow ? 'bg-amber-50 text-amber-600 border-amber-100' :
                                                                  'bg-emerald-50 text-emerald-600 border-emerald-100'
                                                              }`}>
                                                                  {fmtQty(avail)}
                                                              </div>
                                                        <ChevronDown size={14} className={`text-slate-300 transition-transform mt-1 ${isExpanded ? 'rotate-180' : ''}`} />
                                                    </div>
                                                </div>

                                                <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                                    <div className="overflow-hidden">
                                                        <div className="p-4 md:p-5 pt-0 md:pt-0 border-t border-slate-50 space-y-4">
                                                            <div className="grid grid-cols-3 gap-4 mt-4">
                                                                  <div className="bg-slate-50 p-3 rounded-2xl text-center">
                                                                      <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Físico</p>
                                                                      <p className="text-xs font-bold text-slate-600 font-mono tracking-tighter mt-0.5">{fmtQty(st)}</p>
                                                                  </div>
                                                                  <div className="bg-slate-50 p-3 rounded-2xl text-center">
                                                                      <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Reservado</p>
                                                                      <p className="text-xs font-bold text-amber-600 font-mono tracking-tighter mt-0.5">{fmtQty(resv)}</p>
                                                                  </div>
                                                                <div className="bg-slate-50 p-3 rounded-2xl text-center">
                                                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Reservado</p>
                                                                    <p className="text-xs font-bold text-amber-600 font-mono tracking-tighter mt-0.5">{resv.toFixed(2)}</p>
                                                                </div>
                                                                <div className="bg-slate-50 p-3 rounded-2xl text-center">
                                                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Min.</p>
                                                                    <p className="text-xs font-bold text-slate-600 font-mono tracking-tighter mt-0.5">{min}</p>
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center justify-between p-4 bg-slate-900 rounded-2xl text-white">
                                                                <div className="flex flex-col">
                                                                    <span className="text-[8px] font-bold text-white/40 uppercase tracking-widest mb-0.5">Proveedor / Suministro</span>
                                                                    <span className="text-[10px] font-bold truncate max-w-[180px] text-indigo-300">{i.provider_name || 'SUMINISTRO INTERNO'}</span>
                                                                </div>
                                                                <div className="flex gap-2">
                                                                    <button onClick={() => { setInputForm(i); setIsInputModalOpen(true); }} className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center active:scale-95 transition-transform"><Edit2 size={16} /></button>
                                                                    <button onClick={() => deleteInput(i.id!)} className="w-10 h-10 rounded-full bg-rose-500/20 text-rose-300 flex items-center justify-center active:scale-95 transition-transform"><Trash2 size={16} /></button>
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

                            <div className="hidden md:block overflow-x-auto custom-scrollbar">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50/50 border-b border-slate-100 whitespace-nowrap sticky top-0 z-10 backdrop-blur-sm">
                                            <th className="px-8 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Referencia / SKU</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Descripción Insumo</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Tipo Logístico</th>
                                            <th className="px-6 py-3 text-center text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Físico</th>
                                            <th className="px-6 py-3 text-center text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Reservado</th>
                                            <th className="px-6 py-3 text-center text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Disponible</th>
                                            <th className="px-6 py-3 text-center text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Unidad / Mín</th>
                                            <th className="px-8 py-3 text-right text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Gestión Operativa</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {inputs.length === 0 ? (
                                            <tr>
                                                <td colSpan={8} className="py-24 text-center">
                                                    <div className="flex flex-col items-center gap-5 text-slate-300 opacity-20">
                                                        <Package size={64} />
                                                        <p className="font-bold uppercase tracking-[0.3em] text-[10px]">Sin registros que coincidan</p>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : (
                                            inputs.map(i => {
                                                const st = Number(i.stockquantity);
                                                const resv = Number(i.stock_reserved || 0);
                                                const avail = Number(i.stock_available || (st - resv));
                                                const min = Number(i.minstock);
                                                const isLow = avail <= min;
                                                const isDepleted = avail <= 0;
                                                
                                                return (
                                                    <tr key={i.id} className="hover:bg-slate-50/50 transition-all group">
                                                        <td className="px-8 py-2.5">
                                                            <div className="flex items-center gap-3">
                                                                <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono text-[10px] font-bold border ${
                                                                    i.type === 'SE' ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-indigo-50 text-indigo-600 border-indigo-100'
                                                                }`}>
                                                                    {i.sku?.split('-')[0] || '-'}
                                                                </div>
                                                                <span className="text-[11px] font-bold text-slate-400 font-mono tracking-tighter uppercase">{i.sku || 'S/SKU'}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-2.5">
                                                            <div className="flex flex-col">
                                                                <span className="text-[13px] font-bold text-slate-800 tracking-tight leading-none group-hover:text-indigo-600 transition-colors uppercase">{i.name}</span>
                                                                <div className="flex items-center gap-2 mt-1.5">
                                                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{i.provider_name || 'SUMINISTRO INTERNO'}</span>
                                                                    {i.allow_negative_stock && (
                                                                        <span className="bg-red-50 text-red-500 text-[8px] font-bold px-1.5 py-0.5 rounded border border-red-100 uppercase tracking-tighter">STOCK NEGATIVO HABILITADO</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-2.5">
                                                            <span className={`inline-flex items-center px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest shadow-sm border ${
                                                                i.type === 'SE' ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-blue-50 text-blue-600 border-blue-100'
                                                            }`}>
                                                                {i.type === 'SE' ? 'Semielaborado' : 'Materia Prima'}
                                                            </span>
                                                        </td>
                                                          <td className="px-6 py-2.5 text-center">
                                                              <span className="text-[12px] font-bold text-slate-400">{fmtQty(st)}</span>
                                                          </td>
                                                          <td className="px-6 py-2.5 text-center">
                                                              <span className={`text-[12px] font-bold ${resv > 0 ? 'text-amber-600' : 'text-slate-300'}`}>
                                                                  {resv > 0 ? fmtQty(resv) : '—'}
                                                              </span>
                                                          </td>
                                                        <td className="px-6 py-2.5 text-center">
                                                            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-bold border ${
                                                                isDepleted ? 'bg-rose-50 text-rose-600 border-rose-100' :
                                                                isLow ? 'bg-amber-50 text-amber-600 border-amber-100' :
                                                                'bg-emerald-50 text-emerald-600 border-emerald-100'
                                                            }`}>
                                                                {avail.toFixed(2)}
                                                                {isLow && <AlertTriangle size={11} />}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-2.5 text-center">
                                                            <div className="flex flex-col items-center">
                                                                <span className="text-[10px] font-bold text-slate-400 uppercase">{i.unit}</span>
                                                                <span className="text-[8px] font-bold text-slate-300 mt-0.5">MÍN: {min}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-2.5 text-right">
                                                            <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300">
                                                                <button onClick={() => { setInputForm(i); setIsInputModalOpen(true); }} className="p-2 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-100 rounded-xl transition-all shadow-sm"><Edit2 size={15} /></button>
                                                                <button onClick={() => deleteInput(i.id!)} className="p-2 bg-white border border-slate-100 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all shadow-sm"><Trash2 size={15} /></button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            
                            <Pagination 
                                pagination={inputsPagination} 
                                onPageChange={(page: number) => setInputsPagination(p => ({ ...p, page }))} 
                            />
                        </div>
                    )}


                    {/* ================================== TAB RECETAS ================================== */}
                    {activeTab === 'recipes' && (
                        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
                            {/* Toolbar */}
                            <div className="p-4 md:p-8 bg-white md:bg-transparent rounded-2xl md:rounded-[2.5rem] shadow-2xl shadow-slate-200/50 md:shadow-none border md:border-none border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6">
                                <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4 flex-1 w-full">
                                    <div className="relative group w-full md:max-w-md shrink-0">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                        <input
                                            type="text"
                                            placeholder="Buscar recetas..."
                                            className="w-full pl-10 pr-4 h-10 md:py-4 bg-slate-50 border border-slate-100 rounded-xl md:rounded-[1.25rem] text-[12px] md:text-[11px] font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all uppercase tracking-tight placeholder:text-sm md:placeholder:text-[11px]"
                                            value={searchRecipes}
                                            onChange={e => { setSearchRecipes(e.target.value); setRecipesPagination(p => ({ ...p, page: 1 })); }}
                                        />
                                    </div>
                                    <select 
                                        className="w-full md:w-auto bg-white border border-slate-200 rounded-xl text-[10px] md:text-[10px] font-bold uppercase px-3 py-2 md:px-4 md:py-3 h-10 outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm shrink-0 md:min-w-[180px]"
                                        value={recipeTypeFilter}
                                        onChange={e => { setRecipeTypeFilter(e.target.value); setRecipesPagination(p => ({ ...p, page: 1 })); }}
                                    >
                                        <option value="Todas">TIPO: TODAS</option>
                                        <option value="PT">PROD. TERMINADOS</option>
                                        <option value="SE">SEMI-ELABORADOS</option>
                                    </select>
                                </div>
                                <div className="flex gap-2 w-full md:w-auto shrink-0">
                                    <button
                                        onClick={() => setIsFullSimModalOpen(true)}
                                        className="flex-1 md:flex-none justify-center bg-gradient-to-br from-indigo-600 to-indigo-700 text-white px-5 md:px-7 h-10 md:h-[3.25rem] rounded-xl md:rounded-[1.25rem] font-bold text-[10px] md:text-xs uppercase tracking-[0.1em] shadow-lg shadow-indigo-200 hover:shadow-indigo-300 hover:from-indigo-500 hover:to-indigo-600 active:scale-[0.97] transition-all whitespace-nowrap flex items-center gap-2 relative overflow-hidden group"
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                                        <div className="w-7 h-7 bg-white/15 rounded-lg flex items-center justify-center group-hover:bg-white/25 transition-colors">
                                            <Activity size={15} className="text-white" />
                                        </div>
                                        <span className="hidden md:inline">SIMULACIÓN COMPLETA</span><span className="inline md:hidden">SIMUL</span>
                                        <div className="hidden md:flex items-center gap-1.5 ml-0.5">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                                            <span className="text-[7px] font-bold text-white/50 uppercase tracking-[0.2em]">Rendimiento</span>
                                        </div>
                                    </button>
                                    <button
                                        onClick={() => { setRecipeForm({ qty_produced: 1, items: [], labor: [], recipe_type: 'PT' }); setRecipeSearch(''); setComponentSearch(''); setLaborSearch(''); setVariants([]); fetchData(); setIsRecipeModalOpen(true); }}
                                        className="flex-1 md:flex-none justify-center bg-slate-900 text-white px-6 h-10 md:h-[3.25rem] rounded-xl md:rounded-[1.25rem] font-bold text-[10px] md:text-xs uppercase tracking-[0.1em] shadow-lg shadow-slate-200 hover:bg-slate-800 active:scale-95 transition-all whitespace-nowrap flex items-center gap-2"
                                    >
                                        <Plus size={18} /> <span className="max-[380px]:hidden">NUEVA FÓRMULA</span><span className="hidden min-[381px]:inline md:hidden">NUEVA FÓRMULA</span><span className="hidden md:inline">NUEVA FÓRMULA / BOM</span>
                                    </button>
                                </div>
                            </div>

                            {/* Recipes Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 px-1">
                                {recipes.length === 0 ? (
                                    <div className="col-span-full py-24 text-center">
                                        <div className="flex flex-col items-center gap-5 text-slate-300 opacity-20">
                                            <Book size={64} />
                                            <p className="font-bold uppercase tracking-[0.3em] text-[10px]">No se encontraron fórmulas registradas</p>
                                        </div>
                                    </div>
                                ) : (
                                    recipes.map(r => {
                                        const isSE = r.recipe_type === 'SE';
                                        const borderColor = isSE ? 'border-amber-300' : 'border-indigo-300';
                                        const iconBg = isSE ? 'bg-amber-100 text-amber-600' : 'bg-indigo-100 text-indigo-600';
                                        const badgeCls = isSE ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-indigo-50 text-indigo-600 border-indigo-200';
                                        const hoverShadow = isSE ? 'hover:shadow-amber-200/60' : 'hover:shadow-indigo-200/60';
                                        return (
                                            <div
                                                key={r.id}
                                                className={`bg-white rounded-2xl p-4 shadow-md border-2 ${borderColor} ${hoverShadow} hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 group relative overflow-hidden`}
                                            >
                                                {/* Decorative bg icon */}
                                                <div className={`absolute -right-3 -bottom-3 opacity-[0.06] transition-transform group-hover:scale-110 duration-500 ${isSE ? 'text-amber-600' : 'text-indigo-600'}`}>
                                                    {isSE ? <Layers size={72} /> : <BookOpen size={72} />}
                                                </div>

                                                <div className="relative z-10">
                                                    {/* Header row */}
                                                    <div className="flex items-start justify-between mb-3">
                                                        <div className="flex items-center gap-2">
                                                            {/* Type icon */}
                                                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconBg} shadow-sm`}>
                                                                {isSE ? <Layers size={15} /> : <BookOpen size={15} />}
                                                            </div>
                                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[8px] font-bold uppercase tracking-widest border ${badgeCls}`}>
                                                                {isSE ? 'Semi-elab.' : 'Art. Term.'}
                                                            </span>
                                                        </div>
                                                        {/* Actions – always visible, compact */}
                                                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200">
                                                            <button onClick={() => { setSelectedRecipeToSimulate(r); setSimulateQty(1); setSimulationResult(null); setIsSimulateModalOpen(true); }} className="p-1.5 bg-slate-50 border border-slate-200 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 rounded-lg transition-all" title="Simular Producción"><Activity size={13} /></button>
                                                            <button onClick={() => editRecipe(r)} className="p-1.5 bg-slate-50 border border-slate-200 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 rounded-lg transition-all" title="Editar"><Edit2 size={13} /></button>
                                                            <button onClick={() => viewRecipeComposition(r)} className="p-1.5 bg-slate-50 border border-slate-200 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 rounded-lg transition-all" title="Ver composición"><Eye size={13} /></button>
                                                            <button onClick={() => { setDeleteRecipeId(r.id || null); setDeleteRecipeName(r.name); setIsDeleteModalOpen(true); }} className="p-1.5 bg-slate-50 border border-slate-200 text-slate-400 hover:text-red-500 hover:bg-red-50 hover:border-red-200 rounded-lg transition-all" title="Eliminar"><Trash2 size={13} /></button>
                                                        </div>
                                                    </div>

                                                    {/* Recipe name */}
                                                    <h3 className="text-[13px] font-bold text-slate-800 tracking-tight leading-tight uppercase group-hover:text-indigo-700 transition-colors mb-2 truncate">{r.name}</h3>

                                                    {/* Product reference */}
                                                    <div className={`rounded-xl px-3 py-2 mb-3 flex items-center gap-2.5 border ${isSE ? 'bg-amber-50/40 border-amber-100' : 'bg-indigo-50/40 border-indigo-100'}`}>
                                                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                                                            {isSE ? <Layers size={12} /> : <Zap size={12} />}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-[10px] font-bold text-slate-700 tracking-tight truncate uppercase leading-tight">{r.product_name || r.input_name || 'Sin vincular'}</p>
                                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">{r.product_sku || r.input_sku || 'Sin referencia SKU'}</p>
                                                        </div>
                                                    </div>

                                                    {/* Cost + Batch */}
                                                    <div className="flex items-end justify-between">
                                                        <div>
                                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-[0.15em] mb-0.5">Costo Unit.</p>
                                                            <div className="flex items-baseline gap-0.5">
                                                                <span className="text-xl font-bold text-slate-900 tracking-tighter leading-none">{fmtCost(r.cost_per_unit).split(',')[0]}</span>
                                                                <span className="text-[10px] font-bold text-slate-400">,{fmtCost(r.cost_per_unit).split(',')[1]}</span>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Lote</p>
                                                            <div className="flex items-center gap-1 justify-end">
                                                                <span className="text-[11px] font-bold text-slate-700">{r.qty_produced}</span>
                                                                <span className="text-[8px] font-bold text-slate-400 uppercase">unid.</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>

                            <div className="bg-white rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                                <Pagination 
                                    pagination={recipesPagination} 
                                    onPageChange={(page: number) => setRecipesPagination(p => ({ ...p, page }))} 
                                />
                            </div>
                        </div>
                    )}


                    {/* ================================== TAB MANO DE OBRA ================================== */}
                    {activeTab === 'labor' && (
                        <div className="space-y-12 animate-in slide-in-from-bottom-4 duration-500 pb-12">
                            {/* Labor Operations Section */}
                            <section className="bg-white rounded-[2.5rem] shadow-2xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                                <div className="p-4 md:p-8 border-b border-slate-50 flex flex-col xl:flex-row xl:items-center justify-between gap-4 md:gap-6 bg-slate-50/30">
                                    <div className="flex items-center gap-3 md:gap-4">
                                        <div className="w-10 h-10 md:w-12 md:h-12 shrink-0 bg-slate-900 rounded-xl md:rounded-2xl flex items-center justify-center text-white shadow-lg shadow-slate-200">
                                            <Users size={20} className="md:w-6 md:h-6" />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-[clamp(1.1rem,4vw,1.4rem)] md:text-lg font-bold text-slate-800 tracking-tight uppercase truncate">Mano de Obra</h3>
                                            <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 truncate">Operaciones y costos de transformación</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-col md:flex-row md:items-center gap-3 w-full xl:w-auto">
                                        <div className="flex bg-slate-50 p-1 md:p-1.5 rounded-xl border border-slate-100 shadow-inner w-full md:w-auto overflow-x-auto no-scrollbar">
                                            <div className="relative group w-full md:w-[250px] shrink-0 mr-2">
                                                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={14} />
                                                <input
                                                    type="text"
                                                    placeholder="Filtrar..."
                                                    className="w-full pl-9 pr-3 h-10 bg-white border border-slate-100 rounded-lg text-[12px] md:text-[10px] font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all uppercase tracking-tight placeholder:text-sm md:placeholder:text-[10px]"
                                                    value={searchLabor}
                                                    onChange={e => setSearchLabor(e.target.value)}
                                                />
                                            </div>
                                            <select 
                                                className="bg-white border border-slate-100 rounded-lg text-[10px] md:text-[9px] font-bold uppercase px-3 h-10 outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm shrink-0"
                                                value={laborTypeFilter}
                                                onChange={e => setLaborTypeFilter(e.target.value)}
                                            >
                                                <option value="Todos">TIPO: TODOS</option>
                                                <option value="Interno">MOD INTERNO</option>
                                                <option value="Externo">TALLER EXT.</option>
                                            </select>
                                        </div>
                                        <button
                                            onClick={() => { setLaborForm({ name: '', code: '', type: 'Interno', sector_id: null, provider_id: null, cost_type: 'hour', cost: 0, unit: 'hora', notes: '', active: true }); setIsLaborModalOpen(true); }}
                                            className="w-full md:w-auto justify-center bg-indigo-600 text-white px-6 h-10 md:h-[3.25rem] rounded-xl md:rounded-[1.25rem] font-bold text-xs uppercase tracking-[0.1em] shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap flex items-center gap-2 shrink-0"
                                        >
                                            <Plus size={18} /> NUEVA OPERACIÓN
                                        </button>
                                    </div>
                                </div>
                                {/* Mobile Operaciones Feed */}
                                <div className="md:hidden space-y-4 p-4">
                                    {laborOperations.length === 0 ? (
                                        <div className="py-20 text-center text-slate-300 font-bold italic">Sin procesos definidos</div>
                                    ) : (
                                        laborOperations.map(labor => {
                                            const isExpanded = expandedCardId === labor.id;
                                            return (
                                                <div key={labor.id} className="bg-white rounded-[2rem] border shadow-sm overflow-hidden transition-all duration-300">
                                                    <div 
                                                        onClick={() => setExpandedCardId(isExpanded ? null : labor.id!)}
                                                        className="p-4 md:p-5 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                                                    >
                                                        <div className="flex items-center gap-4 min-w-0">
                                                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold transition-transform ${isExpanded ? 'scale-110 shadow-lg' : ''} ${labor.type === 'Interno' ? 'bg-blue-600 text-white shadow-lg shadow-blue-100' : 'bg-amber-600 text-white shadow-lg shadow-amber-100'}`}>
                                                                {labor.type === 'Interno' ? <Users size={22} /> : <Zap size={22} />}
                                                            </div>
                                                            <div className="flex flex-col min-w-0">
                                                                <span className="font-bold text-[13px] uppercase tracking-tighter text-slate-800 truncate">{labor.name}</span>
                                                                <div className="flex items-center gap-2 mt-0.5">
                                                                    <span className="text-[10px] font-bold text-slate-400 font-mono tracking-tighter">{labor.code || 'S/C'}</span>
                                                                    <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-widest border ${labor.type === 'Interno' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-amber-50 text-amber-600 border-amber-200'}`}>
                                                                        {labor.type}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <ChevronDown size={14} className={`text-slate-300 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                                    </div>

                                                    <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                                        <div className="overflow-hidden">
                                                            <div className="p-4 md:p-5 pt-0 md:pt-0 border-t border-slate-50 space-y-4">
                                                                <div className="grid grid-cols-2 gap-4 mt-4">
                                                                      <div className="bg-slate-50 p-3 rounded-2xl">
                                                                          <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Sector Asignado</span>
                                                                          <div className="flex items-center gap-2">
                                                                              {labor.type === 'Externo' ? <Truck size={12} className="text-amber-500" /> : <Building2 size={12} className="text-slate-400" />}
                                                                              <span className="text-[10px] font-bold text-slate-600 uppercase truncate">{labor.type === 'Externo' ? labor.provider_name : (labor.sector_name || 'SIN ASIGNAR')}</span>
                                                                          </div>
                                                                      </div>
                                                                    <div className="bg-slate-900 p-3 rounded-2xl text-white">
                                                                        <span className="text-[8px] font-bold text-white/40 uppercase tracking-widest block mb-1">Costo Unitario</span>
                                                                        <div className="flex items-end gap-1">
                                                                            <span className="text-sm font-bold text-indigo-300 font-mono">{fmtCost(labor.cost)}</span>
                                                                            <span className="text-[7px] font-bold text-white/40 uppercase mb-0.5">/ {labor.cost_type === 'hour' ? 'hr' : 'un'}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <div className="p-4 bg-slate-50 rounded-2xl">
                                                                    <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Responsable / Proveedor</span>
                                                                    <p className="text-[10px] font-bold text-slate-600 uppercase">{labor.provider_name || 'PERSONAL DE PLANTA'}</p>
                                                                </div>

                                                                  <div className="flex gap-2">
                                                                      <button 
                                                                          onClick={() => { setLaborForm({ id: labor.id, name: labor.name, code: labor.code || '', type: labor.type, sector_id: labor.sector_id, provider_id: labor.provider_id, cost_type: labor.cost_type, cost: labor.cost, unit: labor.unit, notes: labor.notes || '', active: labor.active }); setIsLaborModalOpen(true); }}
                                                                          className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-bold text-[10px] uppercase tracking-widest shadow-lg flex items-center justify-center gap-2 active:scale-95 transition-transform"
                                                                      >
                                                                          <Edit2 size={14} /> Editar
                                                                      </button>
                                                                    <button 
                                                                        onClick={() => deleteLabor(labor.id!)}
                                                                        className="w-14 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100 active:scale-95 transition-transform"
                                                                    >
                                                                        <Trash2 size={18} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full border-collapse">
                                        <thead>
                                            <tr className="bg-slate-50/50 border-b border-slate-100 whitespace-nowrap">
                                                <th className="px-8 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-widest">Iden / SKU</th>
                                                <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-widest">Operación / Tarea</th>
                                                <th className="px-6 py-3 text-center text-[9px] font-bold text-slate-400 uppercase tracking-widest">Ejecución</th>
                                                  <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-widest">Sector / Prov</th>
                                                <th className="px-6 py-3 text-right text-[9px] font-bold text-slate-400 uppercase tracking-widest">Costo Unitario</th>
                                                <th className="px-8 py-3 text-right text-[9px] font-bold text-slate-400 uppercase tracking-widest">Gestión</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {laborOperations.length === 0 ? (
                                                <tr><td colSpan={6} className="py-24 text-center text-slate-200 font-bold uppercase tracking-[0.3em] text-[10px]">Sin procesos definidos</td></tr>
                                            ) : (
                                                laborOperations.map(labor => (
                                                    <tr key={labor.id} className="hover:bg-slate-50/50 transition-colors group">
                                                        <td className="px-8 py-2">
                                                            <div className="font-mono text-[10px] font-bold text-slate-400 tracking-tighter uppercase whitespace-nowrap">
                                                                {labor.code || 'S/C'}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-2">
                                                            <div className="flex flex-col">
                                                              <span className="text-[13px] font-bold text-slate-800 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">{labor.name}</span>
                                                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 opacity-70 truncate max-w-xs">{labor.provider_name || 'PERSONAL DE PLANTA'}</span>
                                                              {labor.notes && <span className="text-[8px] font-bold text-slate-400 italic mt-0.5 max-w-xs truncate">{labor.notes}</span>}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-2 text-center">
                                                            <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border shadow-sm ${
                                                                labor.type === 'Interno' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                                                            }`}>
                                                                {labor.type}
                                                            </span>
                                                        </td>
                                                          <td className="px-6 py-2">
                                                              <div className="flex items-center gap-2">
                                                                  {labor.type === 'Externo' ? <Truck size={14} className="text-amber-500" /> : <Building size={14} className="text-slate-300" />}
                                                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{labor.type === 'Externo' ? labor.provider_name : (labor.sector_name || 'SIN ASIGNAR')}</span>
                                                              </div>
                                                          </td>
                                                        <td className="px-6 py-2 text-right">
                                                            <div className="flex flex-col items-end">
                                                                <span className="text-[13px] font-bold text-slate-900 tracking-tighter">{fmtCost(labor.cost)}</span>
                                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 opacity-60">Por {labor.cost_type === 'hour' ? 'Hora' : (labor.unit || 'unidad')}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-8 py-2 text-right">
                                                            <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all">
                                                                <button onClick={() => { setLaborForm({ id: labor.id, name: labor.name, code: labor.code || '', type: labor.type, sector_id: labor.sector_id, provider_id: labor.provider_id, cost_type: labor.cost_type, cost: labor.cost, unit: labor.unit, notes: labor.notes || '', active: labor.active }); setIsLaborModalOpen(true); }} className="p-2 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 rounded-xl shadow-sm transition-all"><Edit2 size={15} /></button>
                                                                <button onClick={() => deleteLabor(labor.id!)} className="p-2 bg-white border border-slate-100 text-slate-400 hover:text-red-500 rounded-xl shadow-sm transition-all"><Trash2 size={15} /></button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="bg-slate-50/30">
                                    <Pagination 
                                        pagination={laborPagination} 
                                        onPageChange={(page: number) => setLaborPagination(p => ({ ...p, page }))} 
                                    />
                                </div>
                            </section>
                        </div>
                    )}


                    {/* ================================== TAB ÓRDENES ================================== */}
                    {activeTab === 'orders' && (
                        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500 pb-12">
                            {/* Toolbar */}
                            <div className="p-4 md:p-8 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6 bg-slate-50/30">
                                <div className="flex flex-col md:flex-row md:items-center gap-4 flex-1">
                                    <div className="relative group w-full md:max-w-md shrink-0">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                        <input
                                            type="text"
                                            placeholder="Buscar órdenes por ID..."
                                            className="w-full pl-10 pr-4 h-10 md:py-4 bg-white md:bg-slate-50 border border-slate-200 md:border-slate-100 rounded-xl md:rounded-[1.25rem] text-[12px] md:text-[11px] font-bold shadow-sm md:shadow-inner outline-none focus:ring-2 focus:ring-indigo-500 transition-all uppercase tracking-tight placeholder:text-sm md:placeholder:text-[11px]"
                                            value={searchOrders}
                                            onChange={e => { setSearchOrders(e.target.value); setOrdersPagination(p => ({ ...p, page: 1 })); }}
                                        />
                                    </div>
                                        <div className="flex bg-slate-50 p-1.5 rounded-xl md:rounded-[1.25rem] border border-slate-100 shadow-inner overflow-x-auto whitespace-nowrap no-scrollbar w-full md:w-auto">
                                            {['Todas', 'Planificada', 'Reservada', 'En Proceso', 'Completada', 'Cancelada'].map(st => (
                                                <button
                                                    key={st}
                                                    onClick={() => { setStatusFilter(st); setOrdersPagination(p => ({ ...p, page: 1 })); }}
                                                    className={`px-4 md:px-5 py-2 md:py-2.5 rounded-lg md:rounded-xl text-[9px] md:text-[10px] font-bold tracking-widest uppercase transition-all shrink-0 ${
                                                        statusFilter === st 
                                                        ? 'bg-slate-900 text-white shadow-md md:shadow-lg' 
                                                        : 'text-slate-400 hover:text-indigo-600 hover:bg-white'
                                                    }`}
                                                >
                                                    {st}
                                                </button>
                                            ))}
                                        </div>
                                </div>
                                <button
                                    onClick={() => { setOrderForm({}); setOrderItemsToAdd([]); setParentOrderId(null); setTempOrderItem({ recipeid: 0, qty_requested: 1 }); fetchData(); setIsOrderModalOpen(true); }}
                                    className="w-full md:w-auto justify-center bg-indigo-600 text-white px-6 h-10 md:h-[3.25rem] rounded-xl md:rounded-[1.25rem] font-bold text-xs uppercase tracking-[0.1em] shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap flex items-center gap-2 shrink-0"
                                >
                                    <Plus size={18} /> <span className="max-[380px]:hidden">NUEVA ORDEN</span><span className="hidden min-[381px]:inline md:hidden">NUEVA ORDEN</span><span className="hidden md:inline">NUEVA ORDEN DE PRODUCCIÓN</span>
                                </button>
                            </div>

                            {/* MOBILE VIEW: PRODUCTION CARDS */}
                            <div className="md:hidden space-y-4 mb-6">
                                {orders.filter(o => !o.parent_order_id).map(o => {
                                    const isExpanded = expandedCardId === o.id;
                                    const statusSt = {
                                        'Planificada': 'bg-slate-100 text-slate-600',
                                        'Reservada': 'bg-indigo-50 text-indigo-600',
                                        'En Proceso': 'bg-amber-50 text-amber-600',
                                        'Completada': 'bg-emerald-50 text-emerald-600',
                                        'Cancelada': 'bg-rose-50 text-rose-600'
                                    }[o.status] || 'bg-slate-50';
                                    
                                    return (
                                        <div key={o.id} className="bg-white rounded-[2rem] border shadow-sm overflow-hidden transition-all duration-300" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                                            <div 
                                                onClick={() => setExpandedCardId(isExpanded ? null : o.id)}
                                                className="p-4 md:p-5 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                                            >
                                                <div className="flex items-center gap-4">
                                                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-xs ${statusSt}`}>
                                                        #{o.id}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-[13px] uppercase tracking-tighter truncate w-full" style={{ color: 'var(--text-primary)' }}>
                                                            {o.items?.[0]?.recipe_name || o.recipe_name || 'Nueva Orden'}
                                                        </span>
                                                        <span className={`text-[9px] font-bold uppercase tracking-widest mt-0.5 px-2 py-0.5 rounded-full w-fit ${statusSt}`}>
                                                            {o.status}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                                                    <ChevronDown size={20} style={{ color: 'var(--text-secondary)' }} />
                                                </div>
                                            </div>

                                            <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                                <div className="overflow-hidden">
                                                    <div className="p-4 md:p-5 pt-0 md:pt-0 space-y-4 md:space-y-5 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                                        <div className="grid grid-cols-2 gap-4 mt-4">
                                                            <div className="space-y-1">
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Fecha</p>
                                                                <p className="text-[11px] font-bold text-slate-700">
                                                                    {new Date(o.createdat).toLocaleDateString()}
                                                                </p>
                                                            </div>
                                                            <div className="space-y-1">
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Cantidades</p>
                                                                <p className="text-[11px] font-bold text-slate-700">
                                                                    {o.qty_requested} → {o.qty_produced || '—'}
                                                                </p>
                                                            </div>
                                                            <div className="col-span-2 space-y-1">
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Costo Estimado</p>
                                                                <p className="text-sm font-bold text-indigo-600">{fmtCost(o.cost_estimated)}</p>
                                                            </div>
                                                        </div>

                                                        {/* Actions Footer */}
                                                        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                                            <button onClick={(e) => { e.stopPropagation(); viewOrderComposition(o); }} className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm">
                                                                <Eye size={20} />
                                                            </button>
                                                            {o.status === 'Planificada' && (
                                                                <button onClick={(e) => { e.stopPropagation(); reserveOrder(o.id); }} className="px-6 py-3 bg-indigo-600 text-white rounded-2xl font-bold text-[10px] uppercase shadow-md">RESERVAR</button>
                                                            )}
                                                              {o.status === 'En Proceso' && (
                                                                  <button onClick={(e) => { 
                                                                      e.stopPropagation(); 
                                                                      setCompleteOrderId(o.id); 
                                                                      setItemsToProduce((o.items || []).map((it: any) => ({
                                                                          recipeid: it.recipeid,
                                                                          recipe_name: it.recipe_name,
                                                                          qty_requested: it.qty_requested,
                                                                          qty_produced: it.qty_requested
                                                                      })));
                                                                      setIsCompleteModalOpen(true); 
                                                                  }} className="px-6 py-3 bg-emerald-600 text-white rounded-2xl font-bold text-[10px] uppercase shadow-md">TERMINAR</button>
                                                              )}
                                                            <button onClick={(e) => { e.stopPropagation(); cancelOrder(o.id); }} className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center shadow-sm">
                                                                <X size={20} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="hidden md:block bg-white rounded-[2.5rem] shadow-2xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse">
                                        <thead>
                                            <tr className="bg-slate-800 whitespace-nowrap">
                                                <th className="px-6 py-5 text-left text-[9px] font-bold text-slate-300 uppercase tracking-widest">OP #</th>
                                                <th className="px-5 py-5 text-left text-[9px] font-bold text-slate-300 uppercase tracking-widest">Fecha</th>
                                                <th className="px-5 py-5 text-left text-[9px] font-bold text-slate-300 uppercase tracking-widest">Composición / BOM</th>
                                                <th className="px-5 py-5 text-center text-[9px] font-bold text-slate-300 uppercase tracking-widest">Cant (Sol / Prod)</th>
                                                <th className="px-5 py-5 text-right text-[9px] font-bold text-slate-300 uppercase tracking-widest">Costo Est.</th>
                                                <th className="px-5 py-5 text-center text-[9px] font-bold text-slate-300 uppercase tracking-widest">Estado</th>
                                                <th className="px-6 py-5 text-right text-[9px] font-bold text-slate-300 uppercase tracking-widest">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {orders.length === 0 ? (
                                                <tr><td colSpan={7} className="py-24 text-center text-slate-300 font-bold uppercase tracking-[0.3em] text-[10px]">Sin órdenes en el periodo seleccionado</td></tr>
                                            ) : (() => {
                                                const stStyles: any = {
                                                    'Planificada': 'bg-slate-200/80 text-slate-700 border-slate-300',
                                                    'Reservada': 'bg-indigo-100 text-indigo-700 border-indigo-200',
                                                    'En Proceso': 'bg-amber-100 text-amber-700 border-amber-200',
                                                    'Completada': 'bg-emerald-100 text-emerald-700 border-emerald-200',
                                                    'Cancelada': 'bg-rose-100 text-rose-700 border-rose-200'
                                                };

                                                let rowIndex = 0;
                                                const renderRowContent = (order: any, isRowChild = false) => {
                                                    const orderHasChildren = Number((order as any).sub_orders_count) > 0;
                                                    const orderShowChildren = expandedOrders.includes(order.id);
                                                    const currentRowIndex = rowIndex++;
                                                    const isEven = currentRowIndex % 2 === 0;
                                                    const costEstimated = order.cost_estimated ? Number(order.cost_estimated) : 0;
                                                    const reservationCount = Number(order.reservation_count || 0);

                                                    return (
                                                        <tr key={order.id} className={`${isRowChild ? 'bg-amber-50/50 border-l-4 border-l-amber-300' : isEven ? 'bg-white' : 'bg-slate-50/80'} hover:bg-indigo-50/40 transition-colors group border-b border-slate-100`}>
                                                            <td className="px-6 py-4">
                                                                <div className="flex items-center gap-2">
                                                                      {!isRowChild && orderHasChildren ? (
                                                                          <button 
                                                                              onClick={async () => {
                                                                                  if (orderShowChildren) {
                                                                                      setExpandedOrders(prev => prev.filter(id => id !== order.id));
                                                                                  } else {
                                                                                      setExpandedOrders(prev => [...prev, order.id]);
                                                                                      if (!subOrdersCache[order.id]) {
                                                                                          try {
                                                                                              const res = await api.get(`/production/orders/${order.id}/sub-orders`);
                                                                                              setSubOrdersCache(prev => ({...prev, [order.id]: res.data}));
                                                                                          } catch (e) {}
                                                                                      }
                                                                                  }
                                                                              }}
                                                                              className={`p-1.5 rounded-lg border transition-all ${
                                                                                  orderShowChildren ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-400 border-slate-200 hover:text-indigo-600 hover:border-indigo-300'
                                                                              }`}
                                                                          >
                                                                              {orderShowChildren ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                                          </button>
                                                                    ) : isRowChild ? (
                                                                        <div className="w-5 h-5 border-l-2 border-b-2 border-amber-300 rounded-bl-lg ml-1 shrink-0" />
                                                                    ) : (
                                                                        <div className="w-6 shrink-0" />
                                                                    )}
                                                                    <span className={`px-3 py-1.5 rounded-lg text-[11px] font-bold font-mono tracking-tighter ${
                                                                        isRowChild ? 'bg-amber-100 text-amber-700 border border-amber-200' : 'bg-slate-200 text-slate-700 border border-slate-300'
                                                                    }`}>
                                                                        #{order.id}
                                                                    </span>
                                                                    {reservationCount > 0 && (
                                                                        <span className="bg-indigo-100 text-indigo-700 text-[8px] font-bold px-1.5 py-0.5 rounded border border-indigo-200 uppercase">
                                                                            {reservationCount} Res
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-5 py-4 text-[11px] font-bold text-slate-600 uppercase tracking-tight whitespace-nowrap">
                                                                {(() => {
                                                                    const dateVal = order.createdat || order.created_at || order.createdAt || order.date;
                                                                    if (!dateVal) return '—';
                                                                    const d = new Date(dateVal);
                                                                    return isNaN(d.getTime()) ? 'Invalid' : d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
                                                                })()}
                                                            </td>
                                                            <td className="px-5 py-4">
                                                                <div className="flex flex-col max-w-[300px]">
                                                                    {order.items && order.items.length > 0 ? (
                                                                        <div className="space-y-1">
                                                                            {order.items.map((it: any, idx: number) => (
                                                                                <div key={idx} className="flex flex-col">
                                                                                    <span className="text-[13px] font-bold text-slate-900 uppercase tracking-tighter flex items-center gap-1.5 leading-tight">
                                                                                        {isRowChild && <Layers size={12} className="text-amber-500 shrink-0" />}
                                                                                        {it.recipe_name}
                                                                                    </span>
                                                                                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">{it.product_name || 'Sin vincular'}</span>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    ) : (
                                                                        <div className="flex flex-col">
                                                                            <span className="text-[13px] font-bold text-slate-900 uppercase tracking-tighter">{order.recipe_name}</span>
                                                                            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">{order.product_name || 'Sin vincular'}</span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-5 py-4">
                                                                <div className="flex flex-col items-center gap-1">
                                                                    {order.items && order.items.length > 0 ? (
                                                                        order.items.map((it: any, idx: number) => (
                                                                            <div key={idx} className="flex flex-col items-center gap-0.5">
                                                                                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-lg border border-slate-200">
                                                                                    <span className="text-[12px] font-bold text-slate-700">{it.qty_requested}</span>
                                                                                    <ArrowRight size={12} className="text-slate-400" />
                                                                                    <span className={`text-[12px] font-bold ${it.qty_produced !== null ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                                                        {it.qty_produced !== null ? Number(it.qty_produced) - Number(it.qty_rejected || 0) : '—'}
                                                                                    </span>
                                                                                </div>
                                                                                {Number(it.qty_rejected) > 0 && (
                                                                                    <span className="text-[8px] font-bold text-rose-500 bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded-md uppercase tracking-widest mt-0.5">
                                                                                        {it.qty_rejected} Rechazados
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        ))
                                                                    ) : (
                                                                        <div className="flex flex-col items-center gap-0.5">
                                                                            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-lg border border-slate-200">
                                                                                <span className="text-[12px] font-bold text-slate-700">{order.qty_requested}</span>
                                                                                <ArrowRight size={12} className="text-slate-400" />
                                                                                <span className={`text-[12px] font-bold ${order.qty_produced !== null ? 'text-emerald-600' : 'text-slate-400'}`}>
                                                                                    {order.qty_produced !== null ? Number(order.qty_produced) - Number(order.qty_rejected || 0) : '—'}
                                                                                </span>
                                                                            </div>
                                                                            {Number(order.qty_rejected) > 0 && (
                                                                                <span className="text-[8px] font-bold text-rose-500 bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded-md uppercase tracking-widest mt-0.5">
                                                                                    {order.qty_rejected} Rechazados
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-5 py-4 text-right whitespace-nowrap">
                                                                <div className="flex flex-col items-end">
                                                                    <span className="text-[13px] font-bold text-slate-800 tracking-tighter">{costEstimated > 0 ? fmtCost(costEstimated) : '—'}</span>
                                                                    {order.cost_real && Number(order.cost_real) > 0 && (
                                                                        <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider mt-0.5">Real: {fmtCost(Number(order.cost_real))}</span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-5 py-4 text-center">
                                                                <div className="flex flex-col gap-1.5 items-center">
                                                                    <span className={`inline-flex items-center px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest border ${stStyles[order.status] || stStyles['Planificada']}`}>
                                                                        {order.status}
                                                                    </span>
                                                                    {!isRowChild && orderHasChildren && (
                                                                        <span className={`text-[8px] font-bold flex items-center gap-1 px-2 py-0.5 rounded border ${order.pending_sub_orders > 0 ? 'text-amber-600 bg-amber-50 border-amber-200' : 'text-emerald-600 bg-emerald-50 border-emerald-200'}`}>
                                                                            {order.pending_sub_orders > 0 ? <Zap size={9} /> : <Check size={9} />}
                                                                            {order.pending_sub_orders > 0 ? `${order.pending_sub_orders} SUB-OP` : 'LISTOS'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-6 py-4 text-right whitespace-nowrap">
                                                                <div className="flex justify-end gap-1.5">
                                                                    <button onClick={() => viewOrderComposition(order)} className="p-2 bg-indigo-50 border border-indigo-100 text-indigo-600 hover:bg-indigo-100 rounded-lg transition-all" title="Ver Detalles"><Eye size={15} /></button>
                                                                    {order.status !== 'Completada' && order.status !== 'Cancelada' && (
                                                                        <>
                                                                            {order.status === 'Planificada' && (
                                                                                <button onClick={() => reserveOrder(order.id)} className="px-3 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all text-[9px] font-bold uppercase tracking-wide shadow-sm">RESERVAR</button>
                                                                            )}
                                                                            {(order.status === 'Planificada' || order.status === 'Reservada') && (
                                                                                <button 
                                                                                    onClick={() => startOrder(order.id)} 
                                                                                    className="bg-amber-500 text-white hover:bg-amber-600 shadow-sm px-3 py-2 rounded-lg text-[9px] font-bold uppercase tracking-wide"
                                                                                >
                                                                                    INICIAR
                                                                                </button>
                                                                            )}
                                                                            {order.status === 'En Proceso' && (
                                                                                <button onClick={() => {
                                                                                    setCompleteOrderId(order.id);
                                                                                    setItemsToProduce((order.items || []).map((it: any) => ({
                                                                                        recipeid: it.recipeid,
                                                                                        recipe_name: it.recipe_name,
                                                                                        qty_requested: it.qty_requested,
                                                                                        qty_produced: it.qty_requested
                                                                                    })));
                                                                                    setIsCompleteModalOpen(true);
                                                                                }} className="px-3 py-2 bg-emerald-600 text-white rounded-lg shadow-sm hover:bg-emerald-700 transition-all font-bold text-[9px] uppercase tracking-wide">TERMINAR</button>
                                                                            )}
                                                                            <button onClick={() => cancelOrder(order.id)} className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200 rounded-lg transition-all"><X size={15} /></button>
                                                                        </>
                                                                    )}
                                                                    {order.status === 'Completada' && !order.quality_approved && (
                                                                        <button onClick={() => {
                                                                            setQaOrderId(order.id);
                                                                            setItemsToQA((order.items || []).map((it: any) => ({
                                                                                recipeid: it.recipe_id || it.recipeid,
                                                                                recipe_name: it.recipe_name,
                                                                                qty_produced: it.qty_produced || it.qty_requested,
                                                                                qty_rejected: 0
                                                                            })));
                                                                            setIsQAModalOpen(true);
                                                                        }} className="px-3 py-2 bg-indigo-100 text-indigo-700 rounded-lg shadow-sm hover:bg-indigo-600 hover:text-white transition-all font-bold text-[9px] uppercase tracking-wide">APROBAR QA</button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                };

                                                const renderedIds = new Set();
                                                return orders.filter(o => !o.parent_order_id).flatMap(o => {
                                                    if (renderedIds.has(o.id)) return [];
                                                    
                                                    const rowContent = renderRowContent(o);
                                                    renderedIds.add(o.id);
                                                    
                                                    const isOrderExpanded = expandedOrders.includes(o.id);
                                                    const children = subOrdersCache[o.id] || [];
                                                    const childrenRows = isOrderExpanded ? children.map(child => {
                                                        renderedIds.add(child.id);
                                                        return renderRowContent(child, true);
                                                    }) : [];

                                                    return [rowContent, ...childrenRows];
                                                });
                                            })()}
                                </tbody>
                            </table>
                        </div>
                        <div className="bg-slate-50/30">
                            <Pagination 
                                pagination={ordersPagination} 
                                onPageChange={(page: number) => setOrdersPagination(p => ({ ...p, page }))} 
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    )}

            {/* ======== MODALS ======== */}

            {/* INSUMO MODAL */}
            {isInputModalOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-lg p-10 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-300">
                        <div className="flex items-center gap-4 mb-8">
                            <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-100">
                                <Package size={24} />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold text-slate-800 tracking-tight">{inputForm.id ? 'Editar Recurso' : 'Nuevo Recurso'}</h2>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Gestión de insumos y materiales operativos</p>
                            </div>
                        </div>

                        <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">SKU {inputForm.id && '(Estático)'}</label>
                                    <input 
                                        type="text" 
                                        className={`w-full px-4 py-3.5 border border-slate-100 rounded-2xl font-mono text-sm tracking-tighter ${inputForm.id ? 'bg-slate-50 text-slate-400 cursor-not-allowed' : 'bg-white font-bold text-slate-700 shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all'}`}
                                        placeholder="MP-XXXXXXXX" 
                                        value={inputForm.sku || (inputForm.type === 'SE' ? 'SE-' : 'MP-')} 
                                        disabled={!!inputForm.id}
                                        onChange={e => {
                                            const val = e.target.value.toUpperCase();
                                            const prefix = inputForm.type === 'SE' ? 'SE-' : 'MP-';
                                            let content = val.replace(/^MP-|^SE-/, '').replace(/[^A-Z0-9]/g, '');
                                            if (content.length > 8) content = content.slice(0, 8);
                                            setInputForm({ ...inputForm, sku: prefix + content });
                                        }} 
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Clasificación</label>
                                    <select 
                                        className="w-full px-4 py-3.5 bg-white border border-slate-100 rounded-2xl text-[11px] font-bold uppercase tracking-tight shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none" 
                                        value={inputForm.type || 'MP'} 
                                        onChange={e => {
                                            const newType = e.target.value;
                                            const matchingWarehouse = warehouses.find(w => w.type === newType);
                                            let newSku = inputForm.sku || '';
                                            if (!inputForm.id) {
                                                const prefix = newType === 'SE' ? 'SE-' : 'MP-';
                                                const cleanContent = newSku.replace(/^MP-|^SE-/, '');
                                                newSku = prefix + cleanContent;
                                            }
                                            setInputForm({ ...inputForm, type: newType, sku: newSku, warehouse_id: matchingWarehouse ? matchingWarehouse.id : inputForm.warehouse_id });
                                        }}
                                    >
                                        <option value="MP">MATERIA PRIMA</option>
                                        <option value="SE">SEMIELABORADO</option>
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Nombre Comercial / Técnico</label>
                                <input type="text" className="w-full px-4 py-3.5 bg-white border border-slate-100 rounded-2xl text-[13px] font-bold text-slate-700 shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none" value={inputForm.name || ''} onChange={e => setInputForm({ ...inputForm, name: e.target.value })} placeholder="Ej: Hilo de Algodón Peinado 24/1" />
                            </div>

                            <div className="grid grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Almacén / Depósito</label>
                                    <select className="w-full px-4 py-3.5 bg-white border border-slate-100 rounded-2xl text-[11px] font-bold uppercase tracking-tight shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none text-slate-700" value={inputForm.warehouse_id || ''} onChange={e => setInputForm({ ...inputForm, warehouse_id: e.target.value ? Number(e.target.value) : undefined })}>
                                        <option value="">SELECCIONAR...</option>
                                        {warehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Unidad base</label>
                                    <select className="w-full px-4 py-3.5 bg-white border border-slate-100 rounded-2xl text-[11px] font-bold uppercase tracking-tight shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none text-slate-700" value={inputForm.unit || ''} onChange={e => setInputForm({ ...inputForm, unit: e.target.value })}>
                                        <option value="">SELECCIONAR...</option>
                                        {units.map((u: any) => <option key={u.id} value={u.name}>{u.name}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-4 bg-slate-50/50 p-6 rounded-[2rem] border border-slate-100">
                                <div className="space-y-1.5">
                                    <label className="text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Stock</label>
                                    <input type="number" disabled className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-400 cursor-not-allowed shadow-sm" value={inputForm.stockquantity || 0} />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[8px] font-bold text-indigo-500 uppercase tracking-[0.2em] ml-1">Min. Alerta</label>
                                    <input type="number" className="w-full bg-white border border-indigo-100 rounded-xl px-3 py-2 text-xs font-bold text-indigo-600 shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none" value={inputForm.minstock || 0} onChange={e => setInputForm({ ...inputForm, minstock: e.target.value })} />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Costo (Ref)</label>
                                    <input type="number" disabled className="w-full bg-white border border-slate-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-400 cursor-not-allowed shadow-sm" value={inputForm.cost || 0} />
                                </div>
                            </div>

                            <div className="flex items-center justify-between bg-slate-50 p-4 rounded-[1.5rem] border border-slate-100">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 bg-white border border-slate-200 rounded-lg flex items-center justify-center text-slate-400">
                                        <AlertTriangle size={16} />
                                    </div>
                                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-widest">Permitir Stock Negativo</span>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input type="checkbox" className="sr-only peer" checked={inputForm.allow_negative_stock || false} onChange={e => setInputForm({ ...inputForm, allow_negative_stock: e.target.checked })} />
                                    <div className="w-12 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                                </label>
                            </div>

                            <div className="flex gap-4 pt-4">
                                <button onClick={() => setIsInputModalOpen(false)} className="flex-1 px-6 py-4 bg-slate-50 text-slate-400 hover:text-slate-600 rounded-2xl font-bold text-[11px] uppercase tracking-widest transition-all">Cancelar</button>
                                <button onClick={saveInput} className="flex-[2] px-6 py-4 bg-slate-900 text-white rounded-2xl font-bold text-[11px] uppercase tracking-widest shadow-xl shadow-slate-200 hover:bg-slate-800 transition-all active:scale-[0.98]">Guardar Cambios</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* RECIPE MODAL */}
            {isRecipeModalOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-4xl p-10 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-300 max-h-[90vh] overflow-y-auto custom-scrollbar">
                        <div className="flex items-center justify-between mb-10">
                            <div className="flex items-center gap-4">
                                <div className="w-14 h-14 bg-slate-900 rounded-[1.5rem] flex items-center justify-center text-white shadow-xl shadow-slate-200">
                                    <BookOpen size={28} />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Estructura de Receta (BOM)</h2>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Ingeniería de producto y costos de transformación</p>
                                </div>
                            </div>
                            <div className="flex flex-col items-end">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Costo Estimado Lote</span>
                                <span className="text-2xl font-bold text-indigo-600 tracking-tighter">
                                    {fmtCost((recipeForm.items?.reduce((acc: number, it: any) => acc + (Number(it.quantity || 0) * Number(it.cost || 0)), 0) || 0) + (recipeForm.labor?.reduce((acc: number, lb: any) => acc + (Number(lb.quantity || 0) * Number(lb.labor_unit_cost || 0)), 0) || 0))}
                                </span>
                            </div>
                        </div>

                        <div className="space-y-8">
                            <div className="grid grid-cols-2 gap-4 p-2 bg-slate-50 rounded-[2rem] border border-slate-100">
                                <button 
                                    onClick={() => setRecipeForm({ ...recipeForm, recipe_type: 'PT', variantid: null, input_id: undefined })}
                                    className={`flex flex-col items-center justify-center p-6 rounded-[1.5rem] transition-all duration-300 ${recipeForm.recipe_type === 'PT' ? 'bg-white shadow-xl shadow-slate-200 ring-1 ring-slate-100' : 'text-slate-400 hover:text-slate-600'}`}
                                >
                                    <span className={`text-[11px] font-bold uppercase tracking-widest ${recipeForm.recipe_type === 'PT' ? 'text-indigo-600' : ''}`}>Producto Terminado</span>
                                    <span className="text-[9px] font-bold mt-1 opacity-60">Vincular a catálogo de ventas</span>
                                </button>
                                <button 
                                    onClick={() => setRecipeForm({ ...recipeForm, recipe_type: 'SE', variantid: null, input_id: undefined })}
                                    className={`flex flex-col items-center justify-center p-6 rounded-[1.5rem] transition-all duration-300 ${recipeForm.recipe_type === 'SE' ? 'bg-white shadow-xl shadow-slate-200 ring-1 ring-slate-100' : 'text-slate-400 hover:text-slate-600'}`}
                                >
                                    <span className={`text-[11px] font-bold uppercase tracking-widest ${recipeForm.recipe_type === 'SE' ? 'text-amber-600' : ''}`}>Componente (SE)</span>
                                    <span className="text-[9px] font-bold mt-1 opacity-60">Receta para insumo intermedio</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <div className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Denominación Estratégica</label>
                                        <input type="text" className="w-full px-5 py-4 bg-white border border-slate-100 rounded-[1.5rem] text-[13px] font-bold text-slate-700 shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none" value={recipeForm.name || ''} onChange={e => setRecipeForm({ ...recipeForm, name: e.target.value })} placeholder="Ej: Remera Jersey Algodón - Talle M" />
                                    </div>

                                    {recipeForm.recipe_type === 'PT' ? (
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest ml-1 flex items-center gap-2">Vínculo con Catálogo <ArrowRight size={10} /></label>
                                            {!recipeForm.variantid ? (
                                                <div className="relative group">
                                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                                                    <input type="text" placeholder="Buscar por SKU o Nombre..." className="w-full pl-11 pr-5 py-4 bg-white border border-slate-100 rounded-[1.5rem] text-[12px] font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all uppercase" value={recipeSearch} onChange={e => { setRecipeSearch(e.target.value); searchVariants(e.target.value); }} />
                                                    {variants.length > 0 && (
                                                        <div className="absolute top-full mt-2 left-0 right-0 bg-white border border-slate-100 shadow-2xl rounded-[1.5rem] z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                                                            {variants.map(v => (
                                                                <button key={v.id} onClick={() => { setRecipeForm({ ...recipeForm, variantid: v.variant_id, product_name: v.name }); setVariants([]); setRecipeSearch(''); }} className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0 group/item">
                                                                    <div className="text-left">
                                                                        <div className="text-[12px] font-bold text-slate-800 uppercase tracking-tight">{v.name}</div>
                                                                        <div className="text-[9px] font-bold text-slate-400 font-mono tracking-tighter mt-0.5">{v.sku ? `${v.sku}-${v.color_code}-${v.size_code}` : 'S/SKU'}</div>
                                                                    </div>
                                                                    <Plus size={14} className="text-slate-300 group-hover/item:text-indigo-500 group-hover/item:translate-x-1 transition-all" />
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-between bg-indigo-50/50 p-4 rounded-[1.5rem] border border-indigo-100 animate-in zoom-in-95">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-indigo-600 shadow-sm border border-indigo-100">
                                                            <Package size={20} />
                                                        </div>
                                                        <span className="text-[12px] font-bold text-indigo-900 uppercase tracking-tight">{recipeForm.product_name}</span>
                                                    </div>
                                                    <button onClick={() => setRecipeForm({ ...recipeForm, variantid: null, product_name: '' })} className="text-[9px] font-bold text-rose-500 hover:text-rose-600 uppercase tracking-widest px-3 py-1.5 hover:bg-rose-50 rounded-lg transition-all">Cambiar</button>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-amber-600 uppercase tracking-widest ml-1 flex items-center gap-2">Vínculo con Insumo SE <ArrowRight size={10} /></label>
                                            {!recipeForm.input_id ? (
                                                <select 
                                                    className="w-full px-5 py-4 bg-white border border-slate-100 rounded-[1.5rem] text-[11px] font-bold uppercase tracking-tight shadow-sm focus:ring-2 focus:ring-amber-500 transition-all outline-none" 
                                                    value=""
                                                    onChange={e => {
                                                        const se = semielaborados.find(s => s.id === Number(e.target.value));
                                                        setRecipeForm({ ...recipeForm, input_id: Number(e.target.value), name: se?.name || recipeForm.name });
                                                    }}
                                                >
                                                    <option value="">SELECCIONAR SEMIELABORADO...</option>
                                                    {semielaborados.map(se => <option key={se.id} value={se.id}>{se.name}</option>)}
                                                </select>
                                            ) : (
                                                <div className="flex items-center justify-between bg-amber-50/50 p-4 rounded-[1.5rem] border border-amber-100 animate-in zoom-in-95">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-amber-600 shadow-sm border border-amber-100">
                                                            <Layers size={20} />
                                                        </div>
                                                        <span className="text-[12px] font-bold text-amber-900 uppercase tracking-tight">{semielaborados.find(s => s.id === recipeForm.input_id)?.name}</span>
                                                    </div>
                                                    <button onClick={() => setRecipeForm({ ...recipeForm, input_id: undefined })} className="text-[9px] font-bold text-rose-500 hover:text-rose-600 uppercase tracking-widest px-3 py-1.5 hover:bg-rose-50 rounded-lg transition-all">Cambiar</button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="bg-slate-900 p-8 rounded-[2rem] text-white flex flex-col justify-center items-center text-center relative overflow-hidden shadow-2xl shadow-slate-200">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em] mb-4">Lote Base de Producción</label>
                                    <div className="flex items-center gap-4">
                                        <input 
                                            type="text" 
                                            className="w-32 bg-white/10 border border-white/10 rounded-[1.5rem] px-6 py-4 text-3xl font-bold text-white text-center shadow-inner focus:ring-2 focus:ring-indigo-500 transition-all outline-none" 
                                            value={recipeForm.qty_produced || ''} 
                                            onChange={e => setRecipeForm({ ...recipeForm, qty_produced: e.target.value.replace(/[^0-9.,]/g, '').replace(',', '.') })} 
                                        />
                                        <div className="text-left"><div className="text-[11px] font-bold uppercase tracking-widest text-indigo-400">Unidades</div></div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start">
                                {/* Componentes */}
                                <div className="space-y-4">
                                    <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-[0.2em] flex items-center gap-2 px-2"><div className="w-1.5 h-1.5 bg-indigo-600 rounded-full" /> Materiales</h3>
                                    <div className="bg-slate-50/50 rounded-[2rem] border border-slate-100 overflow-hidden">
                                        <div className="p-4 border-b border-slate-100 bg-white">
                                            <input type="text" placeholder="Agregar material..." className="w-full px-4 py-3 bg-slate-50 rounded-xl text-[10px] font-bold uppercase tracking-tight outline-none focus:ring-2 focus:ring-indigo-500 transition-all" value={componentSearch} onChange={e => setComponentSearch(e.target.value)} />
                                            {componentSearch && (
                                                <div className="absolute mt-2 bg-white border border-slate-100 shadow-2xl rounded-2xl z-50 max-h-48 overflow-y-auto w-[350px]">
                                                    {componentes.filter(c => c.name.toLowerCase().includes(componentSearch.toLowerCase())).map(mp => (
                                                        <button key={mp.id} onClick={() => { setRecipeForm({ ...recipeForm, items: [...(recipeForm.items || []), { inputid: mp.id, quantity: 1, unit: mp.unit, input_name: mp.name, cost: Number(mp.cost || 0) }] as any }); setComponentSearch(''); }} className="w-full p-3 flex items-center justify-between hover:bg-slate-50 transition-colors">
                                                            <span className="text-[11px] font-bold text-slate-700 uppercase">{mp.name}</span>
                                                            <span className="text-[8px] font-bold bg-blue-50 text-blue-600 px-2 py-1 rounded-md">Material</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="max-h-60 overflow-y-auto">
                                            <table className="w-full border-collapse">
                                                <tbody className="divide-y divide-slate-100 bg-white">
                                                    {(recipeForm.items || []).map((it, idx) => (
                                                        <tr key={idx} className="group/row">
                                                            <td className="p-4"><span className="text-[12px] font-bold text-slate-800 uppercase">{it.input_name || it.child_recipe_name}</span></td>
                                                            <td className="p-4 w-32"><input type="text" className="w-full bg-slate-50 border border-slate-100 rounded-lg px-2 py-1 text-xs font-bold text-center outline-none focus:border-indigo-500 transition-colors" value={it.quantity || ''} onChange={e => { const items = [...(recipeForm.items || [])]; items[idx].quantity = e.target.value.replace(/[^0-9.,]/g, '').replace(',', '.'); setRecipeForm({ ...recipeForm, items }); }} /></td>
                                                            <td className="p-4 w-12"><button onClick={() => { const items = [...(recipeForm.items || [])]; items.splice(idx, 1); setRecipeForm({ ...recipeForm, items }); }} className="text-slate-300 hover:text-red-500"><Trash2 size={16} /></button></td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>

                                {/* Mano de Obra */}
                                <div className="space-y-4">
                                    <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-[0.2em] flex items-center gap-2 px-2"><div className="w-1.5 h-1.5 bg-amber-500 rounded-full" /> Procesos</h3>
                                    <div className="bg-slate-50/50 rounded-[2rem] border border-slate-100 overflow-hidden">
                                        <div className="p-4 border-b border-slate-100 bg-white">
                                            <input type="text" placeholder="Agregar proceso..." className="w-full px-4 py-3 bg-slate-50 rounded-xl text-[10px] font-bold uppercase tracking-tight outline-none focus:ring-2 focus:ring-amber-500 transition-all" value={laborSearch} onChange={e => setLaborSearch(e.target.value)} />
                                            {laborSearch && (
                                                <div className="absolute mt-2 bg-white border border-slate-100 shadow-2xl rounded-2xl z-50 max-h-48 overflow-y-auto w-[350px]">
                                                    {laborOperations.filter(l => l.name.toLowerCase().includes(laborSearch.toLowerCase())).map(l => (
                                                        <button key={l.id} onClick={() => { setRecipeForm({ ...recipeForm, labor: [...(recipeForm.labor || []), { labor_id: l.id, labor_name: l.name, labor_unit_cost: l.cost, quantity: 1 }] }); setLaborSearch(''); }} className="w-full p-3 flex items-center justify-between hover:bg-slate-50 transition-colors">
                                                            <span className="text-[11px] font-bold text-slate-700 uppercase">{l.name}</span>
                                                            <span className="text-[8px] font-bold text-amber-600">{fmtCost(l.cost)}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div className="max-h-60 overflow-y-auto">
                                            <table className="w-full border-collapse">
                                                <tbody className="divide-y divide-slate-100 bg-white">
                                                    {(recipeForm.labor || []).map((lb, idx) => (
                                                        <tr key={idx} className="group/row">
                                                            <td className="p-4"><span className="text-[12px] font-bold text-slate-800 uppercase">{lb.labor_name}</span></td>
                                                            <td className="p-4 w-32"><input type="text" className="w-full bg-slate-50 border border-slate-100 rounded-lg px-2 py-1 text-xs font-bold text-center outline-none focus:border-amber-500 transition-colors" value={lb.quantity || ''} onChange={e => { const labor = [...(recipeForm.labor || [])]; labor[idx].quantity = e.target.value.replace(/[^0-9.,]/g, '').replace(',', '.') as any; setRecipeForm({ ...recipeForm, labor }); }} /></td>
                                                            <td className="p-4 w-12"><button onClick={() => { const labor = [...(recipeForm.labor || [])]; labor.splice(idx, 1); setRecipeForm({ ...recipeForm, labor }); }} className="text-slate-300 hover:text-red-500"><Trash2 size={16} /></button></td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="flex gap-4 pt-8">
                                <button onClick={() => setIsRecipeModalOpen(false)} className="flex-1 px-8 py-5 bg-slate-50 text-slate-400 hover:text-slate-600 rounded-[1.5rem] font-bold text-[12px] uppercase transition-all">Cancelar</button>
                                <button onClick={saveRecipe} className="flex-[3] px-8 py-5 bg-slate-900 text-white rounded-[1.5rem] font-bold text-[12px] uppercase shadow-2xl hover:bg-slate-800 transition-all">Confirmar Receta BOM</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* NEW ORDER MODAL */}
            {isOrderModalOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-3xl p-10 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-300 max-h-[95vh] overflow-y-auto custom-scrollbar">
                        <div className="flex items-center justify-between mb-8">
                            <div className="flex items-center gap-4">
                                <div className="w-14 h-14 bg-slate-900 rounded-[1.5rem] flex items-center justify-center text-white shadow-xl shadow-slate-200">
                                    <Factory size={28} />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
                                        {parentOrderId ? `Disparar Sub-OP para #${parentOrderId}` : 'Lanzar Orden de Producción'}
                                    </h2>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Planificación estratégica de lotes</p>
                                </div>
                            </div>
                            <div className="flex flex-col items-end">
                                {isSimulatingStock ? (
                                    <div className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-bold animate-pulse">
                                        <div className="w-2 h-2 bg-indigo-600 rounded-full animate-ping" /> VERIFICANDO DISPONIBILIDAD
                                    </div>
                                ) : insufficientStockItems.length > 0 ? (
                                    <button 
                                        onClick={() => setShowStockWarningInfo(!showStockWarningInfo)}
                                        className="flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-600 rounded-full text-[10px] font-bold hover:bg-rose-100 transition-all border border-rose-100"
                                    >
                                        <AlertTriangle size={14} /> ALERTAS DE STOCK ({insufficientStockItems.length})
                                    </button>
                                ) : orderItemsToAdd.length > 0 ? (
                                    <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-bold border border-emerald-100">
                                        <Check size={14} /> SUMINISTROS GARANTIZADOS
                                    </div>
                                ) : null}
                            </div>
                        </div>
                        
                        <div className="bg-slate-50/50 p-8 rounded-[2rem] border border-slate-100 mb-8 shadow-inner">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest ml-1">Seleccionar Estrategia (BOM)</label>
                                    <select 
                                        className="w-full px-5 py-4 bg-white border border-slate-100 rounded-[1.5rem] text-[11px] font-bold uppercase tracking-tight shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none" 
                                        value={tempOrderItem.recipeid || ''} 
                                        onChange={e => setTempOrderItem({ ...tempOrderItem, recipeid: Number(e.target.value) })}
                                    >
                                        <option value="">BUSCAR RECETA...</option>
                                        {recipes.map(r => <option key={r.id} value={r.id}>{r.name} {r.product_name ? `(${r.product_name})` : ''}</option>)}
                                    </select>
                                </div>
                                <div className="flex gap-3">
                                    <div className="flex-1 space-y-2">
                                        <label className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest ml-1">Cantidad del Lote</label>
                                        <input 
                                            type="number" 
                                            className="w-full px-5 py-4 bg-white border border-slate-100 rounded-[1.5rem] text-[15px] font-bold text-center text-slate-700 shadow-sm focus:ring-2 focus:ring-indigo-500 transition-all outline-none" 
                                            value={tempOrderItem.qty_requested} 
                                            onChange={e => setTempOrderItem({ ...tempOrderItem, qty_requested: Number(e.target.value) })} 
                                        />
                                    </div>
                                    <button 
                                        onClick={() => {
                                            if (!tempOrderItem.recipeid) return;
                                            const recipe = recipes.find(r => r.id === tempOrderItem.recipeid);
                                            setOrderItemsToAdd([...orderItemsToAdd, { 
                                                ...tempOrderItem, 
                                                name: recipe?.name,
                                                result_name: recipe?.product_name || recipe?.input_sku || '—'
                                            }]);
                                            setTempOrderItem({ recipeid: 0, qty_requested: 1 });
                                        }}
                                        className="w-14 h-14 bg-slate-900 text-white rounded-[1.2rem] flex items-center justify-center shadow-lg hover:bg-slate-800 transition-all active:scale-95 self-end"
                                    >
                                        <Plus size={24} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {showStockWarningInfo && insufficientStockItems.length > 0 && (
                            <div className="bg-rose-50/50 border border-rose-100 rounded-[2rem] p-6 mb-8 animate-in slide-in-from-top-4 duration-300">
                                <div className="flex justify-between items-center mb-6">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 bg-rose-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-rose-200">
                                            <AlertTriangle size={16} />
                                        </div>
                                        <h3 className="text-[11px] font-bold text-rose-800 uppercase tracking-widest">Consolidado de Faltantes Críticos</h3>
                                    </div>
                                    <button 
                                        onClick={addAllMissingRecipes}
                                        className="bg-indigo-600 text-white px-4 py-2 rounded-full text-[10px] font-bold flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                                    >
                                        <Zap size={14} /> AUTO-PRODUCIR TODO (SE)
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                                    {insufficientStockItems.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-white p-3 rounded-xl border border-rose-100 shadow-sm">
                                              <div className="flex flex-col">
                                                  <span className="text-[11px] font-bold text-slate-700">{item.name}</span>
                                                  <span className="text-[8px] font-bold text-rose-400 uppercase tracking-widest">Faltan {fmtQty(item.required - item.available)} {item.unit}</span>
                                              </div>
                                              <div className="text-right">
                                                  <div className="text-[10px] font-bold text-rose-600">-{fmtQty(item.required - item.available)}</div>
                                              </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="space-y-4">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 block">Plan de Producción a Lanzar</label>
                            {orderItemsToAdd.length > 0 ? (
                                <div className="space-y-3">
                                    {orderItemsToAdd.map((it, idx) => {
                                        const status = lineStatus.find(s => s.index === idx);
                                        const isExpanded = expandedLines.includes(idx);
                                        return (
                                            <div key={idx} className="group/item relative">
                                                <div className={`flex items-center gap-4 p-5 rounded-[2rem] border transition-all ${status?.hasShortage ? 'bg-rose-50/20 border-rose-100' : 'bg-white border-slate-100 shadow-sm hover:shadow-md'}`}>
                                                    <button 
                                                        onClick={() => setExpandedLines(prev => isExpanded ? prev.filter(i => i !== idx) : [...prev, idx])}
                                                        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${isExpanded ? 'bg-indigo-600 text-white shadow-lg' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
                                                    >
                                                        {isExpanded ? <X size={16} /> : <Layers size={16} />}
                                                    </button>
                                                    
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-[14px] font-bold text-slate-800 uppercase tracking-tight truncate">{it.name}</span>
                                                            <ArrowRight size={12} className="text-slate-300" />
                                                            <span className="text-[10px] font-bold bg-slate-900 text-white px-2 py-0.5 rounded-lg tracking-widest uppercase truncate">{it.result_name || '—'}</span>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-6">
                                                        <div className="flex flex-col items-end">
                                                            <span className="text-[13px] font-bold text-indigo-600">{it.qty_requested} <span className="text-[9px] uppercase opacity-60">unid</span></span>
                                                            {status?.hasShortage && <span className="text-[8px] font-bold text-rose-500 uppercase tracking-widest flex items-center gap-1"><AlertTriangle size={8} /> Faltan Insumos</span>}
                                                        </div>
                                                        <button onClick={() => setOrderItemsToAdd(orderItemsToAdd.filter((_, i) => i !== idx))} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all">
                                                            <Trash2 size={18} />
                                                        </button>
                                                    </div>
                                                </div>

                                                {isExpanded && status && (
                                                    <div className="mx-6 mt-2 p-6 bg-slate-50/50 border border-slate-100 border-dashed rounded-[1.5rem] animate-in slide-in-from-top-2 duration-300">
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            {(status.components || status.shortages).map((s: any, i: number) => {
                                                                const isMissing = s.available < s.required;
                                                                return (
                                                                    <div key={i} className={`flex justify-between items-center p-3 rounded-xl border ${isMissing ? 'bg-white border-rose-100' : 'bg-white border-emerald-100'}`}>
                                                                        <div className="min-w-0">
                                                                            <div className="text-[10px] font-bold text-slate-700 truncate">{s.name}</div>
                                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                                <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded ${s.type === 'SE' ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>{s.type === 'SE' ? 'Componente (SE)' : 'Materia Prima'}</span>
                                                                            </div>
                                                                        </div>
                                                                        <div className="text-right shrink-0">
                                                                            <div className={`text-xs font-bold ${isMissing ? 'text-rose-600' : 'text-emerald-600'}`}>
                                                                                {s.available} / {s.required}
                                                                            </div>
                                                                            <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">{s.unit}</div>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="p-8 text-center text-slate-400 italic">No hay ítems para agregar.</div>
                            )}
                        </div>
                        
                        <div className="p-8 border-t border-slate-50 bg-slate-50/50 rounded-b-[2.5rem] shrink-0">
                            <div className="flex flex-col md:flex-row gap-3">
                                <button onClick={() => { setIsOrderModalOpen(false); setOrderItemsToAdd([]); setParentOrderId(null); }} className="w-full md:w-auto px-8 py-4 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-700 rounded-2xl font-bold text-xs uppercase tracking-widest transition-all">Cancelar</button>
                                <button onClick={simulateStock} disabled={orderItemsToAdd.length === 0} className="w-full md:flex-1 py-4 bg-indigo-100 text-indigo-700 hover:bg-indigo-600 hover:text-white rounded-2xl font-bold text-xs uppercase tracking-[0.2em] shadow-sm transition-all disabled:opacity-50 active:scale-95 flex items-center justify-center gap-2">
                                    <Activity size={18} /> Verificar Stock
                                </button>
                                <button onClick={createOrders} disabled={orderItemsToAdd.length === 0} className="w-full md:flex-1 py-4 bg-slate-900 text-white rounded-2xl font-bold text-xs uppercase tracking-[0.2em] hover:bg-slate-800 transition-all shadow-xl shadow-slate-200 disabled:opacity-50 active:scale-95 flex items-center justify-center gap-2">
                                    <Send size={18} /> Lanzar Lote
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {isFullSimModalOpen && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-[80] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="relative bg-white rounded-[2.5rem] w-full max-w-4xl shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300 overflow-visible">
                        {/* Gradient border overlay */}
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[90vh]">
                        <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white z-10 shrink-0 rounded-t-[2.5rem]">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                    <Network size={24} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-slate-800 tracking-tight">Simulación de Rendimiento Máximo</h2>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Organigrama y Cuello de Botella</p>
                                </div>
                            </div>
                            <button onClick={() => { setIsFullSimModalOpen(false); setFullSimTree(null); setSelectedFullSimRecipe(null); setFullSimSearch(''); }} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all focus:outline-none"><X size={20} /></button>
                        </div>

                        <div className="flex-1 overflow-y-auto flex flex-col custom-scrollbar bg-slate-50">
                            <div className="p-8 bg-white border-b border-slate-200 shrink-0 shadow-sm relative z-[100]">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 block">Seleccione el Producto Terminado (PT)</label>
                                <div className="relative">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                    <input 
                                        type="text" 
                                        className="w-full pl-12 pr-4 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none focus:border-indigo-500 focus:bg-white transition-all text-sm font-bold shadow-inner"
                                        placeholder="Buscar receta de producto final..."
                                        value={fullSimSearch}
                                        onChange={e => searchSimRecipes(e.target.value)}
                                    />
                                    {fullSimSearchResults.length > 0 && (
                                        <div className="absolute top-full mt-2 left-0 right-0 bg-white border border-slate-200 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] rounded-2xl overflow-hidden z-[200]" style={{ maxHeight: '350px', overflowY: 'auto' }}>
                                            {fullSimSearchResults.map(r => (
                                                <button 
                                                    key={r.id}
                                                    onClick={() => { handleFullSimulate(r); setFullSimSearchResults([]); setFullSimSearch(r.name); }}
                                                    className="w-full text-left px-6 py-4 hover:bg-indigo-50 flex items-center gap-3 border-b border-slate-50 last:border-none transition-colors"
                                                >
                                                    <BookOpen size={16} className="text-indigo-400" />
                                                    <div>
                                                        <p className="text-sm font-bold text-slate-700">{r.name}</p>
                                                        <p className="text-[10px] font-bold text-slate-400 uppercase">{r.product_name || 'S/N'}</p>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="p-4 md:p-8 flex-1 relative z-0">
                                {fullSimTree ? (
                                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 bg-white p-4 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm min-h-full">
                                        {/* Summary Header */}
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                                            <div className="md:col-span-2 bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-2xl p-6 border border-indigo-200/50">
                                                <div className="flex items-start gap-4">
                                                    <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 shadow-sm shrink-0">
                                                        <Info size={22} />
                                                    </div>
                                                    <div>
                                                        <h3 className="text-sm font-bold text-indigo-900 uppercase tracking-wider mb-1">Resumen de Viabilidad</h3>
                                                        <p className="text-xs text-indigo-700 leading-relaxed">
                                                            Rendimiento máximo de <strong className="text-indigo-900">{selectedFullSimRecipe?.name}</strong> 
                                                            {' '}basado en el stock físico actual.
                                                            {fullSimTree.bottlenecks?.length > 0 ? (
                                                                <span className="block mt-1.5 text-rose-600 font-medium">
                                                                    <span className="inline-block w-2 h-2 rounded-full bg-rose-500 mr-1.5 animate-pulse" />
                                                                    {fullSimTree.bottlenecks.length} cuello(s) de botella detectados en la cadena
                                                                </span>
                                                            ) : (
                                                                <span className="block mt-1.5 text-emerald-600 font-medium">
                                                                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1.5" />
                                                                    Stock suficiente sin cuellos de botella
                                                                </span>
                                                            )}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl p-6 border border-slate-700 flex items-center gap-4">
                                                <div className="flex-1">
                                                    <p className="text-[9px] font-bold uppercase text-slate-400 tracking-wider mb-1">Capacidad Máxima</p>
                                                    <div className="flex items-baseline gap-1.5">
                                                        <span className="text-4xl md:text-5xl font-bold text-white font-mono tracking-tighter">
                                                            {fullSimTree.maxYield || 0}
                                                        </span>
                                                        <span className="text-xs font-bold text-slate-400">uds.</span>
                                                    </div>
                                                </div>
                                                <div className="w-14 h-14 rounded-full bg-indigo-500/20 flex items-center justify-center shrink-0">
                                                    <svg className="w-8 h-8 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                                                    </svg>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="overflow-x-auto pb-4">
                                            <TreeNode node={fullSimTree.tree} />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-slate-300 gap-6 opacity-60">
                                        <Network size={64} className="opacity-20" />
                                        <p className="text-sm font-bold uppercase tracking-widest text-center max-w-sm leading-relaxed">
                                            Busque un Producto Terminado para desplegar su árbol de rendimiento
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                        </div>
                    </div>
                </div>
            )}

            {isSimulateModalOpen && selectedRecipeToSimulate && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[80] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-2xl shadow-2xl border border-slate-100 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300">
                        
                        <div className="px-8 py-6 border-b border-slate-50 flex justify-between items-center bg-white z-10 shrink-0">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                    <Activity size={24} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-slate-800 tracking-tight">Simulador de Producción</h2>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{selectedRecipeToSimulate.name}</p>
                                </div>
                            </div>
                            <button onClick={() => { setIsSimulateModalOpen(false); setSimulationResult(null); }} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all focus:outline-none"><X size={20} /></button>
                        </div>

                        <div className="p-8 bg-slate-50/50 flex gap-4 items-center justify-center border-b border-slate-50 shrink-0">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">¿Cuántas unidades deseas fabricar?</label>
                            <input 
                                type="number" 
                                min="1"
                                className="w-32 px-4 py-3 text-2xl font-bold text-center text-indigo-600 bg-white border-2 border-indigo-100 rounded-2xl outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 transition-all shadow-inner"
                                value={simulateQty}
                                onChange={e => {
                                    const val = Number(e.target.value);
                                    if (val > 0) setSimulateQty(val);
                                }}
                            />
                            <button 
                                onClick={handleSimulate}
                                className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-xs uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-indigo-200 transition-all active:scale-95"
                            >
                                <Zap size={16} /> Calcular Viabilidad
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-8 py-6 custom-scrollbar bg-slate-50/30">
                            {simulationResult ? (
                                <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
                                    {simulationResult.insufficientItems?.length === 0 ? (
                                        <div className="bg-emerald-50 border-2 border-emerald-200 rounded-[2rem] p-8 text-center flex flex-col items-center justify-center">
                                            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4 shadow-inner">
                                                <CheckCircle2 size={40} />
                                            </div>
                                            <h3 className="text-2xl font-bold text-emerald-800 mb-2">¡Stock Suficiente!</h3>
                                            <p className="text-emerald-600 font-medium">Cuentas con toda la materia prima y componentes necesarios para iniciar esta orden de producción hoy mismo.</p>
                                        </div>
                                    ) : (
                                        <div className="bg-rose-50 border-2 border-rose-200 rounded-[2rem] p-8">
                                            <div className="flex items-center gap-4 mb-6">
                                                <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center shadow-inner shrink-0">
                                                    <AlertTriangle size={24} />
                                                </div>
                                                <div>
                                                    <h3 className="text-xl font-bold text-rose-800">Faltan Insumos</h3>
                                                    <p className="text-rose-600 text-sm font-medium">Necesitas abastecerte de los siguientes materiales para alcanzar la meta de {simulateQty} unidades.</p>
                                                </div>
                                            </div>
                                            
                                            <div className="space-y-3">
                                                {simulationResult.insufficientItems?.map((item: any, i: number) => (
                                                    <div key={i} className="flex items-center justify-between bg-white p-4 rounded-2xl border border-rose-100 shadow-sm">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-2 h-2 rounded-full bg-rose-500"></div>
                                                            <div>
                                                                <p className="text-sm font-bold text-slate-800">{item.name}</p>
                                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{item.sku}</p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-6 text-right">
                                                            <div>
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">En Almacén</p>
                                                                <p className="text-sm font-bold text-slate-600">{Number(item.available).toLocaleString('es-AR')} {item.unit}</p>
                                                            </div>
                                                            <div className="w-px h-8 bg-slate-200"></div>
                                                            <div>
                                                                <p className="text-[9px] font-bold text-rose-400 uppercase tracking-widest mb-0.5">Faltan</p>
                                                                <p className="text-lg font-bold text-rose-600">{(Number(item.required) - Number(item.available)).toLocaleString('es-AR')} <span className="text-[10px] uppercase font-bold text-rose-400">{item.unit}</span></p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="h-40 flex flex-col items-center justify-center text-slate-300 gap-4">
                                    <Activity size={48} className="opacity-20" />
                                    <p className="text-sm font-bold uppercase tracking-widest">Ingrese la cantidad a simular</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}


            {/* SECTOR MODAL */}
            {isSectorModalOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
                        <h2 className="text-2xl font-bold mb-6 border-b pb-2">
                            {sectorForm.id ? 'Editar Sector' : 'Nuevo Sector'}
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Nombre *</label>
                                <input type="text" className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" value={sectorForm.name} onChange={e => {
                                    const name = e.target.value;
                                    const code = !sectorForm.id ? formatCode('SEC-', name) : sectorForm.code;
                                    setSectorForm({ ...sectorForm, name, code });
                                }} placeholder="Ej: Corte, Confección, Empaque" />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Código {sectorForm.id && '(no editable)'}</label>
                                <input 
                                    type="text" 
                                    className={`w-full border p-2.5 rounded-xl font-bold ${sectorForm.id ? 'bg-gray-100 cursor-not-allowed' : 'border-gray-300'}`} 
                                    value={sectorForm.code} 
                                    onChange={e => !sectorForm.id && setSectorForm({ ...sectorForm, code: formatCode('SEC-', e.target.value) })} 
                                    placeholder="SEC-XXXXXXXX" 
                                    disabled={!!sectorForm.id}
                                    maxLength={11}
                                />
                                {!sectorForm.id && <p className="text-[10px] text-gray-400 mt-1">Se genera automáticamente (8 caracteres después del -)</p>}
                            </div>
                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Descripción</label>
                                <textarea className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" rows={2} value={sectorForm.description} onChange={e => setSectorForm({ ...sectorForm, description: e.target.value })} placeholder="Descripción opcional..." />
                            </div>
                            <div className="flex items-center gap-2">
                                <input type="checkbox" id="sectorActive" checked={sectorForm.active} onChange={e => setSectorForm({ ...sectorForm, active: e.target.checked })} />
                                <label htmlFor="sectorActive" className="font-bold text-sm">Sector activo</label>
                            </div>
                        </div>
                        <div className="flex gap-3 mt-6">
                            <button onClick={() => setIsSectorModalOpen(false)} className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition">
                                Cancelar
                            </button>
                            <button onClick={saveSector} disabled={!sectorForm.name} className="flex-1 px-4 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold transition disabled:opacity-50">
                                <Save size={18} className="inline mr-2" />
                                Guardar
                            </button>
                        </div>
                    </div>
                </div>
            )}

                       {/* ORDER DETAIL MODAL */}
            {selectedOrder && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[60] flex items-center justify-center p-4 animate-in fade-in duration-300 print:p-0 print:bg-white print:backdrop-blur-none overflow-y-auto">
                    {/* Outer container for rounded clipping */}
                    <div className="bg-white rounded-[3rem] w-full max-w-3xl shadow-2xl border border-slate-100 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300 print:shadow-none print:border-none print:w-[21cm] print:h-auto print:max-h-none print:rounded-none">
                        {/* Header - Fixed */}
                        <div className="px-10 py-8 border-b border-slate-50 flex justify-between items-start bg-white z-10 print:hidden shrink-0">
                            <div className="flex items-center gap-4">
                                <div className="w-14 h-14 bg-slate-900 rounded-[1.5rem] flex items-center justify-center text-white shadow-xl shadow-slate-200">
                                    <ClipboardList size={28} />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Detalle de Operación #{selectedOrder.id}</h2>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className={`text-[10px] font-bold uppercase tracking-widest ${
                                            selectedOrder.status === 'Completada' ? 'text-emerald-600' :
                                            selectedOrder.status === 'Cancelada' ? 'text-rose-500' :
                                            'text-indigo-600'
                                        }`}>{selectedOrder.status}</span>
                                        <div className="w-1 h-1 bg-slate-300 rounded-full" />
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
                                            {selectedOrder.createdat ? new Date(selectedOrder.createdat).toLocaleDateString() : '—'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button onClick={() => window.print()} className="h-10 px-4 bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-xl flex items-center gap-2 transition-all font-bold text-[10px] uppercase tracking-widest shadow-sm">
                                    <Printer size={16} /> Imprimir Hoja de Ruta
                                </button>
                                <button onClick={() => { setSelectedOrder(null); setOrderRequirements([]); setOrderLabor([]); setSelectedOrderChildren([]); }} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all focus:outline-none"><X size={20} /></button>
                            </div>
                        </div>

                        {/* Scrolling Content */}
                        <div className="flex-1 overflow-y-auto px-10 py-6 custom-scrollbar scroll-smooth print:hidden">
                            <div className="bg-slate-50/50 p-8 rounded-[2rem] border border-slate-100 mb-10 shadow-inner">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-2">Estrategia / Receta</p>
                                        <p className="text-[14px] font-bold text-slate-800 uppercase tracking-tight">{selectedOrder.recipe_name || (selectedOrder.items && selectedOrder.items[0]?.recipe_name)}</p>
                                        <p className="text-[10px] font-bold text-indigo-600 uppercase mt-1 tracking-widest">
                                            {selectedOrder.product_sku || (selectedOrder.items && selectedOrder.items[0]?.product_sku) || 'S/SKU'}
                                        </p>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Planificado</p>
                                            <p className="text-xl font-bold text-slate-800">{selectedOrder.qty_requested ?? (selectedOrder.items && selectedOrder.items[0]?.qty_requested)} <span className="text-[10px] opacity-40 lowercase">unid</span></p>
                                        </div>
                                        <ArrowRight className="text-slate-200" size={24} />
                                        <div className="text-right">
                                            <p className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest mb-1">Aprobado QA</p>
                                            <div className="flex flex-col items-end">
                                                <p className="text-xl font-bold text-emerald-600 leading-none">
                                                    {(() => {
                                                        const qtyProd = (selectedOrder.qty_produced !== null && selectedOrder.qty_produced !== undefined) ? selectedOrder.qty_produced : (selectedOrder.items && selectedOrder.items[0]?.qty_produced !== null ? selectedOrder.items[0]?.qty_produced : null);
                                                        const qtyRej = selectedOrder.items && selectedOrder.items[0]?.qty_rejected ? Number(selectedOrder.items[0].qty_rejected) : 0;
                                                        
                                                        if (qtyProd === null) return '—';
                                                        return `${Number(qtyProd) - qtyRej}`;
                                                    })()}
                                                    <span className="text-[10px] opacity-40 lowercase ml-1">unid</span>
                                                </p>
                                                {(() => {
                                                    const qtyRej = selectedOrder.items && selectedOrder.items[0]?.qty_rejected ? Number(selectedOrder.items[0].qty_rejected) : 0;
                                                    return qtyRej > 0 ? (
                                                        <p className="text-[9px] text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded font-bold tracking-widest mt-1 border border-rose-100">
                                                            {qtyRej} Rechazados
                                                        </p>
                                                    ) : null;
                                                })()}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {loadingOrderDetails ? (
                                <div className="flex flex-col items-center justify-center py-20 text-slate-300">
                                    <div className="w-12 h-12 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin mb-4" />
                                    <p className="text-[10px] font-bold uppercase tracking-widest">Recuperando Inventario Reservado...</p>
                                </div>
                            ) : orderRequirements.length === 0 && orderLabor.length === 0 && selectedOrderChildren.length === 0 ? (
                                <div className="text-center py-16 bg-slate-50/50 border border-dashed border-slate-200 rounded-[2rem]">
                                    <Package className="mx-auto text-slate-200 mb-4" size={40} />
                                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Sin registros de suministros activos</p>
                                </div>
                            ) : (
                                <>
                                    {orderRequirements.length > 0 && (
                                        <div className="space-y-3">
                                            <div className="flex items-center gap-2 mb-4 px-4">
                                                <div className="w-2 h-2 bg-indigo-600 rounded-full" />
                                                <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest">Reservas de Gestión y Stock</h3>
                                            </div>
                                        {orderRequirements.map((item, idx) => (
                                            <div key={idx} className="flex items-center justify-between p-5 rounded-[2rem] border border-slate-100 bg-white shadow-sm hover:shadow-md transition-all">
                                                <div className="flex items-center gap-4">
                                                    <div className={`w-12 h-12 rounded-[1.2rem] flex items-center justify-center ${item.status === 'consumed' ? 'bg-emerald-50 text-emerald-600' : item.status === 'cancelled' ? 'bg-rose-50 text-rose-500' : 'bg-slate-50 text-slate-400'}`}>
                                                        <Package size={20} />
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <p className="text-[13px] font-bold text-slate-800 uppercase tracking-tight">{item.input_name}</p>
                                                            <span className="text-[9px] font-bold text-slate-300 font-mono tracking-tighter">{item.sku}</span>
                                                        </div>
                                                        <div className="flex items-center gap-2 mt-1">
                                                            <span className={`text-[8px] font-bold uppercase px-2 py-0.5 rounded-md ${item.status === 'consumed' ? 'bg-emerald-100 text-emerald-600' : item.status === 'active' ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                                                                {item.status === 'active' ? 'Reservado' : item.status === 'consumed' ? 'Consumido' : 'Cancelado'}
                                                            </span>
                                                            <span className={`text-[8px] font-bold uppercase px-2 py-0.5 rounded-md ${item.input_type === 'SE' ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
                                                                {item.input_type === 'SE' ? 'Semielaborado' : 'Materia Prima'}
                                                            </span>
                                                            <span className="text-[9px] font-bold text-slate-400 ml-2">
                                                                {fmtCost(item.unit_cost)} / {item.unit || 'unid'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-right flex items-center gap-6">
                                                    <div className="text-right">
                                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Costo Estimado</p>
                                                        <p className="text-[13px] font-bold text-slate-800 tracking-tight leading-none mb-2">{fmtCost(Number(item.quantity) * Number(item.unit_cost))}</p>
                                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Cantidad</p>
                                                          <p className="text-[13px] font-bold text-slate-800 leading-none">{fmtQty(item.quantity, 3)} <span className="text-[9px] uppercase opacity-40">{item.unit || 'unid'}</span></p>
                                                    </div>
                                                    {item.input_type === 'SE' && item.recipe_id && item.status === 'active' && !item.sub_order_generated && (
                                                        <button
                                                            onClick={() => {
                                                                const recipe = recipes.find(r => r.id === item.recipe_id);
                                                                if (recipe && recipe.id) {
                                                                      setOrderItemsToAdd([{
                                                                          recipeid: recipe.id as number,
                                                                          qty_requested: Number(item.quantity),
                                                                          name: recipe.name,
                                                                          result_name: item.input_name,
                                                                          is_child: true,
                                                                          inputId: item.input_id || null,
                                                                          sku: item.sku || 'S/N',
                                                                          required: item.quantity,
                                                                          available: 0,
                                                                          unit: item.unit || 'unid'
                                                                      }]);
                                                                    setParentOrderId(selectedOrder?.id || null);
                                                                    setIsOrderModalOpen(true);
                                                                    setSelectedOrder(null);
                                                                }
                                                            }}
                                                            className="w-10 h-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all hover:-translate-y-0.5 active:scale-95"
                                                            title="Disparar Orden de Producción para este Semielaborado"
                                                        >
                                                            <Zap size={16} fill="currentColor" />
                                                        </button>
                                                    )}
                                                    {item.input_type === 'SE' && item.recipe_id && item.status === 'active' && item.sub_order_generated && (
                                                        <div className="flex items-center gap-1 text-[8px] font-bold text-emerald-500 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 uppercase tracking-tighter">
                                                            <Check size={8} /> Sub-OP
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                        </div>
                                    )}

                                    {orderLabor.length > 0 && (
                                        <div className="space-y-3 mt-6">
                                            <div className="flex items-center gap-2 mb-4 px-4">
                                                <div className="w-2 h-2 bg-amber-500 rounded-full" />
                                                <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest">Mano de Obra y Procesos</h3>
                                            </div>
                                            {orderLabor.map((lab, idx) => (
                                                <div key={idx} className="flex items-center justify-between p-5 rounded-[2rem] border border-slate-100 bg-white shadow-sm transition-all">
                                                    <div className="flex items-center gap-4">
                                                        <div className="w-12 h-12 rounded-[1.2rem] bg-indigo-50 text-indigo-600 flex items-center justify-center">
                                                            <Activity size={20} />
                                                        </div>
                                                        <div>
                                                            <p className="text-[13px] font-bold text-slate-800 uppercase tracking-tight">{lab.labor_name}</p>
                                                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                                                                {lab.labor_type} {lab.sector_name ? `• ${lab.sector_name}` : ''}
                                                            </p>
                                                        </div>
                                                    </div>
                                                      <div className="text-right">
                                                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Costo Operativo</p>
                                                          <p className="text-[13px] font-bold text-slate-800 tracking-tight leading-none mb-2">{fmtCost(lab.scaled_cost)}</p>
                                                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Ejecución</p>
                                                          <p className="text-[13px] font-bold text-slate-800 leading-none">{fmtQty(lab.scaled_quantity)} <span className="text-[9px] uppercase opacity-40">{lab.labor_unit || 'unid'}</span></p>
                                                      </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {selectedOrderChildren && selectedOrderChildren.length > 0 && (
                                        <div className="space-y-3 mt-6">
                                            <div className="flex items-center gap-2 mb-4 px-4">
                                                <div className="w-2 h-2 bg-indigo-600 rounded-full" />
                                                <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest">Sub-Órdenes Asociadas (Componentes)</h3>
                                            </div>
                                            {selectedOrderChildren.map((childBlock, idx) => {
                                                const o = childBlock.order;
                                                const itemName = o.items && o.items[0]?.product_name ? o.items[0].product_name : (o.recipe_name || 'Componente (SE)');
                                                const itemSku = o.items && o.items[0]?.product_sku ? o.items[0].product_sku : 'S/SKU';

                                                return (
                                                <div key={idx} className="flex items-center justify-between p-5 rounded-[2rem] border border-slate-200 bg-slate-50 shadow-sm transition-all hover:bg-slate-100">
                                                    <div className="flex items-center gap-4">
                                                        <div className="w-12 h-12 rounded-[1.2rem] bg-indigo-600 text-white flex items-center justify-center">
                                                            <Layers size={20} />
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <p className="text-[13px] font-bold text-slate-800 uppercase tracking-tight">{itemName}</p>
                                                                <span className="text-[9px] font-bold text-slate-400 font-mono tracking-tighter">{itemSku}</span>
                                                            </div>
                                                            <div className="flex items-center gap-2 mt-1">
                                                                <span className="text-[9px] font-bold text-indigo-500 font-mono tracking-tighter uppercase">OP #{o.id}</span>
                                                                <span className={`text-[8px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                                                    o.status === 'Completada' ? 'bg-emerald-100 text-emerald-600' :
                                                                    o.status === 'Cancelada' ? 'bg-rose-100 text-rose-500' :
                                                                    'bg-indigo-100 text-indigo-600'
                                                                }`}>
                                                                    {o.status}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right flex items-center gap-6">
                                                        <div className="text-right">
                                                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Costo Estimado</p>
                                                            <p className="text-[13px] font-bold text-slate-800 tracking-tight leading-none mb-2">{fmtCost(o.cost_estimated)}</p>
                                                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Cantidad</p>
                                                            <p className="text-[13px] font-bold text-slate-800 leading-none">{fmtQty(o.qty_requested, 3)} <span className="text-[9px] uppercase opacity-40">unid</span></p>
                                                        </div>
                                                        <button 
                                                            onClick={() => viewOrderComposition(o)}
                                                            className="w-10 h-10 bg-white border border-slate-200 text-indigo-600 rounded-xl flex items-center justify-center hover:bg-indigo-50 shadow-sm transition-all hover:-translate-y-0.5 active:scale-95"
                                                            title="Ver detalle de Sub-Orden"
                                                        >
                                                            <Eye size={16} />
                                                        </button>
                                                    </div>
                                                </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Footer - Fixed */}
                        <div className="px-10 py-8 border-t border-slate-50 flex justify-between items-center bg-white z-10 print:hidden shrink-0">
                            <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Inversión Estimada</p>
                                <p className="text-4xl font-bold text-slate-900 tracking-tighter">{fmtCost(selectedOrder.cost_estimated)}</p>
                            </div>
                            {selectedOrder.status === 'Completada' && (
                                <div className="text-right">
                                    <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest mb-1">Costo Real Final</p>
                                    <p className="text-4xl font-bold text-emerald-600 tracking-tighter">{fmtCost(Number(selectedOrder.cost_real))}</p>
                                </div>
                            )}
                        </div>

                        {/* --- PRINTABLE VIEW (A4 HOJA DE RUTA) --- */}
                        {createPortal(
                            <div id="printable-op-route" className="hidden print:block w-full text-black bg-white font-sans absolute top-0 left-0 m-0 p-0 z-[9999]">
                                <style type="text/css" media="print">
                                    {`
                                        @page { size: A4 portrait; margin: 1cm; }
                                        #root { display: none !important; }
                                        body { 
                                            background: white !important; 
                                            margin: 0 !important; 
                                            padding: 0 !important; 
                                            -webkit-print-color-adjust: exact; 
                                            print-color-adjust: exact; 
                                        }
                                        /* Eliminar los hacks de escalado y usar layout natural */
                                        .print-page-content {
                                            width: 100%;
                                            box-sizing: border-box;
                                            border-bottom: 2px dashed #cbd5e1;
                                            padding-bottom: 1.5cm;
                                            margin-bottom: 1.5cm;
                                            page-break-inside: avoid;
                                        }
                                        .print-page-content:last-child {
                                            border-bottom: none;
                                            margin-bottom: 0;
                                            padding-bottom: 0;
                                        }
                                        .op-content-wrapper {
                                            width: 100%;
                                        }
                                        /* Asegurar que las cajas no se partan a la mitad entre hojas */
                                        .break-inside-avoid {
                                            page-break-inside: avoid;
                                        }
                                    `}
                                </style>

                            {/* CONTENIDO MULTINIVEL (Madre e Hijas) */}
                            {[ { order: selectedOrder, reqs: orderRequirements, labor: orderLabor }, ...selectedOrderChildren ].map((block, idx) => {
                                const o = block.order;
                                const reqs = block.reqs || [];
                                const labor = block.labor || [];

                                const itemName = o.items && o.items[0]?.product_name ? o.items[0].product_name : (o.recipe_name || 'Componente (SE)');
                                const itemSku = o.items && o.items[0]?.product_sku ? o.items[0].product_sku : 'S/SKU';

                                return (
                                <div key={idx} className="print-page-content">
                                  <div className="op-content-wrapper">
                                    {/* Encabezado */}
                                    <div className="border-b-[3px] border-black pb-4 mb-6 flex justify-between items-end">
                                        <div>
                                            <h1 className="text-3xl font-bold uppercase tracking-tighter">
                                                {idx === 0 ? 'ORDEN DE PRODUCCIÓN (PT)' : 'ORDEN COMPONENTE (SE)'}
                                            </h1>
                                            <p className="text-sm font-bold mt-1 text-gray-600">
                                                OP #{o.id} • {o.createdat ? new Date(o.createdat).toLocaleDateString() : '—'} 
                                                {idx > 0 && ` (Asociada a OP #${selectedOrder.id})`}
                                            </p>
                                        </div>
                                        <div className="text-right border border-black p-3 rounded-lg min-w-[200px]">
                                            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">Producto a Fabricar</p>
                                            <p className="text-lg font-bold leading-tight uppercase">{itemName}</p>
                                            <p className="text-sm font-bold">{itemSku}</p>
                                            <div className="mt-2 pt-2 border-t border-gray-300 flex justify-between items-center">
                                                <span className="text-[10px] uppercase font-bold text-gray-500">Cantidad Total:</span>
                                                <span className="text-xl font-bold">{o.qty_requested ?? (o.items && o.items[0]?.qty_requested)} unid.</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* SECCION 1: ALMACEN - INSUMOS */}
                                    <div className="mb-8">
                                        <div className="bg-black text-white p-2 mb-2 flex items-center gap-2">
                                            <Package size={16} />
                                            <h2 className="text-sm font-bold uppercase tracking-widest">1. Picking de Almacén (Insumos requeridos)</h2>
                                        </div>
                                        {reqs.length === 0 ? (
                                            <p className="text-xs text-gray-500 italic py-2 border border-dashed border-gray-300 text-center">Sin consumo directo en esta etapa</p>
                                        ) : (
                                            <>
                                                <table className="w-full text-sm border-collapse border border-gray-300">
                                                    <thead>
                                                        <tr className="bg-gray-100">
                                                            <th className="border border-gray-300 p-2 text-left font-bold uppercase text-[10px]">SKU</th>
                                                            <th className="border border-gray-300 p-2 text-left font-bold uppercase text-[10px]">Descripción del Material</th>
                                                            <th className="border border-gray-300 p-2 text-right font-bold uppercase text-[10px] w-32">Cantidad</th>
                                                            <th className="border border-gray-300 p-2 text-center font-bold uppercase text-[10px] w-24">Entregado</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {reqs.map((item: any, i: number) => (
                                                            <tr key={i} className="border-b border-gray-300">
                                                                <td className="border border-gray-300 p-2 font-mono text-[10px]">{item.sku}</td>
                                                                <td className="border border-gray-300 p-2 font-bold">{item.input_name} <span className="text-[9px] text-gray-500 block uppercase">{item.input_type === 'SE' ? 'Semielaborado' : 'Materia Prima'}</span></td>
                                                                <td className="border border-gray-300 p-2 text-right font-bold">{fmtQty(item.quantity, 3)} <span className="text-[9px] uppercase font-normal">{item.unit || 'unid'}</span></td>
                                                                <td className="border border-gray-300 p-2 text-center">
                                                                    <div className="w-6 h-6 border-2 border-gray-300 rounded mx-auto"></div>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                                <div className="mt-4 flex justify-end gap-10 text-xs">
                                                    <p>Firma Almacén: ____________________</p>
                                                    <p>Firma Receptor: ____________________</p>
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {/* SECCION 2: RUTA OPERATIVA (LABOR POR SECTOR) */}
                                    <div className="mb-12">
                                        <div className="bg-black text-white p-2 mb-4 flex items-center gap-2">
                                            <Activity size={16} />
                                            <h2 className="text-sm font-bold uppercase tracking-widest">2. Ruta Operativa (Checklist de Producción)</h2>
                                        </div>
                                        
                                        {labor.length === 0 ? (
                                            <p className="text-xs text-gray-500 italic py-2 border border-dashed border-gray-300 text-center">Sin mano de obra directa</p>
                                        ) : (
                                            <div className="space-y-6">
                                                {labor.map((lab: any, i: number) => (
                                                    <div key={i} className="border-2 border-gray-800 rounded-lg p-4 break-inside-avoid">
                                                        <div className="flex justify-between items-start border-b border-gray-300 pb-2 mb-3">
                                                            <div>
                                                                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Sector / Proveedor</p>
                                                                <p className="text-lg font-bold uppercase">{lab.sector_name || 'Taller Interno'}</p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Operación a realizar</p>
                                                                <p className="text-base font-bold uppercase">{lab.labor_name}</p>
                                                            </div>
                                                        </div>
                                                        <div className="flex justify-between items-end">
                                                            <div className="space-y-4 flex-1">
                                                                <p className="text-sm font-bold">Unidades a procesar: <span className="font-bold text-lg ml-2">{fmtQty(lab.scaled_quantity)} {lab.labor_unit || 'unid'}</span></p>
                                                                <div className="flex items-center gap-4 pt-2">
                                                                    <p className="text-xs">Fecha Recibido: ______/______/______</p>
                                                                    <p className="text-xs">Fecha Terminado: ______/______/______</p>
                                                                </div>
                                                            </div>
                                                            <div className="w-48 text-center ml-8">
                                                                <div className="border-b border-black mb-1 h-8"></div>
                                                                <p className="text-[9px] font-bold uppercase tracking-widest">Firma / Confirmación</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                  </div>
                                </div>
                            )})}

                            {/* Footer de Impresion */}
                            <div className="text-center text-[9px] text-gray-400 font-bold uppercase tracking-widest pt-8 pb-4">
                                Documento Interno de Producción • SendaSoft ERP
                            </div>
                            </div>,
                            document.body
                        )}

                    </div>
                </div>
            )}

                                     {/* RECIPE COMPOSITION MODAL */}
            {selectedRecipe && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[60] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[3rem] w-full max-w-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300">
                        {/* Header - Fixed */}
                        <div className="px-10 py-8 border-b border-slate-50 flex justify-between items-start bg-white z-10">
                            <div className="flex items-center gap-4">
                                <div className="w-14 h-14 bg-indigo-600 rounded-[1.5rem] flex items-center justify-center text-white shadow-xl shadow-indigo-200">
                                    <Layers size={28} />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Estructura de Receta</h2>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">{selectedRecipe.name}</span>
                                        <div className="w-1 h-1 bg-slate-300 rounded-full" />
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">{selectedRecipe.product_sku || selectedRecipe.input_sku || 'S/SKU'}</span>
                                    </div>
                                </div>
                            </div>
                            <button onClick={() => { setSelectedRecipe(null); setRecipeItems([]); }} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all focus:outline-none"><X size={20} /></button>
                        </div>

                        {/* Scrolling Content */}
                        <div className="flex-1 overflow-y-auto px-10 py-6 custom-scrollbar scroll-smooth">
                            <div className="grid grid-cols-2 gap-6 mb-10">
                                <div className="bg-slate-50/50 p-6 rounded-[2rem] border border-slate-100 shadow-inner">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Lote Base Fabricado</p>
                                    <p className="text-2xl font-bold text-slate-800 tracking-tighter">{selectedRecipe.qty_produced} <span className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">unidades</span></p>
                                </div>
                                <div className="bg-indigo-50/30 p-6 rounded-[2rem] border border-indigo-100/50 shadow-inner">
                                    <p className="text-[9px] font-bold text-indigo-400 uppercase tracking-widest mb-1">Costo Unitario Resultante</p>
                                    <p className="text-2xl font-bold text-indigo-600 tracking-tighter">{fmtCost(Number(selectedRecipe.cost_per_unit || 0))}</p>
                                </div>
                            </div>

                            {recipeItems.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-20 text-slate-300">
                                    <div className="w-12 h-12 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin mb-4" />
                                    <p className="text-[10px] font-bold uppercase tracking-widest">Analizando Composición...</p>
                                </div>
                            ) : (
                                <div className="space-y-10">
                                    <section>
                                        <div className="flex items-center gap-2 mb-6 px-4">
                                            <div className="w-2 h-2 bg-indigo-600 rounded-full" />
                                            <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest">Suministros y Materiales (MP / SE)</h3>
                                        </div>
                                        <div className="space-y-3">
                                            {recipeItems.map((item, idx) => {
                                                const isSE = !item.inputid || item.input_type === 'SE' || item.child_recipeid;
                                                const unitCost = Number(item.input_cost || item.cost || 0);
                                                const subtotal = Number(item.quantity) * unitCost;
                                                
                                                return (
                                                    <div key={idx} className={`flex items-center justify-between p-5 rounded-[2rem] border transition-all ${isSE ? 'bg-amber-50/20 border-amber-100' : 'bg-white border-slate-100 shadow-sm hover:shadow-md'}`}>
                                                        <div className="flex items-center gap-4">
                                                            <div className={`w-12 h-12 rounded-[1.2rem] flex items-center justify-center ${isSE ? 'bg-amber-100 text-amber-600' : 'bg-slate-50 text-slate-400'}`}>
                                                                {isSE ? <Layers size={20} /> : <Package size={20} />}
                                                            </div>
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="text-[13px] font-bold text-slate-800 uppercase tracking-tight">{item.input_name || item.child_product_name}</p>
                                                                    <span className="text-[9px] font-bold text-slate-300 font-mono tracking-tighter">{item.input_sku || item.child_product_sku}</span>
                                                                </div>
                                                                <div className="flex items-center gap-2 mt-1">
                                                                    <span className={`text-[8px] font-bold uppercase px-2 py-0.5 rounded-md ${isSE ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
                                                                        {isSE ? 'Semielaborado' : 'Materia Prima'}
                                                                    </span>
                                                                    {item.child_recipe_name && <span className="text-[8px] font-bold text-amber-500 italic tracking-tight">★ {item.child_recipe_name}</span>}
                                                                    <span className="text-[9px] font-bold text-slate-400 ml-2">
                                                                        {fmtCost(unitCost)} / {item.unit || 'unid'}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="flex gap-10">
                                                            <div className="text-right">
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Cant x Lote</p>
                                                                  <p className="text-[14px] font-bold text-slate-800">{fmtQty(item.quantity, 3)} <span className="text-[9px] uppercase opacity-40">{item.unit || 'unid'}</span></p>
                                                            </div>
                                                            <div className="text-right min-w-[100px]">
                                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Subtotal</p>
                                                                <p className="text-[14px] font-bold text-indigo-600">{fmtCost(subtotal)}</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </section>

                                    {selectedRecipe.labor && selectedRecipe.labor.length > 0 && (
                                        <section className="mb-6">
                                            <div className="flex items-center gap-2 mb-6 px-4">
                                                <div className="w-2 h-2 bg-amber-500 rounded-full" />
                                                <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest">Operaciones y Transformación</h3>
                                            </div>
                                            <div className="space-y-3">
                                                {selectedRecipe.labor.map((lab: any, idx: number) => {
                                                    const subtotal = Number(lab.quantity) * Number(lab.labor_unit_cost || 0);
                                                    return (
                                                        <div key={idx} className="flex items-center justify-between p-5 rounded-[2rem] border border-slate-100 bg-white shadow-sm hover:shadow-md transition-all">
                                                            <div className="flex items-center gap-4">
                                                                <div className="w-12 h-12 rounded-[1.2rem] bg-indigo-50 text-indigo-600 flex items-center justify-center">
                                                                    <Users size={20} />
                                                                </div>
                                                                <div>
                                                                    <p className="text-[13px] font-bold text-slate-800 uppercase tracking-tight">{lab.labor_name}</p>
                                                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">{lab.sector_name || 'Operación General'}</p>
                                                                </div>
                                                            </div>
                                                            <div className="flex gap-10">
                                                                  <div className="text-right">
                                                                      <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Tiempo/Cant</p>
                                                                      <p className="text-[14px] font-bold text-slate-800">{fmtQty(lab.quantity)} <span className="text-[9px] uppercase opacity-40">{lab.labor_unit || 'unid'}</span></p>
                                                                  </div>
                                                                <div className="text-right min-w-[100px]">
                                                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Subtotal</p>
                                                                    <p className="text-[14px] font-bold text-indigo-600">{fmtCost(subtotal)}</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </section>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Footer - Fixed */}
                        <div className="px-10 py-8 border-t border-slate-50 bg-slate-900 shadow-2xl z-10">
                            <div className="flex justify-between items-center text-white">
                                <div className="flex items-center gap-6">
                                    <div className="w-16 h-16 bg-white/10 rounded-[1.5rem] flex items-center justify-center text-white">
                                        <DollarSign size={32} />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest block mb-1">Costo Total del Lote ({selectedRecipe.qty_produced} u)</span>
                                        <span className="text-3xl font-bold text-white tracking-tighter">{fmtCost(Number(selectedRecipe.cost_per_unit || 0) * Number(selectedRecipe.qty_produced || 1))}</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest block mb-1">Costo por Unidad</span>
                                    <span className="text-4xl font-bold text-white tracking-tighter">{fmtCost(Number(selectedRecipe.cost_per_unit || 0))}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}


            {/* ERROR MODAL */}
            {isErrorModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[70] flex items-center justify-center p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-[2rem] w-full max-w-2xl shadow-2xl border border-slate-100 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300">
                        <div className="p-8 bg-rose-50 border-b border-rose-100 flex items-center justify-between shrink-0 rounded-t-[2rem]">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-white text-rose-500 rounded-full flex items-center justify-center shadow-sm">
                                    <AlertTriangle size={24} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-rose-800 tracking-tight">{errorModalData.title}</h2>
                                    <p className="text-[10px] font-bold text-rose-500 uppercase tracking-widest mt-0.5">{errorModalData.message}</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-8 flex-1 overflow-y-auto custom-scrollbar">
                            {errorModalData.items.length > 0 && (
                                <div className="space-y-4">
                                    <p className="text-sm font-bold text-slate-600 mb-6">Para procesar este lote necesitas abastecer tu inventario con los siguientes materiales:</p>
                                    <div className="space-y-3">
                                        {errorModalData.items.map((item: any, i: number) => (
                                            <div key={i} className="flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-200">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-2 h-2 rounded-full bg-rose-400"></div>
                                                    <div>
                                                        <p className="text-sm font-bold text-slate-800">{item.name}</p>
                                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{item.sku}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-6 text-right">
                                                    <div>
                                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">En Almacén</p>
                                                        <p className="text-sm font-bold text-slate-600">{Number(item.available).toLocaleString('es-AR')} {item.unit}</p>
                                                    </div>
                                                    <div className="w-px h-8 bg-slate-200"></div>
                                                    <div>
                                                        <p className="text-[9px] font-bold text-rose-400 uppercase tracking-widest mb-0.5">Faltan</p>
                                                        <p className="text-lg font-bold text-rose-600">{(Number(item.required) - Number(item.available)).toLocaleString('es-AR')} <span className="text-[10px] uppercase font-bold text-rose-400">{item.unit}</span></p>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="p-8 border-t border-slate-100 bg-slate-50 rounded-b-[2rem] shrink-0">
                            <div className="flex gap-3">
                                <button 
                                    onClick={() => setIsErrorModalOpen(false)}
                                    className="flex-1 py-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-all active:scale-95 flex items-center justify-center gap-2"
                                >
                                    <X size={20} /> Entendido
                                </button>
                                {errorModalData.items.length > 0 && (
                                    <button 
                                        onClick={handleGenerateP0}
                                        className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all shadow-lg active:scale-95 flex items-center justify-center gap-2"
                                    >
                                        <Send size={18} /> Pedir Insumos (P0)
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* COMPLETE MODAL */}
            {isCompleteModalOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2rem] w-full max-w-xl shadow-2xl p-8">
                        <h2 className="text-xl font-bold text-slate-800 mb-4">Completar Producción</h2>
                        <p className="text-sm text-slate-500 mb-6">Ingresa la cantidad real fabricada para cada receta de este lote.</p>
                        
                        <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2">
                            {itemsToProduce.map((it, idx) => (
                                <div key={idx} className="p-4 bg-slate-50 rounded-xl flex items-center justify-between gap-4">
                                    <div>
                                        <p className="text-xs font-bold text-slate-700">{it.recipe_name}</p>
                                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Esperado: {it.qty_requested}</p>
                                    </div>
                                    <input 
                                        type="number" min="0" step="0.01"
                                        className="w-24 border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-white font-bold p-2 text-sm rounded-lg outline-none text-right"
                                        value={it.qty_produced || ''}
                                        onChange={e => {
                                            const newItems = [...itemsToProduce];
                                            newItems[idx].qty_produced = Number(e.target.value);
                                            setItemsToProduce(newItems);
                                        }}
                                    />
                                </div>
                            ))}
                        </div>

                        <div className="flex gap-3 justify-end mt-8">
                            <button onClick={() => setIsCompleteModalOpen(false)} className="px-6 py-2.5 text-slate-500 hover:bg-slate-50 rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all">Cancelar</button>
                            <button onClick={completeOrder} className="px-6 py-2.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl font-bold text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-200 transition-all">Confirmar Producción</button>
                        </div>
                    </div>
                </div>
            )}

            {/* QA MODAL */}
            {isQAModalOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2rem] w-full max-w-xl shadow-2xl p-8">
                        <h2 className="text-xl font-bold text-slate-800 mb-4">Aprobación de Calidad</h2>
                        <p className="text-sm text-slate-500 mb-6">Indique si hubo unidades rechazadas (Merma/Scrap) en este lote.</p>
                        
                        <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2">
                            {itemsToQA.map((it, idx) => (
                                <div key={idx} className="p-4 bg-slate-50 rounded-xl flex flex-col gap-3">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className="text-xs font-bold text-slate-700">{it.recipe_name}</p>
                                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{it.qty_produced} unidades fabricadas</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-4 items-center">
                                        <div className="flex-1">
                                            <label className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest">Unidades Aprobadas</label>
                                            <input 
                                                type="number" disabled
                                                className="w-full mt-1 bg-emerald-50 text-emerald-700 font-bold p-2 text-sm rounded-lg"
                                                value={Number(it.qty_produced) - Number(it.qty_rejected || 0)}
                                            />
                                        </div>
                                        <div className="flex-1">
                                            <label className="text-[9px] font-bold text-rose-600 uppercase tracking-widest">Unidades Rechazadas</label>
                                            <input 
                                                type="number" min="0" max={it.qty_produced} step="0.01"
                                                className="w-full mt-1 border border-rose-200 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 bg-white text-rose-700 font-bold p-2 text-sm rounded-lg outline-none"
                                                value={it.qty_rejected || ''}
                                                onChange={e => {
                                                    const val = Math.min(Number(e.target.value), it.qty_produced);
                                                    const newItems = [...itemsToQA];
                                                    newItems[idx].qty_rejected = val;
                                                    setItemsToQA(newItems);
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="flex gap-3 justify-end mt-8">
                            <button onClick={() => setIsQAModalOpen(false)} className="px-6 py-2.5 text-slate-500 hover:bg-slate-50 rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all">Cancelar</button>
                            <button onClick={async () => {
                                try {
                                    await api.put(`/production/orders/${qaOrderId}/approve`, {
                                        rejectedItems: itemsToQA.map(it => ({
                                            recipeid: it.recipeid,
                                            qty_rejected: Number(it.qty_rejected || 0)
                                        }))
                                    });
                                    setIsQAModalOpen(false);
                                    setSuccessModalData({ title: 'Aprobado QA', message: 'Lote liberado al depósito destino con las mermas reportadas.', orderId: null });
                                    setIsSuccessModalOpen(true);
                                    fetchData();
                                } catch(e: any) {
                                    alert(e.response?.data?.error || 'Error al aprobar lote');
                                }
                            }} className="px-6 py-2.5 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl font-bold text-[10px] uppercase tracking-widest shadow-lg shadow-indigo-200 transition-all flex items-center gap-2">
                                <Check size={14} /> Aprobar Lote
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* LABOR MODAL */}
            {isLaborModalOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto">
                        <h2 className="text-2xl font-bold mb-6 border-b pb-2">
                            {laborForm.id ? 'Editar Operación' : 'Nueva Operación'}
                        </h2>
                        <div className="space-y-4">
                            <div className="flex gap-4 p-4 bg-gray-50 rounded-xl border border-gray-200">
                                <label className={`flex-1 flex flex-col items-center justify-center p-3 border-2 rounded-xl cursor-pointer transition ${laborForm.type === 'Interno' ? 'border-blue-500 bg-blue-50 text-blue-800' : 'border-gray-200 hover:border-blue-300'}`}>
                                    <input type="radio" name="ltype" className="sr-only" checked={laborForm.type === 'Interno'} onChange={() => setLaborForm({ ...laborForm, type: 'Interno', provider_id: null })} />
                                    <span className="font-bold">Interno</span>
                                    <span className="text-xs text-center mt-1">Personal propio / Sector</span>
                                </label>
                                <label className={`flex-1 flex flex-col items-center justify-center p-3 border-2 rounded-xl cursor-pointer transition ${laborForm.type === 'Externo' ? 'border-orange-500 bg-orange-50 text-orange-800' : 'border-gray-200 hover:border-orange-300'}`}>
                                    <input type="radio" name="ltype" className="sr-only" checked={laborForm.type === 'Externo'} onChange={() => setLaborForm({ ...laborForm, type: 'Externo', sector_id: null })} />
                                    <span className="font-bold">Externo</span>
                                    <span className="text-xs text-center mt-1">Tercerizado / Proveedor</span>
                                </label>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Nombre de la Operación *</label>
                                <input type="text" className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" value={laborForm.name} onChange={e => {
                                    const name = e.target.value;
                                    const code = !laborForm.id ? formatCode('MOB-', name) : laborForm.code;
                                    setLaborForm({ ...laborForm, name, code });
                                }} placeholder="Ej: Costura lateral, Estampado, Embalaje" />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Código {laborForm.id && '(no editable)'}</label>
                                    <input 
                                        type="text" 
                                        className={`w-full border p-2.5 rounded-xl font-bold ${laborForm.id ? 'bg-gray-100 cursor-not-allowed' : 'border-gray-300'}`} 
                                        value={laborForm.code} 
                                        onChange={e => !laborForm.id && setLaborForm({ ...laborForm, code: formatCode('MOB-', e.target.value) })} 
                                        placeholder="MOB-XXXXXXXX" 
                                        disabled={!!laborForm.id}
                                        maxLength={11}
                                    />
                                    {!laborForm.id && <p className="text-[10px] text-gray-400 mt-1">Se genera automáticamente (8 caracteres después del -)</p>}
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Unidad</label>
                                    <select className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" value={laborForm.unit} onChange={e => setLaborForm({ ...laborForm, unit: e.target.value })}>
                                        <option value="hora">Hora</option>
                                        <option value="unidad">Unidad</option>
                                        <option value="pieza">Pieza</option>
                                        <option value="metro">Metro</option>
                                        <option value="kg">Kilogramo</option>
                                        <option value="litro">Litro</option>
                                    </select>
                                </div>
                            </div>

                            {laborForm.type === 'Interno' ? (
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Sector</label>
                                    <select className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" value={laborForm.sector_id || ''} onChange={e => setLaborForm({ ...laborForm, sector_id: e.target.value ? Number(e.target.value) : null })}>
                                        <option value="">Seleccionar sector...</option>
                                        {sectors.filter(s => s.active).map(s => (<option key={s.id} value={s.id}>{s.name}</option>))}
                                    </select>
                                </div>
                            ) : (
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Proveedor</label>
                                    <select className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" value={laborForm.provider_id || ''} onChange={e => setLaborForm({ ...laborForm, provider_id: e.target.value ? Number(e.target.value) : null })}>
                                        <option value="">Seleccionar proveedor...</option>
                                        {providers.map(p => (<option key={p.id} value={p.id}>{p.name}</option>))}
                                    </select>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Tipo de Costo</label>
                                    <select className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" value={laborForm.cost_type} onChange={e => setLaborForm({ ...laborForm, cost_type: e.target.value as 'hour' | 'unit' })}>
                                        <option value="hour">Por Hora</option>
                                        <option value="unit">Por Unidad</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase">Costo ({laborForm.cost_type === 'hour' ? '/hr' : `/ ${laborForm.unit}`})</label>
                                    <input type="text" className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" value={laborForm.cost} onChange={e => {
                                        const val = e.target.value.replace(/[^0-9.,]/g, '').replace(',', '.');
                                        setLaborForm({ ...laborForm, cost: val as any });
                                    }} />
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-gray-500 uppercase">Notas</label>
                                <textarea className="w-full border border-gray-300 p-2.5 rounded-xl font-bold" rows={2} value={laborForm.notes} onChange={e => setLaborForm({ ...laborForm, notes: e.target.value })} placeholder="Notas adicionales..." />
                            </div>

                            <div className="flex items-center gap-2">
                                <input type="checkbox" id="laborActive" checked={laborForm.active} onChange={e => setLaborForm({ ...laborForm, active: e.target.checked })} />
                                <label htmlFor="laborActive" className="font-bold text-sm">Operación activa</label>
                            </div>
                        </div>
                        <div className="flex gap-3 mt-6">
                            <button onClick={() => setIsLaborModalOpen(false)} className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition">
                                Cancelar
                            </button>
                            <button onClick={saveLabor} disabled={!laborForm.name} className="flex-1 px-4 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold transition disabled:opacity-50">
                                <Save size={18} className="inline mr-2" />
                                Guardar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* DELETE CONFIRMATION MODAL */}
            {isDeleteModalOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl animate-in zoom-in duration-200">
                        <div className="flex items-center justify-center w-16 h-16 bg-red-100 rounded-full mx-auto mb-4">
                            <Trash2 className="text-red-600" size={32} />
                        </div>
                        <h2 className="text-xl font-bold text-gray-800 text-center mb-2">Confirmar Eliminación</h2>
                        <p className="text-gray-500 text-center mb-6">
                            ¿Estás seguro de eliminar la receta <br/>
                            <span className="font-bold text-gray-800">"{deleteRecipeName}"</span>?<br/>
                            <span className="text-red-500 text-sm">Esta acción no se puede deshacer.</span>
                        </p>
                        <div className="flex gap-3">
                            <button 
                                onClick={() => setIsDeleteModalOpen(false)}
                                className="flex-1 px-4 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition"
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={() => deleteRecipeId && deleteRecipe(deleteRecipeId)}
                                className="flex-1 px-4 py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold transition"
                            >
                                Eliminar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* SUCCESS MODAL */}
            {isSuccessModalOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl animate-in zoom-in duration-200 text-center">
                        <div className="flex items-center justify-center w-20 h-20 bg-emerald-100 rounded-full mx-auto mb-6 shadow-xl shadow-emerald-50">
                            <Check className="text-emerald-600" size={40} />
                        </div>
                        <h2 className="text-2xl font-bold text-gray-800 mb-2">{successModalData.title}</h2>
                        <p className="text-gray-500 font-bold leading-relaxed mb-6">
                            {successModalData.message}
                        </p>
                        {successModalData.orderId && (
                            <button 
                                onClick={() => {
                                    setIsSuccessModalOpen(false);
                                    setShowLabelsModal(true);
                                }}
                                className="w-full mb-3 px-6 py-3 bg-indigo-50 text-indigo-600 border-2 border-indigo-200 rounded-xl font-bold transition-all hover:bg-indigo-100 active:scale-95 flex items-center justify-center gap-2"
                            >
                                <Tag size={18} />
                                Imprimir Etiquetas
                            </button>
                        )}
                        {successModalData.orderId && (
                            <button 
                                onClick={() => {
                                    setIsSuccessModalOpen(false);
                                    setShowWMSModal(true);
                                }}
                                className="w-full mb-3 px-6 py-3 bg-indigo-600 text-white border-2 border-indigo-600 rounded-xl font-bold transition-all hover:bg-indigo-700 active:scale-95 flex items-center justify-center gap-2 shadow-lg shadow-indigo-200"
                            >
                                UBICAR EN WMS (RECOMENDADO)
                            </button>
                        )}
                        <button 
                            onClick={() => setIsSuccessModalOpen(false)}
                            className="w-full px-6 py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold transition-all shadow-lg shadow-emerald-100 active:scale-95"
                        >
                            Excelente
                        </button>
                    </div>
                </div>
            )}

            <LabelsModal
                isOpen={showLabelsModal}
                onClose={() => setShowLabelsModal(false)}
                source="production_order"
                sourceId={lastCompletedOrderId || 0}
                companyName={empresaInfo?.name || 'TalleColor'}
                companyLogoUrl={empresaInfo?.logo_url}
                onSuccess={(total) => {
                    alert(`✅ ¡Impresión enviada exitosamente!\n${total} etiqueta(s) impresa(s).`);
                    setShowLabelsModal(false);
                }}
            />


            <StorageLocationModal
                isOpen={showWMSModal}
                items={wmsItems}
                onClose={() => setShowWMSModal(false)}
                onSuccess={() => {
                    setShowWMSModal(false);
                    alert('Asignación de WMS exitosa.');
                }}
            />

        </div>
    );
}

