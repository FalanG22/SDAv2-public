import { Router, Request, Response } from 'express';
import pool, { query } from '../db';
import { createElectronicInvoice } from '../utils/afipHelper';
import {
    OPEN_SALE_ORDER_STATUSES_SQL,
    openOrderCommittedQtySubquery,
    openOrderCommittedQtySubqueryExcluding,
} from '../utils/saleOrderStockSql';
import { assignSerialsForOrder, consumeSerialsForSale } from '../utils/serialAssignmentHelper';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

type DbClient = { query: (text: string, params?: any[]) => Promise<any> };

async function ensureSalesOrderStockSchema(db: DbClient = { query }) {
    await db.query('ALTER TABLE sale_order_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id)');
    await db.query('ALTER TABLE sale_orders ADD COLUMN IF NOT EXISTS dispatch_warehouse_id INTEGER REFERENCES warehouses(id)');
    await db.query('ALTER TABLE stock_reservations ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id)');
    await db.query(`
        UPDATE sale_order_items soi SET warehouse_id = so.dispatch_warehouse_id
        FROM sale_orders so
        WHERE soi.order_id = so.id
          AND soi.warehouse_id IS NULL
          AND so.dispatch_warehouse_id IS NOT NULL
    `);
}

async function syncVariantStockReserved(variantId: number, db: DbClient = { query }) {
    await db.query(
        `UPDATE variants SET stock_reserved = COALESCE((
            SELECT SUM(quantity) FROM stock_reservations
            WHERE variant_id = $1 AND status = 'active'
        ), 0) WHERE id = $1`,
        [variantId]
    );
}

/** Cantidad comprometida en un depósito por pedidos abiertos (fuente de verdad para disponible) */
async function getVariantWarehouseCommitted(
    empresaId: number,
    variantId: number,
    warehouseId: number,
    db: DbClient = { query }
): Promise<number> {
    const res = await db.query(
        `SELECT (${openOrderCommittedQtySubquery('$2', '$1', '$3')}) AS qty`,
        [empresaId, variantId, warehouseId]
    );
    return Number(res.rows[0]?.qty || 0);
}

async function getVariantWarehouseCommittedExcludingOrder(
    empresaId: number,
    variantId: number,
    warehouseId: number,
    excludeOrderId: number,
    db: DbClient = { query }
): Promise<number> {
    const res = await db.query(
        `SELECT (${openOrderCommittedQtySubqueryExcluding('$2', '$1', '$3', '$4')}) AS qty`,
        [empresaId, variantId, warehouseId, excludeOrderId]
    );
    return Number(res.rows[0]?.qty || 0);
}

const EDITABLE_ORDER_STATUSES = ['pending', 'confirmed'];

async function getOrderLogisticsRoute(empresaId: number, orderId: number, db: DbClient = { query }) {
    const res = await db.query(
        `SELECT lr.id, lr.status
         FROM logistics_route_items lri
         JOIN logistics_routes lr ON lr.id = lri.route_id
         WHERE lri.sale_order_id = $1 AND lr.empresa_id = $2
           AND lr.status NOT IN ('cancelled', 'completed')
         ORDER BY lr.id DESC
         LIMIT 1`,
        [orderId, empresaId]
    );
    return res.rows[0] || null;
}

async function getOrderEditLock(empresaId: number, order: { id: number; status: string }, db: DbClient = { query }) {
    if (!EDITABLE_ORDER_STATUSES.includes(order.status)) {
        const labels: Record<string, string> = {
            picked: 'El pedido ya fue preparado en depósito. Cancelá con reversa de picking si corresponde.',
            invoiced: 'El pedido ya está facturado.',
            cancelled: 'El pedido está cancelado.',
            completed: 'El pedido está completado.',
            shipped: 'El pedido ya fue despachado.',
        };
        return {
            editable: false,
            lock_reason: labels[order.status] || `Estado "${order.status}" no permite modificaciones.`,
            logistics_route_id: null,
            logistics_route_status: null,
        };
    }

    const pickedRes = await db.query(
        `SELECT 1 FROM sale_order_items
         WHERE order_id = $1 AND empresa_id = $2 AND COALESCE(picked_quantity, 0) > 0
         LIMIT 1`,
        [order.id, empresaId]
    );
    if (pickedRes.rows.length > 0) {
        return {
            editable: false,
            lock_reason: 'Hay ítems con picking parcial. Cancelá el pedido para revertir la preparación.',
            logistics_route_id: null,
            logistics_route_status: null,
        };
    }

    const route = await getOrderLogisticsRoute(empresaId, order.id, db);
    if (route) {
        return {
            editable: false,
            lock_reason: `El pedido está en la Hoja de Ruta #${route.id}. Quitelo de la ruta en el TMS antes de modificar.`,
            logistics_route_id: route.id,
            logistics_route_status: route.status,
        };
    }

    return { editable: true, lock_reason: null, logistics_route_id: null, logistics_route_status: null };
}

