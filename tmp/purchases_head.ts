import { Router, Request, Response } from 'express';
import pool, { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// HELPER: Verifica si un comprobante es del perÃ­odo actual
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
    } catch (err) { res.status(500).json({ error: 'Error al obtener prÃ³ximo nÃºmero de OC' }); }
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

    try {
        const countRes = await query(`SELECT COUNT(*) FROM purchase_orders WHERE empresa_id = $1`, [empresaId]);
        const totalCount = parseInt(countRes.rows[0].count);

        const result = await query(`
            SELECT po.*, pr.name as provider_name,
            (SELECT COALESCE(SUM(received_qty), 0) FROM purchase_order_items WHERE poid = po.id) as total_received,
            (SELECT COUNT(*) FROM manualremitos WHERE poid = po.id AND status != 'Cancelled') as total_remitos
            FROM purchase_orders po 
            JOIN providers pr ON po.providerid = pr.id 
            WHERE po.empresa_id = $1 
            ORDER BY po.docdate DESC
            LIMIT $2 OFFSET $3
        `, [empresaId, limit, offset]);

        res.json({
            data: result.rows,
            pagination: {
                total: totalCount,
                page: page,
                limit: limit,
                totalPages: Math.ceil(totalCount / limit)
            }
        });
    } catch (err) { res.status(500).json({ error: 'Error al obtener Ã³rdenes de compra' }); }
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
            SELECT r.*, pr.name as provider_name, pr.taxid as provider_taxid, (SELECT id FROM purchases WHERE linkedremitoid = r.id LIMIT 1) as linked_purchase_id
            FROM manualremitos r JOIN providers pr ON r.providerid = pr.id WHERE r.empresa_id = $1 ORDER BY r.createdat DESC
        `, [empresaId]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: 'Error al obtener el registro de remitos' }); }
});

router.get('/manual-remitos/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const remito = await query(`
            SELECT r.*, pr.name as provider_name, (SELECT docnumber FROM purchases WHERE linkedremitoid = r.id LIMIT 1) as linked_invoice_number
            FROM manualremitos r JOIN providers pr ON r.providerid = pr.id WHERE r.empresa_id = $1 AND r.id = $2
        `, [empresaId, req.params.id]);
        if (remito.rows.length === 0) return res.status(404).json({ error: 'Remito no encontrado' });
        
        const items = await query(`
            SELECT ri.* FROM manualremitoitems ri WHERE remitoid = $1
        `, [req.params.id]);
        
        res.json({ ...remito.rows[0], items: items.rows });
    } catch (err) { res.status(500).json({ error: 'Error al obtener el remito' }); }
});


/**
 * CALCULA POSICIÃ“N MENSUAL DE IVA
 */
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
            resultado: { monto: Math.abs(position), tipo: position >= 0 ? 'A PAGAR' : 'SALDO A FAVOR TÃ‰CNICO' }
        });
    } catch (err: any) { res.status(500).json({ error: 'Error al calcular liquidaciÃ³n', details: err.message }); }
});

router.get('/search-articles', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId, q, priceListId } = req.query;
    try {
        const result = await query(`
            SELECT 
                v.id as variantid, null as input_id, a.name || ' (' || c.name || ' ' || s.code || ')' as description,
                v.barcode, t.name as iva_name, a.providerid, 'Articulo' as origin, COALESCE(pr.price, 0) as price
            FROM variants v
            JOIN articles a ON v.articleid = a.id
            JOIN colors c ON v.colorid = c.id
            JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN taxonomies t ON a.ivaVentasId = t.id
            LEFT JOIN prices pr ON pr.variantid = v.id AND pr.pricelistid = $4
            WHERE a.empresa_id = $1 AND (a.providerid = $2 OR a.providerid IS NULL)
            AND (a.name ILIKE $3 OR a.sku ILIKE $3 OR v.barcode ILIKE $3)
            UNION ALL
            SELECT 
                null as variantid, i.id as input_id, i.name as description, i.sku as barcode,
                null as iva_name, i.provider_id as providerid, 'Insumo' as origin, COALESCE(pr.price, i.cost, 0) as price
            FROM inputs i
            LEFT JOIN prices pr ON pr.inputid = i.id AND pr.pricelistid = $4
            WHERE i.empresa_id = $1 AND i.provider_id = $2 AND (i.name ILIKE $3 OR i.sku ILIKE $3)
            LIMIT 50
        `, [empresaId, providerId, `%${q || ''}%`, priceListId || null]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: 'Error al buscar artÃ­culos por proveedor' }); }
});

router.get('/pending-deliveries', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT p.id as purchase_id, p.docnumber, p.docdate, pr.name as provider_name,
                json_agg(json_build_object('id', pi.id, 'description', pi.description, 'variantId', pi.variantid, 'quantity', pi.quantity, 'received', pi.receivedquantity)) as items
            FROM purchases p
            JOIN providers pr ON p.providerid = pr.id
            JOIN purchaseitems pi ON p.id = pi.purchaseid
            WHERE p.empresa_id = $1 AND p.deliverytype = 'Posterior'
            GROUP BY p.id, pr.name HAVING SUM(pi.quantity) > SUM(pi.receivedquantity)
        `, [empresaId]);
        res.json(result.rows);
    } catch (err: any) { res.status(500).json({ error: 'Error al buscar pendientes' }); }
});

router.get('/receipts-history', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { providerId, startDate, endDate, remitoNumber, status } = req.query;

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
