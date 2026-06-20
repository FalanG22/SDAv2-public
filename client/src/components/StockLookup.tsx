import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { Package, QrCode, MapPin, Calendar, Truck, Search } from 'lucide-react';

interface StockInfo {
    serial_number: string;
    sku: string;
    product_name: string;
    article_id: number;
    variant_id?: number;
    color_name?: string;
    size_code?: string;
    warehouse_name?: string;
    location_code?: string;
    current_stock?: number;
    source_type?: string;
    source_id?: number;
    printed_at?: string;
}

export default function StockLookup() {
    const [searchParams] = useSearchParams();
    const serialNumber = searchParams.get('serial');
    
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [stockInfo, setStockInfo] = useState<StockInfo | null>(null);
    const [manualSearch, setManualSearch] = useState('');

    useEffect(() => {
        if (serialNumber) {
            fetchStockInfo(serialNumber);
        } else {
            setLoading(false);
        }
    }, [serialNumber]);

    const fetchStockInfo = async (serial: string) => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get(`/public/stock-lookup?serial=${serial}`);
            setStockInfo(res.data);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Etiqueta no encontrada');
        } finally {
            setLoading(false);
        }
    };

    const handleManualSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if (manualSearch.trim()) {
            fetchStockInfo(manualSearch.trim());
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
            <div className="w-full max-w-md">
                <div className="text-center mb-8">
                    <div className="w-20 h-20 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4 backdrop-blur">
                        <QrCode className="w-10 h-10 text-white" />
                    </div>
                    <h1 className="text-2xl font-bold text-white">Stock Lookup</h1>
                    <p className="text-slate-400">Escaneá el código QR para ver el stock</p>
                </div>

                <div className="bg-white rounded-3xl shadow-2xl p-6">
                    {loading ? (
                        <div className="text-center py-12">
                            <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                            <p className="text-slate-500">Buscando información...</p>
                        </div>
                    ) : error ? (
                        <div className="text-center py-8">
                            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <Package className="w-8 h-8 text-red-500" />
                            </div>
                            <h2 className="text-xl font-bold text-slate-800 mb-2">Etiqueta no encontrada</h2>
                            <p className="text-slate-500 mb-6">{error}</p>
                            
                            <form onSubmit={handleManualSearch} className="flex gap-2">
                                <input
                                    type="text"
                                    value={manualSearch}
                                    onChange={(e) => setManualSearch(e.target.value)}
                                    placeholder="Ingrese número de serie..."
                                    className="flex-1 px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                <button
                                    type="submit"
                                    className="px-4 py-3 bg-indigo-500 text-white rounded-xl font-bold hover:bg-indigo-600 transition"
                                >
                                    <Search className="w-5 h-5" />
                                </button>
                            </form>
                        </div>
                    ) : stockInfo ? (
                        <div className="space-y-4">
                            <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-2xl p-4 text-white">
                                <div className="text-xs opacity-80 mb-1">NÚMERO DE SERIE</div>
                                <div className="text-2xl font-bold font-mono">{stockInfo.serial_number}</div>
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                    <Package className="w-5 h-5 text-slate-400" />
                                    <div>
                                        <div className="text-xs text-slate-400">PRODUCTO</div>
                                        <div className="font-bold text-slate-800">{stockInfo.product_name}</div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                        <div className="text-xs text-slate-400">SKU</div>
                                        <div className="font-mono text-sm font-bold text-slate-800">{stockInfo.sku}</div>
                                    </div>
                                    <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                        <div className="text-xs text-slate-400">COLOR</div>
                                        <div className="font-bold text-slate-800">{stockInfo.color_name || '-'}</div>
                                    </div>
                                    <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                        <div className="text-xs text-slate-400">TALLE</div>
                                        <div className="font-bold text-slate-800">{stockInfo.size_code || '-'}</div>
                                    </div>
                                    <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                        <div className="text-xs text-slate-400">STOCK</div>
                                        <div className="font-bold text-2xl text-green-600">{stockInfo.current_stock ?? 'N/A'}</div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                    <MapPin className="w-5 h-5 text-slate-400" />
                                    <div>
                                        <div className="text-xs text-slate-400">UBICACIÓN</div>
                                        <div className="font-bold text-slate-800">
                                            {stockInfo.warehouse_name || 'Por definir'}
                                            {stockInfo.location_code && <span className="text-sm font-mono text-indigo-600 ml-2">{stockInfo.location_code}</span>}
                                        </div>
                                    </div>
                                </div>

                                {stockInfo.source_type && (
                                    <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                        <Truck className="w-5 h-5 text-slate-400" />
                                        <div>
                                            <div className="text-xs text-slate-400">ORIGEN</div>
                                            <div className="font-bold text-slate-800 capitalize">
                                                {stockInfo.source_type === 'production_order' ? 'Producción' : 
                                                 stockInfo.source_type === 'remito' ? 'Remito' : stockInfo.source_type}
                                                {stockInfo.source_id && ` #${stockInfo.source_id}`}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {stockInfo.printed_at && (
                                    <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                                        <Calendar className="w-5 h-5 text-slate-400" />
                                        <div>
                                            <div className="text-xs text-slate-400">FECHA DE IMPRESIÓN</div>
                                            <div className="font-bold text-slate-800">
                                                {new Date(stockInfo.printed_at).toLocaleDateString('es-AR', {
                                                    day: '2-digit', month: 'long', year: 'numeric'
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleManualSearch} className="space-y-4">
                            <p className="text-slate-500 text-center mb-4">
                                Ingresá el número de serie para buscar
                            </p>
                            <input
                                type="text"
                                value={manualSearch}
                                onChange={(e) => setManualSearch(e.target.value)}
                                placeholder="Ej: A1000001"
                                className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-center text-lg font-mono"
                            />
                            <button
                                type="submit"
                                className="w-full py-3 bg-indigo-500 text-white rounded-xl font-bold hover:bg-indigo-600 transition"
                            >
                                Buscar
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}

