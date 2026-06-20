import { useState, useEffect } from 'react';
import { Plus, Play, CheckCircle, XCircle, BarChart3, AlertTriangle, Layers, Clock, Target, Pause, ChevronRight, LineChart, User, MapPin, Barcode, Eye, Download } from 'lucide-react';
import { api } from '../../services/api';
import * as XLSX from 'xlsx';
import InventoryPlanEditor from './InventoryPlanEditor';
import InventoryHistoryViewer from './InventoryHistoryViewer';
import DeviceCountingInterface from './DeviceCountingInterface';

interface Plan {
  id: number; name: string; description: string; plan_type: string; status: string;
  warehouse_id: number; warehouse_name: string; blind_counting: boolean;
  double_count_required: boolean; tolerance_percent: string; planned_date: string;
  completed_date: string; created_by_name: string; session_count: string;
  count_items_total: string; total_counted: string; created_at: string; counting_mode?: string;
}

const statusDef: Record<string, { label: string; color: string; bg: string }> = {
  planned: { label: 'Planificado', color: '#6366f1', bg: '#6366f118' },
  in_progress: { label: 'En Progreso', color: '#f59e0b', bg: '#f59e0b18' },
  completed: { label: 'Completado', color: '#22c55e', bg: '#22c55e18' },
  cancelled: { label: 'Cancelado', color: '#ef4444', bg: '#ef444418' },
};
const typeLabel: Record<string, string> = { full: 'Completo', partial: 'Parcial', rotating: 'Rotativo' };

const statCards = [
  { key: 'in_progress', label: 'Activos', icon: <Play size={16} />, color: '#f59e0b', gradient: 'linear-gradient(135deg,#f59e0b22,#f9731622)' },
  { key: 'completed', label: 'Completados', icon: <CheckCircle size={16} />, color: '#22c55e', gradient: 'linear-gradient(135deg,#22c55e22,#16a34a22)' },
  { key: 'total_counted', label: 'Items Contados', icon: <Target size={16} />, color: '#6366f1', gradient: 'linear-gradient(135deg,#6366f122,#8b5cf622)' },
  { key: 'planned', label: 'Planificados', icon: <Clock size={16} />, color: '#6366f1', gradient: 'linear-gradient(135deg,#6366f122,#3b82f622)' },
];

const filterOpts = [
  { value: '', label: 'Todos', icon: <Layers size={12} /> },
  { value: 'planned', label: 'Planif', icon: <Clock size={12} /> },
  { value: 'in_progress', label: 'Activos', icon: <Play size={12} /> },
  { value: 'completed', label: 'Ok', icon: <CheckCircle size={12} /> },
  { value: 'cancelled', label: 'Cancel', icon: <XCircle size={12} /> },
];

