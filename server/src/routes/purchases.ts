import { Router, Request, Response } from 'express';
import pool, { query } from '../db';
import { getWarehouseForIntake, getWarehouseByType } from '../utils/warehouseHelper';
import { logisticsHelper } from '../utils/logisticsHelper';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// HELPER: Verifica si un comprobante es del período actual
const isCurrentPeriod = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
};

/**
 * PURCHASE ORDERS (OC)
 */
router.get('/purchase-orders/next-number', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`SELECT ordernumber FROM purchase_orders WHERE empresa_id = $1 ORDER BY id DESC LIMIT 1`, [empresaId]);
        let nextNum = 1;
        if ((result.rowCount || 0) > 0) {
            const lastNumStr = result.rows[0].ordernumber.replace('OC-', '');
            const lastNum = parseInt(lastNumStr, 10);
            if (!isNaN(lastNum)) nextNum = lastNum + 1;
        }
        res.json({ nextNumber: `OC-${String(nextNum).padStart(6, '0')}` });
    } catch (err) { res.status(500).json({ error: 'Error al obtener próximo número de OC' }); }
});

router.get('/purchase-orders/pending', async (req: Request, res: Response) => {
    const empresaId = Number(getEmpresaId(req));
    const { providerId } = req.query;
    try {
        const sql = `
            SELECT po.id, po.ordernumber, po.docdate, po.providerid, pr.name as provider_name,
                (SELECT json_agg(json_build_object('id', i.id, 'variantId', i.variantid, 'input_id', i.input_id, 'description', i.description, 'quantity', i.quantity, 'received', COALESCE(i.received_qty, 0), 'pending', (i.quantity - COALESCE(i.received_qty, 0)), 'unit_price', i.unit_price, 'iva_rate', i.iva_rate)) FROM purchase_order_items i WHERE i.poid = po.id) as items
            FROM purchase_orders po
            JOIN providers pr ON po.providerid = pr.id
            WHERE po.empresa_id = $1 AND LOWER(po.status) IN ('pending', 'partiallyreceived', 'pendiente', 'parcial')
            ${providerId && providerId !== 'undefined' && providerId !== '' ? 'AND po.providerid = $2' : ''}
            ORDER BY po.docdate DESC
        `;
        const params = (providerId && providerId !== 'undefined' && providerId !== '') ? [empresaId, Number(providerId)] : [empresaId];
        const result = await query(sql, params);
        res.json(result.rows);
    } catch (err: any) { res.status(500).json({ error: 'Error al obtener OCs', detail: err.message }); }
});

router.get('/purchase-orders', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 100;
    const offset = (page - 1) * limit;
    const { search, providerId, status } = req.query;

    try {
        let whereClause = 'WHERE po.empresa_id = $1';
        let params: any[] = [empresaId];
        
        if (providerId) {
            params.push(providerId);
            whereClause += ` AND po.providerid = $${params.length}`;
        }
        if (status) {
            params.push(status);
            whereClause += ` AND po.status = $${params.length}`;
        }
        if (search) {
            params.push(`%${search}%`);
            whereClause += ` AND po.ordernumber ILIKE $${params.length}`;
        }

        // Add column if not exists (will fail silently if already exists)
        try {
            await query(`ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS quote_request_id INTEGER REFERENCES quote_requests(id)`);
        } catch (e) { /* ignore */ }

        const countRes = await query(`SELECT COUNT(*) FROM purchase_orders po ${whereClause}`, params);
        const totalCount = parseInt(countRes.rows[0].count);

        params.push(limit, offset);
        const result = await query(`
            SELECT po.*, pr.name as provider_name,
            qr.solicitud_nro as quote_solicitud_nro,
            (SELECT COALESCE(SUM(received_qty), 0) FROM purchase_order_items WHERE poid = po.id) as total_received,
            (
                SELECT COUNT(DISTINCT mr.id)
                FROM manualremitos mr 
                WHERE (mr.poid = po.id OR EXISTS (SELECT 1 FROM manualremitoitems mri WHERE mri.remitoid = mr.id AND mri.poid = po.id)) AND mr.status != 'Cancelled'
            ) as total_remitos,
            (
                SELECT string_agg(DISTINCT mr.internal_number, ', ') 
                FROM manualremitos mr 
                WHERE (mr.poid = po.id OR EXISTS (SELECT 1 FROM manualremitoitems mri WHERE mri.remitoid = mr.id AND mri.poid = po.id)) AND mr.status != 'Cancelled'
            ) as remito_numbers
            FROM purchase_orders po 
            JOIN providers pr ON po.providerid = pr.id 
            LEFT JOIN quote_requests qr ON po.quote_request_id = qr.id
            ${whereClause}
            ORDER BY po.docdate DESC
            LIMIT $${params.length - 1} OFFSET $${params.length}
        `, params);

        res.json({
            data: result.rows,
            pagination: {
                total: totalCount,
                page: page,
                limit: limit,
                totalPages: Math.ceil(totalCount / limit)
            }
        });
    } catch (err) { res.status(500).json({ error: 'Error al obtener órdenes de compra' }); }
});


router.get('/purchase-orders/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const order = await query(`
            SELECT po.*, pr.name as provider_name,
                   (SELECT docnumber FROM purchases WHERE source_order_id = po.id AND empresa_id = po.empresa_id LIMIT 1) as linked_invoice_number,
                   (SELECT id FROM purchases WHERE source_order_id = po.id AND empresa_id = po.empresa_id LIMIT 1) as linked_purchase_id
            FROM purchase_orders po 
            JOIN providers pr ON po.providerid = pr.id 
            WHERE po.id = $1 AND po.empresa_id = $2
        `, [id, empresaId]);
        
        if (order.rows.length === 0) return res.status(404).json({ error: 'OC no encontrada' });
        
        const items = await query(`
            SELECT * FROM purchase_order_items WHERE poid = $1 AND empresa_id = $2
        `, [id, empresaId]);
        
        res.json({ ...order.rows[0], items: items.rows });
    } catch (err: any) { res.status(500).json({ error: 'Error al obtener OC', detail: err.message }); }
});

router.post('/purchase-orders', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId, orderNumber, docDate, deliveryDate, notes, totalNeto, totalIva, totalFinal, items } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        // Ensure columns exist
        try {
            await client.query(`ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS delivery_date DATE`);
            await client.query(`ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS total_neto NUMERIC(15,2)`);
            await client.query(`ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS total_iva NUMERIC(15,2)`);
            await client.query(`ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS iva_rate NUMERIC(5,2)`);
        } catch (e) { /* ignore */ }

        const poRes = await client.query(`
            INSERT INTO purchase_orders (
                empresa_id, providerid, ordernumber, docdate, delivery_date, notes, 
                total_neto, total_iva, total_final, status, user_id
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Pending', $10)
            RETURNING id
        `, [
            empresaId, providerId, orderNumber, docDate, deliveryDate || null, notes,
            totalNeto, totalIva, totalFinal, (req as any).user?.id
        ]);
        const poId = poRes.rows[0].id;

        for (const item of items) {
            await client.query(`
                INSERT INTO purchase_order_items (
                    poid, empresa_id, variantid, input_id, description, 
                    quantity, unit_price, iva_rate, linetotal
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                poId, empresaId, item.variantId || null, item.input_id || null, 
                item.description, item.qty, item.unitPrice, item.ivaRate || 21, item.lineTotal
            ]);
        }

        await client.query('COMMIT');
        res.status(201).json({ id: poId, message: 'Orden de compra creada' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error('[POST PO ERROR]:', err);
        res.status(500).json({ error: 'Error al crear OC', detail: err.message });
    } finally { client.release(); }
});

router.put('/purchase-orders/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { providerId, orderNumber, docDate, deliveryDate, notes, totalNeto, totalIva, totalFinal, items } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        await client.query(`
            UPDATE purchase_orders SET 
                providerid = $1, ordernumber = $2, docdate = $3, delivery_date = $4,
                notes = $5, total_neto = $6, total_iva = $7, total_final = $8
            WHERE id = $9 AND empresa_id = $10
        `, [providerId, orderNumber, docDate, deliveryDate || null, notes, totalNeto, totalIva, totalFinal, id, empresaId]);

        await client.query('DELETE FROM purchase_order_items WHERE poid = $1 AND empresa_id = $2', [id, empresaId]);

        for (const item of items) {
            await client.query(`
                INSERT INTO purchase_order_items (
                    poid, empresa_id, variantid, input_id, description, 
                    quantity, unit_price, iva_rate, linetotal
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                id, empresaId, item.variantId || null, item.input_id || null, 
                item.description, item.qty, item.unitPrice, item.ivaRate || 21, item.lineTotal
            ]);
        }

        await client.query('COMMIT');
        res.json({ message: 'Orden de compra actualizada' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: 'Error al actualizar OC', detail: err.message });
    } finally { client.release(); }
});

