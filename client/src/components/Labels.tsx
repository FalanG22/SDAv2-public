import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { X, Printer, QrCode, Tag, Package, LayoutGrid, FileText, Download } from 'lucide-react';
import Barcode from 'react-barcode';
import { QRCodeSVG } from 'qrcode.react';
import JsBarcode from 'jsbarcode';

interface LabelItem {
    id?: number;
    article_id?: number;
    recipe_id?: number;
    variant_id?: number;
    article_name?: string;
    color_name?: string;
    size_code?: string;
    article_sku?: string;
    product_name?: string;
    sku?: string;
    barcode?: string;
    quantity: number;
    selectedQty?: number;
    lot?: string;
    production_date?: string;
    input_id?: number;
}

interface LabelsModalProps {
    isOpen: boolean;
    onClose: () => void;
    source?: 'production_order' | 'remito' | 'article';
    sourceId?: number;
    companyName: string;
    companyLogoUrl?: string;
    sectorName?: string;
    onPrinted?: () => void;
    onSuccess?: (total: number) => void;
    articleData?: {
        id: number;
        name: string;
        sku: string;
        barcode?: string;
    };
}

const LABEL_TEMPLATES = {
    producto: {
        name: 'Producto',
        width: 50,
        height: 45,
        description: '50mm x 45mm - Etiqueta de producto'
    },
    estante: {
        name: 'Estante/Góndola',
        width: 70,
        height: 40,
        description: '70mm x 40mm - Etiqueta de ubicación'
    }
};

