import { Router, Request, Response } from 'express';
import pool from '../db';
import { sendEmail } from '../utils/mailer';
import PDFDocument from 'pdfkit';

const router = Router();

const getEmpresaId = (req: Request) => (req as any).empresaId || (req as any).user?.empresa_id;

router.get('/status', async (req, res) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id || 1;
    
    try {
        const settingsRes = await pool.query("SELECT clave, valor FROM company_settings WHERE empresa_id = $1 AND clave IN ('strict_cash_flow', 'audit_digital_cash', 'supervisor_emails')", [empresaId]);
        const settings = settingsRes.rows.reduce((acc: any, row: any) => ({...acc, [row.clave]: row.valor}), {});
        const isStrict = settings.strict_cash_flow === 'true';
        const isAuditDigital = settings.audit_digital_cash === 'true';

        const shiftRes = await pool.query("SELECT * FROM dailycash WHERE empresa_id = $1 AND closedat IS NULL ORDER BY id DESC LIMIT 1", [empresaId]);
        const shift = shiftRes.rows[0] || null;

        res.json({
            isStrict,
            isAuditDigital,
            shift
        });
    } catch(e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/open', async (req, res) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id || 1;
    const { openingBalance } = req.body;

    try {
        const shiftRes = await pool.query("SELECT id FROM dailycash WHERE empresa_id = $1 AND closedat IS NULL", [empresaId]);
        if (shiftRes.rows.length > 0) return res.status(400).json({ error: 'Ya hay una caja abierta.' });

        const result = await pool.query(`
            INSERT INTO dailycash (empresa_id, userid, openingbalance, openedat)
            VALUES ($1, $2, $3, NOW()) RETURNING *
        `, [empresaId, userId, Number(openingBalance) || 0]);

        res.json(result.rows[0]);
    } catch(e: any) {
        res.status(500).json({ error: e.message });
    }
});

const generateZReportPdf = async (empresaId: number, shift: any, details: any, settings: any): Promise<Buffer> => {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({ margin: 30 });
            const buffers: Buffer[] = [];
            doc.on('data', buffers.push.bind(buffers));
            doc.on('end', () => resolve(Buffer.concat(buffers)));

            doc.fontSize(20).text('Reporte Z - Cierre de Caja', { align: 'center' });
            doc.moveDown();

            doc.fontSize(12).text(`Turno ID: ${shift.id}`);
            doc.text(`Empresa ID: ${empresaId}`);
            doc.text(`Apertura: ${new Date(shift.openedat).toLocaleString('es-AR')}`);
            doc.text(`Cierre: ${new Date().toLocaleString('es-AR')}`);
            doc.moveDown();

            doc.fontSize(14).text('Detalles Financieros:', { underline: true });
            doc.fontSize(12).text(`Fondo Inicial (Apertura): $${Number(shift.openingbalance).toFixed(2)}`);
            doc.text(`Ingresos por Ventas (Efectivo): $${Number(details.cashSales).toFixed(2)}`);
            doc.text(`Egresos / Retiros (Efectivo): $${Number(details.cashWithdrawals).toFixed(2)}`);
            
            const expectedCash = Number(shift.openingbalance) + Number(details.cashSales) - Number(details.cashWithdrawals);
            doc.text(`Efectivo Esperado en Gaveta: $${expectedCash.toFixed(2)}`);
            doc.moveDown();

            doc.text(`Efectivo Declarado (Conteo): $${Number(shift.real_balance).toFixed(2)}`);
            doc.text(`Diferencia de Efectivo (Delta): $${Number(shift.difference).toFixed(2)}`);

            if (settings.audit_digital_cash === 'true') {
                doc.moveDown();
                doc.fontSize(14).text('Auditoría Digital:', { underline: true });
                doc.fontSize(12).text(`Digital Esperado: $${Number(shift.digital_expected).toFixed(2)}`);
                doc.text(`Digital Declarado: $${Number(shift.digital_real).toFixed(2)}`);
            }

            if (Number(shift.difference) !== 0 && shift.justification) {
                doc.moveDown();
                doc.fontSize(14).text('Justificación de Descuadre:', { underline: true });
                doc.fontSize(12).font('Helvetica-Oblique').text(shift.justification).font('Helvetica');
            }

            doc.end();
        } catch (e) {
            reject(e);
        }
    });
};