router.delete('/purchase-orders/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const check = await query('SELECT status FROM purchase_orders WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (check.rows.length === 0) return res.status(404).json({ error: 'OC no encontrada' });
        if (check.rows[0].status !== 'Pending') return res.status(400).json({ error: 'Solo se pueden eliminar órdenes pendientes' });

        const linkedRemitos = await query(`
            SELECT DISTINCT mr.id, mr.remitonumber, mr.status
            FROM manualremitos mr
            JOIN manualremitoitems mri ON mr.id = mri.remitoid
            WHERE mri.poid = $1 AND mr.empresa_id = $2
        `, [id, empresaId]);

        if (linkedRemitos.rows.length > 0) {
            const hasPurchase = await query(`
                SELECT id FROM purchases WHERE linkedremitoid = ANY($1) AND empresa_id = $2
            `, [linkedRemitos.rows.map(r => r.id), empresaId]);
            if (hasPurchase.rows.length > 0) {
                return res.status(400).json({ error: `No se puede eliminar: la OC tiene remitos asociados que ya fueron transformados en comprobantes de recepción` });
            }
            const activeRemitos = linkedRemitos.rows.filter(r => r.status !== 'Cancelled');
            if (activeRemitos.length > 0) {
                return res.status(400).json({ error: `No se puede eliminar: existen remitos activos vinculados a esta OC (${activeRemitos.map(r => r.remitonumber).join(', ')})` });
            }
        }

        const hasSourceOrder = await query(`SELECT id FROM purchases WHERE source_order_id = $1 AND empresa_id = $2`, [id, empresaId]);
        if (hasSourceOrder.rows.length > 0) {
            return res.status(400).json({ error: 'No se puede eliminar: existen comprobantes generados a partir de esta orden' });
        }

        await query('DELETE FROM purchase_order_items WHERE poid = $1 AND empresa_id = $2', [id, empresaId]);
        await query('DELETE FROM purchase_orders WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Orden de compra eliminada' });
    } catch (err: any) { res.status(500).json({ error: 'Error al eliminar OC', detail: err.message }); }
});

router.get('/manual-remitos/pending', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId } = req.query;
    try {
        const result = await query(`
            SELECT r.*, json_agg(json_build_object('variantId', ri.variantid, 'description', ri.description, 'qty', ri.quantity, 'unitPrice', ri.unitprice, 'ivaRate', ri.ivarate)) as items
            FROM manualremitos r JOIN manualremitoitems ri ON r.id = ri.remitoid
            WHERE r.empresa_id = $1 AND r.providerid = $2 AND r.status = 'Pending' GROUP BY r.id
        `, [empresaId, providerId]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: 'Error al obtener remitos pendientes' }); }
});

