import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Tag, Plus, Trash2, Search, CheckCircle2, Bookmark, Ruler, Grid3X3, Layers, Shapes, Folders, Package, List, Type, Gavel, CalendarDays, CreditCard } from 'lucide-react';

const TAXO_TYPES = [
    { id: 'Brand', name: 'Marca', icon: Bookmark },
    { id: 'Family', name: 'Familia', icon: Layers },
    { id: 'SubFamily', name: 'Sub-Familia', icon: Grid3X3 },
    { id: 'Category', name: 'Categoría', icon: Shapes },
    { id: 'Material', name: 'Material', icon: Package },
    { id: 'Line', name: 'Línea', icon: Folders },
    { id: 'Group', name: 'Grupo', icon: List },
    { id: 'Type', name: 'Tipo', icon: Type },
    { id: 'Classification', name: 'Clasificación', icon: Gavel },
    { id: 'Unit', name: 'Unidad de Medida', icon: Ruler },
    { id: 'Season', name: 'Temporada', icon: CalendarDays },
    { id: 'IVA', name: 'Condición IVA', icon: CreditCard }
];

const TaxonomyABM = () => {
    const [taxonomies, setTaxonomies] = useState<any[]>([]);
    const [selectedType, setSelectedType] = useState('Brand');
    const [newName, setNewName] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchTaxonomies();
    }, []);

    const fetchTaxonomies = async () => {
        setLoading(true);
        try {
            const res = await api.get('/meta/taxonomies');
            // Flatten the grouped object from backend
            const flat = Object.entries(res.data).flatMap(([type, list]: [string, any]) =>
                list.map((item: any) => ({ ...item, type }))
            );
            setTaxonomies(flat);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newName.trim()) return;
        try {
            await api.post('/meta/taxonomies', {
                type: selectedType,
                name: newName.trim()
            });
            setNewName('');
            fetchTaxonomies();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al crear atributo');
        }
    };

    const handleDelete = async (id: number) => {
        if (!window.confirm('¿Seguro desea eliminar este atributo? Puede estar siendo usado por artículos.')) return;
        try {
            await api.delete(`/meta/taxonomies/${id}`);
            fetchTaxonomies();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al eliminar');
        }
    };

    const handleLoadDefaults = async () => {
        if (!window.confirm('¿Cargar unidades de medida standard del ERP? Se agregarán solo las que no existan.')) return;
        try {
            const defaultUnits = [
                'Kilogramo', 'Gramo', 'Tonelada', 'Miligramo', 'Libra', 'Onza',
                'Litro', 'Mililitro', 'Centilitro', 'Metro Cúbico', 'Galón',
                'Metro', 'Centímetro', 'Milímetro', 'Kilómetro',
                'Metro Cuadrado', 'Centímetro Cuadrado', 'Hectárea',
                'Hora', 'Minuto', 'Día',
                'Unidad', 'Par', 'Docena', 'Ciento', 'Millar', 'Juego',
                'Rollo', 'Envase', 'Bolsa', 'Caja', 'Paquete', 'Frasco',
                'Lata', 'Bidón', 'Tambor', 'Pallet', 'Bulto', 'Sobre',
                'Pliego', 'Resma', 'Servicio', 'Global', 'Lote'
            ];
            for (const name of defaultUnits) {
                await api.post('/meta/taxonomies', { type: 'Unit', name }).catch(() => {});
            }
            fetchTaxonomies();
            alert('Unidades de medida standard cargadas correctamente.');
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al cargar defaults');
        }
    };

    const filtered = taxonomies.filter(t =>
        t.type === selectedType &&
        (t.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    const currentType = TAXO_TYPES.find(t => t.id === selectedType);
    const TypeIcon = currentType?.icon || Tag;

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                        <div className="w-11 h-11 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 shadow-inner">
                            <Tag size={22} />
                        </div>
                        Atributos de Artículos
                    </h1>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 ml-[3.25rem]">Gestión de marcas, familias y clasificaciones del catálogo</p>
                </div>
                {selectedType === 'Unit' && (
                    <button
                        onClick={handleLoadDefaults}
                        className="flex items-center gap-2 bg-emerald-600 text-white px-6 py-3.5 rounded-2xl font-bold shadow-lg shadow-emerald-200/50 hover:bg-emerald-700 active:scale-95 transition-all text-xs tracking-widest uppercase"
                    >
                        <Plus size={16} /> Unidades Standard ERP
                    </button>
                )}
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                {/* Left: Type Selection */}
                <div className="lg:col-span-1 space-y-4">
                    <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4 px-2">Tipo de Atributo</h3>
                        <div className="space-y-1">
                            {TAXO_TYPES.map(type => {
                                const Icon = type.icon;
                                return (
                                    <button
                                        key={type.id}
                                        onClick={() => setSelectedType(type.id)}
                                        className={`w-full text-left px-3.5 py-2.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-3 group ${
                                            selectedType === type.id
                                                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200/40'
                                                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                                        }`}
                                    >
                                        <span className={`shrink-0 ${selectedType === type.id ? 'text-white/80' : 'text-slate-400 group-hover:text-slate-500'}`}>
                                            <Icon size={15} />
                                        </span>
                                        {type.name}
                                        {selectedType === type.id && <CheckCircle2 size={13} className="ml-auto text-white/70" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Right: List and Creation */}
                <div className="lg:col-span-3 space-y-6">
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                        <form onSubmit={handleCreate} className="flex gap-4 items-end mb-8 bg-slate-50 p-5 rounded-xl border border-dashed border-slate-200">
                            <div className="flex-1">
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Nuev{currentType?.name === 'Unidad de Medida' ? 'a' : 'o'} {currentType?.name}</label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        placeholder={currentType ? `Nombre del valor...` : ''}
                                        className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white transition-all shadow-inner"
                                        value={newName}
                                        onChange={e => setNewName(e.target.value)}
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                className="bg-indigo-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg shadow-indigo-200/40 hover:bg-indigo-700 active:scale-95 transition-all flex items-center gap-2 text-xs tracking-widest"
                            >
                                <Plus size={18} /> AGREGAR
                            </button>
                        </form>

                        <div className="space-y-4">
                            <div className="flex items-center justify-between px-1">
                                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                    Listado de {currentType?.name}
                                    <span className="ml-2 text-slate-300 font-mono text-[10px]">({filtered.length})</span>
                                </h4>
                                <div className="relative w-56">
                                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        placeholder="Filtrar..."
                                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-100 rounded-xl text-xs font-bold text-slate-600 placeholder:text-slate-400 outline-none focus:border-indigo-300 focus:bg-white transition-all"
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                {loading ? (
                                    <div className="col-span-full py-16 text-center">
                                        <div className="animate-pulse flex flex-col items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-slate-200" />
                                            <div className="text-xs font-bold text-slate-400">Cargando atributos...</div>
                                        </div>
                                    </div>
                                ) : filtered.length === 0 ? (
                                    <div className="col-span-full py-16 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300">
                                                <TypeIcon size={22} />
                                            </div>
                                            <p className="text-xs font-bold text-slate-400">No hay valores definidos para esta categoría</p>
                                        </div>
                                    </div>
                                ) : (
                                    filtered.map(t => (
                                        <div key={t.id} className="group flex items-center justify-between p-3.5 bg-white border border-slate-100 rounded-xl hover:border-indigo-200 hover:shadow-sm hover:bg-indigo-50/30 transition-all">
                                            <span className="font-bold text-slate-700 text-sm truncate">{t.name}</span>
                                            <button
                                                onClick={() => handleDelete(t.id)}
                                                className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TaxonomyABM;

