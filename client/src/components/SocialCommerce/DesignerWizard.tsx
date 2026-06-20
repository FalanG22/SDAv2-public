import React, { useState, useRef, useEffect } from 'react';
import { createCampaign, updateCampaign } from '../../services/socialApi';
import { api } from '../../services/api';
import { X, Image as ImageIcon, Save, ShoppingBag, Type, Layers, SlidersHorizontal, Trash2, RotateCw, Maximize2 } from 'lucide-react';

interface Props {
  onClose: () => void;
  accounts: any[];
  initialData?: any;
}

interface CanvasElement {
    id: string;
    type: 'image' | 'text' | 'sticker';
    reference_id?: number | string;
    x: number;
    y: number;
    content: string;
    width?: number;
    height?: number;
    color?: string;
    fontSize?: number;
    fontWeight?: string;
    fontFamily?: string;
    bgColor?: string;
    rotation?: number;
    borderWidth?: number;
    borderColor?: string;
    borderRadius?: number;
    borderStyle?: 'solid' | 'dashed' | 'dotted';
    shadowBlur?: number;
    shadowColor?: string;
}

const formatCost = (num: number) => {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(num);
};

const getPrice = (p: any) => {
    const costRepo = Number(p.last_buy_cost || 0);
    const costCpp = Number(p.avg_cpp || 0) || Number(p.avg_production_cost || 0);
    const costLast = Number(p.avg_last_buy_variant || 0);
    const markup = Number(p.markup || 0);
    const base = p.cost_base || 'Reposicion';
    const landedMultiplier = Number(p.landed_cost_coefficient || 1.0);

    let effectiveCost = Number(p.avg_repo_variant || costRepo);
    if (base === 'CPP') effectiveCost = costCpp;
    if (base === 'UltimaCompra') effectiveCost = costLast;

    return effectiveCost * landedMultiplier * (1 + markup / 100);
};

