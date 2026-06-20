import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleMap, Marker } from '@react-google-maps/api';
import { useGoogleMapsLoader } from '../hooks/useGoogleMapsLoader';
import { useGoogleMapsGeocoder } from '../hooks/useGoogleMapsGeocoder';
import { AddressAutocomplete } from './AddressAutocomplete';
import GoogleMapsComponent from './GoogleMapsComponent';
import { api } from '../services/api';
import { 
    User, Mail, Phone, MapPin, FileText, Trash2, Edit, 
    Plus, X, Search, Eye, ChevronLeft, ChevronRight, Filter, 
    Download, Building2, ShieldCheck, CreditCard, ExternalLink,
    CheckCircle2, Info, Users
} from 'lucide-react';

const mapContainerStyle = { width: '100%', height: '100%' };
const defaultCenter = { lat: -34.6037, lng: -58.3816 };
const defaultOptions = {
    disableDefaultUI: false,
    zoomControl: true,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: true
};

const isValidLatLng = (obj: any): obj is {lat: number, lng: number} => {
    return obj && 
           typeof obj.lat === 'number' && 
           typeof obj.lng === 'number' && 
           isFinite(obj.lat) && 
           isFinite(obj.lng) &&
           obj.lat !== 0 && 
           obj.lng !== 0;
};

const hasValidCoords = (lat: number | null, lng: number | null): boolean => {
    return lat !== null && lng !== null && isFinite(lat) && isFinite(lng) && lat !== 0 && lng !== 0;
};

