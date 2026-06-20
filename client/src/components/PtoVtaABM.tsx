import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Store, Plus, Trash2, Edit, Save, X, Building, MapPin, CheckCircle, XCircle, Eye } from 'lucide-react';

const PtoVtaABM = () => {
    const [points, setPoints] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingPoint, setEditingPoint] = useState<any>(null);
    const [previewPoint, setPreviewPoint] = useState<any>(null);
    const [formData, setFormData] = useState<any>({
        number: '',
        name: '',
        address: '',
        types: ['Electronic'],
        isActive: true
    });

    const [warehouses, setWarehouses] = useState<any[]>([]);

    useEffect(() => {
        fetchPoints();
        fetchWarehouses();
    }, []);

    const fetchWarehouses = async () => {
        try {
            const res = await api.get('/warehouses');
            setWarehouses(res.data);
        } catch (e) {
            console.error(e);
        }
    };

    const fetchPoints = async () => {
        setLoading(true);
        try {
            const res = await api.get('/ptovta');
            setPoints(res.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenModal = (point: any = null) => {
        if (point) {
            setEditingPoint(point);
            setFormData({
                number: point.number,
                name: point.name,
                address: point.address || '',
                types: point.type ? point.type.split(',') : ['Electronic'],
                isActive: point.isactive,
                allow_all_warehouses: point.allow_all_warehouses || false,
                allowed_warehouses: point.allowed_warehouses || []
            });
        } else {
            setEditingPoint(null);
            setFormData({
                number: '',
                name: '',
                address: '',
                types: ['Electronic'],
                isActive: true,
                allow_all_warehouses: false,
                allowed_warehouses: []
            });
        }
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                type: formData.types.join(',')
            };
            delete payload.types;

            if (editingPoint) {
                await api.put(`/ptovta/${editingPoint.id}`, payload);
            } else {
                await api.post('/ptovta', payload);
            }
            setShowModal(false);
            fetchPoints();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al guardar Punto de Venta');
        }
    };

    const handleDelete = async (id: number) => {
        if (!window.confirm('¿Seguro desea eliminar este Punto de Venta?')) return;
        try {
            await api.delete(`/ptovta/${id}`);
            fetchPoints();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al eliminar');
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                        <Store size={32} className="text-purple-600" /> Puntos de Venta
                    </h1>
                    <p className="text-gray-400 text-sm font-medium mt-1 uppercase tracking-widest font-bold">Gestión de terminales y sucursales</p>
                </div>
                <button
                    onClick={() => handleOpenModal()}
                    className="flex items-center gap-2 bg-purple-600 text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-purple-100 hover:bg-purple-700 active:scale-95 transition-all"
                >
                    <Plus size={20} /> NUEVO PUNTO DE VENTA
                </button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {loading ? (
                    <div className="col-span-full py-20 text-center text-gray-400 animate-pulse font-bold uppercase tracking-widest">Cargando puntos de venta...</div>
                ) : points.length === 0 ? (
                    <div className="col-span-full py-20 text-center text-gray-400 italic bg-white rounded-[40px] border-2 border-dashed border-gray-100">
                        No hay puntos de venta configurados.
                    </div>
                ) : (
                    points.map(p => (
                        <div key={p.id} className="bg-white p-6 rounded-[40px] shadow-sm border border-gray-100 hover:shadow-xl hover:border-purple-200 transition-all group">
                            <div className="flex justify-between items-start mb-6">
                                <div className={`p-4 rounded-3xl ${p.isactive ? 'bg-purple-50 text-purple-600' : 'bg-gray-100 text-gray-400'} transition-colors group-hover:bg-purple-600 group-hover:text-white`}>
                                    <Store size={28} />
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className={`text-[10px] font-bold px-3 py-1 rounded-full uppercase ${p.isactive ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                                        {p.isactive ? 'Activo' : 'Inactivo'}
                                    </span>
                                </div>
                            </div>

                            <div className="mb-6">
                                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">PV Nº {p.number}</div>
                                <h3 className="text-xl font-bold text-gray-800">{p.name}</h3>
                                <div className="flex flex-wrap gap-1 mt-2">
                                    {p.type?.split(',').map((t: string) => (
                                        <span key={t} className="text-[8px] bg-gray-50 text-gray-500 px-2 py-0.5 rounded-lg border border-gray-100 font-bold uppercase">
                                            {t === 'Electronic' ? 'Electrónica' : t === 'Receipt' ? 'Recibo X' : 'Fiscal'}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-3 pb-6 border-b border-gray-50">
                                <div className="flex items-center gap-2 text-xs text-gray-500 font-bold">
                                    <MapPin size={14} className="text-gray-300" />
                                    {p.address || 'Sin dirección especificada'}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-gray-500 font-bold">
                                    <Building size={14} className="text-gray-300" />
                                    {p.allow_all_warehouses ? (
                                        <span className="text-indigo-500 font-bold">Acceso Total (Todos los Depósitos)</span>
                                    ) : p.allowed_warehouses && p.allowed_warehouses.length > 0 ? (
                                        <span className="text-amber-600 font-bold">{p.allowed_warehouses.length} Depósito{p.allowed_warehouses.length > 1 ? 's' : ''} Restringido{p.allowed_warehouses.length > 1 ? 's' : ''}</span>
                                    ) : (
                                        <span className="text-gray-400 italic">Sin depósitos asignados</span>
                                    )}
                                </div>
                            </div>

                            <div className="flex justify-between pt-6">
                                <button
                                    onClick={() => setPreviewPoint(p)}
                                    className="flex items-center gap-2 text-xs font-bold text-gray-500 hover:text-gray-800 transition-colors uppercase tracking-widest"
                                >
                                    <Eye size={16} /> Ver
                                </button>
                                <button
                                    onClick={() => handleOpenModal(p)}
                                    className="flex items-center gap-2 text-xs font-bold text-purple-600 hover:text-purple-800 transition-colors uppercase tracking-widest"
                                >
                                    <Edit size={16} /> Editar
                                </button>
                                <button
                                    onClick={() => handleDelete(p.id)}
                                    className="flex items-center gap-2 text-xs font-bold text-gray-300 hover:text-red-500 transition-colors uppercase tracking-widest"
                                >
                                    <Trash2 size={16} /> Eliminar
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[200] p-4">
                    <div className="bg-white w-full max-w-lg rounded-[40px] shadow-2xl animate-in fade-in zoom-in duration-300 overflow-hidden">
                        <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                            <div>
                                <h2 className="text-2xl font-bold text-gray-800">{editingPoint ? 'Editar Punto de Venta' : 'Nuevo Punto de Venta'}</h2>
                                <p className="text-xs text-gray-400 font-bold uppercase tracking-widest">Configuración de facturación</p>
                            </div>
                            <button
                                onClick={() => setShowModal(false)}
                                className="p-2 hover:bg-white rounded-full transition-colors text-gray-400 hover:text-gray-800"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-8 space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-1">Número (PtoVta)</label>
                                    <input
                                        type="number"
                                        required
                                        className="w-full p-4 bg-gray-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-purple-500 outline-none transition"
                                        value={formData.number}
                                        onChange={e => setFormData({ ...formData, number: e.target.value })}
                                        placeholder="Ej: 1"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-1">Tipo</label>
                                    <select
                                        className="w-full p-4 bg-gray-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-purple-500 outline-none transition appearance-none"
                                        value={formData.type || (formData.types && formData.types.length > 0 ? formData.types[0] : 'Electronic')}
                                        onChange={e => setFormData({ ...formData, type: e.target.value })}
                                    >
                                        <option value="Electronic">Factura Electrónica</option>
                                        <option value="Receipt">Recibo X (Manual)</option>
                                        <option value="FiscalControl">Controlador Fiscal</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-1">Nombre Descriptivo</label>
                                <input
                                    type="text"
                                    required
                                    className="w-full p-4 bg-gray-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-purple-500 outline-none transition"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="Ej: Local Centro / Caja 1"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-1">Dirección</label>
                                <input
                                    type="text"
                                    className="w-full p-4 bg-gray-50 border-none rounded-2xl text-sm font-bold focus:ring-2 focus:ring-purple-500 outline-none transition"
                                    value={formData.address}
                                    onChange={e => setFormData({ ...formData, address: e.target.value })}
                                    placeholder="Av. Siempre Viva 123"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-1">Depósitos Habilitados para Stock/Facturación</label>
                                
                                <div className="space-y-3">
                                    <div className="flex items-center gap-3 p-3 bg-indigo-50 border border-indigo-100 rounded-2xl cursor-pointer transition-colors" onClick={() => setFormData({ ...formData, allow_all_warehouses: !formData.allow_all_warehouses, allowed_warehouses: [] })}>
                                        <div className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${formData.allow_all_warehouses ? 'bg-indigo-600 text-white' : 'bg-white border border-indigo-200'}`}>
                                            {formData.allow_all_warehouses && <CheckCircle size={14} />}
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-bold text-indigo-900 tracking-tight">Acceso Total / Depósito por Defecto</span>
                                            <span className="text-[10px] font-bold text-indigo-500 leading-tight">Este Local/Caja podrá ver y vender stock del depósito principal y cualquier depósito sin restricción.</span>
                                        </div>
                                    </div>

                                    {!formData.allow_all_warehouses && (
                                        <div className="grid grid-cols-1 gap-2 pl-2">
                                            {warehouses.map(wh => {
                                                const isSelected = formData.allowed_warehouses.includes(wh.id);
                                                return (
                                                    <div key={wh.id} className={`flex items-center justify-between p-3 rounded-xl cursor-pointer border transition-colors ${isSelected ? 'bg-white border-purple-300 shadow-sm' : 'bg-gray-50 border-transparent hover:bg-gray-100'}`}
                                                         onClick={() => {
                                                             const newArr = isSelected 
                                                                ? formData.allowed_warehouses.filter((id: number) => id !== wh.id)
                                                                : [...formData.allowed_warehouses, wh.id];
                                                             setFormData({ ...formData, allowed_warehouses: newArr });
                                                         }}
                                                    >
                                                        <div className="flex flex-col">
                                                            <span className={`text-xs font-bold ${isSelected ? 'text-purple-700' : 'text-gray-600'}`}>#{wh.id} {wh.name}</span>
                                                            <span className="text-[9px] font-bold text-gray-400 uppercase">{wh.type === 'PT' ? 'Prod. Terminado' : wh.type}</span>
                                                        </div>
                                                        <div className={`w-4 h-4 rounded-full flex items-center justify-center ${isSelected ? 'bg-purple-600 text-white' : 'bg-gray-200'}`}>
                                                            {isSelected && <CheckCircle size={10} />}
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                            {warehouses.length === 0 && <span className="text-xs text-red-500 italic">No hay depósitos creados en el sistema.</span>}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-2xl cursor-pointer hover:bg-gray-100 transition-colors" onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}>
                                <div className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${formData.isActive ? 'bg-emerald-500 text-white' : 'bg-gray-300 text-white'}`}>
                                    {formData.isActive ? <CheckCircle size={16} /> : <XCircle size={16} />}
                                </div>
                                <span className="text-sm font-bold text-gray-600 uppercase tracking-tight">Punto de Venta Activo</span>
                            </div>

                            <div className="pt-4">
                                <button
                                    type="submit"
                                    className="w-full py-4 bg-purple-600 text-white rounded-3xl font-bold shadow-xl shadow-purple-100 hover:bg-purple-700 active:scale-95 transition-all text-sm tracking-widest uppercase"
                                >
                                    {editingPoint ? 'Actualizar Cambios' : 'Confirmar y Crear PV'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {previewPoint && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[200] p-4 animate-in fade-in duration-200" onClick={() => setPreviewPoint(null)}>
                    <div className="bg-white w-full max-w-md rounded-[40px] shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
                        <div className="p-6 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
                            <h2 className="text-xl font-bold flex items-center gap-2 text-gray-800">
                                <Store className="text-purple-600" />
                                Punto de Venta
                            </h2>
                            <button onClick={() => setPreviewPoint(null)} className="text-gray-400 hover:text-gray-600"><X /></button>
                        </div>
                        <div className="p-8 space-y-4">
                            <div>
                                <p className="text-[10px] font-bold uppercase text-gray-400 tracking-widest">Pto. Venta / NRO</p>
                                <p className="font-bold text-2xl text-purple-600 tracking-tighter">#{previewPoint.number}</p>
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase text-gray-400 tracking-widest border-t border-gray-100 pt-4 mb-1">Nombre</p>
                                <p className="font-bold text-gray-800">{previewPoint.name}</p>
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase text-gray-400 tracking-widest mb-1">Tipo</p>
                                <div className="flex flex-wrap gap-1.5 mt-1">
                                    {previewPoint.type?.split(',').map((t: string) => (
                                        <span key={t} className="text-[9px] bg-gray-50 text-gray-500 px-2.5 py-1 rounded-lg border border-gray-100 font-bold uppercase">
                                            {t === 'Electronic' ? 'Factura Electrónica' : t === 'Receipt' ? 'Recibo X' : 'Fiscal'}
                                        </span>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase text-gray-400 tracking-widest mb-1">Dirección</p>
                                <p className="text-sm font-bold text-gray-600 flex items-center gap-1"><MapPin size={14} className="text-gray-400"/> {previewPoint.address || 'No especificada'}</p>
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase text-gray-400 tracking-widest mb-1">Estado</p>
                                <span className={`text-[10px] font-bold px-3 py-1 rounded-full uppercase ${previewPoint.isactive ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                                    {previewPoint.isactive ? 'Activo' : 'Inactivo'}
                                </span>
                            </div>

                            {/* DEPÓSITOS HABILITADOS */}
                            <div className="border-t border-gray-100 pt-4">
                                <p className="text-[10px] font-bold uppercase text-gray-400 tracking-widest mb-3">Depósitos Habilitados</p>
                                {previewPoint.allow_all_warehouses ? (
                                    <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 text-center">
                                        <CheckCircle size={20} className="mx-auto mb-2 text-indigo-500" />
                                        <p className="text-sm font-bold text-indigo-700">Acceso Total a Todos los Depósitos</p>
                                        <p className="text-[10px] font-bold text-indigo-500 mt-1">Puede facturar y descontar stock de cualquier depósito de la empresa.</p>
                                    </div>
                                ) : previewPoint.allowed_warehouses && previewPoint.allowed_warehouses.length > 0 ? (
                                    <div className="space-y-2">
                                        {(() => {
                                            const allowedWhs = warehouses.filter((w: any) => previewPoint.allowed_warehouses.includes(w.id));
                                            if (allowedWhs.length === 0) {
                                                return (
                                                    <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-center">
                                                        <p className="text-xs font-bold text-amber-600">⚠️ Tiene depósitos asignados pero no se pudieron resolver.</p>
                                                    </div>
                                                );
                                            }
                                            return allowedWhs.map((wh: any) => (
                                                <div key={wh.id} className="flex items-center justify-between bg-white border border-gray-100 rounded-xl px-4 py-2.5 shadow-sm">
                                                    <div className="flex items-center gap-2">
                                                        <Building size={16} className="text-purple-500" />
                                                        <span className="text-xs font-bold text-gray-800">#{wh.id} {wh.name}</span>
                                                    </div>
                                                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded ${wh.type === 'PT' ? 'bg-purple-100 text-purple-700' : wh.type === 'MP' ? 'bg-orange-100 text-orange-700' : 'bg-teal-100 text-teal-700'}`}>
                                                        {wh.type === 'PT' ? 'Prod. Terminado' : wh.type === 'MP' ? 'Materia Prima' : 'Semi-elab.'}
                                                    </span>
                                                </div>
                                            ));
                                        })()}
                                    </div>
                                ) : (
                                    <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 text-center">
                                        <p className="text-xs font-bold text-gray-400 italic">Sin depósitos asignados (solo depósito por defecto)</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PtoVtaABM;

