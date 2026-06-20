import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Building2, Plus, Trash2, Edit, Save, X, Search, CheckCircle, XCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { useToast } from './Toast';

interface Sector {
    id?: number;
    code: string;
    name: string;
    description?: string;
    expense_type?: string;
    default_approver_role_id?: number;
    accounting_account?: string;
    active?: boolean;
    approver_role_name?: string;
}

const SectorABM = () => {
    const [sectors, setSectors] = useState<Sector[]>([]);
    const [roles, setRoles] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingSector, setEditingSector] = useState<Sector | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedId, setExpandedId] = useState<number | null>(null);
    
    const [formData, setFormData] = useState<Sector>({
        code: '',
        name: '',
        description: '',
        expense_type: '',
        default_approver_role_id: undefined,
        accounting_account: '',
        active: true
    });

    const { showToast } = useToast();

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            console.log('[SectorABM] Fetching data...');
            const [sectorsRes, rolesRes] = await Promise.all([
                api.get('/production/sectors'),
                api.get('/roles')
            ]);
            console.log('[SectorABM] Roles response:', rolesRes.data);
            setSectors(sectorsRes.data.data || sectorsRes.data);
            setRoles(rolesRes.data);
        } catch (e) {
            console.error('Error fetching data:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenModal = (sector: Sector | null = null) => {
        if (sector) {
            setEditingSector(sector);
            setFormData({
                code: sector.code || '',
                name: sector.name || '',
                description: sector.description || '',
                expense_type: sector.expense_type || '',
                default_approver_role_id: sector.default_approver_role_id,
                accounting_account: sector.accounting_account || '',
                active: sector.active !== false
            });
        } else {
            setEditingSector(null);
            setFormData({
                code: '',
                name: '',
                description: '',
                expense_type: '',
                default_approver_role_id: undefined,
                accounting_account: '',
                active: true
            });
        }
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingSector?.id) {
                await api.put(`/production/sectors/${editingSector.id}`, formData);
            } else {
                await api.post('/production/sectors', formData);
            }
            setShowModal(false);
            fetchData();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al guardar sector', 'error');
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm('¿Eliminar este sector?')) return;
        try {
            await api.delete(`/production/sectors/${id}`);
            fetchData();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al eliminar sector', 'error');
        }
    };

    const filteredSectors = sectors.filter(s => 
        s.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.code?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const expenseTypeColors: Record<string, string> = {
        'Directo': 'bg-emerald-100 text-emerald-700',
        'Indirecto': 'bg-amber-100 text-amber-700'
    };

    return (
        <div className="space-y-4 md:space-y-8 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-[clamp(1.2rem,5vw,1.8rem)] leading-tight font-bold text-gray-800 flex items-center gap-3">
                        <Building2 size={32} className="text-indigo-600" /> Centros de Costo / Sectores
                    </h1>
                    <p className="text-gray-400 text-sm font-medium mt-1">Gestión de sectores y centros de costo</p>
                </div>
                <button 
                    onClick={() => handleOpenModal(null)} 
                    className="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center gap-2"
                >
                    <Plus size={20} /> NUEVO SECTOR
                </button>
            </header>

            {/* Filtros */}
            <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Buscar</label>
                    <div className="relative">
                        <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                        <input 
                            type="text" 
                            className="w-full pl-9 p-2.5 border border-slate-200 rounded-xl text-sm font-medium" 
                            placeholder="Código o nombre..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            {/* Lista de Sectores */}
            <div className="space-y-2">
                {loading ? (
                    <div className="text-center py-8 text-gray-400">Cargando...</div>
                ) : filteredSectors.length === 0 ? (
                    <div className="text-center py-8 text-gray-400">No hay sectores creados</div>
                ) : (
                    filteredSectors.map(sector => (
                        <div key={sector.id} className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
                            <div 
                                onClick={() => setExpandedId(expandedId === sector.id ? null : sector.id!)}
                                className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-50"
                            >
                                <div className="flex items-center gap-4">
                                    <span className="text-xs font-bold text-slate-400 uppercase">{sector.code}</span>
                                    <span className="font-bold text-gray-700">{sector.name}</span>
                                    {sector.expense_type && (
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${expenseTypeColors[sector.expense_type] || 'bg-slate-100'}`}>
                                            {sector.expense_type}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${sector.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                        {sector.active !== false ? 'Activo' : 'Inactivo'}
                                    </span>
                                    {expandedId === sector.id ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                                </div>
                            </div>
                            
                            {expandedId === sector.id && (
                                <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                                    <div className="grid grid-cols-2 gap-4 text-sm">
                                        <div>
                                            <p className="text-slate-400 font-bold uppercase text-xs">Descripción</p>
                                            <p className="font-medium text-gray-700">{sector.description || '-'}</p>
                                        </div>
                                        <div>
                                            <p className="text-slate-400 font-bold uppercase text-xs">Rol Aprobador</p>
                                            <p className="font-medium text-gray-700">{sector.approver_role_name || '-'}</p>
                                        </div>
                                        <div>
                                            <p className="text-slate-400 font-bold uppercase text-xs">Cuenta Contable</p>
                                            <p className="font-medium text-gray-700 font-mono">{sector.accounting_account || '-'}</p>
                                        </div>
                                    </div>
                                    <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-slate-200">
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); handleOpenModal(sector); }}
                                            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase flex items-center gap-1 hover:bg-blue-700"
                                        >
                                            <Edit size={14} /> Editar
                                        </button>
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); handleDelete(sector.id!); }}
                                            className="bg-red-500 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase flex items-center gap-1 hover:bg-red-600"
                                        >
                                            <Trash2 size={14} /> Eliminar
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
                        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                            <h2 className="text-xl font-bold text-gray-800">
                                {editingSector ? 'Editar Sector' : 'Nuevo Sector'}
                            </h2>
                            <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-gray-600">
                                <X size={24} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-400 uppercase">Código</label>
                                    <input 
                                        type="text" 
                                        className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                                        placeholder="ej: ADM, PROD"
                                        value={formData.code}
                                        onChange={e => setFormData({...formData, code: e.target.value.toUpperCase()})}
                                        required
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-400 uppercase">Nombre</label>
                                    <input 
                                        type="text" 
                                        className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                                        placeholder="ej: Administración"
                                        value={formData.name}
                                        onChange={e => setFormData({...formData, name: e.target.value})}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-400 uppercase">Tipo de Gasto</label>
                                <select 
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                                    value={formData.expense_type}
                                    onChange={e => setFormData({...formData, expense_type: e.target.value})}
                                >
                                    <option value="">Seleccionar...</option>
                                    <option value="Directo">Directo (Producción)</option>
                                    <option value="Indirecto">Indirecto (Administración)</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-400 uppercase">Rol Aprobador por Defecto</label>
                                <select 
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                                    value={formData.default_approver_role_id || ''}
                                    onChange={e => setFormData({...formData, default_approver_role_id: e.target.value ? Number(e.target.value) : undefined})}
                                >
                                    <option value="">Seleccionar...</option>
                                    {roles.map(r => (
                                        <option key={r.id} value={r.id}>{r.name}</option>
                                    ))}
                                </select>
                                <p className="text-xs text-slate-400">Los usuarios con este rol recibirán las solicitudes de aprobación</p>
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-400 uppercase">Cuenta Contable</label>
                                <input 
                                    type="text" 
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium font-mono"
                                    placeholder="ej: 5.1.01.001"
                                    value={formData.accounting_account}
                                    onChange={e => setFormData({...formData, accounting_account: e.target.value})}
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-400 uppercase">Descripción</label>
                                <textarea 
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                                    rows={2}
                                    placeholder="Descripción opcional..."
                                    value={formData.description}
                                    onChange={e => setFormData({...formData, description: e.target.value})}
                                />
                            </div>

                            <div className="flex items-center gap-2">
                                <input 
                                    type="checkbox" 
                                    id="active"
                                    checked={formData.active}
                                    onChange={e => setFormData({...formData, active: e.target.checked})}
                                    className="w-4 h-4 text-indigo-600 rounded"
                                />
                                <label htmlFor="active" className="text-sm font-medium text-gray-700">Sector activo</label>
                            </div>

                            <div className="flex justify-end gap-3 pt-4">
                                <button 
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 text-gray-600 font-bold text-sm"
                                >
                                    Cancelar
                                </button>
                                <button 
                                    type="submit"
                                    className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold text-sm hover:bg-indigo-700"
                                >
                                    {editingSector ? 'Actualizar' : 'Crear'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SectorABM;

