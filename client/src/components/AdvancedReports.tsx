import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { useToast } from './Toast';
import * as XLSX from 'xlsx';
import {
    BarChart3, TrendingUp, Users, ShoppingCart, Package, DollarSign,
    Calendar, Filter, Download, FileSpreadsheet, ChevronDown, Search,
    RefreshCw, PieChart, Activity, ArrowUpRight, ArrowDownRight,
    Building2, Truck, CreditCard, Warehouse
} from 'lucide-react';
import {
    AreaChart, Area, BarChart, Bar, PieChart as RePieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line
} from 'recharts';

const REPORT_TYPES = [
    { id: 'executive', label: 'Resumen Ejecutivo', icon: Activity, category: 'General' },
    { id: 'sales-by-article', label: 'Ventas por Artículo', icon: Package, category: 'Ventas' },
    { id: 'sales-by-period', label: 'Ventas por Período', icon: Calendar, category: 'Ventas' },
    { id: 'sales-by-customer', label: 'Ventas por Cliente', icon: Users, category: 'Ventas' },
    { id: 'sales-by-salesperson', label: 'Ventas por Vendedor', icon: Users, category: 'Ventas' },
    { id: 'sales-by-payment', label: 'Ventas por Método de Pago', icon: CreditCard, category: 'Ventas' },
    { id: 'sales-by-warehouse', label: 'Ventas por Depósito', icon: Warehouse, category: 'Ventas' },
    { id: 'purchases-by-provider', label: 'Compras por Proveedor', icon: Truck, category: 'Compras' },
    { id: 'stock-by-warehouse', label: 'Stock por Depósito', icon: Building2, category: 'Inventario' },
    { id: 'customer-account-balance', label: 'Cta. Cte. Clientes', icon: DollarSign, category: 'Finanzas' },
];

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'];

const COLUMN_LABELS: Record<string, string> = {
    // Generales
    id: 'ID', sku: 'SKU', name: 'Nombre', status: 'Estado',
    docdate: 'Fecha', docnumber: 'Comprobante', period: 'Período',
    category: 'Categoría', type: 'Tipo',
    // Clientes
    customer_id: 'ID Cliente', customer_name: 'Cliente',
    customer_taxid: 'CUIT', customer_email: 'Email',
    taxid: 'CUIT', email: 'Email', phone: 'Teléfono', address: 'Dirección',
    accountbalance: 'Saldo Cta.',
    // Artículos / Variantes
    article_id: 'ID Art.', article_name: 'Artículo',
    article_sku: 'SKU Art.', article_type: 'Tipo Art.',
    variant_id: 'ID Variante', barcode: 'Cód. Barras',
    brand_name: 'Marca', family_name: 'Familia',
    color_name: 'Color', color_code: 'Cód. Color', size_code: 'Talle',
    unit_price: 'Precio Unit.', line_total: 'Total Línea',
    avg_price: 'Precio Prom.', min_price: 'Precio Mín.', max_price: 'Precio Máx.',
    // Proveedores
    provider_id: 'ID Prov.', provider_name: 'Proveedor',
    legalname: 'Razón Social',
    // Vendedores
    salesperson_id: 'ID Vendedor', salesperson_name: 'Vendedor',
    commissionrate: 'Comisión %',
    // Depósitos
    warehouse_id: 'ID Depósito', warehouse_name: 'Depósito',
    warehouse_type: 'Tipo Depósito',
    // Montos
    total_revenue: 'Ingresos', total_sales: 'Ventas',
    total_spent: 'Total Gastado', total_amount: 'Monto Total',
    total_net: 'Neto', total_iva: 'IVA', total_debt: 'Deuda Total',
    total_commission: 'Comisión Total', total_cargos: 'Total Cargos',
    total_abonos: 'Total Abonos', total_qty: 'Cant. Total',
    gross_revenue: 'Ingreso Bruto',
    // Cantidades / Conteos
    sale_count: 'Cant. Ventas', purchase_count: 'Cant. Compras',
    transaction_count: 'Cant. Transac.', item_count: 'Items',
    quantity: 'Cantidad', qty: 'Cant.',
    stock_qty: 'Stock', reserved_qty: 'Reservado', available_qty: 'Disponible',
    stock_quantity: 'Stock', total_units: 'Unidades',
    variants_with_stock: 'Variantes c/Stock', customers_with_debt: 'Clientes c/Deuda',
    unique_customers: 'Clientes Únicos',
    // Promedios
    avg_ticket: 'Ticket Promedio', avg_amount: 'Monto Prom.',
    avg_sale: 'Venta Prom.',
    // Fechas
    first_purchase: '1er Compra', last_purchase: 'Última Compra',
    last_payment: 'Último Pago', days_since_last_purchase: 'Días Últ. Compra',
    days_overdue: 'Días Vencido',
    // Pagos
    method: 'Método de Pago', payment_condition: 'Condición de Pago',
    percentage: 'Porcentaje',
    // Compras
    purchase_order: 'OC', remito: 'Remito',
    input_name: 'Insumo', input_sku: 'SKU Insumo',
    // Varios
    origin: 'Origen', destination: 'Destino',
    balance: 'Saldo', commission: 'Comisión',
    discount: 'Descuento', cost: 'Costo', profit: 'Ganancia', margin: 'Margen',
    weight_kg: 'Peso (kg)', volume_m3: 'Vol. (m³)',
    delivery_days: 'Días Entrega',
    // Específicos por reporte
    min_sale: 'Venta Mín.', max_sale: 'Venta Máx.',
    full_name: 'Nombre',
};

