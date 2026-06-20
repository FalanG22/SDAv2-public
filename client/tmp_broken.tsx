import { useState, useEffect, useRef } from 'react';
import { api, extractRows } from '../services/api';
import { Search, Trash2, User, CreditCard, X, Package, Box, CheckCircle, FileText, Printer, ChevronRight, Plus, AlertTriangle, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import PrintableInvoice from './PrintableInvoice';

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
    const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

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
    const [feedbackModal, setFeedbackModal] = useState<{ show: boolean, type: 'info' | 'warning' | 'error' | 'success', title: string, message: string, onConfirm?: () => void, confirmLabel?: string, onCancel?: () => void }>({ show: false, type: 'info', title: '', message: '' });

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
            // Handle polling cleanup
    useEffect(() => {
        return () => {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        };
    }, []);

    // Handles checkout submission
    const handleCheckout = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        try {
            const totalVenta = cart.reduce((sum, i) => sum + i.total, 0); // Gross total
            const subtotalNeto = cart.reduce((sum, i) => {
                const rate = (i.ivaRate || 21) / 100;
                return sum + (i.price * i.qty); // i.price is net
            }, 0);
            const montoIVA = totalVenta - subtotalNeto;

            const montoAPagarFormateado = montoPagado !== '' ? Number(montoPagado) : totalVenta;
            
            const response = await api.post('/sales', {
                items: cart.map(i => ({ variantId: i.id, qty: i.qty, price: i.price, total: i.total, ivaRate: i.ivaRate })),
                total: totalVenta,
                subtotal: subtotalNeto,
                iva: montoIVA,
                customerId: selectedCustomer?.id || null,
                salespersonId: salespersonId,
                dailyCashId: 1,
                paymentMethod: paymentType === 'MP_QR' ? 'MERCADO PAGO QR' : 'Efectivo',
                cajaId: selectedCajaId || undefined,
                amountPaid: paymentType === 'MP_QR' ? totalVenta : montoAPagarFormateado,
                isElectronicInvoice,
                afipData: isElectronicInvoice ? {
                    docTipo: parseInt(afipDocType),
                    docNro: afipDocNro,
                    tipoComprobante: (selectedCustomer?.ivacondition === 'Responsable Inscripto' && afipDocType === '80') ? 1 : 6
                } : null
            });
            
            if (response.data && response.data.saleId) {
                setSuccessData({
                    ...response.data,
                    subtotal: subtotalNeto,
                    iva: montoIVA,
                    total: totalVenta
                });
                setCart([]);
                setSelectedCustomer(null);
                setIsElectronicInvoice(false);
                setAfipDocNro('');
                setMontoPagado('');
                setPaymentType('CASH');
                setQrData(null);
                setMpExternalRef(null);
                setIsPollingMp(false);
                setShowPaymentModal(false);
                setShowSuccessModal(true);

                // Refresh stats
                api.get('/dashboard/stats').then(res => {
                    if (res.data && res.data.stockByLine) setLineStats(res.data.stockByLine);
                });
            }
        } catch (e: any) {
            const msg = e.response?.data?.error || e.response?.data?.details || 'Error al procesar la venta';
            setFeedbackModal({ show: true, type: 'error', title: 'Error en Venta', message: msg });
        } finally {
            setIsSubmitting(false);
        }
    };

    // MP Polling logic
    const pollMpStatus = async (extRef: string) => {
        try {
            const res = await api.get(`/mp/order-status/${extRef}`);
            if (res.data.status === 'paid') {
                if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
                setIsPollingMp(false);
                // Trigger successful checkout
                await handleCheckout();
            }
        } catch (e) {
            console.error('Polling error', e);
        }
    };

    const handleGenerateQr = async () => {
        setIsSubmitting(true);
        try {
            const totalVenta = cart.reduce((sum, i) => sum + i.total, 0);
            const res = await api.post('/mp/qr-order', {
                total_amount: totalVenta,
                title: 'Venta POS'
            });
            
            if (res.data.qr_data && res.data.external_reference) {
                setQrData(res.data.qr_data);
                setMpExternalRef(res.data.external_reference);
                setIsPollingMp(true);
                
                // Start polling every 3 seconds
                pollIntervalRef.current = setInterval(() => {
                    pollMpStatus(res.data.external_reference);
                }, 3000);
            }
        } catch (e: any) {
            const msg = e.response?.data?.error || e.message;
            setFeedbackModal({ show: true, type: 'error', title: 'Error Mercado Pago', message: msg });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancelMp = () => {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        setIsPollingMp(false);
        setQrData(null);
        setMpExternalRef(null);
        setPaymentType('CASH');
    };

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
            window.removeEventListener('resize', handleResize);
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
            setStockResults(response.data || []);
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

    const addToCart = (product: any) => {
        setCart(prev => {
            const existing = prev.find(item => item.id === product.id);
            // Extract IVA rate from ivaName (e.g., "Gravado 21.00 %" -> 21)
            let ivaRate = 21; // Default
            if (product.ivaName) {
                const match = product.ivaName.match(/(\d+(\.\d+)?)/);
                if (match) ivaRate = parseFloat(match[1]);
            }
            const priceNet = Number(product.retailprice) || 0;

            if (existing) {
                const newQty = Number(existing.qty) + 1;
                return prev.map(item =>
                    item.id === product.id
                        ? { ...item, qty: newQty, total: newQty * priceNet * (1 + ivaRate / 100) }
                        : item
                );
            }

            return [...prev, {
                id: product.id,
                sku: product.sku,
                name: product.name,
                qty: 1,
                price: priceNet, // Treat as Net (Precio de Lista)
                total: priceNet * (1 + ivaRate / 100), // Gross total for this line
                stock: Number(product.stock) || 0,
                ivaRate: ivaRate
            }];
        });
        setExpandedItemId(product.id);
        setQuery('');
        setShowSearchModal(false);
        setSearchResults([]);
    };

    const updateQty = (id: number, newQty: number) => {
        if (newQty < 1) return;
        setCart(prev => prev.map(item =>
            item.id === id ? { ...item, qty: newQty, total: newQty * Number(item.price) * (1 + (item.ivaRate || 0) / 100) } : item
        ));
    };

    const removeFromCart = (id: number) => {
        setCart(prev => prev.filter(item => item.id !== id));
    };

    // Calculate totals assuming price is Net (Precio de Lista)
    const calculateTotal = () => {
        return cart.reduce((acc, item) => acc + (item.price * item.qty * (1 + (item.ivaRate || 0) / 100)), 0);
    };
    const calculateNet = () => {
        return cart.reduce((acc, item) => acc + (item.price * item.qty), 0);
    };

    const total = calculateTotal();
    const subtotal = calculateNet();
    const iva = total - subtotal;

    return (
        <div className="h-screen flex flex-col bg-gray-100 font-sans overflow-hidden">
            {/* TOP BAR */}
            <div className="bg-slate-900 px-4 py-3 text-white flex flex-wrap gap-4 items-center shadow-2xl z-20 border-b border-white/10">
                <div className="flex items-center gap-3">
                    <img src="/logo-senda.png" alt="Logo" className="w-12 h-12 object-contain" />
                    <h1 className="font-black text-xl uppercase tracking-tighter italic text-white hidden sm:block">POS</h1>
                </div>

                <form onSubmit={handleSearchSubmit} className="flex-1 min-w-[200px] relative group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" size={20} />
                    <input
                        ref={searchInputRef}
                        className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-800 text-white font-mono text-lg border-2 border-transparent focus:border-blue-500 focus:bg-slate-900 outline-none transition-all placeholder-slate-500 shadow-inner"
                        placeholder="Escanear Producto o Escribir SKU... [F9 Búsqueda]"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                </form>

                <div className="flex items-center gap-3">
                    <div className="hidden lg:flex flex-col items-end gap-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        <div className="flex gap-2">
                            <span className="bg-slate-800 px-2 py-0.5 rounded border border-white/5">Caja: 01</span>
                            <span className="bg-blue-600/20 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20">Vendedor: {user?.realname || user?.username || 'Demo'}</span>
                        </div>
                    </div>
                    {selectedCustomer && (
                        <div className="bg-emerald-500 text-white px-3 py-1.5 rounded-lg font-black text-xs uppercase shadow-lg shadow-emerald-500/20 flex items-center gap-2">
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
                                                        <span className="text-slate-400 text-[10px] font-black">{isExpanded ? '-' : '+'}</span>
                                                    </div>
                                                    <span className="font-bold text-slate-800 text-sm truncate">{item.name}</span>
                                                </div>
                                                <div className="flex items-center gap-3 shrink-0">
                                                    <span className="text-blue-600 font-black bg-blue-50 px-2 py-0.5 rounded text-xs">x{item.qty}</span>
                                                    <span className="font-black text-slate-900 text-base w-[80px] text-right">${item.total.toLocaleString()}</span>
                                                </div>
                                            </div>

                                            {/* Vista Expandida */}
                                            {isExpanded && (
                                                <div className="px-3 pb-4 pt-1 border-t border-slate-50 bg-slate-50/50">
                                                    <div className="flex justify-between items-start mb-3">
                                                        <div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">SKU: {item.sku}</div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase mt-0.5">IVA: {item.ivaRate}%</div>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">P. Unitario</div>
                                                            <div className="text-sm font-bold text-slate-600">${item.price.toLocaleString()}</div>
                                                        </div>
                                                    </div>
                                                    
                                                    <div className="flex items-center justify-between gap-4 mt-2">
                                                        <div className="flex items-center gap-1 bg-white p-1 rounded-xl shadow-sm border border-slate-200 flex-1 justify-center max-w-[160px]">
                                                            <button onClick={() => updateQty(item.id, item.qty - 1)} className="w-12 h-10 rounded-lg bg-slate-50 text-slate-600 font-black text-lg hover:bg-slate-100 active:bg-slate-200">-</button>
                                                            <input
                                                                type="number"
                                                                className="w-12 text-center bg-transparent font-black text-blue-600 text-lg outline-none"
                                                                value={item.qty}
                                                                onChange={(e) => updateQty(item.id, parseInt(e.target.value) || 1)}
                                                            />
                                                            <button onClick={() => updateQty(item.id, item.qty + 1)} className="w-12 h-10 rounded-lg bg-slate-50 text-slate-600 font-black text-lg hover:bg-slate-100 active:bg-slate-200">+</button>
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
                                    <tr className="text-[10px] uppercase font-black tracking-widest">
                                        <th className="p-4">SKU / Variante</th>
                                        <th className="p-4">Producto</th>
                                        <th className="p-4 text-center">Stock</th>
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
                                                <div className="text-xs font-bold text-slate-400 uppercase tracking-tighter mb-1">Disponible</div>
                                                <div className={`text-lg font-black ${item.stock <= 5 ? 'text-red-500' : 'text-emerald-600'}`}>
                                                    {item.stock}
                                                </div>
                                            </td>
                                            <td className="p-4 text-center">
                                                <div className="flex items-center justify-center gap-2 group">
                                                    <button onClick={() => updateQty(item.id, item.qty - 1)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">-</button>
                                                    <input
                                                        type="number"
                                                        className="w-12 text-center bg-transparent font-black text-blue-600 outline-none"
                                                        value={item.qty}
                                                        onChange={(e) => updateQty(item.id, parseInt(e.target.value) || 1)}
                                                    />
                                                    <button onClick={() => updateQty(item.id, item.qty + 1)} className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">+</button>
                                                </div>
                                            </td>
                                            <td className="p-4 text-right font-medium text-slate-500">${item.price.toLocaleString()}</td>
                                            <td className="p-4 text-right font-black text-slate-900 text-lg">${item.total.toLocaleString()}</td>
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
                                <span className="text-lg sm:text-xl font-black">{cart.length}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-widest">Unidades</span>
                                <span className="text-lg sm:text-xl font-black">{cart.reduce((a, b) => a + b.qty, 0)}</span>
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
                                <div className={`${isMobile ? 'text-3xl' : 'text-5xl'} font-black text-white bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent drop-shadow-sm font-mono tracking-tighter`}>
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
                        className={`${isMobile ? 'col-span-4 h-14' : 'h-24'} rounded-2xl shadow-xl shadow-emerald-500/20 text-xl font-black transition flex flex-col items-center justify-center bg-emerald-500 text-white hover:bg-emerald-600 active:scale-95 disabled:opacity-30 disabled:grayscale disabled:scale-100 disabled:shadow-none`}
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
                        className={`${isMobile ? 'hidden' : 'h-12 mt-auto'} bg-white text-slate-400 hover:text-red-500 rounded-2xl border-2 border-slate-100 hover:border-red-100 transition flex items-center justify-center text-[10px] font-black uppercase`}
                    >
                        ANULAR VENTA
                    </button>

                    {isMobile && cart.length > 0 && (
                         <button
                         onClick={() => { if (confirm('¿Seguro desea cancelar la venta?')) { setCart([]); setSelectedCustomer(null); } }}
                         className={`col-span-4 h-10 mt-1 bg-red-50 text-red-500 rounded-xl border border-red-100 transition flex items-center justify-center text-[10px] font-black uppercase`}
                     >
                         <Trash2 size={14} className="mr-2"/> ANULAR VENTA
                     </button>
                    )}

                    {!isMobile && <div className="text-[9px] text-slate-300 text-center font-black uppercase tracking-widest">SENDA POS v3.0</div>}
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
                                            <th className="p-3 text-right">STOCK</th>
                                            <th className="p-3"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {searchResults.map(res => (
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
                                                <td className={`p-3 text-right font-bold ${res.stock > 0 ? 'text-green-600' : 'text-red-500'}`}>{res.stock}</td>
                                                <td className="p-3 text-right">
                                                    <button className="bg-blue-600 text-white px-3 py-1 rounded text-xs opacity-0 group-hover:opacity-100 transition">AGREGAR</button>
                                                </td>
                                            </tr>
                                        ))}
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
                                        <p className="text-[10px] text-gray-300 uppercase font-black tracking-widest mt-1">Escribe para buscar o presiona el botón de abajo</p>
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
                                    <h3 className="text-[10px] font-black uppercase text-gray-400 border-b pb-1 tracking-widest">Datos Fiscales</h3>
                                    <div>
                                        <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Nombre Comercial</label>
                                        <input 
                                            required 
                                            autoFocus
                                            className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                            value={newCustomerForm.name}
                                            onChange={e => setNewCustomerForm({...newCustomerForm, name: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Razón Social</label>
                                        <input 
                                            className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                            value={newCustomerForm.legalname}
                                            onChange={e => setNewCustomerForm({...newCustomerForm, legalname: e.target.value})}
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">CUIT / CUIL</label>
                                            <input 
                                                className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-mono font-bold text-sm"
                                                value={newCustomerForm.taxid}
                                                onChange={e => setNewCustomerForm({...newCustomerForm, taxid: e.target.value})}
                                                placeholder="Solo números"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">IVA</label>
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
                                    <h3 className="text-[10px] font-black uppercase text-gray-400 border-b pb-1 tracking-widest">Contacto y Ubicación</h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Email</label>
                                            <input 
                                                type="email"
                                                className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                                value={newCustomerForm.email}
                                                onChange={e => setNewCustomerForm({...newCustomerForm, email: e.target.value})}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Teléfono</label>
                                            <input 
                                                className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                                value={newCustomerForm.phone}
                                                onChange={e => setNewCustomerForm({...newCustomerForm, phone: e.target.value})}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Dirección</label>
                                        <input 
                                            className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-sm"
                                            value={newCustomerForm.address}
                                            onChange={e => setNewCustomerForm({...newCustomerForm, address: e.target.value})}
                                        />
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <div>
                                            <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Localidad</label>
                                            <input className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-[11px]" value={newCustomerForm.city} onChange={e => setNewCustomerForm({...newCustomerForm, city: e.target.value})} />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Prov.</label>
                                            <input className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-[11px]" value={newCustomerForm.state} onChange={e => setNewCustomerForm({...newCustomerForm, state: e.target.value})} />
                                        </div>
                                        <div>
                                            <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">C.P.</label>
                                            <input className="w-full p-2.5 border-2 border-gray-100 rounded-xl focus:border-emerald-500 outline-none font-bold text-[11px]" value={newCustomerForm.zip_code} onChange={e => setNewCustomerForm({...newCustomerForm, zip_code: e.target.value})} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[9px] font-black uppercase text-gray-500 mb-1">Notas / Observaciones</label>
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
                                <div className="grid grid-cols-2 gap-4">
                                    {stockResults.map(res => (
                                        <div key={res.id} className="border rounded p-3 bg-white shadow-sm flex justify-between items-center">
                                            <div>
                                                <div className="font-mono text-xs text-brand-600">{res.sku}</div>
                                                <div className="font-bold">{res.name}</div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-xs text-gray-400 uppercase">Disponible</div>
                                                <div className={`text-2xl font-bold ${res.stock > 0 ? 'text-green-600' : 'text-red-600'}`}>{res.stock}</div>
                                            </div>
                                        </div>
                                    ))}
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
                    <div className="bg-white w-[500px] rounded-2xl shadow-2xl overflow-hidden border-t-8 border-green-600 animate-in slide-in-from-bottom duration-300">
                        <div className="p-6 text-center border-b bg-gray-50">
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

                        {/* PAYMENT TABS */}
                        <div className="flex border-b border-gray-200">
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

                        {paymentType === 'CASH' ? (
                          <>
                          <div className="p-8 space-y-4">
                              <div className="flex justify-between items-center group">
                                  <label className="font-bold text-gray-600 group-hover:text-green-600 transition">Caja / Destino</label>
                                  <select 
                                      className="border-2 border-gray-200 focus:border-green-500 p-3 rounded-lg w-48 text-right font-bold text-sm outline-none transition" 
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
                                              className={`border px-4 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap shadow-sm ${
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
                                          className={`border-2 p-3 rounded-lg w-32 text-right font-mono text-xl outline-none transition ${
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
                              {montoPagado === '0' && selectedCustomer && (
                                  <div className="text-center bg-indigo-50 text-indigo-700 border border-indigo-100 p-3 rounded-xl animate-in fade-in zoom-in-95 duration-200 mt-2">
                                      <p className="text-xs font-bold leading-tight">
                                          Se enviarán <span className="font-black text-indigo-900">${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span> a la <br/>Cuenta Corriente de {selectedCustomer.name}
                                      </p>
                                  </div>
                              )}

                              <div className="pt-4 border-t space-y-4">
                                <div className="flex flex-col gap-2 p-4 bg-slate-50 rounded-xl border border-slate-100">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Vendedor de la Sesión</span>
                                        <div className={`flex items-center gap-1 font-bold text-xs capitalize ${salespersonId ? 'text-blue-600' : 'text-red-500'}`}>
                                            <User size={12} /> {salespersons.find(s => s.id === salespersonId)?.name || (user?.realName || user?.username || 'Cargando...')}
                                        </div>
                                    </div>
                                    {!salespersonId && (
                                        <div className="text-[9px] bg-red-50 text-red-600 p-2 rounded-lg font-bold border border-red-100 animate-pulse">
                                            ⚠️ ATENCIÓN: No se encontró un perfil de vendedor para este usuario.
                                            Contacte al administrador para vincular su nombre en "Fuerza de Ventas".
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                                    <span className="text-xs font-black text-slate-600 uppercase">Facturación Electrónica (AFIP)</span>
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
                                    <div className="grid grid-cols-2 gap-3 animate-in fade-in slide-in-from-top-2">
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
                                            <option value="91">Extranjeros (91)</option>
                                        </select>
                                        <input
                                            className="p-3 bg-white border-2 border-slate-100 rounded-xl text-sm font-bold"
                                            placeholder="Nro Documento"
                                            value={afipDocNro}
                                            onChange={e => setAfipDocNro(e.target.value)}
                                            disabled={afipDocType === '99'}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="p-6 bg-gray-50 flex flex-col gap-3 border-t">
                            <button
                                disabled={(user?.role === 'Sales' && !salespersonId) || isSubmitting}
                                className="w-full py-4 bg-green-600 text-white rounded-xl font-bold text-xl shadow-lg hover:bg-green-700 active:scale-[0.98] transition disabled:opacity-30 disabled:grayscale relative overflow-hidden"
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
                            <button className="w-full py-2 text-gray-400 hover:text-gray-600 font-semibold text-sm transition" onClick={() => setShowPaymentModal(false)}>VOLVER (ESC)</button>
                        </div>
                        </>
                      ) : (
                        <div className="p-8 flex flex-col items-center">
                            {!qrData ? (
                                <>
                                    <div className="w-20 h-20 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-6">
                                        <QrCode size={40} />
                                    </div>
                                    <h3 className="text-lg font-bold text-gray-800 mb-2">Cobro con Mercado Pago</h3>
                                    <p className="text-sm text-gray-500 text-center mb-8">Se generará un código QR dinámico por <strong>${total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</strong> para que el cliente escanee desde su aplicación.</p>
                                    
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
                                        {/* For testing/demo purposes since polling might fail if no real MP account */}
                                        {process.env.NODE_ENV === 'development' && (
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
                            <h2 className="text-2xl font-black text-slate-800 tracking-tight leading-none uppercase">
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
                        <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em] animate-pulse">Por favor espere</p>
                    </div>
                </div>
            )}

            {/* SUCCESS MODAL (Designed AFIP Response) */}
            {showSuccessModal && (
                <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-xl flex items-center justify-center z-[2000] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-md rounded-[40px] shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in slide-in-from-bottom-12 duration-500">
                        {/* Header with Background Gradient */}
                        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-10 text-center relative overflow-hidden">
                            <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
                            <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-48 h-48 bg-black/10 rounded-full blur-2xl"></div>

                            <div className="relative z-10">
                                <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center mx-auto mb-6 shadow-2xl animate-bounce">
                                    <CheckCircle size={48} className="text-emerald-500" strokeWidth={3} />
                                </div>
                                <h2 className="text-3xl font-black text-white tracking-tight">¡Venta Exitosa!</h2>
                                <p className="text-emerald-50/80 font-bold uppercase tracking-widest text-[10px] mt-2">La operación ha sido procesada correctamente</p>
                            </div>
                        </div>

                        {/* Content */}
                        <div className="p-10 space-y-8">
                            {successData?.afip ? (
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3 text-emerald-600">
                                        <FileText size={20} />
                                        <span className="text-xs font-black uppercase tracking-[0.2em]">Factura Autorizada</span>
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
                                            <span className="text-slate-900 font-black uppercase text-xs tracking-[0.2em]">Total Final</span>
                                            <div className="text-right">
                                                <span className="text-4xl font-black font-mono tracking-tighter text-slate-900 block">${successData.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                                <span className="text-[10px] font-bold text-slate-400 uppercase italic">Impuestos Incluidos</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-slate-50 rounded-3xl p-6 space-y-4 border border-slate-100">
                                        <div className="flex justify-between items-center pb-4 border-b border-slate-200/50">
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Punto de Venta</span>
                                            <span className="font-mono font-bold text-slate-700"># {successData.afip.ptoVta || '00001'}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-2">
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nº CAE (Autorización)</span>
                                            <span className="font-mono font-black text-blue-600 tracking-wider text-sm">{successData.afip.cae}</span>
                                        </div>
                                        <div className="flex justify-between items-center pt-2">
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Vencimiento CAE</span>
                                            <span className="font-mono font-bold text-slate-700">{successData.afip.vencimiento}</span>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    <div className="flex items-center gap-3 text-blue-600">
                                        <FileText size={20} />
                                        <span className="text-xs font-black uppercase tracking-[0.2em]">Recibo Interno</span>
                                    </div>
                                    <div className="bg-slate-50 rounded-3xl p-8 text-center border border-slate-100">
                                        <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Comprobante Nº</div>
                                        <div className="text-4xl font-black text-slate-800 tracking-tighter">#{successData?.docNumber || successData?.saleId}</div>
                                    </div>
                                </div>
                            )}

                            {/* Actions */}
                            <div className="flex flex-col gap-3 pt-4">
                                <button
                                    onClick={() => setShowSuccessModal(false)}
                                    className="w-full py-5 bg-slate-900 text-white rounded-2xl font-black text-sm uppercase tracking-[0.3em] shadow-xl hover:bg-black active:scale-[0.98] transition-all flex items-center justify-center gap-3"
                                >
                                    Cerrar Mensaje <ChevronRight size={18} />
                                </button>
                                <button
                                    onClick={() => setPrintSaleId(successData.saleId)}
                                    className="w-full py-4 text-slate-400 font-bold text-xs uppercase tracking-widest hover:text-blue-600 transition flex items-center justify-center gap-2 group"
                                >
                                    <Printer size={16} className="group-hover:animate-bounce" /> Imprimir Comprobante
                                </button>
                            </div>

                            {/* Logo Senda at the bottom */}
                            <div className="flex justify-center pt-6 opacity-30 grayscale hover:grayscale-0 transition-all duration-700">
                                <img src="/logo-senda.png" alt="Senda POS" className="h-6 object-contain" />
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
                    <div className="bg-white w-full max-w-md rounded-[32px] shadow-[0_32px_80px_rgba(0,0,0,0.5)] overflow-hidden animate-in zoom-in slide-in-from-bottom-12 duration-500 border border-white/20">
                        <div className={`p-8 text-white ${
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
                            
                            <h3 className="text-2xl font-black tracking-tight">{feedbackModal.title}</h3>
                        </div>
                        
                        <div className="p-8 text-center space-y-6 bg-white">
                            <p className="text-slate-600 font-medium leading-relaxed">
                                {feedbackModal.message}
                            </p>
                            
                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={() => {
                                        if (feedbackModal.onConfirm) feedbackModal.onConfirm();
                                        else setFeedbackModal({ ...feedbackModal, show: false });
                                    }}
                                    className={`w-full py-4 rounded-xl font-black text-xs uppercase tracking-[0.2em] shadow-xl transition-all active:scale-[0.98] ${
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