async function reversePickingForOrder(
    empresaId: number,
    orderId: number,
    userId: number,
    db: DbClient = { query }
) {
    const movements = await db.query(
        `SELECT DISTINCT im.variant_id, im.quantity::numeric AS quantity,
                (regexp_match(im.notes, 'Extracción WMS \\(([^)]+)\\)'))[1] AS loc_code
         FROM inventory_movements im
         LEFT JOIN logistics_route_items lri ON lri.sale_order_id = $3
         WHERE im.empresa_id = $1
           AND im.type = 'sale'
           AND im.direction = 'out'
           AND im.variant_id IS NOT NULL
           AND (
             im.notes LIKE $2
             OR (lri.route_id IS NOT NULL AND im.notes LIKE '%Picking Hoja de Ruta #' || lri.route_id::text || '%')
           )`,
        [empresaId, `%Picking Pedido #${orderId}%`, orderId]
    );

    for (const mov of movements.rows) {
        const qty = Number(mov.quantity);
        if (!qty || qty <= 0 || !mov.loc_code) continue;

        const locRes = await db.query(
            `SELECT id FROM warehouse_locations WHERE empresa_id = $1 AND code = $2 LIMIT 1`,
            [empresaId, mov.loc_code]
        );
        if (locRes.rows.length === 0) continue;

        const locationId = locRes.rows[0].id;
        await db.query(
            `INSERT INTO stock_by_location (empresa_id, location_id, variant_id, input_id, quantity, updated_at)
             VALUES ($1, $2, $3, NULL, $4, NOW())
             ON CONFLICT (location_id, variant_id, input_id)
             DO UPDATE SET quantity = stock_by_location.quantity + $4, updated_at = NOW()`,
            [empresaId, locationId, mov.variant_id, qty]
        );

        await db.query(
            `INSERT INTO inventory_movements (empresa_id, user_id, variant_id, type, direction, quantity, notes, location_id)
             VALUES ($1, $2, $3, 'unpick', 'in', $4, $5, $6)`,
            [
                empresaId,
                userId,
                mov.variant_id,
                qty,
                `Reversa picking: cancelación pedido #${orderId} → ubicación ${mov.loc_code}`,
                locationId,
            ]
        );
    }

    await db.query(
        `UPDATE sale_order_items SET picked_quantity = 0 WHERE order_id = $1 AND empresa_id = $2`,
        [orderId, empresaId]
    );
}

async function reserveOrderItemStock(
    db: DbClient,
    empresaId: number,
    orderId: number,
    variantId: number,
    quantity: number,
    warehouseId: number
) {
    await db.query(
        `INSERT INTO stock_reservations (empresa_id, variant_id, order_type, order_id, quantity, status, warehouse_id)
         VALUES ($1, $2, 'sale_order', $3, $4, 'active', $5)`,
        [empresaId, variantId, orderId, quantity, warehouseId]
    ).catch(async (err: any) => {
        if (!err?.message?.includes('warehouse_id')) throw err;
        await db.query(
            `INSERT INTO stock_reservations (empresa_id, variant_id, order_type, order_id, quantity, status)
             VALUES ($1, $2, 'sale_order', $3, $4, 'active')`,
            [empresaId, variantId, orderId, quantity]
        );
    });
    await syncVariantStockReserved(variantId, db);
}

async function resolveWarehouseId(empresaId: number, preferredId?: number | null): Promise<number> {
    if (preferredId) {
        const check = await query(
            'SELECT id FROM warehouses WHERE id = $1 AND empresa_id = $2',
            [preferredId, empresaId]
        );
        if (check.rows.length > 0) return preferredId;
    }
    const whRes = await query(`SELECT COALESCE(
        (SELECT w.id FROM warehouses w WHERE w.empresa_id = $1 AND w.uses_wms = TRUE ORDER BY CASE WHEN w.name LIKE '%Principal%' THEN 1 ELSE 2 END LIMIT 1),
        (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)
    ) as wh_id`, [empresaId]);
    return whRes.rows[0]?.wh_id || 1;
}

async function getVariantWarehousePhysical(empresaId: number, variantId: number, warehouseId: number): Promise<number> {
    const res = await query(
        `SELECT COALESCE(quantity, 0) as qty FROM stock_by_warehouse
         WHERE empresa_id = $1 AND variant_id = $2 AND warehouse_id = $3`,
        [empresaId, variantId, warehouseId]
    );
    return Number(res.rows[0]?.qty || 0);
}

async function getVariantWarehouseAvailable(
    empresaId: number,
    variantId: number,
    warehouseId: number,
    db: DbClient = { query }
): Promise<number> {
    const physical = await getVariantWarehousePhysical(empresaId, variantId, warehouseId);
    const committed = await getVariantWarehouseCommitted(empresaId, variantId, warehouseId, db);
    return Math.max(0, physical - committed);
}

async function releaseOrderReservations(empresaId: number, orderId: number, db: DbClient = { query }) {
    const items = await db.query(
        `SELECT DISTINCT variant_id FROM sale_order_items
         WHERE order_id = $1 AND empresa_id = $2 AND variant_id IS NOT NULL`,
        [orderId, empresaId]
    );
    await db.query(
        `UPDATE stock_reservations SET status = 'cancelled'
         WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active'`,
        [empresaId, orderId]
    );
    for (const row of items.rows) {
        await syncVariantStockReserved(row.variant_id, db);
    }
}

async function orderHasActiveReservations(empresaId: number, orderId: number): Promise<boolean> {
    const res = await query(
        `SELECT 1 FROM stock_reservations
         WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active' LIMIT 1`,
        [empresaId, orderId]
    );
    return res.rows.length > 0;
}

/* ─────────────────────────────────────────────────────────────────
   📋 PEDIDOS DE CLIENTES (SALES ORDERS)
   ───────────────────────────────────────────────────────────────── */

