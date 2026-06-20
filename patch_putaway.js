const fs = require('fs');
const file = 'C:\\APP\\TALLECOLOR\\server\\src\\routes\\logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const newEndpoints = `
// ==========================================
// ALMACENAMIENTO INTELIGENTE (SMART PUTAWAY)
// ==========================================

router.post('/smart-putaway/plan', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { warehouse_id, sku, quantity, capacity_per_level } = req.body;
    
    if (!warehouse_id || !sku || !quantity || !capacity_per_level) {
        return res.status(400).json({ error: 'Faltan parámetros.' });
    }

    try {
        // 1. Identificar si es PT o MP/SE
        let isInput = false;
        let itemRecord: any = null;
        let variantRes = await query('SELECT v.id, a.type, v.barcode FROM variants v JOIN articles a ON v.articleid = a.id WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = $2', [sku, empresaId]);
        
        if (variantRes.rows.length === 0) {
            // Check in inputs
            const inputRes = await query('SELECT id, type, sku as barcode FROM inputs WHERE sku = $1 AND empresa_id = $2', [sku, empresaId]);
            if (inputRes.rows.length === 0) {
                return res.status(400).json({ error: \`Artículo (\${sku}) no encontrado en el catálogo.\` });
            }
            itemRecord = inputRes.rows[0];
            isInput = true;
        } else {
            itemRecord = variantRes.rows[0];
        }

        // Validate warehouse type compatibility
        const whRes = await query('SELECT type FROM warehouses WHERE id = $1', [warehouse_id]);
        const whType = whRes.rows[0]?.type;

        if (whType !== itemRecord.type) {
            return res.status(400).json({ error: \`RESTRICCIÓN: No se puede guardar un \${itemRecord.type} en un depósito de \${whType}.\` });
        }

        // 2. Obtener la política FIFO
        const settingsRes = await query('SELECT fifo_enabled FROM company_settings WHERE empresa_id = $1', [empresaId]);
        const fifoEnabled = settingsRes.rows[0]?.fifo_enabled !== false; // Default true

        // 3. Buscar dónde está guardado actualmente este producto (Misma índole juntos)
        let currentLocationsQuery = '';
        if (isInput) {
            currentLocationsQuery = \`
                SELECT l.id, l.code, l.x_coord, l.y_coord, l.z_coord, 
                       COALESCE((SELECT SUM(quantity) FROM stock_by_location WHERE location_id = l.id), 0) as used_capacity
                FROM warehouse_locations l
                JOIN stock_by_location s ON l.id = s.location_id
                WHERE l.warehouse_id = $1 AND s.input_id = $2
            \`;
        } else {
            currentLocationsQuery = \`
                SELECT l.id, l.code, l.x_coord, l.y_coord, l.z_coord, 
                       COALESCE((SELECT SUM(quantity) FROM stock_by_location WHERE location_id = l.id), 0) as used_capacity
                FROM warehouse_locations l
                JOIN stock_by_location s ON l.id = s.location_id
                WHERE l.warehouse_id = $1 AND s.variant_id = $2
            \`;
        }

        // Ordenar por nivel más bajo primero si FIFO está activado
        currentLocationsQuery += fifoEnabled ? ' ORDER BY l.z_coord ASC, l.y_coord ASC, l.x_coord ASC' : '';

        const currentLocations = (await query(currentLocationsQuery, [warehouse_id, itemRecord.id])).rows;

        const plan = [];
        let remainingQty = Number(quantity);
        const maxCapacity = Number(capacity_per_level);
        const usedAisles = new Set(currentLocations.map((l: any) => l.y_coord));

        // Paso A: Rellenar las ubicaciones donde YA EXISTE este producto y quede espacio
        for (const loc of currentLocations) {
            if (remainingQty <= 0) break;
            const availableSpace = maxCapacity - Number(loc.used_capacity);
            if (availableSpace > 0) {
                const qtyToStore = Math.min(remainingQty, availableSpace);
                plan.push({
                    action: 'UPDATE',
                    location_id: loc.id,
                    code: loc.code,
                    qty: qtyToStore,
                    reason: 'Completar estantería existente'
                });
                remainingQty -= qtyToStore;
            }
        }

        // Paso B: Si todavía queda, buscar ubicaciones VACÍAS o CREAR nuevas cerca de las existentes (mismo pasillo)
        if (remainingQty > 0) {
            // Buscar todas las ubicaciones existentes en el depósito para saber qué está ocupado y qué no
            const allLocsRes = await query(\`
                SELECT l.id, l.code, l.x_coord, l.y_coord, l.z_coord, 
                       COALESCE((SELECT SUM(quantity) FROM stock_by_location WHERE location_id = l.id), 0) as used_capacity
                FROM warehouse_locations l
                WHERE l.warehouse_id = $1
            \`, [warehouse_id]);
            
            const allLocs = allLocsRes.rows;
            
            // Prioridad: Ubicaciones creadas pero vacías (used_capacity == 0), preferentemente en el mismo pasillo
            let emptyLocs = allLocs.filter((l: any) => Number(l.used_capacity) === 0);
            
            emptyLocs.sort((a: any, b: any) => {
                const aInSameAisle = usedAisles.has(a.y_coord) ? 0 : 1;
                const bInSameAisle = usedAisles.has(b.y_coord) ? 0 : 1;
                if (aInSameAisle !== bInSameAisle) return aInSameAisle - bInSameAisle;
                if (a.y_coord !== b.y_coord) return a.y_coord - b.y_coord;
                if (a.x_coord !== b.x_coord) return a.x_coord - b.x_coord;
                return a.z_coord - b.z_coord;
            });

            for (const loc of emptyLocs) {
                if (remainingQty <= 0) break;
                const qtyToStore = Math.min(remainingQty, maxCapacity);
                plan.push({
                    action: 'UPDATE',
                    location_id: loc.id,
                    code: loc.code,
                    qty: qtyToStore,
                    reason: 'Ubicación vacía sugerida'
                });
                remainingQty -= qtyToStore;
            }

            if (remainingQty > 0) {
                 plan.push({
                    action: 'PENDING',
                    location_id: null,
                    code: 'NUEVO ESPACIO NECESARIO',
                    qty: remainingQty,
                    reason: 'El usuario deberá crear estanterías manualmente'
                 });
            }
        }

        res.json({
            item: itemRecord,
            isInput,
            plan,
            totalPlanned: Number(quantity) - remainingQty,
            remaining: remainingQty
        });

    } catch (e: any) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

router.post('/smart-putaway/execute', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { plan, item_id, is_input } = req.body;
    
    if (!plan || !item_id) {
        return res.status(400).json({ error: 'Faltan parámetros.' });
    }

    try {
        await query('BEGIN');
        
        for (const step of plan) {
            if (step.action === 'UPDATE' && step.location_id) {
                const idField = is_input ? 'input_id' : 'variant_id';
                const existing = await query(
                    \`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND \${idField} = $2\`,
                    [step.location_id, item_id]
                );
                
                if (existing.rows.length > 0) {
                    await query(
                        \`UPDATE stock_by_location SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2\`,
                        [step.qty, existing.rows[0].id]
                    );
                } else {
                    await query(
                        \`INSERT INTO stock_by_location (empresa_id, location_id, \${idField}, quantity) VALUES ($1, $2, $3, $4)\`,
                        [empresaId, step.location_id, item_id, step.qty]
                    );
                }
            }
        }

        await query('COMMIT');
        res.json({ message: 'Almacenamiento Inteligente ejecutado con éxito.' });
    } catch (e: any) {
        await query('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});

`;

code = code.replace("router.post('/storage'", newEndpoints + "\nrouter.post('/storage'");

fs.writeFileSync(file, code);
