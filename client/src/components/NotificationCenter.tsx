import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, X, Check, CheckCheck, Package, Clock, Calendar, Plus, Trash2,
  Edit2, BellRing, Factory, ShoppingCart, FileText, Zap, ChevronRight,
  RefreshCw, AlertTriangle, Truck, ClipboardList,
} from 'lucide-react';
import { api } from '../services/api';
import {
  type Notification,
  loadStoredNotifications,
  saveNotifications,
  countUnread,
  dismissAlert,
  syncAlertsFromApi,
} from '../utils/alertEngine';

export type { Notification };

export interface Reminder {
  id: string;
  title: string;
  description: string;
  dueDate: Date;
  repeat: 'none' | 'daily' | 'weekly' | 'monthly';
  category: string;
  completed: boolean;
  createdAt: Date;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  stock: <Package size={14} />,
  production: <Factory size={14} />,
  sales: <ShoppingCart size={14} />,
  purchase: <FileText size={14} />,
  system: <Zap size={14} />,
  reminder: <Calendar size={14} />,
};

const PRIORITY_DOT: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#94a3b8',
};

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
}

const ReminderModal: React.FC<{
  reminder?: Reminder | null;
  onSave: (r: Partial<Reminder>) => void;
  onClose: () => void;
}> = ({ reminder, onSave, onClose }) => {
  const [form, setForm] = useState({
    title: reminder?.title || '',
    description: reminder?.description || '',
    dueDate: reminder?.dueDate
      ? new Date(reminder.dueDate).toISOString().slice(0, 16)
      : new Date(Date.now() + 3600000).toISOString().slice(0, 16),
    repeat: reminder?.repeat || 'none',
  });

  return (
    <div className="notif-modal-backdrop" onClick={onClose}>
      <div className="notif-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-sm font-bold text-[var(--text-primary)] m-0">
            {reminder ? 'Editar recordatorio' : 'Nuevo recordatorio'}
          </h3>
          <button type="button" onClick={onClose} className="notif-icon-btn"><X size={18} /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="notif-label">Título *</label>
            <input className="notif-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ej: Llamar al proveedor" />
          </div>
          <div>
            <label className="notif-label">Descripción</label>
            <textarea className="notif-input min-h-[72px] resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <label className="notif-label">Fecha y hora</label>
            <input type="datetime-local" className="notif-input" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div>
            <label className="notif-label">Repetir</label>
            <select className="notif-input" value={form.repeat} onChange={(e) => setForm({ ...form, repeat: e.target.value as Reminder['repeat'] })}>
              <option value="none">Sin repetición</option>
              <option value="daily">Diario</option>
              <option value="weekly">Semanal</option>
              <option value="monthly">Mensual</option>
            </select>
          </div>
        </div>
        <div className="flex gap-2 mt-5 justify-end">
          <button type="button" onClick={onClose} className="notif-btn-ghost">Cancelar</button>
          <button
            type="button"
            className="notif-btn-primary"
            onClick={() => {
              if (!form.title.trim()) return;
              onSave({ ...form, dueDate: new Date(form.dueDate) });
              onClose();
            }}
          >
            {reminder ? 'Guardar' : 'Crear'}
          </button>
        </div>
      </div>
    </div>
  );
};