// Listar pedidos
router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { status, unplanned } = req.query;
    try {
        let sql = `
            SELECT so.*, c.name as customer_name, c.taxid as customer_taxid,
                   TRIM(COALESCE(c.address, '') || ' ' || COALESCE(c.house_number, '') || (CASE WHEN c.city IS NOT NULL THEN ', ' || c.city ELSE '' END)) as customer_address, 
                   c.phone as customer_phone, c.city as customer_city,
                   c.latitud, c.longitud,
                   u.realname as created_by_name,
                   s.docnumber as invoice_number
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            LEFT JOIN users u ON so.created_by = u.id
            LEFT JOIN sales s ON so.sale_id = s.id
            WHERE so.empresa_id = $1`;
        const params: any[] = [empresaId];
        let paramIndex = 2;

        if (status) {
            const statusArray = (status as string).split(',');
            if (statusArray.length > 1) {
                sql += ` AND so.status = ANY($${paramIndex}::text[])`;
                params.push(statusArray);
                paramIndex++;
            } else {
                sql += ` AND so.status = $${paramIndex}`;
                params.push(status);
                paramIndex++;
            }
        }

        if (unplanned === 'true') {
            sql += ` AND NOT EXISTS (
                SELECT 1 FROM logistics_route_items lri
                JOIN logistics_routes lr ON lri.route_id = lr.id
                WHERE lri.sale_order_id = so.id AND lr.status NOT IN ('cancelled')
            )`;
        }

        sql += ` ORDER BY so.created_at DESC`;

        const result = await query(sql, params);

        // Geocode any customers missing lat/lng using Georef API (Argentina's official geocoder)
        const axios = require('axios');
        const enrichedRows = await Promise.all(result.rows.map(async (row: any) => {
            const latNum = row.latitud ? parseFloat(String(row.latitud)) : NaN;
            const lngNum = row.longitud ? parseFloat(String(row.longitud)) : NaN;
            const hasValidCoords = !isNaN(latNum) && !isNaN(lngNum) && 
                                   Math.abs(latNum) <= 90 && Math.abs(lngNum) <= 180;
            
            if (!hasValidCoords && row.customer_address && row.customer_address.trim().length > 5) {
                try {
                    const geoUrl = `https://apis.datos.gob.ar/georef/api/direcciones?direccion=${encodeURIComponent(row.customer_address)}&max=1`;
                    const geoRes = await axios.get(geoUrl, { timeout: 4000 });
                    if (geoRes.data?.resultados?.length > 0) {
                        const loc = geoRes.data.resultados[0];
                        if (loc.ubicacion) {
                            row.latitud = loc.ubicacion.lat;
                            row.longitud = loc.ubicacion.lon;
                            // Persist to DB
                            await query('UPDATE customers SET latitud = $1, longitud = $2 WHERE id = $3', 
                                [loc.ubicacion.lat, loc.ubicacion.lon, row.customer_id]);
                        }
                    }
                } catch (geoErr: any) {
                    // Log but don't fail the request
                    if (process.env.NODE_ENV === 'development') {
                        console.warn(`[GEOCODE] Failed for order ${row.id}: ${geoErr.message}`);
                    }
                }
            }
            return row;
        }));

        res.json(enrichedRows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener pedidos' });
    }
});

