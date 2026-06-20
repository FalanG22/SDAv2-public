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
(0, db_1.query)(`ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS warehouse_id INTEGER;`).catch(console.error);
(0, db_1.query)(`ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS location_id INTEGER;`).catch(console.error);
(0, db_1.query)(`ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS aisles_count INTEGER DEFAULT 2;`).catch(console.error);
(0, db_1.query)(`ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS sections_count INTEGER DEFAULT 5;`).catch(console.error);
(0, db_1.query)(`ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS levels_count INTEGER DEFAULT 2;`).catch(console.error);
(0, db_1.query)(`
    CREATE TABLE IF NOT EXISTS picking_tasks (
        id SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL,
        user_id INTEGER,
        type VARCHAR(50) NOT NULL DEFAULT 'TRANSFERENCIA',
        status VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
        item_type VARCHAR(20) NOT NULL,
        item_id INTEGER NOT NULL,
        quantity NUMERIC NOT NULL,
        source_warehouse_id INTEGER,
        target_warehouse_id INTEGER,
        source_location_id INTEGER,
        target_location_id INTEGER,
        suggested_location_id INTEGER,
        ref_id VARCHAR(50),
        notes TEXT,
        assigned_to INTEGER,
        completed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
    );
`).catch(console.error);
// POST: Realizar Ajuste Manual de Inventario
router.post('/adjust', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const userId = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.id) || 1;
    const { itemId, itemType, currentStock, realStock, reason, notes, locationId, warehouseId } = req.body;
    if (!itemId || !itemType || typeof realStock !== 'number') {
        return res.status(400).json({ error: 'Faltan datos obligatorios para el ajuste.' });
    }
    if (!reason || reason.trim() === '') {
        return res.status(400).json({ error: 'El motivo del ajuste es obligatorio para la trazabilidad.' });
    }
    const diff = Number(realStock) - Number(currentStock);
    if (diff === 0) {
        return res.status(400).json({ error: 'El stock real declarado es exactamente igual al del sistema. No hay ajuste que realizar.' });
    }
    try {
        yield (0, db_1.query)('BEGIN');
        const absDiff = Math.abs(diff);
        const isPositive = diff > 0;
        const refId = `AJ-${Math.floor(100000 + Math.random() * 900000)}`;
        const fullReason = `${reason}${notes ? ` - ${notes}` : ''}`.substring(0, 255);
        // Usar el warehouseId enviado por el cliente; si no viene, determinar por tipo de producto
        let whId = warehouseId ? Number(warehouseId) : null;
        if (!whId) {
            if (itemType === 'VARIANT') {
                let whRes = yield (0, db_1.query)(`SELECT get_warehouse_for_product($1, (SELECT product_type FROM variants WHERE id = $2 LIMIT 1)) as wh_id`, [empresaId, itemId]);
                whId = (_c = whRes.rows[0]) === null || _c === void 0 ? void 0 : _c.wh_id;
                if (!whId) {
                    const existingPT = yield (0, db_1.query)(`SELECT id FROM warehouses WHERE empresa_id = $1 AND type IN ('PT', 'Ventas') ORDER BY is_default DESC, id LIMIT 1`, [empresaId]);
                    if (!((_d = existingPT.rows[0]) === null || _d === void 0 ? void 0 : _d.id)) {
                        yield (0, db_1.query)('ROLLBACK');
                        return res.status(400).json({ error: 'No existe un depósito PT/Ventas. Créelo desde Gestión de Depósitos antes de ajustar stock.' });
                    }
                    whId = existingPT.rows[0].id;
                }
            }
            else if (itemType === 'INPUT') {
                let whRes = yield (0, db_1.query)(`SELECT get_warehouse_for_product($1, (SELECT type FROM inputs WHERE id = $2 LIMIT 1)) as wh_id`, [empresaId, itemId]);
                whId = (_e = whRes.rows[0]) === null || _e === void 0 ? void 0 : _e.wh_id;
                if (!whId) {
                    const existingMP = yield (0, db_1.query)(`SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'MP' ORDER BY is_default DESC, id LIMIT 1`, [empresaId]);
                    if (!((_f = existingMP.rows[0]) === null || _f === void 0 ? void 0 : _f.id)) {
                        yield (0, db_1.query)('ROLLBACK');
                        return res.status(400).json({ error: 'No existe un depósito MP (Materia Prima). Créelo desde Gestión de Depósitos antes de ajustar stock.' });
                    }
                    whId = existingMP.rows[0].id;
                }
            }
        }
        if (!whId) {
            yield (0, db_1.query)('ROLLBACK');
            return res.status(400).json({ error: 'No se pudo determinar el depósito para el ajuste.' });
        }
        if (itemType === 'VARIANT') {
            const sourceWh = isPositive ? null : whId;
            const targetWh = isPositive ? whId : null;
            yield (0, db_1.query)("SELECT move_stock($1::int, $2::int, $3::int, $4::numeric, $5::int, $6::int, $7::int, $8::varchar, $9::varchar)", [empresaId, itemId, null, absDiff, sourceWh, targetWh, userId, fullReason, refId]);
            yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, type, direction, quantity, variant_id, input_id, document, notes, warehouse_id, location_id)
                         VALUES ($1, $2, 'AJUSTE', $3, $4, $5, NULL, $6, $7, $8, $9)`, [empresaId, userId, isPositive ? 'IN' : 'OUT', absDiff, itemId, refId, fullReason, whId, locationId || null]);
        }
        else if (itemType === 'INPUT') {
            const sourceWh = isPositive ? null : whId;
            const targetWh = isPositive ? whId : null;
            yield (0, db_1.query)("SELECT move_stock($1::int, $2::int, $3::int, $4::numeric, $5::int, $6::int, $7::int, $8::varchar, $9::varchar)", [empresaId, null, itemId, absDiff, sourceWh, targetWh, userId, fullReason, refId]);
            yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, type, direction, quantity, variant_id, input_id, document, notes, warehouse_id, location_id)
                         VALUES ($1, $2, 'AJUSTE', $3, $4, NULL, $5, $6, $7, $8, $9)`, [empresaId, userId, isPositive ? 'IN' : 'OUT', absDiff, itemId, refId, fullReason, whId, locationId || null]);
        }
        else {
            throw new Error('Tipo de artículo no reconocido');
        }
        yield (0, db_1.query)('COMMIT');
        res.json({ success: true, message: 'Ajuste completado', diff, realStock });
    }
    catch (err) {
        yield (0, db_1.query)('ROLLBACK');
        console.error('INVENTORY ADJUST ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// POST: Realizar Transferencia entre Depósitos
router.post('/transfer', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const userId = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.id) || 1;
    const { itemId, itemType, sourceWarehouseId, targetWarehouseId, quantity, notes, sourceLocationId, targetLocationId, executionMode } = req.body;
    if (!itemId || !itemType || !sourceWarehouseId || !targetWarehouseId || !quantity) {
        return res.status(400).json({ error: 'Faltan datos obligatorios para la transferencia.' });
    }
    if (Number(sourceWarehouseId) === Number(targetWarehouseId)) {
        return res.status(400).json({ error: 'El depósito de origen y destino no pueden ser el mismo.' });
    }
    const refId = `TR-${Math.floor(100000 + Math.random() * 900000)}`;
    const fullNotes = `Transferencia: ${notes || 'Sin notas adicionales'}`.substring(0, 255);
    // MODO PICK_TASK: crear tarea de picking sin ejecutar stock
    if (executionMode === 'pick_task') {
        try {
            const taskRes = yield (0, db_1.query)(`
                INSERT INTO picking_tasks (empresa_id, user_id, type, status, item_type, item_id, quantity,
                    source_warehouse_id, target_warehouse_id, source_location_id, target_location_id, ref_id, notes)
                VALUES ($1, $2, 'TRANSFERENCIA', 'PENDIENTE', $3, $4, $5, $6, $7, $8, $9, $10, $11)
                RETURNING id
            `, [
                empresaId, userId,
                itemType, itemId, quantity,
                sourceWarehouseId, targetWarehouseId,
                sourceLocationId || null, targetLocationId || null,
                refId, fullNotes
            ]);
            res.json({
                success: true,
                message: 'Tarea de picking generada. El operario deberá confirmar el movimiento.',
                refId,
                taskId: taskRes.rows[0].id,
                executionMode: 'pick_task'
            });
        }
        catch (err) {
            console.error('PICK TASK ERROR:', err);
            res.status(500).json({ error: err.message });
        }
        return;
    }
    // MODO IMMEDIATE (default): ejecutar transferencia ahora
    try {
        yield (0, db_1.query)('BEGIN');
        // Verificar stock en origen
        const stockRes = yield (0, db_1.query)(`
            SELECT quantity FROM stock_by_warehouse 
            WHERE empresa_id = $1 AND warehouse_id = $2 
              AND (variant_id = $3 OR (variant_id IS NULL AND $3 IS NULL))
              AND (input_id = $4 OR (input_id IS NULL AND $4 IS NULL))
        `, [empresaId, sourceWarehouseId, itemType === 'VARIANT' ? itemId : null, itemType === 'INPUT' ? itemId : null]);
        const available = Number(((_c = stockRes.rows[0]) === null || _c === void 0 ? void 0 : _c.quantity) || 0);
        if (available < Number(quantity)) {
            throw new Error(`Stock insuficiente en el depósito de origen. Disponible: ${available}`);
        }
        // Ejecutar transferencia en DB (move_stock con origen y destino)
        yield (0, db_1.query)("SELECT move_stock($1::int, $2::int, $3::int, $4::numeric, $5::int, $6::int, $7::int, $8::varchar, $9::varchar)", [
            empresaId,
            itemType === 'VARIANT' ? itemId : null,
            itemType === 'INPUT' ? itemId : null,
            quantity,
            sourceWarehouseId,
            targetWarehouseId,
            userId,
            fullNotes,
            refId
        ]);
        // Actualizar stock_by_location fuente (solo en modo inmediato)
        if (sourceLocationId) {
            yield (0, db_1.query)(`
                INSERT INTO stock_by_location (empresa_id, location_id, variant_id, input_id, quantity, updated_at)
                VALUES ($1, $2, $3, $4, $5, NOW())
                ON CONFLICT (location_id, variant_id, input_id)
                DO UPDATE SET quantity = stock_by_location.quantity + $5, updated_at = NOW()
            `, [
                empresaId, sourceLocationId,
                itemType === 'VARIANT' ? itemId : null,
                itemType === 'INPUT' ? itemId : null,
                -Number(quantity)
            ]);
        }
        // Actualizar stock_by_location destino
        if (targetLocationId) {
            yield (0, db_1.query)(`
                INSERT INTO stock_by_location (empresa_id, location_id, variant_id, input_id, quantity, updated_at)
                VALUES ($1, $2, $3, $4, $5, NOW())
                ON CONFLICT (location_id, variant_id, input_id)
                DO UPDATE SET quantity = stock_by_location.quantity + $5, updated_at = NOW()
            `, [
                empresaId, targetLocationId,
                itemType === 'VARIANT' ? itemId : null,
                itemType === 'INPUT' ? itemId : null,
                Number(quantity)
            ]);
        }
        // Registrar movimiento OUT en origen
        yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, type, direction, quantity, variant_id, input_id, document, notes, warehouse_id, location_id)
                     VALUES ($1, $2, 'TRANSFERENCIA', 'OUT', $3, $4, $5, $6, $7, $8, $9)`, [empresaId, userId, quantity, itemType === 'VARIANT' ? itemId : null, itemType === 'INPUT' ? itemId : null, refId, `Salida por transferencia a dep. ${targetWarehouseId}`, sourceWarehouseId, sourceLocationId || null]);
        // Registrar movimiento IN en destino
        yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, type, direction, quantity, variant_id, input_id, document, notes, warehouse_id, location_id)
                     VALUES ($1, $2, 'TRANSFERENCIA', 'IN', $3, $4, $5, $6, $7, $8, $9)`, [empresaId, userId, quantity, itemType === 'VARIANT' ? itemId : null, itemType === 'INPUT' ? itemId : null, refId, `Entrada por transferencia desde dep. ${sourceWarehouseId}`, targetWarehouseId, targetLocationId || null]);
        yield (0, db_1.query)('COMMIT');
        res.json({ success: true, message: 'Transferencia completada exitosamente', refId, executionMode: 'immediate' });
    }
    catch (err) {
        yield (0, db_1.query)('ROLLBACK');
        console.error('INVENTORY TRANSFER ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
router.get('/adjustments/:document', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { document } = req.params;
    try {
        const result = yield (0, db_1.query)(`
            SELECT m.*, u.realname as user_name,
                   COALESCE(
                       (SELECT a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')' 
                        FROM variants v JOIN articles a ON v.articleid = a.id 
                        LEFT JOIN colors c ON v.colorid = c.id 
                        LEFT JOIN sizes sz ON v.sizeid = sz.id 
                        WHERE v.id = m.variant_id), 
                       (SELECT i.name FROM inputs i WHERE i.id = m.input_id)
                   ) as item_name,
                   COALESCE(
                       (SELECT a.sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = m.variant_id), 
                       (SELECT i.sku FROM inputs i WHERE i.id = m.input_id)
                   ) as sku,
                   CASE WHEN m.input_id IS NOT NULL THEN 'MP/Insumo' ELSE 'PT/SE' END as item_category
            FROM inventory_movements m
            LEFT JOIN users u ON m.user_id = u.id
            WHERE m.document = $1 AND m.empresa_id = $2
        `, [document, empresaId]);
        if (result.rows.length === 0)
            return res.status(404).json({ error: 'Ajuste no encontrado' });
        res.json(result.rows[0]);
    }
    catch (err) {
        console.error('GET ADJUSTMENT ERROR:', err);
        res.status(500).json({ error: 'Error al obtener detalle del ajuste' });
    }
}));
router.get('/movements', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { page = 1, limit = 50, search = '', type = '', warehouseName = '', startDate = '', endDate = '', articleId = '', inputId = '', variantId = '' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    try {
        let params = [empresaId];
        let pCount = 1;
        let outerWhere = 'WHERE m.empresa_id = $1';
        if (search) {
            params.push(`%${search}%`);
            pCount++;
            outerWhere += ` AND (m.item_name ILIKE $${pCount} OR m.document ILIKE $${pCount} OR m.entity_name ILIKE $${pCount} OR m.sku ILIKE $${pCount} OR m.barcode ILIKE $${pCount})`;
        }
        if (warehouseName) {
            params.push(`%${warehouseName}%`);
            pCount++;
            outerWhere += ` AND m.warehouse_name ILIKE $${pCount}`;
        }
        if (type) {
            params.push(type);
            pCount++;
            outerWhere += ` AND m.type = $${pCount}`;
        }
        if (variantId) {
            params.push(variantId);
            pCount++;
            outerWhere += ` AND m.variant_id = $${pCount}`;
        }
        else if (articleId) {
            params.push(articleId);
            pCount++;
            outerWhere += ` AND m.variant_id IN (SELECT id FROM variants WHERE articleid = $${pCount})`;
        }
        if (inputId) {
            params.push(inputId);
            pCount++;
            outerWhere += ` AND m.input_id = $${pCount}`;
        }
        if (startDate) {
            params.push(startDate);
            pCount++;
            outerWhere += ` AND m.date >= $${pCount}`;
        }
        if (endDate) {
            params.push(endDate);
            pCount++;
            outerWhere += ` AND m.date <= $${pCount}::timestamp + interval '1 day'`;
        }
        const cte = `
                SELECT s.id::text as ref_id, si.variantid as variant_id, NULL::integer as input_id,
                    a.name || ' (' || COALESCE(c.name, '') || ' ' || COALESCE(sz.code, '') || ')' as item_name,
                    'PT/SE' as item_category, s.created_at as date, 
                    CASE WHEN s.afip_tipocpbt IN (3, 8, 13, 53) THEN 'ENTRADA' ELSE 'SALIDA' END as direction, 
                    CASE WHEN s.afip_tipocpbt IN (3, 8, 13, 53) THEN 'NC' 
                         WHEN s.afip_tipocpbt IN (2, 7, 12, 52) THEN 'ND' 
                         ELSE 'VENTA' END as type,
                    s.docnumber as document, si.quantity as quantity, cu.name as entity_name, s.empresa_id, u.realname as user_name,
                    a.sku as sku, v.barcode as barcode,
                    COALESCE((SELECT w.name FROM warehouses w WHERE w.id = a.default_warehouse_id), 'Depósito Principal') as warehouse_name
                FROM saleitems si JOIN sales s ON si.saleid = s.id JOIN variants v ON si.variantid = v.id JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id LEFT JOIN customers cu ON s.customerid = cu.id LEFT JOIN users u ON s.salespersonid = u.id WHERE s.status = 'Completed' AND s.empresa_id = $1 AND (a.isservice IS NOT TRUE AND a.comportamiento != 'Servicio')
                UNION ALL
                SELECT po.id::text as ref_id, pi.variantid as variant_id, pi.input_id as input_id,
                    COALESCE((SELECT a.name || ' (' || COALESCE(c.name, '') || ' ' || COALESCE(sz.code, '') || ')' FROM variants v JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE v.id = pi.variantid),
                    (SELECT i.name FROM inputs i WHERE i.id = pi.input_id), pi.description) as item_name,
                    CASE WHEN pi.input_id IS NOT NULL THEN 'MP/Insumo' ELSE 'PT/SE/MP' END as item_category,
                    po.created_at::timestamp as date, 'ENTRADA' as direction, 'COMPRA' as type, po.docnumber as document, pi.quantity as quantity, pr.name as entity_name, po.empresa_id, u.realname as user_name,
                    COALESCE((SELECT a.sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = pi.variantid), (SELECT i.sku FROM inputs i WHERE i.id = pi.input_id), '') as sku, 
                    COALESCE((SELECT v.barcode FROM variants v WHERE v.id = pi.variantid), '') as barcode,
                    (SELECT w.name FROM warehouses w WHERE w.id = COALESCE(po.warehouse_id, (SELECT id FROM warehouses WHERE empresa_id = po.empresa_id AND type = 'PT' AND is_default = true LIMIT 1)) LIMIT 1) as warehouse_name
                FROM purchaseitems pi JOIN purchases po ON pi.purchaseid = po.id LEFT JOIN providers pr ON po.providerid = pr.id LEFT JOIN users u ON po.user_id = u.id WHERE po.deliverytype = 'Inmediata' AND po.linkedremitoid IS NULL AND po.empresa_id = $1
                UNION ALL
                SELECT mr.id::text as ref_id, mri.variantid as variant_id, NULL::integer as input_id,
                    COALESCE((SELECT a.name || ' (' || COALESCE(c.name, '') || ' ' || COALESCE(sz.code, '') || ')' FROM variants v JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE v.id = mri.variantid), mri.description) as item_name,
                    'PT/SE/MP' as item_category, mr.createdat::timestamp as date, 'ENTRADA' as direction, 'REMITO' as type, mr.remitonumber as document, mri.quantity as quantity, pr.name as entity_name, mr.empresa_id, 'Sistema' as user_name,
                    COALESCE((SELECT a.sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = mri.variantid), '') as sku,
                    COALESCE((SELECT v.barcode FROM variants v WHERE v.id = mri.variantid), '') as barcode,
                    COALESCE((SELECT w.name FROM warehouses w WHERE w.id = mri.warehouse_id), 'A Consultar') as warehouse_name
                FROM manualremitoitems mri JOIN manualremitos mr ON mri.remitoid = mr.id LEFT JOIN providers pr ON mr.providerid = pr.id WHERE mr.empresa_id = $1
                UNION ALL
                SELECT po.id::text as ref_id, (SELECT variantid FROM recipes WHERE id = poi.recipeid) as variant_id, (SELECT input_id FROM recipes WHERE id = poi.recipeid) as input_id,
                    (SELECT a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')' FROM recipes r LEFT JOIN variants v ON r.variantid = v.id LEFT JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE r.id = poi.recipeid) as item_name,
                    'PT/SE' as item_category, po.createdat as date, 'ENTRADA' as direction, 'PRODUCCION' as type, 'OP-' || po.id::text as document, poi.qty_produced as quantity, 'Planta' as entity_name, po.empresa_id, 'Producción' as user_name,
                    COALESCE((SELECT a.sku FROM recipes r LEFT JOIN variants v ON r.variantid = v.id LEFT JOIN articles a ON v.articleid = a.id WHERE r.id = poi.recipeid), (SELECT i.sku FROM recipes r LEFT JOIN inputs i ON r.input_id = i.id WHERE r.id = poi.recipeid), '') as sku,
                    COALESCE((SELECT v.barcode FROM recipes r LEFT JOIN variants v ON r.variantid = v.id WHERE r.id = poi.recipeid), '') as barcode,
                    'Planta Producción' as warehouse_name
                FROM production_order_items poi JOIN production_orders po ON poi.order_id = po.id WHERE po.status = 'Completada' AND poi.qty_produced > 0 AND po.empresa_id = $1
                UNION ALL
                SELECT po.id::text as ref_id, NULL::integer as variant_id, ri.inputid as input_id,
                    i.name as item_name,
                    'MP/Insumo' as item_category, 
                    po.createdat as date, 'SALIDA' as direction, 'CONSUMO_PROD' as type, 'OP-' || po.id::text as document, 
                    ((poi.qty_produced / NULLIF(COALESCE(r_parent.qty_produced, 1), 0)) * ri.quantity) as quantity, 
                    'Planta' as entity_name, po.empresa_id, 'Producción' as user_name,
                    i.sku as sku, 
                    '' as barcode,
                    'Planta Producción' as warehouse_name
                FROM production_order_items poi 
                JOIN production_orders po ON poi.order_id = po.id 
                JOIN recipes r_parent ON poi.recipeid = r_parent.id
                JOIN recipe_items ri ON poi.recipeid = ri.recipeid
                JOIN inputs i ON ri.inputid = i.id
                WHERE po.status = 'Completada' AND poi.qty_produced > 0 AND po.empresa_id = $1
                UNION ALL
                SELECT po.id::text as ref_id, (SELECT variantid FROM recipes WHERE id = poi.recipeid) as variant_id, (SELECT input_id FROM recipes WHERE id = poi.recipeid) as input_id,
                    (SELECT a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')' FROM recipes r LEFT JOIN variants v ON r.variantid = v.id LEFT JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE r.id = poi.recipeid) as item_name,
                    'PT/SE' as item_category, po.createdat as date, 'SALIDA' as direction, 'MERMA' as type, 'OP-' || po.id::text as document, poi.qty_rejected as quantity, 'Planta (Descarte)' as entity_name, po.empresa_id, 'Calidad' as user_name,
                    COALESCE((SELECT a.sku FROM recipes r LEFT JOIN variants v ON r.variantid = v.id LEFT JOIN articles a ON v.articleid = a.id WHERE r.id = poi.recipeid), (SELECT i.sku FROM recipes r LEFT JOIN inputs i ON r.input_id = i.id WHERE r.id = poi.recipeid), '') as sku,
                    COALESCE((SELECT v.barcode FROM recipes r LEFT JOIN variants v ON r.variantid = v.id WHERE r.id = poi.recipeid), '') as barcode,
                    'Planta Producción' as warehouse_name
                FROM production_order_items poi JOIN production_orders po ON poi.order_id = po.id WHERE po.status = 'Completada' AND COALESCE(poi.qty_rejected, 0) > 0 AND po.empresa_id = $1
                UNION ALL
                SELECT m.id::text as ref_id, m.variant_id as variant_id, m.input_id as input_id,
                    COALESCE((SELECT a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')' FROM variants v JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE v.id = m.variant_id), (SELECT i.name FROM inputs i WHERE i.id = m.input_id), 'Ajuste') as item_name,
                    CASE WHEN m.input_id IS NOT NULL THEN 'MP/Insumo' ELSE 'PT/SE' END as item_category,
                    m.created_at as date,
                    CASE WHEN m.direction = 'IN' THEN 'ENTRADA' ELSE 'SALIDA' END as direction,
                    'AJUSTE_MANUAL' as type,
                    m.document as document,
                    m.quantity as quantity,
                    'Auditoría' as entity_name,
                    m.empresa_id as empresa_id,
                    (SELECT realname FROM users WHERE id = m.user_id) as user_name,
                    COALESCE((SELECT a.sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = m.variant_id), (SELECT i.sku FROM inputs i WHERE i.id = m.input_id), '') as sku,
                    COALESCE((SELECT v.barcode FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = m.variant_id), '') as barcode,
                    (SELECT w.name FROM warehouses w WHERE w.id = m.warehouse_id) as warehouse_name
                FROM inventory_movements m WHERE m.type = 'AJUSTE' AND m.empresa_id = $1
                UNION ALL
                SELECT m.id::text as ref_id, m.variant_id as variant_id, m.input_id as input_id,
                    COALESCE((SELECT a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')' FROM variants v JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE v.id = m.variant_id), (SELECT i.name FROM inputs i WHERE i.id = m.input_id), 'Transferencia') as item_name,
                    CASE WHEN m.input_id IS NOT NULL THEN 'MP/Insumo' ELSE 'PT/SE' END as item_category,
                    m.created_at as date,
                    CASE WHEN m.direction = 'IN' THEN 'ENTRADA' ELSE 'SALIDA' END as direction,
                    'TRANSFERENCIA' as type,
                    m.document as document,
                    m.quantity as quantity,
                    'Sistema' as entity_name,
                    m.empresa_id as empresa_id,
                    (SELECT realname FROM users WHERE id = m.user_id) as user_name,
                    COALESCE((SELECT a.sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = m.variant_id), (SELECT i.sku FROM inputs i WHERE i.id = m.input_id), '') as sku,
                    COALESCE((SELECT v.barcode FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = m.variant_id), '') as barcode,
                    (SELECT w.name FROM warehouses w WHERE w.id = m.warehouse_id) as warehouse_name
                FROM inventory_movements m WHERE m.type = 'TRANSFERENCIA' AND m.empresa_id = $1
        `;
        const countSql = `WITH movements AS (${cte}) SELECT COUNT(*) FROM movements m ${outerWhere}`;
        const finalQuery = `WITH movements AS (${cte}) SELECT * FROM movements m ${outerWhere} ORDER BY m.date DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`;
        const countRes = yield (0, db_1.query)(countSql, params);
        const dataRes = yield (0, db_1.query)(finalQuery, params);
        res.json({
            data: dataRes.rows,
            pagination: {
                total: parseInt(countRes.rows[0].count),
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(parseInt(countRes.rows[0].count) / Number(limit))
            }
        });
    }
    catch (err) {
        console.error('STOCK MOVEMENTS ERROR:', err);
        res.status(500).json({ error: 'Error interno del servidor', details: err.message });
    }
}));
// GET: Obtener depósitos donde está ubicado un artículo/insumo (CON ANÁLISIS EXHAUSTIVO)
router.get('/item-locations', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { itemType, itemId } = req.query;
    if (!itemType || !itemId) {
        return res.status(400).json({ error: 'Faltan parámetros itemType e itemId' });
    }
    try {
        let query_str = '';
        let params = [empresaId, itemId];
        if (itemType === 'VARIANT') {
            // Obtener tipo de artículo desde el warehouse
            query_str = `
                SELECT 
                    w.id as warehouse_id,
                    w.name as warehouse_name,
                    w.type as warehouse_type,
                    CASE 
                        WHEN w.type IN ('PT', 'Ventas') THEN 'PT'
                        WHEN w.type IN ('MP') THEN 'MP'
                        WHEN w.type IN ('SE', 'Producción') THEN 'SE'
                        ELSE w.type
                    END as article_type,
                    v.barcode as sku,
                    a.name || ' - ' || COALESCE(c.name,'') || ' (' || COALESCE(s.code,'') || ')' as product_name,
                    COALESCE(sbw.quantity, 0) as stock_quantity,
                    CASE WHEN COALESCE(sbw.quantity, 0) > 0 THEN true ELSE false END as has_stock,
                    -- Ubicaciones físicas (dispersión)
                    (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.variant_id = $2 AND wl.warehouse_id = w.id) as locations_count,
                    (SELECT COALESCE(SUM(quantity), 0) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.variant_id = $2 AND wl.warehouse_id = w.id) as stock_in_locations,
                    -- Estado de dispersión
                    CASE 
                        WHEN (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.variant_id = $2 AND wl.warehouse_id = w.id) > 1 THEN 'DISPERSED'
                        WHEN (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.variant_id = $2 AND wl.warehouse_id = w.id) = 1 THEN 'CONCENTRATED'
                        ELSE 'NO_LOCATION'
                    END as dispersion_status
                FROM warehouses w
                LEFT JOIN stock_by_warehouse sbw ON sbw.warehouse_id = w.id 
                    AND sbw.variant_id = $2 
                    AND sbw.empresa_id = $1
                LEFT JOIN variants v ON v.id = $2
                LEFT JOIN articles a ON v.articleid = a.id
                LEFT JOIN colors c ON v.colorid = c.id
                LEFT JOIN sizes s ON v.sizeid = s.id
                WHERE w.empresa_id = $1
                ORDER BY COALESCE(sbw.quantity, 0) DESC, w.type, w.name
            `;
        }
        else if (itemType === 'INPUT') {
            query_str = `
                SELECT 
                    w.id as warehouse_id,
                    w.name as warehouse_name,
                    w.type as warehouse_type,
                    COALESCE(i.type, 'MP') as article_type, -- MP, SE, PT
                    i.sku as sku,
                    i.name as product_name,
                    COALESCE(sbw.quantity, 0) as stock_quantity,
                    CASE WHEN COALESCE(sbw.quantity, 0) > 0 THEN true ELSE false END as has_stock,
                    -- Ubicaciones físicas (dispersión)
                    (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.input_id = $2 AND wl.warehouse_id = w.id) as locations_count,
                    (SELECT COALESCE(SUM(quantity), 0) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.input_id = $2 AND wl.warehouse_id = w.id) as stock_in_locations,
                    -- Estado de dispersión
                    CASE 
                        WHEN (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.input_id = $2 AND wl.warehouse_id = w.id) > 1 THEN 'DISPERSED'
                        WHEN (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE sl.input_id = $2 AND wl.warehouse_id = w.id) = 1 THEN 'CONCENTRATED'
                        ELSE 'NO_LOCATION'
                    END as dispersion_status
                FROM warehouses w
                LEFT JOIN stock_by_warehouse sbw ON sbw.warehouse_id = w.id 
                    AND sbw.input_id = $2 
                    AND sbw.empresa_id = $1
                LEFT JOIN inputs i ON i.id = $2
                WHERE w.empresa_id = $1
                ORDER BY COALESCE(sbw.quantity, 0) DESC, w.type, w.name
            `;
        }
        else {
            return res.status(400).json({ error: 'Tipo de artículo no reconocido' });
        }
        const result = yield (0, db_1.query)(query_str, params);
        // Calcular totales y resumen
        const totalStock = result.rows.reduce((sum, row) => sum + Number(row.stock_quantity), 0);
        const totalLocations = result.rows.reduce((sum, row) => sum + Number(row.locations_count), 0);
        const hasDispersion = result.rows.some(row => row.dispersion_status === 'DISPERSED');
        res.json({
            items: result.rows,
            summary: {
                total_stock: totalStock,
                total_locations: totalLocations,
                dispersion_detected: hasDispersion,
                article_type: ((_b = result.rows[0]) === null || _b === void 0 ? void 0 : _b.article_type) || 'UNKNOWN',
                sku: ((_c = result.rows[0]) === null || _c === void 0 ? void 0 : _c.sku) || 'N/A'
            }
        });
    }
    catch (err) {
        console.error('ITEM LOCATIONS ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET: Análisis global de stock por tipo de artículo (MP/SE/PT) con dispersión WMS
router.get('/stock-by-type', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { articleType } = req.query; // 'MP', 'SE', 'PT'
    try {
        let query_str = `
            SELECT 
                sbw.warehouse_id,
                w.name as warehouse_name,
                w.type as warehouse_type,
                CASE 
                    WHEN i.id IS NOT NULL THEN COALESCE(i.type, 'MP')
                    WHEN v.id IS NOT NULL THEN 
                        CASE 
                            WHEN w.type = 'Ventas' THEN 'PT'
                            WHEN w.type = 'Producción' THEN 'SE'
                            ELSE 'UNKNOWN'
                        END
                    ELSE 'UNKNOWN'
                END as article_type,
                COALESCE(v.barcode, i.sku, 'N/A') as sku,
                COALESCE(a.name || ' - ' || c.name || ' (' || s.code || ')', i.name) as product_name,
                sbw.variant_id,
                sbw.input_id,
                sbw.quantity as stock_in_warehouse,
                (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE 
                    (sl.variant_id = sbw.variant_id OR sl.input_id = sbw.input_id) 
                    AND wl.warehouse_id = sbw.warehouse_id) as locations_count,
                (SELECT COALESCE(SUM(quantity), 0) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE 
                    (sl.variant_id = sbw.variant_id OR sl.input_id = sbw.input_id) 
                    AND wl.warehouse_id = sbw.warehouse_id) as stock_in_locations,
                CASE 
                    WHEN (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE 
                        (sl.variant_id = sbw.variant_id OR sl.input_id = sbw.input_id) 
                        AND wl.warehouse_id = sbw.warehouse_id) > 1 THEN 'DISPERSED'
                    WHEN (SELECT COUNT(*) FROM stock_by_location sl JOIN warehouse_locations wl ON sl.location_id = wl.id WHERE 
                        (sl.variant_id = sbw.variant_id OR sl.input_id = sbw.input_id) 
                        AND wl.warehouse_id = sbw.warehouse_id) = 1 THEN 'CONCENTRATED'
                    ELSE 'NO_LOCATION'
                END as dispersion_status
            FROM stock_by_warehouse sbw
            LEFT JOIN warehouses w ON sbw.warehouse_id = w.id
            LEFT JOIN variants v ON sbw.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN inputs i ON sbw.input_id = i.id
            WHERE sbw.empresa_id = $1
        `;
        const params = [empresaId];
        if (articleType) {
            query_str += ` AND (i.type = $${params.length + 1} 
                OR (i.type IS NULL AND w.type = CASE 
                    WHEN $${params.length + 1} = 'PT' THEN 'Ventas'
                    WHEN $${params.length + 1} = 'SE' THEN 'Producción'
                    ELSE 'UNKNOWN'
                END))`;
            params.push(articleType);
        }
        query_str += ` ORDER BY article_type, sku, w.type`;
        const result = yield (0, db_1.query)(query_str, params);
        // Calcular resumen
        const summary = {
            total_items: result.rows.length,
            total_stock: result.rows.reduce((sum, row) => sum + Number(row.stock_in_warehouse), 0),
            total_locations: result.rows.reduce((sum, row) => sum + Number(row.locations_count), 0),
            dispersion_count: result.rows.filter(row => row.dispersion_status === 'DISPERSED').length,
            by_type: {
                MP: result.rows.filter(r => r.article_type === 'MP').length,
                SE: result.rows.filter(r => r.article_type === 'SE').length,
                PT: result.rows.filter(r => r.article_type === 'PT').length
            }
        };
        res.json({
            items: result.rows,
            summary
        });
    }
    catch (err) {
        console.error('STOCK BY TYPE ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET: Obtener stock por ubicación (WMS) para un ítem en un depósito
router.get('/stock-by-location', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { itemType, itemId, warehouseId } = req.query;
    if (!itemType || !itemId || !warehouseId) {
        return res.status(400).json({ error: 'itemType, itemId y warehouseId son requeridos' });
    }
    try {
        const isVariant = itemType === 'VARIANT';
        const result = yield (0, db_1.query)(`
            SELECT 
                wl.id as location_id,
                wl.code,
                wl.name as location_name,
                wl.description,
                COALESCE(sbl.quantity, 0) as quantity
            FROM warehouse_locations wl
            LEFT JOIN stock_by_location sbl ON sbl.location_id = wl.id 
                AND ${isVariant ? 'sbl.variant_id' : 'sbl.input_id'} = $3::int
                AND sbl.empresa_id = $1
            WHERE wl.empresa_id = $1 AND wl.warehouse_id = $2::int
            ORDER BY wl.code
        `, [empresaId, warehouseId, itemId]);
        res.json({
            items: result.rows,
            total_stock: result.rows.reduce((sum, r) => sum + Number(r.quantity), 0)
        });
    }
    catch (err) {
        console.error('STOCK BY LOCATION ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET: Obtener todas las ubicaciones (para selector manual)
router.get('/locations', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)(`
            SELECT 
                wl.id,
                wl.code,
                wl.description,
                w.name as warehouse_name,
                w.type as warehouse_type
            FROM warehouse_locations wl
            JOIN warehouses w ON wl.warehouse_id = w.id
            WHERE wl.empresa_id = $1
            ORDER BY w.name, wl.code
        `, [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        console.error('LOCATIONS ERROR:', err);
        res.status(500).json({ error: 'Error interno del servidor', details: err.message });
    }
}));
router.get('/valuation', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)(`
            SELECT 
                w.type as warehouse_type,
                w.name as warehouse_name,
                COALESCE(SUM(sbw.quantity * COALESCE(v.costo_reposicion, v.production_cost, i.cost, 0)), 0) as total_value
            FROM stock_by_warehouse sbw
            JOIN warehouses w ON sbw.warehouse_id = w.id
            LEFT JOIN variants v ON sbw.variant_id = v.id
            LEFT JOIN inputs i ON sbw.input_id = i.id
            WHERE sbw.empresa_id = $1
            GROUP BY w.type, w.name
        `, [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        console.error('VALUATION ERROR:', err);
        res.status(500).json({ error: 'Error interno del servidor', details: err.message });
    }
}));
// GET: Sugerir ubicación WMS para colocar un ítem en un depósito
router.get('/suggest-placement', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { itemType, itemId, warehouseId } = req.query;
    if (!itemType || !itemId || !warehouseId) {
        return res.status(400).json({ error: 'itemType, itemId y warehouseId son requeridos' });
    }
    try {
        const isVariant = itemType === 'VARIANT';
        const idField = isVariant ? 'variant_id' : 'input_id';
        // Verificar si el depósito tiene ubicaciones
        const locCount = yield (0, db_1.query)(`
            SELECT COUNT(*) as cnt FROM warehouse_locations 
            WHERE empresa_id = $1 AND warehouse_id = $2::int
        `, [empresaId, warehouseId]);
        // Si no tiene ubicaciones y usa WMS, auto-generar con el layout del depósito
        if (parseInt(locCount.rows[0].cnt) === 0) {
            const whConfig = yield (0, db_1.query)(`
                SELECT aisles_count, sections_count, levels_count 
                FROM warehouses WHERE id = $1::int AND empresa_id = $2
            `, [warehouseId, empresaId]);
            const aisles = ((_b = whConfig.rows[0]) === null || _b === void 0 ? void 0 : _b.aisles_count) || 2;
            const sections = ((_c = whConfig.rows[0]) === null || _c === void 0 ? void 0 : _c.sections_count) || 5;
            const levels = ((_d = whConfig.rows[0]) === null || _d === void 0 ? void 0 : _d.levels_count) || 2;
            yield (0, db_1.query)(`
                INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord, status)
                SELECT $1, $2::int, 
                    'P' || chr(65 + y.y) || '-C' || (x.x + 1) || '-L' || z.z,
                    'Pasillo ' || chr(65 + y.y) || ' - Columna ' || (x.x + 1) || ' - Nivel ' || z.z,
                    x.x, y.y, z.z, 'active'
                FROM generate_series(0, $3::int - 1) as y(y)
                CROSS JOIN generate_series(0, $4::int - 1) as x(x)
                CROSS JOIN generate_series(0, $5::int - 1) as z(z)
                ON CONFLICT DO NOTHING
            `, [empresaId, warehouseId, aisles, sections, levels]);
        }
        // Ahora obtener ubicaciones con stock del artículo
        const result = yield (0, db_1.query)(`
            SELECT 
                wl.id as location_id,
                wl.code,
                wl.name as location_name,
                COALESCE(sbl.quantity, 0) as current_quantity,
                CASE WHEN COALESCE(sbl.quantity, 0) > 0 THEN 'EXISTING' ELSE 'EMPTY' END as suggestion_type
            FROM warehouse_locations wl
            LEFT JOIN stock_by_location sbl ON sbl.location_id = wl.id 
                AND sbl.${idField} = $3::int
                AND sbl.empresa_id = $1
                AND sbl.quantity > 0
            WHERE wl.warehouse_id = $2::int
              AND wl.empresa_id = $1
            ORDER BY 
                CASE WHEN COALESCE(sbl.quantity, 0) > 0 THEN 0 ELSE 1 END,
                wl.code
        `, [empresaId, warehouseId, itemId]);
        const existing = result.rows.filter((r) => r.suggestion_type === 'EXISTING');
        const empty = result.rows.filter((r) => r.suggestion_type === 'EMPTY');
        res.json({
            suggestions: result.rows,
            has_existing: existing.length > 0,
            has_empty: empty.length > 0,
            message: result.rows.length === 0
                ? 'No hay ubicaciones configuradas en este depósito.'
                : existing.length > 0
                    ? `El artículo ya está en ${existing.length} ubicación(es). Se sugiere consolidar en las existentes.`
                    : `Hay ${empty.length} ubicación(es) disponible(s). Seleccione una para colocar el stock.`
        });
    }
    catch (err) {
        console.error('SUGGEST PLACEMENT ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// GET: Listar tareas de picking
router.get('/picking-tasks', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { status } = req.query;
    try {
        let whereClause = 'WHERE pt.empresa_id = $1';
        const params = [empresaId];
        if (status) {
            params.push(status);
            whereClause += ` AND pt.status = $2`;
        }
        const result = yield (0, db_1.query)(`
            SELECT 
                pt.*,
                COALESCE((SELECT a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')' FROM variants v JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE v.id = pt.item_id), (SELECT i.name FROM inputs i WHERE i.id = pt.item_id), 'Desconocido') as item_name,
                (SELECT w.name FROM warehouses w WHERE w.id = pt.source_warehouse_id) as source_warehouse_name,
                (SELECT w.name FROM warehouses w WHERE w.id = pt.target_warehouse_id) as target_warehouse_name,
                (SELECT wl.code FROM warehouse_locations wl WHERE wl.id = pt.source_location_id) as source_location_code,
                (SELECT wl.code FROM warehouse_locations wl WHERE wl.id = pt.target_location_id) as target_location_code,
                (SELECT wl.code FROM warehouse_locations wl WHERE wl.id = pt.suggested_location_id) as suggested_location_code,
                (SELECT realname FROM users WHERE id = pt.assigned_to) as assigned_name
            FROM picking_tasks pt
            ${whereClause}
            ORDER BY pt.created_at DESC
        `, params);
        res.json(result.rows);
    }
    catch (err) {
        console.error('PICKING TASKS ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
// PATCH: Completar tarea de picking
router.patch('/picking-tasks/:id/complete', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const userId = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.id) || 1;
    const { id } = req.params;
    try {
        // Obtener la tarea
        const taskRes = yield (0, db_1.query)(`SELECT * FROM picking_tasks WHERE id = $1 AND empresa_id = $2`, [id, empresaId]);
        if (taskRes.rows.length === 0) {
            return res.status(404).json({ error: 'Tarea de picking no encontrada' });
        }
        const task = taskRes.rows[0];
        yield (0, db_1.query)('BEGIN');
        // Ejecutar transferencia de stock
        yield (0, db_1.query)("SELECT move_stock($1::int, $2::int, $3::int, $4::numeric, $5::int, $6::int, $7::int, $8::varchar, $9::varchar)", [
            empresaId,
            task.item_type === 'VARIANT' ? task.item_id : null,
            task.item_type === 'INPUT' ? task.item_id : null,
            task.quantity,
            task.source_warehouse_id,
            task.target_warehouse_id,
            userId,
            task.notes || 'Picking completado',
            task.ref_id
        ]);
        // Actualizar stock_by_location fuente
        if (task.source_location_id) {
            yield (0, db_1.query)(`
                INSERT INTO stock_by_location (empresa_id, location_id, variant_id, input_id, quantity, updated_at)
                VALUES ($1, $2, $3, $4, $5, NOW())
                ON CONFLICT (location_id, variant_id, input_id)
                DO UPDATE SET quantity = stock_by_location.quantity + $5, updated_at = NOW()
            `, [
                empresaId, task.source_location_id,
                task.item_type === 'VARIANT' ? task.item_id : null,
                task.item_type === 'INPUT' ? task.item_id : null,
                -Number(task.quantity)
            ]);
        }
        // Actualizar stock_by_location destino
        if (task.target_location_id) {
            yield (0, db_1.query)(`
                INSERT INTO stock_by_location (empresa_id, location_id, variant_id, input_id, quantity, updated_at)
                VALUES ($1, $2, $3, $4, $5, NOW())
                ON CONFLICT (location_id, variant_id, input_id)
                DO UPDATE SET quantity = stock_by_location.quantity + $5, updated_at = NOW()
            `, [
                empresaId, task.target_location_id,
                task.item_type === 'VARIANT' ? task.item_id : null,
                task.item_type === 'INPUT' ? task.item_id : null,
                Number(task.quantity)
            ]);
        }
        // Registrar movimientos
        yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, type, direction, quantity, variant_id, input_id, document, notes, warehouse_id, location_id)
                     VALUES ($1, $2, 'TRANSFERENCIA', 'OUT', $3, $4, $5, $6, $7, $8, $9)`, [empresaId, userId, task.quantity,
            task.item_type === 'VARIANT' ? task.item_id : null,
            task.item_type === 'INPUT' ? task.item_id : null,
            task.ref_id,
            `Picking: salida por transferencia a dep. ${task.target_warehouse_id}`,
            task.source_warehouse_id, task.source_location_id || null]);
        yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, type, direction, quantity, variant_id, input_id, document, notes, warehouse_id, location_id)
                     VALUES ($1, $2, 'TRANSFERENCIA', 'IN', $3, $4, $5, $6, $7, $8, $9)`, [empresaId, userId, task.quantity,
            task.item_type === 'VARIANT' ? task.item_id : null,
            task.item_type === 'INPUT' ? task.item_id : null,
            task.ref_id,
            `Picking: entrada por transferencia desde dep. ${task.source_warehouse_id}`,
            task.target_warehouse_id, task.target_location_id || null]);
        // Marcar tarea como completada
        yield (0, db_1.query)(`UPDATE picking_tasks SET status = 'COMPLETADA', completed_at = NOW(), assigned_to = COALESCE(assigned_to, $2) WHERE id = $1`, [id, userId]);
        yield (0, db_1.query)('COMMIT');
        res.json({ success: true, message: 'Picking completado y stock actualizado' });
    }
    catch (err) {
        yield (0, db_1.query)('ROLLBACK');
        console.error('PICKING COMPLETE ERROR:', err);
        res.status(500).json({ error: err.message });
    }
}));
exports.default = router;
