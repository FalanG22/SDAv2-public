import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import {
  Plus, Store, Wallet, ArrowRightLeft,
  TrendingUp, TrendingDown, X,
  Tag, Search, ChevronLeft,
  ChevronRight, CheckCircle2,
  AlertCircle, ArrowUpRight, ArrowDownRight,
  Banknote, Undo2, Eye, EyeOff, RotateCcw,
  ArrowUp, ArrowDown, Minus,
  Layers, CreditCard, Building2,
} from 'lucide-react';
import { useToast } from './Toast';

interface Movement {
  id: number;
  tipo: string;
  monto: number;
  concepto: string;
  metodo_pago: string;
  estado: string;
  categoria_nombre?: string;
  categoria_tipo?: string;
  caja_nombre?: string;
  caja_destino_nombre?: string;
  created_at: string;
  afip_cae?: string;
  usuario_nombre?: string;
  referencia?: string;
}

interface Summary {
  ventas: number;
  gastos: number;
  transferencias: number;
  resultado: number;
}

interface Caja {
  id: number;
  nombre: string;
  tipo: string;
  saldo_actual: number;
  is_active: boolean;
}

interface Categoria {
  id: number;
  nombre: string;
  tipo: string;
}

interface TotalesItem {
  tipo: string;
  total: string;
}

const TABS = [
  { id: 'consolidado', label: 'General', icon: LayoutGridIcon },
  { id: 'INGRESO', label: 'Ingresos', icon: TrendingUp },
  { id: 'EGRESO', label: 'Egresos', icon: TrendingDown },
  { id: 'TRANSFERENCIA', label: 'Traspasos', icon: ArrowRightLeft },
];

const DATE_RANGES = [
  { label: 'Hoy', value: 'today' },
  { label: 'Ayer', value: 'yesterday' },
  { label: 'Semana', value: 'week' },
  { label: 'Mes', value: 'month' },
  { label: 'Año', value: 'year' },
  { label: 'Todo', value: 'all' },
];

const TIPO_STYLES: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  VENTA: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
  INGRESO: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-500' },
  GASTO: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-500' },
  EGRESO: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-500' },
  TRANSFERENCIA: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', dot: 'bg-indigo-500' },
};

const ESTADO_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  CONFIRMADO: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  ANULADO: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' },
  PENDIENTE: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
};

function LayoutGridIcon({ size }: { size?: number }) {
  return (
    <svg width={size || 16} height={size || 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
    </svg>
  );
}

function AnimatedNumber({ value, prefix = '', className = '' }: { value: number; prefix?: string; className?: string }) {
  const [display, setDisplay] = useState(0);
  const raf = useRef<number>();

  useEffect(() => {
    const start = performance.now();
    const from = display;
    const to = value;
    const duration = 600;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (to - from) * eased);
      if (progress < 1) raf.current = requestAnimationFrame(tick);
    };

    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [value]);

  const fmt = (n: number) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

  return <span className={className}>{prefix}{fmt(display)}</span>;
}

