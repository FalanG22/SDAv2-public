import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { 
    Trash2, Edit, Plus, X, Search, Upload, Eye, Truck, 
    Phone, Mail, MapPin, ChevronLeft, ChevronRight, Filter, 
    Download, Globe, CreditCard, Users, FileText, CheckCircle2,
    AlertCircle, Building2, MoreHorizontal, LayoutGrid,
    ExternalLink, Briefcase, Calendar, ShieldCheck
} from 'lucide-react';

interface Contacto {
    name: string;
    phone: string;
    email: string;
    notes: string;
}

interface Proveedor {
    id?: number;
    taxid?: string;
    name: string;
    legalname?: string;
    ivacondition?: string;
    grossincome?: string;
    address?: string;
    addressstreet?: string;
    addressnumber?: string;
    addressfloor?: string;
    addressdept?: string;
    addresscity?: string;
    addresspostalcode?: string;
    addressprovince?: string;
    addresscountry?: string;
    phone?: string;
    mobile?: string;
    fax?: string;
    email?: string;
    website?: string;
    classification?: string;
    paymentcondition?: string;
    pricelist?: string;
    logo?: string;
    anniversarydate?: string;
    observations?: string;
    active?: boolean;
    contacts?: Contacto[];
}

const ProviderABM = () => {
    const [providers, setProviders] = useState<Proveedor[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingProvider, setEditingProvider] = useState<Proveedor | null>(null);
    const [previewProvider, setPreviewProvider] = useState<Proveedor | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
    const [activeTab, setActiveTab] = useState<'generales' | 'fiscales' | 'contactos' | 'cuenta_corriente'>('generales');
    const [ccHistory, setCcHistory] = useState<any>({ saldo: 0, movimientos: [] });
    
    // Pagination State
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1
    });

    const [clasificaciones, setClasificaciones] = useState<any[]>([]);
    const [condicionesPago, setCondicionesPago] = useState<any[]>([]);
    const [listasPrecios, setListasPrecios] = useState<any[]>([]);
    const [condicionesIVA, setCondicionesIVA] = useState<any[]>([]);

    const initialFormState: Proveedor = {
        taxid: '',
        name: '',
        legalname: '',
        ivacondition: '',
        grossincome: '',
        addressstreet: '',
        addressnumber: '',
        addressfloor: '',
        addressdept: '',
        addresscity: '',
        addresspostalcode: '',
        addressprovince: '',
        addresscountry: 'Argentina',
        phone: '',
        mobile: '',
        fax: '',
        email: '',
        website: '',
        classification: '',
        paymentcondition: '',
        pricelist: '',
        logo: '',
        anniversarydate: '',
        observations: '',
        contacts: []
    };

    const [formData, setFormData] = useState<Proveedor>(initialFormState);
    const [saving, setSaving] = useState(false);
    const [nuevoContacto, setNuevoContacto] = useState<Contacto>({ name: '', phone: '', email: '', notes: '' });

    const updateField = (field: keyof Proveedor, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };
    const [previewLogo, setPreviewLogo] = useState<string | null>(null);

    const fetchProviders = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get(`/providers?page=${pagination.page}&limit=${pagination.limit}&q=${encodeURIComponent(searchTerm)}`);
            setProviders(res.data.data);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [pagination.page, pagination.limit, searchTerm]);

    const fetchCatalogs = async () => {
        try {
            const [clasif, pagos, precios, iva] = await Promise.all([
                api.get('/providers/catalogs/classifications'),
                api.get('/providers/catalogs/payment-conditions'),
                api.get('/providers/catalogs/price-lists'),
                api.get('/providers/catalogs/iva-conditions')
            ]);
            setClasificaciones(clasif.data || []);
            setCondicionesPago(pagos.data || []);
            setListasPrecios(precios.data || []);
            setCondicionesIVA(iva.data || []);
        } catch (err) { console.error(err); }
    };

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchProviders();
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [fetchProviders]);

    useEffect(() => {
        fetchCatalogs();
    }, []);

    const handlePreview = async (provider: Proveedor) => {
        try {
            setPreviewProvider(provider);
            const ccRes = await api.get(`/providers/${provider.id}/cuenta-corriente`);
            setCcHistory(ccRes.data);
        } catch (err) {
            console.error(err);
        }
    };
    const handleOpenModal = async (provider: Proveedor | null = null) => {
        if (provider && provider.id) {
            try {
                const [res, ccRes] = await Promise.all([
                    api.get(`/providers/${provider.id}`),
                    api.get(`/providers/${provider.id}/cuenta-corriente`)
                ]);
                const fullProvider = res.data;
                setEditingProvider(fullProvider);
                setFormData({ ...fullProvider, contacts: fullProvider.contacts || [] });
                setPreviewLogo(fullProvider.logo || null);
                setCcHistory(ccRes.data);
            } catch (err) {
                console.error('Error fetching provider details:', err);
                setEditingProvider(provider);
                setFormData({ ...provider, contacts: provider.contacts || [] });
                setPreviewLogo(provider.logo || null);
                setCcHistory({ saldo: 0, movimientos: [] });
            }
        } else {
            setEditingProvider(null);
            setFormData(initialFormState);
            setPreviewLogo(null);
            setCcHistory({ saldo: 0, movimientos: [] });
        }
        setActiveTab('generales');
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = { ...formData, contacts: formData.contacts || [] };
            if (editingProvider?.id) {
                await api.put(`/providers/${editingProvider.id}`, payload);
            } else {
                await api.post('/providers', payload);
            }
            fetchProviders();
            setShowModal(false);
        } catch (err: any) {
            console.error('Error:', err);
            const msg = err.response?.data?.error || '';
            if (msg.includes('unique') || msg.includes('duplicate') || msg.includes('TaxID')) {
                alert('El CUIT ya está registrado por otro proveedor');
            } else {
                alert(msg || 'Error al guardar proveedor. Verifica los datos e intenta nuevamente.');
            }
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (window.confirm('¿Seguro desea desactivar este proveedor?')) {
            try {
                await api.delete(`/providers/${id}`);
                fetchProviders();
            } catch (err) { alert('Error al eliminar'); }
        }
    };

    const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setPreviewLogo(reader.result as string);
                setFormData({ ...formData, logo: reader.result as string });
            };
            reader.readAsDataURL(file);
        }
    };

    return (
        <div className="space-y-4 animate-in fade-in duration-500 max-w-full">
            {/* Strategy Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-2 md:px-4">
                <div className="flex items-center gap-3 md:gap-3">
                    <div className="w-12 h-12 md:w-16 md:h-16 shrink-0 bg-slate-900 rounded-xl md:rounded-xl flex items-center justify-center text-white shadow-xl shadow-slate-200">
                        <Truck size={16} className="md:w-8 md:h-8" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-[clamp(1.2rem,4.5vw,1.4rem)] md:text-lg font-bold text-slate-800 tracking-tight leading-tight truncate">Ecosistema de Proveedores</h1>
                        <p className="text-slate-400 text-[9px] md:text-[10px] font-bold uppercase tracking-widest md:tracking-[0.2em] mt-0.5 md:mt-1 truncate md:whitespace-nowrap">Aprovisionamiento y logística</p>
                    </div>
                </div>
                <div className="flex flex-col md:flex-row items-center gap-3 w-full md:w-auto">
                    <div className="relative group w-full md:w-72 shrink-0">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={16} />
                        <input
                            type="text"
                            className="w-full pl-10 md:pl-12 pr-4 h-11 md:h-14 bg-white border border-slate-200 rounded-xl md:rounded-lg text-[12px] md:text-[11px] font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all uppercase tracking-tight placeholder:text-[10px] md:placeholder:text-[11px]"
                            placeholder="Buscar por CUIT, Nombre..."
                            value={searchTerm}
                            onChange={(e) => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
                        />
                    </div>
                    <div className="flex gap-2 w-full md:w-auto">
                        <button
                            onClick={() => handleOpenModal()}
                            className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-indigo-600 text-white px-4 md:px-5 h-11 md:h-14 rounded-xl md:rounded-lg font-bold text-xs uppercase tracking-[0.1em] shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap shrink-0"
                        >
                            <Plus size={16} /> <span className="max-[360px]:hidden">ALTA PROVEEDOR</span>
                        </button>
                        <button className="w-11 md:w-14 h-11 md:h-14 shrink-0 flex items-center justify-center bg-white border border-slate-200 text-slate-400 rounded-xl md:rounded-lg hover:text-indigo-600 hover:border-indigo-100 transition-all shadow-sm">
                            <Download size={16} className="md:w-5 md:h-5" />
                        </button>
                    </div>
                </div>
            </header>

            {/* MOBILE VIEW: PROVIDER CARDS */}
            <div className="md:hidden space-y-4">
                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <svg className="animate-spin h-8 w-8 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    </div>
                ) : providers.length === 0 ? (
                    <div className="flex flex-col items-center gap-4 py-16 text-slate-300">
                        <Building2 size={32} />
                        <p className="font-bold uppercase tracking-[0.2em] text-[10px] text-slate-400">Sin proveedores</p>
                    </div>
                ) : providers.map(p => {
                    const isExpanded = expandedCardId === p.id;
                    return (
                        <div key={p.id} className="bg-white rounded-xl border shadow-sm overflow-hidden transition-all duration-300" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                            <div 
                                onClick={() => setExpandedCardId(isExpanded ? null : p.id as number)}
                                className="p-5 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                            >
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center overflow-hidden border border-slate-100 shadow-sm">
                                        {p.logo ? (
                                            <img src={p.logo} alt={p.name} className="w-full h-full object-contain" />
                                        ) : (
                                            <Truck size={20} className="text-slate-400" />
                                        )}
                                    </div>
                                    <div className="flex flex-col min-w-0 flex-1">
                                        <span className="font-bold text-[13px] uppercase tracking-tighter truncate" style={{ color: 'var(--text-primary)' }}>
                                            {p.name}
                                        </span>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[10px] font-bold text-slate-400 font-mono tracking-tighter truncate">{p.taxid || 'S/CUIT'}</span>
                                            <span className="text-[8px] bg-slate-100 text-slate-500 font-bold px-1.5 py-0.5 rounded-full uppercase shrink-0">{p.classification || 'GENERAL'}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className={`transition-transform duration-300 shrink-0 ${isExpanded ? 'rotate-180' : ''}`}>
                                    <ChevronRight size={16} className="text-slate-300" />
                                </div>
                            </div>

                            <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                <div className="overflow-hidden">
                                    <div className="p-5 pt-0 space-y-5 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                        <div className="grid grid-cols-2 gap-4 mt-4">
                                            <div className="space-y-1">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">IVA</p>
                                                <p className="text-[11px] font-bold text-slate-700 uppercase tracking-tighter">{p.ivacondition || 'S/D'}</p>
                                            </div>
                                            <div className="space-y-1 text-right">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Ciudad</p>
                                                <p className="text-[11px] font-bold text-slate-700 uppercase tracking-tighter">{p.addresscity || 'S/D'}</p>
                                            </div>
                                        </div>

                                        <div className="space-y-1">
                                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Contacto</p>
                                            <div className="flex flex-col gap-1">
                                                <p className="text-[11px] font-bold text-slate-600">{p.email || 'Sin correo'}</p>
                                                <p className="text-[11px] font-bold text-slate-600">{p.phone || p.mobile || 'Sin teléfono'}</p>
                                            </div>
                                        </div>

                                        {/* Actions Footer */}
                                        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                            <button onClick={(e) => { e.stopPropagation(); handlePreview(p); }} className="w-12 h-12 rounded-full bg-slate-50 text-slate-400 flex items-center justify-center shadow-sm">
                                                <Eye size={20} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleOpenModal(p); }} className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm">
                                                <Edit size={20} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleDelete(p.id!); }} className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center shadow-sm">
                                                <Trash2 size={20} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* MOBILE PAGINATION */}
            <div className="md:hidden flex items-center justify-between px-2">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
                    {providers.length} de {pagination.total}
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        disabled={pagination.page === 1}
                        onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                        className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-indigo-600 transition-all disabled:opacity-20"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <span className="text-xs font-bold text-slate-600 px-3">
                        {pagination.page}/{pagination.totalPages}
                    </span>
                    <button 
                        disabled={pagination.page === pagination.totalPages}
                        onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                        className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-indigo-600 transition-all disabled:opacity-20"
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
            </div>

            {/* DESKTOP VIEW: TABLE */}
            <div className="hidden md:block bg-white rounded-2xl shadow-2xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="bg-slate-50/30">
                                <th className="px-5 py-4 text-left text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Identificación / Fiscal</th>
                                <th className="px-4 py-4 text-left text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Clasificación Operativa</th>
                                <th className="px-4 py-4 text-left text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Nodos de Contacto</th>
                                <th className="px-4 py-4 text-left text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Logística & Sede</th>
                                <th className="px-5 py-4 text-right text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">Terminal de Acceso</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {loading ? (
                                Array(8).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse h-16"><td colSpan={5}></td></tr>
                                ))
                            ) : providers.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-24 text-center">
                                        <div className="flex flex-col items-center gap-4 text-slate-300 opacity-20">
                                            <Building2 size={32} />
                                            <p className="font-bold uppercase tracking-[0.3em] text-[10px]">Sin registros de proveedores</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                providers.map(p => (
                            <tr key={p.id} className="hover:bg-slate-50/50 transition-all group">
                                        <td className="px-5 py-4">
                                            <div className="flex items-center gap-4">
                                                <div className="w-12 h-12 rounded-[1.25rem] bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200 shadow-sm transition-transform group-hover:scale-110">
                                                    {p.logo ? (
                                                        <img src={p.logo} alt={p.name} className="w-full h-full object-contain" />
                                                    ) : (
                                                        <Briefcase size={20} className="text-slate-400" />
                                                    )}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-slate-800 tracking-tight group-hover:text-indigo-600 transition-colors">{p.name}</span>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className="text-[10px] font-bold text-slate-300 font-mono tracking-widest">{p.taxid || 'S/CUIT'}</span>
                                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter opacity-60">ID {p.id?.toString().padStart(3, '0')}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex flex-col gap-1.5">
                                                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-600 rounded-lg text-[9px] font-bold uppercase tracking-widest border border-indigo-100 w-fit shadow-sm">
                                                    <LayoutGrid size={10} /> {p.classification || 'GENERAL'}
                                                </span>
                                                <div className="flex items-center gap-1.5 text-[8px] font-bold text-slate-400 uppercase ml-1">
                                                    <ShieldCheck size={10} className="text-emerald-500" /> {p.ivacondition || 'S/D FISCAL'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex flex-col gap-1.5">
                                                <div className="flex items-center gap-2 text-[10px] font-bold text-slate-700">
                                                    <Mail size={12} className="text-slate-300" /> {p.email || '-'}
                                                </div>
                                                <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
                                                    <Phone size={11} className="text-slate-300" /> {p.phone || p.mobile || '-'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-[10px] font-bold text-slate-600 flex items-center gap-1.5">
                                                    <MapPin size={12} className="text-slate-300" /> {p.addresscity || 'UBICACION CENTRAL'}
                                                </span>
                                                <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest ml-4">{p.addressprovince || 'S/D'}</span>
                                            </div>
                                        </td>
                                        <td className="px-5 py-4 text-right">
                                            <div className="flex justify-end gap-2 transition-all duration-300">
                                                <button onClick={() => handlePreview(p)} className="p-2.5 bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 rounded-xl transition-all shadow-sm" title="Vista previa"><Eye size={16} /></button>
                                                <button onClick={() => handleOpenModal(p)} className="p-2.5 bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 rounded-xl transition-all shadow-sm" title="Editar"><Edit size={16} /></button>
                                                <button onClick={() => handleDelete(p.id!)} className="p-2.5 bg-white border border-slate-200 text-slate-500 hover:text-red-500 hover:border-red-200 hover:bg-red-50 rounded-xl transition-all shadow-sm" title="Desactivar"><Trash2 size={16} /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Intelligent Footer */}
                <div className="p-5 bg-slate-50/50 border-t border-slate-100 flex justify-between items-center">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em]">
                        Mostrando {providers.length} de {pagination.total} socios estratégicos
                    </div>
                    <div className="flex items-center gap-3">
                        <button 
                            disabled={pagination.page === 1}
                            onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                            className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20"
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <div className="bg-white border border-slate-200 px-4 py-2.5 rounded-[1.25rem] shadow-inner text-xs font-bold text-slate-700 ring-2 ring-slate-100 ring-offset-2">
                            {pagination.page} / {pagination.totalPages}
                        </div>
                        <button 
                            disabled={pagination.page === pagination.totalPages}
                            onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                            className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20"
                        >
                            <ChevronRight size={20} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Strategic Configuration Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                        {/* Modal Header Modern */}
                        <div className="p-4 md:p-5 border-b border-slate-50 flex justify-between items-center bg-slate-50/20 shrink-0">
                            <div className="flex items-center gap-4 md:gap-6 min-w-0">
                                <div className="w-12 h-12 md:w-16 md:h-16 bg-slate-900 rounded-xl md:rounded-lg flex items-center justify-center text-white shadow-xl shadow-slate-200 shrink-0">
                                    <Truck size={16} className="md:w-8 md:h-8" />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-base md:text-lg font-bold text-slate-800 tracking-tight leading-none truncate">{editingProvider ? 'Auditoría de Perfil' : 'Integración de Socio'}</h2>
                                    <p className="text-[9px] md:text-[10px] text-slate-400 font-bold uppercase tracking-[0.1em] md:tracking-[0.2em] mt-1 md:mt-2 truncate">Descriptor de parámetros comerciales</p>
                                </div>
                            </div>
                            <button onClick={() => setShowModal(false)} className="p-2.5 md:p-4 bg-white hover:bg-slate-50 rounded-xl md:rounded-lg transition-all text-slate-300 hover:text-slate-800 shadow-sm border border-slate-100 shrink-0">
                                <X size={16} className="md:w-7 md:h-7" />
                            </button>
                        </div>

                        {/* High Performance Tabs */}
                        <nav className="bg-slate-50/30 border-b border-slate-100 px-4 md:px-10 flex gap-2 md:gap-10 shrink-0 overflow-x-auto custom-scrollbar">
                            {[
                                { id: 'generales', label: 'Datos Generales', icon: LayoutGrid },
                                { id: 'fiscales', label: 'Fiscal', icon: ShieldCheck },
                                { id: 'contactos', label: 'Contactos', icon: Users },
                                { id: 'cuenta_corriente', label: 'Cta. Cte.', icon: CreditCard }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id as any)}
                                    className={`py-4 md:py-6 flex items-center gap-1.5 md:gap-3 border-b-2 md:border-b-4 transition-all font-bold text-[9px] md:text-[10px] uppercase tracking-widest whitespace-nowrap shrink-0 ${
                                        activeTab === tab.id ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400 hover:text-slate-600'
                                    }`}
                                >
                                    <tab.icon size={14} className="md:w-4 md:h-4" /> <span className="max-[360px]:text-[8px]">{tab.label}</span>
                                </button>
                            ))}
                        </nav>

                        {/* Interactive Form Hub */}
                        <form onSubmit={handleSubmit} className="p-4 md:p-5 space-y-5 md:space-y-5 overflow-y-auto custom-scrollbar flex-1">
                            {activeTab === 'generales' && (
                                <div className="space-y-5 md:space-y-5 animate-in slide-in-from-top-4 duration-500">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
                                        <div className="md:col-span-2 space-y-4 md:space-y-5">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2">Razón Social *</label>
                                                <input required className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 transition-all shadow-inner text-base md:text-lg tracking-tight" value={formData.name} onChange={e => updateField('name', e.target.value)} />
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Clasificación de Segmento</label>
                                                    <select className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 transition-all shadow-inner appearance-none cursor-pointer" value={formData.classification} onChange={e => updateField('classification', e.target.value)}>
                                                        <option value="">SIN CATEGORIZAR</option>
                                                        {clasificaciones.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                                    </select>
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Fecha de Vinculación / Aniv.</label>
                                                    <input type="date" className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 transition-all shadow-inner" value={formData.anniversarydate} onChange={e => updateField('anniversarydate', e.target.value)} />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-center justify-center p-4 md:p-5 bg-slate-100/50 rounded-xl md:rounded-2xl border-2 border-dashed border-slate-200 relative group overflow-hidden transition-all hover:bg-slate-100">
                                            {previewLogo ? (
                                                <div className="relative w-full h-32 md:h-40 flex items-center justify-center">
                                                    <img src={previewLogo} alt="Preview" className="max-h-full max-w-full object-contain drop-shadow-2xl" />
                                                    <button type="button" onClick={() => {setPreviewLogo(null); updateField('logo', '');}} className="absolute top-0 right-0 p-2 md:p-2.5 bg-red-500 text-white rounded-xl md:rounded-xl shadow-xl active:scale-95 transition-all"><X size={14} className="md:w-4 md:h-4"/></button>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col items-center gap-3 md:gap-4">
                                                    <div className="w-16 h-16 md:w-20 md:h-20 bg-white rounded-xl md:rounded-2xl flex items-center justify-center shadow-md text-slate-300 group-hover:text-indigo-500 transition-colors">
                                                        <Upload size={16} className="md:w-8 md:h-8" />
                                                    </div>
                                                    <div className="text-center">
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Logo</span>
                                                        <span className="text-[8px] font-bold text-slate-300 uppercase mt-1">PNG, JPG o SVG</span>
                                                    </div>
                                                    <input type="file" accept="image/*" onChange={handleLogoChange} className="absolute inset-0 opacity-0 cursor-pointer" />
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="space-y-4 md:space-y-5">
                                        <h3 className="font-bold text-indigo-600 uppercase text-[10px] tracking-[0.3em] flex items-center gap-4">
                                            <div className="h-[2px] w-8 md:w-12 bg-indigo-600"></div> DIRECCIÓN
                                        </h3>
                                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 md:gap-4">
                                            <div className="md:col-span-2 space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Calle</label>
                                                <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800" value={formData.addressstreet} onChange={e => updateField('addressstreet', e.target.value)} />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Número</label>
                                                <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800" value={formData.addressnumber} onChange={e => updateField('addressnumber', e.target.value)} />
                                            </div>
                                            <div className="grid grid-cols-2 gap-3 md:gap-4">
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Piso</label>
                                                    <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800" value={formData.addressfloor} onChange={e => updateField('addressfloor', e.target.value)} />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Depto</label>
                                                    <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800" value={formData.addressdept} onChange={e => updateField('addressdept', e.target.value)} />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Ciudad</label>
                                                <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 uppercase" value={formData.addresscity} onChange={e => updateField('addresscity', e.target.value)} />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Provincia</label>
                                                <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 uppercase" value={formData.addressprovince} onChange={e => updateField('addressprovince', e.target.value)} />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Código Postal</label>
                                                <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800" value={formData.addresspostalcode} onChange={e => updateField('addresspostalcode', e.target.value)} />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">País</label>
                                                <input className="w-full p-3 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800" value={formData.addresscountry} onChange={e => updateField('addresscountry', e.target.value)} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'fiscales' && (
                                <div className="space-y-5 md:space-y-5 animate-in slide-in-from-right-4 duration-500">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                                        <div className="space-y-4 md:space-y-5">
                                            <h3 className="font-bold text-indigo-600 uppercase text-[10px] tracking-[0.3em] flex items-center gap-4">
                                                <div className="h-[2px] w-8 md:w-12 bg-indigo-600"></div> DATOS TRIBUTARIOS
                                            </h3>
                                            <div className="space-y-4 md:space-y-4">
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">CUIT / Identificador Fiscal</label>
                                                    <input placeholder="20-00000000-0" className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-lg focus:border-indigo-500 focus:bg-white outline-none font-mono font-bold text-slate-800 tracking-wider shadow-inner" value={formData.taxid} onChange={e => updateField('taxid', e.target.value)} />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Condición IVA</label>
                                                    <select className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-lg focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 transition-all shadow-inner appearance-none cursor-pointer" value={formData.ivacondition} onChange={e => updateField('ivacondition', e.target.value)}>
                                                        <option value="">SELECCIONAR...</option>
                                                        {condicionesIVA.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                                    </select>
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Ingresos Brutos</label>
                                                    <input className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-lg focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 shadow-inner" value={formData.grossincome} onChange={e => updateField('grossincome', e.target.value)} />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-4 md:space-y-5">
                                            <h3 className="font-bold text-indigo-600 uppercase text-[10px] tracking-[0.3em] flex items-center gap-4">
                                                <div className="h-[2px] w-8 md:w-12 bg-indigo-600"></div> CONDICIONES COMERCIALES
                                            </h3>
                                            <div className="space-y-4 md:space-y-4 p-4 md:p-5 bg-indigo-50/50 rounded-xl md:rounded-2xl border border-indigo-100 shadow-sm relative overflow-hidden">
                                                <div className="hidden md:block absolute top-0 right-0 p-10 opacity-5 text-indigo-600">
                                                    <CreditCard size={100} />
                                                </div>
                                                <div className="space-y-2 relative z-10">
                                                    <label className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest ml-1">Condición de Pago</label>
                                                    <select className="w-full p-4 bg-white border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 outline-none font-bold text-slate-800 shadow-sm appearance-none cursor-pointer" value={formData.paymentcondition} onChange={e => updateField('paymentcondition', e.target.value)}>
                                                        <option value="">CONDICIÓN ESTÁNDAR</option>
                                                        {condicionesPago.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                                    </select>
                                                </div>
                                                <div className="space-y-2 relative z-10">
                                                    <label className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest ml-1">Lista de Precios</label>
                                                    <select className="w-full p-4 bg-white border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 outline-none font-bold text-slate-800 shadow-sm appearance-none cursor-pointer" value={formData.pricelist} onChange={e => updateField('pricelist', e.target.value)}>
                                                        <option value="">TARIFARIO POR DEFECTO</option>
                                                        {listasPrecios.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
                                                    </select>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'contactos' && (
                                <div className="space-y-5 md:space-y-5 animate-in slide-in-from-right-4 duration-500">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2"><Phone size={12} className="text-indigo-500" /> Teléfono Fijo</label>
                                            <input className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 font-bold text-slate-800 shadow-inner" value={formData.phone} onChange={e => updateField('phone', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2"><Phone size={12} className="text-indigo-500" /> Móvil</label>
                                            <input className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 font-bold text-slate-800 shadow-inner" value={formData.mobile} onChange={e => updateField('mobile', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2"><Mail size={12} className="text-indigo-500" /> Email</label>
                                            <input type="email" className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 font-bold text-slate-800 shadow-inner" value={formData.email} onChange={e => updateField('email', e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2"><Globe size={12} className="text-indigo-500" /> Sitio Web</label>
                                            <input className="w-full p-3 md:p-4 bg-slate-50 border-2 border-transparent rounded-xl md:rounded-2xl focus:border-indigo-500 font-bold text-slate-800 shadow-inner" value={formData.website} onChange={e => updateField('website', e.target.value)} placeholder="https://" />
                                        </div>
                                    </div>

                                    <div className="p-4 md:p-5 bg-slate-900 rounded-xl md:rounded-2xl text-white shadow-2xl shadow-indigo-100">
                                        <h4 className="text-[10px] md:text-[11px] font-bold uppercase tracking-[0.2em] md:tracking-[0.3em] mb-4 md:mb-5 flex items-center gap-3">
                                            <Users size={14} className="md:w-4 md:h-4 text-indigo-400" /> Contactos Adicionales
                                        </h4>
                                        <div className="flex flex-col md:flex-row gap-3 md:gap-4 mb-4 md:mb-5">
                                            <input placeholder="Nombre" className="w-full p-3 bg-white/10 rounded-xl md:rounded-2xl border border-white/10 text-xs font-bold focus:bg-white/20 focus:border-indigo-500 outline-none" value={nuevoContacto.name} onChange={e => setNuevoContacto({ ...nuevoContacto, name: e.target.value })} />
                                            <input placeholder="Teléfono" className="w-full p-3 bg-white/10 rounded-xl md:rounded-2xl border border-white/10 text-xs font-bold focus:bg-white/20 focus:border-indigo-500 outline-none" value={nuevoContacto.phone} onChange={e => setNuevoContacto({ ...nuevoContacto, phone: e.target.value })} />
                                            <input placeholder="Email" className="w-full p-3 bg-white/10 rounded-xl md:rounded-2xl border border-white/10 text-xs font-bold focus:bg-white/20 focus:border-indigo-500 outline-none" value={nuevoContacto.email} onChange={e => setNuevoContacto({ ...nuevoContacto, email: e.target.value })} />
                                            <input placeholder="Cargo" className="w-full p-3 bg-white/10 rounded-xl md:rounded-2xl border border-white/10 text-xs font-bold focus:bg-white/20 focus:border-indigo-500 outline-none" value={nuevoContacto.notes} onChange={e => setNuevoContacto({ ...nuevoContacto, notes: e.target.value })} />
                                            <button type="button" onClick={() => { if(nuevoContacto.name) { setFormData({...formData, contacts: [...(formData.contacts||[]), nuevoContacto]}); setNuevoContacto({name:'',phone:'',email:'',notes:''}); } }} className="w-full md:w-auto px-4 py-3 bg-indigo-600 text-white font-bold text-xs rounded-xl md:rounded-xl hover:bg-indigo-500 active:scale-95 transition-all flex items-center justify-center md:shrink-0">AGREGAR</button>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
                                            {formData.contacts?.map((c, idx) => (
                                                <div key={idx} className="flex items-center justify-between p-5 bg-white/5 rounded-2xl border border-white/5 hover:bg-white/10 transition-colors">
                                                    <div className="flex gap-3 md:gap-6 items-center overflow-hidden min-w-0">
                                                        <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center text-indigo-400 font-bold text-[10px] shrink-0">{c.name.charAt(0)}</div>
                                                        <div className="flex flex-col min-w-0">
                                                            <span className="text-xs font-bold truncate">{c.name}</span>
                                                            <span className="text-[9px] font-bold text-slate-400 tracking-widest truncate">{c.notes || 'GESTIÓN'}</span>
                                                            <div className="flex flex-col md:hidden text-[10px] text-slate-400 mt-1">
                                                                <span className="truncate">{c.phone}</span>
                                                                <span className="truncate">{c.email}</span>
                                                            </div>
                                                        </div>
                                                        <div className="hidden md:flex flex-col text-[10px] text-slate-400 min-w-0">
                                                            <span className="truncate">{c.phone}</span>
                                                            <span className="truncate">{c.email}</span>
                                                        </div>
                                                    </div>
                                                    <button type="button" onClick={() => setFormData({...formData, contacts: formData.contacts?.filter((_,i)=>i!==idx)})} className="p-2 bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white rounded-xl transition-all shrink-0 ml-2">
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Observaciones Críticas / Auditoría</label>
                                        <textarea className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-2xl focus:border-indigo-500 focus:bg-white font-bold text-slate-800 shadow-inner resize-none min-h-[140px]" placeholder="Registro de historial de cumplimiento, calidad o notas de negociación..." value={formData.observations} onChange={e => updateField('observations', e.target.value)} />
                                    </div>
                                </div>
                            )}

                            {activeTab === 'cuenta_corriente' && (
                                <div className="space-y-6 md:space-y-8 animate-in slide-in-from-right-4 duration-500">
                                    <div className="bg-indigo-50 p-4 md:p-5 rounded-lg md:rounded-xl border border-indigo-100 flex flex-col items-center justify-center text-center">
                                        <span className="text-[10px] font-bold uppercase text-indigo-400 tracking-[0.2em] mb-2">Saldo Total Adeudado</span>
<span className={`text-3xl md:text-5xl font-bold font-mono tracking-tighter ${Number(ccHistory?.saldo) > 0 ? 'text-red-500' : Number(ccHistory?.saldo) < 0 ? 'text-emerald-500' : 'text-slate-500'}`}>
                                            ${Number(ccHistory?.saldo || 0).toLocaleString()}
                                        </span>
                                    </div>
                                    
                                    <div className="bg-white rounded-xl md:rounded-2xl border border-slate-100 overflow-hidden shadow-sm">
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left">
                                                <thead>
                                                    <tr className="bg-slate-50 border-b border-slate-100 text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                                        <th className="px-4 md:px-6 py-4">Fecha</th>
                                                        <th className="px-4 md:px-6 py-4">Concepto</th>
                                                        <th className="px-4 md:px-6 py-4 text-right">Cargo</th>
                                                        <th className="px-4 md:px-6 py-4 text-right">Abono</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-50">
                                                    {ccHistory?.movimientos?.length === 0 ? (
                                                        <tr>
                                                            <td colSpan={4} className="p-8 md:p-12 text-center text-slate-400 font-bold italic text-xs md:text-sm">
                                                                No hay movimientos en la cuenta corriente
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        ccHistory?.movimientos?.map((mov: any, idx: number) => (
                                                            <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                                                <td className="px-4 md:px-6 py-3 md:py-4 text-[10px] md:text-[11px] font-bold text-slate-600 whitespace-nowrap">
                                                                    {new Date(mov.created_at).toLocaleDateString()}
                                                                </td>
                                                                <td className="px-4 md:px-6 py-3 md:py-4 text-[10px] md:text-[11px] font-bold text-slate-700">
                                                                    {mov.concepto}
                                                                </td>
                                                                <td className="px-4 md:px-6 py-3 md:py-4 text-right font-mono font-bold text-red-500 text-[11px] md:text-xs whitespace-nowrap">
                                                                    {mov.tipo === 'CARGO' ? `-$${Number(mov.monto).toLocaleString()}` : '-'}
                                                                </td>
                                                                <td className="px-4 md:px-6 py-3 md:py-4 text-right font-mono font-bold text-emerald-500 text-[11px] md:text-xs whitespace-nowrap">
                                                                    {mov.tipo === 'ABONO' ? `+$${Number(mov.monto).toLocaleString()}` : '-'}
                                                                </td>
                                                            </tr>
                                                        ))
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}
                            
                            {/* Final Save Action Area */}
                            <div className="pt-4 md:pt-5 shrink-0 sticky bottom-0 bg-white/80 backdrop-blur-sm -mx-4 md:-mx-5 px-4 md:px-5 pb-4">
                                <button
                                    onClick={handleSubmit}
                                    disabled={saving}
                                    className="w-full py-4 md:py-5 bg-indigo-600 text-white rounded-xl md:rounded-xl font-bold shadow-2xl shadow-indigo-100 hover:bg-indigo-700 active:scale-[0.98] transition-all text-[11px] md:text-sm tracking-[0.15em] md:tracking-[0.2em] uppercase disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                                >
                                    {saving ? (
                                        <><svg className="animate-spin h-4 w-4 md:h-5 md:w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> GUARDANDO...</>
                                    ) : editingProvider ? 'CONFIRMAR CAMBIOS' : 'CREAR PROVEEDOR'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Premium Preview Visor */}
            {previewProvider && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[500] p-4 sm:p-6" onClick={() => setPreviewProvider(null)}>
                    <div className="bg-white w-full max-w-2xl rounded-xl shadow-2xl flex flex-col h-auto max-h-full" onClick={e => e.stopPropagation()}>
                        
                        {/* Header (shrink-0) */}
                        <div className="p-4 bg-slate-900 text-white shrink-0 rounded-t-xl flex justify-between items-center relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-4 opacity-5 scale-150 rotate-12">
                                <Truck size={80} />
                            </div>
                            <div className="flex items-center gap-4 relative z-10">
                                <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-lg p-2 border-2 border-slate-700 shrink-0">
                                    {previewProvider.logo ? <img src={previewProvider.logo} alt="Logo" className="w-full h-full object-contain" /> : <Building2 size={20} className="text-slate-300" />}
                                </div>
                                <div>
                                    <h2 className="text-lg sm:text-xl font-bold uppercase tracking-tight leading-none mb-1.5">{previewProvider.name}</h2>
                                    <div className="flex items-center gap-2">
                                        <span className="text-indigo-300 text-[9px] font-bold tracking-[0.2em] uppercase">{previewProvider.taxid}</span>
                                        <div className="w-1 h-1 bg-slate-700 rounded-full" />
                                        <span className="text-emerald-400 text-[9px] font-bold uppercase tracking-widest flex items-center gap-1"><CheckCircle2 size={10} /> SOCIO ACTIVO</span>
                                    </div>
                                </div>
                            </div>
                            <button onClick={() => setPreviewProvider(null)} className="w-10 h-10 bg-white/10 text-slate-300 hover:bg-rose-500/20 hover:text-rose-400 rounded-xl flex items-center justify-center transition-all focus:outline-none relative z-10 shrink-0"><X size={20} /></button>
                        </div>

                        {/* Content (flex-1 min-h-0 overflow-y-auto) */}
                        <div className="p-4 overflow-y-auto custom-scrollbar flex-1 min-h-0 space-y-4 bg-slate-50">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Logística Estratégica</span>
                                    <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase">
                                        <MapPin size={14} className="text-indigo-500" /> {previewProvider.addresscity || '-'}
                                    </div>
                                </div>
                                <div className="space-y-1 sm:text-right">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Protocolo Pago</span>
                                    <span className="bg-indigo-600 text-white px-3 py-1.5 rounded-xl text-[9px] font-bold tracking-widest inline-block shadow-lg shadow-indigo-100 uppercase">{previewProvider.paymentcondition || 'AL CONTADO'}</span>
                                </div>
                            </div>
                            
                            <div className="space-y-4">
                                <div className="flex items-start gap-4">
                                    <div className="w-10 h-10 bg-white shadow-sm border border-slate-100 rounded-xl flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors shrink-0"><Mail size={18} /></div>
                                    <div>
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Contacto Digital</span>
                                        <span className="text-slate-800 font-bold text-sm tracking-tight block break-all">{previewProvider.email || 'Sin canal digital asignado'}</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-4">
                                    <div className="w-10 h-10 bg-white shadow-sm border border-slate-100 rounded-xl flex items-center justify-center text-slate-400 shrink-0"><MapPin size={18} /></div>
                                    <div>
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Domicilio de Entrega / Remesas</span>
                                        <span className="text-slate-800 font-bold text-sm block leading-tight">{previewProvider.addressstreet} {previewProvider.addressnumber}</span>
                                        <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-[0.2em] mt-1">{previewProvider.addressprovince}, {previewProvider.addresscountry}</span>
                                    </div>
                                </div>
                            </div>
                            
                            {/* CC History in Preview */}
                            <div className="bg-indigo-50/50 p-4 rounded-lg border border-indigo-100/50">
                                <div className="flex justify-between items-center mb-4">
                                    <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-2">
                                        <CreditCard size={14} className="text-indigo-500" /> Cta. Corriente
                                    </span>
<span className={`text-lg font-bold font-mono ${Number(ccHistory?.saldo) > 0 ? 'text-red-500' : Number(ccHistory?.saldo) < 0 ? 'text-emerald-500' : 'text-slate-500'}`}>
                                        ${Number(ccHistory?.saldo || 0).toLocaleString()}
                                    </span>
                                </div>
                                <div className="space-y-3 max-h-40 overflow-y-auto custom-scrollbar pr-2">
                                    {ccHistory?.movimientos?.length === 0 ? (
                                        <div className="text-[10px] text-center text-slate-400 italic">Sin movimientos registrados</div>
                                    ) : (
                                        ccHistory?.movimientos?.slice(0, 10).map((mov: any, idx: number) => (
                                            <div key={idx} className="flex justify-between items-center bg-white p-3 rounded-xl shadow-sm border border-slate-100">
                                                <div className="flex flex-col truncate pr-2">
                                                    <span className="text-[10px] font-bold text-slate-700 truncate">{mov.concepto}</span>
                                                    <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">{new Date(mov.created_at).toLocaleDateString()}</span>
                                                </div>
                                                <span className={`text-xs font-bold font-mono shrink-0 ${mov.tipo === 'CARGO' ? 'text-red-500' : 'text-emerald-500'}`}>
                                                    {mov.tipo === 'CARGO' ? '-' : '+'}${Number(mov.monto).toLocaleString()}
                                                </span>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            {previewProvider.observations && (
                                <div className="p-4 bg-white rounded-lg border border-slate-200 relative overflow-hidden">
                                     <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-500"></div>
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-2">
                                        <FileText size={12} className="text-indigo-500" /> Notas Internas
                                    </span>
                                    <p className="text-slate-600 text-xs font-bold leading-relaxed italic">"{previewProvider.observations}"</p>
                                </div>
                            )}
                        </div>

                        {/* Footer (shrink-0) */}
                        <div className="p-4 bg-white border-t border-slate-200 shrink-0 rounded-b-xl">
                            <button onClick={() => setPreviewProvider(null)} className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold text-[10px] uppercase tracking-[0.3em] hover:bg-black transition-all shadow-xl shadow-slate-200 active:scale-[0.98]">
                                CERRAR VISOR OPERATIVO
                            </button>
                        </div>

                    </div>
                </div>
            )}
        </div>
    );
};

export default ProviderABM;

