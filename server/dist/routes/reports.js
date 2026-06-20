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
// KPI Summary (Total Sales, Count, Avg Ticket)
router.get('/kpis', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                COALESCE(SUM(Total), 0) as total_revenue,
                COUNT(*) as sales_count,
                COALESCE(AVG(Total), 0) as avg_ticket
            FROM Sales
            WHERE empresa_id = $1 
              AND Date >= $2 AND Date <= $3
              AND Status = 'Completed'
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows[0]);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch KPIs' });
    }
}));
// Sales per Day (for Chart)
router.get('/sales-daily', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                DATE_TRUNC('day', Date) as date,
                SUM(Total) as revenue,
                COUNT(*) as count
            FROM Sales
            WHERE empresa_id = $1 
              AND Date >= $2 AND Date <= $3
              AND Status = 'Completed'
            GROUP BY 1
            ORDER BY 1 ASC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch daily sales' });
    }
}));
// Top Products
router.get('/top-products', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to, limit = 5 } = req.query;
    try {
        const sql = `
            SELECT 
                a.Name as name,
                SUM(si.Quantity) as total_sold,
                SUM(si.LineTotal) as total_revenue
            FROM SaleItems si
            JOIN Variants v ON si.VariantID = v.ID
            JOIN Articles a ON v.ArticleID = a.ID
            JOIN Sales s ON si.SaleID = s.ID
            WHERE si.empresa_id = $1 
              AND s.Date >= $2 AND s.Date <= $3
              AND s.Status = 'Completed'
            GROUP BY a.Name
            ORDER BY total_sold DESC
            LIMIT $4
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01', limit]);
        res.json(result.rows);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch top products' });
    }
}));
// Sales by Payment Method
router.get('/payment-methods', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                Method as method,
                SUM(Amount) as total
            FROM Payments p
            JOIN Sales s ON p.SaleID = s.ID
            WHERE p.empresa_id = $1 
              AND s.Date >= $2 AND s.Date <= $3
              AND s.Status = 'Completed'
            GROUP BY Method
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch payment stats' });
    }
}));
// Stock Movements Log
router.get('/stock-movements', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to, type } = req.query;
    try {
        // Movements can come from InboundShipments (egress/ingress) or Sales (egress)
        // For now, let's join SaleItems and InboundShipmentItems as "Movements"
        const sql = `
            (
                SELECT 
                    s.Date as date,
                    'Venta' as type,
                    a.Name || ' (' || c.Name || ' ' || si.Code || ')' as article,
                    -i.Quantity as quantity,
                    s.DocNumber as reference
                FROM SaleItems i
                JOIN Sales s ON i.SaleID = s.ID
                JOIN Variants v ON i.VariantID = v.ID
                JOIN Articles a ON v.ArticleID = a.ID
                JOIN Colors c ON v.ColorID = c.ID
                JOIN Sizes si ON v.SizeID = si.ID
                WHERE i.empresa_id = $1 AND s.Status = 'Completed'
            )
            UNION ALL
            (
                SELECT 
                    sh.Date as date,
                    'Ingreso/Compra' as type,
                    a.Name || ' (' || c.Name || ' ' || si.Code || ')' as article,
                    ii.Quantity as quantity,
                    sh.DocNumber as reference
                FROM InboundShipmentItems ii
                JOIN InboundShipments sh ON ii.ShipmentID = sh.ID
                JOIN Variants v ON ii.VariantID = v.ID
                JOIN Articles a ON v.ArticleID = a.ID
                JOIN Colors c ON v.ColorID = c.ID
                JOIN Sizes si ON v.SizeID = si.ID
                WHERE ii.empresa_id = $1 AND sh.Status = 'Confirmed'
            )
            ORDER BY date DESC
            LIMIT 100
        `;
        const result = yield (0, db_1.query)(sql, [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch movements' });
    }
}));
// Sales by Salesperson
router.get('/by-salesperson', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                sp.Name as name,
                SUM(s.Total) as total,
                COUNT(s.ID) as count
            FROM Sales s
            JOIN Salespersons sp ON s.SalespersonID = sp.ID
            WHERE s.empresa_id = $1 
              AND s.Date >= $2 AND s.Date <= $3
              AND s.Status = 'Completed'
            GROUP BY sp.Name
            ORDER BY total DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch salesperson stats' });
    }
}));
// Sales by Point of Sale (PtoVta)
router.get('/by-ptovta', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                afip_ptovta as ptovta,
                SUM(Total) as total,
                COUNT(*) as count
            FROM Sales
            WHERE empresa_id = $1 
              AND Date >= $2 AND Date <= $3
              AND Status = 'Completed'
              AND afip_ptovta IS NOT NULL
            GROUP BY afip_ptovta
            ORDER BY ptovta ASC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch PtVta stats' });
    }
}));
// Detailed Sales Report (for Export)
router.get('/sales-detailed', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                s.ID, s.Date, s.DocNumber as "docNumber", s.DocType as "docType", s.Status,
                c.Name as customer_name,
                sp.Name as salesperson_name,
                s.Total as total, s.SubTotal as "subTotal",
                s.afip_ptovta as ptovta
            FROM Sales s
            LEFT JOIN Customers c ON s.CustomerID = c.ID
            LEFT JOIN Salespersons sp ON s.SalespersonID = sp.ID
            WHERE s.empresa_id = $1 
              AND s.Date >= $2 AND s.Date <= $3
            ORDER BY s.Date DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTSDetailedSales]:', e);
        res.status(500).json({ error: 'Failed to fetch detailed sales' });
    }
}));
// Detailed Sold Items (for Export)
router.get('/items-detailed', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { from, to } = req.query;
    try {
        const sql = `
            SELECT 
                s.Date, s.DocNumber as "docNumber",
                a.Name as article_name,
                co.Name as color_name,
                sz.Code as size_name,
                si.Quantity as quantity,
                si.UnitPrice as "unitPrice",
                si.LineTotal as "lineTotal",
                sp.Name as salesperson_name
            FROM SaleItems si
            JOIN Sales s ON si.SaleID = s.ID
            JOIN Variants v ON si.VariantID = v.ID
            JOIN Articles a ON v.ArticleID = a.ID
            JOIN Colors co ON v.ColorID = co.ID
            JOIN Sizes sz ON v.SizeID = sz.ID
            LEFT JOIN Salespersons sp ON s.SalespersonID = sp.ID
            WHERE si.empresa_id = $1 
              AND s.Date >= $2 AND s.Date <= $3
              AND s.Status = 'Completed'
            ORDER BY s.Date DESC
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, from || '1970-01-01', to || '2100-01-01']);
        res.json(result.rows);
    }
    catch (e) {
        console.error('[REPORTSDetailedItems]:', e);
        res.status(500).json({ error: 'Failed to fetch detailed items' });
    }
}));
exports.default = router;
