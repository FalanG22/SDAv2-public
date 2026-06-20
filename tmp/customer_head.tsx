import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { 
    User, Mail, Phone, MapPin, FileText, Trash2, Edit, 
    Plus, X, Search, Eye, ChevronLeft, ChevronRight, Filter, 
    Download, Building2, ShieldCheck, CreditCard, ExternalLink,
    CheckCircle2, Info, Users
} from 'lucide-react';

const CustomerABM = () => {
    const [customers, setCustomers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState<any>(null);
    const [previewCustomer, setPreviewCustomer] = useState<any>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
    
    // Pagination State
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1
    });

    // Form state
    const [formData, setFormData] = useState({
        taxId: '',
        name: '',
        legalName: '',
        email: '',
        phone: '',
        address: '',
        ivacondition: 'Consumidor Final',
        city: '',
        state: '',
        zipCode: '',
        notes: ''
    });

    const fetchCustomers = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get(`/customers?page=${pagination.page}&limit=${pagination.limit}&q=${encodeURIComponent(searchTerm)}`);
            setCustomers(res.data.data);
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

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchCustomers();
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [fetchCustomers]);

    const handleOpenModal = (customer: any = null) => {
        if (customer) {
            setEditingCustomer(customer);
            setFormData({
                taxId: customer.taxid || '',
                name: customer.name || '',
                legalName: customer.legalname || '',
                email: customer.email || '',
                phone: customer.phone || '',
                address: customer.address || '',
                ivacondition: customer.ivacondition || 'Consumidor Final',
                city: customer.city || '',
                state: customer.state || '',
                zipCode: customer.zip_code || '',
                notes: customer.notes || ''
            });
        } else {
            setEditingCustomer(null);
            setFormData({
                taxId: '',
                name: '',
                legalName: '',
                email: '',
                phone: '',
                address: '',
                ivacondition: 'Consumidor Final',
                city: '',
                state: '',
                zipCode: '',
                notes: ''
            });
        }
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                name: formData.name,
                taxid: formData.taxId || null,
                email: formData.email || null,
                phone: formData.phone || null,
                address: formData.address || null,
                legalname: formData.legalName || null,
                ivacondition: formData.ivacondition || 'Consumidor Final',
                city: formData.city || null,
                state: formData.state || null,
                zip_code: formData.zipCode || null,
                notes: formData.notes || null
            };
            if (editingCustomer) {
                await api.put(`/customers/${editingCustomer.id}`, payload);
            } else {
                await api.post('/customers', payload);
            }
            fetchCustomers();
            setShowModal(false);
        } catch (err: any) {
            console.error(err);
            alert(err.response?.data?.error || 'Error al guardar cliente');
        }
    };

    const handleDelete = async (id: number) => {
        if (window.confirm('Â¿Seguro desea eliminar este cliente?')) {
            try {
                await api.delete(`/customers/${id}`);
                fetchCustomers();
            } catch (err) {
                alert('Error al eliminar');
            }
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500 max-w-full">
            {/* Strategy Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-center gap-5">
                    <div className="w-16 h-16 bg-slate-900 rounded-[2rem] flex items-center justify-center text-white shadow-2xl shadow-slate-200 ring-4 ring-slate-50">
                        <Users size={32} />
                    </div>
                    <div>
                        <h1 className="text-3xl font-black text-slate-800 tracking-tight">Cartera de Clientes</h1>
                        <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em] mt-1 whitespace-nowrap">AdministraciÃ³n estratÃ©gica y perfiles financieros globales</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative group w-72">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={18} />
                        <input
                            type="text"
                            className="w-full pl-12 pr-4 py-4 bg-white border border-slate-200 rounded-[1.5rem] text-[11px] font-black shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all uppercase tracking-tight"
                            placeholder="Buscar por DNI/CUIT, Nombre, Email..."
                            value={searchTerm}
                            onChange={(e) => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
                        />
                    </div>
                    <button
                        onClick={() => handleOpenModal()}
                        className="flex items-center gap-2 bg-indigo-600 text-white px-8 py-4 rounded-[1.5rem] font-black text-xs uppercase tracking-[0.1em] shadow-xl shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap"
                    >
                        <Plus size={20} /> ALTA CLIENTE
                    </button>
                    <button className="w-14 h-14 flex items-center justify-center bg-white border border-slate-200 text-slate-400 rounded-[1.5rem] hover:text-indigo-600 hover:border-indigo-100 transition-all shadow-sm">
                        <Download size={20} />
                    </button>
                </div>
            </header>

            {/* MOBILE VIEW: CUSTOMER CARDS */}
            <div className="md:hidden space-y-4">
                {customers.map(c => {
                    const isExpanded = expandedCardId === c.id;
                    return (
                        <div key={c.id} className="bg-white rounded-[2rem] border shadow-sm overflow-hidden transition-all duration-300" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                            <div 
                                onClick={() => setExpandedCardId(isExpanded ? null : c.id)}
                                className="p-5 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                            >
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center font-black text-indigo-600 shadow-sm border border-indigo-100/50">
                                        {c.name.charAt(0)}
                                    </div>
                                    <div className="flex flex-col min-w-0 flex-1">
                                        <span className="font-black text-[13px] uppercase tracking-tighter truncate" style={{ color: 'var(--text-primary)' }}>
                                            {c.name}
                                        </span>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[10px] font-bold text-slate-400 font-mono tracking-tighter truncate">{c.taxid || 'S/D FISCAL'}</span>
                                            <span className="text-[8px] bg-slate-100 text-slate-500 font-black px-1.5 py-0.5 rounded-full uppercase shrink-0">ID #{c.id}</span>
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
                                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">CondiciÃ³n IVA</p>
                                                <p className="text-[11px] font-bold text-slate-700 uppercase tracking-tighter">{c.ivacondition || 'S/D'}</p>
                                            </div>
                                            <div className="space-y-1 text-right">
                                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">UbicaciÃ³n</p>
                                                <p className="text-[11px] font-bold text-slate-700 uppercase tracking-tighter">{c.city || 'S/D'}</p>
                                            </div>
                                        </div>

                                        <div className="space-y-1">
                                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Contacto</p>
                                            <div className="flex flex-col gap-1">
                                                <p className="text-[11px] font-bold text-slate-600">{c.email || 'Sin correo'}</p>
                                                <p className="text-[11px] font-bold text-slate-600">{c.phone || 'Sin telÃ©fono'}</p>
                                            </div>
                                        </div>

                                        {/* Actions Footer */}
                                        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                            <button onClick={(e) => { e.stopPropagation(); setPreviewCustomer(c); }} className="w-12 h-12 rounded-full bg-slate-50 text-slate-400 flex items-center justify-center shadow-sm">
                                                <Eye size={20} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleOpenModal(c); }} className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm">
                                                <Edit size={20} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleDelete(c.id); }} className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center shadow-sm">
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

            {/* DESKTOP VIEW: TABLE */}
            <div className="hidden md:block bg-white rounded-[3rem] shadow-2xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar">
