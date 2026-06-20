import { LayoutDashboard, ShoppingCart, Package, Users, Settings, LogOut, CheckCircle, Menu, X, BarChart3, AlertTriangle, FileText, Factory, ChevronRight, TrendingUp, TrendingDown, Activity, Bell, ChevronDown, User, Shield, Search, ArrowRightLeft, Truck, Calculator, Receipt, UserCheck, Store, Tag, MapPin, Ruler, Palette, ClipboardList, CreditCard, DollarSign, Building2, Server, Power, Map, Navigation, Box as BoxIcon, QrCode as ScanIcon, Command, Moon, Sun, Layers, Target } from "lucide-react";
import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from './services/api';
import { syncAlertsFromApi } from './utils/alertEngine';
import NotificationCenter from './components/NotificationCenter';
import CommandPalette from './components/CommandPalette';
import { ToastProvider } from './components/Toast';
import EcommerceApp from './components/ecommerce/EcommerceApp';
import ArticleEntry from './components/ArticleEntry';
import ArticleList from './components/ArticleList';
import InputsManager from './components/InputsManager';
import PointOfSale from './components/PointOfSale';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import CustomerABM from './components/CustomerABM';
import ProviderABM from './components/ProviderABM';
import UserABM from './components/UserABM';
import GridABM from './components/GridABM';
import PaletteABM from './components/PaletteABM';
import StockPriceABM from './components/StockPriceABM';
import InventoryManagement from './components/InventoryManagement';
import InventoryLabels from './components/InventoryLabels';
import InventoryLocationLabels from './components/InventoryLocationLabels';
import StockLookup from './components/StockLookup';
import TaxonomyABM from './components/TaxonomyABM';
import SettingsABM from './components/SettingsABM';
import WarehouseABM from './components/WarehouseABM';
import SectorABM from './components/SectorABM';
import Quotes from './components/Quotes';
import Approvals from './components/Approvals';
import AfipConfig from './components/AfipConfig';
import MovimientosDashboard from './components/MovimientosDashboard';
import EmpresasABM from './components/EmpresasABM';
import SalesHistory from './components/SalesHistory';
import AdvancedReports from './components/AdvancedReports';
import SalespersonABM from './components/SalespersonABM';
import PtoVtaABM from './components/PtoVtaABM';
import RoleABM from './components/RoleABM';
import Customer360 from './components/Customer360';
import Purchases from './components/Purchases';
import IvaSettlement from './components/IvaSettlement';
import GoodsReceipt from './components/GoodsReceipt';
import ManualRemitos from './components/ManualRemitos';
import CostDeviationReport from './components/CostDeviationReport';
import Production from './components/Production';
import PurchaseOrders from './components/PurchaseOrders';
import StockMovements from './components/StockMovements';
import InvoiceImport from './components/InvoiceImport';
import Cobranzas from './components/Cobranzas';
import EcommerceSettings from './components/EcommerceSettings';
import SaaSSettings from './components/SaaSSettings';
import StockAnalysis from './components/StockAnalysis';
import InventoryControlPanel from './components/Inventory/InventoryControlPanel';


import Pagos from './components/Pagos';
import SocialDashboard from './components/SocialCommerce/SocialDashboard';
import WarehouseInteractiveMap from './components/Logistics/WarehouseInteractiveMap';
import TMSDashboard from './components/Logistics/TMSDashboard';
import DMSDelivery from './components/Logistics/DMSDelivery';
import PickingModule from './components/Logistics/PickingModule';
import PickingTaskModule from './components/Logistics/PickingTaskModule';
import PutawayTasks from './components/Logistics/PutawayTasks';
import SerialTraceability from './components/Traceability/SerialTraceability';
import DriverApp from './components/Logistics/DriverApp';
import SalesOrders from './components/SalesOrders';

const API_URL = import.meta.env.VITE_API_URL || '/api';

