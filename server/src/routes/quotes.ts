import { Router, Request, Response } from 'express';
import { query } from '../db';
import pool from '../db';
import { sendEmail } from '../utils/mailer';
import { generateQuoteRequestPDF } from '../utils/pdfGenerator';
import { createApprovalRequest } from './approvals';

const router = Router();
const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// GET: Lista de solicitudes
router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { search, sectorId, status } = req.query;
    
    try {
        // Add column if it doesn't exist (will fail silently if already exists)
        try {
            await query(`ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS sector_id INTEGER`);
        } catch (e) { /* ignore */ }
        try {
            await query(`ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS purchase_order_id INTEGER`);
        } catch (e) { /* ignore */ }
        try {
            await query(`ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS quote_request_id INTEGER`);
        } catch (e) { /* ignore */ }
        
        let whereClause = 'WHERE empresa_id = $1';
        let params: any[] = [empresaId];
        
        if (search) {
            params.push(`%${search}%`);
            whereClause += ` AND solicitud_nro ILIKE $${params.length}`;
        }
        if (sectorId) {
            params.push(sectorId);
            whereClause += ` AND sector_id = $${params.length}`;
        }
        if (status) {
            params.push(status);
            whereClause += ` AND status = $${params.length}`;
        }
        
        // Simplified query without lateral join to avoid issues
        const result = await query(`
            SELECT qr.*, 
                (SELECT status FROM approval_requests WHERE request_id = qr.id ORDER BY CASE WHEN status = 'aprobado' THEN 1 WHEN status = 'rechazado' THEN 2 ELSE 3 END, created_at DESC LIMIT 1) as approval_status,
                (SELECT comments FROM approval_requests WHERE request_id = qr.id ORDER BY created_at DESC LIMIT 1) as approval_comments,
                (SELECT u.username FROM approval_requests ar JOIN users u ON u.id = ar.approver_id WHERE ar.request_id = qr.id AND ar.status = 'pendiente' ORDER BY ar.created_at DESC LIMIT 1) as approval_user_name,
                (SELECT EXISTS(SELECT 1 FROM quote_details qd JOIN quote_item_prices qip ON qd.id = qip.detail_id WHERE qd.request_id = qr.id AND qip.price_unit > 0 AND qip.status IN ('recibido', 'manual'))) as has_presupuesto,
                (SELECT ordernumber FROM purchase_orders WHERE id = qr.purchase_order_id) as oc_number,
                (qr.purchase_order_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM purchase_orders WHERE id = qr.purchase_order_id)) as oc_deleted
            FROM quote_requests qr
            ${whereClause} ORDER BY qr.fecha_creacion DESC
        `, params);
        res.json(result.rows);
    } catch (err: any) { 
        console.error('Error fetching quotes:', err);
        res.status(500).json({ error: err.message }); 
    }
});

// GET: Next number
router.get('/next-number', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`SELECT solicitud_nro FROM quote_requests WHERE empresa_id = $1 ORDER BY id DESC LIMIT 1`, [empresaId]);
        let nextNum = 1;
        if ((result.rowCount || 0) > 0) {
            const lastNum = parseInt(result.rows[0].solicitud_nro, 10);
            if (!isNaN(lastNum)) nextNum = lastNum + 1;
        }
        res.json({ nextNumber: String(nextNum).padStart(6, '0') });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// DELETE: Eliminar solicitud
router.delete('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM quote_requests WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Solicitud eliminada' });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST: Crear solicitud
router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { solicitud_nro, fecha_validez, notes, sector_id, tipo_destino, prioridad, items } = req.body;
    const client = await pool.connect();
    try {
        // Add column if it doesn't exist (simple integer, no FK to avoid issues)
        try {
            await client.query(`ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS sector_id INTEGER`);
        } catch (e) { /* ignore */ }
        
        await client.query('BEGIN');
        const qRes = await client.query(
            'INSERT INTO quote_requests (empresa_id, solicitud_nro, fecha_validez, notes, user_id_solicitante, sector_id, tipo_destino, prioridad) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
            [empresaId, solicitud_nro, fecha_validez, notes, (req as any).user?.id, sector_id || null, tipo_destino, prioridad]
        );
        const requestId = qRes.rows[0].id;

        for (const item of items) {
            await client.query(
                'INSERT INTO quote_details (request_id, variant_id, input_id, description, quantity, is_stock, provider_id, price_unit) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
                [requestId, item.variant_id || null, item.input_id || null, item.description, item.quantity, item.is_stock, item.provider_id || null, item.price_unit || null]
            );
        }
        
        // Create approval request if sector has default approver
        const sectorId = sector_id || null;
        
        await client.query('COMMIT');
        
        // Create approval request (outside transaction)
        if (sectorId) {
            await createApprovalRequest(empresaId, requestId, sectorId);
        }
        
        res.status(201).json({ id: requestId });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally { client.release(); }
});

