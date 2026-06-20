"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const saleOrderStockSql_1 = require("../utils/saleOrderStockSql");
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
router.get('/stats', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f;
    const empresaId = getEmpresaId(req);
    try {
        const [todaySales, yesterdaySales, weekSales, treasurySnapshot, topArticles, lowStock, stockByLine, crmAlerts, articlesInfo, customersInfo, dailySales, valuation, ordersPipeline, logisticsPending, cashSession, topCustomersWeek, pendingPurchasesRes,] = yield Promise.all([
            (0, db_1.query)(`
                SELECT COALESCE(SUM(Total), 0) as total, COUNT(*) as count,
                       COALESCE(AVG(Total), 0) as avg_ticket
                FROM Sales
                WHERE empresa_id = $1 AND Date >= CURRENT_DATE AND Status = 'Completed'
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT COALESCE(SUM(Total), 0) as total, COUNT(*) as count
                FROM Sales
                WHERE empresa_id = $1 AND Date >= CURRENT_DATE - 1 AND Date < CURRENT_DATE
                  AND Status = 'Completed'
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT COALESCE(SUM(Total), 0) as total, COUNT(*) as count
                FROM Sales
                WHERE empresa_id = $1 AND Date >= CURRENT_DATE - INTERVAL '6 days'
                  AND Status = 'Completed'
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT
                    (SELECT COALESCE(SUM(saldo_actual), 0) FROM cajas WHERE empresa_id = $1 AND is_active = true) as liquidez,
                    (SELECT COALESCE(SUM(monto), 0) FROM movimientos WHERE empresa_id = $1 AND tipo = 'EGRESO' AND created_at >= CURRENT_DATE) as egresos_hoy,
                    (SELECT COALESCE(SUM(monto), 0) FROM movimientos WHERE empresa_id = $1 AND tipo = 'INGRESO' AND created_at >= CURRENT_DATE) as ingresos_hoy
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT A.Name as name, SUM(SI.Quantity)::numeric as total_sold,
                       SUM(SI.LineTotal)::numeric as revenue
                FROM SaleItems SI
                JOIN Variants V ON SI.VariantID = V.ID
                JOIN Articles A ON V.ArticleID = A.ID
                JOIN Sales S ON SI.SaleID = S.ID
                WHERE SI.empresa_id = $1 AND S.Date >= CURRENT_DATE - INTERVAL '6 days'
                  AND S.Status = 'Completed'
                GROUP BY A.Name
                ORDER BY total_sold DESC
                LIMIT 6
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT A.Name as name, COALESCE(V.Barcode, A.SKU) as sku,
                       COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = V.ID AND empresa_id = $1), 0) as stockquantity,
                       5 as minstock
                FROM Variants V
                JOIN Articles A ON V.ArticleID = A.ID
                WHERE V.empresa_id = $1
                  AND COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = V.ID AND empresa_id = $1), 0) <= 5
                ORDER BY stockquantity ASC
                LIMIT 12
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT t.name, COALESCE(SUM(COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $1), 0)), 0) as total_stock
                FROM taxonomies t
                JOIN articles a ON a.lineaid = t.id AND a.empresa_id = $1
                JOIN variants v ON v.articleid = a.id AND v.empresa_id = $1
                WHERE t.type = 'Line' AND t.empresa_id = $1
                GROUP BY t.name
                ORDER BY total_stock DESC
                LIMIT 8
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT t.id, t.Title as subject, t.Priority as priority, t.Status as status,
                       c.name as customer_name, t.DueDate as due_date
                FROM CustomerTickets t
                JOIN Customers c ON t.CustomerID = c.id
                WHERE t.empresa_id = $1
                  AND t.Status NOT IN ('Completed', 'Cancelado', 'Cancelled')
                  AND (t.DueDate IS NULL OR t.DueDate <= CURRENT_DATE + INTERVAL '2 days')
                ORDER BY CASE t.Priority WHEN 'High' THEN 0 WHEN 'Medium' THEN 1 ELSE 2 END,
                         t.DueDate ASC NULLS LAST
                LIMIT 8
            `, [empresaId]),
            (0, db_1.query)(`SELECT COUNT(*)::int as count FROM Articles WHERE empresa_id = $1`, [empresaId]),
            (0, db_1.query)(`SELECT COUNT(*)::int as count FROM Customers WHERE empresa_id = $1`, [empresaId]),
            (0, db_1.query)(`
                SELECT to_char(DATE_TRUNC('day', Date), 'DD/MM') as date,
                       COALESCE(SUM(Total), 0)::numeric as total,
                       COUNT(*)::int as count
                FROM Sales
                WHERE empresa_id = $1 AND Date >= CURRENT_DATE - INTERVAL '6 days'
                  AND Status = 'Completed'
                GROUP BY DATE_TRUNC('day', Date)
                ORDER BY DATE_TRUNC('day', Date) ASC
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT w.type as warehouse_type,
                       COALESCE(SUM(sbw.quantity * COALESCE(v.costo_reposicion, v.production_cost, i.cost, 0)), 0)::numeric as total_value
                FROM stock_by_warehouse sbw
                JOIN warehouses w ON sbw.warehouse_id = w.id
                LEFT JOIN variants v ON sbw.variant_id = v.id
                LEFT JOIN inputs i ON sbw.input_id = i.id
                WHERE sbw.empresa_id = $1
                GROUP BY w.type
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT
                    COUNT(*) FILTER (WHERE status IN ${saleOrderStockSql_1.OPEN_SALE_ORDER_STATUSES_SQL})::int as open_count,
                    COALESCE(SUM(total) FILTER (WHERE status IN ${saleOrderStockSql_1.OPEN_SALE_ORDER_STATUSES_SQL}), 0)::numeric as open_value,
                    COUNT(*) FILTER (WHERE status = 'confirmed')::int as confirmed_count,
                    COUNT(*) FILTER (WHERE status = 'picked')::int as picked_count,
                    COUNT(*) FILTER (WHERE status = 'invoiced' AND created_at >= CURRENT_DATE - INTERVAL '7 days')::int as invoiced_week
                FROM sale_orders
                WHERE empresa_id = $1 AND status != 'cancelled'
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT COUNT(DISTINCT lr.id)::int as routes_draft,
                       COUNT(DISTINCT lri.sale_order_id)::int as orders_in_routes
                FROM logistics_routes lr
                LEFT JOIN logistics_route_items lri ON lri.route_id = lr.id
                WHERE lr.empresa_id = $1 AND lr.status IN ('draft', 'optimized')
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT dc.id, dc.openedat, u.realname as operator_name,
                       COALESCE(dc.openingbalance, 0)::numeric as opening_balance
                FROM dailycash dc
                LEFT JOIN users u ON u.id = dc.userid
                WHERE dc.empresa_id = $1 AND dc.closedat IS NULL
                ORDER BY dc.id DESC
                LIMIT 1
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT c.name, COUNT(s.id)::int as orders, COALESCE(SUM(s.Total), 0)::numeric as revenue
                FROM Sales s
                JOIN Customers c ON s.CustomerID = c.id
                WHERE s.empresa_id = $1 AND s.Date >= CURRENT_DATE - INTERVAL '6 days'
                  AND s.Status = 'Completed'
                GROUP BY c.name
                ORDER BY revenue DESC
                LIMIT 5
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT COUNT(*)::int as count
                FROM purchase_orders po
                WHERE po.empresa_id = $1
                  AND LOWER(po.status) IN ('pending', 'partiallyreceived', 'pendiente', 'parcial', 'approved')
            `, [empresaId]),
        ]);
        const today = todaySales.rows[0];
        const yesterday = yesterdaySales.rows[0];
        const todayTotal = Number((today === null || today === void 0 ? void 0 : today.total) || 0);
        const yesterdayTotal = Number((yesterday === null || yesterday === void 0 ? void 0 : yesterday.total) || 0);
        const salesDeltaPct = yesterdayTotal > 0
            ? Math.round(((todayTotal - yesterdayTotal) / yesterdayTotal) * 1000) / 10
            : todayTotal > 0
                ? 100
                : 0;
        const weekTotal = Number(((_a = weekSales.rows[0]) === null || _a === void 0 ? void 0 : _a.total) || 0);
        const weekCount = Number(((_b = weekSales.rows[0]) === null || _b === void 0 ? void 0 : _b.count) || 0);
        const capitalTotal = valuation.rows.reduce((s, r) => s + Number(r.total_value || 0), 0);
        const lowStockCount = lowStock.rows.length;
        const crmCount = crmAlerts.rows.length;
        let healthScore = 50;
        if (Number(((_c = treasurySnapshot.rows[0]) === null || _c === void 0 ? void 0 : _c.liquidez) || 0) > 0)
            healthScore += 15;
        if (salesDeltaPct >= 0)
            healthScore += 15;
        if (lowStockCount <= 3)
            healthScore += 10;
        else if (lowStockCount <= 8)
            healthScore += 5;
        if (crmCount <= 2)
            healthScore += 10;
        healthScore = Math.min(100, healthScore);
        res.json({
            empresaId,
            today: Object.assign(Object.assign({}, today), { total: todayTotal, count: Number((today === null || today === void 0 ? void 0 : today.count) || 0), avg_ticket: Number((today === null || today === void 0 ? void 0 : today.avg_ticket) || 0) }),
            yesterday: { total: yesterdayTotal, count: Number((yesterday === null || yesterday === void 0 ? void 0 : yesterday.count) || 0) },
            week: { total: weekTotal, count: weekCount, avg_ticket: weekCount > 0 ? weekTotal / weekCount : 0 },
            salesDeltaPct,
            treasury: treasurySnapshot.rows[0],
            topArticles: topArticles.rows,
            lowStock: lowStock.rows,
            stockByLine: stockByLine.rows,
            crmAlerts: crmAlerts.rows,
            articlesCount: ((_d = articlesInfo.rows[0]) === null || _d === void 0 ? void 0 : _d.count) || 0,
            customersCount: ((_e = customersInfo.rows[0]) === null || _e === void 0 ? void 0 : _e.count) || 0,
            dailySales: dailySales.rows,
            valuation: valuation.rows,
            capitalTotal,
            ordersPipeline: ordersPipeline.rows[0],
            logistics: logisticsPending.rows[0],
            cashSession: cashSession.rows[0] || null,
            topCustomersWeek: topCustomersWeek.rows,
            healthScore,
            pendingPurchases: ((_f = pendingPurchasesRes.rows[0]) === null || _f === void 0 ? void 0 : _f.count) || 0,
            generatedAt: new Date().toISOString(),
        });
    }
    catch (err) {
        console.error('[DASHBOARD STATS]', err);
        res.status(500).json({ error: 'Error al obtener estadísticas' });
    }
}));
exports.default = router;