export default function InventoryControlPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditor, setShowEditor] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [activeCountPlan, setActiveCountPlan] = useState<Plan | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'plans' | 'counting'>('plans');
  const [livePlanId, setLivePlanId] = useState<number | null>(null);
  const [liveData, setLiveData] = useState<any>(null);
  const [detailPlanId, setDetailPlanId] = useState<number | null>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => { fetchPlans(); }, [statusFilter]);

  // Poll live data every 5s
  useEffect(() => {
    if (!livePlanId) { setLiveData(null); return; }
    const fetch = async () => {
      try {
        const res = await api.get(`/inventory-counts/plans/${livePlanId}/summary`);
        setLiveData(res.data);
      } catch (_) {}
    };
    fetch();
    const int = setInterval(fetch, 5000);
    return () => clearInterval(int);
  }, [livePlanId]);

  useEffect(() => {
    if (!detailPlanId) return;
    setDetailLoading(true);
    api.get(`/inventory-counts/plans/${detailPlanId}/summary`).then(r => setDetailData(r.data)).catch(() => {}).finally(() => setDetailLoading(false));
  }, [detailPlanId]);

  const fetchPlans = async () => {
    try {
      const params = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/inventory-counts/plans${params}`);
      setPlans(res.data);
    } catch (e: any) { console.error(e); }
    setLoading(false);
  };

  const startPlan = async (id: number) => {
    if (!confirm('¿Iniciar este plan de inventario? Se creará automáticamente una sesión de conteo.')) return;
    try { await api.post(`/inventory-counts/plans/${id}/start`); fetchPlans(); }
    catch (e: any) { alert('Error: ' + (e.response?.data?.error || e.message)); }
  };

  const completePlan = async (id: number) => {
    if (!confirm('¿Finalizar este plan? Se generarán discrepancias automáticamente.')) return;
    try { await api.post(`/inventory-counts/plans/${id}/complete`); fetchPlans(); }
    catch (e: any) { alert('Error: ' + (e.response?.data?.error || e.message)); }
  };

  const cancelPlan = async (id: number) => {
    if (!confirm('¿Cancelar este plan?')) return;
    try { await api.post(`/inventory-counts/plans/${id}/cancel`); fetchPlans(); }
    catch (e: any) { alert('Error: ' + (e.response?.data?.error || e.message)); }
  };

  const calcStat = (key: string) => {
    if (key === 'total_counted') return plans.reduce((s, p) => s + parseInt(p.count_items_total || '0'), 0);
    return plans.filter(p => p.status === key).length;
  };

  // ── Screens ──
  if (activeCountPlan) {
    return <DeviceCountingInterface
      plan={activeCountPlan}
      onBack={() => { setActiveCountPlan(null); setActiveTab('plans'); fetchPlans(); }}
    />;
  }
  if (showHistory) {
    return <InventoryHistoryViewer onBack={() => setShowHistory(false)} />;
  }
  if (showEditor) {
    return <InventoryPlanEditor
      onSaved={() => { setShowEditor(false); fetchPlans(); }}
      onCancel={() => setShowEditor(false)}
    />;
  }

  return (
    <div style={{ padding: '16px', maxWidth: 900, margin: '0 auto' }}>
      {/* Header */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 20, gap: 10
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Inventario
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
            Conteo físico y conciliación
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setShowHistory(true)}
            style={{
              height: 44, padding: '0 14px', borderRadius: 12, border: '1px solid var(--border-color)',
              background: 'var(--bg-surface)', color: 'var(--text-secondary)', fontSize: 12, fontWeight: 700,
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              transition: 'all 0.15s'
            }}>
            <BarChart3 size={16} /> Historial
          </button>
          <button onClick={() => setShowEditor(true)}
            style={{
              height: 44, padding: '0 18px', borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', fontSize: 12, fontWeight: 700,
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              boxShadow: '0 2px 8px rgba(99,102,241,0.3)', transition: 'all 0.15s'
            }}>
            <Plus size={16} /> Nuevo Plan
          </button>
        </div>
      </div>

      {/* Stats */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 20
      }}>
        {statCards.map(stat => {
          const val = calcStat(stat.key);
          return (
            <div key={stat.key} style={{
              background: stat.gradient, borderRadius: 14,
              padding: '14px 16px', border: '1px solid var(--border-color)',
              transition: 'all 0.2s'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <span style={{ color: stat.color }}>{stat.icon}</span>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  {stat.label}
                </span>
              </div>
              <span style={{ fontSize: 26, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                {val.toLocaleString()}
              </span>
            </div>
          );
        })}
      </div>

      {/* Filter pills */}
      <div style={{
        display: 'flex', gap: 6, marginBottom: 16, overflowX: 'auto',
        WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', paddingBottom: 4
      }}>
        {filterOpts.map(f => (
          <button key={f.value} onClick={() => setStatusFilter(f.value)}
            style={{
              flexShrink: 0, height: 36, padding: '0 14px', borderRadius: 999, border: '1.5px solid',
              borderColor: statusFilter === f.value ? '#6366f1' : 'var(--border-color)',
              background: statusFilter === f.value ? '#6366f114' : 'transparent',
              color: statusFilter === f.value ? '#6366f1' : 'var(--text-secondary)',
              fontSize: 11, fontWeight: 700, cursor: 'pointer', letterSpacing: '0.04em',
              display: 'flex', alignItems: 'center', gap: 5, transition: 'all 0.15s'
            }}>
            {f.icon} {f.label}
          </button>
        ))}
      </div>

      {/* Plans */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{
              height: 140, borderRadius: 14, background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)', opacity: 0.5
            }} />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <div style={{
          textAlign: 'center', padding: '60px 20px', borderRadius: 16,
          background: 'var(--bg-surface)', border: '1px dashed var(--border-color)'
        }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16, margin: '0 auto 16px',
            background: 'linear-gradient(135deg,#6366f122,#8b5cf622)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Target size={28} style={{ color: '#6366f1', opacity: 0.6 }} />
          </div>
          <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px' }}>
            No hay planes de inventario
          </p>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 20px' }}>
            Creá tu primer plan para comenzar el conteo físico
          </p>
          <button onClick={() => setShowEditor(true)}
            style={{
              height: 44, padding: '0 24px', borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff',
              fontSize: 13, fontWeight: 700, cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(99,102,241,0.3)'
            }}>
            <Plus size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Crear Primer Plan
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {plans.map(plan => {
            const sd = statusDef[plan.status] || statusDef.planned;
            const total = parseInt(plan.count_items_total || '0');
            const counted = parseInt(plan.total_counted || '0');
            const pct = total > 0 ? Math.round((counted / total) * 100) : 0;
            return (
              <div key={plan.id} style={{
                background: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border-color)',
                padding: '16px 18px', transition: 'all 0.2s',
                position: 'relative', overflow: 'hidden'
              }}>
                {/* Top row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10, gap: 8 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 2 }}>
                      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {plan.name}
                      </h3>
                      <span style={{
                        display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 9,
                        fontWeight: 800, background: sd.bg, color: sd.color,
                        letterSpacing: '0.06em', textTransform: 'uppercase', flexShrink: 0
                      }}>
                        {sd.label}
                      </span>
                      <span style={{
                        display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 9,
                        fontWeight: 700, background: '#6366f114', color: '#6366f1',
                        letterSpacing: '0.04em', flexShrink: 0
                      }}>
                        {typeLabel[plan.plan_type] || plan.plan_type}
                        {plan.counting_mode === 'by_location' ? ' · Ubic.' : ''}
                      </span>
                    </div>
                    {plan.description && (
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                        {plan.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Info chips */}
                <div style={{
                  display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: plan.status === 'in_progress' ? 10 : 0
                }}>
                  {[
                    { l: 'Sesiones', v: plan.session_count || '0' },
                    { l: 'Items', v: plan.count_items_total || '0' },
                    { l: 'Contados', v: parseFloat(plan.total_counted || '0').toFixed(0) },
                    plan.warehouse_name ? { l: 'Depósito', v: plan.warehouse_name } : null,
                    plan.created_by_name ? { l: 'Creado por', v: plan.created_by_name } : null,
                  ].filter(Boolean).map((info: any) => (
                    <div key={info.l}>
                      <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'block' }}>
                        {info.l}
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{info.v}</span>
                    </div>
                  ))}
                </div>

                {/* Progress */}
                {plan.status === 'in_progress' && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-secondary)', marginBottom: 4, fontWeight: 600 }}>
                      <span>Progreso</span>
                      <span>{counted} / {total} ({pct}%)</span>
                    </div>
                    <div style={{ height: 8, background: 'var(--bg-main)', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', borderRadius: 999,
                        background: 'linear-gradient(90deg,#6366f1,#22c55e)',
                        width: Math.min(pct, 100) + '%',
                        transition: 'width 0.6s ease'
                      }} />
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {plan.status === 'planned' && (
                    <>
                      <button onClick={() => startPlan(plan.id)} style={actionBtn}>
                        <Play size={13} /> Iniciar
                      </button>
                      <button onClick={() => cancelPlan(plan.id)} style={{ ...actionBtn, color: '#ef4444', borderColor: '#ef444444' }}>
                        <XCircle size={13} /> Cancelar
                      </button>
                    </>
                  )}
                  {plan.status === 'in_progress' && (
                    <>
                      <button onClick={() => setActiveCountPlan(plan)}
                        style={{
                          ...actionBtn, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                          color: '#fff', border: 'none', boxShadow: '0 1px 4px rgba(99,102,241,0.3)'
                        }}>
                        <Target size={13} /> Contar
                      </button>
                      <button onClick={() => setLivePlanId(livePlanId === plan.id ? null : plan.id)}
                        style={{
                          ...actionBtn,
                          background: livePlanId === plan.id ? '#6366f114' : 'transparent',
                          borderColor: livePlanId === plan.id ? '#6366f1' : 'var(--border-color)',
                          color: livePlanId === plan.id ? '#6366f1' : 'var(--text-primary)'
                        }}>
                        <Eye size={13} /> {livePlanId === plan.id ? 'Ocultar' : 'Live'}
                      </button>
                      <button onClick={() => setDetailPlanId(plan.id)} style={{ ...actionBtn }}>
                        Detalle
                      </button>
                      <button onClick={() => completePlan(plan.id)} style={{ ...actionBtn, color: '#22c55e', borderColor: '#22c55e44' }}>
                        <CheckCircle size={13} /> Finalizar
                      </button>
                      <button onClick={() => cancelPlan(plan.id)} style={{ ...actionBtn, color: '#ef4444', borderColor: '#ef444444' }}>
                        <Pause size={13} /> Cancelar
                      </button>
                    </>
                  )}
                  {plan.status === 'completed' && (
                    <>
                      <button onClick={() => setDetailPlanId(plan.id)} style={{ ...actionBtn }}>
                        Detalle
                      </button>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle size={13} color="#22c55e" />
                        Finalizado {plan.completed_date ? new Date(plan.completed_date).toLocaleString('es-AR') : ''}
                      </span>
                    </>
                  )}
                </div>

                {/* Live feed */}
                {plan.status === 'in_progress' && livePlanId === plan.id && liveData && (
                  <div style={{
                    marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border-color)',
                    animation: 'slideDown 0.25s ease'
                  }}>
                    {/* Sessions */}
                    {liveData.liveSessions?.length > 0 && (
                      <div style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-secondary)', marginBottom: 6 }}>
                          <User size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                          Sesiones activas
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {liveData.liveSessions.map((s: any) => (
                            <div key={s.id} style={{
                              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                              padding: '8px 10px', borderRadius: 8, background: 'var(--bg-main)'
                            }}>
                              <span style={{ fontWeight: 600, fontSize: 12 }}>{s.counted_by_name || `#${s.counted_by}`}</span>
                              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                {s.items_count} items · {parseFloat(s.total_counted).toFixed(0)} uds
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* SKU breakdown */}
                    {liveData.skuAgg?.length > 0 && (
                      <div style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-secondary)', marginBottom: 6 }}>
                          <Barcode size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                          SKU contados
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          {liveData.skuAgg.map((s: any) => (
                            <div key={s.sku} style={{
                              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                              padding: '6px 10px', borderRadius: 6, background: 'var(--bg-main)',
                              fontSize: 12
                            }}>
                              <span style={{ fontWeight: 600, fontFamily: 'monospace' }}>{s.sku}</span>
                              <span style={{ color: 'var(--text-secondary)', fontSize: 11 }}>
                                {parseFloat(s.qty_total).toFixed(0)} uds · {s.locations_used} ubic.
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Recent items */}
                    {liveData.recentItems?.length > 0 && (
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-secondary)', marginBottom: 6 }}>
                          <Clock size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                          Últimos escaneos
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 200, overflowY: 'auto' }}>
                          {liveData.recentItems.map((it: any) => (
                            <div key={it.id} style={{
                              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                              padding: '5px 10px', borderRadius: 6, background: 'var(--bg-main)',
                              fontSize: 11
                            }}>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <span style={{ fontWeight: 600, fontFamily: 'monospace' }}>
                                  {it.barcode || `#${it.variant_id}`}
                                </span>
                                {it.location_code && (
                                  <span style={{ color: 'var(--text-secondary)', marginLeft: 6 }}>
                                    <MapPin size={10} style={{ verticalAlign: 'middle' }} /> {it.location_code}
                                  </span>
                                )}
                              </div>
                              <span style={{ color: 'var(--text-secondary)', fontSize: 10, marginLeft: 8 }}>
                                {it.counted_by_name || ''} {it.counted_quantity > 1 ? `×${it.counted_quantity}` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Detail modal */}
      {detailPlanId && detailData && (() => {
        const dd = detailData;
        const planInfo = dd.plan || {};
        const tabs = [
          { key: 'resumen', label: 'Resumen' },
          { key: 'items', label: `Items (${dd.count_items})` },
          { key: 'skus', label: `SKU (${dd.skuAgg?.length || 0})` },
          { key: 'ubicaciones', label: `Ubic. (${dd.locAgg?.length || 0})` },
          { key: 'sesiones', label: `Sesiones (${dd.allSessions?.length || 0})` },
        ];
        let activeTab = 'resumen';
        // inline "state" via a dom attribute hack — we just render all tabs and show/hide
        return (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.6)', padding: 16
        }} onClick={() => setDetailPlanId(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            background: '#fff', borderRadius: 20,
            boxShadow: '0 8px 32px rgba(0,0,0,0.2)', maxWidth: 640, width: '100%',
            padding: '20px 24px', maxHeight: '90vh', overflow: 'auto'
          }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#1e293b' }}>
                  {planInfo.name || `Plan #${detailPlanId}`}
                </h3>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                  {planInfo.plan_type && `${planInfo.plan_type} · `}
                  {planInfo.counting_mode === 'by_location' ? 'Por ubicación' : 'Simple'}
                  {planInfo.warehouse_name ? ` · ${planInfo.warehouse_name}` : ''}
                </div>
              </div>
              <button onClick={() => setDetailPlanId(null)} style={{
                width: 32, height: 32, borderRadius: 8, border: 'none',
                background: '#f1f5f9', cursor: 'pointer', color: '#64748b',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16
              }}>✕</button>
            </div>

            {/* Stats row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 20 }}>
              {[
                { label: 'Items', value: dd.count_items, color: '#22c55e', bg: '#f0fdf4' },
                { label: 'Unidades', value: dd.total_counted, color: '#8b5cf6', bg: '#f5f3ff' },
                { label: 'Sesiones', value: `${dd.sessions?.active || 0}/${dd.sessions?.total || 0}`, color: '#3b82f6', bg: '#eff6ff' },
                { label: 'Discrep.', value: dd.discrepancies?.pending || 0, color: '#f59e0b', bg: '#fffbeb' }
              ].map(b => (
                <div key={b.label} style={{ borderRadius: 10, padding: '10px 8px', textAlign: 'center', background: b.bg }}>
                  <div style={{ fontSize: 20, fontWeight: 900, color: b.color }}>{b.value}</div>
                  <div style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b', marginTop: 1 }}>{b.label}</div>
                </div>
              ))}
            </div>

            {/* ── Resumen section ── */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginBottom: 8 }}>Resumen general</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {[
                  { l: 'Estado', v: planInfo.status || '-' },
                  { l: 'Tipo', v: planInfo.plan_type || '-' },
                  { l: 'Modalidad', v: planInfo.counting_mode === 'by_location' ? 'Por ubicación' : 'Simple' },
                  { l: 'Ciego', v: planInfo.blind_counting ? 'Sí' : 'No' },
                  { l: 'Doble conteo', v: planInfo.double_count_required ? 'Sí' : 'No' },
                  { l: 'Tolerancia', v: planInfo.tolerance_percent ? `${planInfo.tolerance_percent}%` : '-' },
                  { l: 'Sesiones activas', v: dd.sessions?.active || 0 },
                  { l: 'Items totales', v: dd.count_items },
                  { l: 'Unidades contadas', v: dd.total_counted },
                  { l: 'SKU distintos', v: dd.skuAgg?.length || 0 },
                  { l: 'Ubicaciones', v: dd.locAgg?.length || 0 },
                  { l: 'Discrepancias', v: dd.discrepancies?.pending || 0 },
                ].map(r => (
                  <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 8px', borderRadius: 6, background: '#f8fafc', fontSize: 11 }}>
                    <span style={{ color: '#64748b' }}>{r.l}</span>
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{r.v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Items section ── */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginBottom: 8 }}>
                Todos los items ({dd.recentItems?.length || 0})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 300, overflowY: 'auto' }}>
                {dd.recentItems?.map((it: any) => (
                  <div key={it.id} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '6px 10px', borderRadius: 8, background: '#f8fafc', fontSize: 11
                  }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <span style={{ fontWeight: 700, fontFamily: 'monospace', color: '#1e293b' }}>
                        {it.barcode || `#${it.variant_id}`}
                      </span>
                      {it.location_code && (
                        <span style={{ color: '#64748b', marginLeft: 6, fontSize: 10 }}>
                          📍{it.location_code}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      {it.counted_by_name && <span style={{ color: '#64748b', fontSize: 10 }}>{it.counted_by_name}</span>}
                      <span style={{ fontWeight: 800, color: '#22c55e', fontSize: 12 }}>{it.counted_quantity}</span>
                    </div>
                  </div>
                ))}
                {(!dd.recentItems || dd.recentItems.length === 0) && (
                  <div style={{ color: '#94a3b8', fontSize: 12, textAlign: 'center', padding: 16 }}>Sin items registrados</div>
                )}
              </div>
            </div>

            {/* ── SKU section ── */}
            {dd.skuAgg?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginBottom: 8 }}>
                  Desglose por SKU ({dd.skuAgg.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {dd.skuAgg.map((s: any) => (
                    <div key={s.sku} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '8px 12px', borderRadius: 10, background: '#f8fafc'
                    }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, fontFamily: 'monospace', color: '#1e293b' }}>{s.sku}</div>
                        {s.article_name && <div style={{ fontSize: 10, color: '#64748b' }}>{s.article_name}</div>}
                      </div>
                      <div style={{ textAlign: 'right', display: 'flex', gap: 12, alignItems: 'center' }}>
                        <span style={{ fontSize: 10, color: '#64748b' }}>{s.locations_used} ubic.</span>
                        <span style={{ fontWeight: 900, fontSize: 15, color: '#22c55e' }}>{parseFloat(s.qty_total).toFixed(0)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── Ubicaciones section ── */}
            {dd.locAgg?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginBottom: 8 }}>
                  Por ubicación ({dd.locAgg.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {dd.locAgg.map((l: any) => (
                    <div key={l.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '6px 10px', borderRadius: 8, background: '#f8fafc', fontSize: 11
                    }}>
                      <div>
                        <span style={{ fontWeight: 700, color: '#1e293b' }}>{l.code}</span>
                        <span style={{ color: '#64748b', marginLeft: 4 }}>{l.warehouse_name}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 10 }}>
                        <span style={{ color: '#64748b' }}>{l.items_count} items</span>
                        <span style={{ fontWeight: 800, color: '#8b5cf6' }}>{parseFloat(l.qty_total).toFixed(0)} uds</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── Sesiones section ── */}
            {dd.allSessions?.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginBottom: 8 }}>
                  Sesiones ({dd.allSessions.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {dd.allSessions.map((s: any) => (
                    <div key={s.id} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '8px 12px', borderRadius: 10, background: '#f8fafc'
                    }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13, color: '#1e293b' }}>{s.counted_by_name || `#${s.counted_by}`}</div>
                        <div style={{ fontSize: 10, color: '#64748b', marginTop: 1 }}>
                          {s.started_at ? new Date(s.started_at).toLocaleString('es-AR') : '-'}
                          {s.status === 'active' && <span style={{ color: '#22c55e', marginLeft: 6 }}>● Activa</span>}
                          {s.status === 'completed' && <span style={{ color: '#3b82f6', marginLeft: 6 }}>✓ Finalizada</span>}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, fontSize: 14, color: '#1e293b' }}>{s.items_count} items</div>
                        <div style={{ fontSize: 10, color: '#64748b' }}>{parseFloat(s.total_counted).toFixed(0)} uds</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => {
                const wb = XLSX.utils.book_new();
                // Summary sheet
                const sumData = [
                  ['Plan', planInfo.name || ''],
                  ['Estado', planInfo.status || ''],
                  ['Tipo', planInfo.plan_type || ''],
                  ['Modalidad', planInfo.counting_mode === 'by_location' ? 'Por ubicación' : 'Simple'],
                  ['Ciego', planInfo.blind_counting ? 'Sí' : 'No'],
                  ['Doble conteo', planInfo.double_count_required ? 'Sí' : 'No'],
                  ['Tolerancia', planInfo.tolerance_percent ? `${planInfo.tolerance_percent}%` : '-'],
                  ['Depósito', planInfo.warehouse_name || '-'],
                  ['Items', dd.count_items],
                  ['Unidades', dd.total_counted],
                  ['SKU distintos', dd.skuAgg?.length || 0],
                  ['Ubicaciones', dd.locAgg?.length || 0],
                  ['Sesiones activas', dd.sessions?.active || 0],
                  ['Sesiones totales', dd.sessions?.total || 0],
                  ['Discrepancias pendientes', dd.discrepancies?.pending || 0],
                ];
                XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sumData), 'Resumen');
                // Items sheet
                if (dd.recentItems?.length) {
                  const itemsData = [['SKU', 'Serie', 'Ubicación', 'Operador', 'Cantidad', 'Fecha']];
                  dd.recentItems.forEach((it: any) => {
                    itemsData.push([
                      it.barcode || `#${it.variant_id}`,
                      it.scanned_code || '',
                      it.location_code || '',
                      it.counted_by_name || '',
                      it.counted_quantity,
                      it.counted_at ? new Date(it.counted_at).toLocaleString('es-AR') : ''
                    ]);
                  });
                  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(itemsData), 'Items');
                }
                // SKU sheet
                if (dd.skuAgg?.length) {
                  const skuData = [['SKU', 'Artículo', 'Cantidad', 'Ubicaciones']];
                  dd.skuAgg.forEach((s: any) => {
                    skuData.push([s.sku, s.article_name || '', parseFloat(s.qty_total).toFixed(0), s.locations_used]);
                  });
                  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(skuData), 'SKU');
                }
                // Locations sheet
                if (dd.locAgg?.length) {
                  const locData = [['Código', 'Depósito', 'Items', 'Unidades']];
                  dd.locAgg.forEach((l: any) => {
                    locData.push([l.code, l.warehouse_name, l.items_count, parseFloat(l.qty_total).toFixed(0)]);
                  });
                  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(locData), 'Ubicaciones');
                }
                // Sessions sheet
                if (dd.allSessions?.length) {
                  const sesData = [['Operador', 'Estado', 'Inicio', 'Items', 'Unidades']];
                  dd.allSessions.forEach((s: any) => {
                    sesData.push([
                      s.counted_by_name || `#${s.counted_by}`,
                      s.status === 'active' ? 'Activa' : s.status === 'completed' ? 'Finalizada' : s.status,
                      s.started_at ? new Date(s.started_at).toLocaleString('es-AR') : '',
                      s.items_count,
                      parseFloat(s.total_counted).toFixed(0)
                    ]);
                  });
                  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sesData), 'Sesiones');
                }
                XLSX.writeFile(wb, `inventario_${(planInfo.name || 'plan').replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`);
              }} style={{
                flex: 1, padding: '12px 0', borderRadius: 12, border: '1.5px solid #22c55e',
                background: '#f0fdf4', color: '#16a34a', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
              }}>
                <Download size={16} /> Exportar Excel
              </button>
              <button onClick={() => setDetailPlanId(null)} style={{
                flex: 1, padding: '12px 0', borderRadius: 12, border: '1.5px solid #e2e8f0',
                background: '#fff', color: '#475569', fontWeight: 700, fontSize: 14, cursor: 'pointer'
              }}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}

const actionBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 5, height: 34, padding: '0 12px',
  borderRadius: 8, border: '1.5px solid var(--border-color)',
  background: 'transparent', color: 'var(--text-primary)',
  fontSize: 11, fontWeight: 700, cursor: 'pointer', letterSpacing: '0.03em',
  transition: 'all 0.15s'
};