const CustomerABM = () => {
    const [customers, setCustomers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState<any>(null);
    const [previewCustomer, setPreviewCustomer] = useState<any>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
    const [ccHistory, setCcHistory] = useState<any>({ saldo: 0, movimientos: [] });
    const [cajas, setCajas] = useState<any[]>([]);
    const [showPaymentModal, setShowPaymentModal] = useState<{show: boolean, customer: any}>({show: false, customer: null});
    const [paymentForm, setPaymentForm] = useState({ cajaId: '', amount: '', paymentMethod: 'EFECTIVO', notes: '' });
    const [mapCenter, setMapCenter] = useState<{lat: number, lng: number}>(defaultCenter);
    const [mapZoom, setMapZoom] = useState(15);
    const [isSearchingMap, setIsSearchingMap] = useState(false);
    const [mapReady, setMapReady] = useState(false);
    const mapRef = React.useRef<google.maps.Map | null>(null);
    const markerRef = React.useRef<any>(null);

    const { isLoaded: isMapLoaded, loadError: mapLoadError } = useGoogleMapsLoader();
    const { geocodeAddress, reverseGeocode: reverseGeocodeHook, getPlaceDetails } = useGoogleMapsGeocoder();

    const navigate = useNavigate();

    // Form state - MUST be before any functions referencing it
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
        houseNumber: '',
        customerType: 'minorista',
        salespersonId: '',
        creditLimit: 0,
        observations: '',
        notes: '',
        priceListId: '',
        latitud: null as number | null,
        longitud: null as number | null,
        priceListMode: 'general' as 'general' | 'specific',
        specificPriceListId: ''
    });

    const onCustomerMapLoad = useCallback((map: google.maps.Map) => {
        mapRef.current = map;
        setMapReady(true);
        setTimeout(() => {
            if (hasValidCoords(formData.latitud, formData.longitud)) {
                map.panTo({ lat: formData.latitud!, lng: formData.longitud! });
                map.setZoom(15);
            } else if (isValidLatLng(mapCenter)) {
                map.panTo(mapCenter);
                map.setZoom(15);
            } else {
                map.setCenter(defaultCenter);
            }
        }, 300);
    }, [mapCenter, formData.latitud, formData.longitud]);

    const handleCustomerMapClick = useCallback((e: any) => {
        if (e.latLng) {
            handleReverseGeocode(e.latLng.lat(), e.latLng.lng());
        }
    }, []);

    const handleCustomerMarkerDragEnd = useCallback(() => {
        if (markerRef.current) {
            const pos = markerRef.current.getPosition();
            if (pos) {
                handleReverseGeocode(pos.lat(), pos.lng());
            }
        }
    }, [markerRef]);

    useEffect(() => {
        if (mapReady && mapRef.current && isValidLatLng(mapCenter)) {
            mapRef.current.panTo(mapCenter);
        }
    }, [mapCenter, mapReady]);

    // Sync map center when formData coordinates change (e.g., when opening existing customer)
    useEffect(() => {
        if (hasValidCoords(formData.latitud, formData.longitud)) {
            setMapCenter({ lat: formData.latitud!, lng: formData.longitud! });
            setMapZoom(15);
        }
    }, [formData.latitud, formData.longitud]);

    // Fetch cajas for payment modal
    useEffect(() => {
        const fetchCajas = async () => {
            try {
                const res = await api.get('/movimientos/cajas');
                setCajas(res.data);
                if (res.data.length > 0) setPaymentForm(prev => ({ ...prev, cajaId: String(res.data[0].id) }));
            } catch (e) {}
        };
        fetchCajas();
    }, []);

    // Pagination State
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 1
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

    const handlePreview = async (customer: any) => {
        try {
            setPreviewCustomer(customer);
            const ccRes = await api.get(`/customers/${customer.id}/cuenta-corriente`);
            setCcHistory(ccRes.data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleOpenModal = (customer: any = null) => {
        if (customer) {
            setEditingCustomer(customer);
            const lat = customer.latitud ? Number(customer.latitud) : null;
            const lng = customer.longitud ? Number(customer.longitud) : null;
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
                notes: customer.notes || '',
                houseNumber: customer.house_number || '',
                latitud: lat,
                longitud: lng,
                customerType: customer.customer_type || 'minorista',
                salespersonId: customer.salesperson_id || '',
                creditLimit: customer.credit_limit || 0,
                observations: customer.observations || '',
                priceListId: customer.price_list_id || '',
                priceListMode: customer.price_list_mode || 'general',
                specificPriceListId: customer.specific_price_list_id || ''
            });
            if (hasValidCoords(lat, lng)) {
                setMapCenter({ lat: lat!, lng: lng! });
                setMapZoom(15);
            } else {
                setMapCenter(defaultCenter);
                setMapZoom(15);
            }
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
                notes: '',
                houseNumber: '',
                latitud: null,
                longitud: null,
                customerType: 'minorista',
                salespersonId: '',
                creditLimit: 0,
                observations: '',
                priceListId: '',
                priceListMode: 'general',
                specificPriceListId: ''
            });
            setMapCenter(defaultCenter);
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

    const handleReverseGeocode = async (lat: number, lon: number) => {
        if (!isFinite(lat) || !isFinite(lon)) return;
        
        const result = await reverseGeocodeHook(lat, lon);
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
            setFormData(prev => ({ ...prev, latitud: lat, longitud: lon }));
            setMapCenter({ lat, lng: lon });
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
                notes: formData.notes || null,
                house_number: formData.houseNumber || null,
                latitud: formData.latitud,
                longitud: formData.longitud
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
        if (window.confirm('¿Seguro desea eliminar este cliente?')) {
            try {
                await api.delete(`/customers/${id}`);
                fetchCustomers();
            } catch (err) {
                alert('Error al eliminar');
            }
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 max-w-full">
            {/* Strategy Header */}
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
                        <div className="w-11 h-11 bg-indigo-100 rounded-2xl flex items-center justify-center text-indigo-600 shadow-inner">
                            <Users size={22} />
                        </div>
                        Cartera de Clientes
                    </h1>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1.5 ml-[3.25rem]">Administración y perfiles financieros de clientes</p>
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative group w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={14} />
                        <input
                            type="text"
                            className="w-full pl-9 pr-3 py-2.5 bg-white border-2 border-slate-100 rounded-xl text-xs font-bold text-slate-700 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:bg-white transition-all shadow-inner"
                            placeholder="Buscar por DNI/CUIT, Nombre, Email..."
                            value={searchTerm}
                            onChange={(e) => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}
                        />
                    </div>
                    <button
                        onClick={() => handleOpenModal()}
                        className="flex items-center gap-1.5 bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-indigo-200/40 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap"
                    >
                        <Plus size={16} /> ALTA CLIENTE
                    </button>
                    <button className="w-10 h-10 flex items-center justify-center bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-200 rounded-xl transition-all shadow-sm">
                        <Download size={15} />
                    </button>
                </div>
            </header>

            {/* MOBILE VIEW: CUSTOMER CARDS */}
            <div className="md:hidden space-y-3">
                {customers.map(c => {
                    const isExpanded = expandedCardId === c.id;
                    return (
                        <div key={c.id} className="bg-white rounded-xl border shadow-sm overflow-hidden transition-all duration-300" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-color)' }}>
                            <div 
                                onClick={() => setExpandedCardId(isExpanded ? null : c.id)}
                                className="p-4 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center font-bold text-indigo-600 shadow-sm border border-indigo-100/50">
                                        {c.name.charAt(0)}
                                    </div>
                                    <div className="flex flex-col min-w-0 flex-1">
                                        <span className="font-bold text-xs uppercase tracking-tighter truncate" style={{ color: 'var(--text-primary)' }}>
                                            {c.name}
                                        </span>
                                        <div className="flex items-center gap-1.5 mt-0.5">
                                            <span className="text-[9px] font-bold text-slate-400 font-mono tracking-tighter truncate">{c.taxid || 'S/D FISCAL'}</span>
                                            <span className="text-[7px] bg-slate-100 text-slate-500 font-bold px-1 py-0.5 rounded-full uppercase shrink-0">#{c.id}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className={`transition-transform duration-300 shrink-0 ${isExpanded ? 'rotate-180' : ''}`}>
                                    <ChevronRight size={14} className="text-slate-300" />
                                </div>
                            </div>

                            <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                                <div className="overflow-hidden">
                                    <div className="p-4 pt-0 space-y-4 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                        <div className="grid grid-cols-2 gap-3 mt-3">
                                            <div className="space-y-0.5">
                                                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Condición IVA</p>
                                                <p className="text-[10px] font-bold text-slate-700 uppercase tracking-tighter">{c.ivacondition || 'S/D'}</p>
                                            </div>
                                            <div className="space-y-0.5 text-right">
                                                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Cuenta Corriente</p>
                                                {Number(c.saldo_adeudado) > 0 ? (
                                                    <div className="flex flex-col items-end gap-0.5">
                                                        <span className="text-[10px] font-bold text-rose-500 font-mono tracking-tight">${Number(c.saldo_adeudado).toLocaleString()}</span>
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); navigate(`/cobranzas?cliente=${c.id}`); }}
                                                            className="text-[7px] font-bold uppercase tracking-widest bg-emerald-500 text-white px-1.5 py-0.5 rounded hover:bg-emerald-600 active:scale-95 transition-all w-fit"
                                                        >
                                                            COBRAR
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-widest">
                                                        AL DÍA
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-0.5">
                                                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Contacto</p>
                                                <div className="flex flex-col gap-0.5">
                                                    <p className="text-[10px] font-bold text-slate-600">{c.email || 'Sin correo'}</p>
                                                    <p className="text-[10px] font-bold text-slate-600">{c.phone || 'Sin teléfono'}</p>
                                                </div>
                                            </div>
                                            <div className="space-y-0.5 text-right">
                                                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Ubicación</p>
                                                <p className="text-[10px] font-bold text-slate-700 uppercase tracking-tighter">{c.city || 'S/D'}</p>
                                            </div>
                                        </div>

                                        {/* Actions Footer */}
                                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-50" style={{ borderColor: 'var(--border-color)' }}>
                                            <button onClick={(e) => { e.stopPropagation(); handlePreview(c); }} className="w-9 h-9 rounded-lg bg-slate-50 text-slate-400 flex items-center justify-center shadow-sm">
                                                <Eye size={16} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleOpenModal(c); }} className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm">
                                                <Edit size={16} />
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); handleDelete(c.id); }} className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shadow-sm">
                                                <Trash2 size={16} />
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
            <div className="hidden md:block bg-white rounded-2xl shadow border border-slate-100 overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="bg-slate-50/30 border-b border-slate-50">
                                <th className="px-4 py-3 text-left text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em]">Entidad / Perfil Fiscal</th>
                                <th className="px-3 py-3 text-left text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em]">Estatus de Cuenta</th>
                                <th className="px-3 py-3 text-left text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em]">Cuenta Corriente</th>
                                <th className="px-3 py-3 text-left text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em]">Nodos de Comunicación</th>
                                <th className="px-3 py-3 text-left text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em]">Ubicación Registrada</th>
                                <th className="px-4 py-3 text-right text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em]">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {loading ? (
                                Array(8).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse h-12"><td colSpan={5}></td></tr>
                                ))
                            ) : customers.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-12 text-center">
                                        <div className="flex flex-col items-center gap-3 text-slate-300 opacity-20">
                                            <Building2 size={32} />
                                            <p className="font-bold uppercase tracking-[0.3em] text-[9px]">Sin registros de clientes</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                customers.map(c => (
                                    <tr key={c.id} className="hover:bg-slate-50/50 transition-all group">
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold text-xs shadow-sm border border-indigo-100/50 group-hover:scale-110 transition-transform">
                                                    {c.name.charAt(0)}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-xs font-bold text-slate-800 leading-none group-hover:text-indigo-600 transition-colors uppercase">{c.name}</span>
                                                    <div className="flex items-center gap-1.5 mt-1">
                                                        <span className="text-[9px] font-bold text-slate-400 font-mono tracking-widest">{c.taxid || 'S/D FISCAL'}</span>
                                                        <span className="text-[7px] font-bold text-slate-300 uppercase tracking-tighter bg-slate-50 px-1 py-0.5 rounded border border-slate-100">#{c.id?.toString().padStart(4, '0')}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="flex flex-col gap-1 w-fit">
                                                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest border shadow-sm ${
                                                    c.ivacondition === 'Responsable Inscripto' ? 'bg-indigo-50 text-indigo-600 border-indigo-100' :
                                                    c.ivacondition === 'Monotributo' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' :
                                                    'bg-slate-50 text-slate-500 border-slate-200'
                                                }`}>
                                                    <ShieldCheck size={8} /> {c.ivacondition || 'CONSUMIDOR FINAL'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="flex flex-col gap-1">
                                                {Number(c.saldo_adeudado) > 0 ? (
                                                    <>
                                                        <span className="text-[11px] font-bold text-rose-500 font-mono tracking-tight">${Number(c.saldo_adeudado).toLocaleString()}</span>
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); navigate(`/cobranzas?cliente=${c.id}`); }}
                                                            className="text-[8px] font-bold uppercase tracking-widest bg-emerald-500 text-white px-1.5 py-0.5 rounded hover:bg-emerald-600 active:scale-95 transition-all w-fit flex items-center gap-0.5"
                                                        >
                                                            <CreditCard size={8} /> COBRAR
                                                        </button>
                                                    </>
                                                ) : (
                                                    <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-widest flex items-center gap-1">
                                                        <CheckCircle2 size={10} /> AL DÍA
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-3 py-3">
                                            <div className="flex flex-col gap-1">
                                                <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-700">
                                                    <Mail size={10} className="text-slate-300" /> {c.email || '-'}
                                                </div>
                                                <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-tighter">
                                                    <Phone size={9} className="text-slate-300" /> {c.phone || '-'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 font-medium">
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-[10px] font-bold text-slate-600 flex items-center gap-1.5 uppercase tracking-tight">
                                                    <MapPin size={10} className="text-slate-300" /> {c.city || 'NO ESPECIFICADO'}
                                                </span>
                                                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest ml-5 opacity-60">{c.state || '-'}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex justify-end gap-1.5 opacity-0 group-hover:opacity-100 transition-all duration-300 scale-95 group-hover:scale-100">
                                                <button onClick={() => handlePreview(c)} className="p-1.5 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-100 rounded-lg transition-all shadow-sm"><Eye size={14} /></button>
                                                <button onClick={() => handleOpenModal(c)} className="p-1.5 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-100 rounded-lg transition-all shadow-sm"><Edit size={14} /></button>
                                                <button onClick={() => handleDelete(c.id)} className="p-1.5 bg-white border border-slate-100 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all shadow-sm"><Trash2 size={14} /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Footer */}
                <div className="p-4 bg-slate-50/50 border-t border-slate-100 flex justify-between items-center">
                    <div className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em]">
                        Registros {customers.length} de {pagination.total} clientes activos
                    </div>
                    <div className="flex items-center gap-2">
                        <button 
                            disabled={pagination.page === 1}
                            onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                            className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20"
                        >
                            <ChevronLeft size={16} />
                        </button>
                        <div className="bg-white border border-slate-200 px-4 py-1.5 rounded-lg shadow-inner text-[10px] font-bold text-slate-700 ring-1 ring-slate-100">
                            {pagination.page} / {pagination.totalPages}
                        </div>
                        <button 
                            disabled={pagination.page === pagination.totalPages}
                            onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                            className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Strategic Registration Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="relative bg-white w-full max-w-4xl rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh] overflow-visible">
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[90vh]">
                        {/* Modal Header */}
                        <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                    <User size={22} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-slate-800 tracking-tight">{editingCustomer ? 'Perfil de Cliente' : 'Nuevo Cliente'}</h2>
                                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Parámetros comerciales y capacidad operativa</p>
                                </div>
                            </div>
                            <button onClick={() => setShowModal(false)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto custom-scrollbar flex-1">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-5 animate-in slide-in-from-left-4 duration-500">
                                    <h3 className="font-bold text-indigo-600 uppercase text-[9px] tracking-[0.2em] flex items-center gap-2">
                                        <div className="h-[2px] w-8 bg-indigo-600"></div> IDENTIDAD CORE
                                    </h3>
                                    <div className="space-y-4">
                                        <div className="space-y-1.5">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block flex items-center gap-2">Razón Social / Denominación *</label>
                                            <input required className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm uppercase" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">Nombre Comercial de Fantasía</label>
                                            <input className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" value={formData.legalName} onChange={e => setFormData({ ...formData, legalName: e.target.value })} />
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">DNI / CUIT / CUIL</label>
                                                <input className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm font-mono tracking-widest" value={formData.taxId} onChange={e => setFormData({ ...formData, taxId: e.target.value })} placeholder="XX-XXXXXXXX-X" />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">Condición Fiscal</label>
                                                <select className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm appearance-none cursor-pointer" value={formData.ivacondition} onChange={e => setFormData({ ...formData, ivacondition: (e.target.value) })}>
                                                    <option>Responsable Inscripto</option>
                                                    <option>Monotributo</option>
                                                    <option>Exento</option>
                                                    <option>Consumidor Final</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">Canal de Ventas Email</label>
                                                <input type="email" className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">Teléfono Contacto</label>
                                                <input className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm" value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-5 animate-in slide-in-from-right-4 duration-500">
                                    <h3 className="font-bold text-indigo-600 uppercase text-[9px] tracking-[0.2em] flex items-center gap-2">
                                        <div className="h-[2px] w-8 bg-indigo-600"></div> NODOS DE ENTREGA
                                    </h3>
                                    <div className="space-y-4">
                                        {/* Address Autocomplete with Google Maps */}
                                        <div className="space-y-1.5">
                                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">
                                                Dirección (Autocompletado Google Maps)
                                            </label>
                                            <AddressAutocomplete
                                                value={formData.address ? `${formData.address}${formData.houseNumber ? ' ' + formData.houseNumber : ''}` : ''}
                                                onChange={(val) => {
                                                    // Extract house number if present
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
                                        </div>

                                        {/* Manual geocode button */}
                                        <div className="flex justify-end">
                                            <button
                                                type="button"
                                                onClick={handleGeocode}
                                                disabled={isSearchingMap || !formData.address}
                                                className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                            >
                                                {isSearchingMap ? (
                                                    <Search className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <MapPin className="w-4 h-4" />
                                                )}
                                                Buscar en Mapa
                                            </button>
                                        </div>

                                        {/* City, State, Zip */}
                                        <div className="grid grid-cols-3 gap-3">
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">Ciudad</label>
                                                <input className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm uppercase" value={formData.city} onChange={e => setFormData({ ...formData, city: e.target.value })} />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">Provincia</label>
                                                <input className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm uppercase" value={formData.state} onChange={e => setFormData({ ...formData, state: e.target.value })} />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">C.P.</label>
                                                <input className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm uppercase" value={formData.zipCode} onChange={e => setFormData({ ...formData, zipCode: e.target.value })} />
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center">
                                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Pin de Entrega Precisa (Obligatorio para Rutas TMS)</label>
                                                <span className="text-[8px] text-indigo-500 font-bold">Clic en el mapa para ajustar</span>
                                            </div>
                                            <div className="h-[180px] w-full rounded-xl overflow-hidden border border-slate-200 relative shadow-inner">
                                                {isMapLoaded ? (
                                                    <GoogleMap
                                                        mapContainerStyle={mapContainerStyle}
                                                        center={mapCenter}
                                                        zoom={mapZoom}
                                                        onLoad={onCustomerMapLoad}
                                                        onClick={handleCustomerMapClick}
                                                        options={defaultOptions}
                                                    >
                                                        {formData.latitud != null && formData.longitud != null && hasValidCoords(formData.latitud, formData.longitud) && (
                                                            <Marker
                                                                ref={markerRef}
                                                                position={{ lat: formData.latitud, lng: formData.longitud }}
                                                                draggable={true}
                                                                onDragEnd={handleCustomerMarkerDragEnd}
                                                            />
                                                        )}
                                                    </GoogleMap>
                                                ) : (
                                                    <div className="h-full w-full bg-slate-100 flex items-center justify-center">
                                                        <div className="text-center text-slate-400">
                                                            {mapLoadError ? 'Error cargando mapa' : 'Cargando mapa...'}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="text-center text-[10px] font-mono text-slate-400 bg-slate-50 py-1 rounded-lg border border-slate-100">
                                                {isValidLatLng({lat: formData.latitud ?? 0, lng: formData.longitud ?? 0}) 
                                                    ? `Lat: ${formData.latitud!.toFixed(6)} | Lng: ${formData.longitud!.toFixed(6)}` 
                                                    : 'COORDENADAS NO ESTABLECIDAS'}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1 block">Observaciones Estratégicas / Notas Auditoría</label>
                                <textarea rows={2} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-semibold text-slate-700 text-sm transition-all shadow-sm resize-none min-h-[60px]" placeholder="Registro documental de comportamientos, calidad o pactos comerciales..." value={formData.notes} onChange={e => setFormData({ ...formData, notes: (e.target.value) })} />
                            </div>

                            {/* Save Action */}
                            <div className="pt-5 shrink-0 sticky bottom-0 bg-white/80 backdrop-blur-sm">
                                <button
                                    type="submit"
                                    className="w-full py-3 bg-indigo-600 text-white rounded-xl font-bold shadow hover:bg-indigo-700 active:scale-[0.98] transition-all text-xs tracking-widest uppercase"
                                >
                                    FIRMADO: CERTIFICAR DATOS DEL CLIENTE
                                </button>
                            </div>
                        </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Preview Visor */}
            {previewCustomer && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center z-[500] p-4" onClick={() => setPreviewCustomer(null)}>
                    <div className="relative bg-white w-full max-w-2xl rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] flex flex-col max-h-[85vh] overflow-visible" onClick={e => e.stopPropagation()}>
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[85vh]">
                        
                        {/* Header */}
                        <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                    <User size={22} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-slate-800 tracking-tight">{previewCustomer.name}</h2>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <span className="text-[10px] font-bold text-indigo-500 font-mono tracking-widest uppercase">{previewCustomer.taxid || 'S/D FISCAL'}</span>
                                        <span className="w-1 h-1 rounded-full bg-slate-300" />
                                        <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest flex items-center gap-1"><CheckCircle2 size={10} /> ACTIVO</span>
                                    </div>
                                </div>
                            </div>
                            <button onClick={() => setPreviewCustomer(null)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                        </div>

                        {/* Content */}
                        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar space-y-4 bg-slate-50/30">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200">
                                <div className="space-y-0.5">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Estatus Fiscal</span>
                                    <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs uppercase bg-indigo-50 px-2 py-1 rounded border border-indigo-100 w-fit shadow-sm">
                                        <ShieldCheck size={12} className="text-indigo-500" /> {previewCustomer.ivacondition || 'S/D'}
                                    </div>
                                </div>
                                <div className="space-y-0.5 sm:text-right">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Localización Hub</span>
                                    <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs uppercase justify-start sm:justify-end">
                                        <MapPin size={12} className="text-indigo-500" /> {previewCustomer.city || 'LOCAL'}
                                    </div>
                                </div>
                            </div>
                            
                            <div className="space-y-3">
                                <div className="flex items-start gap-3 group">
                                    <div className="w-8 h-8 bg-white shadow-sm border border-slate-100 rounded-lg flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors shrink-0"><Mail size={14} /></div>
                                    <div>
                                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Estructura Digital</span>
                                        <span className="text-slate-800 font-bold text-xs tracking-tight block break-all">{previewCustomer.email || 'Canal no asignado'}</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3 group">
                                    <div className="w-8 h-8 bg-white shadow-sm border border-slate-100 rounded-lg flex items-center justify-center text-slate-400 shrink-0"><MapPin size={14} /></div>
                                    <div>
                                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block mb-0.5">Dirección de Remesa / Entrega</span>
                                        <span className="text-slate-800 font-bold text-xs block leading-tight uppercase">{previewCustomer.address || 'Domicilio pendiente'}</span>
                                        <span className="text-[8px] font-bold text-slate-400 block uppercase tracking-widest mt-0.5">{previewCustomer.state || 'ESTADO FEDERAL'}</span>
                                    </div>
                                </div>
                            </div>

                            {/* CC History in Preview */}
                            <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100/50">
                                <div className="flex justify-between items-center mb-3">
                                    <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-1.5">
                                        <CreditCard size={12} className="text-indigo-500" /> Cuenta Corriente
                                    </span>
                                    <span className={`text-base font-bold font-mono ${Number(ccHistory?.saldo) > 0 ? 'text-red-500' : Number(ccHistory?.saldo) < 0 ? 'text-emerald-500' : 'text-slate-500'}`}>
                                        ${Number(ccHistory?.saldo || 0).toLocaleString()}
                                    </span>
                                </div>
                                <div className="space-y-2 max-h-32 overflow-y-auto custom-scrollbar pr-1">
                                    {ccHistory?.movimientos?.length === 0 ? (
                                        <div className="text-[9px] text-center text-slate-400 italic">Sin movimientos registrados</div>
                                    ) : (
                                        ccHistory?.movimientos?.slice(0, 10).map((mov: any, idx: number) => (
                                            <div key={idx} className="flex justify-between items-center bg-white p-2 rounded-lg shadow-sm border border-slate-50">
                                                <div className="flex flex-col truncate pr-2">
                                                    <span className="text-[9px] font-bold text-slate-700 truncate">{mov.concepto}</span>
                                                    <span className="text-[7px] font-bold text-slate-400 uppercase tracking-widest">{new Date(mov.created_at).toLocaleDateString()}</span>
                                                </div>
                                                <span className={`text-[10px] font-bold font-mono shrink-0 ${mov.tipo === 'CARGO' ? 'text-red-500' : 'text-emerald-500'}`}>
                                                    {mov.tipo === 'CARGO' ? '-' : '+'}${Number(mov.monto).toLocaleString()}
                                                </span>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            {previewCustomer.notes && (
                                <div className="p-4 bg-white rounded-xl border border-slate-200 relative overflow-hidden group">
                                     <div className="absolute top-0 left-0 w-1 bg-indigo-500 group-hover:bg-indigo-600 transition-all"></div>
                                    <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5 mb-1.5">
                                        <FileText size={10} className="text-indigo-500" /> Notas Internas de Auditoría
                                    </span>
                                    <p className="text-slate-600 text-[11px] font-bold leading-relaxed italic">"{previewCustomer.notes}"</p>
                                </div>
                            )}
                        </div>
                        
                        {/* Footer */}
                        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 shrink-0 rounded-b-[2.5rem]">
                            <button onClick={() => setPreviewCustomer(null)} className="w-full py-3 bg-slate-200 text-slate-700 rounded-xl font-bold text-xs tracking-widest hover:bg-slate-300 transition-all active:scale-[0.98] uppercase">
                                Cerrar Expediente
                            </button>
                        </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Payment Modal */}
            {showPaymentModal.show && showPaymentModal.customer && (
                <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="relative bg-white rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] max-w-md w-full overflow-visible animate-in zoom-in-95 duration-300">
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-emerald-200/40 via-slate-100/10 to-emerald-200/40 z-0" />
                        <div className="relative z-10">
                        <div className="px-8 py-6 border-b border-slate-100 flex items-center gap-4 bg-white shrink-0 rounded-t-[2.5rem]">
                            <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 shadow-inner">
                                <CreditCard size={22} />
                            </div>
                            <div>
                                <h2 className="text-xl font-bold text-slate-800 tracking-tight">Cobrar Deuda</h2>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{showPaymentModal.customer.name}</p>
                            </div>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="flex justify-between items-center bg-emerald-50 p-3 rounded-lg border border-emerald-100">
                                <span className="text-[9px] font-bold uppercase text-emerald-600 tracking-widest">Saldo Pendiente</span>
                                <span className="text-xl font-bold font-mono text-emerald-700">${Number(showPaymentModal.customer.saldo_adeudado).toLocaleString()}</span>
                            </div>

                            <div className="space-y-3">
                                <section>
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">Caja de Destino</label>
                                    <select 
                                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:border-emerald-500 transition-colors"
                                        value={paymentForm.cajaId}
                                        onChange={e => setPaymentForm({...paymentForm, cajaId: e.target.value})}
                                    >
                                        <option value="">Seleccione caja...</option>
                                        {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                                    </select>
                                </section>

                                <section>
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">Monto a Cobrar</label>
                                    <input 
                                        type="number"
                                        className="w-full p-2.5 bg-white border border-slate-200 focus:border-emerald-500 rounded-lg text-lg font-mono text-right font-bold outline-none transition-colors"
                                        placeholder={`$${Number(showPaymentModal.customer.saldo_adeudado)}`}
                                        value={paymentForm.amount}
                                        onChange={e => setPaymentForm({...paymentForm, amount: e.target.value})}
                                        autoFocus
                                    />
                                </section>
                            </div>

                            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
                                <button 
                                    onClick={() => setShowPaymentModal({show: false, customer: null})}
                                    className="py-3 text-slate-400 font-bold text-[9px] uppercase tracking-widest hover:bg-slate-50 rounded-lg transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button 
                                    disabled={!paymentForm.cajaId || !paymentForm.amount}
                                    onClick={async () => {
                                        try {
                                            await api.post(`/customers/${showPaymentModal.customer.id}/pay`, paymentForm);
                                            setShowPaymentModal({show: false, customer: null});
                                            setPaymentForm({ cajaId: cajas[0]?.id?.toString() || '', amount: '', paymentMethod: 'EFECTIVO', notes: '' });
                                            fetchCustomers();
                                        } catch (e: any) {
                                            alert(e.response?.data?.error || 'Error al procesar el cobro');
                                        }
                                    }}
                                    className="bg-emerald-500 text-white py-3 rounded-lg font-bold text-[9px] uppercase tracking-widest shadow hover:bg-emerald-600 active:scale-95 transition-all disabled:opacity-50 disabled:grayscale"
                                >
                                    Confirmar Cobro
                                </button>
                            </div>
                        </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CustomerABM;