export default function LabelsModal({ isOpen, onClose, source, sourceId, companyName, companyLogoUrl, sectorName, onPrinted, onSuccess, articleData }: LabelsModalProps) {
    const [items, setItems] = useState<LabelItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedTemplate, setSelectedTemplate] = useState<'producto' | 'estante'>('producto');
    const [generating, setGenerating] = useState(false);
    const [labelQty, setLabelQty] = useState(1);

    useEffect(() => {
        if (isOpen) {
            if (source === 'article' && articleData) {
                const today = new Date().toISOString().split('T')[0];
                fetchVariantsForLabel();
            } else if (sourceId) {
                fetchLabelData();
            }
        }
    }, [isOpen, sourceId, source, articleData, labelQty]);

    const fetchVariantsForLabel = async () => {
        if (!articleData) return;
        try {
            const res = await api.get(`/articles/${articleData.id}`);
            const article = res.data;
            const today = new Date().toISOString().split('T')[0];
            const isMatricial = article.comportamiento === 'Matrical';
            
            if (isMatricial && article.variants && article.variants.length > 0) {
                const variantItems = article.variants
                    .filter((v: any) => v.colorid !== 99999 && v.sizeid !== 99999)
                    .map((v: any) => ({
                        article_id: article.id,
                        product_name: `${article.name} - ${v.colorname || ''} / ${v.sizecode || ''}`.replace(/ - \/ | \/ $/, ''),
                        sku: article.sku,
                        barcode: `${article.sku}-${v.colorcode}-${v.sizecode}`,
                        quantity: 100,
                        selectedQty: labelQty,
                        lot: `ART-${article.id}-${Date.now()}`,
                        production_date: today
                    }));
                setItems(variantItems);
            } else {
                setItems([{
                    article_id: articleData.id,
                    product_name: articleData.name,
                    sku: articleData.sku,
                    barcode: articleData.sku,
                    quantity: 100,
                    selectedQty: labelQty,
                    lot: `ART-${articleData.id}-${Date.now()}`,
                    production_date: today
                }]);
            }
        } catch (err) {
            console.error('Error fetching variants for label:', err);
            setItems([{
                article_id: articleData.id,
                product_name: articleData.name,
                sku: articleData.sku,
                barcode: articleData.sku,
                quantity: 100,
                selectedQty: labelQty,
                lot: `ART-${articleData.id}-${Date.now()}`,
                production_date: new Date().toISOString().split('T')[0]
            }]);
        }
    };

    const fetchLabelData = async () => {
        setLoading(true);
        try {
            const endpoint = source === 'production_order' 
                ? `/production/orders/${sourceId}/labels`
                : `/production/remitos/${sourceId}/labels`;
            const res = await api.get(endpoint);
            
            const itemsData = res.data.items || [];
            const today = new Date().toISOString().split('T')[0];
            
            setItems(itemsData.map((item: any) => ({
                ...item,
                selectedQty: item.quantity,
                lot: `${source}-${sourceId}-${Date.now()}`,
                production_date: today
            })));
        } catch (err) {
            console.error('Error fetching label data:', err);
        } finally {
            setLoading(false);
        }
    };

    const updateItemQty = (index: number, qty: number) => {
        setItems(prev => prev.map((item, i) => 
            i === index ? { ...item, selectedQty: Math.max(1, Math.min(qty, item.quantity)) } : item
        ));
    };

    const totalLabels = items.reduce((sum, item) => sum + (item.selectedQty || 0), 0);

    const handlePrint = async () => {
        setGenerating(true);
        
        try {
            let totalLabels = 0;
            
            // For production orders and remitos, save to database with unique serial numbers
            if (source === 'production_order' || source === 'remito') {
                const itemsToPrint = items.map(item => ({
                    variant_id: item.variant_id,
                    input_id: item.input_id,
                    article_id: item.article_id,
                    product_name: item.product_name || `${item.article_name || ''} - ${item.color_name || ''} / ${item.size_code || ''}`.replace(/ - \/ | \/ $/, ''),
                    sku: item.sku || item.barcode || item.article_sku,
                    quantity: item.selectedQty
                }));

                const res = await api.post('/production/labels/print', {
                    source,
                    sourceId,
                    items: itemsToPrint,
                    template: selectedTemplate
                });

                const savedLabels = res.data.labels || [];
                totalLabels = savedLabels.length;
                
                // Generate print HTML with saved serial numbers
                await generatePrintWindow(savedLabels);
                
                onPrinted?.();
            } else {
                // For articles, just print without saving to history
                await generatePrintWindow(null);
                totalLabels = labelQty;
            }
            
            // Show success message
            onSuccess?.(totalLabels);
        } catch (err) {
            console.error('Error printing labels:', err);
            alert('Error al imprimir etiquetas');
        } finally {
            setGenerating(false);
        }
    };

    const generateBarcodeDataUrl = (value: string): string => {
        const canvas = document.createElement('canvas');
        try {
            JsBarcode(canvas, value, {
                format: 'CODE128',
                width: 1,
                height: 40,
                displayValue: false,
                margin: 0
            });
            return canvas.toDataURL('image/png');
        } catch {
            return '';
        }
    };

    const generatePrintWindow = async (savedLabels: any[] | null) => {
        const printWindow = window.open('', '_blank', 'width=800,height=600');
        if (!printWindow) {
            alert('Por favor permita ventanas emergentes para imprimir');
            return;
        }

        const template = LABEL_TEMPLATES[selectedTemplate];
        
        const barcodeDataUrls: string[] = [];
        for (const item of items) {
            const barcodeValue = item.barcode || item.sku || `SKU-${item.article_id || item.recipe_id}`;
            barcodeDataUrls.push(generateBarcodeDataUrl(barcodeValue));
        }
        
        let labelsHtml = '';
        let labelIndex = 0;
        let barcodeUrlIndex = 0;
        
        for (const item of items) {
            const qty = source === 'article' ? labelQty : (item.selectedQty || 0);
            const barcodeValue = item.barcode || item.sku || `SKU-${item.article_id || item.recipe_id}`;
            const barcodeImg = barcodeDataUrls[barcodeUrlIndex] 
                ? `<img src="${barcodeDataUrls[barcodeUrlIndex]}" style="max-width: 100%; height: 15mm;" />`
                : `<div style="font-size: 9px; font-weight: bold; font-family: monospace;">${barcodeValue}</div>`;
            barcodeUrlIndex++;
            
            for (let i = 0; i < qty; i++) {
                const serialNumber = savedLabels?.[labelIndex]?.serial_number || item.lot || `SKU-${Date.now()}-${i}`;
                const qrValue = `${window.location.origin}/stock/${item.article_id || item.recipe_id}?serial=${serialNumber}`;
                
                const logoHtml = companyLogoUrl 
                    ? `<img src="${companyLogoUrl}" style="max-height: 10mm; max-width: 100%;" /><div style="font-size: 6px; margin-top: 1mm;">${companyName}</div>` 
                    : `<span>${companyName}</span>`;
                
                labelsHtml += `
                    <table style="width: ${template.width}mm; height: ${template.height}mm; border: 2px solid #000; padding: 2mm; margin: 2mm; box-sizing: border-box; page-break-inside: avoid; border-collapse: collapse;">
                        <tr>
                            <td style="font-weight: bold; font-size: 9px; text-align: center; border-bottom: 1px solid #000; padding: 1mm;">
                                ${logoHtml}
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 1mm 0;">
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="width: 50%; text-align: center; border-right: 1px solid #ccc; padding: 1mm;">
                                            <div style="font-size: 6px; font-weight: bold; color: #000;">📦 INFO</div>
                                            <div style="font-size: 9px; font-weight: bold; font-family: monospace;">${item.sku ? item.sku : barcodeValue}</div>
                                            <div style="font-size: 6px; font-family: monospace;">${item.sku && barcodeValue !== item.sku ? barcodeValue : ''}</div>
                                        </td>
                                        <td style="width: 50%; text-align: center; padding: 1mm;">
                                            <div style="font-size: 6px; font-weight: bold; color: #000;">🔗 SERIE</div>
                                            <img src="https://api.qrserver.com/v1/create-qr-code/?size=70x70&data=${encodeURIComponent(window.location.origin + '/stock-lookup?serial=' + serialNumber)}" style="width: 12mm; height: 12mm;" />
                                            <div style="font-size: 8px; font-weight: bold; font-family: monospace;">${serialNumber}</div>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 1mm 0; text-align: center;">
                                ${barcodeImg}
                            </td>
                        </tr>
                        <tr>
                            <td style="font-size: 5px; text-align: center; border-top: 1px solid #000; padding: 1mm;">
                                ${item.product_name ? (item.product_name.substring(0, 30) + (item.product_name.length > 30 ? '...' : '')) : (barcodeValue || 'Sin Descripción')}
                            </td>
                        </tr>
                    </table>
                `;
                labelIndex++;
            }
        }

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Etiquetas - ${source} #${sourceId}</title>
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
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-50 to-slate-50">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center">
                            <Tag className="w-5 h-5 text-indigo-600" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-800">Generar Etiquetas</h2>
                            <p className="text-xs text-slate-500">
                                {source === 'production_order' ? `Orden de Producción #${sourceId}` : 
                                 source === 'remito' ? `Remito #${sourceId}` : 
                                 articleData?.name || 'Artículo'}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg transition">
                        <X className="w-5 h-5 text-slate-400" />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto flex-1">
                    {loading ? (
                        <div className="text-center py-8 text-slate-400">Cargando...</div>
                    ) : items.length === 0 ? (
                        <div className="text-center py-8 text-slate-400">No hay items para etiquetar</div>
                    ) : (
                        <>
                            <div className="mb-6">
                                <label className="block text-sm font-semibold text-slate-700 mb-3">Plantilla de Etiqueta</label>
                                <div className="grid grid-cols-2 gap-3">
                                    {Object.entries(LABEL_TEMPLATES).map(([key, tmpl]) => (
                                        <button
                                            key={key}
                                            onClick={() => setSelectedTemplate(key as any)}
                                            className={`p-4 rounded-xl border-2 transition-all text-left ${
                                                selectedTemplate === key 
                                                    ? 'border-indigo-500 bg-indigo-50' 
                                                    : 'border-slate-200 hover:border-slate-300'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 mb-1">
                                                {key === 'producto' ? (
                                                    <Package className="w-4 h-4 text-indigo-600" />
                                                ) : (
                                                    <LayoutGrid className="w-4 h-4 text-indigo-600" />
                                                )}
                                                <span className="font-bold text-slate-800">{tmpl.name}</span>
                                            </div>
                                            <div className="text-xs text-slate-500">{tmpl.description}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mb-4">
                                <div className="flex items-center justify-between mb-3">
                                    <label className="text-sm font-semibold text-slate-700">
                                        {source === 'article' ? 'Cantidad de Etiquetas' : 'Items a Etiquetar'}
                                    </label>
                                    <span className="text-sm font-bold text-indigo-600">{source === 'article' ? labelQty : totalLabels} etiquetas</span>
                                </div>
                                
                                {source === 'article' ? (
                                    <div className="border border-slate-200 rounded-xl p-6 text-center">
                                        <div className="flex items-center justify-center gap-4 mb-4">
                                            <button
                                                onClick={() => setLabelQty(Math.max(1, labelQty - 1))}
                                                className="w-12 h-12 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-xl"
                                            >
                                                -
                                            </button>
                                            <input
                                                type="number"
                                                min={1}
                                                max={1000}
                                                value={labelQty}
                                                onChange={(e) => setLabelQty(parseInt(e.target.value) || 1)}
                                                className="w-24 text-center border-2 border-indigo-200 rounded-xl py-2 font-bold text-lg"
                                            />
                                            <button
                                                onClick={() => setLabelQty(labelQty + 1)}
                                                className="w-12 h-12 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-xl"
                                            >
                                                +
                                            </button>
                                        </div>
                                        <div className="flex flex-wrap justify-center gap-2">
                                            {[1, 5, 10, 25, 50, 100].map(q => (
                                                <button
                                                    key={q}
                                                    onClick={() => setLabelQty(q)}
                                                    className={`px-4 py-2 rounded-lg font-semibold text-sm transition ${
                                                        labelQty === q 
                                                            ? 'bg-indigo-500 text-white' 
                                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                                    }`}
                                                >
                                                    {q}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                                        <table className="w-full text-sm">
                                            <thead className="bg-slate-50">
                                                <tr>
                                                    <th className="text-left p-3 font-semibold text-slate-600">Producto</th>
                                                    <th className="text-left p-3 font-semibold text-slate-600">SKU</th>
                                                    <th className="text-center p-3 font-semibold text-slate-600">Cantidad</th>
                                                    <th className="text-center p-3 font-semibold text-slate-600">Etiquetas</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {items.map((item, idx) => (
                                                    <tr key={idx} className="border-t border-slate-100">
                                                        <td className="p-3">{item.product_name}</td>
                                                        <td className="p-3 font-mono text-xs">{item.sku}</td>
                                                        <td className="p-3 text-center">{item.quantity}</td>
                                                        <td className="p-3">
                                                            <div className="flex items-center justify-center gap-2">
                                                                <button
                                                                    onClick={() => updateItemQty(idx, (item.selectedQty || 1) - 1)}
                                                                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold"
                                                                >
                                                                    -
                                                                </button>
                                                                <input
                                                                    type="number"
                                                                    min={1}
                                                                    max={item.quantity}
                                                                    value={item.selectedQty || 0}
                                                                    onChange={(e) => updateItemQty(idx, parseInt(e.target.value) || 1)}
                                                                    className="w-16 text-center border border-slate-200 rounded-lg py-1"
                                                                />
                                                                <button
                                                                    onClick={() => updateItemQty(idx, (item.selectedQty || 0) + 1)}
                                                                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold"
                                                                >
                                                                    +
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            <div className="bg-slate-50 rounded-xl p-4">
                                <div className="flex items-center gap-2 text-sm text-slate-600 mb-2">
                                    <FileText className="w-4 h-4" />
                                    <span className="font-semibold">Vista Previa</span>
                                </div>
                                <div className="flex gap-2 overflow-x-auto pb-2">
                                    {items.slice(0, 3).map((item, idx) => {
                                        const barcodeValue = item.barcode || item.sku || `SKU-${item.article_id || item.recipe_id}`;
                                        return (
                                            <div key={idx} className="shrink-0 bg-white border border-slate-200 rounded-lg p-2" style={{ width: '180px' }}>
                                                <div className="text-xs font-bold mb-1 truncate">{companyName}</div>
                                                <div className="flex justify-between items-center mb-1">
                                                    <Barcode value={barcodeValue} width={1} height={30} fontSize={10} />
                                                    <QRCodeSVG value={`${window.location.origin}/stock/${item.article_id || item.recipe_id}`} size={30} />
                                                </div>
                                                <div className="text-[8px] text-slate-500 flex justify-between">
                                                    <span>SKU: {item.sku ? item.sku : barcodeValue}</span>
                                                    <span>Lote: {item.lot}</span>
                                                </div>
                                                <div className="text-[8px] text-slate-500 flex justify-between">
                                                    <span>{item.production_date}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {items.length > 3 && (
                                        <div className="shrink-0 flex items-center justify-center text-sm text-slate-400">
                                            +{items.length - 3} más
                                        </div>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                    <button 
                        onClick={onClose}
                        className="px-6 py-3 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-white transition"
                    >
                        Cancelar
                    </button>
                    <button 
                        onClick={handlePrint}
                        disabled={(source === 'article' ? labelQty : totalLabels) === 0 || generating}
                        className="px-6 py-3 bg-indigo-500 hover:bg-indigo-600 disabled:bg-slate-300 text-white rounded-xl font-bold flex items-center gap-2 transition shadow-lg shadow-indigo-200"
                    >
                        {generating ? (
                            <>Generando...</>
                        ) : (
                            <>
                                <Printer className="w-5 h-5" />
                                Imprimir {source === 'article' ? `(${labelQty})` : totalLabels > 0 ? `(${totalLabels})` : ''}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}

