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
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
// ============================================================
// 1. VENTAS POR ARTÍCULO
// ============================================================
router.get('/sales-by-article', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to, brandId, familyId } = req.query;
    try {
        let where = `WHERE si.empresa_id = $1 AND s.Date >= $2 AND s.Date <= $3 AND s.Status = 'Completed'`;
        const params = [empresaId, from || '1970-01-01', to || '2100-01-01'];
        let paramIdx = 4;
        if (brandId) {
            where += ` AND a.brandid = $${paramIdx}`;
            params.push(brandId);
            paramIdx++;
        }
        if (familyId) {
            where += ` AND a.familyid = $${paramIdx}`;
            params.push(familyId);
            paramIdx++;
        }
        const sql = `
            SELECT 
                a.id as article_id,
                a.sku,
                a.name as article_name,
                a.type as article_type,
                t_brand.name as brand_name,
                t_family.name as family_name,
                SUM(si.quantity) as total_qty,
                COUNT(DISTINCT s.id) as sale_count,
                SUM(si.linetotal) as total_revenue,
                AVG(si.unitprice) as avg_price,
                MIN(si.unitprice) as min_price,
                MAX(si.unitprice) as max_price
            FROM saleitems si
            JOIN sales s ON si.saleid = s.id
            JOIN variants v ON si.variantid = v.id
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN taxonomies t_brand ON a.brandid = t_brand.id
            LEFT JOIN taxonomies t_family ON a.familyid = t_family.id
            ${where}
            GROUP BY a.id, a.sku, a.name, a.type, t_brand.name, t_family.name
            ORDER BY total_revenue DESC
        `;
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] sales-by-article:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 2. VENTAS POR DÍA / SEMANA / MES
// ============================================================
router.get('/sales-by-period', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to, groupBy = 'day' } = req.query;
    try {
        let dateExpr;
        switch (groupBy) {
            case 'month':
                dateExpr = "TO_CHAR(s.date, 'YYYY-MM')";
                break;
            case 'week':
                dateExpr = "TO_CHAR(s.date, 'IYYY-IW')";
                break;
            case 'hour':
                dateExpr = "TO_CHAR(s.date, 'YYYY-MM-DD HH24')";
                break;
            default:
                dateExpr = "TO_CHAR(s.date, 'YYYY-MM-DD')";
        }
        const sql = `
            SELECT 
                ${dateExpr} as period,
                COUNT(DISTINCT s.id) as sale_count,
                COUNT(si.id) as item_count,
                SUM(si.quantity) as total_qty,
                SUM(s.total) as total_revenue,
                AVG(s.total) as avg_ticket,
                MIN(s.total) as min_sale,
                MAX(s.total) as max_sale
            FROM sales s
            JOIN saleitems si ON si.saleid = s.id
            WHERE s.empresa_id = $1 
              AND s.date >= $2 AND s.date <= $3
              AND s.status = 'Completed'
            GROUP BY 1
            ORDER BY 1 ASC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] sales-by-period:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 3. VENTAS POR CLIENTE (FRECUENCIA)
// ============================================================
router.get('/sales-by-customer', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to, minPurchases = 0 } = req.query;
    try {
        const sql = `
            SELECT 
                c.id as customer_id,
                c.taxid,
                c.name as customer_name,
                c.email,
                c.phone,
                c.address,
                c.accountbalance,
                COUNT(DISTINCT s.id) as purchase_count,
                SUM(s.total) as total_spent,
                AVG(s.total) as avg_ticket,
                MIN(s.date) as first_purchase,
                MAX(s.date) as last_purchase,
                CURRENT_DATE - MAX(s.date)::date as days_since_last_purchase
            FROM sales s
            JOIN customers c ON s.customerid = c.id
            WHERE s.empresa_id = $1 
              AND s.date >= $2 AND s.date <= $3
              AND s.status = 'Completed'
            GROUP BY c.id, c.taxid, c.name, c.email, c.phone, c.address, c.accountbalance
            HAVING COUNT(DISTINCT s.id) >= $4
            ORDER BY total_spent DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01', minPurchases]);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] sales-by-customer:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 4. VENTAS POR VENDEDOR
// ============================================================
router.get('/sales-by-salesperson', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                sp.id as salesperson_id,
                sp.name,
                sp.commissionrate,
                COUNT(DISTINCT s.id) as sale_count,
                SUM(s.total) as total_revenue,
                AVG(s.total) as avg_ticket,
                SUM(s.total) * COALESCE(sp.commissionrate, 0) / 100 as total_commission
            FROM sales s
            JOIN salespersons sp ON s.salespersonid = sp.id
            WHERE s.empresa_id = $1 
              AND s.date >= $2 AND s.date <= $3
              AND s.status = 'Completed'
            GROUP BY sp.id, sp.name, sp.commissionrate
            ORDER BY total_revenue DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] sales-by-salesperson:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 5. VENTAS POR MÉTODO DE PAGO
// ============================================================
router.get('/sales-by-payment', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                p.method,
                COUNT(DISTINCT p.saleid) as transaction_count,
                SUM(p.amount) as total_amount,
                AVG(p.amount) as avg_amount,
                ROUND(SUM(p.amount) * 100.0 / NULLIF(SUM(SUM(p.amount)) OVER (), 0), 2) as percentage
            FROM payments p
            JOIN sales s ON p.saleid = s.id
            WHERE s.empresa_id = $1 
              AND s.date >= $2 AND s.date <= $3
              AND s.status = 'Completed'
            GROUP BY p.method
            ORDER BY total_amount DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] sales-by-payment:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 6. VENTAS POR DEPÓSITO
// ============================================================
router.get('/sales-by-warehouse', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                w.id as warehouse_id,
                w.name as warehouse_name,
                w.type as warehouse_type,
                COUNT(DISTINCT s.id) as sale_count,
                SUM(si.quantity) as total_qty,
                SUM(si.linetotal) as total_revenue
            FROM sales s
            JOIN saleitems si ON si.saleid = s.id
            JOIN stock_by_warehouse sbw ON sbw.variant_id = si.variantid
            JOIN warehouses w ON sbw.warehouse_id = w.id
            WHERE s.empresa_id = $1 
              AND s.date >= $2 AND s.date <= $3
              AND s.status = 'Completed'
              AND w.empresa_id = $1
            GROUP BY w.id, w.name, w.type
            ORDER BY total_revenue DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] sales-by-warehouse:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 7. COMPRAS POR PROVEEDOR
// ============================================================
router.get('/purchases-by-provider', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                p.id as provider_id,
                p.taxid,
                p.name as provider_name,
                p.legalname,
                COUNT(DISTINCT pu.id) as purchase_count,
                SUM(pu.netovalue) as total_net,
                SUM(pu.ivavalue) as total_iva,
                SUM(pu.total) as total_amount,
                MIN(pu.docdate) as first_purchase,
                MAX(pu.docdate) as last_purchase
            FROM purchases pu
            JOIN providers p ON pu.providerid = p.id
            WHERE pu.empresa_id = $1 
              AND pu.docdate >= $2 AND pu.docdate <= $3
            GROUP BY p.id, p.taxid, p.name, p.legalname
            ORDER BY total_amount DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] purchases-by-provider:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 8. STOCK ACTUAL POR DEPÓSITO
// ============================================================
router.get('/stock-by-warehouse-report', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { warehouseId, articleType } = req.query;
    try {
        let where = `WHERE sbw.empresa_id = $1 AND sbw.quantity > 0`;
        const params = [empresaId];
        let paramIdx = 2;
        if (warehouseId) {
            where += ` AND w.id = $${paramIdx}`;
            params.push(warehouseId);
            paramIdx++;
        }
        if (articleType) {
            where += ` AND a.type = $${paramIdx}`;
            params.push(articleType);
            paramIdx++;
        }
        const sql = `
            SELECT 
                w.id as warehouse_id,
                w.name as warehouse_name,
                w.type as warehouse_type,
                a.id as article_id,
                a.sku,
                a.name as article_name,
                a.type as article_type,
                v.id as variant_id,
                v.barcode,
                c.name as color_name,
                c.code as color_code,
                s.code as size_code,
                sbw.quantity as stock_qty,
                sbw.reserved as reserved_qty,
                sbw.quantity - sbw.reserved as available_qty
            FROM stock_by_warehouse sbw
            JOIN warehouses w ON sbw.warehouse_id = w.id
            JOIN variants v ON sbw.variant_id = v.id
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes s ON v.sizeid = s.id
            ${where}
            ORDER BY w.name, a.sku, c.code, s.code
        `;
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTS] stock-by-warehouse-report:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 9. CUENTA CORRIENTE CLIENTES
// ============================================================
router.get('/customer-account-balance', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { customerId, showZero = false } = req.query;
    try {
        let where = `WHERE cc.empresa_id = $1 AND cc.entidad_tipo = 'CLIENTE'`;
        const params = [empresaId];
        let paramIdx = 2;
        if (customerId) {
            where += ` AND cc.entidad_id = $${paramIdx}`;
            params.push(customerId);
            paramIdx++;
        }
        const sql = `
            SELECT 
                c.id as customer_id,
                c.taxid,
                c.name as customer_name,
                c.email,
                c.phone,
                cc.tipo,
                cc.monto,
                cc.concepto,
                cc.sale_id,
                cc.created_at,
                s.docnumber as sale_docnumber,
                s.total as sale_total
            FROM cuentas_corrientes cc
            JOIN customers c ON cc.entidad_id = c.id
            LEFT JOIN sales s ON cc.sale_id = s.id
            ${where}
            ORDER BY c.name, cc.created_at DESC
        `;
        const result = yield (0, db_1.query)(sql, params);
        // Aggregate by customer
        const byCustomer = {};
        for (const row of result.rows) {
            const cid = row.customer_id;
            if (!byCustomer[cid]) {
                byCustomer[cid] = {
                    customer_id: cid,
                    taxid: row.taxid,
                    customer_name: row.customer_name,
                    email: row.email,
                    phone: row.phone,
                    total_cargos: 0,
                    total_abonos: 0,
                    balance: 0,
                    movements: []
                };
            }
            if (row.tipo === 'CARGO') {
                byCustomer[cid].total_cargos += Number(row.monto);
            }
            else {
                byCustomer[cid].total_abonos += Number(row.monto);
            }
            byCustomer[cid].balance = byCustomer[cid].total_cargos - byCustomer[cid].total_abonos;
            byCustomer[cid].movements.push({
                tipo: row.tipo,
                monto: row.monto,
                concepto: row.concepto,
                sale_docnumber: row.sale_docnumber,
                created_at: row.created_at
            });
        }
        let values = Object.values(byCustomer);
        if (showZero === 'false') {
            values = values.filter((v) => v.balance !== 0);
        }
        values.sort((a, b) => b.balance - a.balance);
        res.json(values);
    }
    catch (e) {
        console.error('[REPORTS] customer-account-balance:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 10. RESUMEN EJECUTIVO (KPIs completos)
// ============================================================
router.get('/executive-summary', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const params = [empresaId, from || '1970-01-01', to || '2100-01-01'];
        const [salesKPI, purchaseKPI, customerKPI, stockKPI, paymentKPI] = yield Promise.all([
            (0, db_1.query)(`
                SELECT 
                    COUNT(*) as total_sales,
                    COALESCE(SUM(total), 0) as total_revenue,
                    COALESCE(AVG(total), 0) as avg_ticket,
                    COUNT(DISTINCT customerid) as unique_customers
                FROM sales
                WHERE empresa_id = $1 AND date >= $2 AND date <= $3 AND status = 'Completed'
            `, params),
            (0, db_1.query)(`
                SELECT 
                    COUNT(*) as total_purchases,
                    COALESCE(SUM(total), 0) as total_spent,
                    COALESCE(SUM(ivavalue), 0) as total_iva
                FROM purchases
                WHERE empresa_id = $1 AND docdate >= $2 AND docdate <= $3
            `, params),
            (0, db_1.query)(`
                SELECT COUNT(*) as total_customers,
                       COUNT(CASE WHEN accountbalance > 0 THEN 1 END) as customers_with_debt,
                       COALESCE(SUM(CASE WHEN accountbalance > 0 THEN accountbalance ELSE 0 END), 0) as total_debt
                FROM customers WHERE empresa_id = $1
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT 
                    COUNT(DISTINCT variant_id) as variants_with_stock,
                    COALESCE(SUM(quantity), 0) as total_units
                FROM stock_by_warehouse
                WHERE empresa_id = $1 AND quantity > 0
            `, [empresaId]),
            (0, db_1.query)(`
                SELECT method, SUM(amount) as total
                FROM payments p
                JOIN sales s ON p.saleid = s.id
                WHERE s.empresa_id = $1 AND s.date >= $2 AND s.date <= $3 AND s.status = 'Completed'
                GROUP BY method ORDER BY total DESC
            `, params)
        ]);
        res.json({
            sales: salesKPI.rows[0],
            purchases: purchaseKPI.rows[0],
            customers: customerKPI.rows[0],
            stock: stockKPI.rows[0],
            paymentMethods: paymentKPI.rows
        });
    }
    catch (e) {
        console.error('[REPORTS] executive-summary:', e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// 11. FILTERS: Get available brands, families, warehouses, etc.
// ============================================================
router.get('/filters', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const [brands, families, warehouses, salespersons, customers] = yield Promise.all([
            (0, db_1.query)(`SELECT id, name FROM taxonomies WHERE type = 'Marca' AND empresa_id = $1 ORDER BY name`, [empresaId]),
            (0, db_1.query)(`SELECT id, name FROM taxonomies WHERE type = 'Familia' AND empresa_id = $1 ORDER BY name`, [empresaId]),
            (0, db_1.query)(`SELECT id, name, type FROM warehouses WHERE empresa_id = $1 ORDER BY name`, [empresaId]),
            (0, db_1.query)(`SELECT id, name FROM salespersons WHERE empresa_id = $1 ORDER BY name`, [empresaId]),
            (0, db_1.query)(`SELECT id, taxid, name FROM customers WHERE empresa_id = $1 ORDER BY name LIMIT 500`, [empresaId])
        ]);
        res.json({
            brands: brands.rows,
            families: families.rows,
            warehouses: warehouses.rows,
            salespersons: salespersons.rows,
            customers: customers.rows
        });
    }
    catch (e) {
        console.error('[REPORTS] filters:', e);
        res.status(500).json({ error: e.message });
    }
}));
exports.default = router;
