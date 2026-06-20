import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { 
    Shield, User, Trash2, Edit2, Plus, X, 
    Building2, UserCheck, Search, ChevronLeft, ChevronRight, 
    UserMinus, ShieldCheck, Key, Fingerprint, Eye, Smartphone,
    CheckCircle, Ban
} from 'lucide-react';

const UserABM = () => {
    const [users, setUsers] = useState<any[]>([]);
    const [empresas, setEmpresas] = useState<any[]>([]);
    const [salespersons, setSalespersons] = useState<any[]>([]);
    const [roles, setRoles] = useState<any[]>([]);
    const [sucursales, setSucursales] = useState<any[]>([]);
    const [cajas, setCajas] = useState<any[]>([]);
    const [sectors, setSectors] = useState<any[]>([]);
    const [currentUserRole, setCurrentUserRole] = useState<string>('');
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState<any>(null);
    const [previewUser, setPreviewUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    const [formData, setFormData] = useState({
        username: '',
        password: '',
        role: 'USER_EMPRESA',
        realName: '',
        empresa_id: '',
        salespersonid: '',
        roleid: '',
        pointsofsale_id: '',
        default_caja_id: '',
        default_sector_id: '',
        is_active: true,
        custom_max_devices: ''
    });

    const [pagination, setPagination] = useState({
        page: 1,
        limit: 12,
        total: 0,
        totalPages: 1
    });

    const fetchUsers = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get(`/users?page=${pagination.page}&limit=${pagination.limit}&q=${encodeURIComponent(searchTerm)}`);
            setUsers(res.data.data);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
            
            const storedUser = localStorage.getItem('user');
            if (storedUser) {
                const userObj = JSON.parse(storedUser);
                setCurrentUserRole(userObj.role);
            }
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    }, [pagination.page, pagination.limit, searchTerm]);

    const fetchEmpresas = async () => {
        try {
            const res = await api.get('/empresas');
            setEmpresas(res.data.data || res.data || []);
        } catch (err) { console.error(err); }
    };

    const fetchSalespersons = async () => {
        try {
            const res = await api.get('/salespersons?limit=1000');
            setSalespersons(res.data.data || []);
        } catch (err) { console.error(err); }
    };

    const fetchRoles = async () => {
        try {
            const res = await api.get('/roles');
            setRoles(res.data);
        } catch (err) { console.error(err); }
    };

    const fetchSectors = async () => {
        try {
            const res = await api.get('/production/sectors?limit=1000');
            const rows = res.data?.data || res.data || [];
            setSectors(rows);
        } catch (err) {}
    };

    const fetchConfigOptions = async () => {
        try {
            const resCajas = await api.get('/movimientos/cajas').catch(() => ({ data: [] }));
            setCajas(resCajas.data || []);
            const resSucursales = await api.get('/ptovta').catch(() => ({ data: [] }));
            setSucursales(resSucursales.data || []);
        } catch (err) {}
    };

    useEffect(() => {
        fetchEmpresas();
        fetchSalespersons();
        fetchRoles();
        fetchConfigOptions();
        fetchSectors();
    }, []);

    useEffect(() => {
        const timeoutId = setTimeout(() => fetchUsers(), 300);
        return () => clearTimeout(timeoutId);
    }, [fetchUsers]);

    const handleOpenModal = (user: any = null) => {
        if (user) {
            setEditingUser(user);
            setFormData({
                username: user.username,
                password: '',
                role: user.role,
                realName: user.realname,
                empresa_id: user.empresa_id?.toString() || '',
                salespersonid: user.salespersonid?.toString() || '',
                roleid: user.roleid?.toString() || '',
                pointsofsale_id: user.pointsofsale_id?.toString() || '',
                default_caja_id: user.default_caja_id?.toString() || '',
                default_sector_id: user.default_sector_id?.toString() || '',
                is_active: user.is_active !== false,
                custom_max_devices: user.custom_max_devices?.toString() || ''
            });
        } else {
            setEditingUser(null);
            const storedUser = localStorage.getItem('user');
            let defaultEmpresa = '';
            if (storedUser) {
                const userObj = JSON.parse(storedUser);
                defaultEmpresa = userObj.role === 'SUPERADMIN' ? '' : (userObj.empresa_id?.toString() || '');
            }
            setFormData({
                username: '', password: '', role: 'USER_EMPRESA', realName: '',
                empresa_id: defaultEmpresa, salespersonid: '', roleid: '',
                pointsofsale_id: '', default_caja_id: '', default_sector_id: '', is_active: true, custom_max_devices: ''
            });
        }
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                empresa_id: formData.empresa_id ? parseInt(formData.empresa_id) : null,
                salespersonid: formData.salespersonid ? parseInt(formData.salespersonid) : null,
                roleid: formData.roleid ? parseInt(formData.roleid) : null,
                pointsofsale_id: formData.pointsofsale_id ? parseInt(formData.pointsofsale_id) : null,
                default_caja_id: formData.default_caja_id ? parseInt(formData.default_caja_id) : null,
                default_sector_id: formData.default_sector_id ? parseInt(formData.default_sector_id) : null,
                custom_max_devices: formData.custom_max_devices ? parseInt(formData.custom_max_devices) : null
            };
            if (editingUser) await api.put(`/users/${editingUser.id}`, payload);
            else await api.post('/users', payload);
            fetchUsers();
            setShowModal(false);
        } catch (err: any) {
            alert(err.response?.data?.error || 'Error al guardar usuario');
        }
    };

    const handleDelete = async (id: number) => {
        if (window.confirm('¿Eliminar usuario?')) {
            try { await api.delete(`/users/${id}`); fetchUsers(); }
            catch (err) { alert('Error al eliminar'); }
        }
    };

    const getEmpresaName = (empresaId: number) => {
        const emp = empresas.find(e => e.id === empresaId);
        return emp?.name || 'Sin empresa';
    };

    const handlePreview = (user: any) => setPreviewUser(user);

    const handleReleaseDevices = async (id: number) => {
        if (window.confirm('¿Liberar todos los dispositivos vinculados a este usuario?')) {
            try { 
                await api.post(`/users/${id}/release-devices`); 
                alert('Dispositivos liberados correctamente.');
            } catch (err: any) { 
                alert(err.response?.data?.error || 'Error al liberar dispositivos'); 
            }
        }
    };

    const getRoleColor = (role: string) => {
        switch(role) {
            case 'SUPERADMIN': return 'bg-purple-100 text-purple-700 border-purple-200';
            case 'Admin': return 'bg-rose-100 text-rose-700 border-rose-200';
            case 'Manager': return 'bg-amber-100 text-amber-700 border-amber-200';
            case 'Sales': return 'bg-blue-100 text-blue-700 border-blue-200';
            default: return 'bg-emerald-100 text-emerald-700 border-emerald-200';
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                        <div className="w-11 h-11 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 shadow-inner">
                            <Shield size={22} />
                        </div>
                        Usuarios del Sistema
                    </h1>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 ml-[3.25rem]">Identidades, accesos y asignaciones operativas</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={14} />
                        <input
                            type="text"
                            placeholder="Buscar identidad..."
                            className="w-full pl-9 pr-3 py-2.5 bg-white border-2 border-slate-100 rounded-xl text-xs font-bold text-slate-700 placeholder:text-slate-400 outline-none focus:border-indigo-500 transition-all shadow-inner"
                            value={searchTerm}
                            onChange={e => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
                        />
                    </div>
                    <button
                        onClick={() => handleOpenModal()}
                        className="flex items-center gap-2 bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold shadow-lg shadow-indigo-200/40 hover:bg-indigo-700 active:scale-95 transition-all text-xs tracking-widest uppercase"
                    >
                        <Plus size={16} /> Nuevo Usuario
                    </button>
                </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {loading ? (
                    Array(8).fill(0).map((_, i) => (
                        <div key={i} className="bg-white p-5 rounded-2xl border border-slate-100 h-64 animate-pulse" />
                    ))
                ) : users.length === 0 ? (
                    <div className="col-span-full py-16 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-300">
                                <UserMinus size={28} />
                            </div>
                            <p className="text-xs font-bold text-slate-400">No hay usuarios registrados</p>
                        </div>
                    </div>
                ) : (
                    users.map(u => (
                        <div key={u.id} className="bg-white border border-slate-100 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all relative overflow-hidden flex flex-col group">
                            <div className="flex justify-between items-start mb-4">
                                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-500 shadow-sm">
                                    <Fingerprint size={20} />
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className={`text-[8px] font-bold px-2 py-0.5 rounded-full uppercase tracking-widest border ${getRoleColor(u.role)}`}>
                                        {u.role}
                                    </span>
                                    {!u.is_active && (
                                        <span className="text-[8px] font-bold bg-red-100 text-red-600 px-2 py-0.5 rounded-full border border-red-200">INACTIVO</span>
                                    )}
                                </div>
                            </div>

                            <div className="mb-3 flex-1">
                                <h3 className="text-base font-bold text-slate-800 truncate" title={u.realname || u.username}>{u.realname || u.username}</h3>
                                <p className="text-[10px] font-bold text-slate-400 font-mono mt-0.5">@{u.username}</p>
                                
                                <div className="mt-3 space-y-1.5">
                                    {u.role_name && (
                                        <div className="flex items-center gap-1.5 text-[9px] font-bold text-indigo-500 bg-indigo-50/50 px-2 py-1 rounded-lg border border-indigo-100/50 w-fit">
                                            <ShieldCheck size={10} /> Rol: {u.role_name}
                                        </div>
                                    )}
                                    {u.salesperson_name && (
                                        <div className="flex items-center gap-1.5 text-[9px] font-bold text-blue-500 bg-blue-50/50 px-2 py-1 rounded-lg border border-blue-100/50 w-fit">
                                            <UserCheck size={10} /> {u.salesperson_name}
                                        </div>
                                    )}
                                    {currentUserRole === 'SUPERADMIN' && (
                                        <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100 w-fit">
                                            <Building2 size={10} /> {u.empresa_name || getEmpresaName(u.empresa_id)}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                                <div className="flex gap-1">
                                    <button onClick={() => handlePreview(u)}
                                        className="p-1.5 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 rounded-lg transition-all shadow-sm">
                                        <Eye size={14} />
                                    </button>
                                    <button onClick={() => handleOpenModal(u)}
                                        className="p-1.5 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 rounded-lg transition-all shadow-sm">
                                        <Edit2 size={14} />
                                    </button>
                                    {currentUserRole === 'SUPERADMIN' && (
                                        <button onClick={() => handleReleaseDevices(u.id)}
                                            className="p-1.5 bg-white border border-slate-100 text-slate-400 hover:text-amber-600 hover:border-amber-200 rounded-lg transition-all shadow-sm"
                                            title="Liberar dispositivos">
                                            <Smartphone size={14} />
                                        </button>
                                    )}
                                </div>
                                <button onClick={() => handleDelete(u.id)}
                                    className="p-1.5 bg-white border border-slate-100 text-slate-300 hover:text-rose-500 hover:border-rose-200 rounded-lg transition-all shadow-sm opacity-0 group-hover:opacity-100">
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-center">
                <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-6">
                    <button 
                        disabled={pagination.page === 1}
                        onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                        className="p-2.5 bg-slate-50 rounded-xl text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30 transition-all border border-transparent hover:border-indigo-100"
                    >
                        <ChevronLeft size={18} />
                    </button>
                    <div className="flex flex-col items-center min-w-[100px]">
                        <span className="text-sm font-bold text-slate-800">{pagination.page} / {pagination.totalPages}</span>
                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{pagination.total} usuarios</span>
                    </div>
                    <button 
                        disabled={pagination.page === pagination.totalPages}
                        onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                        className="p-2.5 bg-slate-50 rounded-xl text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30 transition-all border border-transparent hover:border-indigo-100"
                    >
                        <ChevronRight size={18} />
                    </button>
                </div>
            </div>

            {/* Preview Modal */}
            {previewUser && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center z-[500] p-4" onClick={() => setPreviewUser(null)}>
                    <div className="relative bg-white w-full max-w-lg rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[85vh] overflow-visible" onClick={e => e.stopPropagation()}>
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[85vh]">
                            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                        <User size={22} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-800 tracking-tight">{previewUser.realname || previewUser.username}</h2>
                                        <p className="text-[10px] font-bold text-slate-400 font-mono tracking-tight mt-0.5">@{previewUser.username}</p>
                                    </div>
                                </div>
                                <button onClick={() => setPreviewUser(null)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar space-y-5 bg-slate-50/30">
                                <div>
                                    <h3 className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest mb-3">Perfil y Permisos</h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Perfil Base</p>
                                            <span className={`inline-block text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border ${getRoleColor(previewUser.role)}`}>
                                                {previewUser.role}
                                            </span>
                                        </div>
                                        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mb-1">Plantilla de Permisos</p>
                                            <p className="text-xs font-bold text-slate-700">{previewUser.role_name || 'Sin plantilla'}</p>
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <h3 className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest mb-3">Asignaciones Operativas</h3>
                                    <div className="space-y-3">
                                        {previewUser.salesperson_name && (
                                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-3">
                                                <UserCheck size={16} className="text-blue-500" />
                                                <div>
                                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Asesor Comercial</p>
                                                    <p className="text-xs font-bold text-slate-700">{previewUser.salesperson_name}</p>
                                                </div>
                                            </div>
                                        )}
                                        {previewUser.default_sector_id && (
                                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-3">
                                                <Building2 size={16} className="text-emerald-500" />
                                                <div>
                                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Sector / Centro</p>
                                                    <p className="text-xs font-bold text-slate-700">{sectors.find((s: any) => s.id === previewUser.default_sector_id)?.name || `ID: ${previewUser.default_sector_id}`}</p>
                                                </div>
                                            </div>
                                        )}
                                        {previewUser.pointsofsale_id && (
                                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-3">
                                                <Building2 size={16} className="text-indigo-500" />
                                                <div>
                                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Punto de Venta</p>
                                                    <p className="text-xs font-bold text-slate-700">{sucursales.find((s: any) => s.id === previewUser.pointsofsale_id)?.name || `ID: ${previewUser.pointsofsale_id}`}</p>
                                                </div>
                                            </div>
                                        )}
                                        {previewUser.default_caja_id && (
                                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-3">
                                                <Building2 size={16} className="text-amber-500" />
                                                <div>
                                                    <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Caja por Defecto</p>
                                                    <p className="text-xs font-bold text-slate-700">{cajas.find((c: any) => c.id === previewUser.default_caja_id)?.nombre || `ID: ${previewUser.default_caja_id}`}</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                {currentUserRole === 'SUPERADMIN' && (
                                    <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-3">
                                        <Building2 size={16} className="text-slate-400" />
                                        <div>
                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Empresa</p>
                                            <p className="text-xs font-bold text-slate-700">{previewUser.empresa_name || getEmpresaName(previewUser.empresa_id)}</p>
                                        </div>
                                    </div>
                                )}
                                <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                                    {previewUser.is_active ? (
                                        <><CheckCircle size={14} className="text-emerald-500" /> Usuario activo</>
                                    ) : (
                                        <><Ban size={14} className="text-rose-400" /> Usuario inactivo</>
                                    )}
                                    {previewUser.custom_max_devices && (
                                        <span className="ml-auto text-[9px] text-slate-400 font-mono">máx. {previewUser.custom_max_devices} disp.</span>
                                    )}
                                </div>
                            </div>
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 rounded-b-[2.5rem]">
                                <button onClick={() => setPreviewUser(null)} className="w-full py-2.5 bg-slate-200 text-slate-700 rounded-xl font-bold text-xs tracking-widest hover:bg-slate-300 transition-all active:scale-[0.98] uppercase">Cerrar</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Create/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="relative bg-white w-full max-w-4xl rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[90vh] overflow-visible">
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[90vh]">
                            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                        <ShieldCheck size={22} />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-800 tracking-tight">
                                            {editingUser ? `Editar: ${editingUser.realname || editingUser.username}` : 'Nuevo Usuario'}
                                        </h2>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Credenciales, roles y asignaciones operativas</p>
                                    </div>
                                </div>
                                <button onClick={() => setShowModal(false)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>

                            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto custom-scrollbar">
                                <div className="p-6 space-y-6">
                                    {/* Section 1: Identidad */}
                                    <div>
                                        <h3 className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
                                            <User size={14} /> Identidad y Credenciales
                                        </h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Nombre Real</label>
                                                <input required className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner" value={formData.realName} onChange={e => setFormData({ ...formData, realName: e.target.value })} placeholder="Ej: Juan Pérez" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Usuario de Acceso</label>
                                                <input required className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner" value={formData.username} onChange={e => setFormData({ ...formData, username: e.target.value })} placeholder="jperez" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">
                                                    Contraseña {editingUser && '(dejar vacío para mantener)'}
                                                </label>
                                                <div className="relative">
                                                    <Key size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" />
                                                    <input type="password" required={!editingUser} className="w-full p-3 pl-10 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner" value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} placeholder="••••••••" />
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between bg-white border-2 border-slate-100 rounded-xl p-3 shadow-inner">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider cursor-pointer">Usuario Activo</label>
                                                <div className="relative flex items-center cursor-pointer" onClick={() => setFormData({ ...formData, is_active: !formData.is_active })}>
                                                    <div className={`block w-9 h-5 rounded-full transition-colors ${formData.is_active ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                                                    <div className={`absolute left-0.5 top-0.5 bg-white w-4 h-4 rounded-full shadow-sm transition-transform ${formData.is_active ? 'translate-x-4' : ''}`} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Section 2: Roles */}
                                    <div>
                                        <h3 className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
                                            <ShieldCheck size={14} /> Roles y Permisos
                                        </h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Perfil Base</label>
                                                <select className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner appearance-none cursor-pointer" value={formData.role} onChange={e => setFormData({ ...formData, role: e.target.value })}>
                                                    <option value="USER_EMPRESA">Usuario Estándar</option>
                                                    <option value="Admin">Administrador</option>
                                                    <option value="Manager">Manager Operativo</option>
                                                    <option value="Sales">Staff Comercial</option>
                                                    {currentUserRole === 'SUPERADMIN' && <option value="SUPERADMIN">SUPERADMIN (Global)</option>}
                                                </select>
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Plantilla de Permisos</label>
                                                <select className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner appearance-none cursor-pointer" value={formData.roleid} onChange={e => setFormData({ ...formData, roleid: e.target.value })}>
                                                    <option value="">Sin plantilla...</option>
                                                    {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                                                </select>
                                            </div>
                                            {currentUserRole === 'SUPERADMIN' && (
                                                <div className="space-y-1.5">
                                                    <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Límite dispositivos (opcional)</label>
                                                    <input type="number" min="1" className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner" value={formData.custom_max_devices} onChange={e => setFormData({ ...formData, custom_max_devices: e.target.value })} placeholder="Ej: 3 (heredado de empresa si vacío)" />
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Section 3: Asignaciones */}
                                    <div>
                                        <h3 className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
                                            <Building2 size={14} /> Asignaciones Operativas
                                        </h3>
                                        {currentUserRole === 'SUPERADMIN' && (
                                            <div className="space-y-1.5 mb-4">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Empresa</label>
                                                <select className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner appearance-none cursor-pointer" value={formData.empresa_id} onChange={e => setFormData({ ...formData, empresa_id: e.target.value })} required={!editingUser}>
                                                    <option value="">Seleccionar empresa...</option>
                                                    {empresas.map(emp => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
                                                </select>
                                            </div>
                                        )}
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-indigo-50/30 p-4 rounded-xl border border-indigo-50">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Vendedor</label>
                                                <select className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner appearance-none cursor-pointer" value={formData.salespersonid} onChange={e => setFormData({ ...formData, salespersonid: e.target.value })}>
                                                    <option value="">Sin vínculo...</option>
                                                    {salespersons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                                </select>
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Punto de Venta</label>
                                                <select className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner appearance-none cursor-pointer" value={formData.pointsofsale_id} onChange={e => setFormData({ ...formData, pointsofsale_id: e.target.value })}>
                                                    <option value="">Por defecto</option>
                                                    {sucursales.map((s: any) => <option key={s.id} value={s.id}>{s.name || `Pto Vta ${s.id}`}</option>)}
                                                </select>
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Caja por Defecto</label>
                                                <select className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner appearance-none cursor-pointer" value={formData.default_caja_id} onChange={e => setFormData({ ...formData, default_caja_id: e.target.value })}>
                                                    <option value="">Sin vínculo...</option>
                                                    {cajas.map((c: any) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                                                </select>
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-wider ml-1">Sector / Centro</label>
                                                <select className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 transition-all shadow-inner appearance-none cursor-pointer" value={formData.default_sector_id} onChange={e => setFormData({ ...formData, default_sector_id: e.target.value })}>
                                                    <option value="">Sin vínculo...</option>
                                                    {sectors.filter((s: any) => s.active !== false).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 sticky bottom-0 z-20">
                                    <button type="submit" className="w-full py-3.5 bg-indigo-600 text-white rounded-xl font-bold shadow-lg shadow-indigo-200/40 hover:bg-indigo-700 active:scale-[0.98] transition-all text-xs tracking-widest uppercase">
                                        {editingUser ? 'Actualizar Usuario' : 'Crear Usuario'}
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

export default UserABM;