// Obtener detalle de un pedido
router.get('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const order = await query(`
            SELECT so.*, c.name as customer_name, c.taxid as customer_taxid,
                   TRIM(COALESCE(c.address, '') || ' ' || COALESCE(c.house_number, '') || (CASE WHEN c.city IS NOT NULL THEN ', ' || c.city ELSE '' END)) as customer_address, 
                   c.phone as customer_phone,
                   s.docnumber as invoice_number
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            LEFT JOIN sales s ON so.sale_id = s.id
            WHERE so.id = $1 AND so.empresa_id = $2
        `, [id, empresaId]);

        if (order.rows.length === 0) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }

        const itemsSqlWithWarehouse = `
            SELECT soi.*, 
                   COALESCE(v.barcode, a.sku) as sku,
                   a.sku as article_sku,
                   a.name as article_name, 
                   c.name as color_name, c.code as color_code, sz.code as size_code,
                   w.name as warehouse_name,
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $2), 0) - COALESCE(v.stock_reserved, 0) as stock_available,
                   loc.aisle, loc.bay, loc.level, loc.code as location_code
            FROM sale_order_items soi
            LEFT JOIN variants v ON soi.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN warehouses w ON soi.warehouse_id = w.id
            LEFT JOIN LATERAL (
                SELECT wl.x_coord as aisle, wl.y_coord as bay, wl.z_coord as level, wl.code 
                FROM stock_by_location sl
                JOIN warehouse_locations wl ON sl.location_id = wl.id
                WHERE sl.variant_id = v.id AND sl.quantity > 0 AND sl.empresa_id = $2
                ORDER BY sl.quantity DESC 
                LIMIT 1
            ) loc ON true
            WHERE soi.order_id = $1 AND soi.empresa_id = $2`;

        const itemsSqlLegacy = `
            SELECT soi.*, 
                   COALESCE(v.barcode, a.sku) as sku,
                   a.sku as article_sku,
                   a.name as article_name, 
                   c.name as color_name, c.code as color_code, sz.code as size_code,
                   NULL::text as warehouse_name,
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $2), 0) - COALESCE(v.stock_reserved, 0) as stock_available,
                   loc.aisle, loc.bay, loc.level, loc.code as location_code
            FROM sale_order_items soi
            LEFT JOIN variants v ON soi.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN LATERAL (
                SELECT wl.x_coord as aisle, wl.y_coord as bay, wl.z_coord as level, wl.code 
                FROM stock_by_location sl
                JOIN warehouse_locations wl ON sl.location_id = wl.id
                WHERE sl.variant_id = v.id AND sl.quantity > 0 AND sl.empresa_id = $2
                ORDER BY sl.quantity DESC 
                LIMIT 1
            ) loc ON true
            WHERE soi.order_id = $1 AND soi.empresa_id = $2`;

        let items;
        try {
            items = await query(itemsSqlWithWarehouse, [id, empresaId]);
        } catch (itemsErr: any) {
            if (itemsErr?.message?.includes('warehouse_id')) {
                items = await query(itemsSqlLegacy, [id, empresaId]);
            } else {
                throw itemsErr;
            }
        }

        res.json({
            ...order.rows[0],
            items: items.rows,
            ...(await getOrderEditLock(empresaId, order.rows[0])),
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener detalle del pedido' });
    }
});

// Crear pedido - WMS VERSION
router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id;
    const { customer_id, notes, items, payment_method, dispatch_warehouse_id } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'El pedido debe incluir al menos un artículo' });
    }

    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        const db = { query: (text: string, params?: any[]) => client.query(text, params) };
        await ensureSalesOrderStockSchema(db);
        
        // Calculate total and validate stock using WMS architecture
        let total = 0;
        const itemsWithPrice: any[] = [];
        
        for (const item of items) {
            const variantRes = await db.query(
                `SELECT 
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity,
                    COALESCE(v.stock_reserved, 0) as stock_reserved, 
                    (SELECT price FROM prices WHERE variantid = v.id AND empresa_id = $2 LIMIT 1) as "dbPrice",
                    a.comportamiento, a.isservice
                 FROM variants v 
                 JOIN articles a ON v.articleid = a.id
                 WHERE v.id = $1 AND v.empresa_id = $2`,
                [item.variant_id, empresaId]
            );
            
            if (variantRes.rows.length === 0) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: `Variante ${item.variant_id} no encontrada` });
            }
            
            const v = variantRes.rows[0];
            const isService = v.comportamiento === 'Servicio' || v.isservice === true;
            const qty = Number(item.quantity);
            if (!qty || qty <= 0) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Cantidad inválida en uno de los ítems' });
            }

            const warehouseId = item.warehouse_id ?? dispatch_warehouse_id ?? null;
            if (!isService) {
                if (!warehouseId) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({ error: 'Debe indicar el depósito de despacho para cada artículo' });
                }
                const physical = await getVariantWarehousePhysical(empresaId, item.variant_id, warehouseId);
                const committed = await getVariantWarehouseCommitted(empresaId, item.variant_id, warehouseId, db);
                const available = Math.max(0, physical - committed);
                if (available < qty) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({
                        error: `Stock disponible insuficiente en el depósito. Físico: ${physical}, reservado: ${committed}, disponible: ${available}, solicitado: ${qty}`
                    });
                }
            }

            const unitPrice = item.unit_price !== undefined ? item.unit_price : (v.dbPrice || 0);
            const subtotal = qty * unitPrice;
            total += subtotal;
            
            itemsWithPrice.push({
                variant_id: item.variant_id,
                quantity: qty,
                unit_price: unitPrice,
                subtotal: subtotal,
                warehouse_id: isService ? null : warehouseId,
                stock_available: v.stock_quantity - (v.stock_reserved || 0),
                is_service: isService
            });
        }

        const uniqueWarehouses = [...new Set(itemsWithPrice.map(i => i.warehouse_id).filter(Boolean))];
        const orderDispatchWh =
            uniqueWarehouses.length === 1
                ? uniqueWarehouses[0]
                : (dispatch_warehouse_id || itemsWithPrice.find((i) => i.warehouse_id)?.warehouse_id || null);
        
        // Create order
        const orderResult = await db.query(`
            INSERT INTO sale_orders (empresa_id, customer_id, total, notes, created_by, status, payment_method, dispatch_warehouse_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *
        `, [empresaId, customer_id || null, total, notes, userId, 'confirmed', payment_method || null, orderDispatchWh]);
        
        const orderId = orderResult.rows[0].id;
        
        // Crear ítems y reservar stock (físico intacto hasta facturar)
        for (const item of itemsWithPrice) {
            if (!item.is_service && !item.warehouse_id) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Depósito obligatorio para reservar stock del artículo' });
            }

            await db.query(`
                INSERT INTO sale_order_items (empresa_id, order_id, variant_id, quantity, unit_price, subtotal, warehouse_id)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [empresaId, orderId, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.warehouse_id]);
            
            if (!item.is_service && item.warehouse_id) {
                await reserveOrderItemStock(db, empresaId, orderId, item.variant_id, item.quantity, item.warehouse_id);
            }
        }

        await db.query(`
            UPDATE sale_orders SET dispatch_warehouse_id = COALESCE(dispatch_warehouse_id, $1)
            WHERE id = $2 AND empresa_id = $3
        `, [orderDispatchWh, orderId, empresaId]);

        const stockDebug: any[] = [];
        for (const item of itemsWithPrice.filter((i) => !i.is_service && i.warehouse_id)) {
            const physical = await getVariantWarehousePhysical(empresaId, item.variant_id, item.warehouse_id);
            const committed = await getVariantWarehouseCommitted(empresaId, item.variant_id, item.warehouse_id, db);
            stockDebug.push({
                variant_id: item.variant_id,
                warehouse_id: item.warehouse_id,
                physical,
                committed,
                available: Math.max(0, physical - committed),
            });
        }
        
        await client.query('COMMIT');
        res.status(201).json({
            id: orderId,
            message: 'Pedido creado y stock reservado',
            stock: stockDebug,
        });
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error('[SALES ORDER ERROR]:', err);
        res.status(500).json({ error: 'Error al crear pedido', details: err.message });
    } finally {
        client.release();
    }
});

// Confirmar pedido (pasarlo de pending a confirmed)
router.put('/:id/confirm', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    
    try {
        await query('BEGIN');
        
        const orderData = await query(
            'SELECT * FROM sale_orders WHERE id = $1 AND empresa_id = $2',
            [id, empresaId]
        );
        
        if (orderData.rows.length === 0) {
            await query('ROLLBACK');
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        
        const order = orderData.rows[0];
        if (order.status !== 'pending') {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'Solo se pueden confirmar pedidos en estado pendiente' });
        }
        
        // Obtener items y validar stock
        const items = await query(
            'SELECT * FROM sale_order_items WHERE order_id = $1',
            [id]
        );
        
        // Solo cambia estado operativo; el stock físico se descuenta al facturar
        const hasActive = await orderHasActiveReservations(empresaId, Number(id));
        if (!hasActive) {
            for (const item of items.rows) {
                if (!item.warehouse_id) continue;
                const available = await getVariantWarehouseAvailable(empresaId, item.variant_id, item.warehouse_id);
                if (available < Number(item.quantity)) {
                    await query('ROLLBACK');
                    return res.status(400).json({
                        error: `Stock disponible insuficiente para confirmar el pedido (variante ${item.variant_id})`
                    });
                }
            }
        }
        
        const updatedOrder = await query(`
            UPDATE sale_orders SET status = 'confirmed', confirmed_at = NOW() 
            WHERE id = $1 RETURNING *
        `, [id]);
        
        // Auto-asignar seriales por FIFO para items trazables
        try {
            await assignSerialsForOrder(empresaId, Number(id));
        } catch (e: any) {
            console.warn('[confirm] Error auto-asignando seriales:', e.message);
        }

        await query('COMMIT');
        res.json(updatedOrder.rows[0]);
    } catch (err: any) {
        await query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al confirmar pedido' });
    }
});

