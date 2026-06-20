"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const fs_1 = __importDefault(require("fs"));
// POLYFILL FOR ARCASDK BUG: fs.promises.constants is undefined in Node.js
if (!fs_1.default.promises.constants) {
    fs_1.default.promises.constants = fs_1.default.constants;
}
const db_1 = require("./db");
const seed_1 = require("./seed");
// Global error handlers for debugging
process.on('unhandledRejection', (reason, promise) => {
    console.error('=== UNHANDLED REJECTION ===');
    console.error('Reason:', reason);
});
process.on('uncaughtException', (err) => {
    console.error('=== UNCAUGHT EXCEPTION ===');
    console.error('Error:', err.stack);
});
// Routes
const permissionMiddleware_1 = require("./middleware/permissionMiddleware");
const articles_1 = __importDefault(require("./routes/articles"));
const sales_1 = __importDefault(require("./routes/sales"));
const customers_1 = __importDefault(require("./routes/customers"));
const auth_1 = __importStar(require("./routes/auth"));
const users_1 = __importDefault(require("./routes/users"));
const providers_1 = __importDefault(require("./routes/providers"));
const dashboard_1 = __importDefault(require("./routes/dashboard"));
const shipments_1 = __importDefault(require("./routes/shipments"));
const afip_1 = __importDefault(require("./routes/afip"));
const movimientos_1 = __importDefault(require("./routes/movimientos"));
const dailycash_1 = __importDefault(require("./routes/dailycash"));
const empresas_1 = __importDefault(require("./routes/empresas"));
const prices_1 = __importDefault(require("./routes/prices"));
const advancedReports_1 = __importDefault(require("./routes/advancedReports"));
const salespersons_1 = __importDefault(require("./routes/salespersons"));
const pointOfSale_1 = __importDefault(require("./routes/pointOfSale"));
const roles_1 = __importDefault(require("./routes/roles"));
const mp_1 = __importDefault(require("./routes/mp"));
const settings_1 = __importDefault(require("./routes/settings"));
const crm_1 = __importDefault(require("./routes/crm"));
const purchases_1 = __importDefault(require("./routes/purchases"));
const quotes_1 = __importDefault(require("./routes/quotes"));
const approvals_1 = __importDefault(require("./routes/approvals"));
const production_1 = __importDefault(require("./routes/production"));
const public_1 = __importDefault(require("./routes/public"));
const warehouses_1 = __importDefault(require("./routes/warehouses"));
const salesOrders_1 = __importDefault(require("./routes/salesOrders"));
const inventory_1 = __importDefault(require("./routes/inventory"));
const stockQuery_1 = __importDefault(require("./routes/stockQuery"));
const import_1 = __importDefault(require("./routes/import"));
const cobranzas_1 = __importDefault(require("./routes/cobranzas"));
const pagos_1 = __importDefault(require("./routes/pagos"));
const ecommerce_settings_1 = __importDefault(require("./routes/ecommerce_settings"));
const public_ecommerce_1 = __importDefault(require("./routes/public_ecommerce"));
const billing_1 = __importDefault(require("./routes/billing"));
const saas_1 = __importDefault(require("./routes/saas"));
const socialCommerceV2_1 = __importDefault(require("./routes/socialCommerceV2"));
const logistics_1 = __importDefault(require("./routes/logistics"));
const driver_1 = __importDefault(require("./routes/driver"));
const inventoryCount_1 = __importDefault(require("./routes/inventoryCount"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3001;
// Enhanced verifyToken with empresa_id
const authMiddleware = (req, res, next) => {
    (0, auth_1.verifyToken)(req, res, () => {
        const headerEmpresaId = req.headers['x-empresa-id'] ? parseInt(req.headers['x-empresa-id']) : null;
        // Solo un SUPERADMIN puede sobrescribir el empresa_id de su token
        if (headerEmpresaId && req.user.role === 'SUPERADMIN') {
            req.empresaId = headerEmpresaId;
        }
        else {
            req.empresaId = req.user.empresa_id;
        }
        next();
    });
};
// DEBUG LOGGER (Moved to top)
app.use((req, res, next) => {
    try {
        const logMsg = `[${new Date().toISOString()}] ${req.method} ${req.url}\n`;
        fs_1.default.appendFileSync('server_debug.log', logMsg);
    }
    catch (e) { /* ignore */ }
    next();
});
app.use((0, cors_1.default)({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-empresa-id']
}));
app.use(express_1.default.json({ limit: '10mb' }));
// Public Auth Route
app.use('/api/auth', auth_1.default);
// Protected Modules with empresa filtering and permission checking
app.use('/api/purchases', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['p1_orders', 'p2_receipts', 'p3_invoices', 'inventory']), purchases_1.default);
app.use('/api/articles', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['inventory', 'pos', 'sales', 'sales_x', 'production', 'p2_receipts', 'p1_orders', 'p0_quotes', 'stock_movements', 'import_x']), articles_1.default);
app.use('/api/sales', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['pos', 'sales_x', 'sales', 'import_x']), sales_1.default);
app.use('/api/customers', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['customers', 'pos', 'sales', 'sales_x']), customers_1.default);
app.use('/api/users', authMiddleware, (0, permissionMiddleware_1.checkPermission)('users'), users_1.default);
app.use('/api/providers', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['providers', 'production', 'p1_orders', 'p2_receipts', 'p3_invoices', 'cashflow', 'inventory']), providers_1.default);
app.use('/api/dashboard', authMiddleware, dashboard_1.default); // Dashboard always accessible if logged in
app.use('/api/shipments', authMiddleware, (0, permissionMiddleware_1.checkPermission)('stock_movements'), shipments_1.default);
app.use('/api/afip', authMiddleware, (0, permissionMiddleware_1.checkPermission)('afip'), afip_1.default);
app.use('/api/movimientos', authMiddleware, movimientos_1.default);
app.use('/api/dailycash', authMiddleware, dailycash_1.default);
app.use('/api/empresas', authMiddleware, (0, permissionMiddleware_1.checkPermission)('config'), empresas_1.default);
app.use('/api/settings', authMiddleware, (0, permissionMiddleware_1.checkPermission)('config'), settings_1.default);
app.use('/api/prices', authMiddleware, (0, permissionMiddleware_1.checkPermission)('stock'), prices_1.default);
app.use('/api/advanced-reports', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['reports', 'reports_own']), advancedReports_1.default);
app.use('/api/salespersons', authMiddleware, salespersons_1.default);
app.use('/api/ptovta', authMiddleware, (0, permissionMiddleware_1.checkPermission)('config'), pointOfSale_1.default);
app.use('/api/roles', authMiddleware, (0, permissionMiddleware_1.checkPermission)('users'), roles_1.default);
app.use('/api/crm', authMiddleware, (0, permissionMiddleware_1.checkPermission)('customers'), crm_1.default);
app.use('/api/quotes', authMiddleware, (0, permissionMiddleware_1.checkPermission)('p0_quotes'), quotes_1.default);
app.use('/api/approvals', authMiddleware, (0, permissionMiddleware_1.checkPermission)('approvals'), approvals_1.default);
app.use('/api/production', authMiddleware, (0, permissionMiddleware_1.checkPermission)('production'), production_1.default);
app.use('/api/mp', authMiddleware, mp_1.default);
app.use('/api/public', public_1.default);
app.use('/api/public/ecommerce', public_ecommerce_1.default);
app.use('/api/warehouses', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['inventory', 'production', 'p2_receipts', 'stock_movements', 'pos', 'sales', 'sales_x']), warehouses_1.default);
app.use('/api/sales-orders', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['pos', 'sales', 'sales_x']), salesOrders_1.default);
app.use('/api/inventory', authMiddleware, (0, permissionMiddleware_1.checkPermission)(['inventory', 'p2_receipts']), inventory_1.default);
app.use('/api/inventory-counts', authMiddleware, (0, permissionMiddleware_1.checkPermission)('inventory'), inventoryCount_1.default);
app.use('/api/stock-query', authMiddleware, (0, permissionMiddleware_1.checkPermission)('stock'), stockQuery_1.default);
app.use('/api/import', authMiddleware, (0, permissionMiddleware_1.checkPermission)('import_x'), import_1.default);
app.use('/api/cobranzas', authMiddleware, (0, permissionMiddleware_1.checkPermission)('cobranzas'), cobranzas_1.default);
app.use('/api/pagos', authMiddleware, (0, permissionMiddleware_1.checkPermission)('cashflow'), pagos_1.default);
app.use('/api/ecommerce-settings', authMiddleware, (0, permissionMiddleware_1.checkPermission)('ecommerce'), ecommerce_settings_1.default);
app.use('/api/billing', billing_1.default);
app.use('/api/saas', authMiddleware, saas_1.default);
app.use('/api/social', authMiddleware, socialCommerceV2_1.default);
app.use('/api/logistics', authMiddleware, logistics_1.default);
app.use('/api/driver', driver_1.default);
// Meta routes for Matrix Editor (Protected)
app.get('/api/meta/paletas', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
        const paletas = yield (0, db_1.query)('SELECT ID as id, Nombre as nombre FROM Paletas_Colores WHERE empresa_id = $1 ORDER BY ID', [empresaId]);
        const result = [];
        for (const p of paletas.rows) {
            const colors = yield (0, db_1.query)('SELECT ID as id, Name as name, HexValue as "hexValue", Code as code FROM Colors WHERE PaletaID = $1 AND empresa_id = $2 ORDER BY ID', [p.id, empresaId]);
            result.push({ id: p.id, nombre: p.nombre, colores: colors.rows });
        }
        res.json(result);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch paletas' });
    }
}));
app.get('/api/meta/curvas', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
        const curvas = yield (0, db_1.query)('SELECT ID as id, Nombre as nombre FROM Curvas_Talles WHERE empresa_id = $1 ORDER BY ID', [empresaId]);
        const result = [];
        for (const c of curvas.rows) {
            const sizes = yield (0, db_1.query)('SELECT ID as id, Code as code, SortOrder as "sortOrder" FROM Sizes WHERE GridID = $1 AND empresa_id = $2 ORDER BY SortOrder', [c.id, empresaId]);
            result.push({ id: c.id, nombre: c.nombre, talles: sizes.rows });
        }
        res.json(result);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch curvas' });
    }
}));
app.post('/api/meta/paletas', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { nombre } = req.body;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('INSERT INTO Paletas_Colores (Nombre, empresa_id) VALUES ($1, $2) RETURNING *', [nombre, empresaId]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        console.error('Error creating palette:', e);
        res.status(500).json({ error: 'Error creating palette', details: e.message });
    }
}));
app.put('/api/meta/paletas/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { nombre } = req.body;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('UPDATE Paletas_Colores SET Nombre = $1 WHERE ID = $2 AND empresa_id = $3', [nombre, id, empresaId]);
        res.json({ message: 'Palette updated' });
    }
    catch (e) {
        console.error('Error updating palette:', e);
        res.status(500).json({ error: 'Error updating palette', details: e.message });
    }
}));
app.post('/api/meta/paletas/:id/colors', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { hexValue, name, code } = req.body;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('INSERT INTO Colors (PaletaID, Name, HexValue, Code, empresa_id) VALUES ($1, $2, $3, $4, $5) RETURNING *', [id, name, hexValue, code, empresaId]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        console.error('Error adding color:', e);
        res.status(500).json({ error: 'Error adding color', details: e.message });
    }
}));
app.put('/api/meta/colors/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { hexValue, name, code } = req.body;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('UPDATE Colors SET Name = $1, HexValue = $2, Code = $3 WHERE ID = $4 AND empresa_id = $5', [name, hexValue, code, id, empresaId]);
        res.json({ message: 'Color updated' });
    }
    catch (e) {
        res.status(500).json({ error: 'Error updating color', details: e.message });
    }
}));
app.delete('/api/meta/colors/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('DELETE FROM Colors WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Color deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Error deleting color', details: e.message });
    }
}));
app.post('/api/meta/curvas', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { nombre } = req.body;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('INSERT INTO Curvas_Talles (Nombre, empresa_id) VALUES ($1, $2) RETURNING *', [nombre, empresaId]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        console.error('Error creating curve:', e);
        res.status(500).json({ error: 'Error creating curve', details: e.message });
    }
}));
app.put('/api/meta/curvas/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { nombre } = req.body;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('UPDATE Curvas_Talles SET Nombre = $1 WHERE ID = $2 AND empresa_id = $3', [nombre, id, empresaId]);
        res.json({ message: 'Curve updated' });
    }
    catch (e) {
        console.error('Error updating curve:', e);
        res.status(500).json({ error: 'Error updating curve', details: e.message });
    }
}));
app.post('/api/meta/curvas/:id/sizes', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { code, sortOrder } = req.body;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('INSERT INTO Sizes (GridID, Code, SortOrder, empresa_id) VALUES ($1, $2, $3, $4) RETURNING *', [id, code, sortOrder, empresaId]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        console.error('Error adding size:', e);
        res.status(500).json({ error: 'Error adding size', details: e.message });
    }
}));
app.put('/api/meta/sizes/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { code, sortOrder } = req.body;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('UPDATE Sizes SET Code = $1, SortOrder = $2 WHERE ID = $3 AND empresa_id = $4', [code, sortOrder, id, empresaId]);
        res.json({ message: 'Size updated' });
    }
    catch (e) {
        res.status(500).json({ error: 'Error updating size', details: e.message });
    }
}));
app.delete('/api/meta/sizes/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('DELETE FROM Sizes WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Size deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Error deleting size', details: e.message });
    }
}));
app.delete('/api/meta/paletas/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('DELETE FROM Colors WHERE PaletaID = $1 AND empresa_id = $2', [id, empresaId]);
        yield (0, db_1.query)('DELETE FROM Paletas_Colores WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Palette deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Error deleting palette', details: e.message });
    }
}));
app.delete('/api/meta/curvas/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('DELETE FROM Sizes WHERE GridID = $1 AND empresa_id = $2', [id, empresaId]);
        yield (0, db_1.query)('DELETE FROM Curvas_Talles WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Curve deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Error deleting curve', details: e.message });
    }
}));
app.get('/api/meta/taxonomies', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM Taxonomies WHERE empresa_id = $1 ORDER BY Type, Name', [empresaId]);
        const grouped = result.rows.reduce((acc, curr) => {
            if (!acc[curr.type])
                acc[curr.type] = [];
            acc[curr.type].push(curr);
            return acc;
        }, {});
        res.json(grouped);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch taxonomies' });
    }
}));
app.post('/api/meta/taxonomies', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { type, name, parentId } = req.body;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('INSERT INTO Taxonomies (empresa_id, Type, Name, ParentID) VALUES ($1, $2, $3, $4) RETURNING *', [empresaId, type, name, parentId || null]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        console.error('Error creating taxonomy:', e);
        res.status(500).json({ error: 'Error creating taxonomy', details: e.message });
    }
}));
app.delete('/api/meta/taxonomies/:id', authMiddleware, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { id } = req.params;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)('DELETE FROM Taxonomies WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Taxonomy deleted' });
    }
    catch (e) {
        console.error('Error deleting taxonomy:', e);
        res.status(500).json({ error: 'Error deleting taxonomy', details: e.message });
    }
}));
// Basic Route
app.get('/', (req, res) => {
    res.send('Retail ERP Backend is Running');
});
// Start Server
app.use((err, req, res, next) => {
    console.error('[GLOBAL ERROR HANDLER]:', err);
    res.status(500).json({ error: 'Internal Server Error', detail: err.message });
});
app.listen(PORT, () => __awaiter(void 0, void 0, void 0, function* () {
    console.log(`Server running on port ${PORT}`);
    try {
        yield (0, db_1.initDB)();
        yield (0, seed_1.seed)();
        console.log('Server is ready and data seeded.');
    }
    catch (e) {
        console.error('SERVER START ERROR:', e);
        process.exit(1);
    }
}));
// Force reload for social commerce updates v3
