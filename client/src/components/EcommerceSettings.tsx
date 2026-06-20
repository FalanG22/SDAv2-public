import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Store, Save, Image as ImageIcon, Link, Truck, MapPin, Loader2, Info, Sparkles, LayoutTemplate, Figma, Image, PhoneCall } from 'lucide-react';

export default function EcommerceSettings() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState({
        store_slug: '',
        primary_color: '#3b82f6',
        logo_url: '',
        has_shipping: false,
        shipping_cost: 0,
        has_pickup: true,
        is_active: false,
        theme: 'classic-fashion',
        landing_data: {
            hero_image_url: '',
            hero_title: 'NUEVA COLECCIÓN',
            hero_subtitle: 'Descubre las últimas tendencias',
            hero_button_text: 'Comprar Ahora',
            logo_height: 40,
            show_search: true,
            show_filters: true,
            hero_type: 'static',
            hero_images: [''],
            custom_categories: ['Indumentaria', 'Accesorios', 'Ofertas'],
            background_color: '',
            items_per_page: 15,
            show_stock_quantity: true,
            catalog_title: 'Nuevos Ingresos',
            hero_title_color: '#ffffff',
            hero_title_font: 'var(--font-title)',
            hero_subtitle_color: '#ffffff',
            hero_subtitle_font: 'var(--font-body)'
        },
        contact_data: {
            enabled: false,
            image_url: '',
            email: '',
            phone: '',
            address: '',
            description: ''
        }
    });

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await api.get('/ecommerce-settings');
                if (res.data && res.data.store_slug) {
                    setFormData({
                        store_slug: res.data.store_slug || '',
                        primary_color: res.data.primary_color || '#3b82f6',
                        logo_url: res.data.logo_url || '',
                        has_shipping: res.data.has_shipping || false,
                        shipping_cost: Number(res.data.shipping_cost) || 0,
                        has_pickup: res.data.has_pickup !== undefined ? res.data.has_pickup : true,
                        is_active: res.data.is_active || false,
                        theme: res.data.theme || 'classic-fashion',
                        landing_data: {
                            hero_image_url: res.data.landing_data?.hero_image_url || '',
                            hero_title: res.data.landing_data?.hero_title || 'NUEVA COLECCIÓN',
                            hero_subtitle: res.data.landing_data?.hero_subtitle || 'Descubre las últimas tendencias',
                            hero_button_text: res.data.landing_data?.hero_button_text || 'Comprar Ahora',
                            logo_height: res.data.landing_data?.logo_height || 40,
                            show_search: res.data.landing_data?.show_search !== false,
                            show_filters: res.data.landing_data?.show_filters !== false,
                            hero_type: res.data.landing_data?.hero_type || 'static',
                            hero_images: res.data.landing_data?.hero_images || [''],
                            custom_categories: res.data.landing_data?.custom_categories || ['Indumentaria', 'Accesorios', 'Ofertas'],
                            background_color: res.data.landing_data?.background_color || '',
                            items_per_page: res.data.landing_data?.items_per_page || 15,
                            show_stock_quantity: res.data.landing_data?.show_stock_quantity !== false,
                            catalog_title: res.data.landing_data?.catalog_title || 'Nuevos Ingresos',
                            hero_title_color: res.data.landing_data?.hero_title_color || '#ffffff',
                            hero_title_font: res.data.landing_data?.hero_title_font || 'var(--font-title)',
                            hero_subtitle_color: res.data.landing_data?.hero_subtitle_color || '#ffffff',
                            hero_subtitle_font: res.data.landing_data?.hero_subtitle_font || 'var(--font-body)'
                        },
                        contact_data: res.data.contact_data || {
                            enabled: false,
                            image_url: '',
                            email: '',
                            phone: '',
                            address: '',
                            description: ''
                        }
                    });
                }
            } catch (err) {
                console.error('Error fetching ecommerce settings:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api.post('/ecommerce-settings', formData);
            alert('Configuración guardada correctamente.');
        } catch (err: any) {
            console.error('Error saving ecommerce settings:', err);
            const msg = err.response?.data?.error || 'Error al guardar configuración.';
            alert(msg);
        } finally {
            setSaving(false);
        }
    };

    const selectTheme = (theme: string, color: string) => {
        setFormData(prev => ({
            ...prev,
            theme,
            primary_color: color
        }));
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-full min-h-[400px]">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            </div>
        );
    }

    return (
        <div className="p-4 md:p-8 min-h-screen" style={{ background: 'var(--bg-main)' }}>
            <div className="max-w-4xl mx-auto space-y-6">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg">
                            <Store size={24} />
                        </div>
                        <div>
                            <h1 className="text-2xl md:text-3xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>Configuración Web</h1>
                            <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>Ajustes para tu tienda E-Commerce</p>
                        </div>
                    </div>
                    <button
                        onClick={handleSubmit}
                        disabled={saving}
                        className="flex items-center justify-center gap-2 text-white px-8 py-3 rounded-xl font-bold shadow-md hover:shadow-lg transition-all active:scale-95 disabled:opacity-70 disabled:active:scale-100"
                        style={{ background: 'var(--brand-primary)' }}
                    >
                        {saving ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />}
                        GUARDAR
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="md:col-span-2 space-y-6">

                        {/* TEMPLATE THEMES */}
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-5">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                <LayoutTemplate size={18} className="text-indigo-500" /> Plantillas de Diseño
                            </h2>
                            <p className="text-sm text-slate-500 font-medium mb-6">Elegí una de nuestras plantillas profesionales orientadas a la moda, indumentaria o tendencias actuales.</p>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                {/* Classic Fashion */}
                                <div
                                    onClick={() => selectTheme('classic-fashion', '#000000')}
                                    className={`cursor-pointer border-2 rounded-xl p-4 text-center transition-all hover:shadow-lg group ${formData.theme === 'classic-fashion' ? 'border-indigo-500 bg-indigo-50/30' : 'border-slate-100 hover:border-slate-300'}`}
                                >
                                    <div className="w-10 h-10 border-2 border-black rounded-sm mx-auto mb-3 group-hover:scale-110 transition-transform flex items-center justify-center">
                                        <span className="font-bold text-[10px] tracking-widest">Z&H</span>
                                    </div>
                                    <h3 className="font-bold text-slate-800 text-xs">Clásico Moda</h3>
                                    <p className="text-[9px] text-slate-500 mt-1">Minimalista / Blanco y Negro</p>
                                </div>

                                {/* Urban Street */}
                                <div
                                    onClick={() => selectTheme('urban-street', '#ef4444')}
                                    className={`cursor-pointer border-2 rounded-xl p-4 text-center transition-all hover:shadow-lg group ${formData.theme === 'urban-street' ? 'border-indigo-500 bg-indigo-50/30' : 'border-slate-100 hover:border-slate-300'}`}
                                >
                                    <div className="w-10 h-10 bg-black text-white rounded-none mx-auto mb-3 group-hover:scale-110 transition-transform flex items-center justify-center shadow-[4px_4px_0px_#ef4444]">
                                        <span className="font-bold text-[10px] tracking-tighter italic">URBN</span>
                                    </div>
                                    <h3 className="font-bold text-slate-800 text-xs">Urbano Street</h3>
                                    <p className="text-[9px] text-slate-500 mt-1">Streetwear / Agresivo</p>
                                </div>

                                {/* Luxury Boutique */}
                                <div
                                    onClick={() => selectTheme('luxury-boutique', '#b45309')}
                                    className={`cursor-pointer border-2 rounded-xl p-4 text-center transition-all hover:shadow-lg group ${formData.theme === 'luxury-boutique' ? 'border-indigo-500 bg-indigo-50/30' : 'border-slate-100 hover:border-slate-300'}`}
                                >
                                    <div className="w-10 h-10 bg-amber-50 rounded-full border border-amber-200 text-amber-700 mx-auto mb-3 group-hover:scale-110 transition-transform flex items-center justify-center">
                                        <span className="font-serif italic text-xs">B</span>
                                    </div>
                                    <h3 className="font-bold text-slate-800 text-xs">Alta Costura</h3>
                                    <p className="text-[9px] text-slate-500 mt-1">Boutique / Elegante</p>
                                </div>

                                {/* Vibrant Casual */}
                                <div
                                    onClick={() => selectTheme('vibrant-casual', '#8b5cf6')}
                                    className={`cursor-pointer border-2 rounded-xl p-4 text-center transition-all hover:shadow-lg group ${formData.theme === 'vibrant-casual' ? 'border-indigo-500 bg-indigo-50/30' : 'border-slate-100 hover:border-slate-300'}`}
                                >
                                    <div className="w-10 h-10 bg-gradient-to-tr from-violet-500 to-fuchsia-500 rounded-[16px] mx-auto mb-3 group-hover:scale-110 transition-transform shadow-[0_8px_15px_-3px_rgba(139,92,246,0.3)]"></div>
                                    <h3 className="font-bold text-slate-800 text-xs">Casual Pop</h3>
                                    <p className="text-[9px] text-slate-500 mt-1">Deportivo / Juvenil</p>
                                </div>
                            </div>
                        </div>

                        {/* GENERAL CONFIG */}
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-5">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                <Link size={18} className="text-indigo-500" /> Datos Generales
                            </h2>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">URL de tu Tienda (Slug)</label>
                                <div className="flex">
                                    <span className="inline-flex items-center px-4 rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 text-slate-500 text-sm">
                                        sendasoft.ar/tienda/
                                    </span>
                                    <input
                                        type="text"
                                        name="store_slug"
                                        value={formData.store_slug}
                                        onChange={handleChange}
                                        className="flex-1 p-3 bg-white border-2 border-slate-100 rounded-r-xl focus:border-indigo-500 focus:ring-0 outline-none transition-all font-medium"
                                        placeholder="mi-marca"
                                        required
                                    />
                                </div>
                            </div>

                            {formData.store_slug && (
                                <div className="flex justify-end">
                                    <a
                                        href={`/tienda/${formData.store_slug}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm flex items-center gap-2 transition shadow-lg shadow-indigo-200"
                                    >
                                        <span>Ir a la Tienda</span>
                                    </a>
                                </div>
                            )}

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">URL del Logo (Opcional)</label>
                                <div className="flex gap-4 items-center">
                                    <input
                                        type="text"
                                        name="logo_url"
                                        value={formData.logo_url}
                                        onChange={handleChange}
                                        className="flex-1 p-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-indigo-500 outline-none transition-all"
                                        placeholder="https://ejemplo.com/logo.png"
                                    />
                                    {formData.logo_url ? (
                                        <img src={formData.logo_url} alt="Logo" className="w-12 h-12 object-contain rounded-lg border bg-white" />
                                    ) : (
                                        <div className="w-12 h-12 bg-slate-100 rounded-lg border flex items-center justify-center text-slate-400">
                                            <ImageIcon size={20} />
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Tamaño del Logo (Altura en Píxeles)</label>
                                <div className="flex items-center gap-4">
                                    <input
                                        type="range"
                                        min="20"
                                        max="100"
                                        value={formData.landing_data.logo_height || 40}
                                        onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, logo_height: Number(e.target.value) } }))}
                                        className="flex-1 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"
                                    />
                                    <span className="font-mono text-sm font-bold text-slate-600 bg-slate-50 px-3 py-1 rounded-lg border border-slate-200">
                                        {formData.landing_data.logo_height || 40}px
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 pt-2">
                                <label className="flex items-center justify-between p-3 border-2 border-slate-100 rounded-xl cursor-pointer hover:border-indigo-200 bg-slate-50 transition-colors">
                                    <span className="text-xs font-bold text-slate-700">Mostrar Buscador (Header)</span>
                                    <input
                                        type="checkbox"
                                        checked={formData.landing_data.show_search !== false}
                                        onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, show_search: e.target.checked } }))}
                                        className="w-4 h-4 text-indigo-600"
                                    />
                                </label>
                                <label className="flex items-center justify-between p-3 border-2 border-slate-100 rounded-xl cursor-pointer hover:border-indigo-200 bg-slate-50 transition-colors">
                                    <span className="text-xs font-bold text-slate-700">Filtros Laterales (Catálogo)</span>
                                    <input
                                        type="checkbox"
                                        checked={formData.landing_data.show_filters !== false}
                                        onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, show_filters: e.target.checked } }))}
                                        className="w-4 h-4 text-indigo-600"
                                    />
                                </label>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Color Principal</label>
                                <div className="flex items-center gap-4">
                                    <input
                                        type="color"
                                        name="primary_color"
                                        value={formData.primary_color}
                                        onChange={handleChange}
                                        className="w-14 h-14 p-1 rounded-xl cursor-pointer bg-white border-2 border-slate-100"
                                    />
                                    <div className="text-sm font-medium text-slate-600 font-mono">
                                        {formData.primary_color}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Color de Fondo de la Tienda (Opcional)</label>
                                <div className="flex items-center gap-4">
                                    <input
                                        type="color"
                                        name="background_color"
                                        value={formData.landing_data.background_color || '#ffffff'}
                                        onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, background_color: e.target.value } }))}
                                        className="w-14 h-14 p-1 rounded-xl cursor-pointer bg-white border-2 border-slate-100"
                                    />
                                    <div className="text-sm font-medium text-slate-600 font-mono">
                                        {formData.landing_data.background_color || 'Por defecto del tema'}
                                    </div>
                                    {formData.landing_data.background_color && (
                                        <button
                                            onClick={() => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, background_color: '' } }))}
                                            className="text-xs text-red-500 hover:underline font-bold"
                                        >
                                            Restablecer
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* LANDING PAGE CONFIG */}
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-5">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                <Image size={18} className="text-pink-500" /> Diseño de la Landing Page
                            </h2>
                            <p className="text-sm text-slate-500 font-medium mb-4">Personaliza la imagen principal y los textos de bienvenida que verán tus clientes al ingresar a la tienda.</p>

                            <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tipo de Portada</label>
                                <div className="flex gap-4">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="hero_type"
                                            value="static"
                                            checked={formData.landing_data.hero_type !== 'carousel'}
                                            onChange={() => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_type: 'static' } }))}
                                            className="text-pink-500 focus:ring-pink-500"
                                        />
                                        <span className="text-sm font-bold text-slate-700">Imagen Estática</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="hero_type"
                                            value="carousel"
                                            checked={formData.landing_data.hero_type === 'carousel'}
                                            onChange={() => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_type: 'carousel' } }))}
                                            className="text-pink-500 focus:ring-pink-500"
                                        />
                                        <span className="text-sm font-bold text-slate-700">Carrusel Animado</span>
                                    </label>
                                </div>
                            </div>

                            {formData.landing_data.hero_type !== 'carousel' ? (
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Imagen Principal (Fondo)</label>
                                    <div className="flex gap-2 items-center">
                                        <input
                                            type="text"
                                            value={formData.landing_data.hero_image_url}
                                            onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_image_url: e.target.value } }))}
                                            className="flex-1 p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-pink-500 focus:ring-0 outline-none transition-all font-medium"
                                            placeholder="URL de la imagen"
                                        />
                                        <label className="bg-slate-100 border-2 border-slate-200 text-slate-600 px-4 py-3 rounded-xl cursor-pointer hover:bg-slate-200 transition-colors font-bold text-xs whitespace-nowrap">
                                            Subir PC
                                            <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) {
                                                    const reader = new FileReader();
                                                    reader.onload = (ev) => {
                                                        setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_image_url: ev.target?.result as string } }));
                                                    };
                                                    reader.readAsDataURL(file);
                                                }
                                            }} />
                                        </label>
                                    </div>
                                    {formData.landing_data.hero_image_url && (
                                        <div className="mt-2 rounded-xl overflow-hidden h-32 border border-slate-200">
                                            <img src={formData.landing_data.hero_image_url} alt="Hero preview" className="w-full h-full object-cover" />
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Imágenes del Carrusel (Mínimo 3)</label>
                                    {[0, 1, 2, ...((formData.landing_data.hero_images || []).length > 3 ? Array.from({ length: (formData.landing_data.hero_images || []).length - 3 }).map((_, i) => i + 3) : [])].map((idx) => (
                                        <div key={idx} className="flex gap-2 items-center">
                                            <span className="text-xs font-bold text-slate-300 w-4 text-center">{idx + 1}</span>
                                            <input
                                                type="text"
                                                value={(formData.landing_data.hero_images || [])[idx] || ''}
                                                onChange={e => {
                                                    const newArr = [...(formData.landing_data.hero_images || [])];
                                                    newArr[idx] = e.target.value;
                                                    setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_images: newArr, hero_image_url: newArr[0] || prev.landing_data.hero_image_url } }));
                                                }}
                                                className="flex-1 p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-pink-500 focus:ring-0 outline-none transition-all font-medium text-xs"
                                                placeholder={`URL imagen ${idx + 1}`}
                                            />
                                            <label className="bg-slate-100 border-2 border-slate-200 text-slate-600 px-3 py-2.5 rounded-xl cursor-pointer hover:bg-slate-200 transition-colors font-bold text-[10px] whitespace-nowrap flex items-center justify-center">
                                                <ImageIcon size={14} className="mr-1" /> PC
                                                <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (file) {
                                                        const reader = new FileReader();
                                                        reader.onload = (ev) => {
                                                            const newArr = [...(formData.landing_data.hero_images || [])];
                                                            newArr[idx] = ev.target?.result as string;
                                                            setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_images: newArr, hero_image_url: newArr[0] || prev.landing_data.hero_image_url } }));
                                                        };
                                                        reader.readAsDataURL(file);
                                                    }
                                                }} />
                                            </label>
                                            {idx >= 3 && (
                                                <button
                                                    onClick={() => {
                                                        const newArr = [...(formData.landing_data.hero_images || [])];
                                                        newArr.splice(idx, 1);
                                                        setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_images: newArr } }));
                                                    }}
                                                    className="bg-red-50 border-2 border-red-100 text-red-500 px-3 py-2.5 rounded-xl font-bold hover:bg-red-100"
                                                >
                                                    X
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                    <button
                                        onClick={() => {
                                            setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_images: [...(prev.landing_data.hero_images || []), ''] } }));
                                        }}
                                        className="text-xs text-pink-600 font-bold bg-pink-50 px-3 py-2 rounded-lg border border-pink-100 hover:bg-pink-100 inline-block mt-2"
                                    >
                                        + Agregar otra imagen
                                    </button>

                                    {(formData.landing_data.hero_images || []).some(Boolean) && (
                                        <div className="flex gap-2 overflow-x-auto pb-2 mt-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                                            {(formData.landing_data.hero_images || []).filter(Boolean).map((img, i) => (
                                                <div key={i} className="relative shrink-0">
                                                    <span className="absolute top-1 left-1 bg-black/50 text-white text-[9px] font-bold px-1.5 rounded">{i + 1}</span>
                                                    <img src={img} className="h-16 w-32 object-cover rounded-lg border border-slate-200 shadow-sm" />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Título Principal</label>
                                    <div className="flex flex-col gap-2">
                                        <input
                                            type="text"
                                            value={formData.landing_data.hero_title}
                                            onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_title: e.target.value } }))}
                                            className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-pink-500 focus:ring-0 outline-none transition-all font-medium"
                                            placeholder="Ej: NUEVA COLECCIÓN"
                                        />
                                        <div className="flex gap-2">
                                            <input
                                                type="color"
                                                value={formData.landing_data.hero_title_color || '#ffffff'}
                                                onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_title_color: e.target.value } }))}
                                                className="w-10 h-10 p-0 border-0 rounded cursor-pointer"
                                                title="Color del Título"
                                            />
                                            <select
                                                value={formData.landing_data.hero_title_font || 'var(--font-title)'}
                                                onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_title_font: e.target.value } }))}
                                                className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                                            >
                                                <option value="var(--font-title)">Fuente del Tema (Título)</option>
                                                <option value="var(--font-body)">Fuente del Tema (Cuerpo)</option>
                                                <option value="'Inter', sans-serif">Inter</option>
                                                <option value="'Oswald', sans-serif">Oswald</option>
                                                <option value="'Playfair Display', serif">Playfair</option>
                                                <option value="'Nunito', sans-serif">Nunito</option>
                                                <option value="'Space Grotesk', sans-serif">Space Grotesk</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Texto del Botón</label>
                                    <input
                                        type="text"
                                        value={formData.landing_data.hero_button_text}
                                        onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_button_text: e.target.value } }))}
                                        className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-pink-500 focus:ring-0 outline-none transition-all font-medium"
                                        placeholder="Ej: Comprar Ahora"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Subtítulo</label>
                                <div className="flex flex-col gap-2">
                                    <input
                                        type="text"
                                        value={formData.landing_data.hero_subtitle}
                                        onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_subtitle: e.target.value } }))}
                                        className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-pink-500 focus:ring-0 outline-none transition-all font-medium"
                                        placeholder="Ej: Descubre las últimas tendencias para esta temporada."
                                    />
                                    <div className="flex gap-2">
                                        <input
                                            type="color"
                                            value={formData.landing_data.hero_subtitle_color || '#ffffff'}
                                            onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_subtitle_color: e.target.value } }))}
                                            className="w-10 h-10 p-0 border-0 rounded cursor-pointer"
                                            title="Color del Subtítulo"
                                        />
                                        <select
                                            value={formData.landing_data.hero_subtitle_font || 'var(--font-body)'}
                                            onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, hero_subtitle_font: e.target.value } }))}
                                            className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                                        >
                                            <option value="var(--font-body)">Fuente del Tema (Cuerpo)</option>
                                            <option value="var(--font-title)">Fuente del Tema (Título)</option>
                                            <option value="'Inter', sans-serif">Inter</option>
                                            <option value="'Oswald', sans-serif">Oswald</option>
                                            <option value="'Playfair Display', serif">Playfair</option>
                                            <option value="'Nunito', sans-serif">Nunito</option>
                                            <option value="'Space Grotesk', sans-serif">Space Grotesk</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="border-t border-slate-100 pt-4 mt-2">
                                <h3 className="text-sm font-bold text-slate-700 mb-3">Configuración del Catálogo</h3>
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Título del Catálogo</label>
                                        <input
                                            type="text"
                                            value={formData.landing_data.catalog_title || ''}
                                            onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, catalog_title: e.target.value } }))}
                                            className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-pink-500 focus:ring-0 outline-none transition-all font-medium"
                                            placeholder="Ej: Nuevos Ingresos, Nuestro Catálogo, etc."
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Artículos por página</label>
                                            <input
                                                type="number"
                                                value={formData.landing_data.items_per_page}
                                                onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, items_per_page: Math.max(1, Number(e.target.value)) } }))}
                                                className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-pink-500 focus:ring-0 outline-none transition-all font-medium"
                                            />
                                        </div>
                                        <div className="flex flex-col justify-center mt-6">
                                            <label className="flex items-center justify-between p-3 border-2 border-slate-100 rounded-xl cursor-pointer hover:border-pink-200 bg-slate-50 transition-colors">
                                                <span className="text-xs font-bold text-slate-700">Mostrar Cantidad de Stock</span>
                                                <input
                                                    type="checkbox"
                                                    checked={formData.landing_data.show_stock_quantity !== false}
                                                    onChange={e => setFormData(prev => ({ ...prev, landing_data: { ...prev.landing_data, show_stock_quantity: e.target.checked } }))}
                                                    className="w-4 h-4 text-pink-600"
                                                />
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* CONTACT PAGE CONFIG */}
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-5">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                <PhoneCall size={18} className="text-teal-500" /> Página de Contacto
                            </h2>
                            <p className="text-sm text-slate-500 font-medium mb-4">Habilita una página para que tus clientes puedan contactarte.</p>

                            <label className="flex items-center justify-between p-4 border-2 border-slate-100 rounded-2xl cursor-pointer hover:border-teal-200 transition-colors bg-slate-50/50">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-teal-100 text-teal-600 rounded-lg">
                                        <PhoneCall size={20} />
                                    </div>
                                    <div>
                                        <div className="font-bold text-slate-700">Habilitar Página de Contacto</div>
                                        <div className="text-xs text-slate-500">Muestra un enlace en el menú y una página con tus datos.</div>
                                    </div>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={formData.contact_data.enabled}
                                    onChange={e => setFormData(prev => ({ ...prev, contact_data: { ...prev.contact_data, enabled: e.target.checked } }))}
                                    className="w-5 h-5 text-teal-600 rounded focus:ring-teal-500"
                                />
                            </label>

                            {formData.contact_data.enabled && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-top-2 pt-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Imagen de Portada (Opcional)</label>
                                        <input
                                            type="text"
                                            value={formData.contact_data.image_url}
                                            onChange={e => setFormData(prev => ({ ...prev, contact_data: { ...prev.contact_data, image_url: e.target.value } }))}
                                            className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-teal-500 focus:ring-0 outline-none transition-all font-medium"
                                            placeholder="https://ejemplo.com/contacto-bg.jpg"
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Email de Contacto</label>
                                            <input
                                                type="email"
                                                value={formData.contact_data.email}
                                                onChange={e => setFormData(prev => ({ ...prev, contact_data: { ...prev.contact_data, email: e.target.value } }))}
                                                className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-teal-500 focus:ring-0 outline-none transition-all font-medium"
                                                placeholder="ventas@mitienda.com"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Teléfono / WhatsApp</label>
                                            <input
                                                type="text"
                                                value={formData.contact_data.phone}
                                                onChange={e => setFormData(prev => ({ ...prev, contact_data: { ...prev.contact_data, phone: e.target.value } }))}
                                                className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-teal-500 focus:ring-0 outline-none transition-all font-medium"
                                                placeholder="+54 9 11 1234-5678"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Dirección Física (Opcional)</label>
                                        <input
                                            type="text"
                                            value={formData.contact_data.address}
                                            onChange={e => setFormData(prev => ({ ...prev, contact_data: { ...prev.contact_data, address: e.target.value } }))}
                                            className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-teal-500 focus:ring-0 outline-none transition-all font-medium"
                                            placeholder="Av. Principal 123, Ciudad"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Mensaje o Descripción adicional</label>
                                        <textarea
                                            value={formData.contact_data.description}
                                            onChange={e => setFormData(prev => ({ ...prev, contact_data: { ...prev.contact_data, description: e.target.value } }))}
                                            className="w-full p-3 bg-white border-2 border-slate-100 rounded-xl focus:border-teal-500 focus:ring-0 outline-none transition-all font-medium resize-none h-24"
                                            placeholder="Estamos para ayudarte. Escribinos y te responderemos a la brevedad."
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* LOGISTICS CONFIG */}
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-6">
                            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                <Truck size={18} className="text-emerald-500" /> Logística y Entregas
                            </h2>

                            <div className="flex flex-col gap-4">
                                <label className="flex items-center justify-between p-4 border-2 border-slate-100 rounded-2xl cursor-pointer hover:border-emerald-200 transition-colors bg-slate-50/50">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg">
                                            <MapPin size={20} />
                                        </div>
                                        <div>
                                            <div className="font-bold text-slate-700">Retiro en Local (Pickup)</div>
                                            <div className="text-xs text-slate-500">Permitir a los clientes retirar su compra presencialmente.</div>
                                        </div>
                                    </div>
                                    <input
                                        type="checkbox"
                                        name="has_pickup"
                                        checked={formData.has_pickup}
                                        onChange={handleChange}
                                        className="w-5 h-5 text-emerald-600 rounded focus:ring-emerald-500"
                                    />
                                </label>

                                <label className="flex items-center justify-between p-4 border-2 border-slate-100 rounded-2xl cursor-pointer hover:border-emerald-200 transition-colors bg-slate-50/50">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg">
                                            <Truck size={20} />
                                        </div>
                                        <div>
                                            <div className="font-bold text-slate-700">Envíos a Domicilio</div>
                                            <div className="text-xs text-slate-500">Habilitar la opción de envío con un costo fijo.</div>
                                        </div>
                                    </div>
                                    <input
                                        type="checkbox"
                                        name="has_shipping"
                                        checked={formData.has_shipping}
                                        onChange={handleChange}
                                        className="w-5 h-5 text-emerald-600 rounded focus:ring-emerald-500"
                                    />
                                </label>
                            </div>

                            {formData.has_shipping && (
                                <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Costo Fijo de Envío ($)</label>
                                    <input
                                        type="number"
                                        name="shipping_cost"
                                        value={formData.shipping_cost}
                                        onChange={handleChange}
                                        className="w-full p-3 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-emerald-500 outline-none transition-all font-bold text-lg"
                                        placeholder="0.00"
                                        min="0"
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="md:col-span-1 space-y-6">
                        {/* STATUS */}
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
                            <h2 className="text-lg font-bold text-slate-800 mb-4">Estado</h2>
                            <label className={`flex flex-col items-center justify-center p-6 border-2 rounded-2xl cursor-pointer transition-all ${formData.is_active ? 'border-green-500 bg-green-50 text-green-700' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                                <input
                                    type="checkbox"
                                    name="is_active"
                                    checked={formData.is_active}
                                    onChange={handleChange}
                                    className="sr-only"
                                />
                                <div className="text-xl font-bold mb-1">
                                    {formData.is_active ? 'TIENDA ACTIVA' : 'TIENDA PAUSADA'}
                                </div>
                                <div className="text-xs text-center px-4 font-medium opacity-80">
                                    {formData.is_active
                                        ? 'Los clientes pueden acceder y realizar compras.'
                                        : 'La tienda está inactiva. Nadie puede acceder al sitio web.'}
                                </div>
                            </label>
                        </div>

                        <div className="bg-blue-50 text-blue-800 p-4 rounded-2xl flex gap-3 text-sm border border-blue-100">
                            <Info className="flex-shrink-0 mt-0.5" size={18} />
                            <p>
                                <strong>Tip:</strong> Para que un artículo aparezca en la tienda online, recuerda marcar la opción <b>"Mostrar en E-Commerce"</b> en la ficha del producto.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
