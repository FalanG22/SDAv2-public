import { useState, useEffect } from 'react';
import { api, extractRows } from '../services/api';
import {
    Users, Phone, Mail, MapPin, Search, Calendar,
    CreditCard, ArrowRight, TrendingUp, Package,
    ChevronRight, ArrowUpRight, ArrowDownRight, User,
    ClipboardList, Tag, Plus, CheckCircle, Clock, AlertCircle, Send, X,
    Eye, Printer, History, LayoutGrid
} from 'lucide-react';
import PrintableInvoice from './PrintableInvoice';

const Customer360 = () => {
    const [customers, setCustomers] = useState<any[]>([]);
    const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
    const [history, setHistory] = useState<any[]>([]);
    const [tickets, setTickets] = useState<any[]>([]);
    const [stats, setStats] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [newTicket, setNewTicket] = useState({
        title: '',
        description: '',
        type: 'Note',
        priority: 'Medium',
        dueDate: ''
    });
    const [viewingSale, setViewingSale] = useState<any>(null);
    const [printInvoiceId, setPrintInvoiceId] = useState<number | null>(null);

    useEffect(() => {
        fetchCustomers();
    }, []);

    const fetchCustomers = async () => {
        try {
            const res = await api.get('/customers');
            setCustomers(extractRows(res.data));
        } catch (e) {
            console.error(e);
        }
    };

    const fetchCustomerDetail = async (customer: any) => {
        setLoading(true);
        setSelectedCustomer(customer);
        try {
            // Get sales history for this customer (Fetching more for summary accuracy)
            const salesRes = await api.get(`/sales?customerId=${customer.id}&limit=100`);
            const salesData = salesRes.data.data || [];
            setHistory(salesData);

            // Get Ledger Current Account Balance
            const ccRes = await api.get(`/customers/${customer.id}/cuenta-corriente`).catch(() => ({ data: { saldo: 0 } }));
            const currentBalance = ccRes.data.saldo || 0;

            // Calculate local stats
            const totalSpent = salesData.reduce((acc: number, s: any) => {
                const isNC = [3, 8, 13, 53].includes(s.afip_tipocpbt);
                const val = parseFloat(s.total);
                return isNC ? acc - val : acc + val;
            }, 0);
            
            const avgTicket = salesData.length > 0 ? totalSpent / salesData.length : 0;
            const lastSale = salesData.length > 0 ? (salesData[0].created_at || salesData[0].date) : null;

            // Top products calculation
            const itemsRes = await api.get(`/sales/items?customerId=${customer.id}`).catch(() => ({ data: [] }));
            const productCounts: any = {};
            itemsRes.data.forEach((item: any) => {
                const name = item.product_name || 'Producto';
                productCounts[name] = (productCounts[name] || 0) + parseFloat(item.quantity);
            });
            const topProducts = Object.entries(productCounts)
                .map(([name, qty]) => ({ name, qty: qty as number }))
                .sort((a, b) => b.qty - a.qty)
                .slice(0, 5);

            setStats({
                totalSpent,
                avgTicket,
                lastSale,
                balance: currentBalance,
                orderCount: salesRes.data.total || salesData.length,
                topProducts
            });

            // Fetch CRM Tickets
            const crmRes = await api.get(`/crm?customerId=${customer.id}`);
            setTickets(crmRes.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleAddTicket = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await api.post('/crm', { ...newTicket, customerId: selectedCustomer.id });
            setTickets([res.data, ...tickets]);
            setNewTicket({ title: '', description: '', type: 'Note', priority: 'Medium', dueDate: '' });
        } catch (e) { console.error(e); }
    };

    const handleToggleTicketStatus = async (ticket: any) => {
        try {
            const newStatus = ticket.status === 'Completed' ? 'Open' : 'Completed';
            const res = await api.put(`/crm/${ticket.id}`, { ...ticket, status: newStatus });
            setTickets(tickets.map(t => t.id === ticket.id ? res.data : t));
        } catch (e) { console.error(e); }
    };

    const filteredCustomers = customers.filter(c =>
        (c.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.taxid || '').includes(searchTerm)
    );

    const getAfipTipoLabel = (tipo?: number) => {
        if (!tipo) return 'Recibo (X)';
        const labels: { [key: number]: string } = {
            1: 'Factura A', 2: 'Nota Débito A', 3: 'Nota Crédito A',
            6: 'Factura B', 7: 'Nota Débito B', 8: 'Nota Crédito B',
            11: 'Factura C', 12: 'Nota Débito C', 13: 'Nota Crédito C',
            51: 'Factura M', 52: 'Nota Débito M', 53: 'Nota Crédito M'
        };
        return labels[tipo] || `Tipo ${tipo}`;
    };

    const getOpColor = (sale: any) => {
        const t = sale.afip_tipocpbt;
        if ([3, 8, 13, 53].includes(t)) return 'bg-rose-100 text-rose-600 border-rose-200';
        if ([2, 7, 12, 52].includes(t)) return 'bg-amber-100 text-amber-600 border-amber-200';
        if (!t) return 'bg-emerald-100 text-emerald-600 border-emerald-200';
        return 'bg-indigo-100 text-indigo-600 border-indigo-200';
    };

    const formatCurrency = (val: number) =>
        new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(val);

    return (
        <div className="flex flex-col lg:flex-row gap-4 h-[calc(100vh-120px)] animate-in fade-in duration-500 relative">
            {/* Sidebar: Customer List */}
            <div className={`w-full lg:w-72 bg-white rounded-xl shadow border border-slate-100 flex flex-col overflow-hidden shrink-0 transition-all duration-500 ${selectedCustomer ? 'hidden lg:flex' : 'flex'}`}>
                <div className="p-4 border-b border-slate-50 bg-slate-50/50">
                    <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2 mb-3">
                        <Users size={16} className="text-indigo-600" /> Clientes
                    </h2>
                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" size={14} />
                        <input
                            type="text"
                            placeholder="Buscar por nombre o CUIT..."
                            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold shadow-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all placeholder:text-slate-300"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1 bg-white">
                    {filteredCustomers.length === 0 ? (
                        <div className="py-16 text-center px-4">
                            <Users size={24} className="mx-auto text-slate-100 mb-3" />
                            <p className="text-[10px] font-bold text-slate-300 uppercase tracking-widest leading-relaxed">No se encontraron clientes</p>
                        </div>
                    ) : (
                        filteredCustomers.map(c => (
                            <div
                                key={c.id}
                                onClick={() => fetchCustomerDetail(c)}
                                className={`p-3 rounded-lg cursor-pointer transition-all border ${selectedCustomer?.id === c.id
                                    ? 'border-indigo-600 bg-indigo-50/50 shadow-sm'
                                    : 'border-transparent hover:bg-slate-50'
                                    }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shadow-sm shrink-0 transition-colors ${selectedCustomer?.id === c.id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-100 text-slate-400'
                                        }`}>
                                        {(c.name || 'C').charAt(0)}
                                    </div>
                                    <div className="min-w-0">
                                        <h4 className="text-[10px] font-bold text-slate-800 line-clamp-1 uppercase tracking-tight">{c.name}</h4>
                                        <p className="text-[9px] text-indigo-400 font-mono font-bold mt-0.5">{c.taxid}</p>
                                    </div>
                                    <ChevronRight className={`ml-auto transition-transform ${selectedCustomer?.id === c.id ? 'text-indigo-600 translate-x-1' : 'text-slate-200'}`} size={14} />
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Main Content: Customer 360 */}
            <div className={`flex-1 overflow-y-auto custom-scrollbar pr-2 h-full ${!selectedCustomer ? 'hidden lg:block' : 'block'}`}>
                {selectedCustomer && (
                    <button 
                        onClick={() => setSelectedCustomer(null)}
                        className="lg:hidden mb-3 p-3 bg-slate-900 text-white rounded-xl font-bold text-[9px] uppercase tracking-widest flex items-center gap-2 active:scale-95 transition-transform"
                    >
                        <History size={14} /> Volver a la Lista
                    </button>
                )}
                {!selectedCustomer ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8 bg-white rounded-2xl border-4 border-dashed border-slate-50">
                        <div className="w-14 h-14 bg-slate-50 rounded-full flex items-center justify-center text-slate-200 mb-3 animate-pulse">
                            <LayoutGrid size={24} />
                        </div>
                        <h3 className="text-base font-bold text-slate-200 uppercase tracking-[0.3em]">Vista 360</h3>
                        <p className="text-slate-400 mt-3 max-w-xs font-bold text-xs leading-relaxed">Seleccione un cliente de la lista lateral para visualizar su perfil operativo completo.</p>
                    </div>
                ) : (
                    <div className="space-y-4 pb-8">
                        {/* Header Profile */}
                        <div className="bg-white p-5 rounded-2xl shadow border border-slate-100 relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-50/30 rounded-full -mr-40 -mt-40 opacity-70 blur-3xl"></div>
                            <div className="relative flex flex-col md:flex-row gap-5 items-center md:items-start text-center md:text-left">
                                <div className="w-16 h-16 rounded-xl bg-slate-900 text-white flex items-center justify-center text-2xl font-bold shadow shrink-0 border-2 border-white">
                                    {(selectedCustomer.name || 'C').charAt(0)}
                                </div>
                                <div className="flex-1 w-full">
                                    <div className="flex flex-col md:flex-row md:items-center gap-2 mb-4">
                                        <h1 className="text-lg font-bold text-slate-800">{selectedCustomer.name}</h1>
                                        <span className="w-fit mx-auto md:mx-0 bg-emerald-100 text-emerald-600 px-2 py-1 rounded-full text-[8px] font-bold uppercase tracking-widest border border-emerald-200">Cliente Activo</span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                                        {[
                                            { icon: <CreditCard size={14} />, label: 'CUIT/CUIL', value: selectedCustomer.taxid, color: 'indigo' },
                                            { icon: <Phone size={14} />, label: 'Teléfono', value: selectedCustomer.phone || '--', color: 'blue' },
                                            { icon: <Mail size={14} />, label: 'Email', value: selectedCustomer.email || '--', color: 'indigo' },
                                            { icon: <MapPin size={14} />, label: 'Ubicación', value: selectedCustomer.city || 'No especificada', color: 'rose' }
                                        ].map((item, i) => (
                                            <div key={i} className="flex items-center gap-2 bg-slate-50/50 p-3 rounded-xl border border-slate-100 transition-colors hover:bg-white group">
                                                <div className={`p-1.5 bg-white rounded-lg shadow-sm text-${item.color}-600 border border-slate-100 transition-transform group-hover:scale-110`}>{item.icon}</div>
                                                <div className="flex flex-col min-w-0">
                                                    <span className="text-[8px] font-bold uppercase text-slate-400 tracking-widest leading-none mb-0.5">{item.label}</span>
                                                    <span className="text-xs font-bold text-slate-700 truncate">{item.value}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Quick Stats */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            {[
                                { label: 'Volumen Compras', value: formatCurrency(stats?.totalSpent || 0), icon: <TrendingUp className="text-emerald-500" />, sub: `${stats?.orderCount || 0} Operac.`, bg: 'bg-emerald-50/30' },
                                { label: 'Ticket Promedio', value: formatCurrency(stats?.avgTicket || 0), icon: <Package className="text-indigo-500" />, bg: 'bg-indigo-50/30' },
                                { label: 'Saldo Cta. Cte.', value: formatCurrency(stats?.balance || 0), icon: <History className={Number(stats?.balance) > 0 ? "text-rose-500" : Number(stats?.balance) < 0 ? "text-emerald-500" : "text-slate-400"} />, color: Number(stats?.balance) > 0 ? 'text-rose-600' : Number(stats?.balance) < 0 ? 'text-emerald-600' : 'text-slate-500', bg: Number(stats?.balance) > 0 ? 'bg-rose-50/30 border-rose-100' : Number(stats?.balance) < 0 ? 'bg-emerald-50/30 border-emerald-100' : 'bg-slate-50/30' },
                                { label: 'Última Actividad', value: stats?.lastSale ? new Date(stats.lastSale).toLocaleDateString() : 'Nunca', icon: <Clock className="text-slate-500" />, bg: 'bg-slate-50/30' }
                            ].map((stat, idx) => (
                                <div key={idx} className={`p-4 rounded-xl shadow-sm border border-slate-100 ${stat.bg || 'bg-white'}`}>
                                    <div className="flex items-center gap-2 mb-2">
                                        <div className="p-1.5 bg-white rounded-lg shadow-sm border border-slate-50">{stat.icon}</div>
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.1em] leading-tight">{stat.label}</span>
                                    </div>
                                    <div className={`text-sm font-bold ${stat.color || 'text-slate-800'}`}>{stat.value}</div>
                                    {stat.sub && <div className="text-[8px] font-bold text-slate-400 mt-0.5 uppercase tracking-widest">{stat.sub}</div>}
                                </div>
                            ))}
                        </div>

                        {/* CRM & History Grid */}
                        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                            <div className="xl:col-span-2 space-y-4">
                                {/* CRM Section */}
                                <div className="bg-white p-5 rounded-2xl shadow border border-slate-100">
                                    <div className="flex justify-between items-center mb-4">
                                        <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                            <ClipboardList size={14} className="text-indigo-600" /> Seguimientos
                                        </h3>
                                        <span className="text-[8px] bg-slate-100 text-slate-600 px-2 py-1 rounded-full font-bold uppercase tracking-widest border border-slate-200">
                                            {tickets.filter(t => t.status !== 'Completed').length} Activos
                                        </span>
                                    </div>

                                    {/* New Ticket Form */}
                                    <form onSubmit={handleAddTicket} className="mb-6 p-4 bg-slate-50/50 rounded-xl border border-slate-100 shadow-inner">
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                                            <div className="md:col-span-2 space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">Título de la nota</label>
                                                <input
                                                    className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-xs font-bold shadow-sm outline-none focus:border-indigo-500"
                                                    placeholder="Ej: Pendiente de cobranza / Reclamo de talle"
                                                    value={newTicket.title}
                                                    onChange={e => setNewTicket({ ...newTicket, title: e.target.value })}
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">Tipo</label>
                                                <select
                                                    className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-xs font-bold shadow-sm outline-none"
                                                    value={newTicket.type}
                                                    onChange={e => setNewTicket({ ...newTicket, type: e.target.value })}
                                                >
                                                    <option value="Note">Nota</option>
                                                    <option value="Task">Tarea</option>
                                                    <option value="FollowUp">Seguimiento</option>
                                                    <option value="Reminder">Recordatorio</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div className="flex flex-col md:flex-row gap-3">
                                            <div className="flex-1 space-y-1.5">
                                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">Detalles adicionales</label>
                                                <textarea
                                                    className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-xs font-medium shadow-sm outline-none focus:border-indigo-500 min-h-[80px] resize-none"
                                                    placeholder="Describa la situación o acción requerida..."
                                                    value={newTicket.description}
                                                    onChange={e => setNewTicket({ ...newTicket, description: e.target.value })}
                                                />
                                            </div>
                                            <div className="flex flex-col gap-3 md:w-56">
                                                <div className="space-y-1.5">
                                                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">Vencimiento</label>
                                                    <input
                                                        type="date"
                                                        className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-xs font-bold shadow-sm outline-none"
                                                        value={newTicket.dueDate}
                                                        onChange={e => setNewTicket({ ...newTicket, dueDate: e.target.value })}
                                                    />
                                                </div>
                                                <button className="flex-1 p-2.5 bg-indigo-600 text-white rounded-lg shadow font-bold text-[9px] uppercase tracking-widest hover:bg-indigo-700 transition-all active:scale-95 flex items-center justify-center gap-1.5">
                                                    <Send size={14} /> Guardar Nota
                                                </button>
                                            </div>
                                        </div>
                                    </form>

                                    {/* Tickets List */}
                                    <div className="space-y-2">
                                        {tickets.length === 0 ? (
                                            <div className="text-center py-8 text-slate-300 font-bold uppercase tracking-widest text-[10px]">Sin registros de seguimiento</div>
                                        ) : (
                                            tickets.map(t => (
                                                <div key={t.id} className={`p-3 rounded-xl border transition-all flex gap-3 ${t.status === 'Completed' ? 'bg-slate-50 border-transparent opacity-60' : 'bg-white border-slate-50 shadow-sm hover:border-slate-100'
                                                    }`}>
                                                    <button
                                                        onClick={() => handleToggleTicketStatus(t)}
                                                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all shrink-0 ${t.status === 'Completed' ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-300 hover:text-emerald-500 hover:bg-emerald-50 shadow-inner'
                                                            }`}
                                                    >
                                                        <CheckCircle size={16} />
                                                    </button>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                                                            <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold uppercase tracking-widest border ${t.type === 'Task' ? 'bg-indigo-50 text-indigo-600 border-indigo-100' :
                                                                t.type === 'FollowUp' ? 'bg-purple-50 text-purple-600 border-purple-100' :
                                                                    'bg-slate-50 text-slate-500 border-slate-100'
                                                                }`}>
                                                                {t.type}
                                                            </span>
                                                            <h4 className={`text-xs font-bold truncate ${t.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-800'}`}>{t.title}</h4>
                                                            <div className="ml-auto flex items-center gap-2">
                                                                <div className="text-[8px] text-slate-400 font-bold flex items-center gap-1">
                                                                    <Clock size={10} /> {new Date(t.createdat).toLocaleDateString()}
                                                                </div>
                                                                <div className="text-[7px] font-bold text-slate-300 uppercase shrink-0">{t.creator_name || 'Admin'}</div>
                                                            </div>
                                                        </div>
                                                        <p className="text-[11px] text-slate-500 font-medium leading-relaxed">{t.description}</p>
                                                        {t.duedate && (
                                                            <div className={`mt-2 w-fit px-2 py-0.5 rounded text-[8px] font-bold uppercase tracking-widest border flex items-center gap-1 ${new Date(t.duedate) < new Date() && t.status !== 'Completed' ? 'bg-rose-50 text-rose-600 border-rose-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                                                                }`}>
                                                                <Calendar size={8} /> Vencimiento: {new Date(t.duedate).toLocaleDateString()}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
  
                                {/* History Section */}
                                <div className="bg-white p-5 rounded-2xl shadow border border-slate-100">
                                    <div className="flex justify-between items-center mb-4">
                                        <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                            <History size={14} className="text-indigo-600" /> Historial Operativo
                                        </h3>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Últimos {history.length} movimientos</p>
                                    </div>
                                    <div className="space-y-1.5">
                                        {history.length === 0 ? (
                                             <div className="py-8 text-center text-slate-200 font-bold uppercase tracking-widest text-[10px]">Sin transacciones registradas</div>
                                        ) : (
                                            history.map((sale, idx) => {
                                                const isNC = [3, 8, 13, 53].includes(sale.afip_tipocpbt);
                                                const isND = [2, 7, 12, 52].includes(sale.afip_tipocpbt);
                                                return (
                                                    <div
                                                        key={idx}
                                                        onClick={async () => {
                                                            const res = await api.get(`/sales/${sale.id}`);
                                                            setViewingSale(res.data);
                                                        }}
                                                        className="group p-3 bg-slate-50/50 rounded-xl border border-transparent hover:border-indigo-100 hover:bg-white hover:shadow transition-all flex items-center gap-3 cursor-pointer"
                                                    >
                                                        <div className={`w-9 h-9 rounded-lg shadow-sm border flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 ${getOpColor(sale)}`}>
                                                            <CreditCard size={16} />
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex justify-between items-start gap-2">
                                                                <div>
                                                                    <div className="flex items-center gap-1.5 mb-0.5">
                                                                        <h5 className="font-bold text-slate-800 text-[11px] tracking-tight uppercase">{getAfipTipoLabel(sale.afip_tipocpbt)}</h5>
                                                                        <span className="font-mono text-[9px] font-bold text-indigo-400 bg-white px-1 py-0.5 rounded border border-slate-100">{sale.docNumber || sale.docnumber}</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                       <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">{new Date(sale.created_at || sale.date).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</p>
                                                                       <span className={`text-[7px] px-1 py-0.5 rounded-full font-bold uppercase tracking-widest border ${sale.status === 'Completed' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                                                          {sale.status === 'Completed' ? 'VALIDADO' : sale.status.toUpperCase()}
                                                                       </span>
                                                                    </div>
                                                                </div>
                                                                <div className="text-right">
                                                                    <div className={`text-sm font-bold font-mono tracking-tighter ${isNC ? 'text-rose-600' : isND ? 'text-amber-600' : 'text-slate-800'}`}>
                                                                        {isNC ? '-' : isND ? '+' : ''}${parseFloat(sale.total).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="opacity-0 group-hover:opacity-100 transition-opacity hidden md:block">
                                                            <div className="p-2 bg-slate-900 text-white rounded-lg shadow active:scale-90 transition-transform">
                                                                <Eye size={14} />
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Sidebar Stats */}
                            <div className="space-y-4">
                                <div className="bg-white p-5 rounded-2xl shadow border border-slate-100 sticky top-4">
                                    <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-2">
                                        <Tag size={14} className="text-indigo-600" /> Preferencias
                                    </h3>
                                    <div className="space-y-5">
                                        <div className="space-y-3">
                                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Productos más frecuentes</p>
                                            {stats?.topProducts?.length === 0 ? (
                                                <div className="text-center py-4 text-slate-300 italic text-[10px] font-bold">Sin histórico de artículos</div>
                                            ) : (
                                                stats?.topProducts?.map((p: any, idx: number) => (
                                                    <div key={idx} className="flex items-center gap-3 group">
                                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-[10px] shrink-0 transition-transform group-hover:rotate-12 ${idx === 0 ? 'bg-amber-100 text-amber-600 shadow-sm border border-amber-200' : 'bg-slate-50 text-slate-400 border border-slate-100'
                                                            }`}>
                                                            #{idx + 1}
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="text-[10px] font-bold text-slate-700 truncate uppercase tracking-tight">{p.name}</div>
                                                            <div className="text-[8px] text-slate-400 font-bold uppercase tracking-widest">{p.qty} unidades acumuladas</div>
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                        
                                        <div className="pt-4 border-t border-slate-50 space-y-3">
                                             <div className={`p-4 rounded-xl border ${Number(stats?.balance) > 0 ? 'bg-rose-50/30 border-rose-100' : 'bg-emerald-50/30 border-emerald-100'}`}>
                                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-2">Conducta de Pago</div>
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-2 h-2 rounded-full shadow-sm ${Number(stats?.balance) > 0 ? 'bg-rose-500 shadow-rose-200' : 'bg-emerald-500 shadow-emerald-200'}`}></div>
                                                        <span className="text-[10px] font-bold text-slate-700 uppercase tracking-tight">Cuenta Corriente</span>
                                                    </div>
                                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-widest ${Number(stats?.balance) > 0 ? 'text-rose-600 bg-rose-50' : Number(stats?.balance) < 0 ? 'text-emerald-600 bg-emerald-50' : 'text-slate-600 bg-slate-100'}`}>
                                                        {Number(stats?.balance) > 0 ? 'DEUDOR' : Number(stats?.balance) < 0 ? 'A FAVOR' : 'AL DÍA'}
                                                    </span>
                                                </div>
                                            </div>

                                            <button 
                                                onClick={() => {
                                                    alert('Abriendo ficha administrativa de cliente...');
                                                }}
                                                className="w-full py-3 px-4 bg-slate-100 text-slate-500 rounded-xl font-bold text-[9px] uppercase tracking-[0.2em] hover:bg-slate-900 hover:text-white transition-all active:scale-95"
                                            >
                                                Ver ficha completa
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Sale Detail Modal */}
            {viewingSale && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-[500] flex items-center justify-center p-4" onClick={() => setViewingSale(null)}>
                    <div className="relative bg-white rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] w-full max-w-2xl animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh] overflow-visible" onClick={e => e.stopPropagation()}>
                        <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0" />
                        <div className="relative z-10 flex flex-col max-h-[90vh]">
                        <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-white shrink-0 rounded-t-[2.5rem]">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 shadow-inner">
                                    <CreditCard size={22} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-slate-800 tracking-tight">{getAfipTipoLabel(viewingSale.afip_tipocpbt)}</h2>
                                    <p className="text-[10px] font-bold text-indigo-500 font-mono tracking-tight mt-0.5">{viewingSale.docNumber || viewingSale.docnumber}</p>
                                </div>
                            </div>
                            <div className="flex gap-2 items-center">
                                <button onClick={() => setPrintInvoiceId(viewingSale.id)} className="w-10 h-10 bg-slate-50 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 rounded-xl flex items-center justify-center transition-all">
                                    <Printer size={18} />
                                </button>
                                <button onClick={() => setViewingSale(null)} className="w-10 h-10 bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-500 rounded-xl flex items-center justify-center transition-all"><X size={20} /></button>
                            </div>
                        </div>
                        
                        <div className="p-6 flex-1 overflow-y-auto custom-scrollbar space-y-5">
                             <section className="grid grid-cols-2 gap-5">
                                <div className="space-y-0.5">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Fecha de Emisión</span>
                                    <div className="flex items-center gap-1.5 text-slate-700 font-bold text-xs">
                                        <Calendar size={14} className="text-indigo-500" /> {new Date(viewingSale.created_at).toLocaleString('es-AR')}
                                    </div>
                                </div>
                                <div className="space-y-0.5">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Vendedor</span>
                                    <div className="flex items-center gap-1.5 text-slate-700 font-bold uppercase tracking-tight text-xs">
                                        <User size={14} className="text-indigo-500" /> {viewingSale.salesperson_name || 'Admin'}
                                    </div>
                                </div>
                            </section>

                            <section className="space-y-3">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-widest flex items-center gap-2">
                                        <Package size={14} className="text-indigo-500" /> Detalle de Artículos
                                    </h3>
                                    <span className="text-[9px] font-bold text-slate-400">{viewingSale.items?.length || 0} items</span>
                                </div>
                                
                                <div className="bg-slate-50/50 rounded-xl p-2 border border-slate-100 shadow-inner">
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em]">
                                                <th className="text-left px-3 py-2">Descripción</th>
                                                <th className="text-center px-3 py-2">Cant</th>
                                                <th className="text-right px-3 py-2">Unit</th>
                                                <th className="text-right px-3 py-2">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {viewingSale.items?.map((item: any, idx: number) => (
                                                <tr key={idx} className="text-xs font-bold text-slate-700">
                                                    <td className="px-3 py-3 leading-tight">
                                                        <div className="uppercase line-clamp-1">{item.description || item.article_name || item.variant_name}</div>
                                                        <div className="text-[9px] font-mono text-slate-400 mt-0.5">{item.sku || item.article_code || '---'}</div>
                                                    </td>
                                                    <td className="px-3 py-3 text-center text-indigo-600">{item.qty || item.quantity}</td>
                                                    <td className="px-3 py-3 text-right text-slate-400 font-mono text-[10px]">{formatCurrency(parseFloat(item.price || item.unitprice || '0'))}</td>
                                                    <td className="px-3 py-3 text-right font-mono tracking-tighter text-slate-800">{formatCurrency(parseFloat(item.total || item.linetotal || '0'))}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            <div className="flex justify-end">
                                <div className="bg-slate-900 rounded-xl p-5 text-white min-w-[260px] shadow relative overflow-hidden">
                                     <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-white/5 rounded-full blur-2xl"></div>
                                     <div className="space-y-2 relative z-10">
                                        <div className="flex justify-between items-center text-white/40">
                                            <span className="text-[9px] font-bold uppercase tracking-widest">Subtotal</span>
                                            <span className="text-xs font-mono font-bold">{formatCurrency(parseFloat(viewingSale.total) / 1.21)}</span>
                                        </div>
                                        <div className="flex justify-between items-center text-white/40">
                                            <span className="text-[9px] font-bold uppercase tracking-widest">IVA (21%)</span>
                                            <span className="text-xs font-mono font-bold">{formatCurrency(parseFloat(viewingSale.total) - (parseFloat(viewingSale.total) / 1.21))}</span>
                                        </div>
                                        <div className="border-t border-white/10 pt-4 mt-3 flex justify-between items-end">
                                            <div>
                                                <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-[0.2em] block mb-0.5">Total Final</span>
                                                <div className="text-2xl font-bold font-mono tracking-tight leading-none">{formatCurrency(parseFloat(viewingSale.total))}</div>
                                            </div>
                                        </div>
                                     </div>
                                </div>
                            </div>

                            <div className="pt-4 border-t border-slate-50 flex items-center justify-between text-[9px] font-bold uppercase text-slate-300 tracking-[0.2em] px-2">
                                <div className="flex items-center gap-2">Pto. Venta: <span className="text-slate-500">{viewingSale.afip_ptovta || '0001'}</span></div>
                                <div className="flex items-center gap-2 text-right">CAE AFIP: <span className="text-indigo-400 font-mono">{viewingSale.afip_cae || '---'}</span></div>
                            </div>
                        </div>
                        </div>
                    </div>
                </div>
            )}

            {printInvoiceId && (
                <PrintableInvoice saleId={printInvoiceId} onClose={() => setPrintInvoiceId(null)} />
            )}
        </div>
    );
};

export default Customer360;
