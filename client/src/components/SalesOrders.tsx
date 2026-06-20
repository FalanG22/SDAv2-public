import { useState, useEffect, useRef } from 'react';
import { api, extractRows } from '../services/api';
import { Search, Trash2, User, CreditCard, X, Package, Box as BoxIcon, CheckCircle, Plus, ChevronRight, ClipboardList, Printer, Ban, Pencil, Lock, Receipt } from 'lucide-react';
import { useToast } from './Toast';
import { CircularProgress } from '@mui/material';
import PrintableInvoice from './PrintableInvoice';

type WarehouseStockRow = {
    warehouse_id: number;
    warehouse_name: string;
    quantity: number;
    physical_quantity: number;
    reserved_quantity: number;
};

const parseStockByWarehouse = (product: any): WarehouseStockRow[] => {
    const raw = product?.stock_by_warehouse;
    let list: any[] = [];
    if (Array.isArray(raw)) list = raw;
    else if (typeof raw === 'string') {
        try { list = JSON.parse(raw); } catch { list = []; }
    }
    return list
        .map((w) => ({
            warehouse_id: Number(w.warehouse_id),
            warehouse_name: w.warehouse_name || `Depósito #${w.warehouse_id}`,
            quantity: Number(w.quantity) || 0,
            physical_quantity: Number(w.physical_quantity ?? w.quantity) || 0,
            reserved_quantity: Number(w.reserved_quantity) || 0,
        }))
        .filter((w) => w.warehouse_id && (w.quantity > 0 || w.physical_quantity > 0));
};

const isInvoiced = (order: any) => order?.status === 'invoiced' || order?.sale_id != null;

const canCancelOrder = (status: string) =>
    !['invoiced', 'cancelled', 'completed'].includes(status);

const isPickedOrder = (status: string) => status === 'picked';

const isServiceProduct = (product: any) =>
    product?.comportamiento === 'Servicio' || product?.origin === 'Insumo';

