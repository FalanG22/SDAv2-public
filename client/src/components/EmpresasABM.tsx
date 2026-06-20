import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import { GoogleMap, Marker, InfoWindow } from '@react-google-maps/api';
import { useGoogleMapsLoader } from '../hooks/useGoogleMapsLoader';
import { useGoogleMapsGeocoder } from '../hooks/useGoogleMapsGeocoder';
import { AddressAutocomplete } from './AddressAutocomplete';
import { 
    Building2, Plus, Pencil, Trash2, X, Search, 
    ChevronLeft, ChevronRight, Globe, Mail, Phone, 
    MapPin, FileText, CheckCircle2, AlertCircle
} from 'lucide-react';

const mapContainerStyle = { width: '100%', height: '100%' };
const defaultCenter = { lat: -34.6037, lng: -58.3816 };

const createMarkerIcon = (color: string) => {
    return {
        path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,
        fillColor: color,
        fillOpacity: 1,
        strokeColor: 'white',
        strokeWeight: 2,
        scale: 7
    } as any;
};

const isValidLatLng = (lat: any, lng: any): boolean => {
    return lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng)) && 
           Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180;
};

export default function EmpresasABM() {
    const [empresas, setEmpresas] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editingEmpresa, setEditingEmpresa] = useState<any>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({ lat: -34.6037, lng: -58.3816 });
    const [mapReady, setMapReady] = useState(false);
    const mapRef = useRef<google.maps.Map | null>(null);
    const markerRef = useRef<google.maps.Marker | null>(null);
    const [isSearchingMap, setIsSearchingMap] = useState(false);

    const { isLoaded: isMapLoaded, loadError: mapLoadError } = useGoogleMapsLoader();
    const { geocodeAddress, reverseGeocode: reverseGeocodeHook } = useGoogleMapsGeocoder();

    const onMapLoad = useCallback((map: google.maps.Map) => {
        mapRef.current = map;
        setMapReady(true);
    }, []);

    const onMapUnmount = useCallback(() => {
        mapRef.current = null;
        setMapReady(false);
    }, []);
    
    const [formData, setFormData] = useState({
        name: '',
        razon_social: '',
        cuit: '',
        address: '',
        phone: '',
        email: '',
        logo_url: '',
        is_active: true,
        condicion_iva: '',
        iibb: '',
        inicio_actividades: '',
        licence_type: 'fixed',
        licence_price: 0,
        max_users: 1,
        max_devices_per_user: 1,
        is_blocked_by_licence: false,
        city: '',
        state: '',
        zipCode: '',
        houseNumber: '',
        latitud: null as number | null,
        longitud: null as number | null
    });

    // Pagination
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 1
    });

    const fetchEmpresas = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get(`/empresas?page=${pagination.page}&limit=${pagination.limit}&q=${encodeURIComponent(searchTerm)}`);
            setEmpresas(res.data.data);
            setPagination(prev => ({
                ...prev,
                total: res.data.pagination.total,
                totalPages: res.data.pagination.totalPages
            }));
        } catch (err: any) {
            console.error('Error fetching empresas:', err);
            if (err.response?.status === 403) {
                // Should be handled by layout/router but here for safety
            }
        } finally {
            setLoading(false);
        }
    }, [pagination.page, pagination.limit, searchTerm]);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchEmpresas();
        }, 300);
        return () => clearTimeout(timeoutId);
    }, [fetchEmpresas]);

    const handleOpenModal = (empresa?: any) => {
        if (empresa) {
            setEditingEmpresa(empresa);
            setFormData({
                name: empresa.name || '',
                razon_social: empresa.razon_social || '',
                cuit: empresa.cuit || '',
                address: empresa.address || '',
                phone: empresa.phone || '',
                email: empresa.email || '',
                logo_url: empresa.logo_url || '',
                is_active: empresa.is_active !== false,
                condicion_iva: empresa.condicion_iva || '',
                iibb: empresa.iibb || '',
                inicio_actividades: empresa.inicio_actividades ? empresa.inicio_actividades.split('T')[0] : '',
                licence_type: empresa.licence_type || 'fixed',
                licence_price: empresa.licence_price || 0,
                max_users: empresa.max_users || 1,
                max_devices_per_user: empresa.max_devices_per_user || 1,
                is_blocked_by_licence: empresa.is_blocked_by_licence || false,
                city: empresa.city || '',
                state: empresa.state || '',
                zipCode: empresa.zip_code || '',
                houseNumber: empresa.house_number || '',
                latitud: empresa.latitud ? Number(empresa.latitud) : null,
                longitud: empresa.longitud ? Number(empresa.longitud) : null
            });
            if (empresa.latitud && empresa.longitud) setMapCenter({ lat: Number(empresa.latitud), lng: Number(empresa.longitud) });
        } else {
            setEditingEmpresa(null);
            setFormData({
                name: '',
                razon_social: '',
                cuit: '',
                address: '',
                phone: '',
                email: '',
                logo_url: '',
                is_active: true,
                condicion_iva: '',
                iibb: '',
                inicio_actividades: '',
                licence_type: 'fixed',
                licence_price: 0,
                max_users: 1,
                max_devices_per_user: 1,
                is_blocked_by_licence: false,
                city: '', state: '', zipCode: '', houseNumber: '', latitud: null, longitud: null
            });
            setMapCenter({ lat: -34.6037, lng: -58.3816 });
        }
        setShowModal(true);
    };

    // ─── NEW: Address handling with Google Maps ───
    const handleAddressSelected = async (result: any) => {
        setFormData(prev => ({
            ...prev,
            address: result.street || result.formattedAddress?.split(',')[0] || '',
            houseNumber: result.streetNumber || '',
            city: result.city || prev.city,
            state: result.state || prev.state,
            zipCode: result.zipCode || prev.zipCode,
            latitud: result.lat,
            longitud: result.lng
        }));
        if (isFinite(result.lat) && isFinite(result.lng)) {
            setMapCenter({ lat: result.lat, lng: result.lng });
        }
    };

    const handleReverseGeocode = async (lat: number, lng: number) => {
        if (!isFinite(lat) || !isFinite(lng)) return;
        
        const result = await reverseGeocodeHook(lat, lng);
        if (result) {
            setFormData(prev => ({
                ...prev,
                address: result.street || prev.address,
                houseNumber: result.streetNumber || prev.houseNumber,
                city: result.city || prev.city,
                state: result.state || prev.state,
                zipCode: result.zipCode || prev.zipCode,
                latitud: result.lat,
                longitud: result.lng
            }));
            setMapCenter({ lat: result.lat, lng: result.lng });
        } else {
            setFormData(prev => ({ ...prev, latitud: lat, longitud: lng }));
            setMapCenter({ lat, lng });
        }
    };

    const handleGeocode = async () => {
        const address = formData.address?.trim() || '';
        const number = formData.houseNumber?.trim() || '';
        
        if (!address) {
            alert('Por favor ingrese al menos la dirección para buscar.');
            return;
        }
        
        let query = address;
        if (number) query = `${query} ${number}`;
        
        setIsSearchingMap(true);
        try {
            const result = await geocodeAddress(query);
            
            if (result) {
                setFormData(prev => ({ 
                    ...prev, 
                    latitud: result.lat, 
                    longitud: result.lng,
                    address: result.street || prev.address,
                    houseNumber: result.streetNumber || number,
                    city: result.city || prev.city,
                    state: result.state || prev.state,
                    zipCode: result.zipCode || prev.zipCode
                }));
                setMapCenter({ lat: result.lat, lng: result.lng });
            } else {
                alert('No se encontró la dirección. Puede hacer clic en el mapa para marcarla manualmente.');
            }
        } catch (e) {
            alert('Error al buscar la dirección.');
        } finally {
            setIsSearchingMap(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.name || !formData.cuit) {
            alert('El nombre y el CUIT son obligatorios.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                ...formData,
                zip_code: formData.zipCode,
                house_number: formData.houseNumber
            };
            if (editingEmpresa) {
                await api.put(`/empresas/${editingEmpresa.id}`, payload);
            } else {
                await api.post('/empresas', payload);
            }
            setShowModal(false);
            fetchEmpresas();
        } catch (err: any) {
            console.error('Error saving empresa:', err);
            alert(err.response?.data?.error || 'Error al guardar empresa');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm('¿Estás seguro de desactivar esta empresa?')) return;
        try {
            await api.delete(`/empresas/${id}`);
            fetchEmpresas();
        } catch (err: any) {
            console.error('Error deleting empresa:', err);
            alert(err.response?.data?.error || 'Error al eliminar empresa');
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500 max-w-full">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                        <Building2 size={32} className="text-indigo-600" /> Ecosistema de Empresas
                    </h1>
                    <p className="text-slate-400 text-sm font-medium mt-1">Gestión raíz de instancias corporativas y configuraciones multi-tenant</p>
                </div>
                
                <div className="flex items-center gap-3">
                    <div className="relative group w-64">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={18} />
                        <input
                            type="text"
                            placeholder="Buscar empresa/CUIT..."
                            className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                            value={searchTerm}
                            onChange={e => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
                        />
                    </div>
                    <button
                        onClick={() => handleOpenModal()}
                        className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap"
                    >
                        <Plus size={20} /> NUEVA EMPRESA
                    </button>
                </div>
            </header>

            {/* Main Content Area */}
            <div className="bg-white rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="bg-slate-50/50 border-b border-slate-100">
                                <th className="px-8 py-5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">Identidad Visual</th>
                                <th className="px-6 py-5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">Descriptor Corporativo</th>
                                <th className="px-6 py-5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">CUIT / Fiscal</th>
                                <th className="px-6 py-5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest">Contacto Directo</th>
                                <th className="px-6 py-5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">Estatus</th>
                                <th className="px-6 py-5 text-left text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center">Licencia</th>
                                <th className="px-8 py-5 text-right text-[10px] font-bold text-slate-400 uppercase tracking-widest">Terminal</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {loading ? (
                                Array(5).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={7} className="px-8 py-6 h-16 bg-white"></td>
                                    </tr>
                                ))
                            ) : empresas.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-8 py-24 text-center">
                                        <div className="flex flex-col items-center gap-4 text-slate-300">
                                            <Building2 size={48} className="opacity-20" />
                                            <p className="text-sm font-bold uppercase tracking-widest">No se encontraron empresas raíz</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                empresas.map(empresa => (
                                    <tr key={empresa.id} className="hover:bg-slate-50 transition-colors group">
                                        <td className="px-8 py-5">
                                            <div className="flex items-center gap-4">
                                                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center overflow-hidden border border-indigo-100 shadow-sm transition-transform group-hover:scale-110">
                                                    {empresa.logo_url ? (
                                                        <img src={empresa.logo_url} alt={empresa.name} className="w-full h-full object-contain" />
                                                    ) : (
                                                        <Building2 size={24} className="text-indigo-400 opacity-60" />
                                                    )}
                                                </div>
                                                <span className="font-bold text-slate-800 text-sm tracking-tight">{empresa.name}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5">
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-xs font-bold text-slate-600 truncate max-w-[200px]">{empresa.razon_social || '-'}</span>
                                                <span className="text-[10px] font-medium text-slate-400 italic">Desde {empresa.inicio_actividades ? new Date(empresa.inicio_actividades).toLocaleDateString() : 'N/A'}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-xs font-bold text-indigo-600 font-mono tracking-tight bg-indigo-50 px-2 py-0.5 rounded-md w-fit">
                                                    {empresa.cuit || 'S/CUIT'}
                                                </span>
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter opacity-80">{empresa.condicion_iva || 'Sin Condición'}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5">
                                            <div className="flex flex-col gap-1.5 text-slate-500">
                                                {empresa.phone && <div className="flex items-center gap-2 text-[10px] font-bold"><Phone size={12} className="text-slate-300" /> {empresa.phone}</div>}
                                                {empresa.email && <div className="flex items-center gap-2 text-[10px] font-bold"><Mail size={12} className="text-slate-300" /> {empresa.email}</div>}
                                            </div>
                                        </td>
                                        <td className="px-6 py-5 text-center">
                                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest ${empresa.is_active ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                                                {empresa.is_active ? (<><CheckCircle2 size={10} /> ACTIVA</>) : (<><AlertCircle size={10} /> INACTIVA</>)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5 text-center">
                                            <div className="flex flex-col items-center gap-1">
                                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest ${!empresa.is_blocked_by_licence ? 'bg-blue-100 text-blue-600' : 'bg-orange-100 text-orange-600'}`}>
                                                    {!empresa.is_blocked_by_licence ? 'AL DÍA' : 'BLOQUEADA'}
                                                </span>
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter opacity-80">{empresa.max_users} Cupos</span>
                                            </div>
                                        </td>
                                        <td className="px-8 py-5 text-right">
                                            <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={() => handleOpenModal(empresa)}
                                                    className="p-2.5 bg-slate-50 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-xl transition-all shadow-sm border border-slate-100"
                                                >
                                                    <Pencil size={16} />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(empresa.id)}
                                                    className="p-2.5 bg-slate-50 text-slate-400 hover:bg-red-50 hover:text-red-500 rounded-xl transition-all shadow-sm border border-slate-100"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Footer */}
                <div className="p-6 bg-slate-50/30 border-t border-slate-100 flex items-center justify-between">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        Mostrando {empresas.length} de {pagination.total} registros base
                    </div>
                    
                    <div className="flex items-center gap-3">
                        <button 
                            disabled={pagination.page === 1}
                            onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                            className="p-2 bg-white rounded-xl text-slate-400 hover:text-indigo-600 disabled:opacity-30 transition-all border border-slate-100 shadow-sm"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <div className="flex items-center gap-1 px-4 py-1.5 bg-white rounded-xl border border-slate-100 shadow-sm font-bold text-xs text-slate-600">
                            Pág. <span className="text-indigo-600">{pagination.page}</span> / {pagination.totalPages}
                        </div>
                        <button 
                            disabled={pagination.page === pagination.totalPages}
                            onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                            className="p-2 bg-white rounded-xl text-slate-400 hover:text-indigo-600 disabled:opacity-30 transition-all border border-slate-100 shadow-sm"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Modal - Unified Design */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-4xl rounded-[3rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                        <div className="p-10 border-b border-slate-50 flex justify-between items-center bg-slate-50/30 shrink-0">
                            <div>
                                <h2 className="text-3xl font-bold text-slate-800 tracking-tight">{editingEmpresa ? 'Descriptor Empresarial' : 'Configuración de Tenant'}</h2>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Definición de parámetros fiscales y de identidad corporativa</p>
                            </div>
                            <button
                                onClick={() => setShowModal(false)}
                                className="p-4 bg-white hover:bg-slate-50 rounded-[1.5rem] transition-all text-slate-400 hover:text-slate-800 shadow-sm border border-slate-100"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="p-10 space-y-8 overflow-y-auto custom-scrollbar flex-1">
                            {/* Section 1: Basic Info */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block flex items-center gap-2"><Globe size={12} className="text-indigo-500" /> Nombre de Fantasía *</label>
                                    <input required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" />
                                </div>
                                <div className="space-y-2 col-span-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Razón Social Jurídica</label>
                                    <input value={formData.razon_social} onChange={e => setFormData({ ...formData, razon_social: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" />
                                </div>
                            </div>

                            {/* Section 2: Fiscal */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">CUIT Fiscal *</label>
                                    <input required value={formData.cuit} onChange={e => setFormData({ ...formData, cuit: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm font-mono uppercase" placeholder="20-00000000-0" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Condición Frente al IVA</label>
                                    <select value={formData.condicion_iva} onChange={e => setFormData({ ...formData, condicion_iva: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm appearance-none cursor-pointer">
                                        <option value="">Selección...</option>
                                        <option value="Responsable Inscripto">Responsable Inscripto</option>
                                        <option value="Monotributista">Monotributista</option>
                                        <option value="Exento">Exento</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Ingresos Brutos (IIBB)</label>
                                    <input value={formData.iibb} onChange={e => setFormData({ ...formData, iibb: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" placeholder="000-0000-0" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Inicio Actividades</label>
                                    <input type="date" value={formData.inicio_actividades} onChange={e => setFormData({ ...formData, inicio_actividades: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" />
                                </div>
                            </div>

                            {/* Section 3: Localization with Geocoding */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                <div className="space-y-2 col-span-2 md:col-span-2 lg:col-span-4">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block flex items-center gap-2">
                                        <MapPin size={12} className="text-indigo-500" /> Domicilio Fiscal / Comercial (Google Maps)
                                    </label>
                                    <AddressAutocomplete
                                        value={formData.address ? `${formData.address}${formData.houseNumber ? ' ' + formData.houseNumber : ''}` : ''}
                                        onChange={(val) => {
                                            const numMatch = val.match(/\s+(\d+)\s*$/);
                                            if (numMatch) {
                                                setFormData(prev => ({
                                                    ...prev,
                                                    address: val.replace(/\s+\d+\s*$/, '').trim(),
                                                    houseNumber: numMatch[1]
                                                }));
                                            } else {
                                                setFormData(prev => ({ ...prev, address: val }));
                                            }
                                        }}
                                        onAddressSelected={handleAddressSelected}
                                        placeholder="Escriba dirección... ej: Av Corrientes 1234"
                                        includeHouseNumber={true}
                                        onHouseNumberChange={(val) => setFormData(prev => ({ ...prev, houseNumber: val }))}
                                        houseNumberValue={formData.houseNumber}
                                    />
                                    <div className="flex justify-end mt-2">
                                        <button 
                                            type="button" 
                                            onClick={handleGeocode} 
                                            disabled={isSearchingMap || !formData.address} 
                                            className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                        >
                                            {isSearchingMap ? <Search className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
                                            Buscar en Mapa
                                        </button>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Ciudad</label>
                                    <input className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm uppercase" value={formData.city} onChange={e => setFormData({ ...formData, city: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Provincia</label>
                                    <input className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm uppercase" value={formData.state} onChange={e => setFormData({ ...formData, state: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">C.P.</label>
                                    <input className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm uppercase" value={formData.zipCode} onChange={e => setFormData({ ...formData, zipCode: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block flex items-center gap-2"><Phone size={12} className="text-indigo-500" /> Teléfono Central</label>
                                    <input value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" />
                                </div>
                                
                                <div className="space-y-2 col-span-2 md:col-span-2 lg:col-span-4 mt-4">
                                    <div className="flex justify-between items-center px-1">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Punto de Origen (Requerido para Rutas TMS)</label>
                                        <span className="text-[9px] text-indigo-500 font-bold">Haga clic para ubicar</span>
                                    </div>
                                    <div className="h-[250px] w-full rounded-[1.5rem] overflow-hidden border-4 border-slate-100 relative shadow-inner z-0">
                                        {isMapLoaded ? (
                                            <GoogleMap
                                                mapContainerStyle={mapContainerStyle}
                                                center={isValidLatLng(mapCenter.lat, mapCenter.lng) ? mapCenter : defaultCenter}
                                                zoom={15}
                                                onLoad={(map) => {
                                                    onMapLoad(map);
                                                    if (isValidLatLng(formData.latitud, formData.longitud)) {
                                                        setTimeout(() => {
                                                            const bounds = new google.maps.LatLngBounds();
                                                            bounds.extend({ lat: Number(formData.latitud), lng: Number(formData.longitud) });
                                                            map.fitBounds(bounds, { top: 50, right: 50, bottom: 50, left: 50, maxZoom: 16 } as any);
                                                        }, 300);
                                                    }
                                                }}
                                                onUnmount={onMapUnmount}
                                                options={{
                                                    disableDefaultUI: false,
                                                    zoomControl: true,
                                                    mapTypeControl: false,
                                                    streetViewControl: false,
                                                    fullscreenControl: false
                                                }}
                                                onClick={(e) => {
                                                    if (e.latLng) {
                                                        handleReverseGeocode(e.latLng.lat(), e.latLng.lng());
                                                    }
                                                }}
                                            >
                                                {isValidLatLng(formData.latitud, formData.longitud) && (
                                                    <Marker
                                                        position={{ lat: Number(formData.latitud), lng: Number(formData.longitud) }}
                                                        icon={createMarkerIcon('#3b82f6')}
                                                        draggable={true}
                                                        onDragEnd={(e) => {
                                                            if (e.latLng) {
                                                                handleReverseGeocode(e.latLng.lat(), e.latLng.lng());
                                                            }
                                                        }}
                                                    >
                                                        <InfoWindow position={{ lat: Number(formData.latitud), lng: Number(formData.longitud) }}>
                                                            <div>
                                                                <strong>PUNTO DE ORIGEN</strong><br/>
                                                                <small>Lat: {formData.latitud?.toFixed(6)}</small><br/>
                                                                <small>Lng: {formData.longitud?.toFixed(6)}</small>
                                                            </div>
                                                        </InfoWindow>
                                                    </Marker>
                                                )}
                                            </GoogleMap>
                                        ) : (
                                            <div className="h-full flex items-center justify-center bg-slate-50 text-slate-400 text-sm font-medium">
                                                {mapLoadError ? 'Error cargando mapa' : 'Cargando mapa...'}
                                            </div>
                                        )}
                                    </div>
                                    <div className="mt-1 text-center text-[11px] font-mono text-slate-400 bg-slate-50 py-1.5 rounded-lg border border-slate-100">
                                        {formData.latitud && formData.longitud ? `Lat: ${formData.latitud.toFixed(6)} | Lng: ${formData.longitud.toFixed(6)}` : 'COORDENADAS NO ESTABLECIDAS'}
                                    </div>
                                </div>

                                <div className="space-y-2 col-span-2 lg:col-span-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block flex items-center gap-2"><Mail size={12} className="text-indigo-500" /> Email de contacto</label>
                                    <input type="email" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" />
                                </div>
                                <div className="space-y-2 col-span-2 lg:col-span-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block flex items-center gap-2"><FileText size={12} className="text-indigo-500" /> URL de Logotipo Corporativo</label>
                                    <input value={formData.logo_url} onChange={e => setFormData({ ...formData, logo_url: e.target.value })} className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" placeholder="https://miempresa.com/logo.png" />
                                </div>
                            </div>

                            {/* Section 4: Licenciamiento (Seats & Devices) */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pt-4 border-t border-slate-100">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block text-indigo-600">Cupos / Licencias Totales</label>
                                    <input type="number" required min="1" value={formData.max_users} onChange={e => setFormData({ ...formData, max_users: parseInt(e.target.value) || 1 })} className="w-full p-3.5 bg-indigo-50/50 border border-indigo-100/80 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" placeholder="1" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block text-indigo-600">Disp. max. por usuario</label>
                                    <input type="number" required min="1" value={formData.max_devices_per_user} onChange={e => setFormData({ ...formData, max_devices_per_user: parseInt(e.target.value) || 1 })} className="w-full p-3.5 bg-indigo-50/50 border border-indigo-100/80 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" placeholder="1" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block text-indigo-600">Tipo de Licencia</label>
                                    <select value={formData.licence_type} onChange={e => setFormData({ ...formData, licence_type: e.target.value })} className="w-full p-3.5 bg-indigo-50/50 border border-indigo-100/80 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm appearance-none cursor-pointer">
                                        <option value="fixed">Fija / Anual</option>
                                        <option value="per_user">Por Usuario / Mensual</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block text-indigo-600">Valor Licencia ($)</label>
                                    <input type="number" value={formData.licence_price} onChange={e => setFormData({ ...formData, licence_price: parseFloat(e.target.value) || 0 })} className="w-full p-3.5 bg-indigo-50/50 border border-indigo-100/80 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" placeholder="0" />
                                </div>
                            </div>

                            {/* Section 5: Settings */}
                            <div className="flex flex-col md:flex-row items-center gap-6 p-6 bg-slate-50 rounded-3xl border border-slate-100">
                                <div className="flex items-center gap-4 cursor-pointer flex-1" onClick={() => setFormData({ ...formData, is_active: !formData.is_active })}>
                                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all shadow-sm ${formData.is_active ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
                                        {formData.is_active ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold uppercase text-slate-800 leading-none mb-1">Estatus del Tenant</p>
                                        <p className={`text-[10px] font-bold ${formData.is_active ? 'text-emerald-600' : 'text-red-500'}`}>{formData.is_active ? 'Operación Plena y Accesos Habilitados' : 'Bloqueo Preventivo / Suspensión de Servicio'}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4 cursor-pointer flex-1 border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-6" onClick={() => setFormData({ ...formData, is_blocked_by_licence: !formData.is_blocked_by_licence })}>
                                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all shadow-sm ${!formData.is_blocked_by_licence ? 'bg-emerald-600 text-white' : 'bg-orange-600 text-white'}`}>
                                        {!formData.is_blocked_by_licence ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold uppercase text-slate-800 leading-none mb-1">Estado de Pagos</p>
                                        <p className={`text-[10px] font-bold ${!formData.is_blocked_by_licence ? 'text-emerald-600' : 'text-orange-500'}`}>{!formData.is_blocked_by_licence ? 'Al día / Licencia Activa' : 'Bloqueado por Falta de Pago'}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-6 shrink-0 sticky bottom-0 bg-white/80 backdrop-blur-sm -mx-10 px-10 pb-4">
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="w-full py-5 bg-indigo-600 text-white rounded-[2rem] font-bold shadow-2xl shadow-indigo-100 hover:bg-indigo-700 active:scale-[0.98] transition-all text-sm tracking-[0.2em] uppercase disabled:opacity-50"
                                >
                                    {saving ? 'Procesando Configuración...' : (editingEmpresa ? 'Certificar Actualización' : 'Inyectar Nueva Instancia')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

