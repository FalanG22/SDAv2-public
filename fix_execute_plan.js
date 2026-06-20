const fs = require('fs');
const file = 'server/src/routes/logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const badExecute = `router.post('/smart-putaway/execute', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { plan } = req.body;
    
    if (!plan || !Array.isArray(plan)) {
        return res.status(400).json({ error: 'Faltan parámetros.' });
    }

    try {
        await query('BEGIN');
        
        for (const step of plan) {
            if (step.action === 'UPDATE' && step.location_id) {
                const idField = step.is_input ? 'input_id' : 'variant_id';
                const existing = await query(
                    \`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND \${idField} = $2\`,
                    [step.location_id, step.item_id]
                );
                
                if (existing.rows.length > 0) {
                    await query(
                        \`UPDATE stock_by_location SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2\`,
                        [step.qty, existing.rows[0].id]
                    );
                } else {
                    await query(
                        \`INSERT INTO stock_by_location (empresa_id, location_id, \${idField}, quantity) VALUES ($1, $2, $3, $4)\`,
                        [empresaId, step.location_id, step.item_id, step.qty]
                    );
                }
            } else if (step.action === 'CREATE' && step.warehouse_id) {
                const idField = step.is_input ? 'input_id' : 'variant_id';
                
                const locRes = await query(
                    \`INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord)
                     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id\`,
                    [empresaId, step.warehouse_id, step.code, step.code, step.x_coord, step.y_coord, step.z_coord]
                );
                const newLocId = locRes.rows[0].id;
                
                await query(
                    \`INSERT INTO stock_by_location (empresa_id, location_id, \${idField}, quantity) VALUES ($1, $2, $3, $4)\`,
                    [empresaId, newLocId, step.item_id, step.qty]
                );
            }
        }

        await query('COMMIT');
        res.json({ message: 'Almacenamiento Inteligente ejecutado con éxito.' });
    } catch (e: any) {
        await query('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});`;

const goodExecute = `router.post('/smart-putaway/execute', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { plan, warehouse_id } = req.body;
    
    if (!plan || !Array.isArray(plan) || !warehouse_id) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos.' });
    }

    try {
        await query('BEGIN');
        
        for (const step of plan) {
            if (step.action === 'UPDATE' && step.location_id) {
                const idField = step.is_input ? 'input_id' : 'variant_id';
                const existing = await query(
                    \`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND \${idField} = $2\`,
                    [step.location_id, step.item_id]
                );
                
                if (existing.rows.length > 0) {
                    await query(
                        \`UPDATE stock_by_location SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2\`,
                        [step.qty, existing.rows[0].id]
                    );
                } else {
                    await query(
                        \`INSERT INTO stock_by_location (empresa_id, location_id, \${idField}, quantity) VALUES ($1, $2, $3, $4)\`,
                        [empresaId, step.location_id, step.item_id, step.qty]
                    );
                }
            } else if (step.action === 'CREATE') {
                const idField = step.is_input ? 'input_id' : 'variant_id';
                
                const locRes = await query(
                    \`INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord)
                     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id\`,
                    [empresaId, warehouse_id, step.code, step.code, step.x_coord, step.y_coord, step.z_coord]
                );
                const newLocId = locRes.rows[0].id;
                
                await query(
                    \`INSERT INTO stock_by_location (empresa_id, location_id, \${idField}, quantity) VALUES ($1, $2, $3, $4)\`,
                    [empresaId, newLocId, step.item_id, step.qty]
                );
            }
        }

        await query('COMMIT');
        res.json({ message: 'Almacenamiento Inteligente ejecutado con éxito.' });
    } catch (e: any) {
        await query('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});`;

code = code.replace(badExecute, goodExecute);
fs.writeFileSync(file, code);
