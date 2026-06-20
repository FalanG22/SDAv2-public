import { useState, useEffect } from 'react';
import { api } from '../services/api';
import {
    Shield, Plus, Trash2, Edit2, X, CheckCircle,
    ShoppingCart, DollarSign, Package, Factory,
    Truck, FileText, Users, Settings, CreditCard,
    BarChart3, Receipt,
    ChevronDown, Lock, Unlock, Eye
} from 'lucide-react';

const MODULE_GROUPS = [
    {
        id: 'ventas',
        label: 'Ventas',
        icon: ShoppingCart,
        color: 'indigo',
        modules: [
            { id: 'pos', label: 'Punto de Venta' },
            { id: 'cobranzas', label: 'Gestión de Cobros' },
        ]
    },
    {
        id: 'facturacion',
        label: 'Facturación',
        icon: Receipt,
        color: 'blue',
        modules: [
            { id: 'sales_x', label: 'Historial de Ventas (X)' },
            { id: 'import_x', label: 'Importar Factura X' },
        ]
    },
    {
        id: 'ecommerce',
        label: 'E-Commerce',
        icon: ShoppingCart,
        color: 'violet',
        modules: [
            { id: 'ecommerce', label: 'Tienda Online' },
        ]
    },
    {
        id: 'tesoreria',
        label: 'Tesorería',
        icon: DollarSign,
        color: 'emerald',
        modules: [
            { id: 'cashflow', label: 'Flujo de Caja y Pagos' },
        ]
    },
    {
        id: 'inventario',
        label: 'Inventario',
        icon: Package,
        color: 'amber',
        modules: [
            { id: 'inventory', label: 'Inventario / Artículos' },
            { id: 'stock', label: 'Stock y Precios' },
            { id: 'stock_movements', label: 'Movimientos de Stock' },
            { id: 'labels', label: 'Impresión de Etiquetas' },
        ]
    },
    {
        id: 'produccion',
        label: 'Producción',
        icon: Factory,
        color: 'rose',
        modules: [
            { id: 'production', label: 'Órdenes de Producción' },
            { id: 'sectors', label: 'Centros de Costo / Talleres' },
        ]
    },
    {
        id: 'compras',
        label: 'Compras',
        icon: Truck,
        color: 'cyan',
        modules: [
            { id: 'p0_quotes', label: 'P0 - Cotizaciones' },
            { id: 'p1_orders', label: 'P1 - Órdenes de Compra' },
            { id: 'p2_receipts', label: 'P2 - Recepción de Mercadería' },
            { id: 'p3_invoices', label: 'P3 - Facturas de Compra' },
            { id: 'approvals', label: 'Aprobaciones' },
            { id: 'providers', label: 'Proveedores' },
        ]
    },
    {
        id: 'crm',
        label: 'Clientes',
        icon: Users,
        color: 'indigo',
        modules: [
            { id: 'customers', label: 'Clientes (ABM y 360)' },
        ]
    },
    {
        id: 'reportes',
        label: 'Reportes',
        icon: BarChart3,
        color: 'slate',
        modules: [
            { id: 'reports', label: 'Reportería General' },
            { id: 'reports_own', label: 'Reportería Propia (PV)' },
            { id: 'iva_settlement', label: 'Liquidación de IVA' },
        ]
    },
    {
        id: 'config',
        label: 'Configuración',
        icon: Settings,
        color: 'slate',
        modules: [
            { id: 'config', label: 'Configuración General' },
            { id: 'afip', label: 'Configuración AFIP' },
            { id: 'users', label: 'Usuarios, Vendedores y Roles' },
        ]
    },
];

const ALL_MODULES = MODULE_GROUPS.flatMap(g => g.modules);

const ACTION_LABELS: Record<string, { label: string; icon: any }> = {
    view: { label: 'Ver', icon: Eye },
    create: { label: 'Crear', icon: Plus },
    edit: { label: 'Editar', icon: Edit2 },
    delete: { label: 'Eliminar', icon: Trash2 },
};

const GRANULAR_ACTIONS = ['view', 'create', 'edit', 'delete'];

