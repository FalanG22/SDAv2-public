import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { ArrowLeft, CheckCircle, AlertTriangle, TrendingUp, TrendingDown, FileText, Target, Layers, ChevronRight, Search } from 'lucide-react';

interface Props {
  onBack: () => void;
}

const statusBadge: Record<string, { label: string; color: string; bg: string }> = {
  pending: { label: 'Pendiente', color: '#f59e0b', bg: '#f59e0b18' },
  reviewed: { label: 'Revisado', color: '#6366f1', bg: '#6366f118' },
  resolved: { label: 'Resuelto', color: '#22c55e', bg: '#22c55e18' },
};

export default function InventoryHistoryViewer({ onBack }: Props) {
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [discrepancies, setDiscrepancies] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [dStatusFilter, setDStatusFilter] = useState('');

  useEffect(() => { fetchCompleted(); }, []);

  const fetchCompleted = async () => {
    try {
      const res = await api.get('/inventory-counts/plans?status=completed');
      setPlans(res.data);
    } catch (e: any) { console.error(e); }
    setLoading(false);
  };

  const selectPlan = async (plan: any) => {
    setSelectedPlan(plan);
    try {
      const [discRes, sumRes] = await Promise.all([
        api.get(`/inventory-counts/plans/${plan.id}/discrepancies${dStatusFilter ? `?status=${dStatusFilter}` : ''}`),
        api.get(`/inventory-counts/plans/${plan.id}/summary`)
      ]);
      setDiscrepancies(discRes.data);
      setSummary(sumRes.data);
    } catch (e: any) { console.error(e); }
  };

  const resolveDiscrepancy = async (did: number) => {
    const notes = prompt('Notas de resolución:');
    if (notes === null) return;
    try {
      await api.post(`/inventory-counts/plans/${selectedPlan.id}/discrepancies/${did}/resolve`, { resolution_notes: notes });
      selectPlan(selectedPlan);
    } catch (e: any) { alert('Error: ' + (e.response?.data?.error || e.message)); }
  };

  const applyAdjustments = async () => {
    if (!selectedPlan || !confirm('¿Aplicar ajustes de stock para todas las discrepancias resueltas?\nEsto modificará el stock del sistema.')) return;
    try {
      const res = await api.post(`/inventory-counts/plans/${selectedPlan.id}/apply-adjustments`);
      alert(`Ajustes aplicados: ${res.data.applied} de ${res.data.total}`);
      selectPlan(selectedPlan);
    } catch (e: any) { alert('Error: ' + (e.response?.data?.error || e.message)); }
  };

  // ── Detail view ──
  if (selectedPlan) {
    const diffTotal = summary?.total_difference ? parseFloat(summary.total_difference) : 0;
    return (
      <div style={{ padding: '16px', maxWidth: 800, margin: '0 auto' }}>
        {/* Back header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <button type="button" onClick={() => setSelectedPlan(null)}
            style={{
              width: 40, height: 40, borderRadius: 12, border: '1px solid var(--border-color)',
              background: 'var(--bg-surface)', color: 'var(--text-secondary)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
            <ArrowLeft size={18} />
          </button>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {selectedPlan.name}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>
              Finalizado {selectedPlan.completed_date ? new Date(selectedPlan.completed_date).toLocaleString('es-AR') : ''}
            </p>
          </div>
        </div>

        {/* Summary grid */}
        {summary && (
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 20
          }}>
            {[
              { label: 'Sesiones', value: summary.sessions, icon: <FileText size={14} />, color: '#6366f1', grad: 'linear-gradient(135deg,#6366f122,#8b5cf622)' },
              { label: 'Items Contados', value: summary.count_items, icon: <Target size={14} />, color: '#6366f1', grad: 'linear-gradient(135deg,#6366f122,#3b82f622)' },
              {
                label: 'Discrepancias', value: summary.discrepancies,
                icon: <AlertTriangle size={14} />,
                color: summary.discrepancies > 0 ? '#f59e0b' : '#22c55e',
                grad: summary.discrepancies > 0 ? 'linear-gradient(135deg,#f59e0b22,#f9731622)' : 'linear-gradient(135deg,#22c55e22,#16a34a22)'
              },
              {
                label: 'Diferencia Total', value: summary.total_difference,
                icon: diffTotal > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />,
                color: diffTotal > 0 ? '#22c55e' : diffTotal < 0 ? '#ef4444' : 'var(--text-secondary)',
                grad: diffTotal > 0 ? 'linear-gradient(135deg,#22c55e22,#16a34a22)' : diffTotal < 0 ? 'linear-gradient(135deg,#ef444422,#dc262622)' : 'linear-gradient(135deg,var(--border-color),var(--border-color))'
              },
            ].map((s: any) => (
              <div key={s.label} style={{ background: s.grad, borderRadius: 12, padding: '12px 14px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <span style={{ color: s.color }}>{s.icon}</span>
                  <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{s.label}</span>
                </div>
                <span style={{ fontSize: 22, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  {typeof s.value === 'number' ? s.value.toLocaleString() : s.value}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Discrepancies header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.01em' }}>
            Discrepancias
          </h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select value={dStatusFilter} onChange={e => { setDStatusFilter(e.target.value); selectPlan(selectedPlan); }}
              style={{
                height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border-color)',
                background: 'var(--bg-main)', color: 'var(--text-primary)', fontSize: 11, fontWeight: 600,
                outline: 'none'
              }}>
              <option value="">Todos</option>
              <option value="pending">Pendientes</option>
              <option value="reviewed">Revisados</option>
              <option value="resolved">Resueltos</option>
            </select>
            {discrepancies.some(d => d.status === 'resolved') && (
              <button type="button" onClick={applyAdjustments}
                style={{
                  height: 36, padding: '0 14px', borderRadius: 8, border: 'none',
                  background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff',
                  fontSize: 11, fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 5,
                  boxShadow: '0 1px 4px rgba(99,102,241,0.3)'
                }}>
                <TrendingUp size={12} /> Aplicar Ajustes
              </button>
            )}
          </div>
        </div>

        {/* Discrepancies list */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {discrepancies.map((d: any) => {
            const diffVal = parseFloat(d.difference);
            const st = statusBadge[d.status] || statusBadge.pending;
            return (
              <div key={d.id} style={{
                background: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border-color)',
                padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10
              }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: 2 }}>
                    {d.article_name || d.barcode || `Variant #${d.variant_id || d.input_id}`}
                  </div>
                  <div style={{ display: 'flex', gap: 8, fontSize: 10, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                    {d.location_code && <span>📍 {d.location_code}</span>}
                    <span>Esperado: <strong>{parseFloat(d.expected_qty)}</strong></span>
                    <span>Contado: <strong>{parseFloat(d.counted_qty)}</strong></span>
                  </div>
                  {d.resolution_notes && (
                    <div style={{ fontSize: 10, color: '#22c55e', marginTop: 3, fontStyle: 'italic' }}>
                      📝 {d.resolution_notes}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <span style={{
                    fontSize: 18, fontWeight: 900, letterSpacing: '-0.02em',
                    color: diffVal > 0 ? '#22c55e' : diffVal < 0 ? '#ef4444' : 'var(--text-secondary)',
                    whiteSpace: 'nowrap'
                  }}>
                    {diffVal > 0 ? '+' : ''}{diffVal.toFixed(2)}
                  </span>
                  {d.status === 'pending' && (
                    <button type="button" onClick={() => resolveDiscrepancy(d.id)}
                      style={{
                        height: 32, padding: '0 10px', borderRadius: 8,
                        border: '1px solid var(--border-color)', background: 'transparent',
                        color: 'var(--text-primary)', fontSize: 10, fontWeight: 700, cursor: 'pointer'
                      }}>
                      Resolver
                    </button>
                  )}
                  <span style={{
                    fontSize: 9, fontWeight: 700, padding: '3px 8px', borderRadius: 6,
                    background: st.bg, color: st.color, whiteSpace: 'nowrap'
                  }}>
                    {st.label}
                  </span>
                </div>
              </div>
            );
          })}
          {discrepancies.length === 0 && (
            <div style={{
              padding: '40px 20px', textAlign: 'center', color: 'var(--text-secondary)', fontWeight: 500,
              background: 'var(--bg-surface)', borderRadius: 12, border: '1px dashed var(--border-color)'
            }}>
              <CheckCircle size={32} style={{ opacity: 0.3, marginBottom: 8, display: 'block', margin: '0 auto 8px' }} />
              <p style={{ margin: 0, fontSize: 13 }}>Sin discrepancias en este plan</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── List view ──
  if (loading) return (
    <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
      <div style={{
        width: 40, height: 40, borderRadius: 12,
        background: 'linear-gradient(135deg,#6366f122,#8b5cf622)',
        margin: '0 auto 12px',
        animation: 'pulse 1.5s ease-in-out infinite'
      }} />
      Cargando historial...
    </div>
  );

  return (
    <div style={{ padding: '16px', maxWidth: 800, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <button type="button" onClick={onBack}
          style={{
            width: 40, height: 40, borderRadius: 12, border: '1px solid var(--border-color)',
            background: 'var(--bg-surface)', color: 'var(--text-secondary)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Historial de Inventarios
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>
            Planes completados y resolución de discrepancias
          </p>
        </div>
      </div>

      {/* List */}
      {plans.length === 0 ? (
        <div style={{
          textAlign: 'center', padding: '60px 20px', borderRadius: 16,
          background: 'var(--bg-surface)', border: '1px dashed var(--border-color)'
        }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16, margin: '0 auto 16px',
            background: 'linear-gradient(135deg,#6366f122,#8b5cf622)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <FileText size={28} style={{ color: '#6366f1', opacity: 0.6 }} />
          </div>
          <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px' }}>
            No hay inventarios completados
          </p>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0 }}>
            Completá un plan de inventario para verlo aquí
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {plans.map(plan => (
            <div key={plan.id} onClick={() => selectPlan(plan)}
              style={{
                background: 'var(--bg-surface)', borderRadius: 12, border: '1px solid var(--border-color)',
                padding: '14px 16px', cursor: 'pointer', transition: 'all 0.15s',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10
              }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <CheckCircle size={16} style={{ color: '#22c55e', flexShrink: 0 }} />
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {plan.name}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                  <span>📅 {plan.completed_date ? new Date(plan.completed_date).toLocaleDateString('es-AR') : 'N/A'}</span>
                  <span>📦 Items: {plan.count_items_total || 0}</span>
                  <span>⚠️ Disc: {plan.discrepancies_count || 0}</span>
                </div>
              </div>
              <ChevronRight size={18} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
