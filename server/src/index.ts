import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';

// POLYFILL FOR ARCASDK BUG: fs.promises.constants is undefined in Node.js
if (!(fs.promises as any).constants) {
    (fs.promises as any).constants = fs.constants;
}

import { initDB, query } from './db';
import { seed } from './seed';
import { verifyToken } from './routes/auth';

// Global error handlers for debugging
process.on('unhandledRejection', (reason: any, promise: any) => {
    console.error('=== UNHANDLED REJECTION ===');
    console.error('Reason:', reason);
});

process.on('uncaughtException', (err: any) => {
    console.error('=== UNCAUGHT EXCEPTION ===');
    console.error('Error:', err.stack);
});

// Routes
import { checkPermission } from './middleware/permissionMiddleware';
import articlesRoutes from './routes/articles';
import salesRoutes from './routes/sales';
import customersRoutes from './routes/customers';
import authRoutes, { verifyToken as originalVerifyToken } from './routes/auth';
import userRoutes from './routes/users';
import providerRoutes from './routes/providers';
import dashboardRoutes from './routes/dashboard';
import shipmentsRoutes from './routes/shipments';
import afipRoutes from './routes/afip';
import movimientosRoutes from './routes/movimientos';
import dailycashRoutes from './routes/dailycash';
import empresasRoutes from './routes/empresas';
import pricesRoutes from './routes/prices';
import advancedReportRoutes from './routes/advancedReports';
import salespersonsRoutes from './routes/salespersons';
import ptovtaRoutes from './routes/pointOfSale';
import rolesRoutes from './routes/roles';
import mpRoutes from './routes/mp';
import settingsRoutes from './routes/settings';
import crmRoutes from './routes/crm';
import purchasesRoutes from './routes/purchases';
import quotesRoutes from './routes/quotes';
import approvalRoutes from './routes/approvals';
import productionRoutes from './routes/production';
import publicRoutes from './routes/public';
import warehousesRoutes from './routes/warehouses';
import salesOrdersRoutes from './routes/salesOrders';
import inventoryRoutes from './routes/inventory';
import stockQueryRoutes from './routes/stockQuery';
import importRoutes from './routes/import';
import cobranzasRoutes from './routes/cobranzas';
import pagosRoutes from './routes/pagos';
import ecommerceSettingsRoutes from './routes/ecommerce_settings';
import publicEcommerceRoutes from './routes/public_ecommerce';
import billingRoutes from './routes/billing';
import saasRoutes from './routes/saas';
import socialRoutes from './routes/socialCommerceV2';
import logisticsRoutes from './routes/logistics';
import driverRoutes from './routes/driver';
import inventoryCountRoutes from './routes/inventoryCount';

const app = express();
const PORT = process.env.PORT || 3001;

// Enhanced verifyToken with empresa_id
const authMiddleware = (req: any, res: any, next: any) => {
    originalVerifyToken(req, res, () => {
        const headerEmpresaId = req.headers['x-empresa-id'] ? parseInt(req.headers['x-empresa-id'] as string) : null;

        // Solo un SUPERADMIN puede sobrescribir el empresa_id de su token
        if (headerEmpresaId && req.user.role === 'SUPERADMIN') {
            req.empresaId = headerEmpresaId;
        } else {
            req.empresaId = req.user.empresa_id;
        }

        next();
    });
};

// DEBUG LOGGER (Moved to top)
app.use((req, res, next) => {
    try {
        const logMsg = `[${new Date().toISOString()}] ${req.method} ${req.url}\n`;
        fs.appendFileSync('server_debug.log', logMsg);
    } catch (e) { /* ignore */ }
    next();
});

app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-empresa-id']
}));
app.use(express.json({ limit: '10mb' }));

// Public Auth Route
app.use('/api/auth', authRoutes);