const RoleABM = () => {
    const [roles, setRoles] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingRole, setEditingRole] = useState<any>(null);
    const [formData, setFormData] = useState({
        name: '',
        permissions: {} as any
    });
    const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
    const [granularMode, setGranularMode] = useState(false);
    const [expandedModule, setExpandedModule] = useState<string | null>(null);

    useEffect(() => {
        fetchRoles();
    }, []);

    const fetchRoles = async () => {
        setLoading(true);
        try {
            const res = await api.get('/roles');
            setRoles(res.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenModal = (role: any = null) => {
        if (role) {
            setEditingRole(role);
            setFormData({
                name: role.name,
                permissions: role.permissions || {}
            });
        } else {
            setEditingRole(null);
            setFormData({
                name: '',
                permissions: {}
            });
        }
        setExpandedGroup(null);
        setExpandedModule(null);
        setGranularMode(false);
        setShowModal(true);
    };

    const isModuleEnabled = (moduleId: string): boolean => {
        const perm = formData.permissions[moduleId];
        if (perm === true) return true;
        if (typeof perm === 'object') return Object.values(perm).some(Boolean);
        return false;
    };

    const getModuleAccessLevel = (moduleId: string): 'none' | 'partial' | 'full' => {
        const perm = formData.permissions[moduleId];
        if (perm === true) return 'full';
        if (typeof perm === 'object') {
            const vals = Object.values(perm);
            if (vals.every(Boolean)) return 'full';
            if (vals.some(Boolean)) return 'partial';
        }
        return 'none';
    };

    const toggleModule = (moduleId: string) => {
        const newPerms = { ...formData.permissions };
        const current = newPerms[moduleId];

        if (granularMode) {
            // Toggle between none and full granular
            if (current === true || (typeof current === 'object' && Object.values(current).every(Boolean))) {
                delete newPerms[moduleId];
            } else {
                newPerms[moduleId] = { view: true, create: true, edit: true, delete: true };
            }
        } else {
            // Simple on/off
            if (current) delete newPerms[moduleId];
            else newPerms[moduleId] = true;
        }

        setFormData({ ...formData, permissions: newPerms });
    };

    const toggleGroup = (group: typeof MODULE_GROUPS[0]) => {
        const newPerms = { ...formData.permissions };
        const allEnabled = group.modules.every(m => isModuleEnabled(m.id));

        for (const mod of group.modules) {
            if (allEnabled) {
                delete newPerms[mod.id];
            } else {
                if (granularMode) {
                    newPerms[mod.id] = { view: true, create: true, edit: true, delete: true };
                } else {
                    newPerms[mod.id] = true;
                }
            }
        }

        setFormData({ ...formData, permissions: newPerms });
    };

    const setGranularAction = (moduleId: string, action: string, value: boolean) => {
        const newPerms = { ...formData.permissions };
        let current = newPerms[moduleId];

        if (current === true) {
            current = { view: true, create: true, edit: true, delete: true };
        }

        if (typeof current !== 'object') {
            current = {};
        }

        current = { ...current, [action]: value };

        // If all true, store as simple true
        if (GRANULAR_ACTIONS.every(a => current[a])) {
            newPerms[moduleId] = true;
        } else {
            newPerms[moduleId] = current;
        }

        setFormData({ ...formData, permissions: newPerms });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingRole) {
                await api.put(`/roles/${editingRole.id}`, formData);
            } else {
                await api.post('/roles', formData);
            }
            setShowModal(false);
            fetchRoles();
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al guardar Rol');
        }
    };

    const handleDelete = async (id: number) => {
        if (!window.confirm('¿Seguro desea eliminar este Rol?')) return;
        try {
            await api.delete(`/roles/${id}`);
            fetchRoles();
        } catch (e: any) {
            alert('Error al eliminar');
        }
    };

    const enabledCount = (perms: any) => Object.keys(perms || {}).length;

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                        <div className="w-11 h-11 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 shadow-inner">
                            <Shield size={22} />
                        </div>
                        Roles y Accesos
                    </h1>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 ml-[3.25rem]">Define qué puede hacer cada perfil del sistema</p>
                </div>
                <button
                    onClick={() => handleOpenModal()}
                    className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-indigo-200/40 hover:bg-indigo-700 active:scale-95 transition-all text-xs tracking-widest uppercase"
                >
                    <Plus size={18} /> Nuevo Rol
                </button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {loading ? (
                    <div className="col-span-full py-20 text-center">
                        <div className="animate-pulse flex flex-col items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-slate-200" />
                            <div className="text-xs font-bold text-slate-400">Cargando roles...</div>
                        </div>
                    </div>
                ) : roles.length === 0 ? (
                    <div className="col-span-full py-16 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300">
                                <Shield size={22} />
                            </div>
                            <p className="text-xs font-bold text-slate-400">No hay roles creados</p>
                        </div>
                    </div>
                ) : (
                    roles.map(r => (
                        <div key={r.id} className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all group">
                            <div className="flex justify-between items-start mb-4">
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-sm ${
                                    r.issystem ? 'bg-amber-50 text-amber-600 border border-amber-200' : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
                                }`}>
                                    <Shield size={22} />
                                </div>
                                {r.issystem && (
                                    <span className="text-[8px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold uppercase tracking-widest border border-amber-200">Sistema</span>
                                )}
                            </div>
                            <h3 className="text-base font-bold text-slate-800">{r.name}</h3>
                            <div className="mt-3 flex flex-wrap gap-1">
                                {enabledCount(r.permissions) === 0 ? (
                                    <span className="text-[9px] text-slate-400 font-bold italic">Sin permisos definidos</span>
                                ) : (
                                    Object.keys(r.permissions).slice(0, 6).map(p => (
                                        <span key={p} className="text-[8px] bg-slate-50 text-slate-500 px-2 py-0.5 rounded-lg border border-slate-100 font-bold uppercase tracking-wider">
                                            {ALL_MODULES.find(m => m.id === p)?.label?.substring(0, 18) || p}
                                        </span>
                                    ))
                                )}
                                {enabledCount(r.permissions) > 6 && (
                                    <span className="text-[8px] bg-indigo-50 text-indigo-500 px-2 py-0.5 rounded-lg font-bold">+{enabledCount(r.permissions) - 6}</span>
                                )}
                            </div>

                            <div className="flex justify-between pt-4 mt-4 border-t border-slate-100">
                                <button
                                    onClick={() => handleOpenModal(r)}
                                    className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 uppercase tracking-widest transition-colors"
                                >
                                    <Edit2 size={14} /> Configurar
                                </button>
                                {!r.issystem && (
                                    <button
                                        onClick={() => handleDelete(r.id)}
                                        className="flex items-center gap-1.5 text-[10px] font-bold text-slate-300 hover:text-rose-500 transition-colors uppercase tracking-widest"
                                    >
                                        <Trash2 size={14} /> Eliminar
                                    </button>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center z-[200] p-4">
                    <div className="relative bg-white w-full max-w-3xl rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[90vh] overflow-visible">
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[90vh]">
                            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                        <Shield size={22} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-800 tracking-tight">{editingRole ? 'Configurar Rol' : 'Nuevo Rol'}</h2>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Permisos granulares por módulo</p>
                                    </div>
                                </div>
                                <button onClick={() => setShowModal(false)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>

                            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Nombre del Rol</label>
                                    <input
                                        type="text"
                                        required
                                        disabled={editingRole?.issystem}
                                        className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner disabled:opacity-50 disabled:cursor-not-allowed"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        placeholder="Ej: Supervisor de Ventas"
                                    />
                                </div>

                                {/* Granular mode toggle */}
                                <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-100">
                                    <div className="flex items-center gap-2">
                                        {granularMode ? <Lock size={16} className="text-indigo-500" /> : <Unlock size={16} className="text-slate-400" />}
                                        <span className="text-xs font-bold text-slate-700">Permisos granulares (Ver / Crear / Editar / Eliminar)</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setGranularMode(!granularMode)}
                                        className={`relative w-10 h-5 rounded-full transition-all ${granularMode ? 'bg-indigo-600' : 'bg-slate-200'}`}
                                    >
                                        <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-all ${granularMode ? 'left-5' : 'left-0.5'}`} />
                                    </button>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-3">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Módulos del Sistema</label>
                                        <span className="text-[9px] font-bold text-slate-400 font-mono">
                                            {Object.keys(formData.permissions).length} / {ALL_MODULES.length} habilitados
                                        </span>
                                    </div>

                                    <div className="space-y-3">
                                        {MODULE_GROUPS.map(group => {
                                            const GroupIcon = group.icon;
                                            const groupEnabledCount = group.modules.filter(m => isModuleEnabled(m.id)).length;
                                            const allInGroup = groupEnabledCount === group.modules.length;
                                            const someInGroup = groupEnabledCount > 0;
                                            const isExpanded = expandedGroup === group.id;

                                            return (
                                                <div key={group.id} className="bg-white border border-slate-100 rounded-xl overflow-hidden shadow-sm">
                                                    <div
                                                        onClick={() => setExpandedGroup(isExpanded ? null : group.id)}
                                                        className="flex items-center justify-between p-3.5 cursor-pointer hover:bg-slate-50/50 transition-colors"
                                                    >
                                                        <div className="flex items-center gap-3">
                                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                                                allInGroup ? 'bg-indigo-100 text-indigo-600' : someInGroup ? 'bg-amber-50 text-amber-500' : 'bg-slate-50 text-slate-400'
                                                            }`}>
                                                                <GroupIcon size={16} />
                                                            </div>
                                                            <div>
                                                                <span className="text-sm font-bold text-slate-700">{group.label}</span>
                                                                <span className="text-[9px] font-bold text-slate-400 ml-2 font-mono">({groupEnabledCount}/{group.modules.length})</span>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); toggleGroup(group); }}
                                                                className={`text-[8px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-lg transition-all ${
                                                                    allInGroup
                                                                        ? 'bg-indigo-100 text-indigo-600 hover:bg-indigo-200'
                                                                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                                                }`}
                                                            >
                                                                {allInGroup ? 'Deshabilitar' : 'Habilitar'}
                                                            </button>
                                                            <ChevronDown size={16} className={`text-slate-300 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                                        </div>
                                                    </div>

                                                    {isExpanded && (
                                                        <div className="border-t border-slate-50 p-3 space-y-2 bg-slate-50/30">
                                                            {group.modules.map(mod => {
                                                                const level = getModuleAccessLevel(mod.id);
                                                                const perm = formData.permissions[mod.id];
                                                                const isExpandedMod = expandedModule === mod.id;

                                                                return (
                                                                    <div key={mod.id}>
                                                                        <div
                                                                            onClick={() => {
                                                                                if (granularMode) {
                                                                                    setExpandedModule(isExpandedMod ? null : mod.id);
                                                                                } else {
                                                                                    toggleModule(mod.id);
                                                                                }
                                                                            }}
                                                                            className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all border-2 ${
                                                                                level === 'full'
                                                                                    ? 'border-indigo-400 bg-indigo-50'
                                                                                    : level === 'partial'
                                                                                    ? 'border-amber-300 bg-amber-50'
                                                                                    : 'border-transparent bg-white hover:border-slate-200'
                                                                            }`}
                                                                        >
                                                                            <span className="text-xs font-bold text-slate-700">{mod.label}</span>
                                                                            <div className="flex items-center gap-2">
                                                                                {level === 'full' && <CheckCircle size={16} className="text-indigo-600" />}
                                                                                {level === 'partial' && <Settings size={14} className="text-amber-500" />}
                                                                                {level === 'none' && <div className="w-4 h-4 rounded border-2 border-slate-200" />}
                                                                                {granularMode && (
                                                                                    <ChevronDown size={14} className={`text-slate-300 transition-transform ${isExpandedMod ? 'rotate-180' : ''}`} />
                                                                                )}
                                                                            </div>
                                                                        </div>

                                                                        {/* Granular action toggles */}
                                                                        {granularMode && isExpandedMod && (
                                                                            <div className="ml-4 mt-1.5 p-3 bg-white rounded-xl border border-slate-100 grid grid-cols-2 gap-1.5">
                                                                                {GRANULAR_ACTIONS.map(action => {
                                                                                    const ActionIcon = ACTION_LABELS[action].icon;
                                                                                    const isActive = typeof perm === 'object' ? perm[action] === true : perm === true;
                                                                                    return (
                                                                                        <button
                                                                                            key={action}
                                                                                            type="button"
                                                                                            onClick={(e) => { e.stopPropagation(); setGranularAction(mod.id, action, !isActive); }}
                                                                                            className={`flex items-center gap-2 p-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                                                                                                isActive
                                                                                                    ? 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                                                                                                    : 'bg-slate-50 text-slate-400 border border-transparent hover:border-slate-200'
                                                                                            }`}
                                                                                        >
                                                                                            <ActionIcon size={12} />
                                                                                            {ACTION_LABELS[action].label}
                                                                                        </button>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="pt-4 border-t border-slate-100">
                                    <button
                                        type="submit"
                                        className="w-full py-3.5 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/40 hover:bg-indigo-700 active:scale-[0.98] transition-all text-xs tracking-widest uppercase"
                                    >
                                        {editingRole ? 'Actualizar Permisos' : 'Crear Perfil de Rol'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default RoleABM;