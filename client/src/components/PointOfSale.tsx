import { useState, useEffect, useRef } from 'react';
import { api, extractRows } from '../services/api';
import { Search, Trash2, User, CreditCard, X, Package, Box, CheckCircle, FileText, Printer, ChevronRight, Plus, AlertTriangle, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import PrintableInvoice from './PrintableInvoice';

import { CashManagement } from './CashManagement';
import { parseStockByWarehouse, resolveWarehouseStock, formatStockTriple } from '../utils/stockDisplay';

const StockQtyCell = ({ physical, reserved, available, compact = false }: { physical: number; reserved: number; available: number; compact?: boolean }) => (
    <div className={`text-right ${compact ? 'text-[10px]' : 'text-xs'}`}>
        <div className={`font-bold ${available > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
            {available.toLocaleString('es-AR', { maximumFractionDigits: 2 })}
        </div>
        <div className="text-slate-400 font-medium leading-tight">
            fís. {physical.toLocaleString('es-AR', { maximumFractionDigits: 0 })} · res. {reserved.toLocaleString('es-AR', { maximumFractionDigits: 0 })}
        </div>
    </div>
);

const PointOfSale = () => {
    const [query, setQuery] = useState('');
    const [cart, setCart] = useState<any[]>([]);
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentType, setPaymentType] = useState<'CASH' | 'MP_QR'>('CASH');
    const [qrData, setQrData] = useState<string | null>(null);
    const [mpExternalRef, setMpExternalRef] = useState<string | null>(null);
    const [isPollingMp, setIsPollingMp] = useState(false);
    const [cajas, setCajas] = useState<any[]>([]);
    const [selectedCajaId, setSelectedCajaId] = useState<number | ''>('');
    const [montoPagado, setMontoPagado] = useState<string>('');
    const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'delivery'>('pickup');
    const [dispatchWarehouseId, setDispatchWarehouseId] = useState<number | ''>('');
    const [posWarehouseId, setPosWarehouseId] = useState<number | ''>('');
    const [warehouses, setWarehouses] = useState<any[]>([]);
    const [showSearchModal, setShowSearchModal] = useState(false);
    const [showStockModal, setShowStockModal] = useState(false);
    const [showCustomerModal, setShowCustomerModal] = useState(false);
    const [customerQuery, setCustomerQuery] = useState('');
    const [customerResults, setCustomerResults] = useState<any[]>([]);
    const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
    const [stockQuery, setStockQuery] = useState('');
    const [stockResults, setStockResults] = useState<any[]>([]);
    const [user, setUser] = useState<any>(null);
    const [isElectronicInvoice, setIsElectronicInvoice] = useState(false);
    const [afipDocType, setAfipDocType] = useState('99'); // 99 = Consumidor Final
    const [afipDocNro, setAfipDocNro] = useState('');
    const [lineStats, setLineStats] = useState<any[]>([]);
    const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isProcessingCustomer, setIsProcessingCustomer] = useState(false);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [successData, setSuccessData] = useState<any>(null);
    const [printSaleId, setPrintSaleId] = useState<number | null>(null);
    const [expandedItemId, setExpandedItemId] = useState<number | null>(null);
    const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
    const pollIntervalRef = useRef<any>(null);

    const [newCustomerForm, setNewCustomerForm] = useState({
        name: '',
        legalname: '',
        taxid: '',
        email: '',
        phone: '',
        address: '',
        city: '',
        state: '',
        zip_code: '',
        notes: '',
        ivacondition: 'Consumidor Final'
    });

    // SALESPERSONS - Fix for FK error (User ID !== Salesperson ID)
    const [salespersonId, setSalespersonId] = useState<number | null>(null);
    const [salespersons, setSalespersons] = useState<any[]>([]);
    const [userPos, setUserPos] = useState<any>(null);
    const [posWarehouses, setPosWarehouses] = useState<any[]>([]);
    const [feedbackModal, setFeedbackModal] = useState<{ show: boolean, type: 'info' | 'warning' | 'error' | 'success', title: string, message: string, onConfirm?: () => void, confirmLabel?: string, onCancel?: () => void }>({ show: false, type: 'info', title: '', message: '' });
    const [hasShift, setHasShift] = useState(true); // Defaults true until checked by CashManagement
    const searchInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
            const parsedUser = JSON.parse(storedUser);
            setUser(parsedUser);

            // PRIORITY: Use the salespersonId linked to this user in the DB
            if (parsedUser.salespersonid) {
                setSalespersonId(parsedUser.salespersonid);
            }

            // Fetch all for display/labels and auto-match as fallback
            const fetchSalespersons = async () => {
                try {
                    const spRes = await api.get('/salespersons');
                    const workers = extractRows(spRes.data);
                    setSalespersons(workers);

                    if (!parsedUser.salespersonid) {
                        const match = workers.find((s: any) =>
                            s.name.toLowerCase() === (parsedUser.realName || '').toLowerCase() ||
                            s.name.toLowerCase() === (parsedUser.username || '').toLowerCase()
                        );
                        if (match) setSalespersonId(match.id);
                    }
                } catch (e) {
                    console.error('Error fetching salespersons:', e);
                }
            };
            fetchSalespersons();

            const fetchUserPos = async () => {
                try {
                    const posRes = await api.get('/ptovta');
                    const allPos = posRes.data;
                    const userPosData = allPos.find((p: any) => p.id === parsedUser.pointsofsale_id);
                    if (userPosData) {
                        setUserPos(userPosData);
                        if (userPosData.allowed_warehouses && userPosData.allowed_warehouses.length > 0) {
                            const whRes = await api.get('/warehouses');
                            const allWh = whRes.data;
                            setWarehouses(allWh || []);
                            const allowed = allWh.filter((w: any) => userPosData.allowed_warehouses.includes(w.id));
                            setPosWarehouses(allowed);
                            if (allowed.length > 0) {
                                setPosWarehouseId(allowed[0].id);
                                setDispatchWarehouseId((prev) => prev || allowed[0].id);
                            }
                        } else {
                            const whRes = await api.get('/warehouses');
                            setWarehouses(whRes.data || []);
                        }
                    }
                } catch (e) {
                    console.error('Error fetching user POS:', e);
                }
            };
            fetchUserPos();

            const fetchCajas = async () => {
                try {
                    const res = await api.get('/movimientos/cajas');
                    setCajas(res.data);
                    if (res.data.length > 0) setSelectedCajaId(res.data[0].id);
                } catch(e) {}
            };
            fetchCajas();
        }

        const fetchStats = async () => {
            try {
                const res = await api.get('/dashboard/stats');
                if (res.data && res.data.stockByLine) setLineStats(res.data.stockByLine);
            } catch (err) { console.error('Stats loop error:', err); }
        };
        fetchStats();

        const handleResize = () => setIsMobile(window.innerWidth < 1024);
        window.addEventListener('resize', handleResize);

        searchInputRef.current?.focus();

        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    useEffect(() => {
        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'F5') {
                e.preventDefault();
                if (cart.length > 0) setShowPaymentModal(true);
            }
            if (e.key === 'F12') {
                e.preventDefault();
                if (cart.length > 0) setShowPaymentModal(true);
            }
            if (e.key === 'F6' && !showPaymentModal) {
                e.preventDefault();
                setShowCustomerModal(true);
            }
            if (e.key === 'F9' && !showPaymentModal) {
                e.preventDefault();
                setShowSearchModal(true);
            }
        };
        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => {
            window.removeEventListener('keydown', handleGlobalKeyDown);
        };
    }, [showPaymentModal, cart.length]);

    // Automatic search logic (Debounce)
    useEffect(() => {
        if (query.length >= 3) {
            const delayDebounceFn = setTimeout(() => {
                performSearch(query);
            }, 300);
            return () => clearTimeout(delayDebounceFn);
        } else {
            setSearchResults([]);
        }
    }, [query]);

    // REAL-TIME CUSTOMER SEARCH
    useEffect(() => {
        if (customerQuery.length >= 2) {
            const delayDebounceFn = setTimeout(async () => {
                try {
                    const response = await api.get(`/customers/search?q=${encodeURIComponent(customerQuery)}`);
                    setCustomerResults(response.data || []);
                } catch (err) { console.error('Customer search error:', err); }
            }, 300);
            return () => clearTimeout(delayDebounceFn);
        } else {
            setCustomerResults([]);
        }
    }, [customerQuery]);

    const performSearch = async (searchTerm: string) => {
        try {
            const results = await api.get(`/articles/search?q=${encodeURIComponent(searchTerm)}`);
            if (results && results.data) {
                setSearchResults(results.data);
            } else {
                setSearchResults([]);
            }
        } catch (error: any) {
            console.error('Search error:', error);
            // Optionally set state to show error in UI
        }
    };

    const handleSearchSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const searchTerm = query.trim();
        if (!searchTerm || searchTerm.length < 2) return;

        try {
            const results = await api.get(`/articles/search?q=${encodeURIComponent(searchTerm)}`);
            const data = results.data;
            if (data && data.length > 0) {
                if (data.length === 1 && !showSearchModal) {
                    addToCart(data[0]);
                    setQuery('');
                } else {
                    setSearchResults(data);
                    if (!showSearchModal) setShowSearchModal(true);
                }
            } else {
                setFeedbackModal({ show: true, type: 'warning', title: 'Producto no encontrado', message: `No se encontró el producto: "${searchTerm}"` });
            }
        } catch (error: any) {
            console.error('Submit search error:', error);
            const msg = error.response?.data?.error || error.message;
            setFeedbackModal({ show: true, type: 'error', title: 'Error de Búsqueda', message: `Error al buscar producto: ${msg}` });
        }
    };

    const handleStockSearch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!stockQuery.trim()) return;
        try {
            const response = await api.get(`/articles/search?q=${encodeURIComponent(stockQuery)}`);
            const items = response.data || [];
            const detailed = await Promise.all(items.slice(0, 16).map(async (item: any) => {
                try {
                    const sq = await api.get('/stock-query', {
                        params: {
                            sku: item.barcode || item.sku,
                            variantId: item.variant_id,
                            inputId: item.input_id,
                        },
                    });
                    const row = sq.data.results?.find((r: any) =>
                        (item.variant_id && r.item?.variant_id === item.variant_id) ||
                        (item.input_id && r.item?.input_id === item.input_id)
                    ) || sq.data.results?.[0];
                    return {
                        ...item,
                        stock_by_warehouse: row?.stock_by_warehouse || item.stock_by_warehouse,
                        stockSummary: row?.summary,
                        stock: row?.summary?.total_available ?? item.stock,
                    };
                } catch {
                    return item;
                }
            }));
            setStockResults(detailed);
        } catch (error: any) {
            console.error(error);
            setFeedbackModal({ show: true, type: 'error', title: 'Error', message: 'Error al consultar stock' });
        }
    };

    const handleCustomerSearch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!customerQuery.trim()) return;
        try {
            const response = await api.get(`/customers/search?q=${encodeURIComponent(customerQuery)}`);
            setCustomerResults(response.data || []);
        } catch (error: any) {
            console.error(error);
            setFeedbackModal({ show: true, type: 'error', title: 'Error', message: 'Error al buscar cliente' });
        }
    };

    const handleCreateCustomer = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isProcessingCustomer) return;
        setIsProcessingCustomer(true);
        try {
            const res = await api.post('/customers', {
                name: newCustomerForm.name,
                legalname: newCustomerForm.legalname || null,
                taxid: newCustomerForm.taxid ? newCustomerForm.taxid.toString().trim() : null,
                email: newCustomerForm.email || null,
                phone: newCustomerForm.phone || null,
                address: newCustomerForm.address || null,
                city: newCustomerForm.city || null,
                state: newCustomerForm.state || null,
                zip_code: newCustomerForm.zip_code || null,
                notes: newCustomerForm.notes || null,
                ivacondition: newCustomerForm.ivacondition
            });
            const newCust = res.data;
            setSelectedCustomer(newCust);
            setShowNewCustomerModal(false);
            setShowCustomerModal(false);
            setCustomerQuery('');
            setCustomerResults([]);
            setFeedbackModal({ show: true, type: 'success', title: '¡Éxito!', message: 'Cliente registrado con éxito.' });
        } catch (err: any) {
            if (err.response?.status === 409 && err.response?.data?.code === 'DUPLICATE_TAXID') {
                const existing = err.response.data.existingCustomer;
                const existingName = existing?.name || existing?.Name || 'Cliente Existente'; // Compatibility with different case
                setFeedbackModal({
                    show: true,
                    type: 'warning',
                    title: 'DNI ya registrado',
                    message: `El DNI "${newCustomerForm.taxid}" ya pertenece a "${existingName}". ¿Desea usar este cliente o actualizar sus registros con la nueva información?`,
                    confirmLabel: 'ACTUALIZAR DATOS',
                    onConfirm: async () => {
                        try {
                            const res = await api.put(`/customers/${existing.id}`, { ...newCustomerForm });
                            setSelectedCustomer(res.data);
                            setShowNewCustomerModal(false);
                            setShowCustomerModal(false);
                            setCustomerQuery('');
                            setCustomerResults([]);
                            setFeedbackModal({ show: true, type: 'success', title: '¡Actualizado!', message: 'Datos de cliente actualizados.' });
                        } catch (putErr) {
                            setFeedbackModal({ show: true, type: 'error', title: 'Error', message: 'No se pudieron actualizar los datos.' });
                        }
                    },
                    onCancel: () => {
                        setSelectedCustomer(existing);
                        setShowNewCustomerModal(false);
                        setShowCustomerModal(false);
                        setCustomerQuery('');
                        setCustomerResults([]);
                        setFeedbackModal({ show: false, type: 'info', title: '', message: '' });
                    }
                });
            } else {
                const debugInfo = err.response ? `S: ${err.response.status}, D: ${JSON.stringify(err.response.data)}` : `C: ${err.code}, M: ${err.message}`;
                setFeedbackModal({ show: true, type: 'error', title: 'Error de Alta - Detalle', message: `Fallo: ${debugInfo}` });
            }
        } finally {
            setIsProcessingCustomer(false);
        }
    };

    const effectiveWarehouseId = dispatchWarehouseId || posWarehouseId || posWarehouses[0]?.id || '';

    const getProductStock = (product: any) => {
        const info = resolveWarehouseStock(product, effectiveWarehouseId);
        if (info) return info;
        const available = Number(product.stock) || 0;
        return {
            warehouse_id: 0,
            warehouse_name: '—',
            quantity: available,
            physical_quantity: available,
            reserved_quantity: 0,
            available,
        };
    };

    const addToCart = (product: any) => {
        const stockInfo = getProductStock(product);
        if (stockInfo.available < 1) {
            setFeedbackModal({
                show: true,
                type: 'warning',
                title: 'Sin stock disponible',
                message: `${product.name}: ${formatStockTriple(stockInfo.physical_quantity, stockInfo.reserved_quantity, stockInfo.available)}`,
            });
            return;
        }

        setCart(prev => {
            const existing = prev.find(item => item.variant_id === product.variant_id);
            let ivaRate = 21;
            if (product.ivaName) {
                const match = product.ivaName.match(/(\d+(\.\d+)?)/);
                if (match) ivaRate = parseFloat(match[1]);
            }
            const priceGross = Number(product.retailprice) || 0;

            if (existing) {
                const newQty = Math.min(Number(existing.qty) + 1, stockInfo.available);
                if (newQty === existing.qty) {
                    setFeedbackModal({
                        show: true,
                        type: 'warning',
                        title: 'Stock insuficiente',
                        message: `Máximo disponible: ${stockInfo.available} u.`,
                    });
                    return prev;
                }
                return prev.map(item =>
                    item.variant_id === product.variant_id
                        ? {
                            ...item,
                            qty: newQty,
                            total: newQty * priceGross,
                            stockPhysical: stockInfo.physical_quantity,
                            stockReserved: stockInfo.reserved_quantity,
                            stockAvailable: stockInfo.available,
                            maxStock: stockInfo.available,
                            stock: stockInfo.available,
                        }
                        : item
                );
            }

            return [...prev, {
                id: product.id,
                variant_id: product.variant_id,
                sku: product.sku,
                name: product.name,
                qty: 1,
                price: priceGross,
                total: priceGross,
                stock: stockInfo.available,
                stockPhysical: stockInfo.physical_quantity,
                stockReserved: stockInfo.reserved_quantity,
                stockAvailable: stockInfo.available,
                maxStock: stockInfo.available,
                warehouse_id: stockInfo.warehouse_id || effectiveWarehouseId || null,
                warehouse_name: stockInfo.warehouse_name,
                ivaRate,
            }];
        });
        setExpandedItemId(product.id);
        setQuery('');
        setShowSearchModal(false);
        setSearchResults([]);
    };

    const updateQty = (id: number, newQty: number) => {
        if (newQty < 1) return;
        setCart(prev => prev.map(item => {
            if (item.id !== id) return item;
            const max = item.maxStock ?? item.stockAvailable ?? item.stock ?? 0;
            const capped = Math.min(newQty, max);
            if (capped < newQty) {
                setFeedbackModal({
                    show: true,
                    type: 'warning',
                    title: 'Stock insuficiente',
                    message: `${item.name}: máximo ${max} u. disponibles`,
                });
            }
            return { ...item, qty: capped, total: capped * Number(item.price) };
        }));
    };

    const removeFromCart = (id: number) => {
        setCart(prev => prev.filter(item => item.id !== id));
    };

    // Calculate totals — price is GROSS (incluye IVA)
    const calculateTotal = () => {
        return cart.reduce((acc, item) => acc + (item.price * item.qty), 0);
    };
    const calculateNet = () => {
        return cart.reduce((acc, item) => acc + (item.price * item.qty / (1 + (item.ivaRate || 0) / 100)), 0);
    };

    const total = calculateTotal();
    const subtotal = calculateNet();
    const iva = total - subtotal;

    const handleCheckout = async () => {
        if (isSubmitting) return;

        for (const item of cart) {
            const max = item.maxStock ?? item.stockAvailable ?? item.stock ?? 0;
            if (item.qty > max) {
                setFeedbackModal({
                    show: true,
                    type: 'error',
                    title: 'Stock insuficiente',
                    message: `${item.name}: solicitado ${item.qty}, disponible ${max}`,
                });
                return;
            }
        }

        setIsSubmitting(true);
        try {
            const amountPaidNum = parseFloat(montoPagado);
            // Fix: Permitir explícitamente que el pago sea 0 (para envíos a cuenta corriente completos)
            let actualAmountPaid = !isNaN(amountPaidNum) ? amountPaidNum : total;
            
            // Fix: Si el cliente paga de más en efectivo (para vuelto), a la caja solo ingresa el total de la compra
            if (actualAmountPaid > total && paymentType === 'CASH') {
                actualAmountPaid = total;
            }

            const payload = {
                customerId: selectedCustomer?.id || null,
                items: cart.map(i => ({ variantId: i.variant_id, qty: i.qty, price: i.price, total: i.total, ivaRate: i.ivaRate })),
                total: total,
                subtotal: subtotal,
                iva: iva,
                paymentMethod: paymentType === 'MP_QR' ? 'MERCADO PAGO QR' : 'Efectivo',
                amountPaid: paymentType === 'MP_QR' ? total : actualAmountPaid,
                cajaId: selectedCajaId || null,
                salespersonId: salespersonId || null,
                isElectronicInvoice: isElectronicInvoice,
                warehouse_id: dispatchWarehouseId || null,
                afipData: isElectronicInvoice ? {
                    docTipo: parseInt(afipDocType),
                    docNro: afipDocNro.replace(/[^0-9]/g, ''),
                    tipoComprobante: (() => {
                        const ivaCond = (selectedCustomer?.ivacondition || '').trim().toLowerCase();
                        const isCuit = afipDocType === '80';
                        if (isCuit && ivaCond.includes('responsable inscripto')) return 1;
                        if (isCuit && (ivaCond.includes('monotributista') || ivaCond.includes('monotributo') || ivaCond.includes('no inscripto'))) return 11;
                        if (isCuit) return 11;
                        return 6;
                    })()
                } : null
            };

            const response = await api.post('/sales', payload);
            
            if (response.data) {
                setSuccessData(response.data);
                setShowSuccessModal(true);
                setCart([]);
                setShowPaymentModal(false);
                setPaymentType('CASH');
                setMontoPagado('');
            setDeliveryMethod('pickup');
            setDispatchWarehouseId('');
                setSelectedCustomer(null);
                setQrData(null);
                setMpExternalRef(null);
                setIsPollingMp(false);
                if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            }
        } catch (error: any) {
            console.error('Checkout error:', error);
            const msg = error.response?.data?.error || error.response?.data?.message || error.message;
            setFeedbackModal({
                show: true,
                type: 'error',
                title: 'Error al procesar la venta',
                message: msg
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGenerateQr = async () => {
        setIsSubmitting(true);
        try {
            const response = await api.post('/mp/qr-order', {
                total_amount: total,
                title: 'Venta Senda POS',
                cajaId: selectedCajaId
            });
            
            if (response.data && response.data.qr_data) {
                const extRef = response.data.external_reference;
                setMpExternalRef(extRef);
                setQrData(response.data.qr_data);
                setIsPollingMp(true);
                pollMpStatus(extRef);
            } else {
                throw new Error('No se recibió datos del QR');
            }
        } catch (error: any) {
            console.error('Error generating QR:', error);
            const msg = error.response?.data?.error || error.message;
            setFeedbackModal({ show: true, type: 'error', title: 'Error MP', message: `No se pudo generar QR: ${msg}` });
        } finally {
            setIsSubmitting(false);
        }
    };

    const pollMpStatus = (extRef: string) => {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        
        pollIntervalRef.current = setInterval(async () => {
            try {
                const response = await api.get(`/mp/order-status/${extRef}`);
                if (response.data && response.data.status === 'approved') {
                    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
                    setIsPollingMp(false);
                    handleCheckout();
                }
            } catch (error) {
                console.error('Error polling MP status:', error);
            }
        }, 5000);
    };

    const handleCancelMp = () => {
        setIsPollingMp(false);
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        setQrData(null);
        setMpExternalRef(null);
    };

    return (
        <div className="h-screen flex flex-col bg-gray-100 font-sans overflow-hidden">
            {/* TOP BAR */}
            <div className="bg-slate-900 px-4 py-3 text-white flex flex-wrap gap-4 items-center shadow-2xl z-20 border-b border-white/10">
                <div className="flex items-center gap-3">
                    <img src="/logo-senda.png" alt="Logo" className="w-12 h-12 object-contain" />
                    <h1 className="font-bold text-xl uppercase tracking-tighter italic text-white hidden sm:block">POS</h1>
                </div>

                <form onSubmit={handleSearchSubmit} className="flex-1 min-w-[200px] relative group z-50">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" size={20} />
                    <input
                        ref={searchInputRef}
                        className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-800 text-white font-mono text-lg border-2 border-transparent focus:border-blue-500 focus:bg-slate-900 outline-none transition-all placeholder-slate-500 shadow-inner"
                        placeholder="Escanear Producto o Escribir SKU... [F9 Búsqueda]"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />

                    {/* LIVE SEARCH DROPDOWN */}
                    {!showSearchModal && query.length >= 3 && searchResults.length > 0 && (
                        <div className="absolute top-full mt-2 w-full bg-white border border-slate-200 rounded-xl shadow-2xl max-h-[60vh] overflow-y-auto z-[60] animate-in slide-in-from-top-2">
                            <table className="w-full text-left text-slate-800">
                                <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-widest sticky top-0 shadow-sm z-10">
                                    <tr>
                                        <th className="p-3 w-12 text-center">IMG</th>
                                        <th className="p-3">SKU</th>
                                        <th className="p-3">DESCRIPCIÓN</th>
                                        <th className="p-3 text-right">PRECIO</th>
                                        <th className="p-3 text-right">DISPONIBLE</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {searchResults.map(res => {
                                        const st = getProductStock(res);
                                        return (
                                        <tr key={res.id} className="border-b last:border-none hover:bg-blue-50 cursor-pointer group" onClick={() => addToCart(res)}>
                                            <td className="p-2 text-center">
                                                {res.ImageURL ? (
                                                    <img src={res.ImageURL} alt="" className="w-8 h-8 object-cover rounded shadow-sm mx-auto" />
                                                ) : (
                                                    <div className="w-8 h-8 bg-slate-100 rounded flex items-center justify-center text-[8px] text-slate-400 mx-auto">N/A</div>
                                                )}
                                            </td>
                                            <td className="p-3 font-mono text-xs text-slate-500 group-hover:text-blue-600 transition-colors">{res.sku}</td>
                                            <td className="p-3 text-sm font-bold">{res.name}</td>
                                            <td className="p-3 text-right text-sm font-bold text-slate-700">${Number(res.retailprice).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                            <td className="p-3"><StockQtyCell physical={st.physical_quantity} reserved={st.reserved_quantity} available={st.available} compact /></td>
                                        </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </form>

                <div className="flex items-center gap-3">
                    {(posWarehouses.length > 0 || warehouses.length > 0) && (
                        <select
                            className="hidden lg:block bg-slate-800 text-white text-[10px] font-bold border border-white/10 rounded-lg px-2 py-1.5 max-w-[160px]"
                            value={effectiveWarehouseId}
                            onChange={(e) => {
                                const id = Number(e.target.value);
                                setPosWarehouseId(id);
                                setDispatchWarehouseId(id);
                            }}
                            title="Depósito para consulta de stock"
                        >
                            {(posWarehouses.length > 0 ? posWarehouses : warehouses).map((w: any) => (
                                <option key={w.id} value={w.id}>{w.name}</option>
                            ))}
                        </select>
                    )}
                    <CashManagement onShiftVerified={setHasShift} />
                    <div className="hidden lg:flex flex-col items-end gap-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        <div className="flex gap-2">
                            <span className="bg-slate-800 px-2 py-0.5 rounded border border-white/5">Caja: 01</span>
                            {userPos && (
                                <span className="bg-purple-600/20 text-purple-400 px-2 py-0.5 rounded border border-purple-500/20">POS: {userPos.name} #{String(userPos.number).padStart(4, '0')}</span>
                            )}
                            <span className="bg-blue-600/20 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20">Vendedor: {user?.realname || user?.username || 'Demo'}</span>
                        </div>
                    </div>
                    {selectedCustomer && (
                        <div className="bg-emerald-500 text-white px-3 py-1.5 rounded-lg font-bold text-xs uppercase shadow-lg shadow-emerald-500/20 flex items-center gap-2">
                            <User size={14} />
                            {selectedCustomer.name}
                        </div>
                    )}
                </div>
            </div>


            <div className={`flex flex-1 overflow-hidden ${isMobile ? 'flex-col' : 'flex-row'}`}>
                {/* LEFT: CART */}
                <div className="flex-1 bg-white flex flex-col shadow-inner">
                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                        {isMobile ? (
                            <div className="flex flex-col p-2 space-y-2">
                                {cart.length === 0 && (
                                    <div className="flex flex-col items-center justify-center p-12 opacity-20 text-center">
                                        <Package size={48} strokeWidth={1} />
                                        <p className="italic font-medium mt-4">Carrito Vacío</p>
                                    </div>
                                )}
                                {cart.map((item) => {
                                    const isExpanded = expandedItemId === item.id;
                                    return (
                                        <div key={item.id} className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden animate-in fade-in slide-in-from-left-4 duration-200">
                                            {/* Vista Parcial */}
                                            <div 
                                                className="p-3 flex items-center justify-between gap-3 cursor-pointer active:bg-slate-50 transition-colors"
                                                onClick={() => setExpandedItemId(isExpanded ? null : item.id)}
                                            >
                                                <div className="flex-1 min-w-0 flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                                                        <span className="text-slate-400 text-[10px] font-bold">{isExpanded ? '-' : '+'}</span>
                                                    </div>
                                                    <span className="font-bold text-slate-800 text-sm truncate">{item.name}</span>
                                                </div>
                                                <div className="flex items-center gap-3 shrink-0">
                                                    <span className="text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded text-xs">x{item.qty}</span>
                                                    <span className="font-bold text-slate-900 text-base w-[80px] text-right">${item.total.toLocaleString()}</span>
                                                </div>
                                            </div>

                                            {/* Vista Expandida */}
                                            {isExpanded && (
                                                <div className="px-3 pb-4 pt-1 border-t border-slate-50 bg-slate-50/50">
                                                    <div className="flex justify-between items-start mb-3">
                                                        <div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">SKU: {item.sku}</div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase mt-0.5">IVA: {item.ivaRate}%</div>
                                                            <div className="text-[10px] text-slate-500 mt-1">
                                                                disp. {item.stockAvailable ?? item.stock} · fís. {item.stockPhysical ?? item.stock} · res. {item.stockReserved ?? 0}
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">P. Unitario</div>
                                                            <div className="text-sm font-bold text-slate-600">${item.price.toLocaleString()}</div>
                                                        </div>
                                                    </div>
                                                    
                                                    <div className="flex items-center justify-between gap-4 mt-2">
                                                        <div className="flex items-center gap-1 bg-white p-1 rounded-xl shadow-sm border border-slate-200 flex-1 justify-center max-w-[160px]">
                                                            <button onClick={() => updateQty(item.id, item.qty - 1)} className="w-12 h-10 rounded-lg bg-slate-50 text-slate-600 font-bold text-lg hover:bg-slate-100 active:bg-slate-200">-</button>
                                                            <input
                                                                type="number"
                                                                className="w-12 text-center bg-transparent font-bold text-blue-600 text-lg outline-none"
                                                                value={item.qty}
                                                                onChange={(e) => updateQty(item.id, parseInt(e.target.value) || 1)}
                                                            />
                                                            <button onClick={() => updateQty(item.id, item.qty + 1)} disabled={item.qty >= (item.maxStock ?? item.stockAvailable ?? item.stock)} className="w-12 h-10 rounded-lg bg-slate-50 text-slate-600 font-bold text-lg hover:bg-slate-100 active:bg-slate-200 disabled:opacity-40">+</button>
                                                        </div>
                                                        <button
                                                            onClick={() => removeFromCart(item.id)}
                                                            className="flex items-center justify-center gap-2 px-4 h-12 rounded-xl text-red-500 font-bold bg-red-50 hover:bg-red-100 transition-colors"
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-slate-50 text-slate-400 sticky top-0 z-10 border-b">
                                    <tr className="text-[10px] uppercase font-bold tracking-widest">
                                        <th className="p-4">SKU / Variante</th>
                                        <th className="p-4">Producto</th>
                                        <th className="p-4 text-center">Stock (disp.)</th>
                                        <th className="p-4 text-center">Cant.</th>
                                        <th className="p-4 text-right">Unitario (P. Lista)</th>
                                        <th className="p-4 text-right">Subtotal Neto</th>
                                        <th className="p-4 w-10"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {cart.length === 0 && (
                                        <tr>
                                            <td colSpan={7} className="p-20 text-center">
                                                <div className="flex flex-col items-center gap-4 opacity-20">
                                                    <Package size={64} strokeWidth={1} />
                                                    <p className="italic font-medium">Carrito Vacío - Escanea un producto para comenzar</p>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                    {cart.map((item) => (
                                        <tr key={item.id} className="hover:bg-blue-50/50 transition-colors animate-in fade-in slide-in-from-left-4 duration-200">
                                            <td className="p-4 text-xs font-mono font-bold text-slate-400">{item.sku}</td>
                                            <td className="p-4">
                                                <div className="font-bold text-slate-800">{item.name}</div>
                                            </td>
                                            <td className="p-4 text-center">
                                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter mb-0.5">Disponible</div>
                                                <StockQtyCell
                                                    physical={item.stockPhysical ?? item.stock ?? 0}
                                                    reserved={item.stockReserved ?? 0}
                                                    available={item.stockAvailable ?? item.stock ?? 0}
                                                />
                                            </td>
                                            <td className="p-4 text-center">
                                                <div className="flex items-center justify-center gap-2 group">
                                                    <button onClick={() => updateQty(item.id, item.qty - 1)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">-</button>
                                                    <input
                                                        type="number"
                                                        className="w-12 text-center bg-transparent font-bold text-blue-600 outline-none"
                                                        value={item.qty}
                                                        onChange={(e) => updateQty(item.id, parseInt(e.target.value) || 1)}
                                                    />
                                                    <button onClick={() => updateQty(item.id, item.qty + 1)} disabled={item.qty >= (item.maxStock ?? item.stockAvailable ?? item.stock)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors disabled:opacity-40">+</button>
                                                </div>
                                            </td>
                                            <td className="p-4 text-right font-medium text-slate-500">${item.price.toLocaleString()}</td>
                                            <td className="p-4 text-right font-bold text-slate-900 text-lg">${item.total.toLocaleString()}</td>
                                            <td className="p-4 text-center">
                                                <button
                                                    onClick={() => removeFromCart(item.id)}
                                                    className="text-slate-300 hover:text-red-500 transition-colors p-2 rounded-xl hover:bg-red-50"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* TOTALS BAR */}
                    <div className={`${isMobile ? 'p-3' : 'p-6'} bg-slate-900 text-white flex justify-between items-center shadow-2xl border-t border-white/5 relative z-10 shrink-0`}>
                        <div className="flex gap-4 sm:gap-8 items-center overflow-x-auto whitespace-nowrap">
                            <div className="flex flex-col">
                                <span className="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-widest">Items</span>
                                <span className="text-lg sm:text-xl font-bold">{cart.length}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-widest">Unidades</span>
                                <span className="text-lg sm:text-xl font-bold">{cart.reduce((a, b) => a + b.qty, 0)}</span>
                            </div>
                        </div>
                        <div className="flex flex-col items-end">
                            <span className="text-[9px] sm:text-[10px] text-blue-400 font-bold uppercase tracking-widest mb-0.5 sm:mb-1">Total a Pagar</span>
                            <div className="flex gap-2 sm:gap-4 items-end">
                                {!isMobile && (
                                    <div className="text-sm font-bold text-gray-500 mb-1">
                                        <span className="block text-[10px]">sin IVA</span>
                                        ${subtotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                                    </div>
                                )}
                                <div className={`${isMobile ? 'text-3xl' : 'text-5xl'} font-bold text-white bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent drop-shadow-sm font-mono tracking-tighter`}>
                                    ${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* RIGHT: ACTIONS */}
                <div className={`${isMobile ? 'w-full shrink-0 p-2 grid grid-cols-4' : 'w-72 p-6 flex flex-col'} bg-slate-50 gap-2 sm:gap-4 border-l border-slate-200 shadow-2xl z-20`}>
                    <button
                        disabled={cart.length === 0}
                        className={`${isMobile ? 'col-span-4 h-14' : 'h-24'} rounded-2xl shadow-xl shadow-emerald-500/20 text-xl font-bold transition flex flex-col items-center justify-center bg-emerald-500 text-white hover:bg-emerald-600 active:scale-95 disabled:opacity-30 disabled:grayscale disabled:scale-100 disabled:shadow-none`}
                        onClick={() => {
                            if (user?.role === 'Sales' && !salespersonId) {
                                setFeedbackModal({ 
                                    show: true, 
                                    type: 'warning', 
                                    title: 'Vendedor no vinculado', 
                                    message: 'Seleccione un vendedor para habilitar la facturación.' 
                                });
                                return;
                            }
                            setShowPaymentModal(true);
                        }}
                        title={user?.role === 'Sales' && !salespersonId ? 'Vincular con Perfil Vendedor para facturar' : ''}
                    >
                        <div className="flex items-center gap-2">
                            <CreditCard size={isMobile ? 20 : 24} />
                            <span>COBRAR</span>
                        </div>
                        {!isMobile && <span className="text-[10px] opacity-60 font-medium">[F5]</span>}
                    </button>

                    <div className={isMobile ? 'col-span-4 grid grid-cols-4 gap-2' : 'grid grid-cols-2 gap-2'}>
                        <button
                            onClick={() => setShowCustomerModal(true)}
                            className={`${isMobile ? 'h-12' : 'h-16'} bg-white rounded-2xl border-2 border-slate-200 text-slate-600 font-bold hover:border-blue-500 hover:text-blue-600 transition flex flex-col items-center justify-center shadow-sm hover:shadow-lg active:scale-95`}
                        >
                            <User size={18} />
                            {!isMobile && <span className="text-[10px] mt-1 uppercase">Clientes</span>}
                        </button>
                        <button
                            onClick={() => {
                                setNewCustomerForm({
                                    name: '', legalname: '', taxid: '', email: '', phone: '', address: '', city: '', state: '', zip_code: '', notes: '', ivacondition: 'Consumidor Final'
                                });
                                setShowNewCustomerModal(true);
                            }}
                            className={`${isMobile ? 'h-12' : 'h-16'} bg-emerald-500 rounded-2xl border-2 border-emerald-600 text-white font-bold hover:bg-emerald-600 transition flex flex-col items-center justify-center shadow-sm hover:shadow-lg active:scale-95`}
                        >
                            <Plus size={18} />
                            {!isMobile && <span className="text-[10px] mt-1 uppercase">Alta</span>}
                        </button>
                        <button
                            onClick={() => setShowSearchModal(true)}
                            className={`${isMobile ? 'h-12' : 'h-16'} bg-white rounded-2xl border-2 border-slate-200 text-slate-600 font-bold hover:border-indigo-500 hover:text-indigo-600 transition flex flex-col items-center justify-center shadow-sm hover:shadow-lg active:scale-95`}
                        >
                            <Search size={18} />
                            {!isMobile && <span className="text-[10px] mt-1">AVANZADA</span>}
                        </button>

                        <button
                            onClick={() => setShowStockModal(true)}
                            className={`${isMobile ? 'h-12' : 'h-16'} bg-white rounded-2xl border-2 border-slate-200 text-slate-600 font-bold hover:border-amber-500 hover:text-amber-600 transition flex flex-col items-center justify-center shadow-sm hover:shadow-lg active:scale-95`}
                        >
                            <Box size={18} />
                            {!isMobile && <span className="text-[10px] mt-1">STOCK</span>}
                        </button>
                    </div>

                    <button
                        onClick={() => { if (confirm('¿Seguro desea cancelar la venta?')) { setCart([]); setSelectedCustomer(null); } }}
                        className={`${isMobile ? 'hidden' : 'h-12 mt-auto'} bg-white text-slate-400 hover:text-red-500 rounded-2xl border-2 border-slate-100 hover:border-red-100 transition flex items-center justify-center text-[10px] font-bold uppercase`}
                    >
                        ANULAR VENTA
                    </button>

                    {isMobile && cart.length > 0 && (
                         <button
                         onClick={() => { if (confirm('¿Seguro desea cancelar la venta?')) { setCart([]); setSelectedCustomer(null); } }}
                         className={`col-span-4 h-10 mt-1 bg-red-50 text-red-500 rounded-xl border border-red-100 transition flex items-center justify-center text-[10px] font-bold uppercase`}
                     >
                         <Trash2 size={14} className="mr-2"/> ANULAR VENTA
                     </button>
                    )}

                    {!isMobile && <div className="text-[9px] text-slate-300 text-center font-bold uppercase tracking-widest">SENDA POS v3.0</div>}
                </div>
            </div>

            {/* SEARCH MODAL (F9) */}
            {showSearchModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white w-full max-w-2xl rounded-xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                        <div className="bg-gray-800 p-4 text-white font-bold flex justify-between">
                            <span>Búsqueda Avanzada de Variantes</span>
                            <button onClick={() => setShowSearchModal(false)} className="hover:text-red-400">ESC</button>
                        </div>
                        {/* Left Side: Search & Table */}
                        <div className="xl:col-start-1 xl:col-span-3 space-y-4 lg:order-1">
                            <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-200">
                                <form onSubmit={handleSearchSubmit} className="flex gap-2">
                                    <input
                                        ref={searchInputRef}
                                        type="text"
                                        className="flex-1 p-3 md:p-4 rounded-xl border-2 border-gray-100 focus:border-blue-500 outline-none text-base md:text-xl font-medium transition-all"
                                        placeholder="F9 - Buscar por nombre, marca o SKU..."
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                    />
                                    <button type="submit" className="bg-blue-600 text-white px-4 md:px-8 py-3 md:py-4 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg shadow-blue-200 text-sm md:text-base">
                                        Buscar
                                    </button>
                                </form>
                            </div>
                        </div>
                        <div className="max-h-[400px] overflow-y-auto">
                            {searchResults.length > 0 ? (
                                <table className="w-full text-left">
                                    <thead className="bg-gray-50 text-xs font-bold text-gray-500 border-b">
                                        <tr>
                                            <th className="p-3 w-16">IMG</th>
                                            <th className="p-3">SKU HIJO</th>
                                            <th className="p-3">DESCRIPCIÓN</th>
                                            <th className="p-3 text-right">DISPONIBLE</th>
                                            <th className="p-3"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {searchResults.map(res => {
                                            const st = getProductStock(res);
                                            return (
                                            <tr key={res.id} className="border-b hover:bg-blue-50 cursor-pointer group" onClick={() => addToCart(res)}>
                                                <td className="p-2">
                                                    {res.ImageURL ? (
                                                        <img src={res.ImageURL} alt="" className="w-10 h-10 object-cover rounded shadow-sm" />
                                                    ) : (
                                                        <div className="w-10 h-10 bg-gray-100 rounded flex items-center justify-center text-[10px] text-gray-400">N/A</div>
                                                    )}
                                                </td>
                                                <td className="p-3 font-mono text-sm">{res.sku}</td>
                                                <td className="p-3 text-sm font-semibold">{res.name}</td>
                                                <td className="p-3"><StockQtyCell physical={st.physical_quantity} reserved={st.reserved_quantity} available={st.available} /></td>
                                                <td className="p-3 text-right">
                                                    <button className="bg-blue-600 text-white px-3 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition">AGREGAR</button>
                                                </td>
                                            </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <div className="p-10 text-center text-gray-400 italic">Escribe para ver resultados...</div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* CUSTOMER MODAL (F6) */}
            {showCustomerModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white w-full max-w-xl rounded-xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                        <div className="bg-blue-600 p-4 text-white font-bold flex justify-between">
                            <span>Búsqueda de Clientes</span>
                            <button onClick={() => setShowCustomerModal(false)}>ESC</button>
                        </div>
                        <div className="p-4 bg-gray-100 flex gap-2">
                            <input
                                autoFocus
                                className="flex-1 p-3 rounded border-2 border-blue-500"
                                placeholder="CUIT, Nombre o Email..."
                                value={customerQuery}
                                onChange={(e) => setCustomerQuery(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleCustomerSearch(e as any)}
                            />
                            <button className="bg-blue-600 text-white px-6 rounded font-bold" onClick={handleCustomerSearch}>BUSCAR</button>
                        </div>
                        <div className="max-h-[400px] overflow-y-auto">
                            {customerResults.length === 0 ? (
                                <div className="p-10 text-center space-y-4">
                                    <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
                                        <User size={32} />
                                    </div>
                                    <div>
                                        <p className="text-gray-400 italic">No hay resultados para "{customerQuery || '...'}"</p>
                                        <p className="text-[10px] text-gray-300 uppercase font-bold tracking-widest mt-1">Escribe para buscar o presiona el botón de abajo</p>
                                    </div>
                                </div>
                            ) : (
                                customerResults.map(c => (
                                    <div
                                        key={c.id}
                                        className="p-4 border-b hover:bg-blue-50 cursor-pointer flex justify-between items-center"
                                        onClick={() => { setSelectedCustomer(c); setShowCustomerModal(false); }}
                                    >
                                        <div>
                                            <div className="font-bold">{c.name}</div>
                                            <div className="text-sm text-gray-500">{c.taxid} | {c.email}</div>
                                        </div>
                                        <button className="text-blue-600 font-bold">SELECCIONAR</button>
                                    </div>
                                ))
                            )}
                            <div className="p-6 text-center border-t bg-gray-50">
                                <button 
                                    onClick={() => {
                                        setNewCustomerForm({ ...newCustomerForm, name: customerQuery, taxid: '', email: '' });
                                        setShowNewCustomerModal(true);
                                    }}
                                    className="w-full py-4 bg-emerald-600 text-white rounded-xl font-bold shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition active:scale-95 flex items-center justify-center gap-2"
                                >
                                    <Plus size={20} /> 
                                    <span>REGISTRAR CLIENTE NUEVO</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* NEW CUSTOMER MODAL (QUICK ADD) - FULL VERSION */}
            {showNewCustomerModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[110] p-4">
                    <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                        <div className="bg-emerald-600 p-4 text-white font-bold flex justify-between items-center">
                            <span className="flex items-center gap-2"><User size={20}/> Nuevo Cliente Rápido</span>
                            <button onClick={() => setShowNewCustomerModal(false)}><X/></button>
                        </div>
                        <form onSubmit={handleCreateCustomer} className="p-6 space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                {/* Datos Fiscales */}
                                <div className="space-y-4">
                                    <h3 className="text-[10px] font-bold uppercase text-gray-400 border-b pb-1 tracking-widest">Datos Fiscales</h3>
                                    <div>
                                        <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Nombre Comercial</label>
                                        <input 
                                            required 
                                            autoFocus
                                            className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                            value={newCustomerForm.name}
                                            onChange={e => setNewCustomerForm({...newCustomerForm, name: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Razón Social</label>
                                        <input 
                                            className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                            value={newCustomerForm.legalname}
                                            onChange={e => setNewCustomerForm({...newCustomerForm, legalname: e.target.value})}
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">CUIT / CUIL</label>
                                            <input 
                                                className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-mono font-bold text-sm"
                                                value={newCustomerForm.taxid}
                                                onChange={e => setNewCustomerForm({...newCustomerForm, taxid: e.target.value})}
                                                placeholder="Solo números"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">IVA</label>
                                            <select 
                                                className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none bg-white font-bold text-sm"
                                                value={newCustomerForm.ivacondition}
                                                onChange={e => setNewCustomerForm({...newCustomerForm, ivacondition: e.target.value})}
                                            >
                                                <option>Consumidor Final</option>
                                                <option>Monotributo</option>
                                                <option>Responsable Inscripto</option>
                                                <option>Exento</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                {/* Contacto y Ubicación */}
                                <div className="space-y-4">
                                    <h3 className="text-[10px] font-bold uppercase text-gray-400 border-b pb-1 tracking-widest">Contacto y Ubicación</h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Email</label>
                                            <input 
                                                type="email"
                                                className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                                value={newCustomerForm.email}
                                                onChange={e => setNewCustomerForm({...newCustomerForm, email: e.target.value})}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Teléfono</label>
                                            <input 
                                                className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                                value={newCustomerForm.phone}
                                                onChange={e => setNewCustomerForm({...newCustomerForm, phone: e.target.value})}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Dirección</label>
                                        <input 
                                            className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                            value={newCustomerForm.address}
                                            onChange={e => setNewCustomerForm({...newCustomerForm, address: e.target.value})}
                                        />
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <div>
                                            <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Localidad</label>
                                            <input className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-[11px]" value={newCustomerForm.city} onChange={e => setNewCustomerForm({...newCustomerForm, city: e.target.value})} />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Prov.</label>
                                            <input className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-[11px]" value={newCustomerForm.state} onChange={e => setNewCustomerForm({...newCustomerForm, state: e.target.value})} />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">C.P.</label>
                                            <input className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-[11px]" value={newCustomerForm.zip_code} onChange={e => setNewCustomerForm({...newCustomerForm, zip_code: e.target.value})} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[9px] font-bold uppercase text-gray-500 mb-1">Notas / Observaciones</label>
                                <textarea rows={2} className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm resize-none" value={newCustomerForm.notes} onChange={e => setNewCustomerForm({...newCustomerForm, notes: e.target.value})} />
                            </div>

                            <div className="pt-4 flex gap-4 border-t">
                                <button type="button" onClick={() => setShowNewCustomerModal(false)} className="px-6 py-3 text-gray-400 font-bold hover:text-gray-600 transition" disabled={isProcessingCustomer}>Cancelar</button>
                                <button 
                                    type="submit" 
                                    className={`flex-1 py-3 bg-emerald-600 text-white rounded-xl font-bold shadow-lg shadow-emerald-100 hover:bg-emerald-700 active:scale-95 transition flex items-center justify-center gap-2 ${isProcessingCustomer ? 'opacity-70 cursor-not-allowed' : ''}`}
                                    disabled={isProcessingCustomer}
                                >
                                    {isProcessingCustomer ? (
                                        <>
                                            <div className="w-5 h-5 border-4 border-white/20 border-t-white rounded-full animate-spin"></div>
                                            <span>PROCESANDO...</span>
                                        </>
                                    ) : (
                                        <span>GUARDAR CLIENTE Y SELECCIONAR</span>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* STOCK INQUIRY MODAL */}
            {showStockModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
                    <div className="bg-white w-full max-w-4xl rounded-xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                        <div className="bg-orange-600 p-4 text-white font-bold flex justify-between">
                            <span>Consulta de Stock Nacional</span>
                            <button onClick={() => setShowStockModal(false)}>CERRAR</button>
                        </div>
                        <div className="p-4 bg-gray-100 flex gap-2">
                            <input
                                autoFocus
                                className="flex-1 p-3 rounded border-2 border-orange-500"
                                placeholder="Ingrese Código de Producto o Barcode..."
                                value={stockQuery}
                                onChange={(e) => setStockQuery(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleStockSearch(e as any)}
                            />
                            <button className="bg-orange-600 text-white px-6 rounded font-bold" onClick={handleStockSearch}>BUSCAR</button>
                        </div>
                        <div className="max-h-[500px] overflow-y-auto p-4">
                            {stockResults.length > 0 ? (
                                <div className="space-y-3">
                                    {stockResults.map(res => {
                                        const whRows = parseStockByWarehouse(res);
                                        const summary = res.stockSummary;
                                        return (
                                        <div key={res.id} className="border rounded-lg p-4 bg-white shadow-sm">
                                            <div className="flex justify-between items-start gap-4 mb-3">
                                                <div>
                                                    <div className="font-mono text-xs text-brand-600">{res.barcode || res.sku}</div>
                                                    <div className="font-bold">{res.name}</div>
                                                </div>
                                                {summary && (
                                                    <div className="text-right text-xs">
                                                        <div className="text-gray-400 uppercase font-bold">Global</div>
                                                        <StockQtyCell
                                                            physical={summary.total_physical ?? 0}
                                                            reserved={summary.total_reserved ?? 0}
                                                            available={summary.total_available ?? res.stock ?? 0}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                            {whRows.length > 0 ? (
                                                <div className="grid sm:grid-cols-2 gap-2">
                                                    {whRows.filter(w => w.physical_quantity > 0 || w.reserved_quantity > 0).map(wh => (
                                                        <div key={wh.warehouse_id} className="p-2 bg-slate-50 rounded border border-slate-100">
                                                            <p className="text-[10px] font-bold text-slate-500 mb-1">#{wh.warehouse_id} {wh.warehouse_name}</p>
                                                            <StockQtyCell physical={wh.physical_quantity} reserved={wh.reserved_quantity} available={wh.quantity} compact />
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <StockQtyCell
                                                    physical={Number(res.stock) || 0}
                                                    reserved={0}
                                                    available={Number(res.stock) || 0}
                                                    compact
                                                />
                                            )}
                                        </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="p-10 text-center text-gray-300">Ingrese un código para consultar disponibilidad</div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* PAYMENT MODAL (F5) */}
            {showPaymentModal && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-[150] p-4">
                    <div className="bg-white w-full max-w-[500px] max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden border-t-8 border-green-600 animate-in slide-in-from-bottom duration-300 flex flex-col">
                        
                        {/* STICKY HEADER: TOTAL */}
                        <div className="p-6 text-center border-b bg-gray-50 shrink-0">
                            <div className="flex justify-center gap-8 mb-2">
                                <div>
                                    <div className="text-gray-400 text-[10px] uppercase font-bold tracking-widest">Subtotal</div>
                                    <div className="text-xl font-mono font-bold text-gray-600">${subtotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</div>
                                </div>
                                <div>
                                    <div className="text-gray-400 text-[10px] uppercase font-bold tracking-widest">IVA 21%</div>
                                    <div className="text-xl font-mono font-bold text-gray-600">${iva.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</div>
                                </div>
                            </div>
                            <div className="text-gray-400 text-xs uppercase font-bold tracking-widest mb-1">Total a cobrar</div>
                            <div className="text-5xl font-mono font-bold text-gray-900">${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</div>
                        </div>

                        {/* PAYMENT TABS (STICKY) */}
                        <div className="flex border-b border-gray-200 shrink-0">
                            <button 
                                className={`flex-1 py-3 text-sm font-bold uppercase tracking-widest transition-colors ${paymentType === 'CASH' ? 'text-green-700 bg-green-50 border-b-2 border-green-600' : 'text-gray-400 hover:bg-gray-50'}`}
                                onClick={() => { setPaymentType('CASH'); setIsPollingMp(false); setQrData(null); }}
                            >
                                💵 Efectivo / Caja
                            </button>
                            <button 
                                className={`flex-1 py-3 text-sm font-bold uppercase tracking-widest transition-colors ${paymentType === 'MP_QR' ? 'text-blue-700 bg-blue-50 border-b-2 border-blue-600' : 'text-gray-400 hover:bg-gray-50'}`}
                                onClick={() => setPaymentType('MP_QR')}
                            >
                                📱 Mercado Pago
                            </button>
                        </div>

                        {/* SCROLLABLE BODY */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar">
                            {paymentType === 'CASH' ? (
                                <div className="p-6 space-y-6">
                                    <div className="flex justify-between items-center group">
                                        <label className="font-bold text-gray-600 group-hover:text-green-600 transition">Caja / Destino</label>
                                        <select 
                                            className="border-2 border-gray-200 focus:border-green-500 p-3 rounded-xl w-48 text-right font-bold text-sm outline-none transition" 
                                            value={selectedCajaId}
                                            onChange={(e) => setSelectedCajaId(Number(e.target.value))}
                                        >
                                            {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                                        </select>
                                    </div>
                                    
                                    <div className="flex justify-between items-center group">
                                        <label className="font-bold text-gray-600 group-hover:text-blue-600 transition flex flex-col">
                                            <span>Monto Recibido</span>
                                            {selectedCustomer ? (
                                                <span className="text-[9px] text-gray-400">Puede enviar el monto a Cuenta Corriente</span>
                                            ) : (
                                                <span className="text-[9px] text-gray-400">Requerido para el vuelto</span>
                                            )}
                                        </label>
                                        <div className="flex items-center gap-2">
                                            {selectedCustomer && (
                                                <button
                                                    onClick={() => {
                                                        if (montoPagado === '0') {
                                                            setMontoPagado('');
                                                        } else {
                                                            setMontoPagado('0');
                                                        }
                                                    }}
                                                    className={`border px-4 py-2.5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap shadow-sm ${
                                                        montoPagado === '0' 
                                                        ? 'bg-indigo-600 border-indigo-700 text-white shadow-indigo-200 ring-2 ring-indigo-300 ring-offset-1' 
                                                        : 'bg-indigo-50 border-indigo-100 text-indigo-700 hover:bg-indigo-600 hover:text-white hover:shadow-indigo-100'
                                                    }`}
                                                    title={montoPagado === '0' ? "Cancelar fiado" : "Enviar el 100% de esta venta a la deuda del cliente"}
                                                >
                                                    Fiar / CC
                                                </button>
                                            )}
                                            <input 
                                                type="number"
                                                className={`border-2 p-3 rounded-xl w-32 text-right font-mono text-xl outline-none transition ${
                                                    montoPagado === '0'
                                                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                                                    : 'bg-white border-gray-200 focus:border-blue-500 text-gray-900'
                                                }`} 
                                                placeholder={`$${total}`}
                                                value={montoPagado}
                                                onChange={(e) => setMontoPagado(e.target.value)}
                                                disabled={montoPagado === '0'}
                                                autoFocus
                                            />
                                        </div>
                                    </div>
                                    
                                    {/* LOGÍSTICA: Método de Entrega */}
                                    <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-3">
                                            Logística y Entrega
                                        </label>
                                        <div className="flex flex-col gap-3">
                                            <div className="flex gap-2">
                                                <button 
                                                    onClick={() => setDeliveryMethod('pickup')}
                                                    className={`flex-1 py-3 px-2 rounded-xl text-xs font-bold transition-all border-2 flex items-center justify-center gap-2 ${deliveryMethod === 'pickup' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-100 text-slate-500 hover:border-slate-300'}`}
                                                >
                                                    🏪 Retira en Local
                                                </button>
                                                <button 
                                                    onClick={() => setDeliveryMethod('delivery')}
                                                    className={`flex-1 py-3 px-2 rounded-xl text-xs font-bold transition-all border-2 flex items-center justify-center gap-2 ${deliveryMethod === 'delivery' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-100 text-slate-500 hover:border-slate-300'}`}
                                                >
                                                    🚚 Envío a Domicilio
                                                </button>
                                            </div>
                                            
                                            {deliveryMethod === 'delivery' && (
                                                <div className="animate-in fade-in zoom-in duration-200">
                                                    <select 
                                                        className="w-full p-3 bg-indigo-50/30 border border-indigo-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
                                                        value={dispatchWarehouseId}
                                                        onChange={(e) => setDispatchWarehouseId(Number(e.target.value))}
                                                    >
                                                        <option value="">Seleccione Depósito de Origen...</option>
                                                        {warehouses.map(w => (
                                                            <option key={w.id} value={w.id}>{w.name}</option>
                                                        ))}
                                                    </select>
                                                    {selectedCustomer && !selectedCustomer.latitud && (
                                                        <p className="text-[10px] font-bold text-orange-500 mt-2">⚠️ El cliente no tiene coordenadas configuradas en su perfil. (Se requerirá acción en TMS)</p>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    
                                    {/* CALCULADORA DE VUELTO */}
                                    {paymentType === 'CASH' && !isElectronicInvoice && parseFloat(montoPagado) > total && (
                                        <div className="text-center bg-emerald-50 text-emerald-700 border border-emerald-200 p-4 rounded-xl animate-in fade-in slide-in-from-top-2 duration-300 shadow-sm">
                                            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-600/80 mb-1">
                                                Vuelto a entregar
                                            </p>
                                            <p className="text-3xl font-bold font-mono tracking-tighter">
                                                $ {(parseFloat(montoPagado) - total).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        </div>
                                    )}

                                    {montoPagado === '0' && selectedCustomer && (
                                        <div className="text-center bg-indigo-50 text-indigo-700 border border-indigo-100 p-3 rounded-xl animate-in fade-in zoom-in-95 duration-200">
                                            <p className="text-xs font-bold leading-tight">
                                                Se enviarán <span className="font-bold text-indigo-900">${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span> a la <br/>Cuenta Corriente de {selectedCustomer.name}
                                            </p>
                                        </div>
                                    )}

                                    <div className="pt-2 space-y-4">
                                        {/* DETALLE DEL PUNTO DE VENTA */}
                                        <div className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-700 shadow-xl">
                                            <div className="px-4 py-2.5 bg-slate-800 border-b border-slate-700 flex items-center gap-2">
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                                    Configuración del Punto de Venta
                                                </span>
                                            </div>
                                            <div className="p-4 space-y-2.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase">Nombre</span>
                                                    <span className="text-xs font-bold text-white">{userPos?.name || 'No asignado'}</span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase">Nº Punto de Venta</span>
                                                    <span className="text-xs font-mono font-bold text-blue-400">{userPos?.number ? `#${String(userPos.number).padStart(4, '0')}` : 'N/A'}</span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase">Tipo</span>
                                                    <span className="text-xs font-bold text-white capitalize">{userPos?.type || 'Electrónico'}</span>
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase">Estado</span>
                                                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${userPos?.is_active !== false ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                                                        {userPos?.is_active !== false ? 'ACTIVO' : 'INACTIVO'}
                                                    </span>
                                                </div>
                                                <div className="border-t border-slate-700 pt-3 mt-1">
                                                    <div className="flex items-center justify-between mb-2">
                                                        <span className="text-[10px] font-bold text-slate-500 uppercase">Acceso a Depósitos</span>
                                                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${userPos?.allow_all_warehouses ? 'bg-blue-500/20 text-blue-400' : 'bg-amber-500/20 text-amber-400'}`}>
                                                            {userPos?.allow_all_warehouses ? 'ACCESO TOTAL' : 'RESTRINGIDO'}
                                                        </span>
                                                    </div>
                                                    {userPos?.allow_all_warehouses ? (
                                                        <div className="text-[10px] font-bold text-slate-500 text-center italic">
                                                            Puede vender desde cualquier depósito
                                                        </div>
                                                    ) : posWarehouses.length > 0 ? (
                                                        <div className="space-y-1 mt-1">
                                                            {posWarehouses.map((wh: any) => (
                                                                <div key={wh.id} className="flex items-center justify-between bg-slate-800/50 px-3 py-1.5 rounded-lg">
                                                                    <span className="text-xs font-bold text-white">#{wh.id} {wh.name}</span>
                                                                    <span className="text-[9px] font-bold text-slate-500">{wh.type}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <div className="text-[10px] font-bold text-slate-500 text-center italic">Sin depósitos</div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-2 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Vendedor</span>
                                                <div className={`flex items-center gap-1 font-bold text-xs capitalize ${salespersonId ? 'text-blue-600' : 'text-red-500'}`}>
                                                    <User size={12} /> {salespersons.find(s => s.id === salespersonId)?.name || (user?.realName || user?.username || 'Cargando...')}
                                                </div>
                                            </div>
                                            {!salespersonId && (
                                                <div className="text-[9px] bg-red-50 text-red-600 p-2 rounded-lg font-bold border border-red-100">
                                                    ⚠️ Usuario sin perfil de vendedor vinculado.
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                                            <span className="text-xs font-bold text-slate-600 uppercase">Factura AFIP</span>
                                            <label className="relative inline-flex items-center cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    className="sr-only peer"
                                                    checked={isElectronicInvoice}
                                                    onChange={e => {
                                                        setIsElectronicInvoice(e.target.checked);
                                                        if (e.target.checked && selectedCustomer) {
                                                            const cleanTaxId = (selectedCustomer.taxid || '').replace(/-/g, '');
                                                            setAfipDocNro(cleanTaxId);
                                                            const condition = selectedCustomer.ivacondition;
                                                            if (condition === 'Responsable Inscripto' || condition === 'Exento' || condition === 'Monotributo') {
                                                                setAfipDocType('80');
                                                            } else if (cleanTaxId.length >= 7 && cleanTaxId.length <= 8) {
                                                                setAfipDocType('96');
                                                            } else if (!cleanTaxId || cleanTaxId === '0') {
                                                                setAfipDocType('99');
                                                                setAfipDocNro('0');
                                                            } else {
                                                                setAfipDocType('96');
                                                            }
                                                        } else if (e.target.checked && !selectedCustomer) {
                                                            setAfipDocType('99');
                                                            setAfipDocNro('0');
                                                        }
                                                    }}
                                                />
                                                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                            </label>
                                        </div>

                                        {isElectronicInvoice && (
                                            <div className="grid grid-cols-2 gap-3 animate-in fade-in slide-in-from-top-2 p-1">
                                                <select
                                                    className="p-3 bg-white border-2 border-slate-100 rounded-xl text-xs font-bold"
                                                    value={afipDocType}
                                                    onChange={e => {
                                                        setAfipDocType(e.target.value);
                                                        if (e.target.value === '99') setAfipDocNro('0');
                                                    }}
                                                >
                                                    <option value="99">Sin Identificar (99)</option>
                                                    <option value="96">DNI (96)</option>
                                                    <option value="80">CUIT (80)</option>
                                                </select>
                                                <input
                                                    className="p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold"
                                                    placeholder="Documento"
                                                    value={afipDocNro}
                                                    onChange={e => setAfipDocNro(e.target.value)}
                                                    disabled={afipDocType === '99'}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="p-8 flex flex-col items-center">
                                    {!qrData ? (
                                        <>
                                            <div className="w-20 h-20 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-6">
                                                <QrCode size={40} />
                                            </div>
                                            <h3 className="text-lg font-bold text-gray-800 mb-2">Cobro con Mercado Pago</h3>
                                            <p className="text-sm text-gray-500 text-center mb-8">Se generará un código QR dinámico por <strong>${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</strong>.</p>
                                            
                                            <div className="w-full flex flex-col gap-3">
                                                <button
                                                    disabled={isSubmitting}
                                                    className="w-full py-4 bg-blue-600 text-white rounded-xl font-bold text-lg shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-[0.98] transition disabled:opacity-50"
                                                    onClick={handleGenerateQr}
                                                >
                                                    {isSubmitting ? 'GENERANDO QR...' : 'GENERAR QR AHORA'}
                                                </button>
                                                <button className="w-full py-3 text-gray-400 hover:text-gray-600 font-bold text-sm transition" onClick={() => setShowPaymentModal(false)}>VOLVER (ESC)</button>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="flex flex-col items-center w-full animate-in zoom-in-95 duration-300">
                                            <div className="p-6 bg-white border-2 border-gray-100 rounded-3xl shadow-sm mb-6">
                                                <QRCodeSVG value={qrData} size={220} />
                                            </div>
                                            <div className="flex items-center gap-3 mb-8">
                                                <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                                                <p className="text-sm font-bold text-blue-600 animate-pulse">Esperando pago del cliente...</p>
                                            </div>

                                            <div className="w-full flex flex-col gap-3">
                                                {import.meta.env.DEV && (
                                                    <button className="w-full py-2 bg-green-100 text-green-700 text-xs font-bold rounded-lg mb-2" onClick={handleCheckout}>[DEV] Simular Pago Aprobado</button>
                                                )}
                                                <button 
                                                    className="w-full py-4 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl font-bold text-sm transition" 
                                                    onClick={handleCancelMp}
                                                >
                                                    CANCELAR PAGO CON QR
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* STICKY FOOTER: ACTIONS */}
                        <div className="p-6 bg-gray-50 flex flex-col gap-3 border-t shrink-0">
                            <button
                                disabled={(user?.role === 'Sales' && !salespersonId) || isSubmitting}
                                className="w-full py-4 bg-green-600 text-white rounded-2xl font-bold text-xl shadow-lg shadow-green-100 hover:bg-green-700 active:scale-[0.98] transition disabled:opacity-30 disabled:grayscale relative overflow-hidden"
                                onClick={handleCheckout}
                            >
                                {isSubmitting ? (
                                    <div className="flex items-center justify-center gap-2">
                                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                        <span>PROCESANDO...</span>
                                    </div>
                                ) : (
                                    'FINALIZAR VENTA [ENTER]'
                                )}
                            </button>
                            <button className="w-full py-2 text-gray-400 hover:text-gray-600 font-bold text-sm transition" onClick={() => setShowPaymentModal(false)}>VOLVER (ESC)</button>
                        </div>
                    </div>
                </div>
            )}
            
            {/* LOADING OVERLAY */}
            {isSubmitting && (
                <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[1000] animate-in fade-in duration-300">
                    <div className="bg-white p-12 rounded-[40px] shadow-2xl flex flex-col items-center gap-8 max-w-sm w-full mx-4 border border-white/20 animate-in zoom-in slide-in-from-bottom-10 duration-500">
                        <div className="relative">
                            <div className="absolute inset-0 bg-blue-500/10 rounded-full blur-3xl animate-pulse"></div>
                            <img
                                src="/logo-senda.png"
                                alt="Senda POS"
                                className="w-32 h-32 object-contain relative z-10 animate-bounce transition-all duration-1000"
                            />
                        </div>
                        <div className="text-center space-y-3">
                            <h2 className="text-2xl font-bold text-slate-800 tracking-tight leading-none uppercase">
                                {isElectronicInvoice ? 'Autorizando Factura' : 'Procesando Venta'}
                            </h2>
                            <p className="text-sm font-bold text-slate-400 uppercase tracking-widest leading-none">
                                {isElectronicInvoice ? 'Conectando con servidores AFIP...' : 'Registrando operación en base de datos...'}
                            </p>
                        </div>
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden relative">
                            <div className="absolute inset-0 bg-gradient-to-r from-blue-400 to-indigo-500 w-1/2 rounded-full animate-[loading_2s_infinite_ease-in-out]"></div>
                        </div>
                        <style>{`
                            @keyframes loading {
                                0% { transform: translateX(-100%); width: 30%; }
                                50% { width: 60%; }
                                100% { transform: translateX(350%); width: 30%; }
                            }
                        `}</style>
                        <p className="text-[10px] font-bold text-blue-500 uppercase tracking-[0.2em] animate-pulse">Por favor espere</p>
                    </div>
                </div>
            )}

            {/* SUCCESS MODAL (Designed AFIP Response) */}
            {showSuccessModal && (
                <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-xl flex items-center justify-center z-[2000] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-md max-h-[90vh] rounded-[40px] shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in slide-in-from-bottom-12 duration-500 flex flex-col">
                        {/* Header with Background Gradient (Sticky) */}
                        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-6 sm:p-10 text-center relative overflow-hidden shrink-0">
                            <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
                            <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-48 h-48 bg-black/10 rounded-full blur-2xl"></div>

                            <div className="relative z-10">
                                <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-2xl animate-bounce">
                                    <CheckCircle size={32} className="text-emerald-500" strokeWidth={3} />
                                </div>
                                <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">¡Venta Exitosa!</h2>
                                <p className="text-emerald-50/80 font-bold uppercase tracking-widest text-[9px] mt-1">Operación procesada correctamente</p>
                            </div>
                        </div>

                        {/* Content (Scrollable) */}
                        <div className="flex-1 overflow-y-auto p-6 sm:p-10 space-y-6 sm:space-y-8 custom-scrollbar">
                            {successData?.afip ? (
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3 text-emerald-600">
                                        <FileText size={20} />
                                        <span className="text-xs font-bold uppercase tracking-[0.2em]">Factura Autorizada</span>
                                    </div>

                                    <div className="bg-slate-50 p-6 rounded-2xl space-y-4 shadow-inner border border-slate-200">
                                        <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                                            <span className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Subtotal Gravado</span>
                                            <span className="font-mono font-bold text-slate-800">${successData.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                        </div>
                                        <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                                            <span className="text-blue-500 font-bold uppercase text-[10px] tracking-widest italic flex items-center gap-1">IVA (+)</span>
                                            <span className="font-mono font-bold text-blue-600">${successData.iva.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                        </div>
                                        <div className="flex justify-between items-end pt-2">
                                            <span className="text-slate-900 font-bold uppercase text-xs tracking-[0.2em]">Total Final</span>
                                            <div className="text-right">
                                                <span className="text-3xl sm:text-4xl font-bold font-mono tracking-tighter text-slate-900 block">${successData.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                                <span className="text-[10px] font-bold text-slate-400 uppercase italic">Impuestos Incluidos</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-slate-50 rounded-3xl p-6 space-y-3 border border-slate-100">
                                        <div className="flex justify-between items-center pb-3 border-b border-slate-200/50">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Punto de Venta</span>
                                            <span className="font-mono font-bold text-slate-700"># {successData.afip.ptoVta || '00001'}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-1">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Nº CAE (Autorización)</span>
                                            <span className="font-mono font-bold text-blue-600 tracking-wider text-xs sm:text-sm">{successData.afip.cae}</span>
                                        </div>
                                        <div className="flex justify-between items-center pt-1">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Vencimiento CAE</span>
                                            <span className="font-mono font-bold text-slate-700">{successData.afip.vencimiento}</span>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3 text-blue-600">
                                        <FileText size={20} />
                                        <span className="text-xs font-bold uppercase tracking-[0.2em]">Recibo Interno</span>
                                    </div>
                                    <div className="bg-slate-50 rounded-3xl p-8 text-center border border-slate-100">
                                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Comprobante Nº</div>
                                        <div className="text-4xl font-bold text-slate-800 tracking-tighter">#{successData?.docNumber || successData?.saleId}</div>
                                    </div>
                                </div>
                            )}

                            {/* Logo Senda at the bottom of content */}
                            <div className="flex justify-center pt-2 opacity-20 grayscale">
                                <img src="/logo-senda.png" alt="Senda POS" className="h-4 object-contain" />
                            </div>
                        </div>

                        {/* Actions (Sticky Footer) */}
                        <div className="p-6 sm:px-10 sm:pb-10 pt-4 bg-white border-t border-slate-100 shrink-0">
                            <div className="flex flex-col gap-2">
                                <button
                                    onClick={() => setShowSuccessModal(false)}
                                    className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold text-sm uppercase tracking-[0.3em] shadow-xl hover:bg-black active:scale-[0.98] transition-all flex items-center justify-center gap-3"
                                >
                                    CERRAR MENSAJE <ChevronRight size={18} />
                                </button>
                                <button
                                    onClick={() => setPrintSaleId(successData.saleId)}
                                    className="w-full py-3 text-slate-400 font-bold text-xs uppercase tracking-widest hover:text-blue-600 transition flex items-center justify-center gap-2 group"
                                >
                                    <Printer size={16} className="group-hover:animate-bounce" /> Imprimir Comprobante
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {printSaleId && (
                <PrintableInvoice
                    saleId={printSaleId}
                    onClose={() => setPrintSaleId(null)}
                />
            )}

            {/* FEEDBACK MODAL (Modern) */}
            {feedbackModal.show && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-[5000] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-md max-h-[90vh] rounded-[32px] shadow-[0_32px_80px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in slide-in-from-bottom-12 duration-500 border border-white/20 flex flex-col">
                        <div className={`p-8 text-white shrink-0 ${
                            feedbackModal.type === 'error' ? 'bg-gradient-to-br from-red-500 to-rose-700' :
                            feedbackModal.type === 'warning' ? 'bg-gradient-to-br from-amber-400 to-orange-600' :
                            feedbackModal.type === 'success' ? 'bg-gradient-to-br from-emerald-400 to-teal-600' :
                            'bg-gradient-to-br from-blue-500 to-indigo-700'
                        } text-center relative overflow-hidden`}>
                            <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-48 h-48 bg-white/10 rounded-full blur-3xl"></div>
                            
                            <div className="w-16 h-16 bg-white/20 backdrop-blur-xl rounded-2xl flex items-center justify-center mx-auto mb-4 border border-white/30">
                                {feedbackModal.type === 'error' && <X size={32} strokeWidth={3} />}
                                {feedbackModal.type === 'warning' && <AlertTriangle size={32} strokeWidth={3} />}
                                {feedbackModal.type === 'success' && <CheckCircle size={32} strokeWidth={3} />}
                                {feedbackModal.type === 'info' && <FileText size={32} strokeWidth={3} />}
                            </div>
                            
                            <h3 className="text-2xl font-bold tracking-tight">{feedbackModal.title}</h3>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-8 text-center space-y-6 bg-white custom-scrollbar">
                            <p className="text-slate-600 font-medium leading-relaxed">
                                {feedbackModal.message}
                            </p>
                        </div>
                        
                        <div className="p-8 bg-white border-t border-slate-50 shrink-0">
                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={() => {
                                        if (feedbackModal.onConfirm) feedbackModal.onConfirm();
                                        else setFeedbackModal({ ...feedbackModal, show: false });
                                    }}
                                    className={`w-full py-4 rounded-xl font-bold text-xs uppercase tracking-[0.2em] shadow-xl transition-all active:scale-[0.98] ${
                                        feedbackModal.type === 'error' ? 'bg-red-600 text-white hover:bg-red-700 shadow-red-500/20' :
                                        feedbackModal.type === 'warning' ? 'bg-orange-500 text-white hover:bg-orange-600 shadow-orange-500/20' :
                                        feedbackModal.type === 'success' ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-500/20' :
                                        'bg-slate-900 text-white hover:bg-black shadow-slate-900/20'
                                    }`}
                                >
                                    {feedbackModal.confirmLabel || 'ACEPTAR'}
                                </button>
                                
                                {feedbackModal.onCancel && (
                                    <button
                                        onClick={() => {
                                            feedbackModal.onCancel!();
                                        }}
                                        className="w-full py-3 text-slate-400 font-bold text-[10px] uppercase tracking-widest hover:text-slate-600 transition"
                                    >
                                        USAR EXISTENTE (SIN CAMBIOS)
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PointOfSale;

