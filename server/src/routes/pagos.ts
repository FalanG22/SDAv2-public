import { Router, Request, Response } from 'express';
import pool, { query } from '../db';
import { sendEmail } from '../utils/mailer';
import { generatePagoPDF } from '../utils/pagoPdf';

const router = Router();
const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// GET: Proveedores con deuda y saldo a pagar
router.get('/proveedores', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT pr.id, pr.name, pr.taxid,
                   COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' THEN cc.monto ELSE 0 END), 0) as total_deuda,
                   COALESCE(SUM(CASE WHEN cc.tipo = 'ABONO' THEN cc.monto ELSE 0 END), 0) as total_pagado,
                   COALESCE((SUM(CASE WHEN cc.tipo = 'CARGO' THEN cc.monto ELSE 0 END) - SUM(CASE WHEN cc.tipo = 'ABONO' THEN cc.monto ELSE 0 END)), 0) as saldo,
                   GREATEST(0, 
                       (COALESCE(SUM(CASE WHEN cc.tipo = 'ABONO' AND cc.purchase_id IS NULL AND cc.production_order_id IS NULL THEN cc.monto ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' AND cc.purchase_id IS NULL AND cc.production_order_id IS NULL THEN cc.monto ELSE 0 END), 0)) +
                       COALESCE((SELECT SUM(overp) FROM (SELECT SUM(CASE WHEN c2.tipo = 'ABONO' THEN c2.monto ELSE 0 END) - SUM(CASE WHEN c2.tipo = 'CARGO' THEN c2.monto ELSE 0 END) as overp FROM cuentas_corrientes c2 WHERE c2.empresa_id = pr.empresa_id AND c2.entidad_tipo = 'PROVEEDOR' AND c2.entidad_id = pr.id AND c2.purchase_id IS NOT NULL GROUP BY c2.purchase_id HAVING SUM(CASE WHEN c2.tipo = 'ABONO' THEN c2.monto ELSE 0 END) > SUM(CASE WHEN c2.tipo = 'CARGO' THEN c2.monto ELSE 0 END)) as sub), 0) +
                       COALESCE((SELECT SUM(overp_op) FROM (SELECT SUM(CASE WHEN c3.tipo = 'ABONO' THEN c3.monto ELSE 0 END) - SUM(CASE WHEN c3.tipo = 'CARGO' THEN c3.monto ELSE 0 END) as overp_op FROM cuentas_corrientes c3 WHERE c3.empresa_id = pr.empresa_id AND c3.entidad_tipo = 'PROVEEDOR' AND c3.entidad_id = pr.id AND c3.production_order_id IS NOT NULL GROUP BY c3.production_order_id HAVING SUM(CASE WHEN c3.tipo = 'ABONO' THEN c3.monto ELSE 0 END) > SUM(CASE WHEN c3.tipo = 'CARGO' THEN c3.monto ELSE 0 END)) as sub_op), 0)
                   ) as saldo_a_favor,
                   GREATEST(0, COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' AND (cc.purchase_id IS NOT NULL OR cc.production_order_id IS NOT NULL) THEN cc.monto ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN cc.tipo = 'ABONO' AND (cc.purchase_id IS NOT NULL OR cc.production_order_id IS NOT NULL) THEN cc.monto ELSE 0 END), 0)) as deuda_real
            FROM providers pr
            LEFT JOIN cuentas_corrientes cc ON pr.id = cc.entidad_id AND cc.entidad_tipo = 'PROVEEDOR' AND cc.empresa_id = $1
            WHERE pr.empresa_id = $1
            GROUP BY pr.id, pr.name, pr.taxid
            ORDER BY saldo DESC, pr.name ASC
        `, [empresaId]);
        res.json(result.rows);
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET: Facturas pendientes (P3) de un proveedor con verificación 3-way match
router.get('/facturas/:proveedorId', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { proveedorId } = req.params;
    try {
        // Traer facturas de compra y órdenes de producción pendientes (CARGOS)
        const cargosRes = await query(`
            SELECT cc.id as cc_id, cc.created_at, cc.monto as total_factura, cc.concepto, cc.purchase_id, cc.production_order_id,
                   p.docnumber, p.docdate, p.linkedremitoid, p.total as p_total,
                   EXTRACT(DAY FROM (NOW() - COALESCE(p.docdate, cc.created_at))) as antiguedad_dias,
                   COALESCE((
                       SELECT SUM(monto) FROM cuentas_corrientes ab 
                       WHERE ab.entidad_tipo = 'PROVEEDOR' AND ab.empresa_id = $1 AND ab.tipo = 'ABONO'
                       AND (
                           (ab.purchase_id IS NOT NULL AND ab.purchase_id = cc.purchase_id)
                           OR
                           (ab.production_order_id IS NOT NULL AND ab.production_order_id = cc.production_order_id)
                       )
                   ), 0) as monto_pagado_especifico
            FROM cuentas_corrientes cc
            LEFT JOIN purchases p ON cc.purchase_id = p.id
            WHERE cc.empresa_id = $1 AND cc.entidad_tipo = 'PROVEEDOR' AND cc.entidad_id = $2 AND cc.tipo = 'CARGO' 
                  AND (cc.purchase_id IS NOT NULL OR cc.production_order_id IS NOT NULL)
            ORDER BY COALESCE(p.docdate, cc.created_at) ASC NULLS LAST
        `, [empresaId, proveedorId]);
        
        const totPagosRes = await query("SELECT COALESCE(SUM(monto), 0) as t FROM cuentas_corrientes WHERE empresa_id = $1 AND entidad_tipo = 'PROVEEDOR' AND entidad_id = $2 AND tipo = 'ABONO' AND purchase_id IS NULL AND production_order_id IS NULL", [empresaId, proveedorId]);
        const totCargosRes = await query("SELECT COALESCE(SUM(monto), 0) as t FROM cuentas_corrientes WHERE empresa_id = $1 AND entidad_tipo = 'PROVEEDOR' AND entidad_id = $2 AND tipo = 'CARGO' AND purchase_id IS NULL AND production_order_id IS NULL", [empresaId, proveedorId]);
        
        let saldoFavorNull = Number(totPagosRes.rows[0].t) - Number(totCargosRes.rows[0].t);
        let overpaidTotal = 0;
        
        // Sumar también cualquier saldo a favor proveniente de facturas sobrepagadas
        const overpaidRes = await query(`
            SELECT SUM(overpayment) as total_overpaid FROM (
                SELECT SUM(CASE WHEN tipo = 'ABONO' THEN monto ELSE 0 END) - SUM(CASE WHEN tipo = 'CARGO' THEN monto ELSE 0 END) as overpayment
                FROM cuentas_corrientes
                WHERE empresa_id = $1 AND entidad_tipo = 'PROVEEDOR' AND entidad_id = $2 AND (purchase_id IS NOT NULL OR production_order_id IS NOT NULL)
                GROUP BY COALESCE(purchase_id, production_order_id)
                HAVING SUM(CASE WHEN tipo = 'ABONO' THEN monto ELSE 0 END) > SUM(CASE WHEN tipo = 'CARGO' THEN monto ELSE 0 END)
            ) as sub
        `, [empresaId, proveedorId]);
        
        if (overpaidRes.rows[0]?.total_overpaid) {
            overpaidTotal = Number(overpaidRes.rows[0].total_overpaid);
        }

        let bolsaPagos = Math.max(0, saldoFavorNull + overpaidTotal);
        
        const facturasPendientes = [];
        
        for (const cargo of cargosRes.rows) {
            const montoCargo = Number(cargo.total_factura);
            const montoPagado = Number(cargo.monto_pagado_especifico);
            const saldoPendiente = montoCargo - montoPagado;
            
            if (saldoPendiente <= 0) continue;
            
            // 3-way match validation logic
            let matchAlert = null;
            if (cargo.purchase_id && cargo.linkedremitoid) {
                 const piRes = await query(`
                     SELECT pi.description, pi.quantity as inv_qty,
                            COALESCE(mri.quantity, 0) as rec_qty
                     FROM purchaseitems pi
                     LEFT JOIN purchases p ON pi.purchaseid = p.id
                     LEFT JOIN manualremitoitems mri ON p.linkedremitoid = mri.remitoid 
                          AND (pi.input_id = mri.input_id OR pi.variantid = mri.variantid OR pi.description = mri.description)
                     WHERE pi.purchaseid = $1
                 `, [cargo.purchase_id]);
                 
                 for (const item of piRes.rows) {
                     if (Number(item.inv_qty) > Number(item.rec_qty)) {
                         matchAlert = `Alerta de Auditoría: Se facturaron ${Number(item.inv_qty)} unidades pero se recibieron ${Number(item.rec_qty)} en Remito P2.`;
                         break;
                     }
                 }
            }

            facturasPendientes.push({
                ...cargo,
                monto_pagado: montoPagado,
                saldo_pendiente: saldoPendiente,
                estado: montoPagado > 0 ? 'Parcial' : 'Pendiente',
                matchAlert
            });
        }
        
        res.json({ facturas: facturasPendientes, saldo_a_favor: bolsaPagos });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST: Registrar Pago a Proveedor
router.post('/pagar', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id;
    const { proveedor_id, proveedor_data, total_pagado, facturas_a_cancelar = [], pagos = [], anticipo = 0 } = req.body;
    
    if (!proveedor_id) {
        return res.status(400).json({ error: 'Falta el ID del proveedor (proveedor_id)' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const totalAplicado = facturas_a_cancelar.reduce((acc: any, f: any) => acc + Number(f.monto_aplicado), 0);
        const totalPagos = Number(total_pagado);
        const saldoAFavorUsado = Math.max(0, totalAplicado - totalPagos);
        const nuevoAnticipo = Math.max(0, totalPagos - totalAplicado);
        
        if (saldoAFavorUsado > 0) {
            await client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto)
                VALUES ($1, 'PROVEEDOR', $2, 'CARGO', $3, 'Aplicación de Saldo a Favor a OP')
            `, [empresaId, proveedor_id, saldoAFavorUsado]);
        }
        
        if (nuevoAnticipo > 0) {
            await client.query(`
                INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto)
                VALUES ($1, 'PROVEEDOR', $2, 'ABONO', $3, 'Anticipo / Saldo a Favor generado')
            `, [empresaId, proveedor_id, nuevoAnticipo]);
        }

        if (totalPagos > 0) {
            for (const pago of pagos) {
                // EGRESO en movimientos (salida de dinero)
                await client.query(`
                    INSERT INTO movimientos (empresa_id, tipo, caja_id, monto, concepto, metodo_pago, referencia, user_id, provider_id, estado, created_at)
                    VALUES ($1, 'EGRESO', $2, $3, $4, $5, $6, $7, $8, 'CONFIRMADO', NOW())
                `, [empresaId, pago.caja_id, pago.monto, `Pago a Proveedor #${proveedor_id}`, pago.metodo, pago.referencia || '', userId || 1, proveedor_id]);
                
                await client.query(`UPDATE cajas SET saldo_actual = saldo_actual - $1 WHERE id = $2`, [pago.monto, pago.caja_id]);
            }
        }

        // Actualizar el status de purchases o productions si es que aplican pagos a facturas
        for (const f of facturas_a_cancelar) {
            if (f.purchase_id && Number(f.monto_aplicado) > 0) {
                const pId = f.purchase_id || null;
                // ABONO en cuenta corriente proveedor ESPECIFICO
                await client.query(`
                    INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, purchase_id)
                    VALUES ($1, 'PROVEEDOR', $2, 'ABONO', $3, $4, $5)
                `, [empresaId, proveedor_id, f.monto_aplicado, `Pago Aplicado a Factura Compra ${f.docnumber || pId}`, pId]);
            } else if (f.production_order_id && Number(f.monto_aplicado) > 0) {
                const poId = f.production_order_id || null;
                // ABONO en cuenta corriente de TALLERISTA por OP
                await client.query(`
                    INSERT INTO cuentas_corrientes (empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, production_order_id)
                    VALUES ($1, 'PROVEEDOR', $2, 'ABONO', $3, $4, $5)
                `, [empresaId, proveedor_id, f.monto_aplicado, `Pago Aplicado a Mano de Obra OP #${poId}`, poId]);
            }
        }
        
        // 4. Generar OP (Orden de Pago)
        const opRes = await client.query(`SELECT order_number FROM payment_orders WHERE empresa_id = $1 ORDER BY id DESC LIMIT 1`, [empresaId]);
        let nextNum = 1;
        if ((opRes.rowCount || 0) > 0 && opRes.rows[0].order_number) {
            const lastNumStr = opRes.rows[0].order_number.replace('OP-', '');
            const lastNum = parseInt(lastNumStr, 10);
            if (!isNaN(lastNum)) nextNum = lastNum + 1;
        }
        const opNumber = `OP-${String(nextNum).padStart(8, '0')}`;

        const totalDocumento = Number(total_pagado) > 0 ? Number(total_pagado) : facturas_a_cancelar.reduce((a: any, f: any) => a + Number(f.monto_aplicado), 0);

        const opData = {
            id: 0,
            order_number: opNumber,
            proveedor: proveedor_data || { id: proveedor_id, name: 'Proveedor' },
            facturas: facturas_a_cancelar,
            pagos: pagos,
            total: totalDocumento,
            anticipo: anticipo || 0
        };

        const recInsert = await client.query(`
            INSERT INTO payment_orders (empresa_id, order_number, provider_id, total, data)
            VALUES ($1, $2, $3, $4, $5) RETURNING id
        `, [empresaId, opNumber, proveedor_id, totalDocumento, JSON.stringify(opData)]);
        
        const opId = recInsert.rows[0].id;
        opData.id = opId;
        
        await client.query(`UPDATE payment_orders SET data = $1 WHERE id = $2`, [opData, opId]);

        await client.query('COMMIT');
        res.json({ message: 'Pago registrado exitosamente', opId: opId, opData: opData });
        
    } catch (err: any) {
        console.error('[PAGOS PAGAR ERROR]:', err);
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// GET: Historial de Ordenes de Pago y Pagos Anteriores a Proveedores (Legacy)
router.get('/historial', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { q, proveedor_id } = req.query;
    
    let sql = `
        SELECT po.id, po.order_number, po.created_at, po.total, pr.name as provider_name, po.data, 'OP' as record_type
        FROM payment_orders po
        JOIN providers pr ON po.provider_id = pr.id
        WHERE po.empresa_id = $1
    `;
    const params: any[] = [empresaId];
    let paramIndex = 2;
    
    if (q) {
        params.push(`%${q}%`);
        sql += ` AND (po.order_number ILIKE $${paramIndex} OR pr.name ILIKE $${paramIndex} OR pr.taxid ILIKE $${paramIndex})`;
        paramIndex++;
    }
    
    if (proveedor_id) {
        params.push(proveedor_id);
        sql += ` AND po.provider_id = $${paramIndex}`;
    }
    
    sql += ` ORDER BY po.created_at DESC LIMIT 100`;
    
    try {
        const result = await query(sql, params);
        const ops = result.rows;
        
        // Load legacy ones (created before we had OPs) if filtering by provider
        if (proveedor_id) {
            const legacyRes = await query(`
                SELECT cc.id, cc.concepto as order_number, cc.created_at, cc.monto as total, pr.name as provider_name,
                jsonb_build_object(
                    'order_number', cc.concepto, 
                    'total', cc.monto,
                    'created_at', cc.created_at,
                    'proveedor', jsonb_build_object('name', pr.name, 'id', pr.id)
                ) as data,
                'LEGACY' as record_type
                FROM cuentas_corrientes cc
                JOIN providers pr ON cc.entidad_id = pr.id
                WHERE cc.empresa_id = $1 AND cc.entidad_tipo = 'PROVEEDOR' AND cc.tipo = 'ABONO' 
                  AND cc.entidad_id = $2
                ORDER BY cc.created_at DESC LIMIT 100
            `, [empresaId, proveedor_id]);
            
            res.json([...ops, ...legacyRes.rows].sort((a,b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
            return;
        }
        
        res.json(ops);
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST: Enviar OP por Email
router.post('/enviar-op', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { email, mensaje, data } = req.body;

    try {
        const eRes = await query('SELECT name FROM empresas WHERE id = $1', [empresaId]);
        const empresaName = eRes.rows[0]?.name || 'Nuestra Empresa';

        const pdfBuffer = await generatePagoPDF(data, empresaName);

        const emailHtml = `
            <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #1e40af;">Orden de Pago - ${empresaName}</h2>
                <p>Estimado/a ${data.proveedor.name},</p>
                <p>${mensaje || 'Adjuntamos a este correo nuestro comprobante de pago por las facturas pendientes.'}</p>
                <br/>
                <p><strong>Detalle de la transacción:</strong></p>
                <ul>
                    <li><strong>Orden N°:</strong> ${data.order_number}</li>
                    <li><strong>Total Emitido:</strong> $${Number(data.total).toLocaleString('es-AR', {minimumFractionDigits: 2})}</li>
                </ul>
                <br/>
                <p>El comprobante detallado se encuentra adjunto en formato PDF.</p>
                <p>Quedamos a su disposición ante cualquier consulta.</p>
                <br/>
                <p>Atentamente,<br/><strong>El equipo de ${empresaName}</strong></p>
            </div>
        `;

        await sendEmail(
            empresaId,
            email,
            `Orden de Pago ${data.order_number} - ${empresaName}`,
            emailHtml,
            [{
                filename: `OP_${data.order_number}.pdf`,
                content: pdfBuffer,
                contentType: 'application/pdf'
            }]
        );

        res.json({ message: 'Email enviado exitosamente' });
    } catch (err: any) {
        console.error('Error sending OP:', err);
        res.status(500).json({ error: err.message || 'Error al enviar el correo' });
    }
});

export default router;