// ──────────────────────────────────────────────────────────────
// Protected Route
// ──────────────────────────────────────────────────────────────
const ProtectedRoute = ({ children }: { children: JSX.Element }) => {
  const isAuthenticated = !!localStorage.getItem('token');
  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

// ──────────────────────────────────────────────────────────────
// Menu structure with categories
// ──────────────────────────────────────────────────────────────
interface MenuItem {
  path: string;
  label: string;
  icon: React.ReactNode;
  module?: string | string[];
  globalOnly?: boolean;
  badge?: string;
}

interface MenuCategory {
  id: string;
  label: string;
  icon: React.ReactNode;
  items: MenuItem[];
}

const getMenuCategories = (userRole: string, userPermissions: any): MenuCategory[] => {
  const categories: MenuCategory[] = [
    {
      id: 'dashboard',
      label: 'Principal',
      icon: <LayoutDashboard size={15} />,
      items: [
        { path: '/', label: 'Panel de Control', icon: <LayoutDashboard size={16} /> },
        { path: '/advanced-reports', label: 'Informes Avanzados', icon: <BarChart3 size={16} />, module: ['reports', 'reports_own'] },
        { path: '/movimientos', label: 'Flujo de Caja', icon: <ClipboardList size={16} />, module: 'cashflow' },
      ],
    },
    {
      id: 'ventas',
      label: 'Ventas',
      icon: <ShoppingCart size={15} />,
      items: [
        { path: '/pos', label: 'Punto de Venta', icon: <ShoppingCart size={16} />, module: 'pos' },
        { path: '/pedidos', label: 'Pedidos de Venta', icon: <ClipboardList size={16} />, module: 'pos' },
        { path: '/sales', label: 'Historial de Ventas', icon: <Receipt size={16} />, module: ['sales', 'sales_x', 'pos'] },
        { path: '/social', label: 'Redes Sociales', icon: <ShoppingCart size={16} />, module: ['pos', 'ecommerce'] },
        { path: '/cobranzas', label: 'Cobranzas', icon: <DollarSign size={16} />, module: 'cobranzas' },
        { path: '/import-invoice', label: 'Importar Factura X', icon: <FileText size={16} />, module: 'import_x' },
        { path: '/iva-settlement', label: 'Liquidación IVA', icon: <Calculator size={16} />, module: 'iva_settlement' },
      ],
    },
    {
      id: 'inventario',
      label: 'Inventario',
      icon: <Package size={15} />,
      items: [
        { path: '/articles', label: 'Artículos', icon: <Package size={16} />, module: 'inventory' },
        { path: '/stock-analysis', label: 'Análisis de Stock (WMS)', icon: <Activity size={16} />, module: 'inventory' },
        { path: '/taxonomies', label: 'Atributos', icon: <Tag size={16} />, module: 'inventory' },
        { path: '/stock', label: 'Stock / Precios', icon: <TrendingUp size={16} />, module: 'stock' },
        { path: '/stock-movements', label: 'Movimientos de Stock', icon: <ArrowRightLeft size={16} />, module: 'stock_movements' },
        { path: '/cost-deviations', label: 'Desvíos de Costo', icon: <AlertTriangle size={16} />, module: 'stock' },
        { path: '/curvas', label: 'Curvas de Talles', icon: <Ruler size={16} />, module: 'stock' },
        { path: '/paletas', label: 'Paletas / Colores', icon: <Palette size={16} />, module: 'stock' },
        { path: '/inventory-count', label: 'Conteo de Inventario', icon: <Target size={16} />, module: 'inventory' },
      ],
    },
    {
      id: 'compras',
      label: 'Compras',
      icon: <Truck size={15} />,
      items: [
        { path: '/quotes', label: 'Solicitudes de Cotización (P0)', icon: <FileText size={16} />, module: 'p0_quotes' },
        { path: '/approvals', label: 'Aprobaciones', icon: <CheckCircle size={16} />, module: 'approvals' },
        { path: '/purchase-orders', label: 'Órdenes de Compra (P1)', icon: <ClipboardList size={16} />, module: 'p1_orders' },
        { path: '/manual-remitos', label: 'Recepción Mercadería (P2)', icon: <Truck size={16} />, module: ['p2_receipts', 'inventory'] },
        { path: '/manual-purchases', label: 'Facturas de Compra (P3)', icon: <CreditCard size={16} />, module: 'p3_invoices' },
        { path: '/pagos', label: 'Pagos a Proveedores', icon: <DollarSign size={16} />, module: 'cashflow' },
        { path: '/inventory', label: 'Remitos / Ingresos', icon: <ClipboardList size={16} />, module: ['p2_receipts', 'inventory'] },
        { path: '/goods-receipt', label: 'Ingresos Pendientes', icon: <Package size={16} />, module: ['p2_receipts', 'inventory'] },
        { path: '/inputs', label: 'Insumos / MP', icon: <BoxIcon size={16} />, module: 'inventory' },
      ],
    },
    {
      id: 'produccion',
      label: 'Producción',
      icon: <Factory size={15} />,
      items: [
        { path: '/production', label: 'Órdenes de Producción', icon: <Factory size={16} />, module: 'production' },
        { path: '/inventory-labels', label: 'Etiquetas de Stock', icon: <Tag size={16} />, module: 'labels' },
        { path: '/location-labels', label: 'Etiquetas de Ubicación', icon: <MapPin size={16} />, module: 'inventory' },
      ],
    },
    {
      id: 'logistica',
      label: 'Logística',
      icon: <Truck size={15} />,
      items: [
        { path: '/wms', label: 'WMS Interactivo (Bins)', icon: <BoxIcon size={16} />, module: 'inventory' },
        { path: '/picking', label: 'Preparación (Picking)', icon: <ScanIcon size={16} />, module: 'inventory' },
        { path: '/picking-tasks', label: 'Tareas de Picking (WMS)', icon: <ArrowRightLeft size={16} />, module: 'inventory' },
        { path: '/putaway-tasks', label: 'Tareas de Ingreso', icon: <Layers size={16} />, module: 'inventory' },
        { path: '/traceability', label: 'Trazabilidad x Serie', icon: <Search size={16} />, module: 'inventory' },
        { path: '/tms', label: 'TMS Dashboard (Rutas)', icon: <Map size={16} />, module: 'production' },
      ],
    },
    {
      id: 'clientes',
      label: 'Clientes',
      icon: <Users size={15} />,
      items: [
        { path: '/customers', label: 'Clientes (ABM)', icon: <Users size={16} />, module: 'customers' },
        { path: '/customer-360', label: 'Vista 360°', icon: <User size={16} />, module: 'customers' },
      ],
    },
    {
      id: 'config',
      label: 'Configuración',
      icon: <Settings size={15} />,
      items: [
        { path: '/providers', label: 'Proveedores', icon: <Truck size={16} />, module: 'providers' },
        { path: '/sectors', label: 'Centros de Costo', icon: <Building2 size={16} />, module: 'sectors' },
        { path: '/vendedores', label: 'Vendedores', icon: <UserCheck size={16} />, module: 'users' },
        { path: '/warehouses', label: 'Depósitos y Locaciones', icon: <BoxIcon size={16} />, module: 'config' },
        { path: '/ptovta', label: 'Puntos de Venta', icon: <Store size={16} />, module: 'config' },
        { path: '/settings', label: 'Configuración General', icon: <Settings size={16} />, module: 'config' },
        { path: '/ecommerce-settings', label: 'E-Commerce', icon: <Store size={16} />, module: 'ecommerce' },
        { path: '/afip', label: 'Configuración AFIP', icon: <Building2 size={16} />, module: 'afip' },
        { path: '/users', label: 'Usuarios', icon: <Settings size={16} />, module: 'users' },
        { path: '/roles', label: 'Roles y Permisos', icon: <Shield size={16} />, module: 'users' },
      ],
    },
    ...(userRole === 'SUPERADMIN' ? [{
      id: 'superadmin',
      label: 'SendaSoft SaaS',
      icon: <Server size={15} />,
      items: [
        { path: '/empresas', label: 'Empresas (Tenants)', icon: <Store size={16} />, globalOnly: true },
        { path: '/saas-settings', label: 'Motor de Cobros', icon: <Power size={16} />, globalOnly: true },
      ],
    }] : []),
  ];

  return categories.map(cat => ({
    ...cat,
    items: cat.items.filter(item => {
      if (userRole === 'SUPERADMIN') return true;
      if (item.globalOnly) return false;
      if (item.path === '/') return true;
      if (userRole === 'Admin' && Object.keys(userPermissions).length === 0) return true;
      if (!item.module) return true;
      
      const requiredModules = Array.isArray(item.module) ? item.module : [item.module];
      return requiredModules.some(mod => {
        const perm = userPermissions[mod];
        if (perm === true) return true;
        if (typeof perm === 'object' && perm !== null) return perm.view === true;
        return false;
      });
    }),
  })).filter(cat => cat.items.length > 0);
};

// ──────────────────────────────────────────────────────────────
// Clock Component
// ──────────────────────────────────────────────────────────────
const LiveClock = () => {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{
        background: 'var(--bg-surface)', borderRadius: 10,
        padding: '6px 14px', border: '1px solid var(--border-color)',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <span style={{ color: 'var(--text-primary)', fontSize: 18, fontWeight: 800, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>
          {time.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </span>
        <span style={{ color: 'var(--text-secondary)', fontSize: 10, fontWeight: 600 }}>
          {days[time.getDay()]}, {time.getDate()} {months[time.getMonth()]} {time.getFullYear()}
        </span>
      </div>
    </div>
  );
};

// ──────────────────────────────────────────────────────────────
// Sidebar Layout Component
// ──────────────────────────────────────────────────────────────
const SidebarLayout = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [userName, setUserName] = useState('Usuario');
  const [userRole, setUserRole] = useState('');
  const [empresas, setEmpresas] = useState<{ id: number; name: string; razon_social: string }[]>([]);
  const [selectedEmpresa, setSelectedEmpresa] = useState<number | null>(null);
  const [showEmpresaDropdown, setShowEmpresaDropdown] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [userPermissions, setUserPermissions] = useState<any>({});
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());
  const [notifUnread, setNotifUnread] = useState(0);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [sessionTime, setSessionTime] = useState('00:00');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'dark';
  });
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  useEffect(() => {
    syncAlertsFromApi((url) => api.get(url))
      .then(({ unread }) => {
        setNotifUnread(unread);
      })
      .catch(() => {});
  }, [selectedEmpresa]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    let secs = 0;
    const interval = setInterval(() => {
      secs++;
      const mins = Math.floor(secs / 60).toString().padStart(2, '0');
      const s = (secs % 60).toString().padStart(2, '0');
      setSessionTime(`${mins}:${s}`);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        setUserName(userObj.realName || userObj.username || 'Usuario');
        setUserRole(userObj.role || '');
        setUserPermissions(userObj.permissions || {});
        if (userObj.empresa_id) {
          setSelectedEmpresa(userObj.empresa_id);
        }
      } catch (e) { console.error(e); }
    }
  }, []);

  useEffect(() => { fetchEmpresas(); }, []);

  const fetchEmpresas = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/auth/empresas`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setEmpresas(data);
        const userObj = JSON.parse(localStorage.getItem('user') || '{}');
        if (!userObj.empresa_id && data.length > 0) {
          const firstEmpresaId = data[0].id;
          localStorage.setItem('user', JSON.stringify({ ...userObj, empresa_id: firstEmpresaId }));
          setSelectedEmpresa(firstEmpresaId);
          window.location.reload();
        }
      }
    } catch (e) { console.error('Error fetching empresas:', e); }
  };

  const switchEmpresa = async (empresaId: number) => {
    setIsSwitching(true);
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`${API_URL}/auth/switch-empresa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ empresa_id: empresaId }),
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('token', data.token);
        const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
        localStorage.setItem('user', JSON.stringify({ ...currentUser, empresa_id: empresaId }));
        setSelectedEmpresa(empresaId);
        setShowEmpresaDropdown(false);
        window.location.reload();
      }
    } catch (e) { console.error('Error switching empresa:', e); }
    setIsSwitching(false);
  };

  const currentEmpresa = empresas.find(e => e.id === selectedEmpresa);
  const categories = getMenuCategories(userRole, userPermissions);

  const toggleCategory = (id: string) => {
    setCollapsedCategories(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Filter menu items by search
  const searchedCategories = sidebarSearch.trim()
    ? categories.map(cat => ({
      ...cat,
      items: cat.items.filter(item =>
        item.label.toLowerCase().includes(sidebarSearch.toLowerCase())
      ),
    })).filter(cat => cat.items.length > 0)
    : categories;

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  useEffect(() => { setIsMobileMenuOpen(false); }, [location.pathname]);


  const userInitials = userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div style={{
      display: 'flex', minHeight: '100vh',
      background: 'var(--bg-main)',
      color: 'var(--text-primary)',
      fontFamily: "'Inter', sans-serif"
    }}>
      <style>{`
        body { margin: 0; padding: 0; }
        .sidebar { background: var(--bg-surface); border-right: 1px solid var(--border-color); }
        .topbar { 
          background: var(--bg-surface); 
          border-bottom: 1px solid var(--border-color);
          backdrop-filter: blur(20px);
        }
        .nav-link { 
          display: flex; align-items: center; gap: 10px;
          padding: 8px 12px; border-radius: 8px;
          text-decoration: none; font-size: 13px; font-weight: 500;
          color: var(--text-secondary); transition: all 0.2s ease;
        }
        .nav-link:hover { background: var(--accent-glow); color: var(--accent); }
        .nav-link.active { 
          background: var(--accent-glow); 
          color: var(--accent); 
          font-weight: 600;
        }
        .cat-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 12px 10px 6px; cursor: pointer;
          color: var(--text-secondary); font-size: 10px; font-weight: 800;
          text-transform: uppercase; letter-spacing: 0.1em;
          opacity: 0.7;
        }
        .topbar-btn {
          display: flex; align-items: center; justify-content: center;
          width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--border-color);
          background: var(--bg-surface); color: var(--text-secondary); cursor: pointer;
          transition: all 0.2s;
        }
        .topbar-btn:hover { background: var(--bg-main); color: var(--accent); border-color: var(--accent); }
        .topbar-btn.has-alert { border-color: color-mix(in srgb, #ef4444 40%, var(--border-color)); }
        .topbar-cmd {
          display: none; align-items: center; gap: 8px;
          padding: 7px 12px; border-radius: 10px; border: 1px solid var(--border-color);
          background: var(--bg-main); color: var(--text-secondary); cursor: pointer;
          font-size: 11px; font-weight: 600; transition: all 0.2s;
        }
        .topbar-cmd:hover { border-color: var(--accent); color: var(--accent); }
        .topbar-cmd kbd { font-size: 9px; font-weight: 800; padding: 2px 6px; border-radius: 6px; background: var(--bg-surface); border: 1px solid var(--border-color); color: var(--text-secondary); }
        .topbar-pulse {
          display: none; align-items: center; gap: 10px;
          padding: 6px 12px; border-radius: 999px;
          border: 1px solid var(--border-color); background: var(--bg-main);
        }
        .topbar-pulse-value { font-size: 11px; font-weight: 800; color: var(--text-primary); font-variant-numeric: tabular-nums; }
        .topbar-pulse-delta { font-size: 10px; font-weight: 800; display: inline-flex; align-items: center; gap: 2px; }
        .topbar-pulse-delta.up { color: #10b981; }
        .topbar-pulse-delta.down { color: #ef4444; }
        .topbar-alert-chip {
          display: none; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px;
          border: 1px solid rgba(239,68,68,0.25); background: rgba(239,68,68,0.08);
          color: #ef4444; font-size: 10px; font-weight: 800; cursor: pointer; text-transform: uppercase; letter-spacing: 0.04em;
        }
        .topbar-alert-chip:hover { background: rgba(239,68,68,0.12); }
        .notif-badge-pulse { animation: badgePulse 2s ease-in-out infinite; }
        @keyframes badgePulse { 0%,100% { box-shadow: 0 0 0 0 rgba(239,68,68,0.4); } 50% { box-shadow: 0 0 0 6px rgba(239,68,68,0); } }
        @media (min-width: 768px) {
          .topbar-cmd { display: flex; }
          .topbar-pulse { display: flex; }
          .topbar-alert-chip.show { display: flex; }
        }
      `}</style>

      {/* ── SIDEBAR ── */}
      <aside style={{
        position: 'fixed', top: 0, left: 0, bottom: 0, width: 240,
        background: 'var(--sidebar-bg, #0d1526)',
        borderRight: '1px solid rgba(255,255,255,0.05)',
        display: 'flex', flexDirection: 'column',
        zIndex: 200, overflowY: 'auto',
        transform: isMobileMenuOpen ? 'translateX(0)' : 'translateX(-100%)',
        transition: 'transform 0.3s ease',
      }}
        className="lg-sidebar"
      >
        <style>{`.lg-sidebar { @media(min-width:1024px){ transform: translateX(0) !important; } }`}</style>

        <style>{`
          .sidebar-input-container {
            display: flex; align-items: center; gap: 8px;
            padding: 8px 12px; background: rgba(255,255,255,0.05);
            border: 1px solid rgba(255,255,255,0.1); border-radius: 10px;
            transition: all 0.2s;
          }
          .sidebar-input-container:focus-within { border-color: var(--accent); background: rgba(255,255,255,0.08); }
          .sidebar-input {
            background: transparent; border: none; outline: none;
            color: #f1f5f9; font-size: 13px; font-weight: 500; width: 100%;
          }
          .sidebar-input::placeholder { color: #475569; }
        `}</style>

        {/* Logo area */}
        <div style={{
          padding: '24px 20px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <img src="/logo-senda.png" alt="SendaSoft" style={{ height: 52, objectFit: 'contain' }}
                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            </div>
            <div>
              <p style={{ color: '#ffffff', fontSize: 18, fontWeight: 900, margin: 0, letterSpacing: '-0.02em' }}>SendaSoft</p>
              <p style={{ color: '#64748b', fontSize: 11, margin: 0, fontWeight: 800, textTransform: 'uppercase' }}>ERP</p>
            </div>
          </div>
        </div>

        {/* User profile */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 34, height: 34, borderRadius: 10, flexShrink: 0,
              background: 'linear-gradient(135deg, var(--brand-primary), var(--brand-secondary))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, fontWeight: 800, color: '#fff',
              boxShadow: 'var(--shadow-sm)',
            }}>
              {userInitials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ color: '#e2e8f0', fontSize: 13, fontWeight: 700, margin: 0, truncate: true } as any}>
                {userName}
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 1 }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', flexShrink: 0 }} />
                <span style={{ color: '#475569', fontSize: 10, fontWeight: 600 }}>En Línea · {userRole || 'Usuario'}</span>
              </div>
            </div>
          </div>

          {/* Empresa selector */}
          {empresas.length > 0 && (
            <div style={{ marginTop: 10, position: 'relative' }}>
              <button
                onClick={() => setShowEmpresaDropdown(!showEmpresaDropdown)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '7px 10px', background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)', borderRadius: 8,
                  cursor: 'pointer', color: '#94a3b8', fontSize: 12, transition: 'all 0.2s',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                  🏢 {currentEmpresa?.name || 'Seleccionar Empresa'}
                </span>
                <ChevronDown size={13} style={{ flexShrink: 0, marginLeft: 4, transform: showEmpresaDropdown ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>
              {showEmpresaDropdown && (
                <div style={{
                  position: 'absolute', bottom: '100%', left: 0, right: 0, marginBottom: 4,
                  background: '#1e293b', border: '1px solid #334155', borderRadius: 10,
                  boxShadow: '0 10px 30px rgba(0,0,0,0.5)', overflow: 'hidden', zIndex: 300,
                }}>
                  {empresas.map(emp => (
                    <button
                      key={emp.id}
                      onClick={() => switchEmpresa(emp.id)}
                      disabled={isSwitching}
                      style={{
                        width: '100%', textAlign: 'left', padding: '9px 12px',
                        background: selectedEmpresa === emp.id ? 'var(--accent-glow)' : 'transparent',
                        border: 'none', cursor: 'pointer',
                        color: selectedEmpresa === emp.id ? 'var(--brand-primary)' : '#94a3b8',
                        fontSize: 12, fontWeight: selectedEmpresa === emp.id ? 700 : 500,
                        display: 'flex', alignItems: 'center', gap: 6, transition: 'background 0.15s',
                      }}
                    >
                      {selectedEmpresa === emp.id && <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--brand-primary)', flexShrink: 0 }} />}
                      {emp.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search */}
        <div style={{ padding: '16px 16px 12px' }}>
          <div className="sidebar-input-container">
            <Search size={14} style={{ color: '#475569', flexShrink: 0 }} />
            <input
              className="sidebar-input"
              placeholder="Buscar..."
              value={sidebarSearch}
              onChange={e => setSidebarSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, padding: '4px 12px 12px', overflowY: 'auto' }}>
          {searchedCategories.map((cat, catIdx) => {
            const isCollapsed = collapsedCategories.has(cat.id) && !sidebarSearch;
            return (
              <div key={cat.id} style={{ marginBottom: 4 }}>
                <div
                  className="cat-header"
                  onClick={() => !sidebarSearch && toggleCategory(cat.id)}
                >
                  <span>{cat.label}</span>
                  {!sidebarSearch && (
                    <ChevronDown size={12} style={{ transform: isCollapsed ? 'rotate(-90deg)' : 'none', transition: 'transform 0.2s' }} />
                  )}
                </div>
                {!isCollapsed && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {cat.items.map(item => {
                      const isActive = location.pathname === item.path;
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          className={`nav-link ${isActive ? 'active' : ''}`}
                        >
                          <span className="nav-icon">{item.icon}</span>
                          <span style={{ flex: 1 }}>{item.label}</span>
                          {isActive && <div style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--brand-primary)', flexShrink: 0 }} />}
                        </Link>
                      );
                    })}
                  </div>
                )}
                {catIdx < searchedCategories.length - 1 && (
                  <div style={{ height: 1, background: 'rgba(255,255,255,0.03)', margin: '8px 0' }} />
                )}
              </div>
            );
          })}
        </nav>

        {/* Logout */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
          <button
            onClick={logout}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 12px', borderRadius: 8, border: 'none',
              background: 'rgba(68, 233, 239, 0.07)', color: '#2ee2d0ff',
              cursor: 'pointer', fontSize: 13, fontWeight: 600, transition: 'all 0.2s',
            }}
          >
            <LogOut size={15} />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* ── Mobile sidebar fix: show on desktop ── */}
      <style>{`
        @media (min-width: 1024px) {
          .lg-sidebar { transform: translateX(0) !important; }
        }
      `}</style>

      {/* Mobile backdrop */}
      {isMobileMenuOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 150, backdropFilter: 'blur(4px)' }}
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* ── MAIN AREA ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', marginLeft: 240, minWidth: 0 }}
        className="main-area"
      >
        <style>{`
          @media (max-width: 1023px) {
            .main-area { margin-left: 0 !important; }
            
            /* Sincronización Arquitectónica: Redefinición de Variables en el Scope del Header */
            .topbar { 
              --bg-topbar: #0d1526 !important; /* Mismo color del Sidebar */
              --bg-surface: #0d1526 !important; /* Logra el efecto "cut-out" en el borde del badge rojo */
              --text-primary: #f8fafc !important; /* Blanco puro para textos principales e iconos */
              --text-secondary: #e2e8f0 !important; /* Gris muy claro para subtítulos */
              --border-color: rgba(255,255,255,0.0) !important; /* Elimina bordes oscuros/duros */
              
              /* Glassmorphism para el Status/Reloj */
              --accent-glow: rgba(255, 255, 255, 0.1) !important;
              --accent: #f8fafc !important;

              padding: 12px 16px !important; /* Ajuste de precisión para que no toquen los bordes */
              border-bottom: none !important;
            }
            
            /* Forzamos herencia de color en botones */
            .topbar-btn { color: #f8fafc !important; }
            .topbar-btn:hover { background: rgba(255,255,255,0.1) !important; }
            
            /* Divisor sutil transparente */
            .topbar-divider { background: rgba(255,255,255,0.15) !important; width: 1px !important; height: 24px !important; }
          }
        `}</style>

        {/* ── TOPBAR ── */}
        <header className="topbar" style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          padding: '12px 20px',
          backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          background: 'var(--bg-topbar)',
          borderBottom: '1px solid var(--border-color)',
          zIndex: 40, position: 'sticky', top: 0,
        }}>
          {/* Left */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="topbar-btn lg:hidden"
              style={{ display: 'none', flexShrink: 0 }}
              id="mobile-menu-btn"
              aria-label="Menú"
            >
              <Menu size={20} />
            </button>
            <style>{`@media(max-width:1023px){#mobile-menu-btn{display:flex!important;}}`}</style>

            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                  SendaSoft
                </span>
                <ChevronRight size={10} style={{ color: 'var(--text-secondary)', opacity: 0.4, flexShrink: 0 }} />
                <span style={{ color: 'var(--text-primary)', fontSize: 13, fontWeight: 900, truncate: true } as any}>
                  {(() => {
                    const allItems = categories.flatMap(c => c.items);
                    return allItems.find(i => i.path === location.pathname)?.label || 'Panel de Control';
                  })()}
                </span>
              </div>
              {currentEmpresa && (
                <p style={{ margin: '2px 0 0', fontSize: 10, fontWeight: 600, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {currentEmpresa.name}
                </p>
              )}
            </div>
          </div>

          {/* Right */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button type="button" className="topbar-cmd" onClick={() => setIsCommandOpen(true)}>
              <Search size={14} />
              <span>Buscar módulo</span>
              <kbd>Ctrl K</kbd>
            </button>

            <div className="accent-badge hidden md:flex" style={{
              alignItems: 'center', gap: 6, background: 'var(--accent-glow)',
              padding: '5px 10px', borderRadius: 999, border: '1px solid var(--border-color)',
            }}>
              <Activity size={10} style={{ color: 'var(--accent)' }} />
              <span style={{ color: 'var(--accent)', fontSize: 10, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{sessionTime}</span>
            </div>

            <div className="topbar-divider hidden md:block" style={{ height: 22, width: 1, background: 'var(--border-color)' }} />

            <button
              type="button"
              onClick={() => setTheme(p => p === 'light' ? 'dark' : 'light')}
              className="topbar-btn"
              title={`Modo ${theme === 'light' ? 'oscuro' : 'claro'}`}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>

            <button
              type="button"
              onClick={() => setIsNotifOpen(true)}
              className={`topbar-btn ${notifUnread > 0 ? 'has-alert' : ''}`}
              style={{ position: 'relative' }}
              aria-label="Centro de alertas"
            >
              <Bell size={17} />
              {notifUnread > 0 && (
                <span className={`notif-badge ${notifUnread > 0 ? 'notif-badge-pulse' : ''}`} style={{
                  position: 'absolute', top: -5, right: -5,
                  background: '#ef4444', color: '#fff', fontSize: 9, fontWeight: 900,
                  minWidth: 16, height: 16, padding: '0 4px', borderRadius: 999,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '2px solid var(--bg-surface)',
                }}>
                  {notifUnread > 9 ? '9+' : notifUnread}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* ── PAGE CONTENT ── */}
        <main style={{ flex: 1, background: 'var(--bg-main)', overflowX: 'hidden' }}>
          <div className="page-container">
            {children}
          </div>
        </main>
      </div>

      {/* ── NOTIFICATION CENTER PANEL ── */}
      <NotificationCenter
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        onUnreadCountChange={(count) => {
          setNotifUnread(count);
        }}
      />

      {/* ── COMMAND PALETTE ── */}
      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
      />
    </div>
  );
};

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />
          <Route path="/tienda/:store_slug/*" element={<EcommerceApp />} />

          {/* Protected with Layout */}
          <Route path="/" element={<ProtectedRoute><SidebarLayout><Dashboard /></SidebarLayout></ProtectedRoute>} />
          <Route path="/advanced-reports" element={<ProtectedRoute><SidebarLayout><AdvancedReports /></SidebarLayout></ProtectedRoute>} />
          <Route path="/pos" element={<ProtectedRoute><PointOfSale /></ProtectedRoute>} />
          <Route path="/movimientos" element={<ProtectedRoute><SidebarLayout><MovimientosDashboard /></SidebarLayout></ProtectedRoute>} />
          <Route path="/production" element={<ProtectedRoute><SidebarLayout><Production /></SidebarLayout></ProtectedRoute>} />
          <Route path="/pedidos" element={<ProtectedRoute><SidebarLayout><SalesOrders /></SidebarLayout></ProtectedRoute>} />
          <Route path="/articles" element={<ProtectedRoute><SidebarLayout><ArticleList /></SidebarLayout></ProtectedRoute>} />
          <Route path="/taxonomies" element={<ProtectedRoute><SidebarLayout><TaxonomyABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/inventory" element={<ProtectedRoute><SidebarLayout><InventoryManagement /></SidebarLayout></ProtectedRoute>} />
          <Route path="/inventory-labels" element={<ProtectedRoute><SidebarLayout><InventoryLabels /></SidebarLayout></ProtectedRoute>} />
          <Route path="/location-labels" element={<ProtectedRoute><SidebarLayout><InventoryLocationLabels /></SidebarLayout></ProtectedRoute>} />
          <Route path="/stock-movements" element={<ProtectedRoute><SidebarLayout><StockMovements /></SidebarLayout></ProtectedRoute>} />
          <Route path="/articles/new" element={<ProtectedRoute><SidebarLayout><ArticleEntry /></SidebarLayout></ProtectedRoute>} />
          <Route path="/articles/edit/:id" element={<ProtectedRoute><SidebarLayout><ArticleEntry /></SidebarLayout></ProtectedRoute>} />
          <Route path="/curvas" element={<ProtectedRoute><SidebarLayout><GridABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/paletas" element={<ProtectedRoute><SidebarLayout><PaletteABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/stock" element={<ProtectedRoute><SidebarLayout><StockPriceABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/stock-analysis" element={<ProtectedRoute><SidebarLayout><StockAnalysis /></SidebarLayout></ProtectedRoute>} />
          <Route path="/stock-lookup" element={<StockLookup />} />
          <Route path="/customers" element={<ProtectedRoute><SidebarLayout><CustomerABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/customer-360" element={<ProtectedRoute><SidebarLayout><Customer360 /></SidebarLayout></ProtectedRoute>} />
          <Route path="/providers" element={<ProtectedRoute><SidebarLayout><ProviderABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/sectors" element={<ProtectedRoute><SidebarLayout><SectorABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/ptovta" element={<ProtectedRoute><SidebarLayout><PtoVtaABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/vendedores" element={<ProtectedRoute><SidebarLayout><SalespersonABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/users" element={<ProtectedRoute><SidebarLayout><UserABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/roles" element={<ProtectedRoute><SidebarLayout><RoleABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/empresas" element={<ProtectedRoute><SidebarLayout><EmpresasABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/saas-settings" element={<ProtectedRoute><SidebarLayout><SaaSSettings /></SidebarLayout></ProtectedRoute>} />
          <Route path="/sales" element={<ProtectedRoute><SidebarLayout><SalesHistory /></SidebarLayout></ProtectedRoute>} />
          <Route path="/afip" element={<ProtectedRoute><SidebarLayout><AfipConfig /></SidebarLayout></ProtectedRoute>} />
          <Route path="/warehouses" element={<ProtectedRoute><SidebarLayout><WarehouseABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><SidebarLayout><SettingsABM /></SidebarLayout></ProtectedRoute>} />
          <Route path="/ecommerce-settings" element={<ProtectedRoute><SidebarLayout><EcommerceSettings /></SidebarLayout></ProtectedRoute>} />
          <Route path="/quotes" element={<ProtectedRoute><SidebarLayout><Quotes /></SidebarLayout></ProtectedRoute>} />
          <Route path="/approvals" element={<ProtectedRoute><SidebarLayout><Approvals /></SidebarLayout></ProtectedRoute>} />
          <Route path="/manual-purchases" element={<ProtectedRoute><SidebarLayout><Purchases /></SidebarLayout></ProtectedRoute>} />
          <Route path="/manual-remitos" element={<ProtectedRoute><SidebarLayout><ManualRemitos /></SidebarLayout></ProtectedRoute>} />
          <Route path="/purchase-orders" element={<ProtectedRoute><SidebarLayout><PurchaseOrders /></SidebarLayout></ProtectedRoute>} />
          <Route path="/goods-receipt" element={<ProtectedRoute><SidebarLayout><GoodsReceipt /></SidebarLayout></ProtectedRoute>} />
          <Route path="/inputs" element={<ProtectedRoute><SidebarLayout><InputsManager /></SidebarLayout></ProtectedRoute>} />
          <Route path="/iva-settlement" element={<ProtectedRoute><SidebarLayout><IvaSettlement /></SidebarLayout></ProtectedRoute>} />
          <Route path="/cost-deviations" element={<ProtectedRoute><SidebarLayout><CostDeviationReport /></SidebarLayout></ProtectedRoute>} />
          <Route path="/import-invoice" element={<ProtectedRoute><SidebarLayout><InvoiceImport /></SidebarLayout></ProtectedRoute>} />
          <Route path="/cobranzas" element={<ProtectedRoute><SidebarLayout><Cobranzas /></SidebarLayout></ProtectedRoute>} />
          <Route path="/pagos" element={<ProtectedRoute><SidebarLayout><Pagos /></SidebarLayout></ProtectedRoute>} />
          <Route path="/social" element={<ProtectedRoute><SidebarLayout><SocialDashboard /></SidebarLayout></ProtectedRoute>} />
          <Route path="/wms" element={<ProtectedRoute><SidebarLayout><WarehouseInteractiveMap /></SidebarLayout></ProtectedRoute>} />
          <Route path="/tms" element={<ProtectedRoute><SidebarLayout><TMSDashboard /></SidebarLayout></ProtectedRoute>} />
          <Route path="/driver" element={<DriverApp />} />
          <Route path="/driver/route/:id" element={<DriverApp />} />
          <Route path="/picking" element={<ProtectedRoute><SidebarLayout><PickingModule /></SidebarLayout></ProtectedRoute>} />
          <Route path="/picking-tasks" element={<ProtectedRoute><SidebarLayout><PickingTaskModule /></SidebarLayout></ProtectedRoute>} />
          <Route path="/putaway-tasks" element={<ProtectedRoute><SidebarLayout><PutawayTasks /></SidebarLayout></ProtectedRoute>} />
          <Route path="/traceability" element={<ProtectedRoute><SidebarLayout><SerialTraceability /></SidebarLayout></ProtectedRoute>} />
          <Route path="/inventory-count" element={<ProtectedRoute><SidebarLayout><InventoryControlPanel /></SidebarLayout></ProtectedRoute>} />
          <Route path="/delivery" element={<ProtectedRoute><DMSDelivery /></ProtectedRoute>} />
          <Route path="/delivery" element={<ProtectedRoute><DMSDelivery /></ProtectedRoute>} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
