import React, { useEffect, useState, useMemo } from 'react';
import { api } from '../services/api';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell,
} from 'recharts';
import {
  Package, AlertTriangle, ArrowRight, DollarSign, Activity,
  ChevronRight, RefreshCw, ShoppingCart, Users, Factory, CreditCard,
  LayoutGrid, TrendingUp, TrendingDown, ClipboardList, Truck, Zap,
  CircleDot, Wallet, Target, Bell,
} from 'lucide-react';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(n);
const fmtMoney = (n: number) =>
  '$' + new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(Number(n) || 0);

const WH_LABELS: Record<string, string> = {
  MP: 'Materia Prima',
  WIP: 'En Proceso',
  PT: 'Listo p/ Venta',
  Ventas: 'Ventas',
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/stats');
      setStats(res.data);
    } catch (err) {
      console.error('Error fetching stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStats(); }, [refreshKey]);

  const chartData = useMemo(() => {
    if (stats?.dailySales?.length) return stats.dailySales.map((d: any) => ({
      date: d.date,
      total: Number(d.total),
      count: Number(d.count || 0),
    }));
    return Array.from({ length: 7 }, (_, i) => ({ date: '—', total: 0, count: 0 }));
  }, [stats]);

  const capitalSegments = useMemo(() => {
    const rows = stats?.valuation || [];
    const total = Number(stats?.capitalTotal) || rows.reduce((s: number, v: any) => s + Number(v.total_value), 0) || 1;
    return rows.map((v: any) => ({
      key: v.warehouse_type,
      label: WH_LABELS[v.warehouse_type] || v.warehouse_type,
      value: Number(v.total_value),
      pct: Math.round((Number(v.total_value) / total) * 100),
    }));
  }, [stats]);

  const signals = useMemo(() => {
    const list: { id: string; tone: 'danger' | 'warn' | 'info' | 'ok'; title: string; sub: string; path?: string }[] = [];
    const low = stats?.lowStock?.length || 0;
    if (low > 0) {
      list.push({
        id: 'stock',
        tone: low > 5 ? 'danger' : 'warn',
        title: `${low} referencias con stock crítico`,
        sub: 'Reponer antes de perder ventas',
        path: '/stock-analysis',
      });
    }
    (stats?.crmAlerts || []).slice(0, 4).forEach((t: any) => {
      list.push({
        id: `crm-${t.id}`,
        tone: t.priority === 'High' ? 'danger' : 'warn',
        title: t.subject || 'Seguimiento CRM',
        sub: t.customer_name || 'Cliente',
        path: '/customers',
      });
    });
    const picked = Number(stats?.ordersPipeline?.picked_count || 0);
    if (picked > 0) {
      list.push({
        id: 'picked',
        tone: 'info',
        title: `${picked} pedido(s) preparados sin facturar`,
        sub: 'Listos para emitir comprobante',
        path: '/sales-orders',
      });
    }
    const routes = Number(stats?.logistics?.routes_draft || 0);
    if (routes > 0) {
      list.push({
        id: 'routes',
        tone: 'info',
        title: `${routes} hoja(s) de ruta en preparación`,
        sub: `${stats?.logistics?.orders_in_routes || 0} pedidos asignados`,
        path: '/picking',
      });
    }
    if (list.length === 0) {
      list.push({ id: 'ok', tone: 'ok', title: 'Sin alertas operativas urgentes', sub: 'Flujo estable en este momento' });
    }
    return list.slice(0, 6);
  }, [stats]);

  if (loading && !stats) {
    return (
      <div className="dash-root flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="dash-pulse-ring" />
        <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
          Sincronizando pulso operativo…
        </p>
      </div>
    );
  }

  const delta = Number(stats?.salesDeltaPct ?? 0);
  const deltaUp = delta >= 0;
  const health = Number(stats?.healthScore ?? 0);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  return (
    <div className="dash-root max-w-[1440px] mx-auto px-1 md:px-0 pb-10">
      {/* ── Cabecera: identidad + salud + sync ── */}
      <header className="flex flex-wrap items-start justify-between gap-4 mb-6 md:mb-8">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent)] m-0 mb-1">
            Centro de mando · ERP
          </p>
          <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)] m-0 tracking-tight">
            {greeting}
          </h1>
          <p className="text-[11px] text-[var(--text-secondary)] font-medium mt-1 m-0">
            Lo que importa hoy: caja, pedidos, stock y ritmo de ventas
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="dash-health-pill" title="Índice de salud operativa">
            <svg className="dash-health-svg" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15" fill="none" stroke="var(--border-color)" strokeWidth="3" />
              <circle
                cx="18" cy="18" r="15" fill="none" stroke="var(--accent)" strokeWidth="3"
                strokeDasharray={`${health * 0.94} 100`}
                strokeLinecap="round"
                transform="rotate(-90 18 18)"
              />
            </svg>
            <div className="dash-health-text">
              <span className="text-lg font-bold text-[var(--text-primary)] leading-none">{health}</span>
              <span className="text-[8px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">Salud</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] text-[10px] font-bold uppercase tracking-widest text-[var(--text-primary)] hover:border-[var(--accent)] transition-all shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>
      </header>

      {/* ── Hero: pulso de ventas (no card genérica) ── */}
      <section className="dash-hero mb-5 md:mb-6">
        <div className="dash-hero-grid">
          <div className="dash-hero-main">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">Ventas facturadas hoy</span>
            <div className="flex flex-wrap items-end gap-3 mt-2">
              <span className="text-3xl md:text-4xl font-bold text-white tabular-nums tracking-tight">
                {fmtMoney(stats?.today?.total)}
              </span>
              <span className={`dash-delta-badge ${deltaUp ? 'up' : 'down'}`}>
                {deltaUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                {deltaUp ? '+' : ''}{delta}% vs ayer
              </span>
            </div>
            <p className="text-[11px] text-white/60 font-bold mt-2 m-0">
              {stats?.today?.count || 0} comprobantes · ticket prom. {fmtMoney(stats?.today?.avg_ticket)}
            </p>
          </div>

          <div className="dash-hero-side">
            <div className="dash-hero-stat">
              <span className="label">Semana (7d)</span>
              <span className="value">{fmtMoney(stats?.week?.total)}</span>
              <span className="sub">{stats?.week?.count || 0} ventas</span>
            </div>
            <div className="dash-hero-stat">
              <span className="label">Ayer</span>
              <span className="value">{fmtMoney(stats?.yesterday?.total)}</span>
              <span className="sub">{stats?.yesterday?.count || 0} comprobantes</span>
            </div>
            <div className="dash-hero-stat">
              <span className="label">Liquidez</span>
              <span className="value">{fmtMoney(stats?.treasury?.liquidez)}</span>
              <span className="sub">Cajas activas</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Banda operativa: cadena del día ── */}
      <section className="dash-pipeline mb-5 md:mb-6">
        <PipelineStep
          icon={<Wallet size={16} />}
          label="Caja"
          value={stats?.cashSession ? 'Abierta' : 'Sin turno'}
          detail={stats?.cashSession?.operator_name || 'Abrir en POS'}
          accent={stats?.cashSession ? 'emerald' : 'slate'}
          onClick={() => navigate('/pos')}
        />
        <div className="dash-pipe-arrow" />
        <PipelineStep
          icon={<ClipboardList size={16} />}
          label="Pedidos abiertos"
          value={String(stats?.ordersPipeline?.open_count || 0)}
          detail={fmtMoney(stats?.ordersPipeline?.open_value) + ' reservados'}
          accent="indigo"
          onClick={() => navigate('/sales-orders')}
        />
        <div className="dash-pipe-arrow" />
        <PipelineStep
          icon={<Package size={16} />}
          label="Preparados"
          value={String(stats?.ordersPipeline?.picked_count || 0)}
          detail="Pendientes de facturar"
          accent="violet"
          onClick={() => navigate('/sales-orders')}
        />
        <div className="dash-pipe-arrow" />
        <PipelineStep
          icon={<Truck size={16} />}
          label="En ruta TMS"
          value={String(stats?.logistics?.orders_in_routes || 0)}
          detail={`${stats?.logistics?.routes_draft || 0} hojas draft`}
          accent="amber"
          onClick={() => navigate('/tms')}
        />
        <div className="dash-pipe-arrow" />
        <PipelineStep
          icon={<AlertTriangle size={16} />}
          label="Stock crítico"
          value={String(stats?.lowStock?.length || 0)}
          detail="Bajo mínimo"
          accent={stats?.lowStock?.length > 5 ? 'rose' : 'slate'}
          onClick={() => navigate('/stock-analysis')}
        />
      </section>

      {/* ── Bento principal ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-5 mb-5 md:mb-6">
        {/* Gráfico velocidad */}
        <div className="lg:col-span-8 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-color)] p-4 md:p-5 shadow-sm min-h-[360px]">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0">
                Velocidad de facturación
              </h3>
              <p className="text-[10px] text-[var(--text-secondary)] m-0 mt-0.5 opacity-80">Últimos 7 días · solo completadas</p>
            </div>
            <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-1 rounded-md bg-[var(--accent-glow)] text-[var(--accent)]">
              7D
            </span>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="dashVel" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--brand-primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" opacity={0.4} />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-secondary)', fontSize: 10, fontWeight: 700 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--text-secondary)', fontSize: 10, fontWeight: 700 }} tickFormatter={(v) => `$${fmt(v)}`} width={56} />
                <Tooltip
                  contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: 12, fontSize: 11 }}
                  formatter={(v: number | undefined) => v != null ? [fmtMoney(v), 'Facturado'] : ['', 'Facturado']}
                />
                <Area type="monotone" dataKey="total" stroke="var(--brand-primary)" strokeWidth={3} fill="url(#dashVel)" dot={{ r: 3, fill: 'var(--brand-primary)' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Capital en stock */}
        <div className="lg:col-span-4 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-color)] p-4 md:p-5 shadow-sm flex flex-col">
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0 mb-1 flex items-center gap-2">
            <Target size={14} className="text-[var(--accent)]" /> Capital inmovilizado
          </h3>
          <p className="text-2xl font-bold text-[var(--text-primary)] font-mono m-0 mb-4 tabular-nums">
            {fmtMoney(stats?.capitalTotal)}
          </p>
          <div className="flex h-2 rounded-full overflow-hidden bg-[var(--bg-main)] mb-4">
            {(capitalSegments as { key: string; label: string; value: number; pct: number }[]).map((seg, i) => (
              <div
                key={seg.key}
                className="h-full transition-all"
                style={{
                  width: `${seg.pct}%`,
                  background: ['#6366f1', '#10b981', '#f59e0b', '#ec4899'][i % 4],
                  minWidth: seg.pct > 0 ? 4 : 0,
                }}
                title={`${seg.label}: ${seg.pct}%`}
              />
            ))}
          </div>
          <div className="space-y-2 flex-1">
            {(capitalSegments as { key: string; label: string; value: number; pct: number }[]).map((seg, i) => (
              <div key={seg.key} className="flex justify-between items-center text-[10px]">
                <span className="font-bold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: ['#6366f1', '#10b981', '#f59e0b', '#ec4899'][i % 4] }} />
                  {seg.label}
                </span>
                <span className="font-mono font-bold text-[var(--text-primary)]">{fmtMoney(seg.value)}</span>
              </div>
            ))}
            {capitalSegments.length === 0 && (
              <p className="text-[10px] text-[var(--text-secondary)] italic">Sin valorización por depósito</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate('/stock-analysis')}
            className="mt-3 text-[10px] font-bold uppercase tracking-widest text-[var(--accent)] flex items-center gap-1 hover:opacity-80"
          >
            Análisis de stock <ChevronRight size={12} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 md:gap-5">
        {/* Señales / alertas unificadas */}
        <div className="lg:col-span-5 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-color)] p-4 md:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0 flex items-center gap-2">
              <Bell size={14} /> Señales del sistema
            </h3>
            <span className="text-[9px] font-bold text-[var(--text-secondary)]">{signals.length} activas</span>
          </div>
          <div className="space-y-2 max-h-[280px] overflow-y-auto custom-scrollbar pr-1">
            {signals.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => s.path && navigate(s.path)}
                className={`dash-signal w-full text-left ${s.tone} ${s.path ? 'cursor-pointer hover:scale-[1.01]' : 'cursor-default'}`}
              >
                <CircleDot size={10} className="shrink-0 mt-0.5 opacity-70" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[var(--text-primary)] m-0 truncate">{s.title}</p>
                  <p className="text-[9px] text-[var(--text-secondary)] m-0 mt-0.5 font-medium">{s.sub}</p>
                </div>
                {s.path && <ChevronRight size={12} className="shrink-0 opacity-40" />}
              </button>
            ))}
          </div>
        </div>

        {/* Top productos semana */}
        <div className="lg:col-span-4 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-color)] p-4 md:p-5 shadow-sm">
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0 mb-3">
            Impulso comercial (7d)
          </h3>
          {stats?.topArticles?.length > 0 ? (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.topArticles} layout="vertical" margin={{ left: 4, right: 8 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={72} tick={{ fontSize: 9, fontWeight: 700, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-surface)', borderRadius: 10, fontSize: 10, border: '1px solid var(--border-color)' }}
                    formatter={(v: number | undefined) => v != null ? [`${fmt(v)} u.`, 'Vendido'] : ['', 'Vendido']}
                  />
                  <Bar dataKey="total_sold" radius={[0, 6, 6, 0]} barSize={14}>
                    {stats.topArticles.map((_: any, i: number) => (
                      <Cell key={i} fill={['#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff', '#eef2ff'][i] || '#6366f1'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-secondary)] italic py-8 text-center">Sin movimiento registrado</p>
          )}
        </div>

        {/* Acceso rápido — órbita compacta */}
        <div className="lg:col-span-3 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-color)] p-4 shadow-sm">
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0 mb-3 flex items-center gap-2">
            <Zap size={14} className="text-[var(--accent)]" /> Acceso directo
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <OrbitBtn icon={<ShoppingCart size={16} />} label="POS" path="/pos" onClick={navigate} />
            <OrbitBtn icon={<ClipboardList size={16} />} label="Pedidos" path="/sales-orders" onClick={navigate} />
            <OrbitBtn icon={<Package size={16} />} label="Stock" path="/stock-analysis" onClick={navigate} />
            <OrbitBtn icon={<Truck size={16} />} label="TMS" path="/tms" onClick={navigate} />
            <OrbitBtn icon={<Factory size={16} />} label="Producción" path="/production" onClick={navigate} />
            <OrbitBtn icon={<CreditCard size={16} />} label="Caja" path="/movimientos" onClick={navigate} />
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--border-color)] grid grid-cols-2 gap-2 text-center">
            <MiniStat label="Artículos" value={fmt(stats?.articlesCount)} />
            <MiniStat label="Clientes" value={fmt(stats?.customersCount)} />
            <MiniStat label="Egresos hoy" value={fmtMoney(stats?.treasury?.egresos_hoy)} />
            <MiniStat label="Ingresos hoy" value={fmtMoney(stats?.treasury?.ingresos_hoy)} />
          </div>
        </div>
      </div>

      {/* Stock crítico — tabla densa */}
      {stats?.lowStock?.length > 0 && (
        <section className="mt-5 md:mt-6 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-color)] p-4 md:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0">
              Quiebres de suministro
            </h3>
            <button
              type="button"
              onClick={() => navigate('/stock-analysis')}
              className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent)] flex items-center gap-1"
            >
              Ver todo <ChevronRight size={12} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
            {stats.lowStock.slice(0, 8).map((item: any, idx: number) => (
              <div
                key={idx}
                className="flex justify-between items-center px-3 py-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)]"
              >
                <div className="min-w-0 pr-2">
                  <p className="text-[11px] font-bold text-[var(--text-primary)] m-0 truncate uppercase">{item.name}</p>
                  <p className="text-[9px] font-mono text-[var(--text-secondary)] m-0">{item.sku || '—'}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-sm font-bold m-0 tabular-nums ${item.stockquantity <= 0 ? 'text-red-500' : 'text-amber-500'}`}>
                    {fmt(item.stockquantity)}
                  </p>
                  <p className="text-[8px] font-bold uppercase text-[var(--text-secondary)] m-0">mín {item.minstock}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <style>{`
        .dash-root { animation: dashIn 0.45s ease-out; }
        @keyframes dashIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
        .dash-pulse-ring {
          width: 44px; height: 44px; border-radius: 50%;
          border: 3px solid var(--accent-glow);
          border-top-color: var(--accent);
          animation: spin 0.9s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        .dash-health-pill {
          display: flex; align-items: center; gap: 8px;
          padding: 8px 12px; border-radius: 14px;
          background: var(--bg-surface); border: 1px solid var(--border-color);
        }
        .dash-health-svg { width: 40px; height: 40px; }
        .dash-health-text { display: flex; flex-direction: column; align-items: center; }

        .dash-hero {
          border-radius: 1.25rem;
          background: linear-gradient(135deg, var(--brand-secondary) 0%, var(--brand-primary) 55%, #818cf8 100%);
          padding: 1.25rem 1.5rem;
          box-shadow: 0 20px 50px -20px rgba(99, 102, 241, 0.45);
          position: relative; overflow: hidden;
        }
        .dash-hero::before {
          content: ''; position: absolute; inset: 0;
          background: radial-gradient(circle at 80% 20%, rgba(255,255,255,0.12) 0%, transparent 50%);
          pointer-events: none;
        }
        .dash-hero-grid {
          display: grid; grid-template-columns: 1fr;
          gap: 1.25rem; position: relative; z-index: 1;
        }
        @media (min-width: 768px) {
          .dash-hero-grid { grid-template-columns: 1.4fr 1fr; align-items: stretch; }
        }
        .dash-hero-side {
          display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem;
        }
        .dash-hero-stat {
          background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.15);
          border-radius: 12px; padding: 0.65rem 0.75rem;
        }
        .dash-hero-stat .label { display: block; font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.12em; color: rgba(255,255,255,0.55); }
        .dash-hero-stat .value { display: block; font-size: 13px; font-weight: 800; color: #fff; margin-top: 4px; font-variant-numeric: tabular-nums; }
        .dash-hero-stat .sub { display: block; font-size: 9px; color: rgba(255,255,255,0.45); margin-top: 2px; font-weight: 600; }

        .dash-delta-badge {
          display: inline-flex; align-items: center; gap: 4px;
          padding: 4px 10px; border-radius: 999px; font-size: 10px; font-weight: 800;
        }
        .dash-delta-badge.up { background: rgba(16,185,129,0.25); color: #a7f3d0; }
        .dash-delta-badge.down { background: rgba(239,68,68,0.25); color: #fecaca; }

        .dash-pipeline {
          display: flex; flex-wrap: wrap; align-items: stretch; gap: 0.5rem;
          padding: 0.75rem; border-radius: 1rem;
          background: var(--bg-surface); border: 1px solid var(--border-color);
        }
        .dash-pipe-arrow {
          display: none;
          width: 12px; align-self: center;
          height: 2px; background: var(--border-color);
          flex-shrink: 0;
        }
        @media (min-width: 1024px) {
          .dash-pipeline { flex-wrap: nowrap; }
          .dash-pipe-arrow { display: block; }
        }

        .dash-pipe-step {
          flex: 1; min-width: 120px;
          display: flex; gap: 10px; align-items: flex-start;
          padding: 10px 12px; border-radius: 12px;
          border: 1px solid var(--border-color); background: var(--bg-main);
          transition: border-color 0.2s, transform 0.2s;
          cursor: pointer; text-align: left;
        }
        .dash-pipe-step:hover { border-color: var(--accent); transform: translateY(-1px); }
        .dash-pipe-step .icon-wrap {
          width: 32px; height: 32px; border-radius: 10px;
          display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .dash-pipe-step.emerald .icon-wrap { background: rgba(16,185,129,0.12); color: #10b981; }
        .dash-pipe-step.indigo .icon-wrap { background: rgba(99,102,241,0.12); color: #6366f1; }
        .dash-pipe-step.violet .icon-wrap { background: rgba(139,92,246,0.12); color: #8b5cf6; }
        .dash-pipe-step.amber .icon-wrap { background: rgba(245,158,11,0.12); color: #f59e0b; }
        .dash-pipe-step.rose .icon-wrap { background: rgba(244,63,94,0.12); color: #f43f5e; }
        .dash-pipe-step.slate .icon-wrap { background: var(--accent-glow); color: var(--text-secondary); }

        .dash-signal {
          display: flex; align-items: flex-start; gap: 10px;
          padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border-color);
          background: var(--bg-main); transition: all 0.15s;
        }
        .dash-signal.danger { border-color: rgba(239,68,68,0.35); background: rgba(239,68,68,0.06); }
        .dash-signal.warn { border-color: rgba(245,158,11,0.35); background: rgba(245,158,11,0.06); }
        .dash-signal.info { border-color: rgba(99,102,241,0.25); background: var(--accent-glow); }
        .dash-signal.ok { border-color: rgba(16,185,129,0.25); background: rgba(16,185,129,0.06); }

        .dash-orbit-btn {
          display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
          padding: 12px 8px; border-radius: 12px;
          border: 1px solid var(--border-color); background: var(--bg-main);
          cursor: pointer; transition: all 0.2s;
        }
        .dash-orbit-btn:hover { border-color: var(--accent); background: var(--accent-glow); }
        .dash-orbit-btn span { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-secondary); }
        .dash-orbit-btn:hover span { color: var(--accent); }
        .dash-orbit-btn svg { color: var(--accent); }
      `}</style>
    </div>
  );
};

function PipelineStep({
  icon, label, value, detail, accent, onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={`dash-pipe-step ${accent}`}>
      <div className="icon-wrap">{icon}</div>
      <div className="min-w-0">
        <p className="text-[9px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0">{label}</p>
        <p className="text-base font-bold text-[var(--text-primary)] m-0 leading-tight">{value}</p>
        <p className="text-[9px] text-[var(--text-secondary)] m-0 mt-0.5 font-medium truncate">{detail}</p>
      </div>
    </button>
  );
}

function OrbitBtn({ icon, label, path, onClick }: { icon: React.ReactNode; label: string; path: string; onClick: (p: string) => void }) {
  return (
    <button type="button" className="dash-orbit-btn" onClick={() => onClick(path)}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[8px] font-bold uppercase tracking-widest text-[var(--text-secondary)] m-0">{label}</p>
      <p className="text-[11px] font-bold text-[var(--text-primary)] m-0 tabular-nums">{value}</p>
    </div>
  );
}

export default Dashboard;