// Protected Modules with empresa filtering and permission checking
app.use('/api/purchases', authMiddleware, checkPermission(['p1_orders', 'p2_receipts', 'p3_invoices', 'inventory']), purchasesRoutes);
app.use('/api/articles', authMiddleware, checkPermission(['inventory', 'pos', 'sales', 'sales_x', 'production', 'p2_receipts', 'p1_orders', 'p0_quotes', 'stock_movements', 'import_x']), articlesRoutes);
app.use('/api/sales', authMiddleware, checkPermission(['pos', 'sales_x', 'sales', 'import_x']), salesRoutes);
app.use('/api/customers', authMiddleware, checkPermission(['customers', 'pos', 'sales', 'sales_x']), customersRoutes);
app.use('/api/users', authMiddleware, checkPermission('users'), userRoutes);
app.use('/api/providers', authMiddleware, checkPermission(['providers', 'production', 'p1_orders', 'p2_receipts', 'p3_invoices', 'cashflow', 'inventory']), providerRoutes);
app.use('/api/dashboard', authMiddleware, dashboardRoutes); // Dashboard always accessible if logged in
app.use('/api/shipments', authMiddleware, checkPermission('stock_movements'), shipmentsRoutes);
app.use('/api/afip', authMiddleware, checkPermission('afip'), afipRoutes);
app.use('/api/movimientos', authMiddleware, movimientosRoutes);
app.use('/api/dailycash', authMiddleware, dailycashRoutes);
app.use('/api/empresas', authMiddleware, checkPermission('config'), empresasRoutes);
app.use('/api/settings', authMiddleware, checkPermission('config'), settingsRoutes);
app.use('/api/prices', authMiddleware, checkPermission('stock'), pricesRoutes);
app.use('/api/advanced-reports', authMiddleware, checkPermission(['reports', 'reports_own']), advancedReportRoutes);
app.use('/api/salespersons', authMiddleware, salespersonsRoutes);
app.use('/api/ptovta', authMiddleware, checkPermission('config'), ptovtaRoutes);
app.use('/api/roles', authMiddleware, checkPermission('users'), rolesRoutes);
app.use('/api/crm', authMiddleware, checkPermission('customers'), crmRoutes);
app.use('/api/quotes', authMiddleware, checkPermission('p0_quotes'), quotesRoutes);
app.use('/api/approvals', authMiddleware, checkPermission('approvals'), approvalRoutes);
app.use('/api/production', authMiddleware, checkPermission('production'), productionRoutes);
app.use('/api/mp', authMiddleware, mpRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/public/ecommerce', publicEcommerceRoutes);
app.use('/api/warehouses', authMiddleware, checkPermission(['inventory', 'production', 'p2_receipts', 'stock_movements', 'pos', 'sales', 'sales_x']), warehousesRoutes);
app.use('/api/sales-orders', authMiddleware, checkPermission(['pos', 'sales', 'sales_x']), salesOrdersRoutes);
app.use('/api/inventory', authMiddleware, checkPermission(['inventory', 'p2_receipts']), inventoryRoutes);
app.use('/api/inventory-counts', authMiddleware, checkPermission('inventory'), inventoryCountRoutes);
app.use('/api/stock-query', authMiddleware, checkPermission('stock'), stockQueryRoutes);
app.use('/api/import', authMiddleware, checkPermission('import_x'), importRoutes);
app.use('/api/cobranzas', authMiddleware, checkPermission('cobranzas'), cobranzasRoutes);
app.use('/api/pagos', authMiddleware, checkPermission('cashflow'), pagosRoutes);
app.use('/api/ecommerce-settings', authMiddleware, checkPermission('ecommerce'), ecommerceSettingsRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/saas', authMiddleware, saasRoutes);
app.use('/api/social', authMiddleware, socialRoutes);
app.use('/api/logistics', authMiddleware, logisticsRoutes);
app.use('/api/driver', driverRoutes);

// Meta routes for Matrix Editor (Protected)
app.get('/api/meta/paletas', authMiddleware, async (req: Request, res: Response) => {
    try {
        const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
        const paletas = await query(
            'SELECT ID as id, Nombre as nombre FROM Paletas_Colores WHERE empresa_id = $1 ORDER BY ID',
            [empresaId]
        );
        const result = [];
        for (const p of paletas.rows) {
            const colors = await query(
                'SELECT ID as id, Name as name, HexValue as "hexValue", Code as code FROM Colors WHERE PaletaID = $1 AND empresa_id = $2 ORDER BY ID',
                [p.id, empresaId]
            );
            result.push({ id: p.id, nombre: p.nombre, colores: colors.rows });
        }
        res.json(result);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch paletas' });
    }
});

app.get('/api/meta/curvas', authMiddleware, async (req: Request, res: Response) => {
    try {
        const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
        const curvas = await query(
            'SELECT ID as id, Nombre as nombre FROM Curvas_Talles WHERE empresa_id = $1 ORDER BY ID',
            [empresaId]
        );
        const result = [];
        for (const c of curvas.rows) {
            const sizes = await query(
                'SELECT ID as id, Code as code, SortOrder as "sortOrder" FROM Sizes WHERE GridID = $1 AND empresa_id = $2 ORDER BY SortOrder',
                [c.id, empresaId]
            );
            result.push({ id: c.id, nombre: c.nombre, talles: sizes.rows });
        }
        res.json(result);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch curvas' });
    }
});

app.post('/api/meta/paletas', authMiddleware, async (req: Request, res: Response) => {
    const { nombre } = req.body;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query(
            'INSERT INTO Paletas_Colores (Nombre, empresa_id) VALUES ($1, $2) RETURNING *',
            [nombre, empresaId]
        );
        res.status(201).json(result.rows[0]);
    } catch (e: any) {
        console.error('Error creating palette:', e);
        res.status(500).json({ error: 'Error creating palette', details: e.message });
    }
});

app.put('/api/meta/paletas/:id', authMiddleware, async (req: Request, res: Response) => {
    const { nombre } = req.body;
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query(
            'UPDATE Paletas_Colores SET Nombre = $1 WHERE ID = $2 AND empresa_id = $3',
            [nombre, id, empresaId]
        );
        res.json({ message: 'Palette updated' });
    } catch (e: any) {
        console.error('Error updating palette:', e);
        res.status(500).json({ error: 'Error updating palette', details: e.message });
    }
});