router.get('/manual-remitos', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT r.*, pr.name as provider_name, pr.taxid as provider_taxid, 
                   (SELECT id FROM purchases WHERE linkedremitoid = r.id AND empresa_id = r.empresa_id LIMIT 1) as linked_purchase_id,
                   COALESCE(po.ordernumber, '') as oc_number
            FROM manualremitos r 
            LEFT JOIN providers pr ON r.providerid = pr.id
            LEFT JOIN LATERAL (
                SELECT DISTINCT poid FROM manualremitoitems WHERE remitoid = r.id AND poid IS NOT NULL LIMIT 1
            ) item_po ON true
            LEFT JOIN purchase_orders po ON item_po.poid = po.id
            WHERE r.empresa_id = $1 ORDER BY r.createdat DESC
        `, [empresaId]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: 'Error al obtener el registro de remitos' }); }
});

router.get('/manual-remitos/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const remito = await query(`
            SELECT r.*, pr.name as provider_name, 
                   (SELECT docnumber FROM purchases WHERE linkedremitoid = r.id AND empresa_id = r.empresa_id LIMIT 1) as linked_invoice_number,
                   (SELECT id FROM purchases WHERE linkedremitoid = r.id AND empresa_id = r.empresa_id LIMIT 1) as linked_purchase_id
            FROM manualremitos r JOIN providers pr ON r.providerid = pr.id WHERE r.empresa_id = $1 AND r.id = $2
        `, [empresaId, req.params.id]);
        if (remito.rows.length === 0) return res.status(404).json({ error: 'Remito no encontrado' });
        
        const items = await query(`
            SELECT ri.*, po.ordernumber as po_number, w.name as warehouse_name
            FROM manualremitoitems ri 
            LEFT JOIN purchase_orders po ON ri.poid = po.id
            LEFT JOIN warehouses w ON ri.warehouse_id = w.id
            WHERE remitoid = $1
        `, [req.params.id]);
        
        res.json({ ...remito.rows[0], items: items.rows });
    } catch (err) { res.status(500).json({ error: 'Error al obtener el remito' }); }
});

router.get('/iva-settlement', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { month, year } = req.query;
    if (!month || !year) return res.status(400).json({ error: 'Month and Year required' });
    try {
        const salesIVA = await query(`
            SELECT COALESCE(SUM(Subtotal), 0) as total_neto_ventas, COALESCE(SUM(IVA), 0) as total_debito_fiscal
            FROM sales WHERE empresa_id = $1 AND EXTRACT(MONTH FROM created_at) = $2 AND EXTRACT(YEAR FROM created_at) = $3 AND status = 'Completed'
        `, [empresaId, month, year]);
        const purchasesIVA = await query(`
            SELECT COALESCE(SUM(netovalue), 0) as total_neto_compras, COALESCE(SUM(ivavalue), 0) as total_credito_fiscal, COALESCE(SUM(percepcioniva + percepcioniibb), 0) as total_percepciones
            FROM purchases WHERE empresa_id = $1 AND EXTRACT(MONTH FROM docdate) = $2 AND EXTRACT(YEAR FROM docdate) = $3
        `, [empresaId, month, year]);
        const debito = parseFloat(salesIVA.rows[0].total_debito_fiscal);
        const credito = parseFloat(purchasesIVA.rows[0].total_credito_fiscal);
        const percepciones = parseFloat(purchasesIVA.rows[0].total_percepciones);
        const position = debito - credito - percepciones;
        res.json({
            period: `${month}/${year}`,
            ventas: { neto: parseFloat(salesIVA.rows[0].total_neto_ventas), debitoFiscal: debito },
            compras: { neto: parseFloat(purchasesIVA.rows[0].total_neto_compras), creditoFiscal: credito, percepciones },
            resultado: { monto: Math.abs(position), tipo: position >= 0 ? 'A PAGAR' : 'SALDO A FAVOR TÉCNICO', mensaje: position >= 0 ? 'El monto estimado debe ingresarse a la AFIP en el período correspondiente.' : 'Este saldo puede arrastrarse para compensar débitos en períodos futuros.' }
        });
    } catch (err: any) { res.status(500).json({ error: 'Error al calcular liquidación', details: err.message }); }
});

router.get('/iva-sales', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { month, year } = req.query;
    if (!month || !year) return res.status(400).json({ error: 'Month and Year required' });
    try {
        const result = await query(`
            SELECT 
                s.created_at as fecha,
                COALESCE(s.doctype, 'Factura') as tipo_comprobante,
                COALESCE(s.docnumber, LPAD(COALESCE(s.afip_ptovta, 1)::text, 5, '0') || '-' || LPAD(s.id::text, 8, '0')) as numero_comprobante,
                COALESCE(c.legalname, c.name, 'Consumidor Final') as cliente_nombre,
                COALESCE(c.taxid, '00000000000') as cliente_cuit,
                COALESCE(s.subtotal, 0) as neto_gravado,
                0 as no_gravado,
                COALESCE(s.iva, 0) as iva_facturado,
                0 as percepciones,
                COALESCE(s.total, 0) as total
            FROM sales s
            LEFT JOIN customers c ON s.customerid = c.id
            WHERE s.empresa_id = $1 AND EXTRACT(MONTH FROM s.created_at) = $2 AND EXTRACT(YEAR FROM s.created_at) = $3 AND s.status = 'Completed'
            ORDER BY s.created_at ASC
        `, [empresaId, Number(month), Number(year)]);
        res.json(result.rows);
    } catch (err: any) { res.status(500).json({ error: 'Error al obtener libro IVA ventas', details: err.message }); }
});

router.post('/manual-remitos', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId, remitoNumber, docDate, notes, items, poId, poIds, priceListId, totalFreight } = req.body;
    
    // Normalize numeric IDs (form sends them as strings)
    const providerIdNum = providerId ? Number(providerId) : null;
    const poIdNum = poId ? Number(poId) : null;
    const priceListIdNum = priceListId ? Number(priceListId) : null;
    
    console.log('[MANUAL-REMITOS] Request received');
    console.log('[MANUAL-REMITOS] providerId:', providerId, '(normalized:', providerIdNum, ')');
    console.log('[MANUAL-REMITOS] remitoNumber:', remitoNumber);
    console.log('[MANUAL-REMITOS] items:', JSON.stringify(items));
    console.log('[MANUAL-REMITOS] items count:', items?.length);
    
    if (!items || !Array.isArray(items)) {
        console.error('[MANUAL-REMITOS] ERROR: items is undefined or not array');
        return res.status(400).json({ error: 'Items es requerido y debe ser un array' });
    }
    
    // Normalize poIds array items to numbers
    const poIdNums = (poIds || []).map((id: any) => Number(id)).filter((id: number) => !isNaN(id));
    const allPoIds = poIdNums.length > 0 ? poIdNums : (poIdNum ? [poIdNum] : []);
    
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');

        // 0. Ensure a Price List exists (Root cause protection)
        let finalPriceListId = priceListIdNum;
        if (!finalPriceListId) {
            const plRes = await client.query('SELECT id FROM pricelists WHERE empresa_id = $1 AND (type = \'Purchase\' OR type IS NULL) ORDER BY isdefault DESC, id LIMIT 1', [empresaId]);
            if (plRes.rows.length > 0) {
                finalPriceListId = plRes.rows[0].id;
            } else {
                // Emergency: Create a default one if none exists
                const newPl = await client.query('INSERT INTO pricelists (empresa_id, name, type, isdefault) VALUES ($1, \'Lista General Compra\', \'Purchase\', true) RETURNING id', [empresaId]);
                finalPriceListId = newPl.rows[0].id;
            }
        }

        // 1. Insert Header
        const providerRes = await client.query('SELECT name FROM providers WHERE id = $1', [providerIdNum]);
        const providerName = providerRes.rows[0]?.name || 'Proveedor Desconocido';

        // Get next internal number
        const lastNumRes = await client.query('SELECT internal_number FROM manualremitos WHERE empresa_id = $1 ORDER BY id DESC LIMIT 1', [empresaId]);
        let nextNum = 1;
        if (lastNumRes.rows.length > 0 && lastNumRes.rows[0].internal_number) {
            const match = lastNumRes.rows[0].internal_number.match(/R-(\d+)/);
            if (match) nextNum = parseInt(match[1]) + 1;
        }
        const internalNumber = `R-${String(nextNum).padStart(5, '0')}`;

        const remitoRes = await client.query(`
            INSERT INTO manualremitos (
                empresa_id, providerid, remitonumber, docdate, providername, notes, 
                status, poid, freight, internal_number
            ) VALUES ($1, $2, $3, $4, $5, $6, 'Pending', $7, $8, $9)
            RETURNING id
        `, [empresaId, providerIdNum, remitoNumber, docDate, providerName, notes, poIdNum, totalFreight || 0, internalNumber]);
        
        const remitoId = remitoRes.rows[0].id;
        console.log('[MANUAL-REMITOS] Remito created, ID:', remitoId);

        // 2. Determine empresa_id and PO for stock operations
        // If items are linked to PO, use PO's empresa_id instead of user's empresa_id
        let stockEmpresaId = empresaId;
        
        if (allPoIds.length > 0) {
            const poEmpresaRes = await client.query('SELECT empresa_id FROM purchase_orders WHERE id = $1 LIMIT 1', [allPoIds[0]]);
            if (poEmpresaRes.rows.length > 0 && poEmpresaRes.rows[0].empresa_id !== empresaId) {
                stockEmpresaId = poEmpresaRes.rows[0].empresa_id;
                console.log('[MANUAL-REMITOS] Using PO empresa_id for stock:', stockEmpresaId);
            }
        }

        // 3. Get default warehouse for empresa (fallback)
        const defaultWhId = await getWarehouseForIntake(stockEmpresaId);
        console.log('[MANUAL-REMITOS] Default Warehouse ID:', defaultWhId);

        // Validate warehouse exists in database
        const whExists = await client.query('SELECT id FROM warehouses WHERE id = $1', [defaultWhId]);
        if (whExists.rows.length === 0) {
            throw new Error(`Depósito ID ${defaultWhId} no encontrado. Configure un depósito en la empresa.`);
        }

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            console.log(`[MANUAL-REMITOS] Processing item ${i}:`, JSON.stringify(item));
            
            // Validate quantity
            const qty = Number(item.qty);
            if (isNaN(qty) || qty <= 0) {
                console.error(`[MANUAL-REMITOS] Invalid quantity for item ${i}:`, item.qty);
                throw new Error(`Cantidad inválida para "${item.description || 'item #' + (i + 1)}"`);
            }
            
            // Normalize input_id (frontend sends inputId, backend expects input_id)
            const inputIdValueRaw = item.input_id ?? item.inputId ?? null;
            const variantIdValueRaw = item.variantId ?? item.variant_id ?? null;
            const inputIdValue = inputIdValueRaw ? Number(inputIdValueRaw) : null;
            const variantIdValue = variantIdValueRaw ? Number(variantIdValueRaw) : null;
            const itemPoId = item.poId ? Number(item.poId) : null;
            const itemPoItemId = item.poItemId ? Number(item.poItemId) : null;
            
            console.log(`[MANUAL-REMITOS] Normalized - inputId:`, inputIdValue, `variantId:`, variantIdValue);
            
            // Determine target warehouse for this specific item
            let targetWarehouseId = defaultWhId;
            let resolvedVariantId = variantIdValue;
            
            if (variantIdValue) {
                // Get article's default warehouse via variant
                const articleWh = await client.query(`
                    SELECT a.default_warehouse_id, w.name as wh_name
                    FROM variants v
                    JOIN articles a ON v.articleid = a.id
                    LEFT JOIN warehouses w ON a.default_warehouse_id = w.id
                    WHERE v.id = $1
                `, [variantIdValue]);
                
                if (articleWh.rows.length > 0 && articleWh.rows[0].default_warehouse_id) {
                    targetWarehouseId = articleWh.rows[0].default_warehouse_id;
                    console.log(`[MANUAL-REMITOS] Using article's default warehouse: ${targetWarehouseId} (${articleWh.rows[0].wh_name})`);
                }
            } else if (inputIdValue) {
                // Inputs: route to warehouse matching input type (MP → MP, SE → SE)
                const inputTypeRes = await client.query('SELECT type FROM inputs WHERE id = $1 AND empresa_id = $2', [inputIdValue, empresaId]);
                const inputType = inputTypeRes.rows[0]?.type || 'MP';
                targetWarehouseId = await getWarehouseByType(empresaId, inputType);
                console.log(`[MANUAL-REMITOS] Input type ${inputType} -> warehouse ${targetWarehouseId}`);
            } else {
                // Item has no variantId or inputId - try to resolve via description
                // Extract article name from description (format: "ArticleName - Color (Size)")
                const descMatch = item.description?.match(/^([^-]+)/);
                if (descMatch) {
                    const articleName = descMatch[1].trim();
                    console.log(`[MANUAL-REMITOS] Trying to resolve variant from description: "${articleName}"`);
                    
                    // Find the UNICO variant for this article
                    const variantResolve = await client.query(`
                        SELECT v.id, a.default_warehouse_id, w.name as wh_name
                        FROM variants v
                        JOIN articles a ON v.articleid = a.id
                        JOIN colors c ON v.colorid = c.id
                        JOIN sizes s ON v.sizeid = s.id
                        LEFT JOIN warehouses w ON a.default_warehouse_id = w.id
                        WHERE a.name = $1 
                        AND c.code = 'UNICO' 
                        AND s.code = 'UNICO'
                        LIMIT 1
                    `, [articleName]);
                    
                    if (variantResolve.rows.length > 0) {
                        resolvedVariantId = variantResolve.rows[0].id;
                        if (variantResolve.rows[0].default_warehouse_id) {
                            targetWarehouseId = variantResolve.rows[0].default_warehouse_id;
                        }
                        console.log(`[MANUAL-REMITOS] Resolved variant ${resolvedVariantId} from description, WH: ${targetWarehouseId}`);
                    }
                }
            }
            
            // Validation: At least one of resolvedVariantId or inputIdValue must be present
            if (resolvedVariantId === null && inputIdValue === null) {
                console.error('[MANUAL-REMITOS] WARNING: Item has neither variantId nor inputId, skipping stock movement');
                await client.query(`
                    INSERT INTO manualremitoitems (
                        remitoid, variantid, input_id, poid, quantity, description, warehouse_id, unitprice, ivarate
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                `, [remitoId, null, null, itemPoId, qty, item.description, targetWarehouseId, item.unitPrice || 0, item.ivaRate || 21]);
                
                if (itemPoItemId) {
                    await client.query(`
                        UPDATE purchase_order_items 
                        SET received_qty = COALESCE(received_qty, 0) + $1 
                        WHERE id = $2
                    `, [qty, itemPoItemId]);
                }
                continue;
            }
            
            // Insert remito item with resolved variant
            await client.query(`
                INSERT INTO manualremitoitems (
                    remitoid, variantid, input_id, poid, quantity, description, warehouse_id, unitprice, ivarate
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [remitoId, resolvedVariantId, inputIdValue, itemPoId, qty, item.description, targetWarehouseId, item.unitPrice || 0, item.ivaRate || 21]);

            // Impact Stock (Entry) - USE resolved variant and target warehouse
            const moveResult = await client.query(
                `SELECT move_stock($1, $2, $3, $4, NULL, $5, $6, $7, $8) AS done`,
                [
                    stockEmpresaId, 
                    resolvedVariantId, 
                    inputIdValue, 
                    qty, 
                    targetWarehouseId, 
                    (req as any).user?.id || 1, 
                    'Remito Recepción', 
                    internalNumber
                ]
            );
            console.log(`[MANUAL-REMITOS] move_stock result:`, JSON.stringify(moveResult.rows[0]), `-> WH:${targetWarehouseId}, variant:${resolvedVariantId}`);

            // Auto-generate serials for trazable variants
            if (resolvedVariantId) {
                const trazableRes = await client.query(`
                    SELECT a.trazable FROM variants v
                    JOIN articles a ON v.articleid = a.id
                    WHERE v.id = $1
                `, [resolvedVariantId]);
                if (trazableRes.rows.length > 0 && trazableRes.rows[0].trazable) {
                    await generateSerialsForRemito(client, empresaId, remitoId, resolvedVariantId, null, qty, targetWarehouseId, (req as any).user?.id || 1);
                }
            } else if (inputIdValue) {
                // Auto-generate serials for trazable inputs (MP)
                const trazableRes = await client.query(`
                    SELECT trazable FROM inputs WHERE id = $1
                `, [inputIdValue]);
                if (trazableRes.rows.length > 0 && trazableRes.rows[0].trazable) {
                    await generateSerialsForRemito(client, empresaId, remitoId, null, inputIdValue, qty, targetWarehouseId, (req as any).user?.id || 1);
                }
            }

            // Update Purchase Order Item if linked
            if (itemPoItemId) {
                await client.query(`
                    UPDATE purchase_order_items 
                    SET received_qty = COALESCE(received_qty, 0) + $1 
                    WHERE id = $2
                `, [qty, itemPoItemId]);
            }
        }

        // 4. Update PO statuses if linked
        for (const pid of allPoIds) {
            const sumRes = await client.query(`
                SELECT SUM(quantity) as total_ordered, SUM(received_qty) as total_received 
                FROM purchase_order_items WHERE poid = $1
            `, [pid]);
            const { total_ordered, total_received } = sumRes.rows[0];
            const newStatus = total_received >= total_ordered ? 'Received' : 'PartiallyReceived';
            await client.query('UPDATE purchase_orders SET status = $1 WHERE id = $2', [newStatus, pid]);
        }

        await client.query('COMMIT');
        console.log('[MANUAL-REMITOS] SUCCESS - Remito ID:', remitoId);

        // Crear tarea de putaway automática (WMS si el depósito usa ubicaciones)
        let putawayTasks: any[] = [];
        try {
            putawayTasks = await logisticsHelper.createPutawayTaskForRemito(remitoId, empresaId);
            if (putawayTasks.length > 0) {
                console.log('[MANUAL-REMITOS] Putaway tasks created:', putawayTasks.length);
            }
        } catch (pwErr: any) {
            console.error('[MANUAL-REMITOS] Error creating putaway task:', pwErr.message);
        }

        res.status(201).json({
            id: remitoId,
            message: 'Remito registrado con éxito',
            internalNumber,
            putaway_tasks: putawayTasks.length > 0 ? putawayTasks : undefined
        });
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error('[MANUAL-REMITOS] ERROR FULL:', JSON.stringify(err, null, 2));
        console.error('[MANUAL-REMITOS] ERROR MESSAGE:', err.message);
        console.error('[MANUAL-REMITOS] ERROR CODE:', err.code);
        console.error('[MANUAL-REMITOS] ERROR DETAIL:', err.detail);
        res.status(500).json({ 
            error: 'Error al registrar remito', 
            details: err.message,
            code: err.code,
            detail: err.detail
        });
    } finally {
        client.release();
    }
});
router.get('/iva-purchases', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { month, year } = req.query;
    if (!month || !year) return res.status(400).json({ error: 'Month and Year required' });
    try {
        const result = await query(`
            SELECT 
                p.docdate as fecha,
                COALESCE(p.doctype, 'Factura') as tipo_comprobante,
                LPAD(COALESCE(p.afip_ptovta, 1)::text, 5, '0') || '-' || LPAD(COALESCE(p.docnumber, p.id::text), 8, '0') as numero_comprobante,
                COALESCE(pr.legalname, pr.name, 'Proveedor') as proveedor_nombre,
                COALESCE(pr.taxid, '00000000000') as proveedor_cuit,
                COALESCE(p.netovalue, 0) as neto_gravado,
                0 as no_gravado,
                COALESCE(p.ivavalue, 0) as iva_credito,
                COALESCE(p.percepcioniva, 0) + COALESCE(p.percepcioniibb, 0) as percepciones,
                COALESCE(p.total, 0) as total
            FROM purchases p
            LEFT JOIN providers pr ON p.providerid = pr.id
            WHERE p.empresa_id = $1::int AND EXTRACT(MONTH FROM p.docdate) = $2::int AND EXTRACT(YEAR FROM p.docdate) = $3::int
            ORDER BY p.docdate ASC
        `, [empresaId, Number(month), Number(year)]);
        res.json(result.rows);
    } catch (err: any) { res.status(500).json({ error: 'Error al obtener libro IVA compras', details: err.message }); }
});

router.get('/search-articles', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId, q, priceListId } = req.query;
    
    const searchTerm = q ? `%${q}%` : '%';
    const provId = providerId ? providerId : null;
    
    try {
        const result = await query(`
            SELECT 
                v.id as variant_id, v.id as variantid, null as input_id, a.name || ' - ' || c.name || ' (' || s.code || ')' as description,
                v.barcode, t.name as iva_name, a.providerid, 'Articulo' as origin, COALESCE(pr.price, 0) as price
            FROM variants v
            JOIN articles a ON v.articleid = a.id
            JOIN colors c ON v.colorid = c.id
            JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN taxonomies t ON a.ivaVentasId = t.id
            LEFT JOIN prices pr ON pr.variantid = v.id AND pr.pricelistid = $4
            WHERE a.empresa_id = $1 
            AND (a.providerid = $2 OR a.providerid IS NULL OR $2 IS NULL)
            AND (a.name ILIKE $3 OR a.sku ILIKE $3 OR v.barcode ILIKE $3)
            UNION ALL
            SELECT 
                null as variant_id, null as variantid, i.id as input_id, i.name as description, i.sku as barcode,
                null as iva_name, i.provider_id as providerid, 'Insumo' as origin, COALESCE(pr.price, i.cost, 0) as price
            FROM inputs i
            LEFT JOIN prices pr ON pr.inputid = i.id AND pr.pricelistid = $4
            WHERE i.empresa_id = $1 
            AND (i.provider_id = $2 OR i.provider_id IS NULL OR $2 IS NULL)
            AND (i.name ILIKE $3 OR i.sku ILIKE $3)
            LIMIT 50
        `, [empresaId, provId, searchTerm, priceListId || null]);
        res.json(result.rows);
    } catch (err: any) { 
        console.error('Search error:', err.message);
        res.status(500).json({ error: 'Error al buscar artículos: ' + err.message }); 
    }
});

router.get('/pending-deliveries', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT p.id as purchase_id, p.docnumber, p.docdate, pr.name as provider_name,
                json_agg(json_build_object('id', pi.id, 'description', pi.description, 'variantId', pi.variantid, 'inputId', pi.input_id, 'unitPrice', pi.unitprice, 'quantity', pi.quantity, 'received', pi.receivedquantity)) as items
            FROM purchases p
            JOIN providers pr ON p.providerid = pr.id
            JOIN purchaseitems pi ON p.id = pi.purchaseid
            WHERE p.empresa_id = $1 AND p.deliverytype = 'Posterior'
            GROUP BY p.id, pr.name HAVING SUM(pi.quantity) > SUM(pi.receivedquantity)
        `, [empresaId]);
        res.json(result.rows);
    } catch (err: any) { res.status(500).json({ error: 'Error al buscar pendientes' }); }
});