const AdvancedReports = () => {
    const { showToast } = useToast();
    const [selectedReport, setSelectedReport] = useState('executive');
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState<any[]>([]);
    const [executiveData, setExecutiveData] = useState<any>(null);
    const [filters, setFilters] = useState<any>({
        from: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0],
        to: new Date().toISOString().split('T')[0],
        groupBy: 'day',
        brandId: '',
        familyId: '',
        warehouseId: '',
        articleType: '',
        customerId: '',
        minPurchases: 0,
        showZero: false
    });
    const [filterOptions, setFilterOptions] = useState<any>({
        brands: [], families: [], warehouses: [], salespersons: [], customers: []
    });
    const [expandedGroup, setExpandedGroup] = useState<string>('Ventas');
    const [searchTerm, setSearchTerm] = useState('');
    const [filteredData, setFilteredData] = useState<any[]>([]);

    const loadFilters = useCallback(async () => {
        try {
            const res = await api.get('/advanced-reports/filters');
            setFilterOptions(res.data);
        } catch (e) { console.error(e); }
    }, []);

    useEffect(() => { loadFilters(); }, [loadFilters]);

    const fetchReport = useCallback(async () => {
        setLoading(true);
        try {
            let endpoint = '';
            const params: any = { from: filters.from, to: filters.to };

            switch (selectedReport) {
                case 'executive':
                    endpoint = '/advanced-reports/executive-summary';
                    break;
                case 'sales-by-article':
                    endpoint = '/advanced-reports/sales-by-article';
                    if (filters.brandId) params.brandId = filters.brandId;
                    if (filters.familyId) params.familyId = filters.familyId;
                    break;
                case 'sales-by-period':
                    endpoint = '/advanced-reports/sales-by-period';
                    params.groupBy = filters.groupBy;
                    break;
                case 'sales-by-customer':
                    endpoint = '/advanced-reports/sales-by-customer';
                    params.minPurchases = filters.minPurchases;
                    break;
                case 'sales-by-salesperson':
                    endpoint = '/advanced-reports/sales-by-salesperson';
                    break;
                case 'sales-by-payment':
                    endpoint = '/advanced-reports/sales-by-payment';
                    break;
                case 'sales-by-warehouse':
                    endpoint = '/advanced-reports/sales-by-warehouse';
                    break;
                case 'purchases-by-provider':
                    endpoint = '/advanced-reports/purchases-by-provider';
                    break;
                case 'stock-by-warehouse':
                    endpoint = '/advanced-reports/stock-by-warehouse-report';
                    delete params.from;
                    delete params.to;
                    if (filters.warehouseId) params.warehouseId = filters.warehouseId;
                    if (filters.articleType) params.articleType = filters.articleType;
                    break;
                case 'customer-account-balance':
                    endpoint = '/advanced-reports/customer-account-balance';
                    delete params.from;
                    delete params.to;
                    if (filters.customerId) params.customerId = filters.customerId;
                    params.showZero = filters.showZero;
                    break;
            }

            if (selectedReport === 'executive') {
                const res = await api.get(endpoint, { params });
                setExecutiveData(res.data);
                setData([]);
            } else {
                const res = await api.get(endpoint, { params });
                setData(res.data);
                setExecutiveData(null);
            }
            showToast('Reporte generado', 'success');
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al generar reporte', 'error');
        } finally {
            setLoading(false);
        }
    }, [selectedReport, filters, showToast]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (data.length > 0) {
                const lower = searchTerm.toLowerCase();
                setFilteredData(data.filter((row: any) =>
                    Object.values(row).some((v: any) =>
                        String(v).toLowerCase().includes(lower)
                    )
                ));
            } else {
                setFilteredData(data);
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [searchTerm, data]);

    const exportToExcel = () => {
        const exportData = data.length > 0 ? data : (executiveData ? [executiveData] : []);
        if (exportData.length === 0) {
            showToast('No hay datos para exportar', 'warning');
            return;
        }

        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Reporte');

        const reportLabel = REPORT_TYPES.find(r => r.id === selectedReport)?.label || 'Reporte';
        XLSX.writeFile(wb, `${reportLabel}_${filters.from}_${filters.to}.xlsx`);
        showToast('Excel descargado', 'success');
    };

    const exportToCSV = () => {
        const exportData = data.length > 0 ? data : [];
        if (exportData.length === 0) {
            showToast('No hay datos para exportar', 'warning');
            return;
        }

        const headers = Object.keys(exportData[0]).join(',');
        const rows = exportData.map(row =>
            Object.values(row).map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')
        );
        const csv = [headers, ...rows].join('\n');

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const reportLabel = REPORT_TYPES.find(r => r.id === selectedReport)?.label || 'Reporte';
        link.download = `${reportLabel}_${filters.from}_${filters.to}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        showToast('CSV descargado', 'success');
    };

    const fmt = (n: any) => Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtInt = (n: any) => Number(n || 0).toLocaleString('es-AR');

    const renderFilters = () => {
        const common = (
            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Desde</label>
                    <input type="date" value={filters.from} onChange={e => setFilters({ ...filters, from: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm" />
                </div>
                <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Hasta</label>
                    <input type="date" value={filters.to} onChange={e => setFilters({ ...filters, to: e.target.value })}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm" />
                </div>
            </div>
        );

        switch (selectedReport) {
            case 'sales-by-article':
                return (
                    <>
                        {common}
                        <div className="grid grid-cols-2 gap-3 mt-3">
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase">Marca</label>
                                <select value={filters.brandId} onChange={e => setFilters({ ...filters, brandId: e.target.value })}
                                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                    <option value="">Todas</option>
                                    {filterOptions.brands.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase">Familia</label>
                                <select value={filters.familyId} onChange={e => setFilters({ ...filters, familyId: e.target.value })}
                                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                    <option value="">Todas</option>
                                    {filterOptions.families.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
                                </select>
                            </div>
                        </div>
                    </>
                );
            case 'sales-by-period':
                return (
                    <>
                        {common}
                        <div className="mt-3">
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Agrupar por</label>
                            <select value={filters.groupBy} onChange={e => setFilters({ ...filters, groupBy: e.target.value })}
                                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                <option value="hour">Hora</option>
                                <option value="day">Día</option>
                                <option value="week">Semana</option>
                                <option value="month">Mes</option>
                            </select>
                        </div>
                    </>
                );
            case 'sales-by-customer':
                return (
                    <>
                        {common}
                        <div className="mt-3">
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Mín. compras</label>
                            <input type="number" value={filters.minPurchases} onChange={e => setFilters({ ...filters, minPurchases: Number(e.target.value) })}
                                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm" min={0} />
                        </div>
                    </>
                );
            case 'stock-by-warehouse':
                return (
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Depósito</label>
                            <select value={filters.warehouseId} onChange={e => setFilters({ ...filters, warehouseId: e.target.value })}
                                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                <option value="">Todos</option>
                                {filterOptions.warehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Tipo Artículo</label>
                            <select value={filters.articleType} onChange={e => setFilters({ ...filters, articleType: e.target.value })}
                                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                <option value="">Todos</option>
                                <option value="PT">Producto Terminado</option>
                                <option value="MP">Materia Prima</option>
                                <option value="SE">Semielaborado</option>
                            </select>
                        </div>
                    </div>
                );
            case 'customer-account-balance':
                return (
                    <div className="space-y-3">
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Cliente</label>
                            <select value={filters.customerId} onChange={e => setFilters({ ...filters, customerId: e.target.value })}
                                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                <option value="">Todos</option>
                                {filterOptions.customers.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={filters.showZero} onChange={e => setFilters({ ...filters, showZero: e.target.checked })}
                                className="w-4 h-4" />
                            <span className="text-xs font-bold text-slate-600">Mostrar saldo cero</span>
                        </label>
                    </div>
                );
            default:
                return common;
        }
    };

    const renderExecutiveSummary = () => {
        if (!executiveData) return null;
        const s = executiveData.sales || {};
        const p = executiveData.purchases || {};
        const c = executiveData.customers || {};
        const st = executiveData.stock || {};

        const kpis = [
            { label: 'Ventas', value: fmt(s.total_revenue), icon: TrendingUp, color: 'blue', sub: `${fmtInt(s.total_sales)} operaciones` },
            { label: 'Ticket Promedio', value: fmt(s.avg_ticket), icon: DollarSign, color: 'emerald', sub: `${fmtInt(s.unique_customers)} clientes` },
            { label: 'Compras', value: fmt(p.total_spent), icon: ShoppingCart, color: 'amber', sub: `IVA: ${fmt(p.total_iva)}` },
            { label: 'Stock Total', value: fmtInt(st.total_units), icon: Package, color: 'purple', sub: `${fmtInt(st.variants_with_stock)} variantes` },
            { label: 'Deuda Clientes', value: fmt(c.total_debt), icon: Users, color: 'red', sub: `${fmtInt(c.customers_with_debt)} con deuda` },
        ];

        return (
            <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                    {kpis.map((kpi, i) => {
                        const Icon = kpi.icon;
                        const colorMap: Record<string, string> = {
                            blue: 'bg-blue-50 text-blue-600 border-blue-200',
                            emerald: 'bg-emerald-50 text-emerald-600 border-emerald-200',
                            amber: 'bg-amber-50 text-amber-600 border-amber-200',
                            purple: 'bg-purple-50 text-purple-600 border-purple-200',
                            red: 'bg-red-50 text-red-600 border-red-200',
                        };
                        return (
                            <div key={i} className={`p-5 rounded-2xl border ${colorMap[kpi.color]} bg-white`}>
                                <div className="flex items-center gap-3 mb-2">
                                    <Icon size={20} />
                                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">{kpi.label}</span>
                                </div>
                                <p className="text-2xl font-bold">{kpi.value}</p>
                                <p className="text-[10px] font-bold opacity-60 mt-1">{kpi.sub}</p>
                            </div>
                        );
                    })}
                </div>

                {executiveData.paymentMethods && executiveData.paymentMethods.length > 0 && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6">
                        <h3 className="text-sm font-bold text-slate-800 uppercase mb-4">Métodos de Pago</h3>
                        <ResponsiveContainer width="100%" height={250}>
                            <RePieChart>
                                <Pie data={executiveData.paymentMethods} dataKey="total" nameKey="method" cx="50%" cy="50%" outerRadius={80} label>
                                    {executiveData.paymentMethods.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                                </Pie>
                                <Tooltip formatter={(v: any) => fmt(v)} />
                                <Legend />
                            </RePieChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>
        );
    };

    const renderChart = () => {
        if (data.length === 0) return null;

        switch (selectedReport) {
            case 'sales-by-period':
                return (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6">
                        <h3 className="text-sm font-bold text-slate-800 uppercase mb-4">Evolución de Ventas</h3>
                        <ResponsiveContainer width="100%" height={300}>
                            <AreaChart data={data}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                                <YAxis tick={{ fontSize: 10 }} />
                                <Tooltip formatter={(v: any) => fmt(v)} />
                                <Legend />
                                <Area type="monotone" dataKey="total_revenue" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.1} name="Ingresos" />
                                <Area type="monotone" dataKey="sale_count" stroke="#10b981" fill="#10b981" fillOpacity={0.1} name="Cantidad Ventas" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                );
            case 'sales-by-article':
                return (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6">
                        <h3 className="text-sm font-bold text-slate-800 uppercase mb-4">Top 10 Artículos por Ingresos</h3>
                        <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={data.slice(0, 10)}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis dataKey="article_name" tick={{ fontSize: 9 }} angle={-45} textAnchor="end" height={60} />
                                <YAxis tick={{ fontSize: 10 }} />
                                <Tooltip formatter={(v: any) => fmt(v)} />
                                <Bar dataKey="total_revenue" fill="#3b82f6" name="Ingresos" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                );
            case 'sales-by-customer':
                return (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6">
                        <h3 className="text-sm font-bold text-slate-800 uppercase mb-4">Top 10 Clientes</h3>
                        <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={data.slice(0, 10)}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis dataKey="customer_name" tick={{ fontSize: 9 }} angle={-45} textAnchor="end" height={60} />
                                <YAxis tick={{ fontSize: 10 }} />
                                <Tooltip formatter={(v: any) => typeof v === 'number' ? fmt(v) : v} />
                                <Bar dataKey="total_spent" fill="#10b981" name="Total Gastado" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                );
            case 'sales-by-payment':
                return (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6">
                        <h3 className="text-sm font-bold text-slate-800 uppercase mb-4">Distribución por Método de Pago</h3>
                        <ResponsiveContainer width="100%" height={250}>
                            <RePieChart>
                                <Pie data={data} dataKey="total_amount" nameKey="method" cx="50%" cy="50%" outerRadius={80} label>
                                    {data.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                                </Pie>
                                <Tooltip formatter={(v: any) => fmt(v)} />
                                <Legend />
                            </RePieChart>
                        </ResponsiveContainer>
                    </div>
                );
            default:
                return null;
        }
    };

    const renderTable = () => {
        const displayData = searchTerm ? filteredData : data;
        if (displayData.length === 0) return null;

        const columns = Object.keys(displayData[0]).filter(k => !k.endsWith('_id') && k !== 'movements');

        return (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                    <h3 className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                        {displayData.length} registros
                    </h3>
                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Buscar..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs w-48"
                            />
                        </div>
                    </div>
                </div>
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="sticky top-0 bg-slate-50">
                            <tr className="border-b border-slate-100">
                                {columns.map(col => (
                                    <th key={col} className="px-4 py-2.5 font-bold text-slate-500 uppercase text-[9px] tracking-wider whitespace-nowrap">
                                        {COLUMN_LABELS[col] || col.replace(/_/g, ' ')}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {displayData.map((row: any, i: number) => (
                                <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                                    {columns.map(col => (
                                        <td key={col} className="px-4 py-2 whitespace-nowrap">
                                            {col.includes('total') || col.includes('revenue') || col.includes('amount') || col.includes('spent') || col.includes('ticket') || col.includes('commission') || col.includes('balance') || col.includes('debt') || col.includes('net') || col.includes('iva')
                                                ? fmt(row[col])
                                                : col.includes('count') || col.includes('qty') || col.includes('quantity') || col.includes('units')
                                                    ? fmtInt(row[col])
                                                    : String(row[col] ?? '')}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        );
    };

    const currentReport = REPORT_TYPES.find(r => r.id === selectedReport);

    return (
        <div className="h-[calc(100vh-120px)] flex bg-slate-50 rounded-2xl overflow-hidden border border-slate-200">
            {/* Sidebar */}
            <div className="w-64 bg-white border-r border-slate-200 flex flex-col">
                <div className="p-5 border-b border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-tight flex items-center gap-2">
                        <BarChart3 size={18} className="text-blue-600" />
                        Informes
                    </h2>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-1">
                    {Object.entries(
                        REPORT_TYPES.reduce((acc, r) => {
                            if (!acc[r.category]) acc[r.category] = [];
                            acc[r.category].push(r);
                            return acc;
                        }, {} as Record<string, typeof REPORT_TYPES>)
                    ).map(([category, reports]) => (
                        <div key={category}>
                            <button
                                onClick={() => setExpandedGroup(expandedGroup === category ? '' : category)}
                                className="w-full flex items-center justify-between px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest hover:text-slate-600"
                            >
                                {category}
                                <ChevronDown size={12} className={`transition-transform ${expandedGroup === category ? 'rotate-180' : ''}`} />
                            </button>
                            {expandedGroup === category && reports.map(report => {
                                const Icon = report.icon;
                                const isActive = selectedReport === report.id;
                                return (
                                    <button
                                        key={report.id}
                                        onClick={() => setSelectedReport(report.id)}
                                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${isActive
                                            ? 'bg-blue-50 text-blue-700 shadow-sm'
                                            : 'text-slate-600 hover:bg-slate-50'
                                            }`}
                                    >
                                        <Icon size={16} className={isActive ? 'text-blue-600' : 'text-slate-400'} />
                                        {report.label}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col overflow-hidden">
                {/* Header */}
                <div className="bg-white border-b border-slate-200 p-5 flex items-center justify-between">
                    <div>
                        <h1 className="text-lg font-bold text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            {currentReport && <currentReport.icon size={20} className="text-blue-600" />}
                            {currentReport?.label}
                        </h1>
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={exportToCSV} className="px-3 py-2 bg-slate-100 text-slate-600 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-slate-200 transition flex items-center gap-1.5">
                            <Download size={12} /> CSV
                        </button>
                        <button onClick={exportToExcel} className="px-3 py-2 bg-emerald-100 text-emerald-700 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-emerald-200 transition flex items-center gap-1.5">
                            <FileSpreadsheet size={12} /> Excel
                        </button>
                    </div>
                </div>

                {/* Filters + Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Filters Panel */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <Filter size={16} className="text-slate-400" />
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Filtros</span>
                        </div>
                        {renderFilters()}
                        <button
                            onClick={fetchReport}
                            disabled={loading}
                            className="mt-4 w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 transition active:scale-95"
                        >
                            {loading ? <><RefreshCw size={14} className="animate-spin" /> Generando...</> : <><BarChart3 size={14} /> Generar Reporte</>}
                        </button>
                    </div>

                    {/* Results */}
                    {loading && (
                        <div className="flex justify-center py-20">
                            <RefreshCw size={32} className="animate-spin text-blue-600" />
                        </div>
                    )}

                    {!loading && executiveData && renderExecutiveSummary()}
                    {!loading && renderChart()}
                    {!loading && renderTable()}
                </div>
            </div>
        </div>
    );
};

export default AdvancedReports;

