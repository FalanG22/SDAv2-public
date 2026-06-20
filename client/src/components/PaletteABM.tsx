import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Plus, Trash2, Palette, Edit2, X, Save, Eye, SwatchBook } from 'lucide-react';

const PaletteABM = () => {
    const [palettes, setPalettes] = useState<any[]>([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedPalette, setSelectedPalette] = useState<any>(null);
    const [previewPalette, setPreviewPalette] = useState<any>(null);
    const [formData, setFormData] = useState({ nombre: '' });
    const [colors, setColors] = useState<any[]>([]);
    const [newColor, setNewColor] = useState({ code: '', name: '', hexValue: '#000000' });
    const [editingColor, setEditingColor] = useState<any>(null);
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);

    useEffect(() => {
        fetchPalettes();
    }, []);

    const fetchPalettes = async () => {
        try {
            const res = await api.get('/meta/paletas');
            setPalettes(res.data);
            if (selectedPalette) {
                const updated = res.data.find((p: any) => p.id === selectedPalette.id);
                if (updated) setColors(updated.colores || []);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleSavePalette = async () => {
        if (!formData.nombre) return;
        try {
            await api.post('/meta/paletas', formData);
            setFormData({ nombre: '' });
            fetchPalettes();
        } catch (e) {
            alert('Error al guardar la paleta');
        }
    };

    const handleOpenModal = (palette: any) => {
        setSelectedPalette(palette);
        setColors(palette.colores || []);
        setNewColor({ code: '', name: '', hexValue: '#000000' });
        setIsModalOpen(true);
    };

    const handleAddColor = async () => {
        if (!selectedPalette || !newColor.code || !newColor.name) return;
        try {
            await api.post(`/meta/paletas/${selectedPalette.id}/colors`, newColor);
            setNewColor({ code: '', name: '', hexValue: '#000000' });
            fetchPalettes();
        } catch (e) {
            alert('Error al añadir color: ' + ((e as any).response?.data?.details || 'Error desconocido'));
        }
    };

    const handleDeletePalette = async (id: number) => {
        if (!window.confirm('¿Seguro que desea eliminar esta paleta? Se borrarán todos sus colores.')) return;
        try {
            await api.delete(`/meta/paletas/${id}`);
            fetchPalettes();
        } catch (e) {
            alert('Error al eliminar');
        }
    };

    const handleUpdateColor = async () => {
        if (!editingColor) return;
        try {
            await api.put(`/meta/colors/${editingColor.id}`, {
                name: editingColor.name,
                code: editingColor.code.toUpperCase(),
                hexValue: editingColor.hexValue
            });
            setEditingColor(null);
            fetchPalettes();
        } catch (e) {
            alert('Error al editar');
        }
    };

    const handleDeleteColor = async (colorId: number) => {
        if (!window.confirm('¿Eliminar este color?')) return;
        try {
            await api.delete(`/meta/colors/${colorId}`);
            fetchPalettes();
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
                            <Palette size={22} />
                        </div>
                        Paletas de Colores
                    </h1>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 ml-[3.25rem]">Administración de colores y paletas del catálogo</p>
                </div>
            </header>

            {/* Creation Section */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Nueva Paleta de Colores</h3>
                <div className="flex gap-3">
                    <input
                        className="flex-1 p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white transition-all shadow-inner"
                        placeholder="Nombre de la nueva paleta (ej: Verano, Pasteles...)"
                        value={formData.nombre}
                        onChange={e => setFormData({ ...formData, nombre: e.target.value })}
                    />
                    <button onClick={handleSavePalette} className="bg-indigo-600 text-white px-6 rounded-xl hover:bg-indigo-700 transition flex items-center gap-2 font-bold shadow-lg shadow-indigo-200/40 text-xs tracking-widest active:scale-95">
                        <Plus size={18} /> CREAR
                    </button>
                </div>
            </div>

            {/* MOBILE VIEW: PALETTE CARDS */}
            <div className="md:hidden space-y-3">
                {palettes.length === 0 && (
                    <div className="py-16 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300">
                                <Palette size={22} />
                            </div>
                            <p className="text-xs font-bold text-slate-400">No hay paletas de colores creadas aún</p>
                        </div>
                    </div>
                )}
                {palettes.map(p => {
                    const isExpanded = expandedCardId === p.id;
                    const paletteColors = p.colores || [];
                    return (
                        <div key={p.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden transition-all duration-300">
                            <div 
                                onClick={() => setExpandedCardId(isExpanded ? null : p.id)}
                                className="p-4 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="flex -space-x-2.5 overflow-hidden">
                                        {paletteColors.slice(0, 4).map((c: any) => (
                                            <div key={c.id} className="w-7 h-7 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: c.hexValue || c.code }}></div>
                                        ))}
                                        {paletteColors.length > 4 && (
                                            <div className="w-7 h-7 rounded-full border-2 border-white bg-slate-100 text-[9px] font-bold flex items-center justify-center text-slate-500 shadow-sm">
                                                +{paletteColors.length - 4}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="font-bold text-sm text-slate-800">{p.nombre || p.Nombre}</span>
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{paletteColors.length} Colores</span>
                                    </div>
                                </div>
                                <div className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                                    <Palette size={16} className="text-indigo-300" />
                                </div>
                            </div>

                            <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                <div className="overflow-hidden">
                                    <div className="p-4 pt-0 space-y-3 border-t border-slate-50">
                                        <div className="flex items-center justify-end gap-2 pt-3">
                                            <button onClick={(e) => { e.stopPropagation(); setPreviewPalette(p); }} className="p-2.5 rounded-xl bg-slate-50 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition shadow-sm">
                                                <Eye size={17} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleOpenModal(p); }} className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition shadow-sm">
                                                <Edit2 size={17} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleDeletePalette(p.id); }} className="p-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 transition shadow-sm">
                                                <Trash2 size={17} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* DESKTOP VIEW: GRID */}
            <div className="hidden md:grid md:grid-cols-2 gap-3">
                {palettes.length === 0 && (
                    <div className="col-span-full py-16 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300">
                                <Palette size={22} />
                            </div>
                            <p className="text-xs font-bold text-slate-400">No hay paletas de colores creadas aún</p>
                        </div>
                    </div>
                )}
                {palettes.map(p => {
                    const paletteColors = p.colores || [];
                    return (
                        <div
                            key={p.id}
                            className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between hover:border-indigo-200 hover:shadow-md transition-all group"
                        >
                            <div className="flex items-center gap-3">
                                <div className="flex -space-x-2.5 shrink-0">
                                    {paletteColors.slice(0, 3).map((c: any) => (
                                        <div key={c.id} className="w-8 h-8 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: c.hexValue || c.code }}></div>
                                    ))}
                                    {paletteColors.length === 0 && (
                                        <div className="w-8 h-8 rounded-full border-2 border-white bg-slate-100 flex items-center justify-center">
                                            <SwatchBook size={12} className="text-slate-400" />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <div className="font-bold text-sm text-slate-800">{p.nombre || p.Nombre}</div>
                                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{paletteColors.length} Colores</div>
                                </div>
                            </div>
                            <div className="flex gap-0.5">
                                <button
                                    onClick={() => setPreviewPalette(p)}
                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                                    title="Vista Previa"
                                >
                                    <Eye size={16} />
                                </button>
                                <button
                                    onClick={() => handleOpenModal(p)}
                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                                    title="Gestionar colores"
                                >
                                    <Edit2 size={16} />
                                </button>
                                <button
                                    onClick={() => handleDeletePalette(p.id)}
                                    className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition opacity-0 group-hover:opacity-100"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Modal Editor */}
            {isModalOpen && selectedPalette && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="relative bg-white w-full max-w-2xl rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200 overflow-visible">
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[90vh]">
                            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                        <Palette size={22} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-800 tracking-tight">Gestionar Paleta</h2>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{selectedPalette.nombre || selectedPalette.Nombre}</p>
                                    </div>
                                </div>
                                <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                                {/* New Color Form */}
                                <div className="bg-slate-50 p-5 rounded-xl border border-dashed border-slate-200 mb-6">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Añadir Nuevo Color</h3>
                                    <div className="flex gap-3 items-end">
                                        <div className="flex-1">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block ml-1">Código (ROJ)</label>
                                            <input
                                                className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-indigo-500 transition-all shadow-inner text-sm font-bold text-slate-700"
                                                value={newColor.code}
                                                onChange={e => setNewColor({ ...newColor, code: e.target.value.toUpperCase() })}
                                            />
                                        </div>
                                        <div className="flex-1">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block ml-1">Nombre</label>
                                            <input
                                                className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl outline-none focus:border-indigo-500 transition-all shadow-inner text-sm font-bold text-slate-700"
                                                value={newColor.name}
                                                onChange={e => setNewColor({ ...newColor, name: e.target.value })}
                                            />
                                        </div>
                                        <div className="w-28">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block ml-1">Color</label>
                                            <input
                                                type="color"
                                                className="w-full h-[46px] border-2 border-slate-100 rounded-xl cursor-pointer p-1 bg-white"
                                                value={newColor.hexValue}
                                                onChange={e => setNewColor({ ...newColor, hexValue: e.target.value })}
                                            />
                                        </div>
                                        <button onClick={handleAddColor} className="bg-indigo-600 text-white px-5 py-3 rounded-xl hover:bg-indigo-700 transition font-bold text-xs tracking-widest shadow-lg shadow-indigo-200/40 active:scale-95 flex items-center gap-2">
                                            <Plus size={16} /> AÑADIR
                                        </button>
                                    </div>
                                </div>

                                {/* Colors List */}
                                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
                                    Colores incluidos <span className="text-slate-300 font-mono">({colors.length})</span>
                                </h4>
                                {colors.length === 0 && (
                                    <div className="py-8 text-center">
                                        <p className="text-xs font-bold text-slate-400">No hay colores en esta paleta</p>
                                    </div>
                                )}
                                <div className="space-y-2">
                                    {colors.map((c) => (
                                        <div key={c.id} className="bg-white p-3.5 rounded-xl border border-slate-100 flex items-center gap-3 hover:border-indigo-200 transition group shadow-sm">
                                            {editingColor?.id === c.id ? (
                                                <>
                                                    <input
                                                        className="w-20 p-2 border-2 border-slate-200 rounded-lg font-bold text-sm text-center outline-none focus:border-indigo-500"
                                                        value={editingColor.code}
                                                        onChange={e => setEditingColor({ ...editingColor, code: e.target.value })}
                                                    />
                                                    <input
                                                        className="flex-1 p-2 border-2 border-slate-200 rounded-lg text-sm outline-none focus:border-indigo-500 font-bold"
                                                        value={editingColor.name}
                                                        onChange={e => setEditingColor({ ...editingColor, name: e.target.value })}
                                                    />
                                                    <input
                                                        type="color"
                                                        className="w-12 h-10 border-2 border-slate-200 rounded-lg cursor-pointer"
                                                        value={editingColor.hexValue}
                                                        onChange={e => setEditingColor({ ...editingColor, hexValue: e.target.value })}
                                                    />
                                                    <button onClick={handleUpdateColor} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"><Save size={17} /></button>
                                                    <button onClick={() => setEditingColor(null)} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg transition"><X size={17} /></button>
                                                </>
                                            ) : (
                                                <>
                                                    <div
                                                        className="w-11 h-11 rounded-xl border-2 border-white shadow-sm ring-1 ring-slate-200 shrink-0"
                                                        style={{ backgroundColor: c.hexValue || c.code }}
                                                    ></div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="font-bold text-sm text-slate-800 truncate">{c.name}</div>
                                                        <div className="text-[10px] font-mono font-bold text-slate-400 uppercase mt-0.5">{c.code}</div>
                                                    </div>
                                                    <div className="flex gap-0.5">
                                                        <button onClick={() => setEditingColor({ id: c.id, code: c.code, name: c.name, hexValue: c.hexValue || '#000000' })} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition opacity-0 group-hover:opacity-100"><Edit2 size={16} /></button>
                                                        <button onClick={() => handleDeleteColor(c.id)} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition opacity-0 group-hover:opacity-100"><Trash2 size={16} /></button>
                                                    </div>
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
            {previewPalette && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-50 flex items-center justify-center p-4" onClick={() => setPreviewPalette(null)}>
                    <div className="relative bg-white w-full max-w-lg rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200 overflow-visible" onClick={e => e.stopPropagation()}>
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[85vh]">
                            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                        <Palette size={22} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-800 tracking-tight">Vista Previa</h2>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{previewPalette.nombre || previewPalette.Nombre}</p>
                                    </div>
                                </div>
                                <button onClick={() => setPreviewPalette(null)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                                <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">
                                    Colores Incluidos <span className="text-slate-300 font-mono">({(previewPalette.colores || []).length})</span>
                                </h3>
                                <div className="grid grid-cols-2 gap-2">
                                    {(previewPalette.colores || []).length > 0 ? previewPalette.colores.map((c: any) => (
                                        <div key={c.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                                            <div
                                                className="w-9 h-9 rounded-xl border-2 border-white shadow-sm ring-1 ring-slate-200 shrink-0"
                                                style={{ backgroundColor: c.hexValue || c.code }}
                                            ></div>
                                            <div className="min-w-0">
                                                <p className="font-bold text-sm text-slate-800 leading-tight truncate">{c.name}</p>
                                                <p className="text-[9px] font-mono font-bold text-slate-400 uppercase mt-0.5">{c.code}</p>
                                            </div>
                                        </div>
                                    )) : (
                                        <div className="col-span-full py-10 text-center">
                                            <p className="text-xs font-bold text-slate-400">No hay colores definidos</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end rounded-b-[2.5rem]">
                                <button onClick={() => setPreviewPalette(null)} className="px-6 py-2.5 bg-slate-200 text-slate-700 rounded-xl hover:bg-slate-300 font-bold text-xs tracking-widest transition active:scale-95">Cerrar</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PaletteABM;