router.post('/receive-delivery', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { purchaseId, items } = req.body;
    if (!purchaseId || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'purchaseId e items requeridos' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const purchaseRes = await client.query(
            'SELECT id, providerid, docnumber, docdate FROM purchases WHERE id = $1 AND empresa_id = $2',
            [purchaseId, empresaId]
        );
        if (purchaseRes.rows.length === 0) {
            await client.query('ROLLBACK'); client.release();
            return res.status(404).json({ error: 'Compra no encontrada' });
        }
        const purchase = purchaseRes.rows[0];

        // Resolve warehouse per item based on product type
        for (const item of items) {
            if (!item.qtyToReceive || item.qtyToReceive <= 0) continue;

            // Determine warehouse matching the product type
            let itemWhId: number | null = null;
            if (item.variantId) {
                const whRes = await client.query(
                    `SELECT get_warehouse_for_product($1, (SELECT COALESCE(product_type, 'PT') FROM variants WHERE id = $2 LIMIT 1)) as wh_id`,
                    [empresaId, item.variantId]
                );
                itemWhId = whRes.rows[0]?.wh_id;
            } else if (item.inputId) {
                const whRes = await client.query(
                    `SELECT get_warehouse_for_product($1, (SELECT COALESCE(type, 'MP') FROM inputs WHERE id = $2 LIMIT 1)) as wh_id`,
                    [empresaId, item.inputId]
                );
                itemWhId = whRes.rows[0]?.wh_id;
            }

            // Fallback to default intake warehouse
            if (!itemWhId) {
                itemWhId = await getWarehouseForIntake(empresaId);
            }

            if (!itemWhId) {
                await client.query('ROLLBACK'); client.release();
                return res.status(400).json({ error: `No hay depósito configurado para item ${item.variantId || item.inputId}` });
            }

            // Update received quantity on purchase item
            await client.query(`
                UPDATE purchaseitems 
                SET receivedquantity = COALESCE(receivedquantity, 0) + $1
                WHERE id = $2 AND purchaseid = $3
            `, [item.qtyToReceive, item.itemId, purchaseId]);

            // Move stock
            if (item.variantId) {
                await client.query(
                    `SELECT move_stock($1, $2, NULL, $3, NULL, $4, $5, 'Ingreso Diferido', $6) AS done`,
                    [empresaId, item.variantId, item.qtyToReceive, itemWhId, (req as any).user?.id || 1, purchase.docnumber]
                );
                await client.query(`
                    INSERT INTO provider_prices (empresa_id, providerid, variantid, price, notes)
                    VALUES ($1, $2, $3, $4, $5)
                `, [empresaId, purchase.providerid, item.variantId, item.unitPrice || 0, `Ingreso Diferido ${purchase.docnumber}`]);
            } else if (item.inputId) {
                await client.query(
                    `SELECT move_stock($1, NULL, $2, $3, NULL, $4, $5, 'Ingreso Diferido', $6) AS done`,
                    [empresaId, item.inputId, item.qtyToReceive, itemWhId, (req as any).user?.id || 1, purchase.docnumber]
                );
                await client.query(`
                    INSERT INTO provider_prices (empresa_id, providerid, input_id, price, notes)
                    VALUES ($1, $2, $3, $4, $5)
                `, [empresaId, purchase.providerid, item.inputId, item.unitPrice || 0, `Ingreso Diferido ${purchase.docnumber}`]);
            }
        }

        await client.query('COMMIT');
        res.json({ success: true, message: 'Stock actualizado correctamente' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error('[RECEIVE-DELIVERY] Error:', err.message);
        res.status(500).json({ error: 'Error al procesar el ingreso' });
    } finally {
        client.release();
    }
});

router.get('/receipts-history', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId, startDate, endDate, remitoNumber, internalNumber, status } = req.query;

    try {
        let manualWhere = 'WHERE r.empresa_id = $1';
        let purchaseWhere = 'WHERE p.empresa_id = $1';
        let params: any[] = [empresaId];

        if (providerId) {
            params.push(providerId);
            manualWhere += ` AND r.providerid = $${params.length}`;
            purchaseWhere += ` AND p.providerid = $${params.length}`;
        }
        if (startDate) {
            params.push(startDate);
            manualWhere += ` AND r.docdate >= $${params.length}`;
            purchaseWhere += ` AND p.docdate >= $${params.length}`;
        }
        if (endDate) {
            params.push(endDate);
            manualWhere += ` AND r.docdate <= $${params.length}`;
            purchaseWhere += ` AND p.docdate <= $${params.length}`;
        }
        if (remitoNumber) {
            params.push(`%${remitoNumber}%`);
            manualWhere += ` AND r.remitonumber ILIKE $${params.length}`;
            purchaseWhere += ` AND p.remitonumber ILIKE $${params.length}`;
        }
        if (internalNumber) {
            params.push(`%${internalNumber}%`);
            manualWhere += ` AND r.internal_number ILIKE $${params.length}`;
        }
        if (status) {
            params.push(status);
            manualWhere += ` AND r.status = $${params.length}`;
            if (status === 'Invoiced') {
                purchaseWhere += ` AND 1=1`;
            } else {
                purchaseWhere += ` AND 1=0`;
            }
        }

        // NEW Count Query for receipts-history
        const countQuery = `
            SELECT COUNT(*) FROM (
                SELECT r.id FROM manualremitos r JOIN providers pr ON r.providerid = pr.id ${manualWhere}
                UNION ALL
                SELECT p.id FROM purchases p JOIN providers pr ON p.providerid = pr.id ${purchaseWhere} AND p.deliverytype = 'Inmediata' AND p.remitonumber IS NOT NULL
            ) AS combined
        `;
        const countResult = await query(countQuery, params);
        const totalCount = parseInt(countResult.rows[0].count);

        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 100;
        const offset = (page - 1) * limit;

        const queryStr = `
            SELECT 
                'ManualRemito' as source,
                r.id, r.remitonumber as "remitoNumber", r.internal_number as "internalNumber", r.docdate as "docDate", 
                pr.name as provider_name,
                r.status,
                r.notes,
                (SELECT docnumber FROM purchases WHERE linkedremitoid = r.id AND empresa_id = r.empresa_id LIMIT 1) as "invoiceNumber",
                (SELECT id FROM purchases WHERE linkedremitoid = r.id AND empresa_id = r.empresa_id LIMIT 1) as "purchaseId",
                COALESCE((
                    SELECT po.ordernumber FROM manualremitoitems mri
                    JOIN purchase_orders po ON mri.poid = po.id
                    WHERE mri.remitoid = r.id AND mri.poid IS NOT NULL LIMIT 1
                ), '') as oc_number
            FROM manualremitos r
            JOIN providers pr ON r.providerid = pr.id
            ${manualWhere}
            
            UNION ALL
            
            SELECT 
                'Purchase' as source,
                p.id, p.remitonumber as "remitoNumber", p.remitonumber as "internalNumber", p.docdate as "docDate",
                pr.name as provider_name,
                'Finalizado' as status,
                p.notes,
                p.docnumber as "invoiceNumber",
                p.id as "purchaseId",
                COALESCE((SELECT ordernumber FROM purchase_orders WHERE id = p.source_order_id), '') as oc_number
            FROM purchases p
            JOIN providers pr ON p.providerid = pr.id
            ${purchaseWhere}
            AND p.deliverytype = 'Inmediata' AND p.remitonumber IS NOT NULL
            
            ORDER BY "docDate" DESC
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `;

        const finalParams = [...params, limit, offset];
        const result = await query(queryStr, finalParams);
        res.json({
            data: result.rows,
            pagination: {
                total: totalCount,
                page: page,
                limit: limit,
                totalPages: Math.ceil(totalCount / limit)
            }
        });
    } catch (err: any) {
        console.error('[RECEIPTS HISTORY ERROR]:', err);
        res.status(500).json({ error: 'Error al obtener el historial de ingresos', details: err.message });
    }
});

