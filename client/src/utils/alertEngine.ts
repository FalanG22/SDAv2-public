export interface Notification {
  id: string;
  type: 'alert' | 'info' | 'warning' | 'success' | 'reminder';
  category: 'stock' | 'production' | 'sales' | 'purchase' | 'system' | 'reminder';
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  actionUrl?: string;
  actionLabel?: string;
  dueDate?: Date;
  priority: 'high' | 'medium' | 'low';
}

function keyFor(empresaId: number | string, suffix: string) {
  return `erp_${suffix}_${empresaId}`;
}

export function getDismissedIds(empresaId: number | string): Set<string> {
  try {
    const raw = localStorage.getItem(keyFor(empresaId, 'dismissed_alerts'));
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

export function dismissAlert(id: string, empresaId: number | string) {
  const set = getDismissedIds(empresaId);
  set.add(id);
  localStorage.setItem(keyFor(empresaId, 'dismissed_alerts'), JSON.stringify([...set]));
}

export function restoreDismissed(id: string, empresaId: number | string) {
  const set = getDismissedIds(empresaId);
  set.delete(id);
  localStorage.setItem(keyFor(empresaId, 'dismissed_alerts'), JSON.stringify([...set]));
}

export function clearAllDismissed(empresaId: number | string) {
  localStorage.removeItem(keyFor(empresaId, 'dismissed_alerts'));
}

export function loadStoredNotifications(empresaId: number | string): Notification[] {
  try {
    const raw = localStorage.getItem(keyFor(empresaId, 'notifications'));
    if (!raw) return [];
    return JSON.parse(raw).map((n: any) => ({
      ...n,
      timestamp: new Date(n.timestamp),
    }));
  } catch {
    return [];
  }
}

export function saveNotifications(notifications: Notification[], empresaId: number | string) {
  localStorage.setItem(keyFor(empresaId, 'notifications'), JSON.stringify(notifications));
}

/** Genera alertas operativas desde /dashboard/stats */
export function buildSystemAlerts(stats: any): Notification[] {
  if (!stats) return [];
  const now = new Date();
  const alerts: Notification[] = [];

  const push = (n: Omit<Notification, 'timestamp' | 'read'> & { timestamp?: Date }) => {
    alerts.push({
      ...n,
      timestamp: n.timestamp || now,
      read: false,
    });
  };

  const lowCount = stats.lowStock?.length || 0;
  if (lowCount > 0) {
    const names = stats.lowStock.slice(0, 2).map((s: any) => s.name).join(', ');
    push({
      id: 'stock-critical',
      type: lowCount > 5 ? 'alert' : 'warning',
      category: 'stock',
      title: `${lowCount} referencias con stock crítico`,
      message: `${names}${lowCount > 2 ? ' y más' : ''} requieren reposición.`,
      priority: lowCount > 5 ? 'high' : 'medium',
      actionUrl: '/stock-analysis',
      actionLabel: 'Análisis de stock',
    });
  }

  (stats.crmAlerts || []).forEach((t: any) => {
    push({
      id: `crm-${t.id}`,
      type: t.priority === 'High' ? 'alert' : 'warning',
      category: 'sales',
      title: t.subject || 'Seguimiento CRM',
      message: `${t.customer_name || 'Cliente'} · vence pronto`,
      priority: t.priority === 'High' ? 'high' : 'medium',
      actionUrl: '/customers',
      actionLabel: 'Ver clientes',
    });
  });

  const picked = Number(stats.ordersPipeline?.picked_count || 0);
  if (picked > 0) {
    push({
      id: 'orders-picked-pending',
      type: 'info',
      category: 'sales',
      title: `${picked} pedido(s) preparados sin facturar`,
      message: 'Mercadería pickeada pendiente de comprobante fiscal.',
      priority: 'high',
      actionUrl: '/pedidos',
      actionLabel: 'Pedidos de venta',
    });
  }

  const openOrders = Number(stats.ordersPipeline?.open_count || 0);
  if (openOrders > 0) {
    push({
      id: 'orders-open-reserved',
      type: 'info',
      category: 'sales',
      title: `${openOrders} pedidos con stock reservado`,
      message: `Valor comprometido: $${Number(stats.ordersPipeline?.open_value || 0).toLocaleString('es-AR')}`,
      priority: 'medium',
      actionUrl: '/pedidos',
      actionLabel: 'Gestionar pedidos',
    });
  }

  const routes = Number(stats.logistics?.routes_draft || 0);
  if (routes > 0) {
    push({
      id: 'logistics-routes-draft',
      type: 'info',
      category: 'purchase',
      title: `${routes} hoja(s) de ruta en preparación`,
      message: `${stats.logistics?.orders_in_routes || 0} pedidos asignados al TMS.`,
      priority: 'medium',
      actionUrl: '/tms',
      actionLabel: 'Abrir TMS',
    });
  }

  if (!stats.cashSession) {
    push({
      id: 'cash-session-closed',
      type: 'warning',
      category: 'system',
      title: 'Sin turno de caja abierto',
      message: 'Las ventas POS requieren apertura de caja diaria.',
      priority: 'medium',
      actionUrl: '/pos',
      actionLabel: 'Ir al POS',
    });
  }

  const pendingPurchases = Number(stats.pendingPurchases || 0);
  if (pendingPurchases > 0) {
    push({
      id: 'purchase-orders-pending',
      type: 'warning',
      category: 'purchase',
      title: `${pendingPurchases} órdenes de compra pendientes`,
      message: 'Recepciones o confirmaciones pendientes en compras.',
      priority: 'medium',
      actionUrl: '/purchase-orders',
      actionLabel: 'Ver compras',
    });
  }

  const delta = Number(stats.salesDeltaPct ?? 0);
  if (delta <= -15 && Number(stats.today?.total || 0) >= 0) {
    push({
      id: 'sales-trend-down',
      type: 'warning',
      category: 'sales',
      title: `Ventas ${Math.abs(delta)}% por debajo de ayer`,
      message: `Hoy: $${Number(stats.today?.total || 0).toLocaleString('es-AR')} vs ayer $${Number(stats.yesterday?.total || 0).toLocaleString('es-AR')}`,
      priority: 'medium',
      actionUrl: '/advanced-reports',
      actionLabel: 'Ver informes',
    });
  }

  const health = Number(stats.healthScore ?? 100);
  if (health < 55) {
    push({
      id: 'health-score-low',
      type: 'alert',
      category: 'system',
      title: `Salud operativa en ${health}/100`,
      message: 'Revisá stock, CRM y flujo de caja en el panel.',
      priority: 'high',
      actionUrl: '/',
      actionLabel: 'Ir al dashboard',
    });
  }

  return alerts;
}

export function mergeAlerts(systemAlerts: Notification[], stored: Notification[], empresaId: number | string): Notification[] {
  const dismissed = getDismissedIds(empresaId);
  const map = new Map<string, Notification>();

  // 1. Keep reminders from stored (they are user-generated, cross-sync safe)
  for (const n of stored) {
    if (n.category === 'reminder' || n.id.startsWith('reminder-')) {
      map.set(n.id, n);
    }
  }

  // 2. Fresh system alerts overwrite everything, except dismissed ones
  for (const n of systemAlerts) {
    if (dismissed.has(n.id)) continue;
    const prev = stored.find((s) => s.id === n.id);
    map.set(n.id, prev ? { ...n, read: prev.read, timestamp: prev.timestamp } : n);
  }

  // NOTE: intentionally NOT carrying over stale stored notifications.
  // All non-reminder alerts come from the API, scoped by empresa_id.
  // Old stored alerts from a different empresa must not leak across sessions.

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export function countUnread(notifications: Notification[]): number {
  return notifications.filter((n) => !n.read).length;
}

/** Sincroniza alertas del ERP con localStorage, scoped por empresaId */
export async function syncAlertsFromApi(apiGet: (url: string) => Promise<{ data: any }>) {
  const res = await apiGet('/dashboard/stats');
  const empresaId: number = res.data.empresaId || 0;
  const system = buildSystemAlerts(res.data);
  const stored = loadStoredNotifications(empresaId);
  const merged = mergeAlerts(system, stored, empresaId);
  saveNotifications(merged, empresaId);
  return { notifications: merged, stats: res.data, unread: countUnread(merged), empresaId };
}