app.post('/api/meta/paletas/:id/colors', authMiddleware, async (req: Request, res: Response) => {
    const { hexValue, name, code } = req.body;
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query(
            'INSERT INTO Colors (PaletaID, Name, HexValue, Code, empresa_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [id, name, hexValue, code, empresaId]
        );
        res.status(201).json(result.rows[0]);
    } catch (e: any) {
        console.error('Error adding color:', e);
        res.status(500).json({ error: 'Error adding color', details: e.message });
    }
});

app.put('/api/meta/colors/:id', authMiddleware, async (req: Request, res: Response) => {
    const { hexValue, name, code } = req.body;
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query(
            'UPDATE Colors SET Name = $1, HexValue = $2, Code = $3 WHERE ID = $4 AND empresa_id = $5',
            [name, hexValue, code, id, empresaId]
        );
        res.json({ message: 'Color updated' });
    } catch (e: any) {
        res.status(500).json({ error: 'Error updating color', details: e.message });
    }
});

app.delete('/api/meta/colors/:id', authMiddleware, async (req: Request, res: Response) => {
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query('DELETE FROM Colors WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Color deleted' });
    } catch (e: any) {
        res.status(500).json({ error: 'Error deleting color', details: e.message });
    }
});

app.post('/api/meta/curvas', authMiddleware, async (req: Request, res: Response) => {
    const { nombre } = req.body;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query(
            'INSERT INTO Curvas_Talles (Nombre, empresa_id) VALUES ($1, $2) RETURNING *',
            [nombre, empresaId]
        );
        res.status(201).json(result.rows[0]);
    } catch (e: any) {
        console.error('Error creating curve:', e);
        res.status(500).json({ error: 'Error creating curve', details: e.message });
    }
});

app.put('/api/meta/curvas/:id', authMiddleware, async (req: Request, res: Response) => {
    const { nombre } = req.body;
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query(
            'UPDATE Curvas_Talles SET Nombre = $1 WHERE ID = $2 AND empresa_id = $3',
            [nombre, id, empresaId]
        );
        res.json({ message: 'Curve updated' });
    } catch (e: any) {
        console.error('Error updating curve:', e);
        res.status(500).json({ error: 'Error updating curve', details: e.message });
    }
});