router.get('/cost-deviations', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            WITH RankedPurchaseItems AS (
                SELECT 
                    pi.id as item_id,
                    pi.purchaseid,
                    pi.variantid,
                    pi.unitprice,
                    p.docdate,
                    p.docnumber,
                    p.providerid,
                    ROW_NUMBER() OVER (PARTITION BY pi.variantid, p.providerid ORDER BY p.docdate DESC, p.id DESC) as rn,
                    LAG(pi.unitprice) OVER (PARTITION BY pi.variantid, p.providerid ORDER BY p.docdate ASC, p.id ASC) as prev_price
                FROM purchaseitems pi
                JOIN purchases p ON pi.purchaseid = p.id
                WHERE p.empresa_id = $1 AND pi.variantid IS NOT NULL
            ),
            LatestSupplierListPrices AS (
                SELECT DISTINCT ON (p.variantid, pl.providerid)
                    p.variantid, p.price as list_price, pl.name as list_name, pl.providerid
                FROM prices p
                JOIN pricelists pl ON p.pricelistid = pl.id
                WHERE pl.empresa_id = $1 AND pl.type = 'Purchase' AND pl.active = true
                ORDER BY p.variantid, pl.providerid, p.id DESC
            )
            SELECT 
                rpi.purchaseid as purchase_id,
                rpi.docnumber,
                rpi.docdate,
                pr.name as provider_name,
                a.name as product_name,
                c.name as color,
                s.code as size,
                rpi.unitprice::numeric as actual_price,
                COALESCE(lsp.list_price, rpi.prev_price)::numeric as reference_price,
                CASE 
                    WHEN lsp.list_price IS NOT NULL THEN 'Lista Proveedor: ' || lsp.list_name
                    WHEN rpi.prev_price IS NOT NULL THEN 'Compra Anterior'
                    ELSE NULL
                END as reference_source,
                CASE 
                    WHEN COALESCE(lsp.list_price, rpi.prev_price) IS NOT NULL
                    THEN ((rpi.unitprice - COALESCE(lsp.list_price, rpi.prev_price)) 
                          / NULLIF(COALESCE(lsp.list_price, rpi.prev_price), 0)) * 100
                    ELSE NULL
                END as deviation_percentage
            FROM RankedPurchaseItems rpi
            JOIN purchases p ON rpi.purchaseid = p.id
            JOIN providers pr ON p.providerid = pr.id
            JOIN variants v ON rpi.variantid = v.id
            JOIN articles a ON v.articleid = a.id
            JOIN colors c ON v.colorid = c.id
            JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN LatestSupplierListPrices lsp ON rpi.variantid = lsp.variantid AND p.providerid = lsp.providerid
            WHERE p.empresa_id = $1
            AND COALESCE(lsp.list_price, rpi.prev_price) IS NOT NULL
            AND ABS(
                ((rpi.unitprice - COALESCE(lsp.list_price, rpi.prev_price)) 
                 / NULLIF(COALESCE(lsp.list_price, rpi.prev_price), 0)) * 100
            ) > 0.01
            ORDER BY rpi.docdate DESC, deviation_percentage DESC NULLS LAST
            LIMIT 200
        `, [empresaId]);
        res.json(result.rows);
    } catch (err: any) {
        console.error('[COST DEVIATIONS ERROR]:', err);
        res.status(500).json({ error: 'Error al generar reporte de desviaciones', details: err.message });
    }
});

router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { 
        page = 1, 
        limit = 20, 
        providerId, 
        startDate, 
        endDate, 
        sortBy = 'docdate', 
        sortOrder = 'DESC',
        search,
        status
    } = req.query;

    const offset = (Number(page) - 1) * Number(limit);
    
    try {
        let whereClause = 'WHERE p.empresa_id = $1';
        let params: any[] = [empresaId];
        
        if (providerId) {
            params.push(providerId);
            whereClause += ` AND p.providerid = $${params.length}`;
        }
        if (startDate) {
            params.push(startDate);
            whereClause += ` AND p.docdate >= $${params.length}`;
        }
        if (endDate) {
            params.push(endDate);
            whereClause += ` AND p.docdate <= $${params.length}`;
        }
        if (search) {
            params.push(`%${search}%`);
            whereClause += ` AND p.docnumber ILIKE $${params.length}`;
        }
        if (status) {
            if (status === 'paid') {
                whereClause += ` AND (p.total - COALESCE((SELECT SUM(monto) FROM cuentas_corrientes WHERE purchase_id = p.id AND tipo = 'ABONO'), 0)) <= 0.01`;
            } else if (status === 'unpaid') {
                whereClause += ` AND (p.total - COALESCE((SELECT SUM(monto) FROM cuentas_corrientes WHERE purchase_id = p.id AND tipo = 'ABONO'), 0)) > 0.01`;
            }
        }

        // Count for pagination
        const countRes = await query(`SELECT COUNT(*) FROM purchases p ${whereClause}`, params);
        const totalCount = parseInt(countRes.rows[0].count);

        // Main Query
        const sql = `
            SELECT p.*, pr.name as provider_name, pr.taxid as provider_taxid, pl.name as pricelist_name,
                   mr.remitonumber as linked_remito_number, mr.internal_number as linked_internal_number, u.username as creator_name,
                   COALESCE(
                       (SELECT po.ordernumber FROM purchase_orders po 
                        WHERE po.id = p.source_order_id LIMIT 1),
                       (SELECT po.ordernumber FROM purchase_order_items poi 
                        JOIN purchase_orders po ON poi.poid = po.id 
                        WHERE po.empresa_id = p.empresa_id AND po.providerid = p.providerid 
                        ORDER BY po.created_at DESC LIMIT 1)
                   ) as purchase_order_number,
                   (SELECT COALESCE(SUM(monto), 0) FROM cuentas_corrientes WHERE purchase_id = p.id AND tipo = 'ABONO') as total_pagado,
                   CASE WHEN p.linkedremitoid IS NOT NULL OR p.source_order_id IS NOT NULL THEN true ELSE false END as has_links
            FROM purchases p
            JOIN providers pr ON p.providerid = pr.id
            LEFT JOIN pricelists pl ON p.pricelistid = pl.id
            LEFT JOIN manualremitos mr ON p.linkedremitoid = mr.id
            LEFT JOIN users u ON p.user_id = u.id
            ${whereClause}
            ORDER BY ${sortBy} ${sortOrder}
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `;
        
        const finalParams = [...params, Number(limit), offset];
        const result = await query(sql, finalParams);

        res.json({
            data: result.rows,
            pagination: {
                total: totalCount,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(totalCount / Number(limit))
            }
        });
    } catch (err: any) {
        console.error('[PURCHASES LIST ERROR]:', err);
        res.status(500).json({ error: 'Error al obtener listado de compras' });
    }
});


/**
 * REGISTRO DE NOTA DE CREDITO / DEBITO (Asociada)
 */
router.post('/nota', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const {
        parentPurchaseId, tipoDocumentoId, docType, docNumber, docDate,
        items, notes, motiveType,
    } = req.body;

    if (!parentPurchaseId || !tipoDocumentoId || !docType || !docNumber || !docDate) {
        return res.status(400).json({ error: 'Faltan datos obligatorios para la nota.' });
    }

    let totalCalculado = 0;
    let netoCalculado = 0;
    let ivaCalculado = 0;
    for (const item of items) {
        const itemTotal = Number(item.qty) * Number(item.unitPrice);
        const itemIva = itemTotal * (Number(item.ivaRate) / 100);
        netoCalculado += itemTotal;
        ivaCalculado += itemIva;
        totalCalculado += (itemTotal + itemIva);
    }
    
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const userId = (req as any).user?.id || null;

        const noteRes = await client.query(`
            INSERT INTO purchases (
                empresa_id, providerid, doctype, docnumber, docdate,
                netovalue, ivavalue, total, notes, tipo_documento_id, parent_purchase_id, is_rectificativa, user_id, afip_ptovta
            ) 
            SELECT empresa_id, providerid, $3, $4, $5, $6, $7, $8, $9, $10, id, $11, $12, afip_ptovta
            FROM purchases WHERE id = $2 AND empresa_id = $1
            RETURNING id
        `, [
            empresaId, parentPurchaseId, docType, docNumber, docDate,
            netoCalculado, ivaCalculado, totalCalculado, notes, tipoDocumentoId, parentPurchaseId, !isCurrentPeriod(docDate), userId
        ]);
        
        const noteId = noteRes.rows[0].id;

        const isNC = docType.includes('Nota de Crédito');
        const ccTipo = isNC ? 'ABONO' : 'CARGO';
        const providerIdRes = await client.query('SELECT providerid FROM purchases WHERE id = $1', [parentPurchaseId]);
        const providerId = providerIdRes.rows[0].providerid;

        await client.query(`
            INSERT INTO cuentas_corrientes (
                empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, purchase_id
            ) VALUES ($1, 'PROVEEDOR', $2, $3, $4, $5, $6)
        `, [
            empresaId, providerId, ccTipo, Math.abs(totalCalculado), `Nota ${docType} ${docNumber}`, noteId
        ]);

        if (motiveType === 'Fisico' && items) {
            for (const item of items) {
                const qtyImpact = isNC ? Number(item.qty) : -Number(item.qty);
                
                if (item.variantId) {
                    const whId = await getWarehouseForIntake(empresaId);
                    await client.query(
                        `SELECT move_stock($1, $2, NULL, $3, NULL, $4, $5, 'Nota NC/ND', 'Nota') AS done`,
                        [empresaId, item.variantId, qtyImpact, whId, (req as any).user?.id || 1]
                    );
                } else if (item.input_id) {
                    const whId = await getWarehouseForIntake(empresaId);
                    await client.query(
                        `SELECT move_stock($1, NULL, $2, $3, NULL, $4, $5, 'Nota NC/ND', 'Nota') AS done`,
                        [empresaId, item.input_id, qtyImpact, whId, (req as any).user?.id || 1]
                    );
                }
            }
        }
        
        for (const item of items) {
            await client.query(`
                INSERT INTO purchaseitems (
                    purchaseid, empresa_id, description, quantity, unitprice, ivarate, ivaamount, linetotal, variantid, input_id
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            `, [
                noteId, empresaId, item.description, item.qty, item.unitPrice, 
                item.ivaRate, (item.qty * item.unitPrice * item.ivaRate / 100), (item.qty * item.unitPrice * (1 + item.ivaRate / 100)), item.variantId || null, item.input_id || null
            ]);
        }

        await client.query('COMMIT');
        res.status(201).json({ id: noteId, message: 'Nota registrada con éxito' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: 'Error al registrar nota', details: err.message });
    } finally {
        client.release();
    }
});


/**
 * REGISTRO DE NUEVA COMPRA (Circuit of Purchases)

 * Soporta vinculación de Remito Manual
 */
router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const {
        providerId, docType, docNumber, docDate,
        neto, iva, total, percepcionIVA, percepcionIIBB, notes,
        items, priceListId, remitoNumber, deliveryType
    } = req.body;

    const bodyLinkedId = req.body.linkedremitoid || req.body.linkedRemitoId;

    // VALIDACIONES CONTABLES
    if (docType === 'Factura A' && (!iva || Number(iva) <= 0)) {
        return res.status(400).json({ error: 'La Factura A exige discriminar el IVA.' });
    }

    const checkTotal = Number(neto || 0) + Number(iva || 0) + Number(percepcionIVA || 0) + Number(percepcionIIBB || 0);
    if (Math.abs(checkTotal - Number(total || 0)) > 0.1) {
        return res.status(400).json({
            error: 'Discrepancia matemática',
            details: `Neto + IVA + Percepciones (${checkTotal.toFixed(2)}) != Total (${total})`
        });
    }

    const client = await pool.connect();
    try {
        console.log('[PURCHASES] Recibiendo datos:', { providerId, docType, docNumber, neto, iva, total, itemsCount: items?.length });
        await client.query('BEGIN');

        // Normalizar Remito ID
        let normalizedRemitoId: number | null = null;
        if (bodyLinkedId !== undefined && bodyLinkedId !== null && bodyLinkedId !== '' && bodyLinkedId !== 'null' && bodyLinkedId !== 'undefined') {
            normalizedRemitoId = parseInt(String(bodyLinkedId), 10);
        }

        // 1. Insertar Compra
        const userId = (req as any).user?.id || null;
        const sourceOrderId = req.body.sourceOrderId || req.body.source_order_id || null;

        const purchaseRes = await client.query(`
            INSERT INTO purchases (
                empresa_id, providerid, doctype, docnumber, docdate,
                netovalue, ivavalue, percepcioniva, percepcioniibb, total,
                notes, pricelistid, remitonumber, deliverytype, linkedremitoid, source_order_id, user_id, afip_ptovta
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
            RETURNING id
        `, [
            empresaId, providerId, docType, docNumber, docDate,
            Number(neto) || 0, Number(iva) || 0, Number(percepcionIVA || 0), Number(percepcionIIBB || 0), Number(total) || 0,
            notes || '', priceListId || null, remitoNumber || null, deliveryType || 'Inmediata',
            normalizedRemitoId, sourceOrderId, userId,
            req.body.afipPtovta || req.body.afip_ptovta || 1
        ]);

        const purchaseId = purchaseRes.rows[0].id;

        // 1.c Actualizar estado del remito vinculado si existe
        if (normalizedRemitoId) {
            await client.query(`UPDATE manualremitos SET status = 'Invoiced' WHERE id = $1 AND empresa_id = $2`, [normalizedRemitoId, empresaId]);
        }

        // 1.b Registrar deuda en cuentas_corrientes
        await client.query(`
            INSERT INTO cuentas_corrientes (
                empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, purchase_id
            ) VALUES ($1, 'PROVEEDOR', $2, 'CARGO', $3, $4, $5)
        `, [
            empresaId, providerId, Number(total) || 0, `Factura de Compra ${docNumber}`, purchaseId
        ]);

        // 2. Insertar Items e Impactar Stock
        if (items && Array.isArray(items)) {
            console.log('[PURCHASES] Insertando items:', items);
            for (const item of items) {
                try {
                    await client.query(`
                        INSERT INTO purchaseitems (
                            purchaseid, empresa_id, description, quantity, unitprice, 
                            ivarate, ivaamount, linetotal, variantid, input_id, receivedquantity
                        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                    `, [
                        purchaseId, empresaId, item.description, item.qty, item.unitPrice,
                        item.ivaRate, item.ivaAmount, item.lineTotal, item.variantId || null, item.input_id || null,
                        normalizedRemitoId ? item.qty : (deliveryType === 'Inmediata' ? item.qty : 0)
                    ]);
                } catch (itemErr: any) {
                    console.error('[PURCHASES] Error inserting item:', itemErr.message);
                    throw itemErr;
                }
                const shouldMoveStock = !normalizedRemitoId && deliveryType === 'Inmediata';

                // --- INTELLIGENT COST MANAGEMENT & STOCK MOVEMENT ---
                if (item.variantId) {
                    const whId = await getWarehouseForIntake(empresaId);
                    
                    if (shouldMoveStock) {
                        await client.query(
                            `SELECT move_stock($1, $2, NULL, $3, NULL, $4, $5, 'Compra', 'Entrada') AS done`,
                            [empresaId, item.variantId, item.qty, whId, (req as any).user?.id || 1]
                        );
                    }

                    await client.query(`
                        INSERT INTO provider_prices (empresa_id, providerid, variantid, price, notes)
                        VALUES ($1, $2, $3, $4, $5)
                    `, [Number(empresaId), Number(providerId), Number(item.variantId), Number(item.unitPrice), `Compra ${docNumber}`]);

                } else if (item.input_id) {
                    const whId = await getWarehouseForIntake(empresaId);
                    
                    if (shouldMoveStock) {
                        await client.query(`SELECT move_stock($1, NULL, $2, $3, NULL, $4, $5, 'Compra', $6) AS done`, 
                            [empresaId, item.input_id, Number(item.qty), whId, (req as any).user?.id || 1, purchaseId]);
                    }
                    
                    await client.query(`
                        UPDATE inputs SET cost = $1, last_buy_date = CURRENT_TIMESTAMP
                        WHERE id = $2 AND empresa_id = $3
                    `, [Number(item.unitPrice), Number(item.input_id), Number(empresaId)]);

                    await client.query(`
                        INSERT INTO provider_prices (empresa_id, providerid, input_id, price, notes)
                        VALUES ($1, $2, $3, $4, $5)
                    `, [Number(empresaId), Number(providerId), Number(item.input_id), Number(item.unitPrice), `Compra ${docNumber}`]);
                }
            }
        }

        // 6. Update PO status if all items received
        const poIdsToUpdate = req.body.poIds ? req.body.poIds : (req.body.poId ? [req.body.poId] : []);
        for (const pid of poIdsToUpdate) {
            const sumRes = await client.query(`
                SELECT SUM(quantity) as total_ordered, SUM(received_qty) as total_received
                FROM purchase_order_items WHERE poid = $1
            `, [pid]);
            const { total_ordered, total_received } = sumRes.rows[0];
            const newPoStatus = total_received >= total_ordered ? 'Received' : 'PartiallyReceived';
            await client.query("UPDATE purchase_orders SET status = $1 WHERE id = $2", [newPoStatus, pid]);
        }

        await client.query('COMMIT');
        res.status(201).json({ id: purchaseId, message: 'Compra registrada con éxito' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error('[PURCHASE ERROR]:', err);
        res.status(500).json({ error: 'Error al procesar la compra', details: err.message });
    } finally {
        client.release();
    }
});

router.delete('/manual-remitos/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const remito = await client.query('SELECT * FROM manualremitos WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (remito.rowCount === 0) return res.status(404).json({ error: 'Remito no encontrado' });
        if (remito.rows[0].status !== 'Pending') return res.status(403).json({ error: 'Ya facturado' });

        const items = await client.query('SELECT * FROM manualremitoitems WHERE remitoid = $1', [id]);
        for (const item of items.rows) {
            const whId = await getWarehouseForIntake(empresaId);
            if (item.variantid) {
                await client.query(
                    `SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Eliminar Compra', 'Baja') AS done`,
                    [empresaId, item.variantid, item.quantity, whId, (req as any).user?.id || 1]
                );
            } else if (item.input_id) {
                await client.query(
                    `SELECT move_stock($1, NULL, $2, $3, $4, NULL, $5, 'Eliminar Compra', 'Baja') AS done`,
                    [empresaId, item.input_id, item.quantity, whId, (req as any).user?.id || 1]
                );
            }
        }
        await client.query('DELETE FROM manualremitoitems WHERE remitoid = $1', [id]);
        await client.query('DELETE FROM manualremitos WHERE id = $1', [id]);
        await client.query('COMMIT');
        res.json({ message: 'Remito eliminado con éxito' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: 'Error al eliminar remito', details: err.message });
    } finally {
        client.release();
    }
});

