import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { ArrowLeft, Save, Eye, EyeOff, Plus, X, Layers, Warehouse, Percent, Calendar, FileText } from 'lucide-react';

interface Props {
  onSaved: () => void;
  onCancel: () => void;
}

const planTypes = [
  { value: 'full' as const, label: 'Completo', desc: 'Todos los artículos del depósito', icon: <Layers size={18} /> },
  { value: 'partial' as const, label: 'Parcial', desc: 'Solo artículos filtrados', icon: <FileText size={18} /> },
  { value: 'rotating' as const, label: 'Rotativo', desc: 'No contados hace >30 días', icon: <Calendar size={18} /> },
];

const countingModes = [
  { value: 'simple' as const, label: 'Simple', desc: 'Escaneás ítems sin ubicación' },
  { value: 'by_location' as const, label: 'Por Ubicación', desc: 'Escaneás ubicación primero, luego ítems' },
];

export default function InventoryPlanEditor({ onSaved, onCancel }: Props) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [planType, setPlanType] = useState<'full' | 'partial' | 'rotating'>('full');
  const [warehouseId, setWarehouseId] = useState<number | ''>('');
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [blindCounting, setBlindCounting] = useState(true);
  const [doubleCount, setDoubleCount] = useState(false);
  const [tolerance, setTolerance] = useState(5);
  const [plannedDate, setPlannedDate] = useState('');
  const [filters, setFilters] = useState<{ filter_type: string; filter_value: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [countingMode, setCountingMode] = useState<'simple' | 'by_location'>('simple');

  useEffect(() => {
    api.get('/warehouses').then(r => setWarehouses(r.data)).catch(() => {});
  }, []);

  const addFilter = () => setFilters([...filters, { filter_type: 'article_type', filter_value: '' }]);
  const updFilter = (i: number, f: any) => { const n = [...filters]; n[i] = f; setFilters(n); };
  const rmFilter = (i: number) => setFilters(filters.filter((_, idx) => idx !== i));

  const handleSave = async () => {
    if (!name.trim()) { alert('El nombre del plan es requerido'); return; }
    setSaving(true);
    try {
      await api.post('/inventory-counts/plans', {
        name, description, plan_type: planType,
        warehouse_id: warehouseId || null, blind_counting: blindCounting,
        double_count_required: doubleCount, tolerance_percent: tolerance,
        planned_date: plannedDate || null, counting_mode: countingMode,
        filters: filters.filter(f => f.filter_value.trim())
      });
      onSaved();
    } catch (e: any) {
      console.error('[PlanEditor] Save error:', e);
      alert('Error: ' + (e.response?.data?.error || e.message));
    }
    setSaving(false);
  };

  return (
    <div style={{ padding: '16px', maxWidth: 640, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <button type="button" onClick={onCancel}
          style={{
            width: 40, height: 40, borderRadius: 12, border: '1px solid var(--border-color)',
            background: 'var(--bg-surface)', color: 'var(--text-secondary)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
          }}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Nuevo Plan de Inventario
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>
            Configurá los parámetros del conteo físico
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* ── Section: Info básica ── */}
        <div style={{
          background: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border-color)',
          padding: 20, display: 'flex', flexDirection: 'column', gap: 14
        }}>
          <SectionTitle icon={<FileText size={14} />} label="Información General" />

          <div>
            <Label>Nombre del Plan *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ej: Inventario General Junio 2026" />
          </div>

          <div>
            <Label>Descripción</Label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} placeholder="Opcional" style={{ ...inputBase, resize: 'vertical', minHeight: 56 }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <Label>Depósito</Label>
              <select value={warehouseId} onChange={e => setWarehouseId(e.target.value ? parseInt(e.target.value) : '')} style={inputBase}>
                <option value="">Todos</option>
                {warehouses.map((w: any) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Fecha Planificada</Label>
              <input type="date" value={plannedDate} onChange={e => setPlannedDate(e.target.value)} style={inputBase} />
            </div>
          </div>
        </div>

        {/* ── Section: Tipo de conteo ── */}
        <div style={{
          background: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border-color)',
          padding: 20, display: 'flex', flexDirection: 'column', gap: 14
        }}>
          <SectionTitle icon={<Layers size={14} />} label="Tipo de Conteo" />

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {planTypes.map(t => (
              <button key={t.value} type="button" onClick={() => setPlanType(t.value)}
                style={{
                  flex: '1 0 120px', padding: '14px 12px', borderRadius: 12, cursor: 'pointer',
                  border: planType === t.value ? '2px solid #6366f1' : '1px solid var(--border-color)',
                  background: planType === t.value ? '#6366f110' : 'transparent',
                  color: planType === t.value ? '#6366f1' : 'var(--text-secondary)',
                  textAlign: 'center', transition: 'all 0.15s', minWidth: 0
                }}>
                <div style={{ marginBottom: 4, display: 'flex', justifyContent: 'center' }}>{t.icon}</div>
                <div style={{ fontSize: 12, fontWeight: 700, display: 'block' }}>{t.label}</div>
                <div style={{ fontSize: 10, opacity: 0.65, marginTop: 2, lineHeight: 1.2 }}>{t.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* ── Section: Modo de conteo ── */}
        <div style={{
          background: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border-color)',
          padding: 20, display: 'flex', flexDirection: 'column', gap: 14
        }}>
          <SectionTitle icon={<Warehouse size={14} />} label="Modo de Conteo" />

          <div style={{ display: 'flex', gap: 8 }}>
            {countingModes.map(m => (
              <button key={m.value} type="button" onClick={() => setCountingMode(m.value)}
                style={{
                  flex: 1, padding: '14px 12px', borderRadius: 12, cursor: 'pointer',
                  border: countingMode === m.value ? '2px solid #6366f1' : '1px solid var(--border-color)',
                  background: countingMode === m.value ? '#6366f110' : 'transparent',
                  color: countingMode === m.value ? '#6366f1' : 'var(--text-secondary)',
                  textAlign: 'center', transition: 'all 0.15s'
                }}>
                <div style={{ fontSize: 20, marginBottom: 2 }}>
                  {m.value === 'simple' ? '📦' : '📍'}
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, display: 'block' }}>{m.label}</div>
                <div style={{ fontSize: 10, opacity: 0.65, marginTop: 2 }}>{m.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* ── Section: Configuración ── */}
        <div style={{
          background: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border-color)',
          padding: 20, display: 'flex', flexDirection: 'column', gap: 14
        }}>
          <SectionTitle icon={<Percent size={14} />} label="Configuración" />

          <div>
            <Label>Tolerancia (%)</Label>
            <div style={{ position: 'relative', maxWidth: 160 }}>
              <input type="number" value={tolerance}
                onChange={e => setTolerance(parseFloat(e.target.value) || 0)}
                min={0} max={100} step={0.5}
                style={{ ...inputBase, paddingRight: 24, textAlign: 'center', fontWeight: 700 }} />
              <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>%</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <ToggleCheck checked={blindCounting} onChange={setBlindCounting} icon={<EyeOff size={14} />} label="Conteo ciego" desc="Ocultar stock esperado al contar" />
            <ToggleCheck checked={doubleCount} onChange={setDoubleCount} icon={<Eye size={14} />} label="Doble conteo" desc="Requerir segunda verificación" />
          </div>
        </div>

        {/* ── Section: Filtros (solo partial) ── */}
        {planType === 'partial' && (
          <div style={{
            background: 'var(--bg-surface)', borderRadius: 14, border: '1px solid var(--border-color)',
            padding: 20, display: 'flex', flexDirection: 'column', gap: 12
          }}>
            <SectionTitle icon={<Layers size={14} />} label="Filtros" />

            {filters.map((f, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'end' }}>
                <div style={{ flex: 1 }}>
                  {i === 0 && <Label>Tipo</Label>}
                  <select value={f.filter_type} onChange={e => updFilter(i, { ...f, filter_type: e.target.value })} style={inputBase}>
                    <option value="article_type">Tipo de Artículo</option>
                    <option value="brand">Marca</option>
                    <option value="family">Familia</option>
                    <option value="location_zone">Zona de Ubicación</option>
                    <option value="warehouse_sector">Sector de Depósito</option>
                  </select>
                </div>
                <div style={{ flex: 2 }}>
                  {i === 0 && <Label>Valor</Label>}
                  <input value={f.filter_value} onChange={e => updFilter(i, { ...f, filter_value: e.target.value })} placeholder="Valor del filtro..." style={inputBase} />
                </div>
                <button type="button" onClick={() => rmFilter(i)}
                  style={{
                    width: 40, height: 40, borderRadius: 10, border: '1px solid #ef444444',
                    background: '#ef444411', color: '#ef4444', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                  }}>
                  <X size={16} />
                </button>
              </div>
            ))}
            <button type="button" onClick={addFilter}
              style={{
                height: 40, borderRadius: 10, border: '1.5px dashed #6366f1',
                background: 'transparent', color: '#6366f1', fontSize: 12, fontWeight: 700,
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                transition: 'all 0.15s'
              }}>
              <Plus size={14} /> Agregar filtro
            </button>
          </div>
        )}

        {/* ── Actions ── */}
        <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
          <button type="button" onClick={onCancel}
            style={{
              flex: 1, height: 48, borderRadius: 12, border: '1.5px solid var(--border-color)',
              background: 'transparent', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 700,
              cursor: 'pointer'
            }}>
            Cancelar
          </button>
          <button type="button" onClick={handleSave} disabled={saving}
            style={{
              flex: 2, height: 48, borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff',
              fontSize: 13, fontWeight: 700, cursor: saving ? 'default' : 'pointer',
              opacity: saving ? 0.6 : 1, display: 'flex', alignItems: 'center',
              justifyContent: 'center', gap: 8,
              boxShadow: '0 2px 8px rgba(99,102,241,0.3)'
            }}>
            <Save size={16} /> {saving ? 'Guardando...' : 'Guardar Plan'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ──

function SectionTitle({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
      <span style={{ color: '#6366f1', display: 'flex' }}>{icon}</span>
      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        {label}
      </span>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
      {children}
    </div>
  );
}

const inputBase: React.CSSProperties = {
  width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-color)',
  background: 'var(--bg-main)', color: 'var(--text-primary)', fontSize: 13,
  outline: 'none', boxSizing: 'border-box'
};

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} style={{ ...inputBase, ...(props.style || {}) }} />;
}

function ToggleCheck({ checked, onChange, icon, label, desc }: {
  checked: boolean; onChange: (v: boolean) => void; icon: React.ReactNode; label: string; desc: string;
}) {
  return (
    <label style={{
      display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
      padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-color)',
      background: checked ? '#6366f110' : 'transparent', userSelect: 'none',
      transition: 'all 0.15s', minWidth: 0, flex: '0 1 auto'
    }}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
        style={{ accentColor: '#6366f1', width: 16, height: 16 }} />
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5 }}>
          {icon} {label}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginTop: 1 }}>{desc}</div>
      </div>
    </label>
  );
}
