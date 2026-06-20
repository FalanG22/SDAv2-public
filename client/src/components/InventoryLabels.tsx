import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { 
    Printer, Search, Package, X, Plus, Minus, 
    Tag, Warehouse, History, CheckCircle2, RotateCcw
} from 'lucide-react';
import Barcode from 'react-barcode';
import { QRCodeSVG } from 'qrcode.react';

interface StockItem {
    variant_id: number;
    article_id: number;
    article_name: string;
    article_sku: string;
    comportamiento: string;
    barcode: string;
    color_name: string;
    color_code: string;
    color_hex: string;
    size_code: string;
    stock_quantity: number;
    warehouse_name: string;
    selectedQty: number;
}

interface LabelHistoryItem {
    id: number;
    serial_number: string;
    sku: string;
    product_name: string;
    quantity: number;
    printed_at: string;
    printed_by_name: string;
}

const LABEL_TEMPLATES = {
    producto: {
        name: 'Producto',
        width: 50,
        height: 30,
        description: '50mm x 30mm - Etiqueta estándar'
    },
    estante: {
        name: 'Estante/Góndola',
        width: 70,
        height: 25,
        description: '70mm x 25mm - Etiqueta de ubicación'
    },
    serial: {
        name: 'Serie Única',
        width: 60,
        height: 40,
        description: '60mm x 40mm - Con número de serie único'
    }
};

