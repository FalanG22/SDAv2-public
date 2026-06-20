import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { 
    Users, Plus, Trash2, Edit, X, UserCheck, Percent, 
    Store, CheckCircle, XCircle, Search, ChevronLeft, 
    ChevronRight, Filter, MoreHorizontal, UserMinus 
} from 'lucide-react';

const SalespersonABM = () => {
    const [salespersons, setSalespersons] = useState<any[]>([]);
    const [pointsOfSale, setPointsOfSale] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingPerson, setEditingPerson] = useState<any>(null);
    const [formData, setFormData] = useState({
        name: '',
        commissionRate: '',
        defaultPtoVtaId: '',
        isActive: true
    });

    // Pagination
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 12,
        total: 0,
        totalPages: 1
    });

    const fetchSalespersons = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get(`/salespersons?page=${pagination.page}&limit=${pagination.limit}&q=${encodeURIComponent(searchTerm)}`);
            setSalespersons(res.data.data);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, [pagination.page, pagination.limit, searchTerm]);

    const fetchPtoVta = async () => {
        try {
            const res = await api.get('/ptovta');
            setPointsOfSale(res.data);
        } catch (e) { console.error(e); }
    };

    useEffect(() => {
        fetchPtoVta();
    }, []);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchSalespersons();
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [fetchSalespersons]);

    const handleOpenModal = (person: any = null) => {
        if (person) {
            setEditingPerson(person);
            setFormData({
                name: person.name,
                commissionRate: person.commissionrate?.toString() || '0',
                defaultPtoVtaId: person.defaultptovtaid?.toString() || '',
                isActive: person.isactive
            });
        } else {
            setEditingPerson(null);
            setFormData({
                name: '',
                commissionRate: '0',
                defaultPtoVtaId: '',
                isActive: true
            });
        }
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                commissionRate: parseFloat(formData.commissionRate),
                defaultPtoVtaId: formData.defaultPtoVtaId ? parseInt(formData.defaultPtoVtaId) : null
            };

            if (editingPerson) {
                await api.put(`/salespersons/${editingPerson.id}`, payload);
            } else {
                await api.post('/salespersons', payload);
            }
            setShowModal(false);
            fetchSalespersons();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al guardar Vendedor');
        }
    };

    const handleDelete = async (id: number) => {
        if (!window.confirm('¿Seguro desea eliminar este Vendedor?')) return;
        try {
            await api.delete(`/salespersons/${id}`);
            fetchSalespersons();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al eliminar');
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500 max-w-full">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <Users size={20} className="text-indigo-600" /> Fuerza de Ventas
                    </h1>
                    <p className="text-slate-400 text-xs font-medium mt-0.5">Gestión estratégica de asesores comerciales y esquemas de comisiones</p>
                </div>
                
                <div className="flex items-center gap-3">
                    <div className="relative group w-64">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={18} />
                        <input
                            type="text"
                            placeholder="Buscar asesor..."
                            className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                            value={searchTerm}
                            onChange={e => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
                        />
                    </div>
                    <button
                        onClick={() => handleOpenModal()}
                        className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap"
                    >
                        <Plus size={14} /> NUEVO VENDEDOR
                    </button>
                </div>
            </header>

            {/* Grid Layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {loading ? (
                    Array(8).fill(0).map((_, i) => (
                        <div key={i} className="bg-white p-6 rounded-[2.5rem] border border-slate-100 h-64 animate-pulse"></div>
                    ))
                ) : salespersons.length === 0 ? (
                    <div className="col-span-full py-32 flex flex-col items-center justify-center bg-white rounded-[3rem] border-2 border-dashed border-slate-100 text-center">
                        <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center text-slate-200 mb-6 shadow-inner">
                            <UserMinus size={24} />
                        </div>
                        <h3 className="text-sm font-bold text-slate-800">Sin Asesores Activos</h3>
                        <p className="text-slate-400 max-w-xs mt-2 text-sm font-medium italic">No se encontraron vendedores registrados para los criterios actuales.</p>
                    </div>
                ) : (
                    salespersons.map(s => (
                        <div key={s.id} className={`bg-white p-4 rounded-xl shadow-sm shadow-slate-200/40 border transition-all group relative overflow-hidden ${s.isactive ? 'border-indigo-50' : 'border-slate-100 bg-slate-50 grayscale opacity-70'}`}>
                            {/* Background decoration */}
                            <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-600/5 rounded-full group-hover:scale-150 transition-transform duration-700"></div>
                            
                            <div className="flex justify-between items-start mb-8 relative z-10">
                                <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all duration-300 ${s.isactive ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' : 'bg-slate-200 text-slate-400'} group-hover:rotate-12`}>
                                    <UserCheck size={18} />
                                </div>
                                <div className="flex flex-col items-end gap-1.5">
                                    <span className={`text-[9px] font-bold px-3 py-1.5 rounded-full uppercase tracking-widest ${s.isactive ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                                        {s.isactive ? 'ACTIVO' : 'BAJA'}
                                    </span>
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-md mt-1">
                                        <Percent size={12} /> {s.commissionrate}% COM.
                                    </div>
                                </div>
                            </div>

                            <div className="mb-8 relative z-10">
                                <h3 className="text-sm font-bold text-slate-800 leading-tight truncate px-1">{s.name}</h3>
                                {s.ptovta_number ? (
                                    <div className="inline-flex items-center gap-2 mt-3 text-slate-400 text-[10px] font-bold uppercase tracking-widest bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200/50">
                                        <Store size={14} className="text-indigo-500" /> PV {s.ptovta_number} • {s.ptovta_name}
                                    </div>
                                ) : (
                                    <div className="text-[10px] text-slate-300 font-bold uppercase tracking-widest mt-3 flex items-center gap-1.5">
                                        <Store size={14} className="opacity-30" /> Asignación Pendiente
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center gap-3 pt-6 border-t border-slate-50 relative z-10">
                                <button
                                    onClick={() => handleOpenModal(s)}
                                    className="flex-1 flex items-center justify-center gap-2 py-3 bg-slate-50 text-indigo-600 rounded-2xl text-[10px] font-bold uppercase tracking-widest hover:bg-indigo-600 hover:text-white transition-all shadow-sm border border-slate-100"
                                >
                                    <Edit size={14} /> Editar
                                </button>
                                <button
                                    onClick={() => handleDelete(s.id)}
                                    className="p-3 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all border border-transparent hover:border-red-100 shadow-sm hover:shadow-red-100"
                                >
                                    <Trash2 size={18} />
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Pagination Cluster */}
            <div className="flex items-center justify-center mt-10 pb-10">
                <div className="bg-white px-6 py-4 rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-100 flex items-center gap-10">
                    <button 
                        disabled={pagination.page === 1}
                        onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                        className="p-3 bg-slate-50 rounded-2xl text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30 transition-all border border-transparent hover:border-indigo-100"
                    >
                        <ChevronLeft size={20} />
                    </button>
                    
                    <div className="flex flex-col items-center min-w-[120px]">
                        <span className="text-sm font-bold text-slate-800">Página {pagination.page} de {pagination.totalPages}</span>
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.3em] mt-0.5">{pagination.total} REGISTROS TOTALES</span>
                    </div>

                    <button 
                        disabled={pagination.page === pagination.totalPages}
                        onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                        className="p-3 bg-slate-50 rounded-2xl text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30 transition-all border border-transparent hover:border-indigo-100"
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>
            </div>

            {/* Modal - Modern Standard */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-xl rounded-[3rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="p-5 border-b border-slate-50 flex justify-between items-center bg-slate-50/30">
                            <div>
                                <h2 className="text-base font-bold text-slate-800">{editingPerson ? 'Perfil de Asesor' : 'Alta de Asesor'}</h2>
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1 opacity-80">Configuraciones de desempeño comercial</p>
                            </div>
                            <button
                                onClick={() => setShowModal(false)}
                                className="p-2 bg-white hover:bg-slate-50 rounded-lg transition-all text-slate-400 hover:text-slate-800 shadow-sm border border-slate-100 active:scale-95"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 space-y-5">
                            <div className="space-y-2">
                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1 px-1 flex items-center gap-2">
                                    <UserCheck size={12} className="text-indigo-500" /> Nombre Completo del Asesor
                                </label>
                                <input
                                    type="text"
                                    required
                                    className="w-full p-2.5 bg-slate-50 border-2 border-transparent rounded-lg text-base font-bold focus:border-indigo-500 focus:bg-white outline-none transition-all shadow-inner"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="Ej: Marcelo Vendedor"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-2">
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1 px-1 flex items-center gap-2">
                                        <Percent size={12} className="text-indigo-500" /> Tasa de Comisión
                                    </label>
                                    <div className="relative group">
                                        <input
                                            type="number"
                                            step="0.01"
                                            className="w-full p-2.5 bg-slate-50 border-2 border-transparent rounded-lg text-base font-bold focus:border-indigo-500 focus:bg-white outline-none transition-all shadow-inner pr-12"
                                            value={formData.commissionRate}
                                            onChange={e => setFormData({ ...formData, commissionRate: e.target.value })}
                                        />
                                        <span className="absolute right-5 top-1/2 -translate-y-1/2 font-bold text-slate-400 opacity-30">%</span>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1 px-1 flex items-center gap-2">
                                        <Store size={12} className="text-indigo-500" /> Punto de Venta Base
                                    </label>
                                    <select
                                        className="w-full p-2.5 bg-slate-50 border-2 border-transparent rounded-lg text-base font-bold focus:border-indigo-500 focus:bg-white outline-none transition-all appearance-none cursor-pointer shadow-inner"
                                        value={formData.defaultPtoVtaId}
                                        onChange={e => setFormData({ ...formData, defaultPtoVtaId: e.target.value })}
                                    >
                                        <option value="">Selección de Destino...</option>
                                        {pointsOfSale.filter(p => p.isactive).map(p => (
                                            <option key={p.id} value={p.id}>PV {p.number} • {p.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div 
                                className={`flex items-center gap-4 p-5 rounded-3xl cursor-pointer transition-all border-2 ${formData.isActive ? 'bg-emerald-50 border-emerald-100 group' : 'bg-slate-50 border-transparent shadow-inner opacity-60'}`} 
                                onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}
                            >
                                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all shadow-sm ${formData.isActive ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-400'}`}>
                                    {formData.isActive ? <CheckCircle size={20} /> : <XCircle size={20} />}
                                </div>
                                <div>
                                    <span className={`block text-xs font-bold uppercase tracking-tight leading-none mb-1 ${formData.isActive ? 'text-emerald-900' : 'text-slate-400'}`}>Status del Vendedor</span>
                                    <span className={`text-[10px] font-bold ${formData.isActive ? 'text-emerald-600' : 'text-slate-400 opacity-60'}`}>{formData.isActive ? 'Habilitado para operar en facturación' : 'Deshabilitado temporalmente'}</span>
                                </div>
                            </div>

                            <div className="pt-6">
                                <button
                                    type="submit"
                                    className="w-full py-3 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-[0.98] transition-all text-xs tracking-[0.2em] uppercase"
                                >
                                    {editingPerson ? 'Confirmar Actualización' : 'Inyectar a la Red de Ventas'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SalespersonABM;