router.post('/close', async (req, res) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id || 1;
    const { realBalance, digitalReal, justification, force } = req.body;

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const shiftRes = await client.query("SELECT * FROM dailycash WHERE empresa_id = $1 AND closedat IS NULL ORDER BY id DESC LIMIT 1 FOR UPDATE", [empresaId]);
        if (shiftRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'No hay una caja abierta para cerrar.' });
        }
        const shift = shiftRes.rows[0];

        const settingsRes = await client.query("SELECT clave, valor FROM company_settings WHERE empresa_id = $1 AND clave IN ('audit_digital_cash', 'supervisor_emails')", [empresaId]);
        const settings = settingsRes.rows.reduce((acc: any, row: any) => ({...acc, [row.clave]: row.valor}), {});
        const isAuditDigital = settings.audit_digital_cash === 'true';

        const cashSalesRes = await client.query(`
            SELECT COALESCE(SUM(p.Amount), 0) as total 
            FROM Payments p 
            JOIN Sales s ON p.SaleID = s.ID 
            WHERE s.DailyCashID = $1 AND p.Method = 'Cash' AND s.Status = 'Completed' AND s.empresa_id = $2
        `, [shift.id, empresaId]);
        const cashSales = Number(cashSalesRes.rows[0].total);

        const digitalSalesRes = await client.query(`
            SELECT COALESCE(SUM(p.Amount), 0) as total 
            FROM Payments p 
            JOIN Sales s ON p.SaleID = s.ID 
            WHERE s.DailyCashID = $1 AND p.Method != 'Cash' AND s.Status = 'Completed' AND s.empresa_id = $2
        `, [shift.id, empresaId]);
        const digitalSales = Number(digitalSalesRes.rows[0].total);

        const egresosRes = await client.query(`
            SELECT COALESCE(SUM(monto), 0) as total 
            FROM movimientos 
            WHERE empresa_id = $1 AND tipo = 'EGRESO' AND created_at >= $2 AND user_id = $3 AND metodo_pago = 'EFECTIVO'
        `, [empresaId, shift.openedat, userId]);
        const cashWithdrawals = Number(egresosRes.rows[0].total);

        const expectedCash = Number(shift.openingbalance) + cashSales - cashWithdrawals;
        const delta = Number(realBalance) - expectedCash;
        
        let digitalExpected = 0;
        let digitalDelta = 0;
        if (isAuditDigital) {
            digitalExpected = digitalSales;
            digitalDelta = Number(digitalReal) - digitalExpected;
        }

        if (!force && (delta !== 0 || (isAuditDigital && digitalDelta !== 0))) {
            await client.query('ROLLBACK');
            return res.status(400).json({ 
                requiresJustification: true, 
                delta: delta, 
                digitalDelta: digitalDelta,
                error: 'Diferencia de caja detectada. Se requiere justificación para cerrar.' 
            });
        }

        if (force && (delta !== 0) && !justification) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'La justificación es obligatoria ante un descuadre.' });
        }

        const updateRes = await client.query(`
            UPDATE dailycash SET 
                closedat = NOW(),
                closingbalance = $1,
                real_balance = $2,
                digital_expected = $3,
                digital_real = $4,
                difference = $5,
                justification = $6
            WHERE id = $7 RETURNING *
        `, [
            expectedCash, 
            realBalance, 
            digitalExpected, 
            digitalReal || 0, 
            delta, 
            justification || null, 
            shift.id
        ]);
        const updatedShift = updateRes.rows[0];

        if (delta !== 0) {
            const fallbackCaja = await client.query("SELECT id FROM cajas WHERE empresa_id = $1 ORDER BY id LIMIT 1", [empresaId]);
            const targetCajaId = fallbackCaja.rows[0]?.id;

            if (targetCajaId) {
                await client.query(`
                    INSERT INTO movimientos (
                        empresa_id, tipo, caja_id, monto, concepto, metodo_pago,
                        estado, user_id, created_at
                    ) VALUES ($1, $2, $3, $4, $5, 'EFECTIVO', 'CONFIRMADO', $6, NOW())
                `, [
                    empresaId, 
                    delta > 0 ? 'INGRESO' : 'EGRESO', 
                    targetCajaId, 
                    Math.abs(delta), 
                    `Ajuste de Arqueo de Caja (Turno ${shift.id}) - ${justification || 'Sin justificación'}`, 
                    userId
                ]);

                await client.query('UPDATE cajas SET saldo_actual = saldo_actual + $1 WHERE id = $2', [delta, targetCajaId]);
            }
        }

        await client.query('COMMIT');

        if (settings.supervisor_emails) {
            generateZReportPdf(empresaId, updatedShift, { cashSales, cashWithdrawals }, settings)
            .then(pdfBuffer => {
                sendEmail(
                    empresaId,
                    settings.supervisor_emails,
                    `Reporte Z - Cierre de Caja (Turno ${updatedShift.id})`,
                    `<p>Se adjunta el reporte de cierre de caja del turno ${updatedShift.id}.</p>`,
                    [{ filename: `Cierre_Caja_${updatedShift.id}.pdf`, content: pdfBuffer, contentType: 'application/pdf' }]
                ).catch(console.error);
            }).catch(console.error);
        }

        res.json({ success: true, shift: updatedShift });
    } catch(e: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: e.message });
    } finally {
        client.release();
    }
});

router.post('/withdraw', async (req, res) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id || 1;
    const { amount, category, notes, cajaId } = req.body;

    if (!amount || amount <= 0) return res.status(400).json({ error: 'Monto inválido.' });
    if (!category) return res.status(400).json({ error: 'Categoría requerida.' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        let targetCajaId = cajaId;
        if (!targetCajaId) {
            const fallbackCaja = await client.query("SELECT id FROM cajas WHERE empresa_id = $1 ORDER BY id LIMIT 1", [empresaId]);
            targetCajaId = fallbackCaja.rows[0]?.id;
            if (!targetCajaId) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'No hay cajas configuradas en el sistema.' });
            }
        }

        const movRes = await client.query(`
            INSERT INTO movimientos (
                empresa_id, tipo, caja_id, monto, concepto, metodo_pago,
                estado, user_id, created_at
            ) VALUES ($1, 'EGRESO', $2, $3, $4, 'EFECTIVO', 'CONFIRMADO', $5, NOW()) RETURNING *
        `, [
            empresaId, 
            targetCajaId, 
            amount, 
            `Retiro POS (${category}): ${notes || ''}`, 
            userId
        ]);

        await client.query('UPDATE cajas SET saldo_actual = saldo_actual - $1 WHERE id = $2', [amount, targetCajaId]);

        await client.query('COMMIT');
        res.json(movRes.rows[0]);
    } catch(e: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: e.message });
    } finally {
        client.release();
    }
});

export default router;
