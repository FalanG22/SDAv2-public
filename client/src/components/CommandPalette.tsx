import React, { useState, useEffect, useRef } from 'react';
import { Search, LayoutDashboard, ShoppingCart, Package, Users, Truck, Factory, BarChart, Settings, FileText, Zap, Target, ChevronRight, Command } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const modules = [
    { id: 'dash', label: 'Dashboard', icon: <LayoutDashboard size={16} />, path: '/', category: 'Principal' },
    { id: 'reports', label: 'Reportes', icon: <BarChart size={16} />, path: '/reports', category: 'Principal' },
    { id: 'pos', label: 'Punto de Venta', icon: <ShoppingCart size={16} />, path: '/pos', category: 'Ventas' },
    { id: 'historial', label: 'Historial de Ventas', icon: <FileText size={16} />, path: '/sales', category: 'Ventas' },
    { id: 'articulos', label: 'Artículos', icon: <Package size={16} />, path: '/articles', category: 'Inventario' },
    { id: 'stock', label: 'Stock / Precios', icon: <Zap size={16} />, path: '/stock', category: 'Inventario' },
    { id: 'production', label: 'Producción', icon: <Factory size={16} />, path: '/production', category: 'Operaciones' },
    { id: 'remitos', label: 'Recepción (P2)', icon: <Truck size={16} />, path: '/manual-remitos', category: 'Operaciones' },
    { id: 'compras', label: 'Compras (P3)', icon: <ShoppingCart size={16} />, path: '/manual-purchases', category: 'Operaciones' },
    { id: 'clientes', label: 'Clientes', icon: <Users size={16} />, path: '/customers', category: 'CRM' },
    { id: 'config', label: 'Usuarios y Roles', icon: <Settings size={16} />, path: '/users', category: 'Configuración' },
  ];

  const filtered = modules.filter(m => 
    m.label.toLowerCase().includes(search.toLowerCase()) || 
    m.category.toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const handleSelect = (path: string) => {
    navigate(path);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div 
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        paddingTop: '15vh', background: 'rgba(5, 10, 20, 0.7)', backdropFilter: 'blur(10px)',
      }}
      onClick={onClose}
    >
      <div 
        style={{
          width: '90%', maxWidth: 550, background: '#0d1526',
          borderRadius: 18, border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '0 30px 60px -12px rgba(0,0,0,0.6)',
          overflow: 'hidden', animation: 'scaleIn 0.15s ease-out',
        }}
        onClick={e => e.stopPropagation()}
      >
        <style>{`
          @keyframes scaleIn { from { transform: scale(0.98); opacity: 0; } }
          .cmd-item:hover { background: rgba(99,102,241,0.1) !important; color: #fff !important; }
        `}</style>
        
        <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Search size={20} color="#475569" />
          <input 
            ref={inputRef}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar módulo o acción... (Ctrl + K)"
            style={{
              flex: 1, background: 'none', border: 'none', color: '#f1f5f9',
              fontSize: 16, outline: 'none', fontFamily: 'inherit',
            }}
          />
        </div>

        <div style={{ maxHeight: 350, overflowY: 'auto', padding: '8px' }}>
          {filtered.length > 0 ? (
            filtered.map(item => (
              <button
                key={item.id}
                className="cmd-item"
                onClick={() => handleSelect(item.path)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%',
                  padding: '10px 14px', borderRadius: 10, border: 'none',
                  background: 'transparent', cursor: 'pointer', textAlign: 'left',
                  color: '#94a3b8', transition: 'all 0.1s',
                }}
              >
                <div style={{
                  width: 30, height: 30, borderRadius: 8, background: 'rgba(255,255,255,0.03)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {item.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, margin: 0 }}>{item.label}</p>
                  <p style={{ fontSize: 9, fontWeight: 700, margin: 0, opacity: 0.4, textTransform: 'uppercase' }}>{item.category}</p>
                </div>
                <ChevronRight size={12} style={{ opacity: 0.2 }} />
              </button>
            ))
          ) : (
            <div style={{ padding: '30px', textAlign: 'center', color: '#475569' }}>
               <p style={{ fontSize: 13 }}>No se encontraron resultados para "{search}"</p>
            </div>
          )}
        </div>

        <div style={{ 
          padding: '10px 20px', background: 'rgba(0,0,0,0.2)', 
          borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', 
          justifyContent: 'space-between', alignItems: 'center' 
        }}>
          <span style={{ color: '#334155', fontSize: 10, fontWeight: 700 }}>SendaSoft ERP Smart Search</span>
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <kbd style={{ background: '#1e293b', padding: '2px 5px', borderRadius: 4, color: '#64748b', fontSize: 9, fontFamily: 'sans-serif' }}>ENTER</kbd>
              <span style={{ color: '#475569', fontSize: 10 }}>Seleccionar</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