// Cancelar pedido
router.put('/:id/cancel', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const db = { query: (text: string, params?: any[]) => client.query(text, params) };

        const orderData = await db.query(
            'SELECT * FROM sale_orders WHERE id = $1 AND empresa_id = $2',
            [id, empresaId]
        );
        
        if (orderData.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        
        const order = orderData.rows[0];
        if (['completed', 'cancelled', 'invoiced'].includes(order.status)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'No se puede cancelar el pedido en estado: ' + order.status });
        }

        const userId = (req as any).user?.id || 1;
        const needsUnpick =
            order.status === 'picked' ||
            Number(
                (
                    await db.query(
                        `SELECT COALESCE(SUM(picked_quantity), 0) AS picked
                         FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2`,
                        [id, empresaId]
                    )
                ).rows[0]?.picked || 0
            ) > 0;

        if (needsUnpick) {
            await reversePickingForOrder(empresaId, Number(id), userId, db);
        }

        const hasActive = await orderHasActiveReservations(empresaId, Number(id));

        if (hasActive) {
            await releaseOrderReservations(empresaId, Number(id), db);
        } else if (['confirmed', 'shipped', 'picked'].includes(order.status)) {
            const items = await db.query('SELECT * FROM sale_order_items WHERE order_id = $1', [id]);
            for (const item of items.rows) {
                if (!item.variant_id) continue;
                const whId = await resolveWarehouseId(empresaId, item.warehouse_id);
                await db.query(
                    `SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Cancelar Pedido', 'Entrada') AS done`,
                    [empresaId, item.variant_id, item.quantity, whId, userId]
                );
            }
        }
        
        const updatedOrder = await db.query(`
            UPDATE sale_orders SET status = 'cancelled' 
            WHERE id = $1 RETURNING *
        `, [id]);
        
        await client.query('COMMIT');
        res.json({
            ...updatedOrder.rows[0],
            unpick_applied: needsUnpick,
            message: needsUnpick
                ? 'Pedido cancelado. Se revirtió la preparación WMS y se liberó la reserva.'
                : 'Pedido cancelado. Se liberó la reserva de stock.',
        });
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al cancelar pedido' });
    } finally {
        client.release();
    }
});