const SalesOrders = () => {
    const [view, setView] = useState<'create' | 'list'>('create');
    const [selectedOrderDetails, setSelectedOrderDetails] = useState<any>(null);
    const [printSaleId, setPrintSaleId] = useState<number | null>(null);
    const [query, setQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [customerQuery, setCustomerQuery] = useState('');
    const [customerResults, setCustomerResults] = useState<any[]>([]);
    const [orders, setOrders] = useState<any[]>([]);
    const [loadingOrders, setLoadingOrders] = useState(false);
    const [cart, setCart] = useState<any[]>([]);
    const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
    const [notes, setNotes] = useState('');
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showCustomerModal, setShowCustomerModal] = useState(false);
    const [paymentType, setPaymentType] = useState('CASH');
    const [montoPagado, setMontoPagado] = useState('');
    const [noIdRequired, setNoIdRequired] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isFacturandoId, setIsFacturandoId] = useState<number | null>(null);
    const [isCancellingId, setIsCancellingId] = useState<number | null>(null);
    const [editMode, setEditMode] = useState(false);
    const [editCart, setEditCart] = useState<any[]>([]);
    const [editNotes, setEditNotes] = useState('');
    const [editQuery, setEditQuery] = useState('');
    const [editSearchResults, setEditSearchResults] = useState<any[]>([]);
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    const [dispatchWarehouseId, setDispatchWarehouseId] = useState<number | ''>('');
    const [warehouses, setWarehouses] = useState<any[]>([]);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const { showToast } = useToast();

    useEffect(() => {
        if (query.length >= 3) {
            const delayDebounceFn = setTimeout(() => performSearch(query), 300);
            return () => clearTimeout(delayDebounceFn);
        } else {
            setSearchResults([]);
        }
    }, [query]);

    useEffect(() => {
        if (customerQuery.length >= 2) {
            const delayDebounceFn = setTimeout(async () => {
                try {
                    const response = await api.get(`/customers/search?q=${encodeURIComponent(customerQuery)}`);
                    setCustomerResults(response.data || []);
                } catch (err) { console.error(err); }
            }, 300);
            return () => clearTimeout(delayDebounceFn);
        }
    }, [customerQuery]);

    useEffect(() => {
        if (editQuery.length >= 3) {
            const t = setTimeout(async () => {
                try {
                    const res = await api.get(`/articles/search?q=${encodeURIComponent(editQuery)}`);
                    setEditSearchResults(res.data || []);
                } catch { setEditSearchResults([]); }
            }, 300);
            return () => clearTimeout(t);
        }
        setEditSearchResults([]);
    }, [editQuery]);

    useEffect(() => {
        if (view === 'list') {
            fetchOrders();
        }
    }, [view]);

    useEffect(() => {
        const loadWarehouses = async () => {
            try {
                const res = await api.get('/warehouses');
                setWarehouses(res.data || []);
                const ptWh = res.data?.find((w: any) => w.type === 'PT' || w.type === 'Ventas');
                if (ptWh) setDispatchWarehouseId(ptWh.id);
            } catch (e) { console.error(e); }
        };
        loadWarehouses();
    }, []);

    const performSearch = async (searchTerm: string) => {
        try {
            const results = await api.get(`/articles/search?q=${encodeURIComponent(searchTerm)}`);
            setSearchResults(results.data || []);
        } catch (error) { console.error(error); }
    };

    const fetchOrders = async () => {
        setLoadingOrders(true);
        try {
            const res = await api.get('/sales-orders');
            setOrders(extractRows(res.data));
        } catch (error) {
            showToast('Error al cargar pedidos', 'error');
        } finally {
            setLoadingOrders(false);
        }
    };

    const addToCart = (product: any, warehouse?: WarehouseStockRow) => {
        if (!product.variant_id) {
            showToast('Este ítem no admite pedidos por variante', 'warning');
            return;
        }
        const service = isServiceProduct(product);
        const whStocks = parseStockByWarehouse(product);

        let selectedWh = warehouse;
        if (!service) {
            if (!selectedWh && dispatchWarehouseId) {
                selectedWh = whStocks.find((w) => w.warehouse_id === Number(dispatchWarehouseId));
            }
            if (!selectedWh) selectedWh = whStocks[0];
            if (!selectedWh) {
                showToast('Sin stock en ningún depósito para este artículo', 'error');
                return;
            }
        }

        const price = Number(product.retailprice) || 0;
        const displaySku = product.comportamiento === 'Matrical'
            ? `${product.sku}-${product.color_code}-${product.size_code}`
            : (product.barcode || product.sku);
        const cartKey = service
            ? `svc-${product.variant_id}`
            : `${product.variant_id}-${selectedWh!.warehouse_id}`;
        const maxStock = service ? Infinity : selectedWh!.quantity;

        const existingLine = cart.find((item) => item.cartKey === cartKey);
        if (existingLine) {
            if (!service && existingLine.qty >= maxStock) {
                showToast(`Stock máximo en depósito: ${maxStock}`, 'warning');
                return;
            }
        }

        setCart(prev => {
            const existing = prev.find((item) => item.cartKey === cartKey);
            if (existing) {
                const newQty = Math.min(existing.qty + 1, maxStock);
                return prev.map((item) =>
                    item.cartKey === cartKey ? { ...item, qty: newQty } : item
                );
            }
            return [...prev, {
                cartKey,
                id: product.id,
                variant_id: product.variant_id,
                sku: displaySku,
                name: product.name,
                qty: 1,
                price,
                warehouse_id: service ? null : selectedWh!.warehouse_id,
                warehouse_name: service ? null : selectedWh!.warehouse_name,
                maxStock,
                isService: service,
                stockByWarehouse: whStocks,
            }];
        });
        setQuery('');
        setSearchResults([]);
        if (searchInputRef.current) searchInputRef.current.focus();
    };

    const setCartItemQty = (cartKey: string, newQty: number) => {
        if (newQty < 1) return;
        setCart(prev => prev.map(item => {
            if (item.cartKey !== cartKey) return item;
            const capped = item.isService ? newQty : Math.min(newQty, item.maxStock);
            if (!item.isService && capped < newQty) {
                showToast(`Máximo ${item.maxStock} u. en ${item.warehouse_name}`, 'warning');
            }
            return { ...item, qty: capped };
        }));
    };

    const setCartItemWarehouse = (cartKey: string, warehouseId: number) => {
        setCart(prev => {
            const item = prev.find((i) => i.cartKey === cartKey);
            if (!item) return prev;
            const wh = item.stockByWarehouse?.find((w: WarehouseStockRow) => w.warehouse_id === warehouseId);
            if (!wh) return prev;
            const newKey = `${item.variant_id}-${warehouseId}`;
            const duplicate = prev.find((i) => i.cartKey === newKey && i.cartKey !== cartKey);
            if (duplicate) {
                showToast('Ya existe una línea para ese depósito. Ajuste la cantidad allí.', 'warning');
                return prev;
            }
            const newQty = Math.min(item.qty, wh.quantity);
            return prev.map((i) =>
                i.cartKey === cartKey
                    ? {
                        ...i,
                        cartKey: newKey,
                        warehouse_id: wh.warehouse_id,
                        warehouse_name: wh.warehouse_name,
                        maxStock: wh.quantity,
                        qty: newQty,
                    }
                    : i
            );
        });
    };

    const total = cart.reduce((acc, item) => acc + (item.price * item.qty), 0);

    const handleConfirmOrder = async () => {
        if (!selectedCustomer) {
            showToast('Debe seleccionar un cliente', 'error');
            return;
        }
        
        // Fiscal validation
        if (!noIdRequired && (!selectedCustomer.taxid || selectedCustomer.taxid.length < 7)) {
            showToast('Debe ingresar un DNI/CUIT o marcar "No lleva DNI/CUIT"', 'error');
            return;
        }

        if (cart.length === 0) return;

        for (const item of cart) {
            if (!item.isService && !item.warehouse_id) {
                showToast(`Seleccione depósito para: ${item.name}`, 'error');
                return;
            }
            if (!item.isService && item.qty > item.maxStock) {
                showToast(`${item.name}: cantidad supera stock en ${item.warehouse_name}`, 'error');
                return;
            }
        }
        
        setIsSubmitting(true);
        try {
            const amountPaidNum = parseFloat(montoPagado) || 0;
            const res = await api.post('/sales-orders', {
                customer_id: selectedCustomer.id,
                notes: notes,
                items: cart.map(i => ({
                    variant_id: i.variant_id,
                    quantity: i.qty,
                    unit_price: i.price,
                    warehouse_id: i.warehouse_id || null,
                })),
                total: total,
                payment_method: paymentType === 'CASH' ? 'Efectivo' : (paymentType === 'MP_QR' ? 'MercadoPago' : 'CuentaCorriente'),
                amount_paid: amountPaidNum,
                delivery_method: 'delivery',
                dispatch_warehouse_id: dispatchWarehouseId || null
            });
            const stockInfo = res.data?.stock?.[0];
            const stockMsg = stockInfo
                ? ` Reserva: fís.${stockInfo.physical} → disp.${stockInfo.available} (res.${stockInfo.committed})`
                : '';
            showToast(`Pedido #${res.data.id} creado.${stockMsg}`, 'success');
            setCart([]);
            setSelectedCustomer(null);
            setShowPaymentModal(false);
            setNotes('');
            setMontoPagado('');
            setNoIdRequired(false);
            fetchOrders();
            // Automatically switch back to list view to see it
            setView('list');
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al confirmar pedido', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleInvoice = async (orderId: number) => {
        if (!confirm('¿Seguro que desea facturar este pedido con AFIP?')) return;
        setIsFacturandoId(orderId);
        try {
            await api.post(`/sales-orders/${orderId}/invoice`, { isElectronicInvoice: true });
            showToast('¡Pedido facturado correctamente!', 'success');
            fetchOrders();
            if (selectedOrderDetails && selectedOrderDetails.id === orderId) {
                handleViewDetails(orderId);
            }
        } catch (error: any) {
            showToast(error.response?.data?.error || 'Error al facturar', 'error');
        } finally {
            setIsFacturandoId(null);
        }
    };

    const handleReceipt = async (orderId: number) => {
        if (!confirm('¿Crear Recibo X (no fiscal) para este pedido?')) return;
        setIsFacturandoId(orderId);
        try {
            await api.post(`/sales-orders/${orderId}/receipt`);
            showToast('¡Recibo creado correctamente!', 'success');
            fetchOrders();
            if (selectedOrderDetails && selectedOrderDetails.id === orderId) {
                handleViewDetails(orderId);
            }
        } catch (error: any) {
            showToast(error.response?.data?.error || 'Error al crear recibo', 'error');
        } finally {
            setIsFacturandoId(null);
        }
    };

    const handleCancelOrder = async (orderId: number, status?: string) => {
        const picked = status ? isPickedOrder(status) : false;
        const msg = picked
            ? '¿Cancelar este pedido preparado?\n\nSe revertirá el picking WMS (mercadería vuelve a ubicación) y se liberará la reserva.'
            : '¿Cancelar este pedido? Se liberará el stock reservado (el stock físico no cambia).';
        if (!confirm(msg)) return;
        setIsCancellingId(orderId);
        try {
            const res = await api.put(`/sales-orders/${orderId}/cancel`);
            showToast(res.data?.message || 'Pedido cancelado.', 'success');
            fetchOrders();
            if (selectedOrderDetails?.id === orderId) {
                setSelectedOrderDetails(null);
                setEditMode(false);
            }
        } catch (error: any) {
            showToast(error.response?.data?.error || 'Error al cancelar pedido', 'error');
        } finally {
            setIsCancellingId(null);
        }
    };

    const startEditOrder = () => {
        if (!selectedOrderDetails?.editable) return;
        setEditCart(
            (selectedOrderDetails.items || []).map((item: any) => ({
                id: item.id,
                variant_id: item.variant_id,
                sku: item.sku,
                name: item.article_name,
                qty: Number(item.quantity),
                price: Number(item.unit_price),
                warehouse_id: item.warehouse_id,
                warehouse_name: item.warehouse_name,
            }))
        );
        setEditNotes(selectedOrderDetails.notes || '');
        setEditMode(true);
    };

    const addToEditCart = (product: any, warehouse?: WarehouseStockRow) => {
        if (!product.variant_id) return;
        const whId = warehouse?.warehouse_id || dispatchWarehouseId || selectedOrderDetails?.dispatch_warehouse_id;
        const available = warehouse?.quantity ?? Number(product.stock || 0);
        if (!isServiceProduct(product) && available <= 0) {
            showToast('Sin stock disponible en ese depósito', 'warning');
            return;
        }
        setEditCart(prev => {
            const idx = prev.findIndex(i => i.variant_id === product.variant_id && i.warehouse_id === whId);
            if (idx >= 0) {
                const next = [...prev];
                next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
                return next;
            }
            return [...prev, {
                variant_id: product.variant_id,
                sku: product.comportamiento === 'Matrical'
                    ? `${product.sku}-${product.color_code}-${product.size_code}`
                    : (product.barcode || product.sku),
                name: product.name,
                qty: 1,
                price: Number(product.retailprice || 0),
                warehouse_id: whId,
                warehouse_name: warehouse?.warehouse_name,
            }];
        });
        setEditQuery('');
        setEditSearchResults([]);
    };

    const handleSaveEdit = async () => {
        if (!selectedOrderDetails || editCart.length === 0) {
            showToast('El pedido debe tener al menos un artículo', 'warning');
            return;
        }
        setIsSavingEdit(true);
        try {
            await api.put(`/sales-orders/${selectedOrderDetails.id}`, {
                notes: editNotes,
                dispatch_warehouse_id: selectedOrderDetails.dispatch_warehouse_id || dispatchWarehouseId || null,
                items: editCart.map(i => ({
                    variant_id: i.variant_id,
                    quantity: i.qty,
                    unit_price: i.price,
                    warehouse_id: i.warehouse_id || null,
                })),
            });
            showToast('Pedido actualizado. Reservas recalculadas.', 'success');
            setEditMode(false);
            await handleViewDetails(selectedOrderDetails.id);
            fetchOrders();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al modificar pedido', 'error');
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleViewDetails = async (orderId: number) => {
        try {
            const res = await api.get(`/sales-orders/${orderId}`);
            const data = res.data;
            setSelectedOrderDetails({
                ...data,
                items: Array.isArray(data?.items) ? data.items : [],
            });
            setEditMode(false);
            setEditQuery('');
            setEditSearchResults([]);
        } catch (error: any) {
            const msg = error.response?.data?.error || 'Error al cargar detalles del pedido';
            showToast(msg, 'error');
        }
    };

    return (
        <div className="h-[calc(100vh-120px)] flex flex-col bg-slate-50 rounded-xl overflow-hidden border border-slate-200">
            {/* Header */}
            <div className="bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between text-white shadow z-10">
                <div className="flex items-center gap-3">
                    <div className="bg-blue-600 p-2 rounded-lg shadow shadow-blue-500/20">
                        <ClipboardList size={18} />
                    </div>
                    <div>
                        <h1 className="text-lg font-bold">Pedidos de Venta</h1>
                        <div className="flex gap-1 mt-0.5">
                            <button 
                                onClick={() => setView('create')}
                                className={`px-1.5 py-0.5 rounded text-[7px] font-bold uppercase tracking-widest transition ${view === 'create' ? 'bg-white text-slate-900' : 'bg-white/10 text-white/40'}`}
                            >
                                Carga de Pedido
                            </button>
                            <button 
                                onClick={() => setView('list')}
                                className={`px-1.5 py-0.5 rounded text-[7px] font-bold uppercase tracking-widest transition ${view === 'list' ? 'bg-white text-slate-900' : 'bg-white/10 text-white/40'}`}
                            >
                                Gestión de Pedidos
                            </button>
                        </div>
                    </div>
                </div>

                {view === 'create' && (
                    <div className="flex-1 max-w-lg relative group mx-2">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
                        <input
                            ref={searchInputRef}
                            className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-800 border border-transparent focus:border-blue-500 focus:bg-slate-900 outline-none transition-all font-medium text-xs text-slate-200"
                            placeholder="Buscar producto por nombre o SKU..."
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                        {query.length >= 3 && searchResults.length > 0 && (
                            <div className="absolute top-full mt-1 w-full bg-white rounded-lg shadow-lg border border-slate-200 z-[100] max-h-80 overflow-y-auto">
                            {searchResults.map(res => {
                                const displaySku = res.comportamiento === 'Matrical'
                                    ? `${res.sku}-${res.color_code}-${res.size_code}`
                                    : (res.barcode || res.sku);
                                const whStocks = parseStockByWarehouse(res);
                                const service = isServiceProduct(res);
                                return (
                                <div key={res.id} className="p-3 border-b last:border-none hover:bg-slate-50">
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="flex flex-col text-slate-800 text-left min-w-0">
                                            <span className="font-bold text-xs">{res.name}</span>
                                            <span className="text-[9px] text-slate-400 font-mono">SKU: {displaySku}</span>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <span className="block font-bold text-blue-600 text-xs">${Number(res.retailprice || 0).toLocaleString()}</span>
                                            <span className="text-[9px] font-bold text-slate-500 uppercase">Total: {Number(res.stock || 0)}</span>
                                        </div>
                                    </div>
                                    {service ? (
                                        <button
                                            type="button"
                                            onClick={() => addToCart(res)}
                                            className="mt-2 w-full py-1.5 text-[9px] font-bold uppercase tracking-wider bg-blue-600 text-white rounded-md hover:bg-blue-700"
                                        >
                                            Agregar (servicio)
                                        </button>
                                    ) : whStocks.length > 0 ? (
                                        <div className="mt-2 space-y-1">
                                            <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest text-left">Stock por depósito</p>
                                            {whStocks.map((wh) => (
                                                <button
                                                    key={wh.warehouse_id}
                                                    type="button"
                                                    onClick={() => addToCart(res, wh)}
                                                    className="w-full flex justify-between items-center px-2 py-1.5 rounded-md border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50 text-left transition"
                                                >
                                                    <span className="text-[10px] font-bold text-slate-700 truncate pr-2">{wh.warehouse_name}</span>
                                                    <span className="text-[10px] font-mono font-bold text-emerald-700 shrink-0">
                                                        disp. {wh.quantity}
                                                        <span className="text-slate-400 font-normal">
                                                            {' '}(fís. {wh.physical_quantity}
                                                            {wh.reserved_quantity > 0 && `, res. ${wh.reserved_quantity}`})
                                                        </span>
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="mt-2 text-[9px] font-bold text-red-500 uppercase text-left">Sin stock en depósitos</p>
                                    )}
                                </div>
                                );
                            })}
                            </div>
                        )}
                    </div>
                )}

                <div className="flex items-center gap-2">
                   {selectedCustomer && view === 'create' ? (
                        <div className="bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg flex items-center gap-2">
                           <div className="w-7 h-7 bg-emerald-500 rounded-lg flex items-center justify-center text-[10px] font-bold">
                               {selectedCustomer.name[0].toUpperCase()}
                           </div>
                           <div className="flex flex-col text-left">
                               <span className="text-[10px] font-bold text-emerald-500 uppercase">{selectedCustomer.name}</span>
                               <span className="text-[8px] text-slate-500">{selectedCustomer.taxid}</span>
                           </div>
                           <button onClick={() => setSelectedCustomer(null)} className="text-slate-500 hover:text-white transition"><X size={12}/></button>
                       </div>
                   ) : view === 'create' && (
                        <button onClick={() => setShowCustomerModal(true)} className="bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition border border-white/5">
                            <User size={13} /> CLIENTE
                       </button>
                   )}
                </div>
            </div>

            <div className="flex-1 flex overflow-hidden">
                {view === 'create' ? (
                    <>
                        {/* Cart Area */}
                        <div className="flex-1 flex flex-col bg-white">
                            <div className="flex-1 overflow-y-auto p-4 space-y-2 font-medium">
                                {cart.length === 0 && (
                                    <div className="h-full flex flex-col items-center justify-center opacity-20">
                                        <Package size={28} strokeWidth={1.5} className="text-slate-300"/>
                                        <p className="text-xs font-bold mt-3 text-slate-400 uppercase tracking-widest">Carrito Vacío</p>
                                    </div>
                                )}
                                {cart.map(item => (
                                    <div key={item.cartKey} className="flex flex-col gap-2 p-3 bg-slate-50 rounded-lg border border-slate-100 group animate-in slide-in-from-left-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-9 h-9 bg-white rounded-lg flex items-center justify-center border border-slate-200 shrink-0">
                                                    <BoxIcon size={14} className="text-slate-400" />
                                                </div>
                                                <div className="text-left min-w-0">
                                                    <h4 className="font-bold text-slate-800 text-xs truncate">{item.name}</h4>
                                                    <p className="text-[9px] text-slate-400 font-mono">SKU: {item.sku}</p>
                                                    {!item.isService && (
                                                        <div className="mt-1 flex flex-wrap items-center gap-1">
                                                            <select
                                                                value={item.warehouse_id ?? ''}
                                                                onChange={(e) => setCartItemWarehouse(item.cartKey, Number(e.target.value))}
                                                                className="text-[9px] font-bold border border-slate-200 rounded px-1 py-0.5 bg-white text-slate-700 max-w-[140px]"
                                                            >
                                                                {(item.stockByWarehouse || []).map((wh: WarehouseStockRow) => (
                                                                    <option key={wh.warehouse_id} value={wh.warehouse_id}>
                                                                        {wh.warehouse_name} ({wh.quantity})
                                                                    </option>
                                                                ))}
                                                            </select>
                                                            <span className="text-[8px] font-bold text-emerald-700 uppercase">
                                                                disp. máx. {item.maxStock} u.
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-4 shrink-0">
                                                <div className="flex items-center gap-1.5">
                                                    <button onClick={() => setCartItemQty(item.cartKey, item.qty - 1)} className="w-7 h-7 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 transition text-xs">-</button>
                                                    <span className={`font-bold w-6 text-center text-xs ${item.qty >= item.maxStock && !item.isService ? 'text-amber-600' : 'text-blue-600'}`}>{item.qty}</span>
                                                    <button
                                                        onClick={() => setCartItemQty(item.cartKey, item.qty + 1)}
                                                        disabled={!item.isService && item.qty >= item.maxStock}
                                                        className="w-7 h-7 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 transition text-xs disabled:opacity-40"
                                                    >+</button>
                                                </div>
                                                <div className="text-right w-20">
                                                    <span className="block text-[10px] text-slate-400 font-bold">${item.price.toLocaleString()}</span>
                                                    <span className="block font-bold text-slate-800 text-xs">${(item.price * item.qty).toLocaleString()}</span>
                                                </div>
                                                <button onClick={() => setCart(prev => prev.filter(i => i.cartKey !== item.cartKey))} className="text-slate-300 hover:text-red-500 transition"><Trash2 size={14} /></button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="p-4 bg-slate-900 flex justify-between items-center text-white">
                                <div className="flex gap-6">
                                    <div>
                                        <span className="text-[9px] text-slate-500 font-bold uppercase tracking-widest block mb-0.5">Items</span>
                                        <span className="text-lg font-bold">{cart.length}</span>
                                    </div>
                                    <div>
                                        <span className="text-[9px] text-slate-500 font-bold uppercase tracking-widest block mb-0.5">Unidades</span>
                                        <span className="text-lg font-bold">{cart.reduce((a, b) => a + b.qty, 0)}</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="text-[9px] text-blue-400 font-bold uppercase tracking-widest block mb-0.5">Total del Pedido</span>
                                    <span className="text-lg font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent font-mono tracking-tight">
                                        ${total.toLocaleString('es-AR', {minimumFractionDigits: 2})}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Right Sidebar */}
                        <div className="w-72 bg-white border-l border-slate-200 p-4 flex flex-col gap-3">
                            <div className="flex-1 space-y-3 text-left">
                                <div className="space-y-1">
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Notas del Pedido</label>
                                    <textarea 
                                        value={notes}
                                        onChange={e => setNotes(e.target.value)}
                                        placeholder="Ej: Entregar por la tarde, frágil..."
                                        className="w-full h-24 p-3 bg-slate-50 border border-slate-200 rounded-lg resize-none text-xs outline-none focus:border-blue-500 transition-all font-medium"
                                    />
                                </div>

                                <div className="bg-blue-50/50 rounded-xl p-3 border border-blue-100">
                                    <h5 className="text-xs font-bold text-blue-600 mb-1.5 uppercase flex items-center gap-1.5">
                                        <Plus size={10}/> Resumen de Entrega
                                    </h5>
                                    <p className="text-xs text-blue-800 font-medium leading-relaxed">
                                        Al guardar se **reserva** el stock (disponible baja; físico no). El depósito descuenta al **facturar**.
                                    </p>
                                </div>
                            </div>

                            <button 
                                disabled={cart.length === 0 || !selectedCustomer}
                                onClick={() => setShowPaymentModal(true)}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:grayscale text-white rounded-lg font-bold text-xs shadow transition-all flex items-center justify-center active:scale-95"
                            >
                                GUARDAR PEDIDO
                            </button>
                            <button 
                                onClick={() => { if(confirm('¿Vaciar carrito?')) setCart([]); }}
                                className="w-full py-2 text-slate-400 hover:text-red-500 font-bold text-[10px] uppercase tracking-widest transition"
                            >
                                ANULAR CARGA
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="flex-1 bg-white p-5 overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-base font-bold text-slate-900">Historial de Pedidos</h2>
                            <button onClick={fetchOrders} className="text-blue-600 font-bold text-[10px] uppercase tracking-widest px-2.5 py-1.5 bg-blue-50 rounded-lg hover:bg-blue-100 transition">Sincronizar</button>
                        </div>

                        {loadingOrders ? (
                            <div className="flex justify-center py-12"><CircularProgress /></div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3">
                                {orders.map(order => (
                                    <div key={order.id} className="bg-slate-50 border border-slate-100 p-3 rounded-lg flex items-center justify-between group hover:border-blue-200 hover:bg-blue-50/20 transition-all">
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center border border-slate-200 shadow-sm text-blue-600 font-bold text-xs">
                                                #{order.id}
                                            </div>
                                            <div className="text-left">
                                                <h4 className="font-bold text-slate-900 text-xs leading-tight">{order.customer_name}</h4>
                                                <div className="flex gap-2 items-center mt-0.5">
                                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{new Date(order.created_at).toLocaleDateString()}</span>
                                                    <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                                        order.status === 'confirmed' ? 'bg-emerald-100 text-emerald-700' : 
                                                        isInvoiced(order) ? 'bg-blue-100 text-blue-700' :
                                                        order.status === 'picked' ? 'bg-purple-100 text-purple-700' :
                                                        order.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                                                        'bg-amber-100 text-amber-700'
                                                    }`}>
                                                        {order.status === 'confirmed' ? 'RESERVADO' : 
                                                         isInvoiced(order) ? 'FACTURADO AFIP' : 
                                                         order.status === 'picked' ? 'PREPARADO' :
                                                         order.status === 'cancelled' ? 'CANCELADO' :
                                                         order.status}
                                                    </span>
                                                    {order.invoice_number && (
                                                        <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                                            {order.invoice_number}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Total</p>
                                                <p className="text-xs font-bold text-slate-900">${Number(order.total).toLocaleString()}</p>
                                            </div>
                                            <div className="flex gap-1.5 flex-wrap justify-end">
                                                {!isInvoiced(order) && canCancelOrder(order.status) && (
                                                    <button
                                                        onClick={() => handleCancelOrder(order.id, order.status)}
                                                        disabled={isCancellingId === order.id}
                                                        className="bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 disabled:opacity-50 px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest flex items-center gap-1.5 transition"
                                                    >
                                                        {isCancellingId === order.id ? (
                                                            <><CircularProgress size={12} color="inherit"/> ...</>
                                                        ) : (
                                                            <><Ban size={12}/> CANCELAR</>
                                                        )}
                                                    </button>
                                                )}
                                                {!isInvoiced(order) && order.status !== 'cancelled' && (
                                                    <>
                                                        <button 
                                                            onClick={() => handleInvoice(order.id)}
                                                            disabled={isFacturandoId === order.id}
                                                            className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:grayscale text-white px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest shadow flex items-center gap-1.5 transition active:scale-95"
                                                        >
                                                            {isFacturandoId === order.id ? (
                                                                <><CircularProgress size={12} color="inherit"/> PROCESANDO...</>
                                                            ) : (
                                                                <><CreditCard size={12}/> FACTURAR AFIP</>
                                                            )}
                                                        </button>
                                                        <button 
                                                            onClick={() => handleReceipt(order.id)}
                                                            disabled={isFacturandoId === order.id}
                                                            className="bg-slate-700 hover:bg-slate-800 disabled:opacity-50 disabled:grayscale text-white px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest shadow flex items-center gap-1.5 transition active:scale-95"
                                                        >
                                                            {isFacturandoId === order.id ? (
                                                                <><CircularProgress size={12} color="inherit"/> PROCESANDO...</>
                                                            ) : (
                                                                <><Receipt size={12}/> RECIBO X</>
                                                            )}
                                                        </button>
                                                    </>
                                                )}
                                                <button 
                                                    onClick={() => handleViewDetails(order.id)}
                                                    className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-500 hover:text-blue-600 hover:border-blue-200 transition font-bold text-[10px] uppercase tracking-widest flex items-center gap-1.5"
                                                >
                                                    <ClipboardList size={12}/> DETALLES
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {orders.length === 0 && (
                                    <div className="py-12 text-center opacity-30">
                                        <Package size={32} className="mx-auto mb-3"/>
                                        <p className="font-bold uppercase text-[10px] tracking-widest">No hay pedidos registrados</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* CUSTOMER SELECTION MODAL */}
            {showCustomerModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[110] p-4">
                    <div className="bg-white w-full max-w-xl rounded-xl shadow-lg overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                            <h3 className="text-base font-bold text-slate-800">Seleccionar Cliente</h3>
                            <button onClick={() => setShowCustomerModal(false)} className="text-slate-400 hover:text-slate-600"><X size={16}/></button>
                        </div>
                        <div className="p-4">
                            <input
                                autoFocus
                                className="w-full p-2.5 bg-slate-100 border-none rounded-md font-bold text-slate-800 outline-none focus:ring-2 ring-blue-500/20 mb-3"
                                placeholder="Nombre o DNI..."
                                value={customerQuery}
                                onChange={e => setCustomerQuery(e.target.value)}
                            />
                            <div className="space-y-1.5 max-h-52 overflow-y-auto">
                                {customerResults.map(c => (
                                    <div 
                                        key={c.id} 
                                        onClick={() => { setSelectedCustomer(c); setShowCustomerModal(false); setCustomerQuery(''); }}
                                        className="p-3 hover:bg-blue-50 border rounded-lg cursor-pointer flex justify-between items-center transition group"
                                    >
                                        <div className="flex flex-col text-left">
                                            <span className="font-bold text-slate-800 group-hover:text-blue-600 text-xs">{c.name}</span>
                                            <span className="text-[10px] text-slate-500">{c.taxid} - {c.address || 'Sin dirección'}</span>
                                        </div>
                                        <ChevronRight size={14} className="text-slate-300 group-hover:text-blue-500" />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* PAYMENT & CONFIRM MODAL */}
            {showPaymentModal && (
                <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[120] p-4">
                    <div className="bg-white w-full max-w-2xl rounded-xl shadow-lg overflow-hidden animate-in fade-in zoom-in-95 duration-300">
                        <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
                            <div className="text-left">
                                <h3 className="text-base font-bold text-slate-900">Finalizar Pedido</h3>
                                <p className="text-xs font-bold text-emerald-600 uppercase">Cliente: {selectedCustomer?.name}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Total a Confirmar</p>
                                <p className="text-xl font-bold text-blue-600">${total.toLocaleString()}</p>
                            </div>
                        </div>

                        <div className="p-4 grid grid-cols-2 gap-4">
                            <div className="space-y-4">
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest text-left">Método de Pago / Condición</p>
                                <div className="grid grid-cols-1 gap-2">
                                    <button 
                                        onClick={() => setPaymentType('CASH')}
                                        className={`p-2.5 rounded-lg border flex items-center gap-2 transition-all ${paymentType === 'CASH' ? 'border-blue-500 bg-blue-50 text-blue-700 shadow' : 'border-slate-200 text-slate-500'}`}
                                    >
                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${paymentType === 'CASH' ? 'bg-blue-500 text-white' : 'bg-slate-100'}`}>$</div>
                                        <span className="font-bold text-xs">Efectivo / Cash</span>
                                    </button>
                                    <button 
                                        onClick={() => setPaymentType('MP_QR')}
                                        className={`p-2.5 rounded-lg border flex items-center gap-2 transition-all ${paymentType === 'MP_QR' ? 'border-blue-500 bg-blue-50 text-blue-700 shadow' : 'border-slate-200 text-slate-500'}`}
                                    >
                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${paymentType === 'MP_QR' ? 'bg-blue-500 text-white' : 'bg-slate-100'}`}>QR</div>
                                        <span className="font-bold text-xs">Mercado Pago (Anticipo)</span>
                                    </button>
                                    <button 
                                        onClick={() => setPaymentType('CTACTE')}
                                        className={`p-2.5 rounded-lg border flex items-center gap-2 transition-all ${paymentType === 'CTACTE' ? 'border-blue-500 bg-blue-50 text-blue-700 shadow' : 'border-slate-200 text-slate-500'}`}
                                    >
                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${paymentType === 'CTACTE' ? 'bg-blue-500 text-white' : 'bg-slate-100'}`}>CC</div>
                                        <span className="font-bold text-xs">A Cuenta Corriente</span>
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-col justify-between">
                                <div className="space-y-3">
                                    <div>
                                        <label className="text-[9px] font-bold text-slate-400 uppercase">Depósito preferido (al agregar)</label>
                                        <select 
                                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
                                            value={dispatchWarehouseId}
                                            onChange={(e) => setDispatchWarehouseId(e.target.value ? Number(e.target.value) : '')}
                                        >
                                            <option value="">Auto (primer depósito con stock)</option>
                                            {warehouses.map(w => (
                                                <option key={w.id} value={w.id}>{w.name} ({w.type})</option>
                                            ))}
                                        </select>
                                        <p className="text-[8px] text-slate-400 mt-1 text-left">Cada ítem usa el depósito elegido en búsqueda o en el carrito.</p>
                                    </div>

                                    {paymentType !== 'CTACTE' ? (
                                    <div className="space-y-1.5 text-left">
                                        <label className="text-[9px] font-bold text-slate-400 uppercase">Monto Recibido</label>
                                        <input 
                                            autoFocus
                                            type="number" 
                                            className="w-full text-lg p-3 bg-slate-50 border border-slate-200 rounded-lg font-bold text-blue-600 focus:border-blue-500 outline-none transition-all placeholder:text-slate-200"
                                            placeholder="0.00"
                                            value={montoPagado}
                                            onChange={e => setMontoPagado(e.target.value)}
                                        />
                                        <div className="flex items-center gap-1.5 p-1.5">
                                            <input 
                                                type="checkbox" 
                                                checked={noIdRequired}
                                                onChange={e => setNoIdRequired(e.target.checked)}
                                                className="w-3 h-3"
                                            />
                                            <label className="text-[10px] font-bold text-slate-500">No lleva DNI/CUIT (Consumidor Final)</label>
                                        </div>
                                        <div className="flex justify-end gap-1.5">
                                            <button onClick={() => setMontoPagado(total.toString())} className="px-2.5 py-1.5 bg-blue-100 text-blue-600 rounded-lg text-[10px] font-bold uppercase">PAGO TOTAL</button>
                                            <button onClick={() => setMontoPagado((total / 2).toString())} className="px-2.5 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-[10px] font-bold uppercase">50% SEÑA</button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 flex flex-col items-center text-center">
                                        <BoxIcon className="text-amber-500 mb-2" size={20}/>
                                        <h4 className="font-bold text-amber-700 uppercase text-[10px] mb-0.5">Venta Diferida</h4>
                                        <p className="text-amber-800 text-[9px] font-bold leading-relaxed">
                                            El pedido se generará sin cobro inmediato. El saldo de **${total.toLocaleString()}** se cargará automáticamente a la cuenta corriente del cliente.
                                        </p>
                                    </div>
                                    )}
                                </div>

                                <div className="space-y-2 pt-4">
                                    <button 
                                        disabled={isSubmitting}
                                        onClick={handleConfirmOrder}
                                        className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg font-bold text-xs shadow active:scale-95 transition-all flex items-center justify-center gap-2"
                                    >
                                        {isSubmitting ? 'GENERANDO...' : <><CheckCircle size={16} /> CONFIRMAR Y ENVIAR</>}
                                    </button>
                                    <button onClick={() => setShowPaymentModal(false)} className="w-full text-slate-400 font-bold text-[10px] uppercase tracking-widest py-2">Volver Atrás</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* ORDER DETAILS MODAL */}
            {selectedOrderDetails && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[150] p-4">
                    <div className="bg-white w-full max-w-4xl rounded-xl shadow-lg overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                        <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                            <div>
                                <h3 className="text-base font-bold text-slate-800">
                                    Pedido #{selectedOrderDetails.id}
                                </h3>
                                <div className="flex gap-2 mt-1">
                                    <span className="text-xs font-bold text-slate-500">{new Date(selectedOrderDetails.created_at).toLocaleString('es-AR')}</span>
                                    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                        selectedOrderDetails.status === 'confirmed' ? 'bg-emerald-100 text-emerald-700' : 
                                        isInvoiced(selectedOrderDetails) ? 'bg-blue-100 text-blue-700' :
                                        selectedOrderDetails.status === 'picked' ? 'bg-purple-100 text-purple-700' :
                                        'bg-amber-100 text-amber-700'
                                    }`}>
                                        {selectedOrderDetails.status === 'confirmed' ? 'RESERVADO' : 
                                         isInvoiced(selectedOrderDetails) ? 'FACTURADO AFIP' : 
                                         selectedOrderDetails.status === 'picked' ? 'PREPARADO' :
                                         selectedOrderDetails.status === 'cancelled' ? 'CANCELADO' :
                                         selectedOrderDetails.status}
                                    </span>
                                </div>
                            </div>
                            <button onClick={() => { setSelectedOrderDetails(null); setEditMode(false); }} className="text-slate-400 hover:text-slate-600 bg-white p-1.5 rounded-lg border border-slate-200"><X size={14}/></button>
                        </div>
                        
                        <div className="p-4 overflow-y-auto flex-1 bg-slate-50/50">
                            {!editMode && selectedOrderDetails.lock_reason && (
                                <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
                                    <Lock size={14} className="text-amber-600 mt-0.5 shrink-0" />
                                    <p className="text-[11px] font-bold text-amber-800">{selectedOrderDetails.lock_reason}</p>
                                </div>
                            )}
                            {editMode && (
                                <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                                    <p className="text-[11px] font-bold text-blue-800">
                                        Modo edición: los cambios recalculan reservas. Solo permitido antes del picking.
                                    </p>
                                </div>
                            )}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Datos del Cliente</h4>
                                    <p className="font-bold text-slate-800 text-sm mb-0.5">{selectedOrderDetails.customer_name || 'Consumidor Final'}</p>
                                    <p className="text-xs font-medium text-slate-600">DNI/CUIT: {selectedOrderDetails.customer_taxid || 'N/A'}</p>
                                    <p className="text-xs font-medium text-slate-600">Dirección: {selectedOrderDetails.customer_address || 'Sin dirección registrada'}</p>
                                </div>
                                
                                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-center">
                                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Resumen Financiero</h4>
                                    <div className="flex justify-between items-end mb-1">
                                        <span className="text-xs font-bold text-slate-500">Monto Pagado:</span>
                                        <span className="font-bold text-slate-700 text-xs">${Number(selectedOrderDetails.amount_paid || 0).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-end">
                                        <span className="text-xs font-bold text-slate-500">Total Pedido:</span>
                                        <span className="text-lg font-bold text-blue-600">${Number(selectedOrderDetails.total || 0).toLocaleString()}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-4">
                                <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex justify-between items-center">
                                    <h4 className="text-xs font-bold text-slate-600 uppercase tracking-widest">Artículos del Pedido</h4>
                                    {editMode && (
                                        <span className="text-[9px] font-bold text-blue-600 uppercase">Editando</span>
                                    )}
                                </div>
                                {editMode && (
                                    <div className="p-3 border-b border-slate-100 bg-slate-50/80">
                                        <div className="relative mb-2">
                                            <Search className="absolute left-2 top-2 text-slate-400" size={12} />
                                            <input
                                                className="w-full pl-7 pr-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                                                placeholder="Agregar producto (mín. 3 letras)..."
                                                value={editQuery}
                                                onChange={e => setEditQuery(e.target.value)}
                                            />
                                        </div>
                                        {editSearchResults.length > 0 && (
                                            <div className="max-h-36 overflow-y-auto space-y-1">
                                                {editSearchResults.slice(0, 5).map(res => {
                                                    const whStocks = parseStockByWarehouse(res);
                                                    const service = isServiceProduct(res);
                                                    return (
                                                        <div key={res.id} className="flex justify-between items-center gap-2 p-2 bg-white border border-slate-100 rounded-md">
                                                            <span className="text-[10px] font-bold text-slate-700 truncate">{res.name}</span>
                                                            {service ? (
                                                                <button type="button" onClick={() => addToEditCart(res)} className="text-[9px] font-bold text-blue-600 uppercase shrink-0">+ Agregar</button>
                                                            ) : whStocks[0] ? (
                                                                <button type="button" onClick={() => addToEditCart(res, whStocks[0])} className="text-[9px] font-bold text-blue-600 uppercase shrink-0">+ {whStocks[0].warehouse_name}</button>
                                                            ) : null}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}
                                <table className="w-full text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-slate-100">
                                            <th className="px-3 py-2 font-bold text-slate-500 uppercase text-[9px] tracking-wider">SKU</th>
                                            <th className="px-3 py-2 font-bold text-slate-500 uppercase text-[9px] tracking-wider">Producto</th>
                                            <th className="px-3 py-2 font-bold text-slate-500 uppercase text-[9px] tracking-wider">Depósito</th>
                                            <th className="px-3 py-2 font-bold text-slate-500 uppercase text-[9px] tracking-wider text-center">Cant</th>
                                            <th className="px-3 py-2 font-bold text-slate-500 uppercase text-[9px] tracking-wider text-right">Precio U.</th>
                                            <th className="px-3 py-2 font-bold text-slate-500 uppercase text-[9px] tracking-wider text-right">Subtotal</th>
                                            {editMode && <th className="px-3 py-2 w-8"></th>}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {(editMode ? editCart : selectedOrderDetails.items)?.map((item: any, idx: number) => (
                                            <tr key={item.id || `${item.variant_id}-${idx}`} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-3 py-2 font-mono text-[10px] text-slate-500">{item.sku}</td>
                                                <td className="px-3 py-2 font-bold text-slate-800">{item.name || item.article_name}</td>
                                                <td className="px-3 py-2 text-[10px] font-bold text-slate-600">{item.warehouse_name || '—'}</td>
                                                <td className="px-3 py-2 text-center font-bold text-slate-700">
                                                    {editMode ? (
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            className="w-14 text-center border border-slate-200 rounded px-1 py-0.5 text-xs"
                                                            value={item.qty}
                                                            onChange={e => {
                                                                const v = Math.max(1, parseInt(e.target.value) || 1);
                                                                setEditCart(prev => prev.map((row, i) => i === idx ? { ...row, qty: v } : row));
                                                            }}
                                                        />
                                                    ) : item.quantity}
                                                </td>
                                                <td className="px-3 py-2 text-right text-slate-600">${Number(item.unit_price || item.price).toLocaleString()}</td>
                                                <td className="px-3 py-2 text-right font-bold text-slate-800">${(Number(editMode ? item.qty : item.quantity) * Number(item.unit_price || item.price)).toLocaleString()}</td>
                                                {editMode && (
                                                    <td className="px-3 py-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditCart(prev => prev.filter((_, i) => i !== idx))}
                                                            className="text-red-400 hover:text-red-600"
                                                        >
                                                            <Trash2 size={12} />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {editMode && (
                                <div className="mb-4">
                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Notas</label>
                                    <textarea
                                        className="w-full mt-1 p-2 text-xs border border-slate-200 rounded-lg"
                                        rows={2}
                                        value={editNotes}
                                        onChange={e => setEditNotes(e.target.value)}
                                    />
                                </div>
                            )}

                            {/* Acciones Rápidas — placeholder replaced below */}
                            <div className="flex gap-3 justify-end flex-wrap">
                                {editMode ? (
                                    <>
                                        <button
                                            onClick={() => setEditMode(false)}
                                            className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold text-[10px] uppercase tracking-widest text-slate-500"
                                        >
                                            Descartar cambios
                                        </button>
                                        <button
                                            onClick={handleSaveEdit}
                                            disabled={isSavingEdit || editCart.length === 0}
                                            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest flex items-center gap-1.5"
                                        >
                                            {isSavingEdit ? <><CircularProgress size={12} color="inherit"/> Guardando...</> : <><CheckCircle size={12}/> Guardar cambios</>}
                                        </button>
                                    </>
                                ) : (
                                    <>
                                {selectedOrderDetails.editable && (
                                    <button
                                        onClick={startEditOrder}
                                        className="bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest flex items-center gap-1.5 transition"
                                    >
                                        <Pencil size={12}/> Modificar pedido
                                    </button>
                                )}
                                {!isInvoiced(selectedOrderDetails) && canCancelOrder(selectedOrderDetails.status) && (
                                    <button
                                        onClick={() => handleCancelOrder(selectedOrderDetails.id, selectedOrderDetails.status)}
                                        disabled={isCancellingId === selectedOrderDetails.id}
                                        className="bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 disabled:opacity-50 px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest flex items-center gap-1.5 transition"
                                    >
                                        {isCancellingId === selectedOrderDetails.id ? (
                                            <><CircularProgress size={12} color="inherit"/> CANCELANDO...</>
                                        ) : (
                                            <><Ban size={12}/> Cancelar pedido</>
                                        )}
                                    </button>
                                )}
                                {!isInvoiced(selectedOrderDetails) && selectedOrderDetails.status !== 'cancelled' && (
                                    <>
                                        <button 
                                            onClick={() => handleInvoice(selectedOrderDetails.id)}
                                            disabled={isFacturandoId === selectedOrderDetails.id}
                                            className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:grayscale text-white px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest shadow flex items-center gap-1.5 transition active:scale-95"
                                        >
                                            {isFacturandoId === selectedOrderDetails.id ? (
                                                <><CircularProgress size={12} color="inherit"/> PROCESANDO...</>
                                            ) : (
                                                <><CreditCard size={12}/> Emitir Factura AFIP</>
                                            )}
                                        </button>
                                        <button 
                                            onClick={() => handleReceipt(selectedOrderDetails.id)}
                                            disabled={isFacturandoId === selectedOrderDetails.id}
                                            className="bg-slate-700 hover:bg-slate-800 disabled:opacity-50 disabled:grayscale text-white px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest shadow flex items-center gap-1.5 transition active:scale-95"
                                        >
                                            {isFacturandoId === selectedOrderDetails.id ? (
                                                <><CircularProgress size={12} color="inherit"/> PROCESANDO...</>
                                            ) : (
                                                <><Receipt size={12}/> Crear Recibo X</>
                                            )}
                                        </button>
                                    </>
                                )}
                                {isInvoiced(selectedOrderDetails) && (
                                    <button 
                                        onClick={() => setPrintSaleId(selectedOrderDetails.sale_id)}
                                        className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-widest shadow flex items-center gap-1.5 transition active:scale-95"
                                    >
                                        <Printer size={12}/> Imprimir Factura AFIP
                                    </button>
                                )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* PRINTABLE INVOICE MODAL */}
            {printSaleId && (
                <PrintableInvoice
                    saleId={printSaleId}
                    onClose={() => setPrintSaleId(null)}
                />
            )}
        </div>
    );
};

export default SalesOrders;