app.post('/api/meta/curvas/:id/sizes', authMiddleware, async (req: Request, res: Response) => {
    const { code, sortOrder } = req.body;
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query(
            'INSERT INTO Sizes (GridID, Code, SortOrder, empresa_id) VALUES ($1, $2, $3, $4) RETURNING *',
            [id, code, sortOrder, empresaId]
        );
        res.status(201).json(result.rows[0]);
    } catch (e: any) {
        console.error('Error adding size:', e);
        res.status(500).json({ error: 'Error adding size', details: e.message });
    }
});

app.put('/api/meta/sizes/:id', authMiddleware, async (req: Request, res: Response) => {
    const { code, sortOrder } = req.body;
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query(
            'UPDATE Sizes SET Code = $1, SortOrder = $2 WHERE ID = $3 AND empresa_id = $4',
            [code, sortOrder, id, empresaId]
        );
        res.json({ message: 'Size updated' });
    } catch (e: any) {
        res.status(500).json({ error: 'Error updating size', details: e.message });
    }
});

app.delete('/api/meta/sizes/:id', authMiddleware, async (req: Request, res: Response) => {
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query('DELETE FROM Sizes WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Size deleted' });
    } catch (e: any) {
        res.status(500).json({ error: 'Error deleting size', details: e.message });
    }
});

app.delete('/api/meta/paletas/:id', authMiddleware, async (req: Request, res: Response) => {
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query('DELETE FROM Colors WHERE PaletaID = $1 AND empresa_id = $2', [id, empresaId]);
        await query('DELETE FROM Paletas_Colores WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Palette deleted' });
    } catch (e: any) {
        res.status(500).json({ error: 'Error deleting palette', details: e.message });
    }
});

app.delete('/api/meta/curvas/:id', authMiddleware, async (req: Request, res: Response) => {
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query('DELETE FROM Sizes WHERE GridID = $1 AND empresa_id = $2', [id, empresaId]);
        await query('DELETE FROM Curvas_Talles WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Curve deleted' });
    } catch (e: any) {
        res.status(500).json({ error: 'Error deleting curve', details: e.message });
    }
});

app.get('/api/meta/taxonomies', authMiddleware, async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query('SELECT * FROM Taxonomies WHERE empresa_id = $1 ORDER BY Type, Name', [empresaId]);
        const grouped = result.rows.reduce((acc: any, curr: any) => {
            if (!acc[curr.type]) acc[curr.type] = [];
            acc[curr.type].push(curr);
            return acc;
        }, {});
        res.json(grouped);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch taxonomies' });
    }
});

app.post('/api/meta/taxonomies', authMiddleware, async (req: Request, res: Response) => {
    const { type, name, parentId } = req.body;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query(
            'INSERT INTO Taxonomies (empresa_id, Type, Name, ParentID) VALUES ($1, $2, $3, $4) RETURNING *',
            [empresaId, type, name, parentId || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (e: any) {
        console.error('Error creating taxonomy:', e);
        res.status(500).json({ error: 'Error creating taxonomy', details: e.message });
    }
});

app.delete('/api/meta/taxonomies/:id', authMiddleware, async (req: Request, res: Response) => {
    const { id } = req.params;
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        await query('DELETE FROM Taxonomies WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Taxonomy deleted' });
    } catch (e: any) {
        console.error('Error deleting taxonomy:', e);
        res.status(500).json({ error: 'Error deleting taxonomy', details: e.message });
    }
});

// Basic Route
app.get('/', (req: Request, res: Response) => {
    res.send('Retail ERP Backend is Running');
});

// Start Server
app.use((err: any, req: Request, res: Response, next: any) => {
    console.error('[GLOBAL ERROR HANDLER]:', err);
    res.status(500).json({ error: 'Internal Server Error', detail: err.message });
});

app.listen(PORT, async () => {
    console.log(`Server running on port ${PORT}`);
    try {
        await initDB();
        await seed();
        console.log('Server is ready and data seeded.');
    } catch (e) {
        console.error('SERVER START ERROR:', e);
        process.exit(1);
    }
});
// Force reload for social commerce updates v3