export default function InventoryLabels() {
    const [activeTab, setActiveTab] = useState<'print' | 'history'>('print');
    const [search, setSearch] = useState('');
    const [warehouseId, setWarehouseId] = useState<number | null>(null);
    const [warehouses, setWarehouses] = useState<any[]>([]);
    const [stockItems, setStockItems] = useState<StockItem[]>([]);
    const [selectedItems, setSelectedItems] = useState<StockItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [history, setHistory] = useState<LabelHistoryItem[]>([]);
    const [historyPagination, setHistoryPagination] = useState({ page: 1, total: 0, totalPages: 1 });
    const [selectedTemplate, setSelectedTemplate] = useState<'producto' | 'estante' | 'serial'>('serial');
    const [showPreview, setShowPreview] = useState(false);
    const [lastPrintedLabels, setLastPrintedLabels] = useState<any[]>([]);
    const [reprinting, setReprinting] = useState(false);
    const [empresaInfo, setEmpresaInfo] = useState<{ name: string; logo_url: string } | null>(null);

    useEffect(() => {
        fetchWarehouses();
        fetchStockItems();
        fetchEmpresaInfo();
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search.length >= 2 || warehouseId || search === '') {
                fetchStockItems();
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [search, warehouseId]);

    const fetchWarehouses = async () => {
        try {
            const res = await api.get('/production/inventory/labels/warehouses');
            setWarehouses(res.data);
        } catch (err) {
            console.error('Error fetching warehouses:', err);
        }
    };

    const fetchEmpresaInfo = async () => {
        try {
            const res = await api.get('/production/empresa-info');
            setEmpresaInfo(res.data);
        } catch (err) {
            console.error('Error fetching empresa info:', err);
        }
    };

    const fetchStockItems = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.append('q', search);
            if (warehouseId) params.append('warehouseId', String(warehouseId));
            
            const res = await api.get(`/production/inventory/labels/stock?${params}`);
            setStockItems(res.data.map((item: any) => ({
                ...item,
                selectedQty: 0
            })));
        } catch (err) {
            console.error('Error fetching stock:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchHistory = async (page = 1) => {
        try {
            const res = await api.get(`/production/inventory/labels/history?page=${page}&limit=50`);
            setHistory(res.data.data);
            setHistoryPagination(res.data.pagination);
        } catch (err) {
            console.error('Error fetching history:', err);
        }
    };

    useEffect(() => {
        if (activeTab === 'history') {
            fetchHistory();
        }
    }, [activeTab]);

    const handleReprint = async (item: LabelHistoryItem) => {
        setReprinting(true);
        try {
            const printWindow = window.open('', '_blank', 'width=800,height=600');
            if (!printWindow) {
                alert('Por favor permita ventanas emergentes para imprimir');
                setReprinting(false);
                return;
            }

            const template = LABEL_TEMPLATES[selectedTemplate];
            const barcodeValue = item.sku || `SKU-${item.id}`;

            const labelsHtml = `
                <div style="
                    width: ${template.width}mm;
                    height: ${template.height}mm;
                    border: 2px solid #000;
                    padding: 3mm;
                    margin: 2mm;
                    display: inline-block;
                    vertical-align: top;
                    box-sizing: border-box;
                    page-break-inside: avoid;
                ">
                    <div style="font-weight: bold; font-size: 9px; text-align: center; border-bottom: 1px solid #000; padding-bottom: 2mm;">
                        ${empresaInfo?.logo_url ? `<img src="${empresaInfo.logo_url}" style="max-height: 8mm; max-width: 100%;" />` : empresaInfo?.name || 'TalleColor'}
                    </div>
                    <div style="display: flex; justify-content: space-between; padding: 2mm 0; gap: 2mm;">
                        <div style="width: 48%; text-align: center; border-right: 1px solid #ccc; padding-right: 2mm;">
                            <div style="font-size: 7px; font-weight: bold; color: #000; margin-bottom: 1mm;">📦 INFO</div>
                            <div style="font-size: 10px; font-weight: bold; font-family: monospace;">${item.sku ? item.sku : barcodeValue}</div>
                            <div style="font-size: 7px; margin-top: 1mm; font-family: monospace;">${item.sku && barcodeValue !== item.sku ? barcodeValue : ''}</div>
                        </div>
                            <div style="width: 48%; text-align: center;">
                                <div style="font-size: 7px; font-weight: bold; color: #000; margin-bottom: 1mm;">🔗 SERIE</div>
                                <img src="https://api.qrserver.com/v1/create-qr-code/?size=90x90&data=${encodeURIComponent(window.location.origin + '/stock-lookup?serial=' + item.serial_number)}" style="width: 15mm; height: 15mm;" />
                                <div style="font-size: 9px; font-weight: bold; margin-top: 1mm; font-family: monospace;">${item.serial_number}</div>
                            </div>
                    </div>
                    <div style="font-size: 6px; text-align: center; border-top: 1px solid #000; padding-top: 1mm;">
                        ${item.product_name ? (item.product_name.substring(0, 30) + (item.product_name.length > 30 ? '...' : '')) : (barcodeValue || 'Sin Descripción')}
                    </div>
                </div>
            `;

            printWindow.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Reimpresión - ${item.serial_number}</title>
                    <style>
                        @page { margin: 5mm; }
                        body { margin: 0; padding: 5mm; }
                        @media print {
                            body { -webkit-print-color-adjust: exact; }
                        }
                    </style>
                </head>
                <body>
                    ${labelsHtml}
                    <script>
                        window.onload = function() {
                            window.print();
                            window.onafterprint = function() {
                                window.close();
                            };
                        };
                    </script>
                </body>
                </html>
            `);
            printWindow.document.close();
        } catch (err) {
            console.error('Error reprinting label:', err);
            alert('Error al reimprimir etiqueta');
        } finally {
            setReprinting(false);
        }
    };

    const toggleItemSelection = (item: StockItem) => {
        const existing = selectedItems.find(i => i.variant_id === item.variant_id);
        if (existing) {
            setSelectedItems(selectedItems.filter(i => i.variant_id !== item.variant_id));
        } else {
            setSelectedItems([...selectedItems, { ...item, selectedQty: 1 }]);
        }
    };

    const updateItemQty = (variantId: number, qty: number) => {
        setSelectedItems(selectedItems.map(item => 
            item.variant_id === variantId 
                ? { ...item, selectedQty: Math.max(0, Math.min(qty, item.stock_quantity)) }
                : item
        ).filter(item => item.selectedQty > 0));
    };

    const totalLabels = selectedItems.reduce((sum, item) => sum + item.selectedQty, 0);

    const handlePrint = async () => {
        if (totalLabels === 0) return;
        
        setPrinting(true);
        try {
            const itemsToPrint = selectedItems.map(item => {
                const isMatricial = item.comportamiento === 'Matrical';
                const sku = isMatricial
                    ? `${item.article_sku}-${item.color_code}-${item.size_code}`
                    : (item.barcode || item.article_sku);
                return {
                    variant_id: item.variant_id,
                    article_id: item.article_id,
                    product_name: `${item.article_name} - ${item.color_name} / ${item.size_code}`,
                    sku,
                    quantity: item.selectedQty
                };
            });

            const res = await api.post('/production/inventory/labels/print', {
                items: itemsToPrint,
                template: selectedTemplate
            });

            setLastPrintedLabels(res.data.labels || []);
            
            // Open print window
            const printWindow = window.open('', '_blank', 'width=800,height=600');
            if (!printWindow) {
                alert('Por favor permita ventanas emergentes para imprimir');
                setPrinting(false);
                return;
            }

            const template = LABEL_TEMPLATES[selectedTemplate];
            
            let labelsHtml = '';
            const labels = res.data.labels || [];
            
            for (const label of labels) {
                const barcodeValue = label.sku || `SKU-${label.article_id}`;
                const qrValue = `${window.location.origin}/stock/${label.article_id}?serial=${label.serial_number}`;
                
                labelsHtml += `
                    <div style="
                        width: ${template.width}mm;
                        height: ${template.height}mm;
                        border: 2px solid #000;
                        padding: 3mm;
                        margin: 2mm;
                        display: inline-block;
                        vertical-align: top;
                        box-sizing: border-box;
                        page-break-inside: avoid;
                    ">
                        <div style="font-weight: bold; font-size: 9px; text-align: center; border-bottom: 1px solid #000; padding-bottom: 2mm;">
                            ${empresaInfo?.logo_url ? `<img src="${empresaInfo.logo_url}" style="max-height: 8mm; max-width: 100%;" />` : empresaInfo?.name || 'TalleColor'}
                        </div>
                        <div style="display: flex; justify-content: space-between; padding: 2mm 0; gap: 2mm;">
                            <div style="width: 48%; text-align: center; border-right: 1px solid #ccc; padding-right: 2mm;">
                                <div style="font-size: 7px; font-weight: bold; color: #000; margin-bottom: 1mm;">📦 INFO</div>
                                <div style="font-size: 10px; font-weight: bold; font-family: monospace;">${label.sku ? label.sku : barcodeValue}</div>
                                <div style="font-size: 7px; margin-top: 1mm; font-family: monospace;">${label.sku && barcodeValue !== label.sku ? barcodeValue : ''}</div>
                            </div>
                            <div style="width: 48%; text-align: center;">
                                <div style="font-size: 7px; font-weight: bold; color: #000; margin-bottom: 1mm;">🔗 SERIE</div>
                                <img src="https://api.qrserver.com/v1/create-qr-code/?size=90x90&data=${encodeURIComponent(window.location.origin + '/stock-lookup?serial=' + label.serial_number)}" style="width: 15mm; height: 15mm;" />
                                <div style="font-size: 9px; font-weight: bold; margin-top: 1mm; font-family: monospace;">${label.serial_number}</div>
                            </div>
                        </div>
                        <div style="font-size: 6px; text-align: center; border-top: 1px solid #000; padding-top: 1mm;">
                            ${label.product_name?.substring(0, 25)}${label.product_name?.length > 25 ? '...' : ''}
                        </div>
                    </div>
                `;
            }

            printWindow.document.write(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Etiquetas de Inventario</title>
                    <style>
                        @page { margin: 5mm; }
                        body { margin: 0; padding: 5mm; }
                        @media print {
                            body { -webkit-print-color-adjust: exact; }
                        }
                    </style>
                </head>
                <body>
                    ${labelsHtml}
                    <script>
                        window.onload = function() {
                            window.print();
                            window.onafterprint = function() {
                                window.close();
                            };
                        };
                    </script>
                </body>
                </html>
            `);
            printWindow.document.close();

            const total = res.data.total || labels.length;
            alert(`✅ ¡Impresión enviada exitosamente!\n${total} etiqueta(s) impresa(s).`);
            
            setSelectedItems([]);
            setShowPreview(true);
        } catch (err) {
            console.error('Error printing labels:', err);
            alert('Error al imprimir etiquetas');
        } finally {
            setPrinting(false);
        }
    };

    return (
        <div className="p-6 min-h-screen bg-slate-50/20">
            <div className="max-w-7xl mx-auto">
                <header className="flex items-center gap-4 mb-8">
                    <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200">
                        <Tag className="w-7 h-7 text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800">Etiquetas de Inventario</h1>
                        <p className="text-sm text-slate-500">Genere etiquetas con números de serie únicos para su stock</p>
                    </div>
                </header>

                <div className="flex gap-2 mb-6">
                    <button
                        onClick={() => setActiveTab('print')}
                        className={`px-6 py-3 rounded-xl font-bold transition-all ${
                            activeTab === 'print' 
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' 
                                : 'bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                        <Printer className="w-4 h-4 inline mr-2" />
                        Imprimir Etiquetas
                    </button>
                    <button
                        onClick={() => setActiveTab('history')}
                        className={`px-6 py-3 rounded-xl font-bold transition-all ${
                            activeTab === 'history' 
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' 
                                : 'bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                        <History className="w-4 h-4 inline mr-2" />
                        Historial
                    </button>
                </div>

                {activeTab === 'print' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2 space-y-4">
                            <div className="bg-white rounded-2xl shadow-sm border p-4">
                                <div className="flex gap-3">
                                    <div className="flex-1 relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                        <input
                                            type="text"
                                            placeholder="Buscar artículo por nombre, SKU o código de barras..."
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        />
                                    </div>
                                    <select
                                        value={warehouseId || ''}
                                        onChange={(e) => setWarehouseId(e.target.value ? Number(e.target.value) : null)}
                                        className="px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="">Todos los depósitos</option>
                                        {warehouses.map(w => (
                                            <option key={w.id} value={w.id}>{w.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
                                <table className="w-full text-sm">
                                    <thead className="bg-slate-50 border-b">
                                        <tr>
                                            <th className="text-left p-3 font-semibold text-slate-600 w-10"></th>
                                            <th className="text-left p-3 font-semibold text-slate-600">Artículo</th>
                                            <th className="text-left p-3 font-semibold text-slate-600">Color/Talle</th>
                                            <th className="text-right p-3 font-semibold text-slate-600">Stock</th>
                                            <th className="text-left p-3 font-semibold text-slate-600">Depósito</th>
                                            <th className="text-center p-3 font-semibold text-slate-600">Etiquetas</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={6} className="p-8 text-center text-slate-400">Cargando...</td></tr>
                                        ) : stockItems.length === 0 ? (
                                            <tr><td colSpan={6} className="p-8 text-center text-slate-400">No hay items con stock</td></tr>
                                        ) : (
                                            stockItems.map(item => {
                                                const isSelected = selectedItems.some(i => i.variant_id === item.variant_id);
                                                const selected = selectedItems.find(i => i.variant_id === item.variant_id);
                                                return (
                                                    <tr key={item.variant_id} className={`border-b hover:bg-slate-50 transition ${isSelected ? 'bg-indigo-50' : ''}`}>
                                                        <td className="p-3">
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => toggleItemSelection(item)}
                                                                className="w-5 h-5 rounded border-slate-300 text-indigo-600"
                                                            />
                                                        </td>
                                                        <td className="p-3">
                                                            <div className="font-semibold text-slate-800">{item.article_name}</div>
                                                            <div className="text-xs text-slate-500">{item.article_sku}</div>
                                                        </td>
                                                        <td className="p-3">
                                                            <div className="flex items-center gap-2">
                                                                <span className="w-3 h-3 rounded-full border" style={{ backgroundColor: item.color_hex || '#eee' }}></span>
                                                                <span>{item.color_name} / {item.size_code}</span>
                                                            </div>
                                                        </td>
                                                        <td className="p-3 text-right font-bold text-slate-600">{item.stock_quantity}</td>
                                                        <td className="p-3 text-slate-500">{item.warehouse_name || '-'}</td>
                                                        <td className="p-3">
                                                            {isSelected && (
                                                                <div className="flex items-center justify-center gap-1">
                                                                    <button
                                                                        onClick={() => updateItemQty(item.variant_id, (selected?.selectedQty || 1) - 1)}
                                                                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold"
                                                                    >
                                                                        <Minus className="w-4 h-4" />
                                                                    </button>
                                                                    <input
                                                                        type="number"
                                                                        min={0}
                                                                        max={item.stock_quantity}
                                                                        value={selected?.selectedQty || 0}
                                                                        onChange={(e) => updateItemQty(item.variant_id, parseInt(e.target.value) || 0)}
                                                                        className="w-14 text-center border border-slate-200 rounded-lg py-1"
                                                                    />
                                                                    <button
                                                                        onClick={() => updateItemQty(item.variant_id, (selected?.selectedQty || 0) + 1)}
                                                                        className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold"
                                                                    >
                                                                        <Plus className="w-4 h-4" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="bg-white rounded-2xl shadow-sm border p-6">
                                <h3 className="font-bold text-slate-800 mb-4">Configuración</h3>
                                
                                <div className="mb-4">
                                    <label className="block text-sm font-semibold text-slate-700 mb-2">Plantilla</label>
                                    <div className="space-y-2">
                                        {Object.entries(LABEL_TEMPLATES).map(([key, tmpl]) => (
                                            <button
                                                key={key}
                                                onClick={() => setSelectedTemplate(key as any)}
                                                className={`w-full p-3 rounded-xl border-2 text-left transition-all ${
                                                    selectedTemplate === key 
                                                        ? 'border-indigo-500 bg-indigo-50' 
                                                        : 'border-slate-200 hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="font-bold text-slate-800">{tmpl.name}</div>
                                                <div className="text-xs text-slate-500">{tmpl.description}</div>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="border-t pt-4">
                                    <div className="flex justify-between items-center mb-4">
                                        <span className="font-semibold text-slate-600">Total etiquetas:</span>
                                        <span className="text-2xl font-bold text-indigo-600">{totalLabels}</span>
                                    </div>
                                    
                                    <button
                                        onClick={handlePrint}
                                        disabled={totalLabels === 0 || printing}
                                        className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition shadow-lg shadow-indigo-200"
                                    >
                                        {printing ? (
                                            <>Generando...</>
                                        ) : (
                                            <>
                                                <Printer className="w-5 h-5" />
                                                Imprimir {totalLabels > 0 && `(${totalLabels})`}
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {selectedItems.length > 0 && (
                                <div className="bg-white rounded-2xl shadow-sm border p-4">
                                    <h4 className="font-semibold text-slate-700 mb-3">Items seleccionados</h4>
                                    <div className="space-y-2 max-h-60 overflow-y-auto">
                                        {selectedItems.map(item => (
                                            <div key={item.variant_id} className="flex justify-between items-center p-2 bg-slate-50 rounded-lg">
                                                <div className="text-sm">
                                                    <div className="font-medium text-slate-800 truncate max-w-[200px]">{item.article_name}</div>
                                                    <div className="text-xs text-slate-500">{item.color_name} / {item.size_code}</div>
                                                </div>
                                                <div className="font-bold text-indigo-600">x{item.selectedQty}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === 'history' && (
                    <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 border-b">
                                <tr>
                                    <th className="text-left p-3 font-semibold text-slate-600">Fecha</th>
                                    <th className="text-left p-3 font-semibold text-slate-600">Producto</th>
                                    <th className="text-left p-3 font-semibold text-slate-600">SKU</th>
                                    <th className="text-left p-3 font-semibold text-slate-600">N° Serie</th>
                                    <th className="text-left p-3 font-semibold text-slate-600">Impreso por</th>
                                    <th className="text-center p-3 font-semibold text-slate-600">Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                {history.length === 0 ? (
                                    <tr><td colSpan={6} className="p-8 text-center text-slate-400">No hay historial</td></tr>
                                ) : (
                                    history.map(item => (
                                        <tr key={item.id} className="border-b hover:bg-slate-50">
                                            <td className="p-3 text-slate-600">
                                                {new Date(item.printed_at).toLocaleString('es-AR')}
                                            </td>
                                            <td className="p-3 font-medium text-slate-800">{item.product_name}</td>
                                            <td className="p-3 font-mono text-xs">{item.sku}</td>
                                            <td className="p-3 font-mono text-xs text-indigo-600">{item.serial_number}</td>
                                            <td className="p-3 text-slate-500">{item.printed_by_name || '-'}</td>
                                            <td className="p-3 text-center">
                                                <button
                                                    onClick={() => handleReprint(item)}
                                                    disabled={reprinting}
                                                    className="px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg font-semibold text-xs hover:bg-indigo-100 transition"
                                                >
                                                    <Printer className="w-3 h-3 inline mr-1" />
                                                    Reimprimir
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