// GET: Detalle + Comparativa
router.get('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        // Get quote with approval status
        const qRes = await query(`
            SELECT qr.*,
                (qr.purchase_order_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM purchase_orders WHERE id = qr.purchase_order_id)) as oc_deleted,
                ar.status as approval_status,
                ar.comments as approval_comments
            FROM quote_requests qr
            LEFT JOIN LATERAL (
                SELECT status, comments 
                FROM approval_requests 
                WHERE request_id = qr.id
                ORDER BY CASE WHEN status = 'aprobado' THEN 1 WHEN status = 'rechazado' THEN 2 ELSE 3 END, created_at DESC
                LIMIT 1
            ) ar ON true
            WHERE qr.id = $1 AND qr.empresa_id = $2
        `, [id, empresaId]);
        
        if (qRes.rows.length === 0) {
            return res.status(404).json({ error: 'Solicitud no encontrada' });
        }
        
        const iRes = await query(`
            SELECT qd.*, 
                CASE 
                    WHEN COUNT(qip.id) > 0 THEN COALESCE(
                        json_agg(
                            json_build_object(
                                'provider_id', qip.provider_id,
                                'provider_name', pr.name,
                                'price_unit', qip.price_unit,
                                'delivery_days', qip.delivery_days,
                                'status', qip.status,
                                'created_at', qip.created_at
                            ) ORDER BY qip.created_at
                        ) FILTER (WHERE qip.provider_id IS NOT NULL),
                        '[]'::json
                    )
                    ELSE 
                        CASE 
                            WHEN qd.provider_id IS NOT NULL THEN 
                                json_build_array(json_build_object(
                                    'provider_id', qd.provider_id,
                                    'provider_name', pr2.name,
                                    'price_unit', qd.price_unit,
                                    'delivery_days', NULL,
                                    'status', 'manual',
                                    'created_at', NULL
                                ))
                            ELSE '[]'::json
                        END
                END as prices
            FROM quote_details qd 
            LEFT JOIN quote_item_prices qip ON qd.id = qip.detail_id
            LEFT JOIN providers pr ON qip.provider_id = pr.id
            LEFT JOIN providers pr2 ON qd.provider_id = pr2.id
            WHERE qd.request_id = $1
            GROUP BY qd.id, qd.provider_id, qd.price_unit, pr2.name
        `, [id]);
        const oRes = await query('SELECT qo.*, pr.name as provider_name FROM quote_offers qo JOIN providers pr ON qo.provider_id = pr.id WHERE qo.request_id = $1', [id]);
        
        res.json({ ...qRes.rows[0], items: iRes.rows, offers: oRes.rows });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST: Cargar/Actualizar oferta
router.post('/:id/offer', async (req: Request, res: Response) => {
    const { id } = req.params;
    const { provider_id, price_unit, delivery_days } = req.body;
    try {
        await query(`
            INSERT INTO quote_offers (request_id, provider_id, price_unit, delivery_days)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (request_id, provider_id) DO UPDATE SET price_unit = $3, delivery_days = $4
        `, [id, provider_id, price_unit, delivery_days]);
        res.json({ message: 'Oferta registrada' });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// PUT: Agregar precio de un ítem (actualiza o crea)
router.put('/:id/item/:itemId', async (req: Request, res: Response) => {
    const { id, itemId } = req.params;
    const { provider_id, price_unit, delivery_days, status } = req.body;
    try {
        const existingRes = await query(`
            SELECT id FROM quote_item_prices 
            WHERE detail_id = $1 AND provider_id = $2
        `, [itemId, provider_id]);
        
        if (existingRes.rows.length > 0) {
            await query(`
                UPDATE quote_item_prices 
                SET price_unit = $1, delivery_days = $2, status = $3
                WHERE detail_id = $4 AND provider_id = $5
            `, [price_unit, delivery_days || null, status || 'recibido', itemId, provider_id]);
        } else {
            await query(`
                INSERT INTO quote_item_prices (detail_id, provider_id, price_unit, delivery_days, status)
                VALUES ($1, $2, $3, $4, $5)
            `, [itemId, provider_id, price_unit, delivery_days || null, status || 'pendiente']);
        }
        res.json({ message: 'Precio actualizado' });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST: Solicitar cotización por email
router.post('/:id/request-quote', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { provider_id } = req.body;
    
    console.log('[request-quote] Starting...', { id, provider_id, empresaId });
    
    try {
        // Get provider info first (outside transaction)
        const pRes = await query('SELECT email, name FROM providers WHERE id = $1', [provider_id]);
        const provider = pRes.rows[0];
        console.log('[request-quote] Provider:', provider);
        
        if (!provider?.email) {
            throw new Error('Proveedor sin email');
        }
        
        // Get request info for email
        const reqRes = await query('SELECT solicitud_nro, notes, prioridad FROM quote_requests WHERE id = $1', [id]);
        const request = reqRes.rows[0];
        console.log('[request-quote] Request:', request);
        
        if (!request) {
            throw new Error('Solicitud no encontrada');
        }
        
        // Generate PDF (outside transaction)
        console.log('[request-quote] Generating PDF...');
        const pdfBuffer = await generateQuoteRequestPDF(Number(id), empresaId);
        console.log('[request-quote] PDF generated, size:', pdfBuffer.length);
        
        // Build improved email body
        const emailSubject = `Solicitud de Cotización N° ${request.solicitud_nro}`;
        const emailBody = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #1e40af, #3b82f6); padding: 20px; border-radius: 10px 10px 0 0;">
                    <h1 style="color: white; margin: 0; font-size: 24px;">Solicitud de Cotización</h1>
                </div>
                
                <div style="background: #f9fafb; padding: 20px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 10px 10px;">
                    <p style="color: #374151; font-size: 14px;">
                        Estimado/a proveedor <strong>${provider.name}</strong>,
                    </p>
                    
                    <p style="color: #374151; font-size: 14px;">
                        Espero que se encuentre bien. Nos comunicamos desde nuestra empresa para solicitarle una cotización de los productos detallados en el documento adjunto.
                    </p>
                    
                    <div style="background: white; padding: 15px; border-radius: 8px; border: 1px solid #e5e7eb; margin: 20px 0;">
                        <p style="margin: 0 0 10px 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Detalles de la Solicitud</p>
                        <p style="margin: 5px 0; color: #111827;"><strong>Número:</strong> ${request.solicitud_nro}</p>
                        <p style="margin: 5px 0; color: #111827;"><strong>Prioridad:</strong> ${request.prioridad || 'Normal'}</p>
                    </div>
                    
                    ${request.notes ? `
                    <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
                        <p style="margin: 0; color: #92400e; font-size: 14px;">
                            <strong>Nota:</strong> ${request.notes}
                        </p>
                    </div>
                    ` : ''}
                    
                    <p style="color: #374151; font-size: 14px;">
                        Por favor, responder con los precios unitarios, tiempos de entrega y condiciones de pago a la mayor brevedad posible.
                    </p>
                    
                    <p style="color: #374151; font-size: 14px;">
                        Quedamos atentos a su respuesta.
                    </p>
                    
                    <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
                        Saludos cordiales,<br/>
                        <strong>Equipo de Compras</strong>
                    </p>
                </div>
                
                <div style="text-align: center; padding: 15px; color: #9ca3af; font-size: 12px;">
                    <p style="margin: 0;">Este es un correo automático. Por favor no responder a esta dirección.</p>
                </div>
            </div>
        `;
        
        // Send email with PDF attachment
        console.log('[request-quote] Sending email...');
        await sendEmail(
            empresaId, 
            provider.email, 
            emailSubject, 
            emailBody,
            [{
                filename: `Solicitud_Cotizacion_${request.solicitud_nro}.pdf`,
                content: pdfBuffer,
                contentType: 'application/pdf'
            }]
        );
        console.log('[request-quote] Email sent');
        
        // Create pending price records for each item
        const itemsRes = await query('SELECT id FROM quote_details WHERE request_id = $1', [id]);
        for (const item of itemsRes.rows) {
            await query(`
                INSERT INTO quote_item_prices (detail_id, provider_id, price_unit, delivery_days, status)
                VALUES ($1, $2, 0, 0, 'pendiente')
            `, [item.id, provider_id]);
        }
        
        console.log('[request-quote] Done!');
        res.json({ message: 'Email de solicitud enviado a ' + provider.name });
    } catch (err: any) { 
        console.error('[request-quote] Error:', err);
        res.status(500).json({ error: err.message }); 
    }
});

// DELETE: Eliminar cotización de un proveedor
router.delete('/:id/provider/:providerId', async (req: Request, res: Response) => {
    const { id, providerId } = req.params;
    try {
        await query(`
            DELETE FROM quote_item_prices 
            WHERE detail_id IN (SELECT id FROM quote_details WHERE request_id = $1)
            AND provider_id = $2
        `, [id, providerId]);
        res.json({ message: 'Cotización eliminada' });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST: Adjudicar y crear OC
router.post('/:id/adjudicate', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { provider_id } = req.body;
    
    // Check if quote is approved
    // Allow if any approver approved it, or if it has no approval process
    const approvalCheck = await query(`
        SELECT status FROM approval_requests 
        WHERE request_id = $1 
        ORDER BY CASE WHEN status = 'aprobado' THEN 1 WHEN status = 'rechazado' THEN 2 ELSE 3 END, created_at DESC 
        LIMIT 1
    `, [id]);
    
    // Reposicion de stock sometimes doesn't go through approval? Check if approvals exist at all
    if (approvalCheck.rows.length > 0 && approvalCheck.rows[0].status !== 'aprobado') {
        return res.status(400).json({ error: 'La solicitud debe estar aprobada antes de crear una Orden de Compra' });
    }
    
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        // 1. Marcar oferta como seleccionada
        await client.query('UPDATE quote_offers SET is_selected = true WHERE request_id = $1 AND provider_id = $2', [id, provider_id]);
        await client.query("UPDATE quote_requests SET status = 'Adjudicado' WHERE id = $1", [id]);
        
        // 2. Traer datos para crear OC
        const reqRes = await client.query('SELECT * FROM quote_requests WHERE id = $1', [id]);
        const itemsRes = await client.query('SELECT * FROM quote_details WHERE request_id = $1', [id]);
        
        const request = reqRes.rows[0];
        
        // 2.1. Get prices from quote_item_prices for the selected provider
        const itemsWithPrices: any[] = [];
        let totalFinal = 0;
        
        for (const item of itemsRes.rows) {
            const priceRes = await client.query(
                'SELECT price_unit FROM quote_item_prices WHERE detail_id = $1 AND provider_id = $2',
                [item.id, provider_id]
            );
            const priceUnit = priceRes.rows[0]?.price_unit || 0;
            const lineTotal = Number(item.quantity) * Number(priceUnit);
            totalFinal += lineTotal;
            itemsWithPrices.push({ ...item, price_unit: priceUnit, linetotal: lineTotal });
        }
        
        // 3. Generar número de OC
        const ocRes = await client.query(`SELECT ordernumber FROM purchase_orders WHERE empresa_id = $1 ORDER BY id DESC LIMIT 1`, [empresaId]);
        let nextNum = 1;
        if (ocRes.rowCount! > 0) {
            const lastNumStr = ocRes.rows[0].ordernumber.replace('OC-', '');
            const lastNum = parseInt(lastNumStr, 10);
            if (!isNaN(lastNum)) nextNum = lastNum + 1;
        }
        const orderNumber = `OC-${String(nextNum).padStart(6, '0')}`;

        // 4. Crear OC (P1) - add column if not exists first
        try {
            await client.query(`ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS quote_request_id INTEGER REFERENCES quote_requests(id)`);
        } catch (e) { /* ignore */ }
        
        const poRes = await client.query(`
            INSERT INTO purchase_orders (empresa_id, providerid, ordernumber, docdate, total_final, status, user_id, notes, quote_request_id)
            VALUES ($1, $2, $3, NOW(), $4, 'Pending', $5, $6, $7) RETURNING id
        `, [empresaId, provider_id, orderNumber, totalFinal, (req as any).user?.id, request.notes, id]);
        
        const poId = poRes.rows[0].id;
        
        // 5. Update quote_requests with the OC reference
        try {
            await client.query(`ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS purchase_order_id INTEGER REFERENCES purchase_orders(id)`);
        } catch (e) { /* ignore */ }
        await client.query(`UPDATE quote_requests SET purchase_order_id = $1 WHERE id = $2`, [poId, id]);
        
        // 6. Crear Ítems de OC
        for (const item of itemsWithPrices) {
            await client.query(`
                INSERT INTO purchase_order_items (poid, empresa_id, variantid, input_id, description, quantity, unit_price, linetotal)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            `, [poId, empresaId, item.variant_id, item.input_id, item.description, item.quantity, item.price_unit, item.linetotal]);
        }
        
        await client.query('COMMIT');
        res.json({ message: 'Presupuesto adjudicado y OC generada', ocId: poId, orderNumber });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally { client.release(); }
});

// POST: Enviar RFQ por email
router.post('/:id/send-email', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { provider_id } = req.body;
    
    try {
        const pRes = await query('SELECT email FROM providers WHERE id = $1', [provider_id]);
        const providerEmail = pRes.rows[0]?.email;
        if (!providerEmail) throw new Error('Proveedor sin email');
        
        await sendEmail(
            empresaId, 
            providerEmail, 
            'Solicitud de Cotización', 
            `Hola, por favor cotice los productos de la solicitud #${id}`
        );
        res.json({ message: 'Email enviado' });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;