// Modificar pedido (solo confirmado/pending, sin ruta ni picking)
router.put('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { items, notes, dispatch_warehouse_id } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'El pedido debe incluir al menos un artículo' });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const db = { query: (text: string, params?: any[]) => client.query(text, params) };
        await ensureSalesOrderStockSchema(db);

        const orderData = await db.query(
            'SELECT * FROM sale_orders WHERE id = $1 AND empresa_id = $2 FOR UPDATE',
            [id, empresaId]
        );
        if (orderData.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }

        const order = orderData.rows[0];
        const lock = await getOrderEditLock(empresaId, order, db);
        if (!lock.editable) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: lock.lock_reason || 'El pedido no se puede modificar' });
        }

        let total = 0;
        const itemsWithPrice: any[] = [];

        for (const item of items) {
            const warehouseId = item.warehouse_id ?? dispatch_warehouse_id ?? order.dispatch_warehouse_id ?? null;

            const variantRes = await db.query(
                `SELECT
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse
                              WHERE variant_id = v.id AND empresa_id = $2
                              AND ($3::int IS NULL OR warehouse_id = $3)), 0) as stock_quantity,
                    (SELECT price FROM prices WHERE variantid = v.id AND empresa_id = $2 LIMIT 1) as "dbPrice",
                    a.comportamiento, a.isservice
                 FROM variants v
                 JOIN articles a ON v.articleid = a.id
                 WHERE v.id = $1 AND v.empresa_id = $2`,
                [item.variant_id, empresaId, warehouseId]
            );

            if (variantRes.rows.length === 0) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: `Variante ${item.variant_id} no encontrada` });
            }

            const v = variantRes.rows[0];
            const isService = v.comportamiento === 'Servicio' || v.isservice === true;
            const qty = Number(item.quantity);
            if (!qty || qty <= 0) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Cantidad inválida en uno de los ítems' });
            }

            if (!isService) {
                if (!warehouseId) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({ error: 'Debe indicar el depósito de despacho para cada artículo' });
                }
                const physical = await getVariantWarehousePhysical(empresaId, item.variant_id, warehouseId);
                const committed = await getVariantWarehouseCommittedExcludingOrder(
                    empresaId,
                    item.variant_id,
                    warehouseId,
                    Number(id),
                    db
                );
                const available = Math.max(0, physical - committed);
                if (available < qty) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({
                        error: `Stock disponible insuficiente. Físico: ${physical}, reservado (otros pedidos): ${committed}, disponible: ${available}, solicitado: ${qty}`,
                    });
                }
            }

            const unitPrice = item.unit_price !== undefined ? item.unit_price : (v.dbPrice || 0);
            const subtotal = qty * unitPrice;
            total += subtotal;

            itemsWithPrice.push({
                variant_id: item.variant_id,
                quantity: qty,
                unit_price: unitPrice,
                subtotal,
                warehouse_id: isService ? null : warehouseId,
                is_service: isService,
            });
        }

        const uniqueWarehouses = [...new Set(itemsWithPrice.map((i) => i.warehouse_id).filter(Boolean))];
        const orderDispatchWh =
            uniqueWarehouses.length === 1
                ? uniqueWarehouses[0]
                : (dispatch_warehouse_id || order.dispatch_warehouse_id || itemsWithPrice.find((i) => i.warehouse_id)?.warehouse_id || null);

        await releaseOrderReservations(empresaId, Number(id), db);
        await db.query('DELETE FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2', [id, empresaId]);

        for (const item of itemsWithPrice) {
            await db.query(
                `INSERT INTO sale_order_items (empresa_id, order_id, variant_id, quantity, unit_price, subtotal, warehouse_id)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [empresaId, id, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.warehouse_id]
            );
            if (!item.is_service && item.warehouse_id) {
                await reserveOrderItemStock(db, empresaId, Number(id), item.variant_id, item.quantity, item.warehouse_id);
            }
        }

        const updatedOrder = await db.query(
            `UPDATE sale_orders
             SET total = $1,
                 notes = COALESCE($2, notes),
                 dispatch_warehouse_id = COALESCE($3, dispatch_warehouse_id)
             WHERE id = $4 AND empresa_id = $5
             RETURNING *`,
            [total, notes ?? order.notes, orderDispatchWh, id, empresaId]
        );

        await client.query('COMMIT');
        res.json({ ...updatedOrder.rows[0], message: 'Pedido actualizado y reservas recalculadas' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error('[SALES ORDER UPDATE ERROR]:', err);
        res.status(500).json({ error: err.message || 'Error al modificar pedido' });
    } finally {
        client.release();
    }
});

// Completar pedido
router.put('/:id/complete', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    
    try {
        const result = await query(`
            UPDATE sale_orders SET status = 'completed', completed_at = NOW() 
            WHERE id = $1 AND empresa_id = $2 AND status IN ('confirmed', 'shipped')
            RETURNING *
        `, [id, empresaId]);
        
        if (result.rows.length === 0) {
            return res.status(400).json({ error: 'No se puede completar el pedido' });
        }
        
        res.json(result.rows[0]);
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al completar pedido' });
    }
});

// Facturar pedido
// POST /:id/assign-serials — Asignar seriales por FIFO a los items trazables del pedido
router.post('/:id/assign-serials', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;

    try {
        const results = await assignSerialsForOrder(empresaId, Number(id));
        res.json({ success: true, total_items: results.length, details: results });
    } catch (err: any) {
        console.error('[assign-serials] Error:', err);
        res.status(500).json({ error: 'Error al asignar seriales', detail: err.message });
    }
});

// POST /:id/receipt — Crear Recibo X (no fiscal)
router.post('/:id/receipt', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = await pool.connect();

    try {
        const orderData = await client.query(`
            SELECT so.*, c.taxid, c.ivacondition, c.name as customer_name
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            WHERE so.id = $1 AND so.empresa_id = $2
        `, [id, empresaId]);

        if (orderData.rows.length === 0) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }

        const order = orderData.rows[0];
        if (order.status === 'invoiced') {
            return res.status(400).json({ error: 'El pedido ya se encuentra facturado' });
        }
        if (order.status === 'cancelled') {
            return res.status(400).json({ error: 'No se puede facturar un pedido cancelado' });
        }

        // Obtener items
        const itemsRes = await client.query(`
            SELECT soi.*, v.articleid, a.name as article_name, t.name as iva_name
            FROM sale_order_items soi
            JOIN variants v ON soi.variant_id = v.id
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN Taxonomies t ON a.ivaventasid = t.id
            WHERE soi.order_id = $1 AND soi.empresa_id = $2
        `, [id, empresaId]);

        const items = itemsRes.rows.map(item => ({
            ...item,
            ivaRate: 21,
            neto: Number(item.subtotal),
            ivaImporte: 0
        }));

        const totalNeto = items.reduce((acc, i) => acc + i.neto, 0);

        // Validar sesión de caja
        const dcRes = await client.query('SELECT id FROM DailyCash WHERE empresa_id = $1 AND ClosedAt IS NULL ORDER BY id DESC LIMIT 1', [empresaId]);
        const actualDailyCashId = dcRes.rows[0]?.id;
        if (!actualDailyCashId) {
            client.release();
            return res.status(400).json({ error: 'No hay una sesión de caja abierta.' });
        }

        await client.query('BEGIN');

        // Generar número de recibo secuencial ANTES de insertar
        const afipConfig = await client.query('SELECT pto_vta FROM afip_config WHERE empresa_id = $1 LIMIT 1 FOR SHARE', [empresaId]);
        const ptoVta = afipConfig.rows[0]?.pto_vta || 1;
        const lastReceipt = await client.query(
            "SELECT DocNumber FROM Sales WHERE empresa_id = $1 AND DocType = 'Receipt' AND DocNumber NOT LIKE '%-PENDING' ORDER BY ID DESC LIMIT 1 FOR UPDATE",
            [empresaId]
        );
        let nextNum = 1;
        if (lastReceipt.rows.length > 0) {
            const parts = lastReceipt.rows[0].docnumber.split('-');
            const numPart = parts[parts.length - 1];
            nextNum = parseInt(numPart || '0', 10) + 1;
        }
        const ptoVtaStr = ptoVta.toString().padStart(3, '0');
        const numStr = nextNum.toString().padStart(8, '0');
        const docNumber = `REC-${ptoVtaStr}-${numStr}`;

        const dispatchWhId = order.dispatch_warehouse_id;

        // Crear venta como Recibo con el número generado
        const saleResult = await client.query(`
            INSERT INTO Sales (empresa_id, DocType, DocNumber, CustomerID, manual_customer_name, Total, SubTotal, IVA, Status, created_at, dailycashid, warehouse_id)
            VALUES ($1, 'Receipt', $2, $3, $4, $5, $6, 0, 'Completed', NOW(), $7, $8) RETURNING ID
        `, [
            empresaId, docNumber, order.customer_id, order.customer_name || null,
            order.total, totalNeto, actualDailyCashId, dispatchWhId || null
        ]);
        const saleId = saleResult.rows[0].id;

        // Insertar items de venta
        for (const item of items) {
            await client.query(`
                INSERT INTO SaleItems (empresa_id, SaleID, VariantID, Quantity, UnitPrice, LineTotal, description)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [empresaId, saleId, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.article_name]);
        }

        // Liberar reserva y descontar stock
        const userId = (req as any).user?.id || 1;
        const hasActive = await orderHasActiveReservations(empresaId, Number(id));
        if (hasActive) {
            const orderItems = await client.query(
                'SELECT variant_id, quantity, warehouse_id FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2',
                [id, empresaId]
            );
            await client.query(
                `UPDATE stock_reservations SET status = 'consumed'
                 WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active'`,
                [empresaId, id]
            );
            const variantIds = new Set<number>();
            for (const row of orderItems.rows) {
                if (row.variant_id) variantIds.add(row.variant_id);
            }
            for (const vid of variantIds) {
                await syncVariantStockReserved(vid, { query: (text, params) => client.query(text, params) });
            }
            for (const row of orderItems.rows) {
                if (!row.variant_id) continue;
                const whId = await resolveWarehouseId(empresaId, row.warehouse_id || dispatchWhId);
                await client.query(
                    `SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Recibo Pedido', 'Salida') AS done`,
                    [empresaId, row.variant_id, row.quantity, whId, userId]
                );
            }
        }

        // Registrar CARGO en cuenta corriente
        if (order.customer_id) {
            await client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id)
                VALUES ($1, 'CLIENTE', $2, 'CARGO', $3, $4, $5)
            `, [empresaId, order.customer_id, order.total, `Cargo por Recibo ${docNumber}`, saleId]);
        }

        const updatedOrder = await client.query(`
            UPDATE sale_orders SET status = 'invoiced', sale_id = $1
            WHERE id = $2 RETURNING *
        `, [saleId, id]);

        // Consume seriales asignados para este pedido
        try {
            await consumeSerialsForSale(empresaId, saleId, Number(id));
        } catch (e: any) {
            console.error('[receipt] Error consumiendo seriales:', e.message);
        }

        await client.query('COMMIT');
        res.json({ ...updatedOrder.rows[0], receipt_number: docNumber });

    } catch (err: any) {
        if (client) await client.query('ROLLBACK');
        console.error('[RECEIPT ERROR]:', err);
        res.status(500).json({ error: err.message || 'Error al crear recibo' });
    } finally {
        client.release();
    }
});

router.post('/:id/invoice', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = await pool.connect();
    
    try {
        // Obtener condición IVA de la empresa emisora
        const empRes = await client.query('SELECT condicion_iva FROM empresas WHERE id = $1', [empresaId]);
        const empresaCondIva = (empRes.rows[0]?.condicion_iva || '').trim().toLowerCase();
        const empresaEsMonotributo = empresaCondIva.includes('monotributo');
        const empresaEsResponsableInscripto = empresaCondIva.includes('responsable inscripto');

        const orderData = await client.query(`
            SELECT so.*, c.taxid, c.ivacondition, c.name as customer_name
            FROM sale_orders so
            LEFT JOIN customers c ON so.customer_id = c.id
            WHERE so.id = $1 AND so.empresa_id = $2
        `, [id, empresaId]);
        
        if (orderData.rows.length === 0) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        
        const order = orderData.rows[0];
        if (order.status === 'invoiced') {
            return res.status(400).json({ error: 'El pedido ya se encuentra facturado' });
        }
        
        if (order.status === 'cancelled') {
            return res.status(400).json({ error: 'No se puede facturar un pedido cancelado' });
        }

        // Obtener items con su IVA
        const itemsRes = await client.query(`
            SELECT soi.*, v.articleid, a.name as article_name, t.name as iva_name
            FROM sale_order_items soi
            JOIN variants v ON soi.variant_id = v.id
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN Taxonomies t ON a.ivaventasid = t.id
            WHERE soi.order_id = $1 AND soi.empresa_id = $2
        `, [id, empresaId]);

        const items = itemsRes.rows.map(item => {
            let ivaRate = 21;
            if (item.iva_name) {
                const match = item.iva_name.match(/(\d+(\.\d+)?)\s*%/);
                if (match) ivaRate = parseFloat(match[1]);
                else if (item.iva_name.toLowerCase().includes('exento') || item.iva_name.toLowerCase().includes('excento')) ivaRate = 0;
            }
            
            const total = Number(item.subtotal);
            const neto = total / (1 + (ivaRate / 100));
            const ivaImporte = total - neto;

            return {
                ...item,
                ivaRate,
                neto,
                ivaImporte
            };
        });

        const totalIva = items.reduce((acc, i) => acc + i.ivaImporte, 0);
        const totalNeto = items.reduce((acc, i) => acc + i.neto, 0);

        // 1. Identificar Sesión de Caja Abierta (Obligatorio para la tabla Sales)
        const dcRes = await client.query('SELECT id FROM DailyCash WHERE empresa_id = $1 AND ClosedAt IS NULL ORDER BY id DESC LIMIT 1', [empresaId]);
        const actualDailyCashId = dcRes.rows[0]?.id;
        
        if (!actualDailyCashId) {
            client.release();
            return res.status(400).json({ error: 'No hay una sesión de caja abierta para esta empresa. Por favor, abra la caja antes de facturar.' });
        }

        await client.query('BEGIN');

        // Resolve dispatch warehouse
        const dispatchWhId = order.dispatch_warehouse_id;

        // 2. Crear Venta en estado Pendiente
        const saleResult = await client.query(`
            INSERT INTO Sales (empresa_id, DocType, DocNumber, CustomerID, manual_customer_name, Total, SubTotal, IVA, Status, created_at, dailycashid, warehouse_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), $10, $11) RETURNING ID
        `, [
            empresaId, 'Electronic', 'FAC-PENDING', order.customer_id, order.customer_name || null, 
            order.total, totalNeto, totalIva, 'Pending', actualDailyCashId, dispatchWhId || null
        ]);
        const saleId = saleResult.rows[0].id;

        // 2. Insertar Items de Venta
        for (const item of items) {
            await client.query(`
                INSERT INTO SaleItems (empresa_id, SaleID, VariantID, Quantity, UnitPrice, LineTotal, description)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [empresaId, saleId, item.variant_id, item.quantity, item.unit_price, item.subtotal, item.article_name]);
        }

        // Facturación: liberar reserva y descontar stock físico del depósito del pedido
        const userId = (req as any).user?.id || 1;
        const hasActive = await orderHasActiveReservations(empresaId, Number(id));
        if (hasActive) {
            const orderItems = await client.query(
                'SELECT variant_id, quantity, warehouse_id FROM sale_order_items WHERE order_id = $1 AND empresa_id = $2',
                [id, empresaId]
            );
            await client.query(
                `UPDATE stock_reservations SET status = 'consumed'
                 WHERE empresa_id = $1 AND order_type = 'sale_order' AND order_id = $2 AND status = 'active'`,
                [empresaId, id]
            );
            const variantIds = new Set<number>();
            for (const row of orderItems.rows) {
                if (row.variant_id) variantIds.add(row.variant_id);
            }
            for (const vid of variantIds) {
                await syncVariantStockReserved(vid, { query: (text, params) => client.query(text, params) });
            }
            for (const row of orderItems.rows) {
                if (!row.variant_id) continue;
                const whId = await resolveWarehouseId(empresaId, row.warehouse_id || dispatchWhId);
                await client.query(
                    `SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Factura Pedido', 'Salida') AS done`,
                    [empresaId, row.variant_id, row.quantity, whId, userId]
                );
            }
        }

        // 3. Validar datos del cliente y preparar AFIP Payload
        const taxId = order.taxid ? order.taxid.replace(/\D/g, '') : '';
        let docTipo = 99; // Sin identificar (no aceptado por AFIP para montos elevados)
        if (taxId.length >= 10) docTipo = 80; // CUIT
        else if (taxId.length >= 7) docTipo = 96; // DNI

        // AFIP no acepta DocTipo 99 para facturación electrónica con montos significativos
        if (docTipo === 99) {
            return res.status(400).json({
                error: 'El cliente no tiene un número de documento (DNI/CUIT) cargado. ' +
                       'Para facturar electrónicamente es obligatorio asignar un DNI o CUIT al cliente. ' +
                       'Editá el cliente desde el ABM y cargá su documento antes de facturar.'
            });
        }

        const ivaCond = (order.ivacondition || '').trim().toLowerCase();

        // Determinar tipo de comprobante según condición IVA de la empresa EMISORA y el cliente
        let tipoComprobante = 11; // Default: Factura C (válida para todas las condiciones)
        if (empresaEsResponsableInscripto) {
            // Empresa RI puede emitir A, B o C según el cliente
            if (docTipo === 80 && ivaCond.includes('responsable inscripto')) {
                tipoComprobante = 1; // Factura A
            } else if (docTipo === 80 && (ivaCond.includes('monotributista') || ivaCond.includes('monotributo') || ivaCond.includes('no inscripto'))) {
                tipoComprobante = 11; // Factura C
            } else if (docTipo === 80) {
                tipoComprobante = 11; // Factura C para otros CUIT
            } else {
                tipoComprobante = 6; // Factura B para DNI/CF
            }
        }
        // Si es Monotributista, siempre Factura C (ya está como default)

        const ivaMap: Record<number, { baseImp: number, importe: number }> = {};
        items.forEach(item => {
            let afipIvaId = 5; // 21%
            if (item.ivaRate === 10.5) afipIvaId = 4;
            else if (item.ivaRate === 27) afipIvaId = 6;
            else if (item.ivaRate === 0) afipIvaId = 3; // 0% / Exento

            if (!ivaMap[afipIvaId]) ivaMap[afipIvaId] = { baseImp: 0, importe: 0 };
            ivaMap[afipIvaId].baseImp += item.neto;
            ivaMap[afipIvaId].importe += item.ivaImporte;
        });

        const ivaArray = Object.keys(ivaMap).map(id => ({
            id: parseInt(id),
            baseImp: ivaMap[parseInt(id)].baseImp,
            importe: ivaMap[parseInt(id)].importe
        }));

        const afipPayload = {
            empresaId,
            total: Number(order.total),
            subtotal: totalNeto,
            iva: totalIva,
            docTipo,
            docNro: taxId || 0,
            ivaArray,
            tipoComprobante,
            ivacondition: order.ivacondition
        };

        // 4. Llamar AFIP
        const afipResponse = await createElectronicInvoice(afipPayload);

        const docNumber = `FAC-${afipResponse.pto_vta.toString().padStart(4, '0')}-${afipResponse.voucherNumber.toString().padStart(8, '0')}`;

        // 5. Finalizar Venta y Pedido
        await client.query(`
            UPDATE Sales SET 
                DocNumber = $1, Status = 'Completed', 
                afip_cae = $2, afip_cae_vto = $3, afip_ptovta = $4, afip_tipocpbt = $5
            WHERE ID = $6
        `, [docNumber, afipResponse.cae, afipResponse.vencimiento, afipResponse.pto_vta, afipPayload.tipoComprobante, saleId]);

        // 6. Registrar CARGO en Cuenta Corriente del cliente
        if (order.customer_id) {
            await client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, sale_id)
                VALUES ($1, 'CLIENTE', $2, 'CARGO', $3, $4, $5)
            `, [empresaId, order.customer_id, order.total, `Cargo por Factura ${docNumber}`, saleId]);
        }

        const updatedOrder = await client.query(`
            UPDATE sale_orders SET status = 'invoiced', sale_id = $1 
            WHERE id = $2 RETURNING *
        `, [saleId, id]);

        // Consume seriales asignados para este pedido
        try {
            await consumeSerialsForSale(empresaId, saleId, Number(id));
        } catch (e: any) {
            console.error('[invoice] Error consumiendo seriales:', e.message);
        }

        await client.query('COMMIT');
        res.json({ ...updatedOrder.rows[0], invoice_number: docNumber });

    } catch (err: any) {
        if (client) await client.query('ROLLBACK');
        console.error('[INVOICE ERROR]:', err);
        res.status(500).json({ error: err.message || 'Error al facturar pedido' });
    } finally {
        client.release();
    }
});

export default router;