export default function MovimientosDashboard() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('consolidado');
  const [movements, setMovements] = useState<Movement[]>([]);
  const [summary, setSummary] = useState<Summary>({ ventas: 0, gastos: 0, transferencias: 0, resultado: 0 });
  const [detalle, setDetalle] = useState<{ tipo: string; metodo_pago: string; total: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('all');
  const [cajas, setCajas] = useState<Caja[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [showCajaBalances, setShowCajaBalances] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCaja, setFilterCaja] = useState('');
  const [filterMetodo, setFilterMetodo] = useState('');
  const [filterEstado, setFilterEstado] = useState('');

  const [newMovement, setNewMovement] = useState({
    tipo: 'GASTO',
    categoria_id: '',
    caja_id: '',
    caja_destino_id: '',
    monto: '',
    concepto: '',
    metodo_pago: 'EFECTIVO',
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const getDateRangeParams = useCallback(() => {
    const now = new Date();
    let fechaDesde = '', fechaHasta = '';
    switch (dateRange) {
      case 'today':
        fechaDesde = now.toISOString().split('T')[0] + 'T00:00:00';
        fechaHasta = now.toISOString().split('T')[0] + 'T23:59:59';
        break;
      case 'yesterday':
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        fechaDesde = yesterday.toISOString().split('T')[0] + 'T00:00:00';
        fechaHasta = yesterday.toISOString().split('T')[0] + 'T23:59:59';
        break;
      case 'week':
        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        fechaDesde = weekStart.toISOString().split('T')[0] + 'T00:00:00';
        fechaHasta = now.toISOString().split('T')[0] + 'T23:59:59';
        break;
      case 'month':
        fechaDesde = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01T00:00:00`;
        fechaHasta = now.toISOString().split('T')[0] + 'T23:59:59';
        break;
      case 'year':
        fechaDesde = `${now.getFullYear()}-01-01T00:00:00`;
        fechaHasta = now.toISOString().split('T')[0] + 'T23:59:59';
        break;
    }
    return { fechaDesde, fechaHasta };
  }, [dateRange]);

  const fetchMetadata = useCallback(async () => {
    try {
      const [cRes, catRes] = await Promise.all([
        api.get('/movimientos/cajas'),
        api.get('/movimientos/categorias'),
      ]);
      setCajas(cRes.data);
      setCategorias(catRes.data);
      if (cRes.data.length > 0 && !newMovement.caja_id) {
        setNewMovement(prev => ({ ...prev, caja_id: cRes.data[0].id.toString() }));
      }
    } catch (e: any) {
      console.error('[MOVIMIENTOS] Error fetching metadata:', e.response?.data || e.message);
    }
  }, []);

  const fetchMovements = useCallback(async () => {
    setLoading(true);
    try {
      const { fechaDesde, fechaHasta } = getDateRangeParams();
      const params: any = {
        page: pagination.page,
        limit: pagination.limit,
        q: searchTerm || undefined,
      };
      if (activeTab !== 'consolidado') params.tipo = activeTab;
      if (fechaDesde) params.fechaDesde = fechaDesde;
      if (fechaHasta) params.fechaHasta = fechaHasta;
      if (filterMetodo) params.metodo_pago = filterMetodo;
      if (filterEstado) params.estado = filterEstado;
      if (filterCaja) params.caja_id = filterCaja;

      const res = await api.get('/movimientos', { params });
      const d = res.data;
      setMovements(d.data || []);
      setPagination(prev => ({
        ...prev,
        total: d.pagination?.total || 0,
        totalPages: d.pagination?.totalPages || 1,
      }));

      const summaryRes = await api.get('/movimientos/summary', { params: { fechaDesde, fechaHasta } });
      const sd = summaryRes.data;
      setSummary(sd.balance || { ventas: 0, gastos: 0, transferencias: 0, resultado: 0 });
      setDetalle(sd.detalle || []);
    } catch (err: any) {
      console.error('[MOVIMIENTOS] Error:', err.response?.data || err.message);
      showToast('Error al cargar movimientos', 'error');
    } finally {
      setLoading(false);
    }
  }, [activeTab, dateRange, filterCaja, filterMetodo, filterEstado, pagination.page, pagination.limit, searchTerm, getDateRangeParams, showToast]);

  useEffect(() => { fetchMetadata(); }, [fetchMetadata]);
  useEffect(() => { const t = setTimeout(fetchMovements, 300); return () => clearTimeout(t); }, [fetchMovements]);

  const handleAddMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMovement.monto || parseFloat(newMovement.monto) <= 0) {
      showToast('Ingrese un monto válido', 'error');
      return;
    }
    if (newMovement.tipo === 'TRANSFERENCIA' && !newMovement.caja_destino_id) {
      showToast('Seleccione caja de destino para la transferencia', 'error');
      return;
    }
    try {
      const res = await api.post('/movimientos', {
        ...newMovement,
        monto: parseFloat(newMovement.monto),
      });
      if (res.status === 201) {
        setShowModal(false);
        setNewMovement({ tipo: 'GASTO', categoria_id: '', caja_id: cajas[0]?.id.toString() || '', caja_destino_id: '', monto: '', concepto: '', metodo_pago: 'EFECTIVO' });
        fetchMovements();
        fetchMetadata();
        showToast('Movimiento registrado correctamente', 'success');
      }
    } catch (e: any) {
      showToast(e.response?.data?.error || 'Error al registrar movimiento', 'error');
    }
  };

  const handleCancelMovement = async (id: number) => {
    if (!confirm('¿Anular este movimiento? El saldo de la caja se revertirá automáticamente.')) return;
    setCancellingId(id);
    try {
      await api.patch(`/movimientos/${id}`, { estado: 'ANULADO' });
      showToast('Movimiento anulado', 'success');
      fetchMovements();
      fetchMetadata();
    } catch (e: any) {
      showToast(e.response?.data?.error || 'Error al anular movimiento', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const fmt = (v: number | undefined | null) => {
    if (v == null) return '$0';
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(v);
  };

  const fmtDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return {
      date: d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }),
      time: d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      full: d.toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' }),
    };
  };

  const hasFilters = filterCaja || filterMetodo || filterEstado || searchTerm;

  const maxDetalle = Math.max(...detalle.filter(d => d.tipo !== 'TRANSFERENCIA').map(d => d.total), 1);

  return (
    <div className="flex flex-col gap-4 w-full px-4 py-4 min-h-screen bg-gradient-to-b from-slate-50/50 to-white">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/60 shadow-sm px-5 py-3 -mx-1 mb-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-700 flex items-center justify-center text-white shadow-lg shadow-indigo-200/50">
              <Banknote size={20} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-800 tracking-tight">Flujo de Caja</h1>
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Tesorería y movimientos</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200/60 overflow-x-auto">
              {DATE_RANGES.map(r => (
                <button key={r.value} onClick={() => { setDateRange(r.value); setPagination(p => ({ ...p, page: 1 })); }}
                  className={`shrink-0 px-3 py-2 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all duration-200 ${dateRange === r.value ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>
                  {r.label}
                </button>
              ))}
            </div>
            <button onClick={() => setShowModal(true)}
              className="flex items-center gap-1.5 bg-gradient-to-br from-indigo-600 to-indigo-700 text-white px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider shadow-lg shadow-indigo-200/40 hover:shadow-xl hover:shadow-indigo-200/50 hover:from-indigo-700 hover:to-indigo-800 active:scale-[0.97] transition-all duration-200">
              <Plus size={16} /> Nuevo
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Ingresos', value: summary.ventas, icon: TrendingUp, color: 'emerald', sub: `${detalle.filter(d => d.tipo === 'VENTA' || d.tipo === 'INGRESO').reduce((s, d) => s + d.total, 0) > 0 ? Math.round(summary.ventas / (summary.ventas + summary.gastos || 1) * 100) : 0}% del total` },
          { label: 'Egresos', value: summary.gastos, icon: TrendingDown, color: 'red', sub: null },
          { label: 'Traspasos', value: summary.transferencias, icon: ArrowRightLeft, color: 'indigo', sub: null },
          { label: 'Resultado Neto', value: summary.resultado, icon: null, color: summary.resultado >= 0 ? 'emerald' : 'red', sub: null },
        ].map((card, i) => {
          const Icon = card.icon;
          const isResultado = i === 3;
          return (
            <div key={i} className={`group relative rounded-2xl border p-4 transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 ${
              isResultado
                ? summary.resultado >= 0
                  ? 'bg-gradient-to-br from-emerald-600 to-emerald-700 border-emerald-500 text-white shadow-lg shadow-emerald-200/40'
                  : 'bg-gradient-to-br from-red-600 to-red-700 border-red-500 text-white shadow-lg shadow-red-200/40'
                : 'bg-white border-slate-200/60 shadow-sm hover:border-slate-300'
            }`}>
              {!isResultado && (
                <div className="absolute top-3 right-3 text-slate-100 transition-all duration-300 group-hover:scale-110 group-hover:opacity-80">
                  {Icon && <Icon size={28} className="opacity-50" />}
                </div>
              )}
              <div className="relative">
                <div className="flex items-center gap-1.5 mb-2">
                  {!isResultado && Icon && <Icon size={14} className={`text-${card.color}-500`} />}
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${isResultado ? 'text-white/70' : 'text-slate-400'}`}>
                    {card.label}
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <AnimatedNumber value={card.value} className={`text-xl font-bold font-mono ${isResultado ? 'text-white' : 'text-slate-800'}`} />
                  {!isResultado && card.sub && (
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-${card.color}-50 text-${card.color}-600`}>
                      {card.sub}
                    </span>
                  )}
                </div>
                {isResultado && (
                  <div className="flex items-center gap-1 mt-1">
                    {summary.resultado >= 0
                      ? <ArrowUp size={12} className="text-emerald-200" />
                      : <ArrowDown size={12} className="text-red-200" />}
                    <span className="text-[9px] font-bold text-white/60 uppercase tracking-wider">
                      {summary.resultado >= 0 ? 'Superávit' : 'Déficit'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detalle por método de pago (mini bar chart) */}
      {detalle.filter(d => d.tipo !== 'TRANSFERENCIA').length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/60 shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Layers size={12} /> Composición por método
            </h3>
            <span className="text-[9px] text-slate-300 font-bold uppercase tracking-wider">Período actual</span>
          </div>
          <div className="space-y-2">
            {detalle.filter(d => d.tipo !== 'TRANSFERENCIA').map((d, i) => {
              const pct = (d.total / maxDetalle) * 100;
              const isIncome = d.tipo === 'VENTA' || d.tipo === 'INGRESO';
              return (
                <div key={i} className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 w-28 shrink-0">
                    {isIncome ? <TrendingUp size={10} className="text-emerald-500" /> : <TrendingDown size={10} className="text-red-500" />}
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">{d.metodo_pago || 'OTRO'}</span>
                  </div>
                  <div className="flex-1 h-5 bg-slate-100 rounded-lg overflow-hidden">
                    <div className={`h-full rounded-lg transition-all duration-700 ${isIncome ? 'bg-gradient-to-r from-emerald-400 to-emerald-500' : 'bg-gradient-to-r from-red-400 to-red-500'}`}
                      style={{ width: `${pct}%` }} />
                  </div>
                  <span className={`text-[10px] font-bold font-mono w-24 text-right ${isIncome ? 'text-emerald-600' : 'text-red-600'}`}>
                    {(isIncome ? '' : '-')}{fmt(d.total)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Caja Balances */}
      {cajas.filter(c => c.is_active !== false).length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Store size={12} /> Saldos por Caja
              <span className="text-[9px] text-slate-300 font-normal normal-case ml-1">({cajas.filter(c => c.is_active !== false).length})</span>
            </h3>
            <button onClick={() => setShowCajaBalances(!showCajaBalances)}
              className="text-slate-400 hover:text-slate-600 transition-colors p-1">
              {showCajaBalances ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {showCajaBalances && (
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide -mx-1 px-1">
              {cajas.filter(c => c.is_active !== false).map(c => {
                const isPositive = Number(c.saldo_actual) >= 0;
                const isCash = c.tipo === 'EFECTIVO';
                return (
                  <div key={c.id}
                    onClick={() => setFilterCaja(filterCaja === c.id.toString() ? '' : c.id.toString())}
                    className={`shrink-0 w-44 bg-white rounded-xl border p-3 transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 cursor-pointer ${
                      filterCaja === c.id.toString() ? 'border-indigo-400 shadow-md ring-2 ring-indigo-200' : 'border-slate-200/60 shadow-sm'
                    }`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isCash ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                        {isCash ? <Wallet size={14} /> : <Building2 size={14} />}
                      </div>
                      <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${isCash ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                        {c.tipo?.slice(0, 6) || 'CAJA'}
                      </span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 truncate mb-1">{c.nombre}</p>
                    <p className={`text-sm font-bold font-mono ${isPositive ? 'text-slate-800' : 'text-red-600'}`}>
                      {fmt(c.saldo_actual)}
                    </p>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setNewMovement(prev => ({ ...prev, caja_id: c.id.toString() })); setShowModal(true); }}
                      className="mt-2 text-[8px] font-bold text-indigo-400 hover:text-indigo-600 uppercase tracking-wider transition-colors">
                      + Nuevo movimiento
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/60 shadow-sm overflow-hidden">
        <div className="p-3 border-b border-slate-100">
          <div className="flex flex-col gap-2.5">
            {/* Tabs */}
            <div className="flex bg-slate-100 p-0.5 rounded-xl w-fit overflow-x-auto">
              {TABS.map(tab => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button key={tab.id} onClick={() => { setActiveTab(tab.id); setPagination(p => ({ ...p, page: 1 })); }}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all duration-200 whitespace-nowrap ${
                      isActive ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                    }`}>
                    <Icon size={14} /> {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Search row */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={14} />
                <input type="text" placeholder="Buscar concepto o referencia..."
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 focus:bg-white transition-all"
                  value={searchTerm} onChange={e => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 1 })); }} />
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-600 transition-colors">
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="flex gap-1.5">
                <select className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-600 uppercase tracking-wider outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-all appearance-none cursor-pointer"
                  value={filterCaja} onChange={e => { setFilterCaja(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}>
                  <option value="">Todas las cajas</option>
                  {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                <select className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-600 uppercase tracking-wider outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-all appearance-none cursor-pointer"
                  value={filterMetodo} onChange={e => { setFilterMetodo(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}>
                  <option value="">Todo método</option>
                  <option value="EFECTIVO">EFECTIVO</option>
                  <option value="TARJETA">TARJETA</option>
                  <option value="TRANSFERENCIA">TRANSF.</option>
                  <option value="CHEQUE">CHEQUE</option>
                </select>
                <select className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-600 uppercase tracking-wider outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-all appearance-none cursor-pointer"
                  value={filterEstado} onChange={e => { setFilterEstado(e.target.value); setPagination(p => ({ ...p, page: 1 })); }}>
                  <option value="">Todo estado</option>
                  <option value="CONFIRMADO">CONFIRMADO</option>
                  <option value="PENDIENTE">PENDIENTE</option>
                  <option value="ANULADO">ANULADO</option>
                </select>
              </div>
            </div>

            {/* Active filter badges */}
            {hasFilters && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Filtros:</span>
                {filterCaja && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[9px] font-bold border border-indigo-200">
                    {cajas.find(c => c.id.toString() === filterCaja)?.nombre || filterCaja}
                    <button onClick={() => { setFilterCaja(''); setPagination(p => ({ ...p, page: 1 })); }} className="hover:text-indigo-900"><X size={10} /></button>
                  </span>
                )}
                {filterMetodo && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[9px] font-bold border border-indigo-200">
                    {filterMetodo}
                    <button onClick={() => { setFilterMetodo(''); setPagination(p => ({ ...p, page: 1 })); }} className="hover:text-indigo-900"><X size={10} /></button>
                  </span>
                )}
                {filterEstado && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[9px] font-bold border border-indigo-200">
                    {filterEstado}
                    <button onClick={() => { setFilterEstado(''); setPagination(p => ({ ...p, page: 1 })); }} className="hover:text-indigo-900"><X size={10} /></button>
                  </span>
                )}
                {searchTerm && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[9px] font-bold border border-indigo-200">
                    "{searchTerm}"
                    <button onClick={() => { setSearchTerm(''); setPagination(p => ({ ...p, page: 1 })); }} className="hover:text-indigo-900"><X size={10} /></button>
                  </span>
                )}
                <button onClick={() => { setFilterCaja(''); setFilterMetodo(''); setFilterEstado(''); setSearchTerm(''); setPagination(p => ({ ...p, page: 1 })); }}
                  className="text-[9px] font-bold text-slate-400 hover:text-red-500 uppercase tracking-wider ml-1 transition-colors">
                  Limpiar
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50/50">
                <th className="px-4 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-wider">Fecha</th>
                <th className="px-4 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-wider">Tipo</th>
                <th className="px-4 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-wider">Concepto</th>
                <th className="px-4 py-3 text-left text-[9px] font-bold text-slate-400 uppercase tracking-wider">Caja / Método</th>
                <th className="px-4 py-3 text-right text-[9px] font-bold text-slate-400 uppercase tracking-wider">Monto</th>
                <th className="px-4 py-3 text-center text-[9px] font-bold text-slate-400 uppercase tracking-wider" style={{ width: 90 }}>Estado</th>
                <th className="px-4 py-3 text-center text-[9px] font-bold text-slate-400 uppercase tracking-wider" style={{ width: 70 }}></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array(6).fill(0).map((_, i) => (
                  <tr key={i}>
                    {Array(7).fill(0).map((_, j) => (
                      <td key={j} className="px-4 py-4"><div className="h-4 bg-slate-100 rounded animate-pulse" style={{ width: `${40 + Math.random() * 40}%` }} /></td>
                    ))}
                  </tr>
                ))
              ) : movements.length === 0 ? (
                <tr><td colSpan={7}>
                  <div className="py-16 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                      <Search size={22} className="text-slate-300" />
                    </div>
                    <p className="text-sm font-bold text-slate-400">Sin movimientos</p>
                    <p className="text-[10px] text-slate-300 mt-1">No hay registros para los filtros seleccionados</p>
                  </div>
                </td></tr>
              ) : (
                movements.map((m, idx) => {
                  const { date, time } = fmtDate(m.created_at);
                  const ts = TIPO_STYLES[m.tipo] || TIPO_STYLES.GASTO;
                  const es = ESTADO_STYLES[m.estado] || ESTADO_STYLES.PENDIENTE;
                  const canCancel = m.estado === 'CONFIRMADO' || m.estado === 'PENDIENTE';
                  const isOut = m.tipo === 'GASTO' || m.tipo === 'EGRESO';
                  const isTrans = m.tipo === 'TRANSFERENCIA';
                  return (
                    <tr key={m.id} className={`hover:bg-slate-50 transition-colors group ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/30'}`}>
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-slate-700">{date}</span>
                          <span className="text-[9px] text-slate-400 font-semibold">{time}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${ts.dot} shrink-0`} />
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${ts.bg} ${ts.text} ${ts.border}`}>
                            {m.tipo}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="text-xs font-semibold text-slate-600 truncate max-w-[200px]">{m.concepto || <span className="text-slate-300 italic">Sin concepto</span>}</span>
                          {m.categoria_nombre && (
                            <span className="text-[9px] text-indigo-400 font-semibold flex items-center gap-1 mt-0.5">
                              <Tag size={9} /> {m.categoria_nombre}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] font-bold text-slate-500">{m.caja_nombre || '—'}</span>
                          {m.metodo_pago && (
                            <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider flex items-center gap-1">
                              <CreditCard size={9} /> {m.metodo_pago}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        <span className={`text-sm font-bold ${isTrans ? 'text-indigo-600' : isOut ? 'text-red-600' : 'text-emerald-600'}`}>
                          {isOut ? '−' : isTrans ? '↔' : '+'}{fmt(m.monto).replace('$', ' $')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[8px] font-bold uppercase border ${es.bg} ${es.text} ${es.border}`}>
                          {m.estado === 'CONFIRMADO' ? <CheckCircle2 size={9} /> : m.estado === 'ANULADO' ? <AlertCircle size={9} /> : <RotateCcw size={9} />}
                          {m.estado}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {canCancel ? (
                          <button onClick={() => handleCancelMovement(m.id)} disabled={cancellingId === m.id}
                            className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 px-2 py-1 text-[9px] font-bold text-red-500 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 hover:border-red-300 transition-all duration-200 disabled:opacity-50">
                            <Undo2 size={10} /> {cancellingId === m.id ? '...' : 'Anular'}
                          </button>
                        ) : (
                          <span className="text-[9px] text-slate-300 italic">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {loading ? (
            Array(4).fill(0).map((_, i) => (
              <div key={i} className="p-4 space-y-2">
                <div className="h-4 bg-slate-100 rounded animate-pulse w-1/3" />
                <div className="h-4 bg-slate-100 rounded animate-pulse w-2/3" />
                <div className="h-3 bg-slate-100 rounded animate-pulse w-1/2" />
              </div>
            ))
          ) : movements.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3">
                <Search size={18} className="text-slate-300" />
              </div>
              <p className="text-xs font-bold text-slate-400">Sin movimientos</p>
            </div>
          ) : (
            movements.map(m => {
              const { date } = fmtDate(m.created_at);
              const ts = TIPO_STYLES[m.tipo] || TIPO_STYLES.GASTO;
              const es = ESTADO_STYLES[m.estado] || ESTADO_STYLES.PENDIENTE;
              const canCancel = m.estado === 'CONFIRMADO' || m.estado === 'PENDIENTE';
              const isOut = m.tipo === 'GASTO' || m.tipo === 'EGRESO';
              return (
                <div key={m.id} className="p-3 hover:bg-slate-50 transition-colors">
                  <div className="flex items-start justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${ts.dot}`} />
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${ts.bg} ${ts.text} ${ts.border}`}>{m.tipo}</span>
                      <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border ${es.bg} ${es.text} ${es.border}`}>{m.estado}</span>
                    </div>
                    <span className={`font-mono font-bold text-sm ${isOut ? 'text-red-600' : 'text-emerald-600'}`}>
                      {isOut ? '−' : '+'}{fmt(m.monto).replace('$', ' $')}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-700 mb-0.5 ml-3.5">{m.concepto || 'Sin concepto'}</p>
                  <div className="flex items-center justify-between ml-3.5">
                    <div className="flex items-center gap-2 text-[9px] text-slate-400 font-semibold">
                      <span>{date}</span>
                      <span>{m.caja_nombre || '—'}</span>
                    </div>
                    {canCancel && (
                      <button onClick={() => handleCancelMovement(m.id)} disabled={cancellingId === m.id}
                        className="text-[8px] font-bold text-red-400 hover:text-red-600 flex items-center gap-0.5 transition-colors">
                        <Undo2 size={9} /> Anular
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="p-3 border-t border-slate-100 flex items-center justify-between bg-slate-50/30">
            <span className="text-[10px] font-semibold text-slate-400">
              <span className="font-bold text-slate-500">{movements.length}</span> de {pagination.total} movimientos
            </span>
            <div className="flex items-center gap-2">
              <button disabled={pagination.page === 1} onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                className="flex items-center justify-center w-8 h-8 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all disabled:opacity-30 disabled:cursor-not-allowed">
                <ChevronLeft size={14} />
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(pagination.totalPages, 5) }, (_, i) => {
                  let pageNum: number;
                  if (pagination.totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (pagination.page <= 3) {
                    pageNum = i + 1;
                  } else if (pagination.page >= pagination.totalPages - 2) {
                    pageNum = pagination.totalPages - 4 + i;
                  } else {
                    pageNum = pagination.page - 2 + i;
                  }
                  return (
                    <button key={pageNum} onClick={() => setPagination(p => ({ ...p, page: pageNum }))}
                      className={`w-7 h-7 rounded-lg text-[10px] font-bold transition-all ${
                        pagination.page === pageNum ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
                      }`}>
                      {pageNum}
                    </button>
                  );
                })}
              </div>
              <button disabled={pagination.page === pagination.totalPages} onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                className="flex items-center justify-center w-8 h-8 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all disabled:opacity-30 disabled:cursor-not-allowed">
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* New Movement Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[300] p-4 animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl shadow-slate-900/10 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-gradient-to-r from-slate-50 to-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-700 flex items-center justify-center text-white shadow-md">
                  <ArrowRightLeft size={18} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800">Nuevo Movimiento</h2>
                  <p className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider">Registro contable manual</p>
                </div>
              </div>
              <button onClick={() => setShowModal(false)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 transition-colors text-slate-300 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddMovement} className="p-4 space-y-4">
              {/* Tipo selector */}
              <div className="bg-slate-50 p-0.5 rounded-xl border border-slate-100 flex">
                {(['GASTO', 'INGRESO', 'TRANSFERENCIA'] as const).map(t => {
                  const isActive = newMovement.tipo === t;
                  const colorMap = { GASTO: 'from-red-500 to-red-600 shadow-red-200', INGRESO: 'from-emerald-500 to-emerald-600 shadow-emerald-200', TRANSFERENCIA: 'from-indigo-600 to-indigo-700 shadow-indigo-200' };
                  return (
                    <button key={t} type="button" onClick={() => setNewMovement({ ...newMovement, tipo: t, categoria_id: '' })}
                      className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all duration-200 ${
                        isActive ? `bg-gradient-to-br ${colorMap[t]} text-white shadow-md scale-[1.02]` : 'text-slate-400 hover:text-slate-600'
                      }`}>
                      {t}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Store size={11} className="text-indigo-500" /> Caja origen
                  </label>
                  <select required
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 focus:bg-white transition-all appearance-none cursor-pointer"
                    value={newMovement.caja_id}
                    onChange={e => setNewMovement({ ...newMovement, caja_id: e.target.value })}>
                    <option value="">Seleccionar...</option>
                    {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.saldo_actual != null ? ` (${fmt(c.saldo_actual)})` : ''}</option>)}
                  </select>
                </div>
                {newMovement.tipo === 'TRANSFERENCIA' ? (
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <ArrowRightLeft size={11} className="text-indigo-500" /> Caja destino *
                    </label>
                    <select required
                      className="w-full px-3 py-2.5 bg-white border-2 border-indigo-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 transition-all appearance-none cursor-pointer"
                      value={newMovement.caja_destino_id}
                      onChange={e => setNewMovement({ ...newMovement, caja_destino_id: e.target.value })}>
                      <option value="">Seleccionar...</option>
                      {cajas.filter(c => c.id.toString() !== newMovement.caja_id).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Tag size={11} className="text-indigo-500" /> Categoría
                    </label>
                    <select
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 focus:bg-white transition-all appearance-none cursor-pointer"
                      value={newMovement.categoria_id}
                      onChange={e => setNewMovement({ ...newMovement, categoria_id: e.target.value })}>
                      <option value="">General</option>
                      {categorias.filter(c => c.tipo === newMovement.tipo || c.tipo === (newMovement.tipo === 'GASTO' ? 'EGRESO' : 'INGRESO')).map(c => (
                        <option key={c.id} value={c.id}>{c.nombre}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Monto ($) *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300 font-bold text-xs">$</span>
                    <input type="number" step="0.01" required
                      className="w-full pl-7 pr-3 py-3 bg-slate-50 border border-slate-200 rounded-xl text-lg font-bold outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 focus:bg-white transition-all text-indigo-600"
                      placeholder="0.00" value={newMovement.monto}
                      onChange={e => setNewMovement({ ...newMovement, monto: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <CreditCard size={11} className="text-indigo-500" /> Método
                  </label>
                  <select
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 focus:bg-white transition-all appearance-none cursor-pointer"
                    value={newMovement.metodo_pago}
                    onChange={e => setNewMovement({ ...newMovement, metodo_pago: e.target.value })}>
                    <option value="EFECTIVO">EFECTIVO</option>
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="TARJETA">TARJETA</option>
                    <option value="CHEQUE">CHEQUE</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Concepto / Descripción</label>
                <textarea
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 focus:bg-white transition-all min-h-[70px] resize-none"
                  placeholder="Describa el motivo del movimiento..."
                  value={newMovement.concepto}
                  onChange={e => setNewMovement({ ...newMovement, concepto: e.target.value })} />
              </div>

              <button type="submit"
                className="w-full py-3 bg-gradient-to-br from-indigo-600 to-indigo-700 text-white rounded-xl font-bold text-xs tracking-wider uppercase shadow-lg shadow-indigo-200/40 hover:shadow-xl hover:shadow-indigo-200/50 hover:from-indigo-700 hover:to-indigo-800 active:scale-[0.98] transition-all duration-200">
                <Plus size={14} className="inline mr-1.5" /> Registrar Movimiento
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