export default function DesignerWizard({ onClose, accounts, initialData }: Props) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
      campaign_name: initialData?.campaign_name || 'Super Promo Meta',
      account_id: initialData?.account_id || accounts[0]?.id || '',
      content_url: initialData?.content_url || 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600',
      checkout_url: initialData?.checkout_url || 'https://sendasoft.ar/promociones/',
      allow_shipping: initialData?.allow_shipping ?? true,
      allow_pickup: initialData?.allow_pickup ?? false,
      publish_instagram: initialData?.publish_instagram ?? true,
      publish_facebook: initialData?.publish_facebook ?? false,
      expires_at: initialData?.expires_at ? new Date(initialData.expires_at).toISOString().slice(0, 16) : '',
      items: initialData?.items || [] as any[]
  });

  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  const [elements, setElements] = useState<CanvasElement[]>(() => {
      if (initialData?.visual_state) {
          try {
              return JSON.parse(initialData.visual_state);
          } catch(e) {
              console.error('Failed to parse visual state', e);
          }
      }
      return [];
  });
  const [activeId, setActiveId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const isScaling = useRef(false);
  const isRotating = useRef(false);
  const startPos = useRef({ x: 0, y: 0 });
  const startScaleData = useRef({ width: 0, height: 0, fontSize: 0, rotation: 0, x: 0, y: 0 });

  useEffect(() => {
     const fetchProds = async () => {
         setLoadingProducts(true);
         try {
             const res = await api.get('/articles', { params: { limit: 15 } });
             const data = res.data?.data || res.data;
             setProducts(Array.isArray(data) ? data : []);
         } catch(e) {}
         setLoadingProducts(false);
     };
     fetchProds();
  }, []);

  const handlePointerDownContainer = () => {
      setActiveId(null);
  }

  const handlePointerDown = (e: React.PointerEvent, id: string) => {
      e.stopPropagation();
      setActiveId(id);
      isDragging.current = true;
      startPos.current = { x: e.clientX, y: e.clientY };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleActionDown = (e: React.PointerEvent, id: string, action: 'scale' | 'rotate') => {
      e.stopPropagation();
      setActiveId(id);
      if (action === 'scale') isScaling.current = true;
      if (action === 'rotate') isRotating.current = true;
      startPos.current = { x: e.clientX, y: e.clientY };

      const el = elements.find(el => el.id === id);
      if (el) {
          startScaleData.current = {
              width: el.width || 100,
              height: el.height || 100,
              fontSize: el.fontSize || 32,
              rotation: el.rotation || 0,
              x: el.x,
              y: el.y
          };
      }
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMoveGlobal = (e: PointerEvent) => {
      if (!activeId) return;

      const dx = e.clientX - startPos.current.x;
      const dy = e.clientY - startPos.current.y;

      if (isDragging.current) {
          setElements(prev => prev.map(el => {
              if (el.id === activeId) {
                  return { ...el, x: el.x + dx, y: el.y + dy };
              }
              return el;
          }));
          startPos.current = { x: e.clientX, y: e.clientY };
      }

      if (isScaling.current) {
          setElements(prev => prev.map(el => {
              if (el.id === activeId) {
                  if (el.type === 'image') {
                      return { ...el, width: Math.max(20, startScaleData.current.width + dx), height: Math.max(20, startScaleData.current.height + dy) };
                  } else {
                      return { ...el, fontSize: Math.max(10, startScaleData.current.fontSize + dx/2) };
                  }
              }
              return el;
          }));
      }

      if (isRotating.current) {
          setElements(prev => prev.map(el => {
              if (el.id === activeId) {
                  return { ...el, rotation: startScaleData.current.rotation + dx };
              }
              return el;
          }));
      }
  };

  const handlePointerUpGlobal = () => {
      isDragging.current = false;
      isScaling.current = false;
      isRotating.current = false;
  };

  useEffect(() => {
      window.addEventListener('pointermove', handlePointerMoveGlobal);
      window.addEventListener('pointerup', handlePointerUpGlobal);
      return () => {
          window.removeEventListener('pointermove', handlePointerMoveGlobal);
          window.removeEventListener('pointerup', handlePointerUpGlobal);
      };
  }, [activeId]);

  const updateActiveElement = (updates: Partial<CanvasElement>) => {
      setElements(prev => prev.map(el => el.id === activeId ? { ...el, ...updates } : el));
  };

  const deleteActiveElement = () => {
      setElements(prev => prev.filter(el => el.id !== activeId));
      setActiveId(null);
  };

  const addText = () => {
      setElements(p => [...p, {
          id: Math.random().toString(),
          type: 'text',
          x: 50,
          y: 50,
          content: 'NUEVA OFERTA',
          color: '#ffffff',
          fontSize: 32,
          fontWeight: '900',
          fontFamily: 'Inter',
          rotation: 0
      }]);
  };

  const selectProduct = (p: any) => {
      if (formData.items.some((i: any) => i.article_id === p.id)) {
          alert('El producto ya está en la campaña.');
          return;
      }

      const price = getPrice(p);
      setFormData(prev => ({
          ...prev,
          items: [...prev.items, {
              article_type: 'product',
              article_id: p.id,
              name: p.name,
              sku: p.sku,
              original_price: price,
              allocated_quota: 10,
              price_override: price
          }]
      }));

      if (p.imageurl) {
          setElements(prev => [...prev, {
              id: Math.random().toString(),
              type: 'image',
              reference_id: p.id,
              x: 80, y: 80,
              content: p.imageurl,
              width: 250, height: 250,
              rotation: 0,
              borderRadius: 0,
              borderWidth: 0,
              borderColor: '#ffffff',
              shadowBlur: 15,
              shadowColor: 'rgba(0,0,0,0.3)'
          }]);
      }

      setElements(prev => [...prev, {
          id: Math.random().toString(),
          type: 'sticker',
          reference_id: p.id,
          x: 20, y: 20,
          content: formatCost(price),
          fontSize: 48,
          fontFamily: 'Inter',
          color: '#ffffff',
          bgColor: '#ef4444',
          rotation: -5,
          borderWidth: 4,
          borderColor: '#ffffff',
          shadowBlur: 10,
          shadowColor: 'rgba(0,0,0,0.5)'
      }]);
  }

  const handleItemOverrideChange = (id: string, field: string, value: any) => {
      setFormData(prev => ({
          ...prev,
          items: prev.items.map((i: any) => i.article_id === id ? { ...i, [field]: value } : i)
      }));
  }

  const handleSave = async () => {
      try {
          const payload = {
              ...formData,
              visual_state: JSON.stringify(elements),
              checkout_url: initialData ? formData.checkout_url : (formData.checkout_url + Math.random().toString(36).substr(2, 9))
          };

          if (initialData?.id) {
              await updateCampaign(initialData.id, payload);
          } else {
              await createCampaign(payload);
          }
          onClose();
      } catch (e) {
          alert('Error al guardar campaña');
      }
  };

  const activeElement = elements.find(el => el.id === activeId);

  return (
    <div className="fixed inset-0 z-[300] flex items-start md:items-center justify-center bg-slate-900/90 backdrop-blur p-0 md:p-6 overflow-y-auto">
      <div className="bg-white shadow-2xl w-full md:max-w-[1400px] md:rounded-xl flex flex-col md:max-h-[90vh] min-h-screen md:min-h-0 overflow-hidden">
        <div className="flex justify-between items-center px-4 py-3 border-b border-slate-100 bg-slate-50 shrink-0">
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Layers size={16} className="text-blue-600" />
                {step === 1 ? 'Design Studio' : 'Precios & Logística'}
            </h2>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition">
                <X size={18} />
            </button>
        </div>

        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
            {step === 1 && (
                <div className="lg:w-60 border-b lg:border-b-0 lg:border-r border-slate-100 bg-white flex lg:flex-col z-10 shrink-0">
                    <div className="p-3 border-b border-slate-100 bg-slate-50 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-visible">
                        <button onClick={addText} className="flex items-center lg:flex-col gap-2 p-2.5 text-slate-600 hover:text-blue-600 hover:bg-white rounded-lg transition border border-transparent hover:border-slate-200 shrink-0">
                            <Type size={18} /> <span className="text-[10px] font-bold uppercase">Texto</span>
                        </button>
                        <button onClick={() => setFormData({...formData, content_url: prompt('URL de Fondo (Lienzo)') || formData.content_url})} className="flex items-center lg:flex-col gap-2 p-2.5 text-slate-600 hover:text-blue-600 hover:bg-white rounded-lg transition border border-transparent hover:border-slate-200 shrink-0">
                            <ImageIcon size={18} /> <span className="text-[10px] font-bold uppercase">Fondo</span>
                        </button>
                    </div>

                    <div className="p-3 flex-1 overflow-y-auto max-h-[200px] lg:max-h-none">
                        <h3 className="font-bold text-slate-400 uppercase tracking-widest text-[9px] mb-3 flex items-center">
                            <ShoppingBag size={12} className="mr-1.5" /> Catálogo ERP
                        </h3>
                        {loadingProducts ? <div className="space-y-2"><div className="animate-pulse bg-slate-100 h-14 rounded-lg"/><div className="animate-pulse bg-slate-100 h-14 rounded-lg"/></div> : (
                            <div className="space-y-2">
                                {products?.map(p => {
                                    const computedPrice = getPrice(p);
                                    return (
                                        <div key={p.id} className="bg-slate-50 p-2 rounded-lg border border-slate-100 hover:border-blue-300 hover:shadow-sm cursor-pointer transition flex items-center gap-2.5" onClick={() => selectProduct(p)}>
                                            <div className="w-9 h-9 rounded-md bg-white overflow-hidden shadow-sm flex items-center justify-center shrink-0">
                                                {p.imageurl ? <img src={p.imageurl} className="w-full h-full object-cover" /> : <ImageIcon size={14} className="opacity-20"/>}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-[11px] text-slate-700 truncate">{p.name}</p>
                                                <p className="text-blue-600 font-bold text-[10px]">{formatCost(computedPrice)}</p>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            <div className="flex-1 bg-slate-200 p-4 lg:p-6 flex items-start lg:items-center justify-center overflow-y-auto" onPointerDown={handlePointerDownContainer}>
                {step === 1 ? (
                    <div
                        ref={canvasRef}
                        className="bg-white shadow-xl relative overflow-hidden shrink-0"
                        style={{ width: 1080/2.5, height: 1080/2.5, backgroundImage: `url(${formData.content_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
                    >
                        {elements.map(el => {
                            const isActive = activeId === el.id;
                            const commonStyles: React.CSSProperties = {
                                position: 'absolute',
                                left: el.x, top: el.y,
                                cursor: isActive ? 'move' : 'pointer',
                                border: isActive ? '2px dashed #0ea5e9' : '2px solid transparent',
                                transform: `rotate(${el.rotation || 0}deg)`,
                                touchAction: 'none',
                                userSelect: 'none'
                            };

                            return (
                                <div
                                    key={el.id}
                                    onPointerDown={(e) => handlePointerDown(e, el.id)}
                                    style={commonStyles}
                                >
                                    {el.type === 'text' && (
                                        <div style={{ color: el.color, fontSize: el.fontSize, fontWeight: el.fontWeight, fontFamily: el.fontFamily, whiteSpace: 'nowrap', textShadow: `0 ${el.shadowBlur || 0}px ${el.shadowBlur || 0}px ${el.shadowColor || 'transparent'}` }}>
                                            {el.content}
                                        </div>
                                    )}
                                    {el.type === 'sticker' && (
                                        <div className="font-bold px-3 py-1.5 transform transition shadow-md overflow-hidden"
                                             style={{
                                                 backgroundColor: el.bgColor,
                                                 color: el.color,
                                                 fontSize: el.fontSize,
                                                 fontFamily: el.fontFamily,
                                                 border: `${el.borderWidth || 0}px solid ${el.borderColor || 'transparent'}`,
                                                 borderRadius: el.borderRadius || 12,
                                                 boxShadow: `0 ${el.shadowBlur || 0}px ${el.shadowBlur || 0}px ${el.shadowColor || 'transparent'}`
                                             }}>
                                            {el.content}
                                        </div>
                                    )}
                                    {el.type === 'image' && (
                                        <img src={el.content} style={{
                                            width: el.width, height: el.height, objectFit: 'cover',
                                            border: `${el.borderWidth || 0}px ${el.borderStyle || 'solid'} ${el.borderColor || 'transparent'}`,
                                            borderRadius: el.borderRadius || 0,
                                            boxShadow: `0 ${el.shadowBlur || 0}px ${el.shadowBlur || 0}px ${el.shadowColor || 'transparent'}`,
                                        }} draggable={false} />
                                    )}

                                    {isActive && (
                                        <>
                                            <div onPointerDown={(e) => handleActionDown(e, el.id, 'scale')} className="absolute -bottom-2.5 -right-2.5 w-5 h-5 bg-blue-500 rounded-full border-2 border-white shadow cursor-nwse-resize flex items-center justify-center text-white z-50">
                                                <Maximize2 size={10} />
                                            </div>
                                            <div onPointerDown={(e) => handleActionDown(e, el.id, 'rotate')} className="absolute -top-2.5 -right-2.5 w-5 h-5 bg-pink-500 rounded-full border-2 border-white shadow cursor-alias flex items-center justify-center text-white z-50">
                                                <RotateCw size={10} />
                                            </div>
                                        </>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="bg-white p-5 rounded-xl shadow w-full max-w-3xl" onPointerDown={e => e.stopPropagation()}>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <h3 className="text-sm font-bold text-slate-800 mb-4">Información General</h3>
                                <div className="space-y-3.5">
                                    <div>
                                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nombre Público</label>
                                        <input type="text" className="w-full border border-slate-200 rounded-lg p-2.5 text-sm font-bold text-slate-700 focus:border-blue-500 focus:outline-none transition" value={formData.campaign_name} onChange={e => setFormData({...formData, campaign_name: e.target.value})} placeholder="Ej: Promo Verano IG" />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Cuenta Emisora Meta</label>
                                        <select className="w-full border border-slate-200 rounded-lg p-2.5 bg-white text-sm font-bold text-slate-700 focus:border-blue-500 focus:outline-none transition" value={formData.account_id} onChange={e => setFormData({...formData, account_id: e.target.value})}>
                                            <option value="">Seleccionar cuenta vinculada...</option>
                                            {accounts.map(a => <option key={a.id} value={a.id}>{a.platform.toUpperCase()} - {a.page_id}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Fecha de Caducación</label>
                                        <input type="datetime-local" className="w-full border border-slate-200 rounded-lg p-2.5 text-sm font-bold text-slate-700 focus:border-blue-500 focus:outline-none transition" value={formData.expires_at} onChange={e => setFormData({...formData, expires_at: e.target.value})} />
                                    </div>
                                    <div className="p-4 border border-slate-200 bg-slate-50 rounded-xl">
                                        <h4 className="font-bold text-slate-800 mb-3 text-xs">Plataformas de Publicación</h4>
                                        <div className="space-y-2.5">
                                            <label className="flex items-center gap-3 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={formData.publish_instagram}
                                                    onChange={e => setFormData({...formData, publish_instagram: e.target.checked})}
                                                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                                                />
                                                <span className="font-bold text-slate-700 text-xs">Instagram Feed</span>
                                            </label>
                                            <label className="flex items-center gap-3 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={formData.publish_facebook}
                                                    onChange={e => setFormData({...formData, publish_facebook: e.target.checked})}
                                                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                                                />
                                                <span className="font-bold text-slate-700 text-xs">Facebook Page</span>
                                            </label>
                                        </div>
                                    </div>
                                    <div className="p-4 border border-blue-100 bg-blue-50/30 rounded-xl">
                                        <h4 className="font-bold text-blue-800 mb-3 text-xs">Métodos de Entrega Checkout</h4>
                                        <label className="flex items-center gap-3 mb-2.5 cursor-pointer">
                                            <div className={`w-5 h-5 rounded flex items-center justify-center border-2 ${formData.allow_shipping ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                                                {formData.allow_shipping && <X size={12} className="text-white" onClick={(e) => { e.preventDefault(); setFormData({...formData, allow_shipping: false})}} />}
                                                {!formData.allow_shipping && <input type="checkbox" className="opacity-0 absolute w-5 h-5 cursor-pointer" onChange={e => setFormData({...formData, allow_shipping: e.target.checked})} />}
                                            </div>
                                            <span className="font-bold text-slate-700 text-xs">Habilitar Envío a Domicilio</span>
                                        </label>
                                        <label className="flex items-center gap-3 cursor-pointer">
                                            <div className={`w-5 h-5 rounded flex items-center justify-center border-2 ${formData.allow_pickup ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                                                {formData.allow_pickup && <X size={12} className="text-white" onClick={(e) => { e.preventDefault(); setFormData({...formData, allow_pickup: false})}} />}
                                                {!formData.allow_pickup && <input type="checkbox" className="opacity-0 absolute w-5 h-5 cursor-pointer" onChange={e => setFormData({...formData, allow_pickup: e.target.checked})} />}
                                            </div>
                                            <span className="font-bold text-slate-700 text-xs">Habilitar Retiro en Tienda</span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-sm font-bold text-rose-600 mb-3">Parametrización Promocional & Cupos</h3>
                                <p className="text-[10px] text-slate-500 mb-3 font-medium leading-relaxed">El precio estético del diseñador es decorativo. <span className="font-bold text-slate-800">El precio oficial</span> que se cobrará se define aquí.</p>

                                <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                                    {formData.items.map((item: any, index: number) => (
                                        <div key={index} className="p-3 border border-slate-200 rounded-xl bg-slate-50">
                                            <div className="flex justify-between items-start mb-2.5 border-b border-slate-200 pb-2">
                                                <div>
                                                    <p className="font-bold text-xs text-slate-800">{item.name}</p>
                                                    <p className="text-[9px] font-mono text-slate-400">SKU: {item.sku}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[9px] font-bold text-slate-400 uppercase">Val. ERP</p>
                                                    <p className="text-[11px] font-bold line-through text-slate-400">{formatCost(item.original_price)}</p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2.5">
                                                <div>
                                                    <label className="text-[9px] font-bold tracking-widest text-slate-500 block mb-0.5">Precio Promo</label>
                                                    <div className="relative">
                                                        <span className="absolute left-2.5 top-2 font-bold text-slate-400 text-xs">$</span>
                                                        <input
                                                            type="number"
                                                            value={item.price_override}
                                                            onChange={e => handleItemOverrideChange(item.article_id, 'price_override', Number(e.target.value))}
                                                            className="w-full bg-white border border-slate-200 rounded-lg p-1.5 pl-6 font-bold text-rose-600 text-xs focus:border-rose-500 focus:outline-none"
                                                        />
                                                    </div>
                                                </div>
                                                <div>
                                                    <label className="text-[9px] font-bold tracking-widest text-slate-500 block mb-0.5">Cupo (Ud)</label>
                                                    <input
                                                        type="number"
                                                        value={item.allocated_quota}
                                                        onChange={e => handleItemOverrideChange(item.article_id, 'allocated_quota', Number(e.target.value))}
                                                        className="w-full bg-white border border-slate-200 rounded-lg p-1.5 font-bold text-slate-700 text-xs focus:border-blue-500 focus:outline-none"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {formData.items.length === 0 && <p className="text-xs font-bold text-slate-400 italic py-4 text-center">No has agregado productos al lienzo.</p>}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {step === 1 && (
                <div className="lg:w-72 border-t lg:border-t-0 lg:border-l border-slate-100 bg-white flex flex-col z-10 shrink-0 overflow-y-auto max-h-[300px] lg:max-h-none" onPointerDown={e => e.stopPropagation()}>
                    <div className="p-3 border-b border-slate-100 bg-slate-50 shrink-0">
                        <h3 className="font-bold text-slate-800 flex items-center gap-2 text-xs"><SlidersHorizontal size={14} className="text-blue-600"/> Inspector</h3>
                    </div>
                    {activeElement ? (
                        <div className="p-3 space-y-4">
                            {(activeElement.type === 'text' || activeElement.type === 'sticker') && (
                                <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1.5 block">Contenido</label>
                                    <input type="text" value={activeElement.content} onChange={e => updateActiveElement({ content: e.target.value })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none border border-transparent focus:border-blue-500 transition" />
                                </div>
                            )}

                            {(activeElement.type === 'text' || activeElement.type === 'sticker') && (
                                <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1.5 block">Tipografía</label>
                                    <select value={activeElement.fontFamily || 'Inter'} onChange={e => updateActiveElement({ fontFamily: e.target.value })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none border border-transparent focus:border-blue-500 transition">
                                        <option value="Inter">Inter</option>
                                        <option value="Roboto">Roboto</option>
                                        <option value="Courier New">Courier</option>
                                        <option value="Times New Roman">Times</option>
                                        <option value="Arial Black">Arial Black</option>
                                        <option value="Impact">Impact</option>
                                    </select>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2">
                                {(activeElement.type === 'text' || activeElement.type === 'sticker') && (
                                <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1 block">Tamaño</label>
                                    <input type="number" value={activeElement.fontSize || 16} onChange={e => updateActiveElement({ fontSize: Number(e.target.value) })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none" />
                                </div>
                                )}
                                <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1 block">Rotación</label>
                                    <input type="number" value={activeElement.rotation || 0} onChange={e => updateActiveElement({ rotation: Number(e.target.value) })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none" />
                                </div>
                            </div>

                            {activeElement.type === 'image' && (
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1 block">Ancho</label>
                                        <input type="number" value={activeElement.width || 100} onChange={e => updateActiveElement({ width: Number(e.target.value) })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none" />
                                    </div>
                                    <div>
                                        <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1 block">Alto</label>
                                        <input type="number" value={activeElement.height || 100} onChange={e => updateActiveElement({ height: Number(e.target.value) })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none" />
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1.5 block">Colores</label>
                                <div className="space-y-2">
                                    {(activeElement.type === 'text' || activeElement.type === 'sticker') && (
                                        <div className="flex items-center gap-2">
                                            <input type="color" value={activeElement.color || '#000000'} onChange={e => updateActiveElement({ color: e.target.value })} className="w-7 h-7 rounded shrink-0 cursor-pointer" />
                                            <span className="text-[10px] font-bold text-slate-600">Texto</span>
                                        </div>
                                    )}
                                    {activeElement.type === 'sticker' && (
                                        <div className="flex items-center gap-2">
                                            <input type="color" value={activeElement.bgColor || '#000000'} onChange={e => updateActiveElement({ bgColor: e.target.value })} className="w-7 h-7 rounded shrink-0 cursor-pointer" />
                                            <span className="text-[10px] font-bold text-slate-600">Fondo</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {(activeElement.type === 'image' || activeElement.type === 'sticker') && (
                                <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1.5 block">Bordes</label>
                                    <div className="grid grid-cols-2 gap-2 mb-2">
                                        <div>
                                            <span className="text-[8px] text-slate-500 font-bold block mb-0.5">Grosor</span>
                                            <input type="number" value={activeElement.borderWidth || 0} onChange={e => updateActiveElement({ borderWidth: Number(e.target.value) })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none" />
                                        </div>
                                        <div>
                                            <span className="text-[8px] text-slate-500 font-bold block mb-0.5">Radio</span>
                                            <input type="number" value={activeElement.borderRadius || 0} onChange={e => updateActiveElement({ borderRadius: Number(e.target.value) })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none" />
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input type="color" value={activeElement.borderColor || '#000000'} onChange={e => updateActiveElement({ borderColor: e.target.value })} className="w-7 h-7 rounded shrink-0 cursor-pointer" />
                                        <span className="text-[10px] font-bold text-slate-600">Color Borde</span>
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="text-[9px] font-bold uppercase text-slate-400 tracking-widest mb-1.5 block">Sombra</label>
                                <div className="grid grid-cols-2 gap-2 mb-2">
                                    <div>
                                        <span className="text-[8px] text-slate-500 font-bold block mb-0.5">Difuminado</span>
                                        <input type="number" value={activeElement.shadowBlur || 0} onChange={e => updateActiveElement({ shadowBlur: Number(e.target.value) })} className="w-full bg-slate-100 p-1.5 rounded text-xs font-bold outline-none" />
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <input type="color" value={activeElement.shadowColor?.startsWith('rgba') ? '#000000' : activeElement.shadowColor || '#000000'} onChange={e => updateActiveElement({ shadowColor: e.target.value })} className="w-7 h-7 rounded shrink-0 cursor-pointer" />
                                    <span className="text-[10px] font-bold text-slate-600">Color</span>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-slate-100">
                                <button onClick={deleteActiveElement} className="flex items-center justify-center gap-1.5 w-full p-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-lg transition text-xs">
                                    <Trash2 size={14} /> Eliminar
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="p-6 text-center flex flex-col items-center justify-center text-slate-400 h-full">
                            <Layers size={28} className="mb-2 opacity-20" />
                            <p className="text-[11px] font-medium">Toca un elemento en el lienzo para editarlo</p>
                        </div>
                    )}
                </div>
            )}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 flex justify-between bg-white shrink-0 items-center">
            {step === 2 ? (
                <button onClick={() => setStep(1)} className="px-4 py-2 text-slate-500 font-bold hover:bg-slate-100 rounded-lg transition text-xs">
                    Volver al Diseño
                </button>
            ) : <div/>}

            {step === 1 ? (
                <button
                  onClick={() => { setActiveId(null); setStep(2); }}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm font-bold text-xs transition active:scale-95 disabled:opacity-50 disabled:active:scale-100"
                  disabled={formData.items.length === 0}
                >
                    Continuar Configuraciones
                </button>
            ) : (
                <button onClick={handleSave} className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg shadow-sm flex items-center font-bold text-xs transition active:scale-95">
                    <Save size={14} className="mr-1.5" />
                    Lanzar Campaña
                </button>
            )}
        </div>
      </div>
    </div>
  );
}
