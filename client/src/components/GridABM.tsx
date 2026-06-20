import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Plus, Trash2, Ruler, Edit2, X, Save, Eye } from 'lucide-react';

const GridABM = () => {
    const [grids, setGrids] = useState<any[]>([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedGrid, setSelectedGrid] = useState<any>(null);
    const [previewGrid, setPreviewGrid] = useState<any>(null);
    const [formData, setFormData] = useState({ nombre: '' });
    const [sizes, setSizes] = useState<any[]>([]);
    const [newSize, setNewSize] = useState({ code: '', sortOrder: 0 });
    const [editingSize, setEditingSize] = useState<any>(null);

    useEffect(() => {
        fetchGrids();
    }, []);

    const fetchGrids = async () => {
        try {
            const res = await api.get('/meta/curvas');
            setGrids(res.data);
            if (selectedGrid) {
                const updated = res.data.find((g: any) => g.id === selectedGrid.id);
                if (updated) setSizes(updated.talles || []);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleSaveGrid = async () => {
        if (!formData.nombre) return;
        try {
            await api.post('/meta/curvas', formData);
            setFormData({ nombre: '' });
            fetchGrids();
        } catch (e) {
            alert('Error al guardar la curva');
        }
    };

    const handleOpenModal = (grid: any) => {
        setSelectedGrid(grid);
        setSizes(grid.talles || []);
        setNewSize({ code: '', sortOrder: (grid.talles?.length || 0) + 1 });
        setIsModalOpen(true);
    };

    const handleAddSize = async () => {
        if (!selectedGrid || !newSize.code) return;
        try {
            await api.post(`/meta/curvas/${selectedGrid.id}/sizes`, newSize);
            setNewSize({ code: '', sortOrder: sizes.length + 2 });
            fetchGrids();
        } catch (e) {
            alert('Error al añadir talle');
        }
    };

    const handleDeleteGrid = async (id: number) => {
        if (!window.confirm('¿Seguro que desea eliminar esta curva? Se borrarán todos sus talles.')) return;
        try {
            await api.delete(`/meta/curvas/${id}`);
            fetchGrids();
        } catch (e) {
            alert('Error al eliminar');
        }
    };

    const handleUpdateSize = async () => {
        if (!editingSize) return;
        try {
            await api.put(`/meta/sizes/${editingSize.id}`, {
                code: editingSize.code.toUpperCase(),
                sortOrder: parseInt(editingSize.sortOrder)
            });
            setEditingSize(null);
            fetchGrids();
        } catch (e) {
            alert('Error al editar');
        }
    };

    const handleDeleteSize = async (sizeId: number) => {
        if (!window.confirm('¿Eliminar este talle?')) return;
        try {
            await api.delete(`/meta/sizes/${sizeId}`);
            fetchGrids();
        } catch (e) {
            alert('Error al eliminar');
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 max-w-4xl">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                        <div className="w-11 h-11 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 shadow-inner">
                            <Ruler size={22} />
                        </div>
                        Curvas de Talles
                    </h1>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 ml-[3.25rem]">Administración de tablas de talles y medidas</p>
                </div>
            </header>

            {/* Creation Section */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Nueva Curva de Talles</h3>
                <div className="flex gap-3">
                    <input
                        className="flex-1 p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white transition-all shadow-inner"
                        placeholder="Nombre de la curva (ej: Adulto, Niños, Calzado...)"
                        value={formData.nombre}
                        onChange={e => setFormData({ ...formData, nombre: e.target.value })}
                    />
                    <button onClick={handleSaveGrid} className="bg-indigo-600 text-white px-6 rounded-xl hover:bg-indigo-700 transition flex items-center gap-2 font-bold shadow-lg shadow-indigo-200/40 text-xs tracking-widest active:scale-95">
                        <Plus size={18} /> CREAR
                    </button>
                </div>
            </div>

            {/* List Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {grids.length === 0 && (
                    <div className="col-span-full py-16 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300">
                                <Ruler size={22} />
                            </div>
                            <p className="text-xs font-bold text-slate-400">No hay curvas de talles creadas aún</p>
                        </div>
                    </div>
                )}
                {grids.map(g => (
                    <div
                        key={g.id}
                        className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between hover:border-indigo-200 hover:shadow-md transition-all group"
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-500 shrink-0">
                                <Ruler size={18} />
                            </div>
                            <div>
                                <div className="font-bold text-sm text-slate-800">{g.nombre}</div>
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{g.talles?.length || 0} Talles</div>
                            </div>
                        </div>
                        <div className="flex gap-0.5">
                            <button
                                onClick={() => setPreviewGrid(g)}
                                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                                title="Vista Previa"
                            >
                                <Eye size={16} />
                            </button>
                            <button
                                onClick={() => handleOpenModal(g)}
                                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                                title="Gestionar talles"
                            >
                                <Edit2 size={16} />
                            </button>
                            <button
                                onClick={() => handleDeleteGrid(g.id)}
                                className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition opacity-0 group-hover:opacity-100"
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Modal Editor */}
            {isModalOpen && selectedGrid && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="relative bg-white w-full max-w-2xl rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200 overflow-visible">
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[90vh]">
                            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                        <Ruler size={22} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-800 tracking-tight">Gestionar Curva</h2>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{selectedGrid.nombre}</p>
                                    </div>
                                </div>
                                <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                                {/* New Size Form */}
                                <div className="bg-slate-50 p-5 rounded-xl border border-dashed border-slate-200 mb-6">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Añadir Nuevo Talle</h3>
                                    <div className="flex gap-3 items-end">
                                        <div className="flex-1">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block ml-1">Código (XL, 42...)</label>
                                            <input
                                                className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-indigo-500 transition-all shadow-inner text-sm font-bold text-slate-700"
                                                value={newSize.code}
                                                onChange={e => setNewSize({ ...newSize, code: e.target.value.toUpperCase() })}
                                            />
                                        </div>
                                        <div className="w-28">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block ml-1">Orden</label>
                                            <input
                                                type="number"
                                                className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-indigo-500 transition-all shadow-inner text-sm font-bold text-slate-700"
                                                value={newSize.sortOrder}
                                                onChange={e => setNewSize({ ...newSize, sortOrder: parseInt(e.target.value) })}
                                            />
                                        </div>
                                        <button onClick={handleAddSize} className="bg-indigo-600 text-white px-6 py-3 rounded-xl hover:bg-indigo-700 transition font-bold text-xs tracking-widest shadow-lg shadow-indigo-200/40 active:scale-95 flex items-center gap-2">
                                            <Plus size={16} /> AÑADIR
                                        </button>
                                    </div>
                                </div>

                                {/* Sizes List */}
                                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
                                    Talles incluidos <span className="text-slate-300 font-mono">({sizes.length})</span>
                                </h4>
                                {sizes.length === 0 && (
                                    <div className="py-8 text-center">
                                        <p className="text-xs font-bold text-slate-400">No hay talles en esta curva</p>
                                    </div>
                                )}
                                <div className="space-y-2">
                                    {sizes.map((s) => (
                                        <div key={s.id} className="bg-white p-3.5 rounded-xl border border-slate-100 flex items-center gap-3 hover:border-indigo-200 transition group shadow-sm">
                                            {editingSize?.id === s.id ? (
                                                <>
                                                    <input
                                                        className="w-20 p-2 border-2 border-slate-200 rounded-lg font-bold text-sm text-center outline-none focus:border-indigo-500"
                                                        value={editingSize.code}
                                                        onChange={e => setEditingSize({ ...editingSize, code: e.target.value })}
                                                    />
                                                    <input
                                                        type="number"
                                                        className="w-16 p-2 border-2 border-slate-200 rounded-lg text-center outline-none focus:border-indigo-500 text-sm font-bold"
                                                        value={editingSize.sortOrder}
                                                        onChange={e => setEditingSize({ ...editingSize, sortOrder: e.target.value })}
                                                    />
                                                    <div className="flex-1" />
                                                    <button onClick={handleUpdateSize} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"><Save size={17} /></button>
                                                    <button onClick={() => setEditingSize(null)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg transition"><X size={17} /></button>
                                                </>
                                            ) : (
                                                <>
                                                    <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center font-bold text-indigo-600 text-sm shrink-0 shadow-sm">
                                                        {s.code}
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Orden</div>
                                                        <div className="font-mono font-bold text-slate-700 text-sm">#{s.sortorder}</div>
                                                    </div>
                                                    <button onClick={() => setEditingSize({ id: s.id, code: s.code, sortOrder: s.sortorder })} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition opacity-0 group-hover:opacity-100"><Edit2 size={16} /></button>
                                                    <button onClick={() => handleDeleteSize(s.id)} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition opacity-0 group-hover:opacity-100"><Trash2 size={16} /></button>
                                                </>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Preview Modal */}
            {previewGrid && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-50 flex items-center justify-center p-4" onClick={() => setPreviewGrid(null)}>
                    <div className="relative bg-white w-full max-w-lg rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200 overflow-visible" onClick={e => e.stopPropagation()}>
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[85vh]">
                            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                        <Ruler size={22} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-800 tracking-tight">Vista Previa</h2>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{previewGrid.nombre}</p>
                                    </div>
                                </div>
                                <button onClick={() => setPreviewGrid(null)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">
                                    Talles Incluidos <span className="text-slate-300 font-mono">({(previewGrid.talles || []).length})</span>
                                </h3>
                                <div className="grid grid-cols-2 gap-2">
                                    {(previewGrid.talles || [])
                                        .slice()
                                        .sort((a: any, b: any) => parseInt(a.sortorder) - parseInt(b.sortorder))
                                        .map((t: any) => (
                                        <div key={t.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                                            <div className="w-10 h-10 rounded-lg bg-white border border-indigo-100 shadow-sm flex items-center justify-center font-bold text-indigo-600 text-sm">
                                                {t.code}
                                            </div>
                                            <div>
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Orden</p>
                                                <p className="font-mono font-bold text-slate-700 text-sm">#{t.sortorder}</p>
                                            </div>
                                        </div>
                                    ))}
                                    {(!previewGrid.talles || previewGrid.talles.length === 0) && (
                                        <div className="col-span-full py-10 text-center">
                                            <p className="text-xs font-bold text-slate-400">No hay talles definidos en esta curva</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end rounded-b-[2.5rem]">
                                <button onClick={() => setPreviewGrid(null)} className="px-6 py-2.5 bg-slate-200 text-slate-700 rounded-xl hover:bg-slate-300 font-bold text-xs tracking-widest transition active:scale-95">Cerrar</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GridABM;

