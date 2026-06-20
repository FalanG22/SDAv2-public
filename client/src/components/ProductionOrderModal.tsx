import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../services/api';
import { X, ClipboardList, Package, Activity, ArrowRight, Check, Zap, Printer } from 'lucide-react';

interface ProductionOrder {
    id: number;
    recipeid?: number;
    recipe_name?: string;
    product_name?: string;
    product_sku?: string;
    qty_requested?: number;
    qty_produced?: number | null;
    cost_estimated: number;
    cost_real: number | null;
    status: 'Planificada' | 'Reservada' | 'En Proceso' | 'Completada' | 'Cancelada';
    createdat: string;
    items?: any[];
}

const fmtCost = (n: any) => `$${Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtQty = (n: any, decimals = 2) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: decimals });

export default function ProductionOrderModal({ orderId, onClose }: { orderId: number; onClose: () => void }) {
    const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null);
    const [orderRequirements, setOrderRequirements] = useState<any[]>([]);
    const [orderLabor, setOrderLabor] = useState<any[]>([]);
    const [loadingOrderDetails, setLoadingOrderDetails] = useState(true);

    useEffect(() => {
        const fetchSpecificOrder = async () => {
            try {
                // Get general info using the new single-order endpoint
                const res = await api.get(`/production/orders/${orderId}`);
                const order = res.data;
                
                if (order) {
                    setSelectedOrder(order);
                    
                    let loadResv, loadLabor;
                    if (order.status === 'Completada') {
                        loadResv = api.get(`/production/orders/${order.id}/consumptions`)
                            .then(r => {
                                const mappedMaterials = (r.data.materials || []).map((m: any) => ({
                                    ...m,
                                    input_name: m.name,
                                    unit_cost: m.cost,
                                    quantity: m.qty,
                                    status: 'consumed',
                                    input_type: m.isSemielaborado ? 'SE' : 'MP'
                                }));
                                setOrderRequirements(mappedMaterials);
                                const mappedLabor = (r.data.labor || []).map((l: any) => ({
                                    ...l,
                                    labor_name: l.name,
                                    labor_type: l.type,
                                    scaled_cost: l.total_cost,
                                    scaled_quantity: l.total_qty,
                                    sector_name: l.provider_name || 'Interno'
                                }));
                                setOrderLabor(mappedLabor);
                            })
                            .catch(() => { setOrderRequirements([]); setOrderLabor([]); });
                        loadLabor = Promise.resolve();
                    } else {
                        // For non-completed, we need reservations AND labor from the recipe/order
                        loadResv = api.get(`/production/orders/${order.id}/reservations`)
                            .then(r => setOrderRequirements(r.data))
                            .catch(() => setOrderRequirements([]));
                            
                        // Also fetch expected labor for active orders based on their items
                        if (order.items && order.items.length > 0) {
                            const recipeId = order.items[0].recipe_id || order.items[0].recipeid;
                            if (recipeId) {
                                loadLabor = api.get(`/production/recipes/${recipeId}/labor`)
                                    .then(r => {
                                        const qtyProd = order.qty_produced || order.qty_requested || 1;
                                        const mappedLabor = (r.data || []).map((l: any) => ({
                                            ...l,
                                            labor_name: l.name,
                                            labor_type: l.type,
                                            scaled_cost: l.cost * l.quantity * qtyProd, // Aprox
                                            scaled_quantity: l.quantity * qtyProd,
                                            sector_name: l.provider_id ? 'Externo' : 'Interno'
                                        }));
                                        setOrderLabor(mappedLabor);
                                    })
                                    .catch(() => setOrderLabor([]));
                            } else {
                                loadLabor = Promise.resolve();
                            }
                        } else {
                            loadLabor = Promise.resolve();
                        }
                    }
                    
                    await Promise.all([loadResv, loadLabor]);
                }
            } catch (err) {
                console.error('Error fetching order for modal:', err);
            } finally {
                setLoadingOrderDetails(false);
            }
        };

        fetchSpecificOrder();
    }, [orderId]);

    const handlePrint = () => {
        window.print();
    };

    if (!selectedOrder) {
        return (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[60] flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl p-8 flex flex-col items-center">
                    <div className="w-10 h-10 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin mb-4" />
                    <p className="text-sm font-bold text-slate-500">Cargando orden...</p>
                    <button onClick={onClose} className="mt-4 text-xs font-bold text-slate-400 hover:text-slate-600">Cancelar</button>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[60] flex items-center justify-center p-4 animate-in fade-in duration-300 print:p-0 print:bg-white print:backdrop-blur-none overflow-y-auto">
            <div className="bg-white rounded-[3rem] w-full max-w-3xl shadow-2xl border border-slate-100 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300 print:shadow-none print:border-none print:w-[21cm] print:h-auto print:max-h-none print:rounded-none">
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
                        <button onClick={handlePrint} className="h-10 px-4 bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-xl flex items-center gap-2 transition-all font-bold text-[10px] uppercase tracking-widest shadow-sm">
                            <Printer size={16} /> Imprimir Hoja de Ruta
                        </button>
                        <button onClick={onClose} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all focus:outline-none"><X size={20} /></button>
                    </div>
                </div>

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
                    ) : orderRequirements.length === 0 ? (
                        <div className="text-center py-16 bg-slate-50/50 border border-dashed border-slate-200 rounded-[2rem]">
                            <Package className="mx-auto text-slate-200 mb-4" size={40} />
                            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Sin registros de suministros activos</p>
                        </div>
                    ) : (
                        <>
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
                                            {item.input_type === 'SE' && item.recipe_id && item.status === 'active' && item.sub_order_generated && (
                                                <div className="flex items-center gap-1 text-[8px] font-bold text-emerald-500 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 uppercase tracking-tighter">
                                                    <Check size={8} /> Sub-OP
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>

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
                        </>
                    )}
                </div>

                <div className="px-10 py-8 border-t border-slate-50 flex justify-between items-center bg-white z-10 print:hidden shrink-0">
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Inversión Estimada</p>
                        <p className="text-4xl font-bold text-slate-900 tracking-tighter">{fmtCost(selectedOrder?.cost_estimated)}</p>
                    </div>
                    {selectedOrder.status === 'Completada' && (
                        <div className="text-right">
                            <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest mb-1">Costo Real Final</p>
                            <p className="text-4xl font-bold text-emerald-600 tracking-tighter">{fmtCost(Number(selectedOrder?.cost_real))}</p>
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
                                .print-page-content {
                                    width: 100%;
                                    box-sizing: border-box;
                                }
                            `}
                        </style>

                        {/* Encabezado */}
                        <div className="border-b-[3px] border-black pb-4 mb-6 flex justify-between items-end">
                            <div>
                                <h1 className="text-3xl font-bold uppercase tracking-tighter">ORDEN DE PRODUCCIÓN</h1>
                                <p className="text-sm font-bold mt-1 text-gray-600">OP #{selectedOrder.id} • {selectedOrder.createdat ? new Date(selectedOrder.createdat).toLocaleDateString() : '—'}</p>
                            </div>
                            <div className="text-right border border-black p-3 rounded-lg min-w-[200px]">
                                <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">Producto a Fabricar</p>
                                <p className="text-lg font-bold leading-tight uppercase">{selectedOrder.recipe_name || (selectedOrder.items && selectedOrder.items[0]?.recipe_name)}</p>
                                <p className="text-sm font-bold">{selectedOrder.product_sku || (selectedOrder.items && selectedOrder.items[0]?.product_sku) || 'S/SKU'}</p>
                                <div className="mt-2 pt-2 border-t border-gray-300 flex justify-between items-center">
                                    <span className="text-[10px] uppercase font-bold text-gray-500">Cantidad Total:</span>
                                    <span className="text-xl font-bold">{selectedOrder.qty_requested ?? (selectedOrder.items && selectedOrder.items[0]?.qty_requested)} unid.</span>
                                </div>
                            </div>
                        </div>

                        {/* SECCION 1: ALMACEN - INSUMOS */}
                        <div className="mb-8">
                            <div className="bg-black text-white p-2 mb-2 flex items-center gap-2">
                                <Package size={16} />
                                <h2 className="text-sm font-bold uppercase tracking-widest">1. Picking de Almacén (Insumos requeridos)</h2>
                            </div>
                            {orderRequirements.length === 0 ? (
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
                                            {orderRequirements.map((item, i) => (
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
                            
                            {orderLabor.length === 0 ? (
                                <p className="text-xs text-gray-500 italic py-2 border border-dashed border-gray-300 text-center">Sin mano de obra directa</p>
                            ) : (
                                <div className="space-y-6">
                                    {orderLabor.map((lab, i) => (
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

                        {/* Footer de Impresion */}
                        <div className="text-center text-[9px] text-gray-400 font-bold uppercase tracking-widest pt-8 pb-4">
                            Documento Interno de Producción • SendaSoft ERP
                        </div>
                    </div>,
                    document.body
                )}
            </div>
        </div>
    );
}
