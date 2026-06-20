const fs = require('fs');
const path = require('path');

const prodPath = path.join(__dirname, 'src', 'routes', 'production.ts');
let code = fs.readFileSync(prodPath, 'utf8');

// Modifying Start route to actually move stock
code = code.replace(
    /const updatedOrder = await query\("UPDATE production_orders SET status = 'En Proceso', startdate = NOW\(\) WHERE id = \$1 RETURNING \*", \[id\]\);\s*\/\* Mover Insumos \(WIP\) de Deposito 1 \(MP\) a Deposito 2 \(WIP\) \*\//g,
    `
        // Movimiento a WIP (Deposito 2) desde MP (Deposito 1)
        const wh1 = await query("SELECT get_warehouse_for_product($1, 'MATERIA_PRIMA') as id", [empresaId]);
        const wh2 = await query("SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'WIP' LIMIT 1", [empresaId]);

        const orderItems = await query('SELECT poi.*, r.variantid, r.input_id FROM production_order_items poi JOIN recipes r ON poi.recipeid = r.id WHERE poi.order_id = $1', [id]);
        const totalRequirements = new Map<number, any>();
        
        for (const item of orderItems.rows) {
            const reqs = await explodeMaterials(item.recipeid, item.qty_requested, empresaId, true, [], Number(id));
            for (const r of reqs) {
                const existing = totalRequirements.get(r.inputId);
                if (existing) existing.qty += r.qty;
                else totalRequirements.set(r.inputId, { ...r });
            }
        }
        
        for (const req of totalRequirements.values()) {
            await query("SELECT move_stock($1, NULL, $2, $3, $4, $5, $6, 'Pase a Producción', 'OP-' || $7) AS done", 
                [empresaId, req.inputId, req.qty, wh1.rows[0]?.id, wh2.rows[0]?.id, (req as any).user?.id || 1, id]);
        }

        const updatedOrder = await query("UPDATE production_orders SET status = 'En Proceso', startdate = NOW() WHERE id = $1 RETURNING *", [id]);
    `
);

fs.writeFileSync(prodPath, code);
console.log('Production Backend modified for WIP routing');
