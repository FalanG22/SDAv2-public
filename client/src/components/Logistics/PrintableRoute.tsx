import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Printer, X, Download } from 'lucide-react';
import { CircularProgress } from '@mui/material';

interface PrintableRouteProps {
    routeId: number;
    onClose: () => void;
}

const PrintableRoute = ({ routeId, onClose }: PrintableRouteProps) => {
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                // Fetch basic info and items
                const res = await api.get(`/logistics/routes/${routeId}`);
                
                // Fetch company location / details
                const companyRes = await api.get('/logistics/company-location');
                
                setData({
                    ...res.data,
                    company: companyRes.data
                });
            } catch (e) {
                console.error('Error fetching route data for printing:', e);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [routeId]);

    const handlePrint = () => {
        window.print();
    };

    if (loading) return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[5000] flex items-center justify-center">
            <div className="bg-white p-8 rounded-3xl flex flex-col items-center gap-4">
                <CircularProgress />
                <p className="font-bold text-slate-800 uppercase tracking-widest text-xs">Preparando Remito...</p>
            </div>
        </div>
    );

    if (!data) return null;

    return (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[5000] overflow-y-auto pt-10 pb-20 px-4 print:p-0 print:bg-white print:backdrop-blur-none">
            {/* Toolbar - Hidden on print */}
            <div className="max-w-[21cm] mx-auto mb-6 flex justify-between items-center print:hidden">
                <div className="flex gap-4">
                    <button
                        onClick={onClose}
                        className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-2xl transition"
                    >
                        <X size={20} />
                    </button>
                    <div className="flex flex-col text-white">
                        <h2 className="text-xl font-bold uppercase tracking-widest">REMITO DE RUTA</h2>
                        <span className="text-xs font-bold text-slate-400 font-mono">HR-{data.id.toString().padStart(5, '0')}</span>
                    </div>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={handlePrint}
                        className="flex items-center gap-3 px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-xs uppercase tracking-[0.2em] transition shadow-2xl shadow-blue-500/20"
                    >
                        <Printer size={18} /> Imprimir Remito
                    </button>
                </div>
            </div>

            {/* A4 Paper */}
            <div id="printable-route" className="bg-white mx-auto shadow-2xl print:shadow-none w-[21cm] min-h-[29.7cm] p-[1.5cm] flex flex-col text-slate-800 font-sans relative">

                {/* Header Grid */}
                <div className="border-[1.5px] border-slate-900 grid grid-cols-2 min-h-[4cm]">
                    {/* Left: Issuer Info */}
                    <div className="p-6 flex flex-col justify-center border-r-[1.5px] border-slate-900 relative">
                        <h1 className="text-2xl font-bold text-slate-900 uppercase tracking-tighter mb-2">{data.company?.empresa_razon_social || 'SendaSoft ERP'}</h1>
                        <div className="space-y-1 text-xs">
                            <p className="font-bold text-slate-600 uppercase">{data.company?.empresa_domicilio_comercial || 'Centro de Distribución'}</p>
                            <p className="font-bold text-slate-500">{data.company?.empresa_condicion_iva}</p>
                        </div>
                    </div>

                    {/* Right: Route Info */}
                    <div className="p-6 flex flex-col justify-center bg-slate-50">
                        {data.afip_remito_number ? (
                            <h2 className="text-xl font-bold text-slate-900 uppercase tracking-tighter mb-4">REMITO ELECTRÓNICO (AFIP)</h2>
                        ) : (
                            <h2 className="text-2xl font-bold text-slate-900 uppercase tracking-tighter mb-4">REMITO INTERNO</h2>
                        )}
                        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                            {data.afip_remito_number && (
                                <>
                                    <span className="font-bold text-slate-500">NRO. REMITO:</span>
                                    <span className="font-bold text-right text-blue-600">{data.afip_remito_number}</span>
                                    <span className="font-bold text-slate-500">C.A.E. / C.P.E.:</span>
                                    <span className="font-bold text-right">{data.afip_cae}</span>
                                </>
                            )}
                            <span className="font-bold text-slate-500">HOJA DE RUTA:</span>
                            <span className="font-bold text-right">#{data.id.toString().padStart(6, '0')}</span>
                            
                            <span className="font-bold text-slate-500">FECHA SALIDA:</span>
                            <span className="font-bold text-right">{new Date(data.departure_date).toLocaleDateString('es-AR')}</span>

                            <span className="font-bold text-slate-500">ESTADO:</span>
                            <span className="font-bold text-right uppercase">{data.status}</span>
                        </div>
                    </div>
                </div>

                {/* Logistics Info Banner */}
                <div className="border-x-[1.5px] border-b-[1.5px] border-slate-900 grid grid-cols-2 text-xs">
                    <div className="p-4 border-r-[1.5px] border-slate-900">
                        <span className="text-[10px] font-bold text-slate-400 block mb-1">VEHÍCULO ASIGNADO</span>
                        <span className="font-bold uppercase">{data.vehicle_plate || 'Sin Patente'}</span>
                    </div>
                    <div className="p-4">
                        <span className="text-[10px] font-bold text-slate-400 block mb-1">CHOFER RESPONSABLE</span>
                        <span className="font-bold uppercase">{data.driver_name || 'Sin Asignar'}</span>
                    </div>
                </div>

                {/* Items Table */}
                <div className="mt-8 flex-1">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest mb-4">Hoja de Recorrido (Paradas)</h3>
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="bg-slate-900 text-white font-bold uppercase text-[10px] tracking-widest">
                                <th className="p-3 text-center w-12">#</th>
                                <th className="p-3 text-left">Cliente / Destino</th>
                                <th className="p-3 text-left">Dirección</th>
                                <th className="p-3 text-center">Estado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.items?.map((item: any, idx: number) => (
                                <tr key={item.id} className={`border-b border-slate-200 ${idx % 2 === 0 ? 'bg-slate-50/50' : ''}`}>
                                    <td className="p-3 text-center font-bold text-slate-400">{item.sequence_order}</td>
                                    <td className="p-3 font-bold">{item.customer_name || 'Consumidor Final'}</td>
                                    <td className="p-3 text-slate-600 font-medium">{item.customer_address || 'Sin Dirección'}</td>
                                    <td className="p-3 text-center font-bold uppercase">
                                        {item.status === 'completed' ? 'ENTREGADO' : (item.status === 'failed' ? 'FALLIDO' : 'PENDIENTE')}
                                    </td>
                                </tr>
                            ))}
                            {(!data.items || data.items.length === 0) && (
                                <tr>
                                    <td colSpan={4} className="p-8 text-center text-slate-400 font-bold italic">
                                        No hay paradas registradas en esta hoja de ruta.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Footer Totals */}
                <div className="mt-8 border-[1.5px] border-slate-900 rounded-xl overflow-hidden flex">
                    <div className="flex-1 p-4 bg-slate-50 border-r-[1.5px] border-slate-900">
                        <p className="text-[10px] font-bold text-slate-500 uppercase mb-2">Firma del Chofer (Conformidad)</p>
                        <div className="mt-12 border-b border-slate-400 border-dashed w-3/4"></div>
                    </div>
                    <div className="w-1/3 p-4 bg-slate-900 text-white flex flex-col justify-center gap-2">
                        <div className="flex justify-between text-xs">
                            <span className="font-bold text-slate-400">Total Bultos (Paradas):</span>
                            <span className="font-bold">{data.items?.length || 0}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                            <span className="font-bold text-slate-400">Peso Estimado:</span>
                            <span className="font-bold">{data.total_weight_kg || 0} kg</span>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default PrintableRoute;