/**
 * PURCHASE DETAILS, PAYMENTS & DELETION
 */
router.post('/bulk-pay', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId, cajaId, amount, paymentMethod, notes, allocations } = req.body;

    if (!providerId || !cajaId || !amount || !allocations || !Array.isArray(allocations)) {
        return res.status(400).json({ error: 'Faltan parámetros obligatorios.' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const userId = (req as any).user?.id || 1;

        const movRes = await client.query(`
            INSERT INTO movimientos (
                empresa_id, tipo, caja_id, monto, concepto, metodo_pago,
                estado, user_id, provider_id, created_at
            ) VALUES ($1, 'EGRESO', $2, $3, $4, $5, 'CONFIRMADO', $6, $7, NOW())
            RETURNING id
        `, [empresaId, cajaId, Number(amount), notes || `Pago masivo a proveedor`, paymentMethod || 'EFECTIVO', userId, providerId]);
        const movId = movRes.rows[0].id;

        await client.query('UPDATE cajas SET saldo_actual = saldo_actual - $1 WHERE id = $2 AND empresa_id = $3', [Number(amount), cajaId, empresaId]);

        for (const alloc of allocations) {
             await client.query(`
                INSERT INTO cuentas_corrientes (
                    empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, purchase_id, movimiento_id
                ) VALUES ($1, 'PROVEEDOR', $2, 'ABONO', $3, $4, $5, $6)
            `, [empresaId, providerId, Number(alloc.amount), `Pago parcial/total`, alloc.purchaseId, movId]);
        }

        await client.query('COMMIT');
        res.json({ message: 'Pago masivo registrado con éxito' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally { client.release(); }
});

router.post('/:id/pay', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { cajaId, amount, paymentMethod, notes } = req.body;

    if (!cajaId || !amount) {
        return res.status(400).json({ error: 'Faltan parámetros obligatorios (Caja y Monto).' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const purRes = await client.query('SELECT * FROM purchases WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (purRes.rowCount === 0) throw new Error('Compra no encontrada');
        const purchase = purRes.rows[0];
        const userId = (req as any).user?.id || 1;

        const movRes = await client.query(`
            INSERT INTO movimientos (
                empresa_id, tipo, caja_id, monto, concepto, metodo_pago,
                estado, user_id, provider_id, created_at
            ) VALUES ($1, 'EGRESO', $2, $3, $4, $5, 'CONFIRMADO', $6, $7, NOW())
            RETURNING id
        `, [empresaId, cajaId, Number(amount), notes || `Pago de Factura Compra ${purchase.docnumber}`, paymentMethod || 'EFECTIVO', userId, purchase.providerid]);
        const movId = movRes.rows[0].id;

        await client.query('UPDATE cajas SET saldo_actual = saldo_actual - $1 WHERE id = $2 AND empresa_id = $3', [Number(amount), cajaId, empresaId]);

        await client.query(`
            INSERT INTO cuentas_corrientes (
                empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, purchase_id, movimiento_id
            ) VALUES ($1, 'PROVEEDOR', $2, 'ABONO', $3, $4, $5, $6)
        `, [empresaId, purchase.providerid, Number(amount), `Pago de Factura ${purchase.docnumber}`, id, movId]);

        await client.query('COMMIT');
        res.json({ message: 'Pago registrado con éxito' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally { client.release(); }
});

router.get('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const purchase = await query(`
            SELECT p.*, pr.name as provider_name, w.name as warehouse_name,
                   mr.remitonumber as linked_remito_number, mr.internal_number as linked_internal_number,
                   po.ordernumber as purchase_order_number,
                   (SELECT COALESCE(SUM(monto), 0) FROM cuentas_corrientes WHERE purchase_id = p.id AND tipo = 'ABONO') as total_pagado,
                   CASE WHEN p.linkedremitoid IS NOT NULL OR p.source_order_id IS NOT NULL THEN true ELSE false END as has_links
            FROM purchases p
            JOIN providers pr ON p.providerid = pr.id
            LEFT JOIN warehouses w ON p.warehouse_id = w.id
            LEFT JOIN manualremitos mr ON p.linkedremitoid = mr.id
            LEFT JOIN purchase_orders po ON p.source_order_id = po.id
            WHERE p.id = $1 AND p.empresa_id = $2
        `, [id, empresaId]);
        
        if (purchase.rows.length === 0) return res.status(404).json({ error: 'Factura no encontrada o no pertenece a su empresa' });
        
        const items = await query(`
            SELECT pi.*, 
                   COALESCE(v.barcode, i.sku) as item_sku,
                   COALESCE(a.name || ' ' || c.name || ' (' || s.code || ')', i.name, pi.description) as description
            FROM purchaseitems pi
            LEFT JOIN variants v ON pi.variantid = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN inputs i ON pi.input_id = i.id
            WHERE pi.purchaseid = $1 AND pi.empresa_id = $2
        `, [id, empresaId]);
        
        const pagos = await query(`
            SELECT cc.*, m.metodo_pago, m.referencia
            FROM cuentas_corrientes cc
            LEFT JOIN movimientos m ON cc.movimiento_id = m.id
            WHERE cc.purchase_id = $1 AND cc.empresa_id = $2 AND cc.tipo = 'ABONO'
        `, [id, empresaId]);
        
        res.json({ 
            ...purchase.rows[0], 
            items: items.rows,
            pagos_aplicados: pagos.rows
        });
    } catch (err: any) { 
        console.error('[GET PURCHASE ERROR]:', err);
        res.status(500).json({ error: 'Error al obtener factura', detail: err.message }); 
    }
});

router.delete('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const check = await client.query(`
            SELECT id, linkedremitoid, source_order_id, 
                   (SELECT COUNT(*) FROM manualremitos WHERE linked_purchase_id = p.id) as linked_manual_remitos
            FROM purchases p WHERE id = $1 AND empresa_id = $2
        `, [id, empresaId]);

        if (check.rowCount === 0) return res.status(404).json({ error: 'Compra no encontrada' });
        
        const p = check.rows[0];
        if (p.linkedremitoid || p.source_order_id || p.linked_manual_remitos > 0) {
            return res.status(400).json({ error: 'La factura tiene comprobantes vinculados y no puede eliminarse' });
        }

        await client.query('DELETE FROM cuentas_corrientes WHERE purchase_id = $1 AND empresa_id = $2', [id, empresaId]);
        await client.query('DELETE FROM purchaseitems WHERE purchaseid = $1 AND empresa_id = $2', [id, empresaId]);
        await client.query('DELETE FROM purchases WHERE id = $1 AND empresa_id = $2', [id, empresaId]);

        await client.query('COMMIT');
        res.json({ message: 'Factura eliminada correctamente' });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: 'Error al eliminar factura', detail: err.message });
    } finally { client.release(); }
});

export default router;

// Helper: genera seriales para un remito (tanto variant como input)
async function generateSerialsForRemito(
    client: any, empresaId: number, remitoId: number,
    variantId: number | null, inputId: number | null,
    qty: number, warehouseId: number, userId: number
) {
    const serialRes = await client.query(`
        SELECT COALESCE(MAX(CAST(SUBSTRING(serial_number FROM LENGTH('E' || $2 || 'A')+1) AS INTEGER)), 0) + 1 as next_serial
        FROM serial_items WHERE empresa_id = $1 AND serial_number LIKE 'E' || $2 || 'A%'
    `, [empresaId, empresaId]);
    let nextSerial = serialRes.rows[0]?.next_serial || 1;

    for (let s = 0; s < qty; s++) {
        const serialNumber = `E${empresaId}A${nextSerial}`;
        nextSerial++;

        await client.query(`
            INSERT INTO serial_items (empresa_id, serial_number, variant_id, input_id, status, warehouse_id, remito_id, notes, created_at)
            VALUES ($1, $2, $3, $4, 'in_stock', $5, $6, 'Generado automáticamente desde Remito', CURRENT_TIMESTAMP)
            ON CONFLICT (empresa_id, serial_number) DO UPDATE SET
                variant_id = COALESCE(serial_items.variant_id, EXCLUDED.variant_id),
                input_id = COALESCE(serial_items.input_id, EXCLUDED.input_id),
                warehouse_id = COALESCE(serial_items.warehouse_id, EXCLUDED.warehouse_id),
                remito_id = COALESCE(serial_items.remito_id, EXCLUDED.remito_id),
                notes = CASE WHEN serial_items.notes LIKE 'Creado desde%' THEN 'Generado automáticamente desde Remito' ELSE serial_items.notes END
        `, [empresaId, serialNumber, variantId, inputId, warehouseId, remitoId]);

        if (variantId) {
            await client.query(`
                INSERT INTO label_print_history (empresa_id, source_type, source_id, article_id, variant_id, input_id, serial_number, sku, product_name, quantity, printed_by)
                SELECT $1, 'remito', $2, v.articleid, v.id, NULL, $3, COALESCE(a.sku, ''), a.name, 1, $4
                FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = $5
            `, [empresaId, remitoId, serialNumber, userId, variantId]);
        } else if (inputId) {
            await client.query(`
                INSERT INTO label_print_history (empresa_id, source_type, source_id, article_id, variant_id, input_id, serial_number, sku, product_name, quantity, printed_by)
                SELECT $1, 'remito', $2, NULL, NULL, i.id, $3, COALESCE(i.sku, ''), i.name, 1, $4
                FROM inputs i WHERE i.id = $5
            `, [empresaId, remitoId, serialNumber, userId, inputId]);
        }

        const siRes = await client.query(
            'SELECT id FROM serial_items WHERE serial_number = $1 AND empresa_id = $2',
            [serialNumber, empresaId]
        );
        await client.query(`
            INSERT INTO serial_movements (empresa_id, serial_id, serial_number, to_status, movement_type, reference_type, reference_id, notes)
            VALUES ($1, $2, $3, 'in_stock', 'receipt', 'remito', $4, 'Auto-generado desde recepción')
        `, [empresaId, siRes.rows[0]?.id, serialNumber, remitoId]);
    }
    console.log(`[MANUAL-REMITOS] Auto-generated ${qty} serials for ${variantId ? 'variant' : 'input'} ${variantId || inputId}`);
}