const NotificationCenter: React.FC<NotificationCenterProps> = ({ isOpen, onClose, onUnreadCountChange }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'notifications' | 'reminders'>('notifications');
  const [empresaId, setEmpresaId] = useState<number>(() => {
    try { return Number(localStorage.getItem('erp_current_empresa')) || 0; } catch { return 0; }
  });
  const [notifications, setNotifications] = useState<Notification[]>(() => loadStoredNotifications(empresaId));
  const [reminders, setReminders] = useState<Reminder[]>(() => {
    try {
      const stored = localStorage.getItem('erp_reminders');
      if (stored) {
        return JSON.parse(stored).map((r: any) => ({
          ...r,
          dueDate: new Date(r.dueDate),
          createdAt: new Date(r.createdAt),
        }));
      }
    } catch { /* ignore */ }
    return [];
  });
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread' | 'high'>('all');
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);

  const refreshAlerts = useCallback(async () => {
    setSyncing(true);
    try {
      const { notifications: merged, unread, empresaId: eid } = await syncAlertsFromApi((url) => api.get(url));
      if (eid) {
        setEmpresaId(eid);
        localStorage.setItem('erp_current_empresa', String(eid));
      }
      setNotifications(merged);
      onUnreadCountChange?.(unread);
      setLastSync(new Date());
    } catch {
      /* keep cached */
    } finally {
      setSyncing(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    refreshAlerts();
    const iv = setInterval(refreshAlerts, 120000);
    return () => clearInterval(iv);
  }, [refreshAlerts]);

  useEffect(() => {
    if (isOpen) refreshAlerts();
  }, [isOpen, refreshAlerts]);

  useEffect(() => {
    if (notifications.length >= 0 && empresaId) saveNotifications(notifications, empresaId);
    onUnreadCountChange?.(countUnread(notifications));
  }, [notifications, empresaId, onUnreadCountChange]);

  useEffect(() => {
    localStorage.setItem('erp_reminders', JSON.stringify(reminders));
  }, [reminders]);

  useEffect(() => {
    const check = () => {
      const now = new Date();
      reminders.forEach((r) => {
        if (!r.completed && new Date(r.dueDate) <= now) {
          const rid = `reminder-${r.id}`;
          setNotifications((prev) => {
            if (prev.some((n) => n.id === rid)) return prev;
            return [{
              id: rid,
              type: 'reminder',
              category: 'reminder',
              title: `Recordatorio: ${r.title}`,
              message: r.description || 'Venció el plazo configurado.',
              timestamp: new Date(),
              read: false,
              priority: 'high',
            }, ...prev];
          });
        }
      });
    };
    check();
    const interval = setInterval(check, 60000);
    return () => clearInterval(interval);
  }, [reminders]);

  const goTo = (url?: string) => {
    if (!url) return;
    navigate(url);
    onClose();
  };

  const markAllRead = () => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  const markRead = (id: string) => setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));

  const deleteNotification = (id: string) => {
    if (empresaId) dismissAlert(id, empresaId);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const clearAll = () => {
    if (empresaId) {
      notifications.forEach((n) => dismissAlert(n.id, empresaId));
    }
    setNotifications([]);
    if (empresaId) saveNotifications([], empresaId);
    onUnreadCountChange?.(0);
  };

  const saveReminder = (data: Partial<Reminder>) => {
    if (editingReminder) {
      setReminders((prev) => prev.map((r) => (r.id === editingReminder.id ? { ...r, ...data } as Reminder : r)));
      setEditingReminder(null);
    } else {
      setReminders((prev) => [{
        id: Date.now().toString(),
        title: data.title || '',
        description: data.description || '',
        dueDate: data.dueDate || new Date(),
        repeat: data.repeat || 'none',
        category: 'reminder',
        completed: false,
        createdAt: new Date(),
      }, ...prev]);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'high') return n.priority === 'high';
    return true;
  });

  const unreadCount = countUnread(notifications);
  const upcomingReminders = reminders.filter((r) => !r.completed && new Date(r.dueDate) > new Date())
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  const overdueReminders = reminders.filter((r) => !r.completed && new Date(r.dueDate) <= new Date());

  const formatTime = (date: Date) => {
    const diff = Date.now() - new Date(date).getTime();
    if (diff < 60000) return 'Ahora';
    if (diff < 3600000) return `Hace ${Math.floor(diff / 60000)} min`;
    if (diff < 86400000) return `Hace ${Math.floor(diff / 3600000)} h`;
    return new Date(date).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' });
  };

  const formatDueDate = (date: Date) => {
    const diff = new Date(date).getTime() - Date.now();
    if (diff < 0) return 'Vencido';
    if (diff < 3600000) return `En ${Math.ceil(diff / 60000)} min`;
    if (diff < 86400000) return `Hoy ${new Date(date).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`;
    return new Date(date).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="notif-backdrop" onClick={onClose} />

      <aside className="notif-drawer">
        {/* Header */}
        <div className="notif-drawer-head">
          <div className="flex justify-between items-start gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="notif-head-icon">
                <BellRing size={18} className="text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[var(--text-primary)] m-0 truncate">Centro de alertas</h2>
                <p className="text-[10px] text-[var(--text-secondary)] m-0 mt-0.5 font-medium">
                  {unreadCount > 0 ? `${unreadCount} sin leer · datos del ERP` : 'Operación al día'}
                  {lastSync && ` · ${formatTime(lastSync)}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={refreshAlerts} className="notif-icon-btn" title="Sincronizar">
                <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
              </button>
              <button type="button" onClick={onClose} className="notif-icon-btn"><X size={18} /></button>
            </div>
          </div>

          <div className="notif-tabs">
            {(['notifications', 'reminders'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`notif-tab ${activeTab === tab ? 'active' : ''}`}
              >
                {tab === 'notifications' ? <Bell size={13} /> : <Calendar size={13} />}
                {tab === 'notifications' ? 'Alertas ERP' : 'Recordatorios'}
                {tab === 'notifications' && unreadCount > 0 && (
                  <span className="notif-tab-badge">{unreadCount}</span>
                )}
                {tab === 'reminders' && overdueReminders.length > 0 && (
                  <span className="notif-tab-badge warn">{overdueReminders.length}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="notif-drawer-body custom-scrollbar">
          {activeTab === 'notifications' && (
            <>
              <div className="flex justify-between items-center gap-2 mb-3 flex-wrap">
                <div className="flex gap-1.5 flex-wrap">
                  {(['all', 'unread', 'high'] as const).map((f) => (
                    <button key={f} type="button" onClick={() => setFilter(f)} className={`notif-filter ${filter === f ? 'active' : ''}`}>
                      {f === 'all' ? 'Todas' : f === 'unread' ? 'Sin leer' : 'Alta'}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  <button type="button" onClick={markAllRead} className="notif-icon-btn" title="Marcar leídas"><CheckCheck size={15} /></button>
                  <button type="button" onClick={clearAll} className="notif-icon-btn" title="Descartar todas"><Trash2 size={15} /></button>
                </div>
              </div>

              {filteredNotifications.length === 0 ? (
                <div className="notif-empty">
                  <div className="notif-empty-icon"><Check size={22} className="text-emerald-500" /></div>
                  <p className="text-xs font-bold text-[var(--text-primary)] m-0">Sin alertas activas</p>
                  <p className="text-[10px] text-[var(--text-secondary)] m-0 mt-1">El ERP no detecta acciones urgentes</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredNotifications.map((n) => (
                    <div
                      key={n.id}
                      className={`notif-card ${n.read ? 'read' : 'unread'}`}
                      onClick={() => markRead(n.id)}
                      role="button"
                      tabIndex={0}
                    >
                      <div className="flex gap-2.5">
                        <div className="notif-card-icon" data-priority={n.priority}>
                          {CATEGORY_ICONS[n.category] || <AlertTriangle size={14} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className={`text-[11px] m-0 leading-snug ${n.read ? 'font-semibold text-[var(--text-secondary)]' : 'font-bold text-[var(--text-primary)]'}`}>
                              {!n.read && <span className="notif-unread-dot" style={{ background: PRIORITY_DOT[n.priority] }} />}
                              {n.title}
                            </p>
                            <div className="flex gap-0.5 shrink-0">
                              {!n.read && (
                                <button type="button" className="notif-icon-btn sm" onClick={(e) => { e.stopPropagation(); markRead(n.id); }}>
                                  <Check size={12} />
                                </button>
                              )}
                              <button type="button" className="notif-icon-btn sm" onClick={(e) => { e.stopPropagation(); deleteNotification(n.id); }}>
                                <X size={12} />
                              </button>
                            </div>
                          </div>
                          <p className="text-[10px] text-[var(--text-secondary)] m-0 mt-1 leading-relaxed">{n.message}</p>
                          {n.actionUrl && (
                            <button
                              type="button"
                              className="notif-action-link"
                              onClick={(e) => { e.stopPropagation(); markRead(n.id); goTo(n.actionUrl); }}
                            >
                              {n.actionLabel || 'Ir'} <ChevronRight size={11} />
                            </button>
                          )}
                          <p className="text-[9px] text-[var(--text-secondary)] m-0 mt-1.5 font-bold uppercase tracking-wider opacity-70">
                            {formatTime(n.timestamp)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'reminders' && (
            <>
              <button type="button" className="notif-btn-primary w-full mb-4" onClick={() => { setEditingReminder(null); setShowReminderModal(true); }}>
                <Plus size={15} /> Nuevo recordatorio
              </button>

              {overdueReminders.length > 0 && (
                <ReminderSection title={`Vencidos (${overdueReminders.length})`} tone="danger">
                  {overdueReminders.map((r) => (
                    <ReminderRow key={r.id} reminder={r} overdue onToggle={() => setReminders((p) => p.map((x) => x.id === r.id ? { ...x, completed: !x.completed } : x))} onEdit={() => { setEditingReminder(r); setShowReminderModal(true); }} onDelete={() => setReminders((p) => p.filter((x) => x.id !== r.id))} formatDue={formatDueDate} />
                  ))}
                </ReminderSection>
              )}

              {upcomingReminders.length > 0 && (
                <ReminderSection title={`Próximos (${upcomingReminders.length})`} tone="default">
                  {upcomingReminders.map((r) => (
                    <ReminderRow key={r.id} reminder={r} onToggle={() => setReminders((p) => p.map((x) => x.id === r.id ? { ...x, completed: !x.completed } : x))} onEdit={() => { setEditingReminder(r); setShowReminderModal(true); }} onDelete={() => setReminders((p) => p.filter((x) => x.id !== r.id))} formatDue={formatDueDate} />
                  ))}
                </ReminderSection>
              )}

              {reminders.length === 0 && (
                <div className="notif-empty">
                  <div className="notif-empty-icon"><Calendar size={22} className="text-[var(--accent)]" /></div>
                  <p className="text-xs font-bold text-[var(--text-primary)] m-0">Sin recordatorios</p>
                  <p className="text-[10px] text-[var(--text-secondary)] m-0 mt-1">Agenda tareas personales del equipo</p>
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {showReminderModal && (
        <ReminderModal reminder={editingReminder} onSave={saveReminder} onClose={() => { setShowReminderModal(false); setEditingReminder(null); }} />
      )}

      <style>{`
        .notif-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgba(15,23,42,0.45); backdrop-filter: blur(4px); animation: notifFade 0.2s ease; }
        .notif-drawer {
          position: fixed; top: 0; right: 0; bottom: 0; width: min(420px, 100vw); z-index: 1001;
          background: var(--bg-surface); border-left: 1px solid var(--border-color);
          box-shadow: -16px 0 48px rgba(0,0,0,0.12); display: flex; flex-direction: column;
          animation: notifSlide 0.25s cubic-bezier(0.16,1,0.3,1);
        }
        @keyframes notifFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes notifSlide { from { transform: translateX(100%); } to { transform: translateX(0); } }
        @media (max-width: 767px) {
          .notif-drawer { width: 100%; top: auto; height: 88vh; border-radius: 20px 20px 0 0; border-left: none; animation: notifSlideUp 0.3s ease; }
          @keyframes notifSlideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
        }
        .notif-drawer-head { padding: 16px 16px 0; border-bottom: 1px solid var(--border-color); background: var(--bg-surface); }
        .notif-head-icon { width: 36px; height: 36px; border-radius: 11px; background: linear-gradient(135deg, var(--brand-primary), var(--brand-secondary)); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .notif-drawer-body { flex: 1; overflow-y: auto; padding: 14px 16px 24px; }
        .notif-tabs { display: flex; gap: 4px; margin-top: 14px; }
        .notif-tab { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 8px; border: none; background: transparent; color: var(--text-secondary); font-size: 11px; font-weight: 700; cursor: pointer; border-radius: 10px 10px 0 0; border-bottom: 2px solid transparent; transition: all 0.15s; }
        .notif-tab.active { color: var(--text-primary); background: var(--bg-main); border-bottom-color: var(--accent); }
        .notif-tab-badge { font-size: 9px; font-weight: 800; padding: 1px 6px; border-radius: 999px; background: #ef4444; color: #fff; }
        .notif-tab-badge.warn { background: #f59e0b; color: #000; }
        .notif-filter { padding: 5px 10px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-main); color: var(--text-secondary); font-size: 10px; font-weight: 700; cursor: pointer; }
        .notif-filter.active { background: var(--accent); color: #fff; border-color: var(--accent); }
        .notif-icon-btn { width: 32px; height: 32px; border-radius: 9px; border: 1px solid var(--border-color); background: var(--bg-main); color: var(--text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.15s; }
        .notif-icon-btn:hover { border-color: var(--accent); color: var(--accent); }
        .notif-icon-btn.sm { width: 26px; height: 26px; border-radius: 7px; }
        .notif-card { padding: 12px; border-radius: 12px; border: 1px solid var(--border-color); background: var(--bg-main); cursor: pointer; transition: all 0.15s; }
        .notif-card.unread { background: var(--bg-surface); border-color: color-mix(in srgb, var(--accent) 35%, var(--border-color)); box-shadow: 0 4px 14px -8px var(--accent-glow); }
        .notif-card:hover { border-color: var(--accent); }
        .notif-card-icon { width: 30px; height: 30px; border-radius: 9px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: var(--accent-glow); color: var(--accent); }
        .notif-card-icon[data-priority="high"] { background: rgba(239,68,68,0.1); color: #ef4444; }
        .notif-unread-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; vertical-align: middle; }
        .notif-action-link { display: inline-flex; align-items: center; gap: 2px; margin-top: 8px; padding: 0; border: none; background: none; color: var(--accent); font-size: 10px; font-weight: 800; cursor: pointer; text-transform: uppercase; letter-spacing: 0.04em; }
        .notif-empty { text-align: center; padding: 48px 16px; }
        .notif-empty-icon { width: 52px; height: 52px; border-radius: 16px; background: var(--bg-main); border: 1px solid var(--border-color); display: flex; align-items: center; justify-content: center; margin: 0 auto 12px; }
        .notif-btn-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 16px; border-radius: 10px; border: none; background: linear-gradient(135deg, var(--brand-primary), var(--brand-secondary)); color: #fff; font-size: 11px; font-weight: 800; cursor: pointer; text-transform: uppercase; letter-spacing: 0.05em; }
        .notif-btn-ghost { padding: 10px 16px; border-radius: 10px; border: 1px solid var(--border-color); background: transparent; color: var(--text-secondary); font-size: 11px; font-weight: 700; cursor: pointer; }
        .notif-label { display: block; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-secondary); margin-bottom: 6px; }
        .notif-input { width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 9px; border: 1px solid var(--border-color); background: var(--bg-main); color: var(--text-primary); font-size: 13px; outline: none; }
        .notif-input:focus { border-color: var(--accent); }
        .notif-modal-backdrop { position: fixed; inset: 0; z-index: 1010; background: rgba(0,0,0,0.5); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; }
        .notif-modal { width: 100%; max-width: 400px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 16px; padding: 20px; box-shadow: 0 24px 60px rgba(0,0,0,0.2); }
        .reminder-row { display: flex; gap: 10px; padding: 10px 12px; border-radius: 11px; border: 1px solid var(--border-color); background: var(--bg-main); margin-bottom: 8px; }
        .reminder-row.overdue { border-color: rgba(239,68,68,0.35); background: rgba(239,68,68,0.04); }
      `}</style>
    </>
  );
};

function ReminderSection({ title, tone, children }: { title: string; tone?: 'danger' | 'default'; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <p className={`text-[10px] font-bold uppercase tracking-widest m-0 mb-2 ${tone === 'danger' ? 'text-red-500' : 'text-[var(--text-secondary)]'}`}>{title}</p>
      {children}
    </div>
  );
}

function ReminderRow({ reminder, overdue, onToggle, onEdit, onDelete, formatDue }: {
  reminder: Reminder; overdue?: boolean; onToggle: () => void; onEdit: () => void; onDelete: () => void; formatDue: (d: Date) => string;
}) {
  return (
    <div className={`reminder-row ${overdue ? 'overdue' : ''}`}>
      <button type="button" onClick={onToggle} className="w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 mt-0.5" style={{ borderColor: reminder.completed ? 'var(--accent)' : 'var(--border-color)', background: reminder.completed ? 'var(--accent)' : 'transparent' }}>
        {reminder.completed && <Check size={11} color="#fff" />}
      </button>
      <div className="flex-1 min-w-0">
        <p className={`text-[11px] font-bold m-0 ${reminder.completed ? 'line-through text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}`}>{reminder.title}</p>
        {reminder.description && <p className="text-[10px] text-[var(--text-secondary)] m-0 mt-0.5">{reminder.description}</p>}
        <div className="flex items-center gap-1 mt-1.5 text-[10px] font-bold text-[var(--text-secondary)]">
          <Clock size={10} /> {formatDue(reminder.dueDate)}
        </div>
      </div>
      <div className="flex gap-1 shrink-0">
        <button type="button" className="notif-icon-btn sm" onClick={onEdit}><Edit2 size={11} /></button>
        <button type="button" className="notif-icon-btn sm" onClick={onDelete}><Trash2 size={11} /></button>
      </div>
    </div>
  );
}

export default NotificationCenter;
