const fs = require('fs');
const file = 'server/src/routes/logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const newEndpoint = `
router.post('/remove-stock', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { location_id, sku, quantity, reason } = req.body;
    
    if (!location_id || !sku || !quantity || !reason) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos: Ubicación, SKU, Cantidad y Motivo.' });
    }

    try {
        await query('BEGIN');
        
        // 1. Encontrar itemRecord (variant o input)
        let isInput = false;
        let itemRecord: any = null;
        let variantRes = await query('SELECT v.id, a.type, v.barcode FROM variants v JOIN articles a ON v.articleid = a.id WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = $2', [sku, empresaId]);
        
        if (variantRes.rows.length === 0) {
            const inputRes = await query('SELECT id, type, sku as barcode FROM inputs WHERE sku = $1 AND empresa_id = $2', [sku, empresaId]);
            if (inputRes.rows.length === 0) {
                await query('ROLLBACK');
                return res.status(400).json({ error: \`Artículo (\${sku}) no encontrado en el catálogo.\` });
            }
            itemRecord = inputRes.rows[0];
            isInput = true;
        } else {
            itemRecord = variantRes.rows[0];
        }

        const idField = isInput ? 'input_id' : 'variant_id';
        const existing = await query(
            \`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND \${idField} = $2 AND empresa_id = $3 LIMIT 1\`,
            [location_id, itemRecord.id, empresaId]
        );

        if (existing.rows.length === 0) {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'No hay stock registrado de este artículo en esta ubicación.' });
        }

        const currentQty = Number(existing.rows[0].quantity);
        const removeQty = Number(quantity);

        if (removeQty > currentQty) {
            await query('ROLLBACK');
            return res.status(400).json({ error: \`No puedes retirar \${removeQty} unidades. Solo hay \${currentQty} unidades disponibles.\` });
        }

        if (currentQty === removeQty) {
            await query('DELETE FROM stock_by_location WHERE id = $1', [existing.rows[0].id]);
        } else {
            await query('UPDATE stock_by_location SET quantity = quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [removeQty, existing.rows[0].id]);
        }

        // Registrar en historial de movimientos
        const userId = (req as any).user?.id || 1;
        await query(
            \`INSERT INTO stock_movements (empresa_id, user_id, \${idField}, movement_type, quantity, origin_id, reference)
             VALUES ($1, $2, $3, 'out', $4, $5, $6)\`,
            [empresaId, userId, itemRecord.id, removeQty, location_id, \`Retiro WMS: \${reason}\`]
        );

        await query('COMMIT');
        res.json({ success: true, message: 'Stock retirado correctamente.' });
    } catch (e: any) {
        await query('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});
`;

code = code.replace("router.post('/storage'", newEndpoint + "\nrouter.post('/storage'");
fs.writeFileSync(file, code);
