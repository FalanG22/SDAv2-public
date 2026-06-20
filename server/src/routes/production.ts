import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

(async () => {
    try {
        await query(`ALTER TABLE production_orders ADD COLUMN IF NOT EXISTS labels_printed BOOLEAN DEFAULT false`);
        await query(`ALTER TABLE manualremitos ADD COLUMN IF NOT EXISTS labels_printed BOOLEAN DEFAULT false`);
        
        // Create label print history table
        await query(`
            CREATE TABLE IF NOT EXISTS label_print_history (
                id SERIAL PRIMARY KEY,
                empresa_id INT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                source_type VARCHAR(50) NOT NULL,
                source_id INT,
                article_id INT,
                variant_id INT,
                serial_number VARCHAR(100) UNIQUE NOT NULL,
                sku VARCHAR(100),
                product_name VARCHAR(255),
                quantity INT DEFAULT 1,
                printed_at TIMESTAMP DEFAULT NOW(),
                printed_by INT
            )
        `);
    } catch (e) { /* ignore */ }
})();

/* ─────────────────────────────────────────────────────────────────────────────
   🧪 INSUMOS (INPUTS)
   ───────────────────────────────────────────────────────────────────────────── */

// Listar insumos con stock disponible y warehouse
router.get('/inputs', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { type, q, page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    try {
        let whereClause = 'WHERE i.empresa_id = $1';
        const params: any[] = [empresaId];
        
        if (type) {
            whereClause += ` AND i.type = $${params.length + 1}`;
            params.push(type);
        }

        if (q) {
            whereClause += ` AND (i.name ILIKE $${params.length + 1} OR i.sku ILIKE $${params.length + 1})`;
            params.push(`%${q}%`);
        }

        const countQuery = `SELECT COUNT(*) FROM inputs i ${whereClause}`;
        const countRes = await query(countQuery, params);
        const total = parseInt(countRes.rows[0].count);
        
        const result = await query(
            `SELECT i.*, 
             w.name as warehouse_name, w.type as warehouse_type,
             p.name as provider_name,
             COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id AND empresa_id = $1), 0) as stock_quantity,
             COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id AND empresa_id = $1), 0) - COALESCE(i.stock_reserved, 0) as stock_available
             FROM inputs i
             LEFT JOIN warehouses w ON i.warehouse_id = w.id
             LEFT JOIN providers p ON i.provider_id = p.id
             ${whereClause} 
             ORDER BY i.name ASC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, Number(limit), offset]
        );
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener insumos' });
    }
});

// Crear insumo (WMS VERSION)
router.post('/inputs', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, unit, minstock, cost, notes, allow_negative_stock, type, sku, warehouse_id, conversion_cost, provider_id, trazable } = req.body;
    try {
        // Determine warehouse based on type
        const whId = warehouse_id || (await query(`SELECT COALESCE(
            (SELECT id FROM warehouses WHERE empresa_id = $1 AND type = $2 LIMIT 1),
            (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)
        ) as wh_id`, [empresaId, type || 'MP'])).rows[0]?.wh_id || 1;

        const result = await query(
            `INSERT INTO inputs (empresa_id, name, unit, minstock, cost, notes, allow_negative_stock, type, sku, warehouse_id, conversion_cost, provider_id, trazable)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
            [empresaId, name, unit, minstock || 0, cost || 0, notes, allow_negative_stock || false, type || 'MP', sku || null, whId, conversion_cost || 0, provider_id || null, trazable !== undefined ? trazable : true]
        );

        // Initialize stock in warehouse if provided
        if (req.body.stock && Number(req.body.stock) > 0) {
            await query(`
                INSERT INTO stock_by_warehouse (empresa_id, input_id, warehouse_id, quantity)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (empresa_id, warehouse_id, variant_id, input_id)
                DO UPDATE SET quantity = stock_by_warehouse.quantity + EXCLUDED.quantity
            `, [empresaId, result.rows[0].id, whId, Number(req.body.stock)]);
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al crear insumo' });
    }
});

// Editar insumo (WMS VERSION)
router.put('/inputs/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, unit, minstock, cost, notes, allow_negative_stock, type, sku, warehouse_id, conversion_cost, provider_id, trazable } = req.body;
    try {
        // If stock is provided, use move_stock()
        if (req.body.stock !== undefined && Number(req.body.stock) !== 0) {
            const whId = warehouse_id || (await query(`SELECT COALESCE(
                (SELECT id FROM warehouses WHERE empresa_id = $1 AND type = $2 LIMIT 1),
                (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)
            ) as wh_id`, [empresaId, type || 'MP'])).rows[0]?.wh_id || 1;

            await query(`SELECT move_stock($1, NULL, $2, $3, $4, NULL, $5, 'Ajuste Insumo', 'Ajuste') AS done`, 
                [empresaId, id, Number(req.body.stock), whId, 1]);
        }

        const result = await query(
            `UPDATE inputs SET name=$3, unit=$4, minstock=$5, cost=$6, notes=$7, allow_negative_stock=$8, type=$9, sku=$10, warehouse_id=$11, conversion_cost=$12, provider_id=$13, trazable=$14
             WHERE id=$1 AND empresa_id=$2 RETURNING *`,
            [id, empresaId, name, unit, minstock || 0, cost || 0, notes, allow_negative_stock || false, type || 'MP', sku || null, warehouse_id || null, conversion_cost || 0, provider_id || null, trazable !== undefined ? trazable : true]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al editar insumo' });
    }
});

// Eliminar insumo
router.delete('/inputs/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM inputs WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar insumo. Verifique que no esté en una receta.' });
    }
});

/* ─────────────────────────────────────────────────────────────────────────────
    🏭 SECTORES DE PRODUCCIÓN
    ───────────────────────────────────────────────────────────────────────────── */

router.get('/sectors', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { q, page = 1, limit = 20, expense_type } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    try {
        // Create table if not exists
        try {
            await query(`
                CREATE TABLE IF NOT EXISTS production_sectors (
                    id SERIAL PRIMARY KEY,
                    empresa_id INT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                    name VARCHAR(100) NOT NULL,
                    code VARCHAR(20),
                    description TEXT,
                    active BOOLEAN DEFAULT true,
                    createdat TIMESTAMP DEFAULT NOW(),
                    updatedat TIMESTAMP DEFAULT NOW()
                )
            `);
        } catch (e) { /* table may already exist */ }
        
        // Add columns if not exist
        try {
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS expense_type TEXT`);
        } catch (e) { /* ignore */ }
        try {
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS default_approver_role_id INTEGER`);
        } catch (e) { /* ignore */ }
        
        let whereClause = 'WHERE ps.empresa_id = $1';
        const params: any[] = [empresaId];

        if (q) {
            whereClause += ` AND (ps.name ILIKE $${params.length + 1} OR ps.code ILIKE $${params.length + 1})`;
            params.push(`%${q}%`);
        }

        if (expense_type) {
            params.push(expense_type);
            whereClause += ` AND ps.expense_type = $${params.length}`;
        }

        const countRes = await query(`SELECT COUNT(*) FROM production_sectors ps ${whereClause}`, params);
        const total = parseInt(countRes.rows[0].count);

        const result = await query(
            `SELECT ps.*, 
                r.name as approver_role_name
             FROM production_sectors ps
             LEFT JOIN roles r ON ps.default_approver_role_id = r.id
             ${whereClause} ORDER BY ps.name ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, Number(limit), offset]
        );
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (err: any) {
        console.error('Error getting sectors:', err.message);
        if (err.code === '42P01') {
            res.status(200).json({ data: [], pagination: { total: 0, page: 1, limit: 10, totalPages: 0 } });
        } else {
            res.status(500).json({ error: 'Error al obtener sectores: ' + err.message });
        }
    }
});

router.post('/sectors', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, code, description, active, expense_type, default_approver_role_id, accounting_account } = req.body;
    try {
        // Crear tabla si no existe
        try {
            await query(`
                CREATE TABLE IF NOT EXISTS production_sectors (
                    id SERIAL PRIMARY KEY,
                    empresa_id INT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                    name VARCHAR(100) NOT NULL,
                    code VARCHAR(20),
                    description TEXT,
                    active BOOLEAN DEFAULT true,
                    createdat TIMESTAMP DEFAULT NOW(),
                    updatedat TIMESTAMP DEFAULT NOW(),
                    UNIQUE(empresa_id, name)
                )
            `);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS code VARCHAR(20)`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS description TEXT`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS expense_type TEXT`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS default_approver_role_id INTEGER`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS accounting_account VARCHAR(50)`);
        } catch (e) { /* tabla ya existe o se creó */ }

        const result = await query(
            `INSERT INTO production_sectors (empresa_id, name, code, description, active, expense_type, default_approver_role_id, accounting_account)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [empresaId, name, code || null, description || null, active !== false, expense_type || null, default_approver_role_id || null, accounting_account || null]
        );
        res.json(result.rows[0]);
    } catch (err: any) {
        if (err.code === '23505') {
            res.status(400).json({ error: 'Ya existe un sector con ese nombre' });
        } else {
            res.status(500).json({ error: 'Error al crear sector: ' + err.message });
        }
    }
});

router.put('/sectors/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, code, description, active, expense_type, default_approver_role_id, accounting_account } = req.body;
    try {
        try {
            await query(`
                CREATE TABLE IF NOT EXISTS production_sectors (
                    id SERIAL PRIMARY KEY,
                    empresa_id INT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                    name VARCHAR(100) NOT NULL,
                    code VARCHAR(20),
                    description TEXT,
                    active BOOLEAN DEFAULT true,
                    createdat TIMESTAMP DEFAULT NOW(),
                    updatedat TIMESTAMP DEFAULT NOW(),
                    UNIQUE(empresa_id, name)
                )
            `);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS code VARCHAR(20)`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS description TEXT`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS updatedat TIMESTAMP DEFAULT NOW()`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS expense_type TEXT`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS default_approver_role_id INTEGER`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS accounting_account VARCHAR(50)`);
        } catch (e) { /* tabla ya existe */ }

        const result = await query(
            `UPDATE production_sectors SET name=$1, code=$2, description=$3, active=$4, expense_type=$5, default_approver_role_id=$6, accounting_account=$7, updatedat=NOW()
             WHERE id=$8 AND empresa_id=$9 RETURNING *`,
            [name, code || null, description || null, active !== false, expense_type || null, default_approver_role_id || null, accounting_account || null, id, empresaId]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Sector no encontrado' });
        res.json(result.rows[0]);
    } catch (err: any) {
        if (err.code === '23505') {
            res.status(400).json({ error: 'Ya existe un sector con ese nombre' });
        } else {
            res.status(500).json({ error: 'Error al actualizar sector: ' + err.message });
        }
    }
});

router.delete('/sectors/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM production_sectors WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar sector' });
    }
});

/* ─────────────────────────────────────────────────────────────────────────────
    👷 MANO DE OBRA / OPERACIONES
    ───────────────────────────────────────────────────────────────────────────── */

router.get('/labor', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { type, sector_id, q, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    try {
        // ... (creation tables code omitted for brevity as it's in the try block usually)
        let whereClause = 'WHERE lo.empresa_id = $1';
        const params: any[] = [empresaId];

        if (type) {
            whereClause += ` AND lo.type = $${params.length + 1}`;
            params.push(type);
        }
        if (sector_id) {
            whereClause += ` AND lo.sector_id = $${params.length + 1}`;
            params.push(sector_id);
        }
        if (q) {
            whereClause += ` AND (lo.name ILIKE $${params.length + 1} OR lo.code ILIKE $${params.length + 1})`;
            params.push(`%${q}%`);
        }

        const countRes = await query(`SELECT COUNT(*) FROM labor_operations lo ${whereClause}`, params);
        const total = parseInt(countRes.rows[0].count);

        const result = await query(
            `SELECT lo.*, 
                    ps.name as sector_name,
                    p.name as provider_name
             FROM labor_operations lo
             LEFT JOIN production_sectors ps ON lo.sector_id = ps.id
             LEFT JOIN providers p ON lo.provider_id = p.id
             ${whereClause} 
             ORDER BY lo.name ASC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, Number(limit), offset]
        );
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (err: any) {
        console.error('Error getting labor:', err.message);
        if (err.code === '42P01') {
            res.status(200).json({ data: [], pagination: { total: 0, page: 1, limit: 10, totalPages: 0 } });
        } else {
            res.status(500).json({ error: 'Error al obtener operaciones de mano de obra: ' + err.message });
        }
    }
});

router.post('/labor', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, code, type, sector_id, provider_id, cost_type, cost, unit, notes, active } = req.body;
    try {
        // Crear tablas si no existen
        try {
            await query(`
                CREATE TABLE IF NOT EXISTS production_sectors (
                    id SERIAL PRIMARY KEY,
                    empresa_id INT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                    name VARCHAR(100) NOT NULL,
                    code VARCHAR(20),
                    description TEXT,
                    active BOOLEAN DEFAULT true,
                    createdat TIMESTAMP DEFAULT NOW(),
                    updatedat TIMESTAMP DEFAULT NOW(),
                    UNIQUE(empresa_id, name)
                )
            `);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS code VARCHAR(20)`);
            await query(`ALTER TABLE production_sectors ADD COLUMN IF NOT EXISTS description TEXT`);
            await query(`
                CREATE TABLE IF NOT EXISTS labor_operations (
                    id SERIAL PRIMARY KEY,
                    empresa_id INT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                    name VARCHAR(150) NOT NULL,
                    code VARCHAR(20),
                    type VARCHAR(20) NOT NULL CHECK (type IN ('Interno', 'Externo')),
                    sector_id INT REFERENCES production_sectors(id) ON DELETE SET NULL,
                    provider_id INT REFERENCES providers(id) ON DELETE SET NULL,
                    cost_type VARCHAR(20) NOT NULL CHECK (cost_type IN ('hour', 'unit')),
                    cost NUMERIC(15,4) NOT NULL DEFAULT 0,
                    unit VARCHAR(30) DEFAULT 'hora',
                    notes TEXT,
                    active BOOLEAN DEFAULT true,
                    createdat TIMESTAMP DEFAULT NOW(),
                    updatedat TIMESTAMP DEFAULT NOW(),
                    UNIQUE(empresa_id, name)
                )
            `);
        } catch (e) { /* tablas ya existen */ }

        const result = await query(
            `INSERT INTO labor_operations (empresa_id, name, code, type, sector_id, provider_id, cost_type, cost, unit, notes, active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
            [empresaId, name, code || null, type, sector_id || null, provider_id || null, cost_type, cost || 0, unit || 'hora', notes || null, active !== false]
        );
        res.json(result.rows[0]);
    } catch (err: any) {
        if (err.code === '23505') {
            res.status(400).json({ error: 'Ya existe una operación con ese nombre' });
        } else {
            res.status(500).json({ error: 'Error al crear operación: ' + err.message });
        }
    }
});

router.put('/labor/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, code, type, sector_id, provider_id, cost_type, cost, unit, notes, active } = req.body;
    try {
        const result = await query(
            `UPDATE labor_operations 
             SET name=$1, code=$2, type=$3, sector_id=$4, provider_id=$5, cost_type=$6, cost=$7, unit=$8, notes=$9, active=$10, updatedat=NOW()
             WHERE id=$11 AND empresa_id=$12 RETURNING *`,
            [name, code || null, type, sector_id || null, provider_id || null, cost_type, cost || 0, unit || 'hora', notes || null, active !== false, id, empresaId]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Operación no encontrada' });
        res.json(result.rows[0]);
    } catch (err: any) {
        if (err.code === '23505') {
            res.status(400).json({ error: 'Ya existe una operación con ese nombre' });
        } else {
            res.status(500).json({ error: 'Error al actualizar operación' });
        }
    }
});

router.delete('/labor/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM labor_operations WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar operación' });
    }
});

/* ─────────────────────────────────────────────────────────────────────────────
   📋 RECETAS (RECIPES)
   ───────────────────────────────────────────────────────────────────────────── */

// Listar recetas con costo estimado por unidad (soporta PT y SE)
router.get('/recipes', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { q, type, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    try {
        let whereClause = 'WHERE r.empresa_id = $1';
        const params: any[] = [empresaId];

        if (type) {
            whereClause += ` AND r.recipe_type = $${params.length + 1}`;
            params.push(type);
        }
        if (q) {
            whereClause += ` AND (r.name ILIKE $${params.length + 1} OR a.name ILIKE $${params.length + 1} OR i.name ILIKE $${params.length + 1})`;
            params.push(`%${q}%`);
        }

        const countQuery = `
            SELECT COUNT(*) FROM recipes r 
            LEFT JOIN variants v ON r.variantid = v.id 
            LEFT JOIN articles a ON v.articleid = a.id 
            LEFT JOIN inputs i ON r.input_id = i.id 
            ${whereClause}
        `;
        const countRes = await query(countQuery, params);
        const total = parseInt(countRes.rows[0].count);

        const { allRecipes, allItems, allLabor, getRecipeCost } = await getFullRecipeData(empresaId, whereClause, params, Number(limit), offset);

        const responseData = allRecipes.map(r => {
            const laborForRecipe = allLabor.filter(l => l.recipe_id === r.id);
            const laborCost = laborForRecipe.reduce((sum, l) => sum + (Number(l.labor_unit_cost || 0) * Number(l.quantity || 1)), 0);
            const totalCost = getRecipeCost(r.id);
            return {
                ...r,
                labor_cost: laborCost,
                labor: laborForRecipe,
                cost_per_unit: totalCost / Number(r.qty_produced || 1)
            };
        });

        res.json({
            data: responseData,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener recetas' });
    }
});

// Función auxiliar para obtener datos de recetas y calcular costos de forma consistente
async function getFullRecipeData(empresaId: number, filterClause: string = '', filterParams: any[] = [], limit?: number, offset?: number) {
    let recipesSql = `
        SELECT r.*, a.name as product_name, c.name as color_name, s.code as size_code,
               i.name as input_name, i.sku as input_sku, i.type as input_type
        FROM recipes r
        LEFT JOIN variants v ON r.variantid = v.id
        LEFT JOIN articles a ON v.articleid = a.id
        LEFT JOIN colors c ON v.colorid = c.id
        LEFT JOIN sizes s ON v.sizeid = s.id
        LEFT JOIN inputs i ON r.input_id = i.id
        ${filterClause || 'WHERE r.empresa_id = $1'}
    `;
    
    let allRecipes;
    if (limit !== undefined && offset !== undefined) {
        recipesSql += ` ORDER BY r.recipe_type, r.name ASC LIMIT $${filterParams.length + 1} OFFSET $${filterParams.length + 2}`;
        allRecipes = (await query(recipesSql, [...filterParams, limit, offset])).rows;
    } else {
        allRecipes = (await query(recipesSql, filterParams.length ? filterParams : [empresaId])).rows;
    }

    const allItems = (await query(`
        SELECT ri.*, i.name as input_name, i.sku as input_sku, i.cost as input_cost, i.type as input_type, i.conversion_cost, i.unit
        FROM recipe_items ri
        LEFT JOIN inputs i ON ri.inputid = i.id
        WHERE ri.recipeid IN (SELECT id FROM recipes WHERE empresa_id = $1)
    `, [empresaId])).rows;

    let allLabor: any[] = [];
    try {
        allLabor = (await query(`
            SELECT rl.*, lo.name as labor_name, lo.type as labor_type, lo.cost as labor_unit_cost, 
                   lo.cost_type as labor_cost_type, lo.unit as labor_unit,
                   ps.name as sector_name
            FROM recipe_labor rl
            JOIN labor_operations lo ON rl.labor_id = lo.id
            LEFT JOIN production_sectors ps ON lo.sector_id = ps.id
            WHERE rl.empresa_id = $1
        `, [empresaId])).rows;
    } catch (e) {}

    const getRecipeCost = (recipeId: number, visited = new Set<number>()): number => {
        if (visited.has(recipeId)) return 0;
        visited.add(recipeId);

        const r = allRecipes.find(rec => rec.id === recipeId);
        if (!r) return 0;

        const items = allItems.filter(item => item.recipeid === recipeId);
        const labor = allLabor.filter(l => l.recipe_id === recipeId);
        let totalCost = 0;

        for (const item of items) {
            if (item.inputid) {
                const isSE = item.input_type === 'SE';
                const unitCost = Number(item.input_cost || 0) + (isSE ? Number(item.conversion_cost || 0) : 0);
                totalCost += Number(item.quantity) * unitCost;
            } else if (item.child_recipeid) {
                const subCost = getRecipeCost(item.child_recipeid, visited);
                const subRecipe = allRecipes.find(rec => rec.id === item.child_recipeid);
                totalCost += (Number(item.quantity) / Number(subRecipe?.qty_produced || 1)) * subCost;
            }
        }

        for (const lab of labor) {
            totalCost += Number(lab.labor_unit_cost || 0) * Number(lab.quantity || 1);
        }

        visited.delete(recipeId);
        return totalCost;
    };

    return { allRecipes, allItems, allLabor, getRecipeCost };
}

// Obtener detalle de receta e ítems
router.get('/recipes/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const { allRecipes, allItems, allLabor, getRecipeCost } = await getFullRecipeData(empresaId);
        const mainRecipe = allRecipes.find(r => r.id === Number(id));
        if (!mainRecipe) return res.status(404).json({ error: 'Receta no encontrada' });

        const totalCost = getRecipeCost(Number(id));
        
        const items = allItems.filter(ri => ri.recipeid === Number(id)).map(ri => {
            const r2 = allRecipes.find(r => r.id === ri.child_recipeid);
            let childCost = 0;
            if (r2) {
                // Calcular costo unitario de la sub-receta
                childCost = getRecipeCost(r2.id) / Number(r2.qty_produced || 1);
            }
            
            return {
                ...ri,
                child_recipe_name: r2?.name,
                child_batch: r2?.qty_produced,
                child_product_name: r2?.product_name || r2?.input_name,
                child_product_sku: r2?.input_sku,
                // Si es un insumo directo, usamo su costo. Si es sub-receta, usamos su costo calculado.
                // Enriquecemos input_cost para que el front lo tome directamente
                input_cost: ri.inputid ? Number(ri.input_cost || 0) : childCost,
                cost: ri.inputid ? Number(ri.input_cost || 0) : childCost
            };
        });

        const laborRows = allLabor.filter(rl => rl.recipe_id === Number(id));

        res.json({
            ...mainRecipe,
            items,
            labor: laborRows,
            cost_per_unit: totalCost / Number(mainRecipe.qty_produced || 1)
        });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener detalle de receta' });
    }
});

// NUEVO: SIMULADOR DE CAPACIDAD MAXIMA DE PRODUCCIÓN (BOM TREE YIELD)
router.get('/recipes/:id/yield-tree', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const recipeId = Number(req.params.id);

    try {
        const allRecipes = (await query('SELECT * FROM recipes WHERE empresa_id = $1', [empresaId])).rows;
        const allRecipeItems = (await query(`
            SELECT ri.*, i.name, i.type as input_type, 
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0) as stockquantity, 
                   i.stock_reserved, i.unit, i.sku
            FROM recipe_items ri
            LEFT JOIN inputs i ON ri.inputid = i.id
            WHERE ri.recipeid IN (SELECT id FROM recipes WHERE empresa_id = $1)
        `, [empresaId])).rows;
        const allInputs = (await query('SELECT * FROM inputs WHERE empresa_id = $1', [empresaId])).rows;

        const stockPool = new Map<number, number>();
        for (const i of allInputs) {
            const stockRes = await query('SELECT COALESCE(SUM(quantity), 0) as total_stock FROM stock_by_warehouse WHERE input_id = $1 AND empresa_id = $2', [i.id, empresaId]);
            stockPool.set(i.id, Math.max(0, Number(stockRes.rows[0].total_stock || 0) - Number(i.stock_reserved || 0)));
        }

        const rootRecipe = allRecipes.find(r => r.id === recipeId);
        if (!rootRecipe) return res.status(404).json({ error: 'Recipe not found' });

        // Algoritmo matemático puro para explosión de materiales y cálculo de rinde máximo
        const canProduce = (targetQty: number) => {
            const currentStock = new Map<number, number>(stockPool);
            const shortages = new Map<number, number>();

            const traverseExplosion = (recId: number, qtyReq: number) => {
                const recipe = allRecipes.find(r => r.id === recId);
                if (!recipe) return;
                const batchSize = Number(recipe.qty_produced || 1);
                const factor = qtyReq / batchSize;

                const items = allRecipeItems.filter(i => i.recipeid === recId);
                for (const item of items) {
                    const reqQty = Number(item.quantity) * factor;

                    let inputIdToConsume: number | null = null;
                    let childRecipeIdToExplode: number | null = null;

                    if (item.inputid) {
                        inputIdToConsume = Number(item.inputid);
                        const isSE = item.input_type === 'SE';
                        if (isSE) {
                            const childRecipe = allRecipes.find(r => Number(r.input_id) === inputIdToConsume);
                            if (childRecipe) childRecipeIdToExplode = childRecipe.id;
                        }
                    } else if (item.child_recipeid) {
                        childRecipeIdToExplode = Number(item.child_recipeid);
                        const childRecipe = allRecipes.find(r => Number(r.id) === childRecipeIdToExplode);
                        if (childRecipe && childRecipe.input_id) {
                            inputIdToConsume = Number(childRecipe.input_id);
                        }
                    }

                    if (inputIdToConsume) {
                        const available = currentStock.get(inputIdToConsume) || 0;
                        if (available >= reqQty) {
                            currentStock.set(inputIdToConsume, available - reqQty);
                        } else {
                            if (available > 0) currentStock.set(inputIdToConsume, 0);
                            const missing = reqQty - Math.max(0, available);
                            
                            if (childRecipeIdToExplode) {
                                traverseExplosion(childRecipeIdToExplode, missing);
                            } else {
                                shortages.set(inputIdToConsume, (shortages.get(inputIdToConsume) || 0) + missing);
                            }
                        }
                    } else if (childRecipeIdToExplode) {
                        traverseExplosion(childRecipeIdToExplode, reqQty);
                    }
                }
            };

            traverseExplosion(recipeId, targetQty);

            return {
                possible: shortages.size === 0,
                shortages: Array.from(shortages.entries()).map(([id, missing]) => ({ id, missing })),
                leftovers: currentStock
            };
        };

        // Búsqueda binaria para encontrar el rinde máximo absoluto
        let low = 0;
        let high = 1000000;
        let maxYield = 0;

        // Comprobamos si puede producir aunque sea 1
        if (!canProduce(1).possible) {
            maxYield = 0;
        } else {
            while (low <= high) {
                const mid = Math.floor((low + high) / 2);
                if (canProduce(mid).possible) {
                    maxYield = mid;
                    low = mid + 1;
                } else {
                    high = mid - 1;
                }
            }
        }

        const bottleneckResult = canProduce(maxYield + 1);
        const bottleneckIds = bottleneckResult.shortages.map(s => s.id);
        const finalState = canProduce(maxYield);

        // Construir el árbol visual para el frontend (Mostrando los requerimientos consolidados por rama para 1 unidad)
        const buildVisualTree = (recId: number, qtyNeededForParent: number): any => {
            const currentRecId = Number(recId);
            const recipe = allRecipes.find(r => Number(r.id) === currentRecId);
            const batchSize = Number(recipe?.qty_produced || 1);
            const items = allRecipeItems.filter(i => Number(i.recipeid) === currentRecId);

            const children: any[] = [];

            for (const item of items) {
                const reqQty = (Number(item.quantity) / batchSize) * qtyNeededForParent;

                if (item.inputid) {
                    const currentInputId = Number(item.inputid);
                    const isSE = item.input_type === 'SE';
                    const stock = stockPool.get(currentInputId) || 0;
                    
                    let subTreeChildren = [];
                    
                    if (isSE) {
                        const childRecipe = allRecipes.find(r => Number(r.input_id) === currentInputId);
                        if (childRecipe) {
                            const subTree = buildVisualTree(childRecipe.id, reqQty);
                            subTreeChildren = subTree.children || [];
                        }
                    }

                    children.push({
                        id: currentInputId,
                        name: item.name,
                        sku: item.sku,
                        type: item.input_type || 'MP',
                        req_per_unit: reqQty,
                        unit: item.unit || 'u',
                        stock_available: stock,
                        leftover: finalState.leftovers.get(currentInputId) || 0,
                        is_bottleneck: bottleneckIds.includes(currentInputId),
                        children: subTreeChildren
                    });
                } else if (item.child_recipeid) {
                    const currentChildRecipeId = Number(item.child_recipeid);
                    const childRecipe = allRecipes.find(r => Number(r.id) === currentChildRecipeId);
                    if (childRecipe) {
                        const subTree = buildVisualTree(childRecipe.id, reqQty);
                        
                        const seInputId = childRecipe.input_id ? Number(childRecipe.input_id) : null;
                        const stock = seInputId ? (stockPool.get(seInputId) || 0) : 0;
                        const seInput = seInputId ? allInputs.find(i => Number(i.id) === seInputId) : null;
                        
                        children.push({
                            id: seInputId || `recipe-${childRecipe.id}`,
                            name: seInput?.name || childRecipe.name,
                            sku: seInput?.sku || 'SE',
                            type: 'SE',
                            req_per_unit: reqQty,
                            unit: seInput?.unit || 'u',
                            stock_available: stock,
                            leftover: seInputId ? (finalState.leftovers.get(seInputId) || 0) : 0,
                            is_bottleneck: seInputId ? bottleneckIds.includes(seInputId) : false,
                            children: subTree.children || []
                        });
                    }
                }
            }

            return {
                id: recId,
                name: recipe?.name || 'Receta',
                max_yield: recId === recipeId ? maxYield : null,
                children
            };
        };

        const tree = buildVisualTree(recipeId, 1);
        tree.type = 'PT';
        
        res.json({
            maxYield,
            bottlenecks: bottleneckResult.shortages.map(s => {
                const input = allInputs.find(i => i.id === s.id);
                return { name: input?.name, sku: input?.sku, missing: s.missing, unit: input?.unit };
            }),
            tree
        });
    } catch (err: any) {
        console.error('Yield tree error', err);
        res.status(500).json({ error: err.message });
    }
});

// Crear receta (PT o SE)
router.post('/recipes', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, variantid, qty_produced, notes, items, recipe_type, input_id, labor } = req.body;
    console.log('>>> RECIPE POST: labor =', JSON.stringify(labor));
    try {
        await query('BEGIN');
        
        // Si es SE, debe tener input_id
        if (recipe_type === 'SE' && !input_id) {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'Para Semielaborado debe seleccionar el insumo' });
        }

        // REGLA DE NEGOCIO: SE requiere al menos una operación de mano de obra
        // Solo validar si la tabla recipe_labor existe
        let tableExists = true;
        try {
            await query("SELECT 1 FROM recipe_labor LIMIT 1");
        } catch (e: any) {
            if (e.code === '42P01') {
                tableExists = false;
            }
        }
        if (recipe_type === 'SE' && tableExists && (!labor || labor.length === 0)) {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'Para Semielaborado es obligatorio agregar al menos una operación de mano de obra' });
        }

        // VALIDACIÓN: Un PT o SE no puede tener más de una receta
        if (recipe_type === 'PT' && variantid) {
            const existing = await query('SELECT id, name FROM recipes WHERE variantid = $1 AND empresa_id = $2', [variantid, empresaId]);
            if (existing.rows.length > 0) {
                await query('ROLLBACK');
                return res.status(400).json({ error: `Este producto ya tiene una receta asociada: ${existing.rows[0].name}` });
            }
        } else if (recipe_type === 'SE' && input_id) {
            const existing = await query('SELECT id, name FROM recipes WHERE input_id = $1 AND empresa_id = $2', [input_id, empresaId]);
            if (existing.rows.length > 0) {
                await query('ROLLBACK');
                return res.status(400).json({ error: `Este semielaborado ya tiene una receta asociada: ${existing.rows[0].name}` });
            }
        }

        const rResult = await query(
            `INSERT INTO recipes (empresa_id, name, variantid, qty_produced, notes, recipe_type, input_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [empresaId, name, variantid || null, qty_produced || 1, notes, recipe_type || 'PT', input_id || null]
        );
        const recipeId = rResult.rows[0].id;

        for (const item of items) {
            await query(
                'INSERT INTO recipe_items (recipeid, inputid, child_recipeid, quantity) VALUES ($1, $2, $3, $4)',
                [recipeId, item.inputid || null, item.child_recipeid || null, item.quantity]
            );
        }

        // Insertar mano de obra 
        if (labor && Array.isArray(labor) && labor.length > 0) {
            console.log(`>>> Inserting ${labor.length} labor operations for recipe ${recipeId}`);
            for (let i = 0; i < labor.length; i++) {
                const lab = labor[i];
                const rawLaborId = lab.labor_id ?? lab.id;
                const laborId = parseInt(String(rawLaborId), 10);
                if (isNaN(laborId) || laborId <= 0) {
                    console.error('>>> Error: invalid labor_id for item:', i, lab, '-> raw:', rawLaborId);
                    continue;
                }
                await query(
                    `INSERT INTO recipe_labor (empresa_id, recipe_id, labor_id, quantity, sequence_order, notes)
                     VALUES ($1, $2, $3, $4, $5, $6)`,
                    [empresaId, recipeId, laborId, parseFloat(String(lab.quantity || 1)), i, lab.notes || null]
                );
            }
        }

        await query('COMMIT');

        // REGLA DE NEGOCIO: Si es un Semielaborado, actualizar su costo en la tabla de insumos
        if (recipe_type === 'SE' && input_id) {
            try {
                // Recalcular costo usando la función que ya tenemos (pero necesitamos que sea accesible o replicarla)
                // Para simplificar y asegurar consistencia, llamamos a una mini-versión del cálculo aquí
                const laborCostRes = await query(`
                    SELECT SUM(rl.quantity * lo.cost) as total_labor
                    FROM recipe_labor rl
                    JOIN labor_operations lo ON rl.labor_id = lo.id
                    WHERE rl.recipe_id = $1
                `, [recipeId]);
                
                const laborCost = Number(laborCostRes.rows[0]?.total_labor || 0) / Number(qty_produced || 1);
                
                await query(
                    `UPDATE inputs SET conversion_cost = $1, labor_cost = $1, updatedat = NOW() WHERE id = $2`,
                    [laborCost, input_id]
                );
                console.log(`>>> Updated input ${input_id} conversion cost to ${laborCost}`);
            } catch (e) {
                console.error('>>> Error updating SE input cost:', e);
            }
        }

        res.json({ id: recipeId, success: true });
    } catch (err: any) {
        await query('ROLLBACK');
        console.error('Error creating recipe:', err);
        res.status(500).json({ error: 'Error al crear receta: ' + err.message });
    }
});

// Editar receta (PT o SE)
router.put('/recipes/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, variantid, qty_produced, notes, items, recipe_type, input_id, labor } = req.body;
    console.log('>>> RECIPE PUT: labor =', JSON.stringify(labor));
    try {
        await query('BEGIN');

        // Obtener receta actual para validar cambios de tipo
        const currentRecipe = await query('SELECT recipe_type FROM recipes WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        const currentRecipeType = currentRecipe.rows[0]?.recipe_type;

        // REGLA DE NEGOCIO: SE requiere al menos una operación de mano de obra
        // Solo validar si la tabla recipe_labor existe
        let tableExists = true;
        try {
            await query("SELECT 1 FROM recipe_labor LIMIT 1");
        } catch (e: any) {
            if (e.code === '42P01') {
                tableExists = false;
            }
        }
        if (recipe_type === 'SE' && tableExists && (!labor || labor.length === 0)) {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'Para Semielaborado es obligatorio agregar al menos una operación de mano de obra' });
        }

        // Actualizar datos base de la receta
        // VALIDACIÓN: Un PT o SE no puede tener más de una receta (excluyendo la actual)
        if (recipe_type === 'PT' && variantid) {
            const existing = await query('SELECT id, name FROM recipes WHERE variantid = $1 AND empresa_id = $2 AND id != $3', [variantid, empresaId, id]);
            if (existing.rows.length > 0) {
                await query('ROLLBACK');
                return res.status(400).json({ error: `Este producto ya tiene otra receta asociada: ${existing.rows[0].name}` });
            }
        } else if (recipe_type === 'SE' && input_id) {
            const existing = await query('SELECT id, name FROM recipes WHERE input_id = $1 AND empresa_id = $2 AND id != $3', [input_id, empresaId, id]);
            if (existing.rows.length > 0) {
                await query('ROLLBACK');
                return res.status(400).json({ error: `Este semielaborado ya tiene otra receta asociada: ${existing.rows[0].name}` });
            }
        }

        await query(
            `UPDATE recipes 
             SET name = $1, variantid = $2, qty_produced = $3, notes = $4, recipe_type = $5, input_id = $6
             WHERE id = $7 AND empresa_id = $8`,
            [name, variantid || null, qty_produced || 1, notes, recipe_type || 'PT', input_id || null, id, empresaId]
        );

        // Actualizar items
        await query('DELETE FROM recipe_items WHERE recipeid = $1', [id]);
        for (const item of items) {
            await query(
                'INSERT INTO recipe_items (recipeid, inputid, child_recipeid, quantity) VALUES ($1, $2, $3, $4)',
                [id, item.inputid || null, item.child_recipeid || null, item.quantity]
            );
        }

        // Actualizar mano de obra
        await query('DELETE FROM recipe_labor WHERE recipe_id = $1', [id]);
        if (labor && Array.isArray(labor) && labor.length > 0) {
            console.log(`>>> Updating ${labor.length} labor operations for recipe ${id}`);
            for (let i = 0; i < labor.length; i++) {
                const lab = labor[i];
                const rawLaborId = lab.labor_id ?? lab.id;
                const laborId = parseInt(String(rawLaborId), 10);
                if (isNaN(laborId) || laborId <= 0) {
                    console.error('>>> Error in PUT: invalid labor_id for item:', i, lab, '-> raw:', rawLaborId);
                    continue;
                }
                await query(
                    `INSERT INTO recipe_labor (empresa_id, recipe_id, labor_id, quantity, sequence_order, notes)
                     VALUES ($1, $2, $3, $4, $5, $6)`,
                    [empresaId, id, laborId, parseFloat(String(lab.quantity || 1)), i, lab.notes || null]
                );
            }
        }

        await query('COMMIT');

        // REGLA DE NEGOCIO: Si es un Semielaborado, actualizar su costo en la tabla de insumos
        if (recipe_type === 'SE' && input_id) {
            try {
                const laborCostRes = await query(`
                    SELECT SUM(rl.quantity * lo.cost) as total_labor
                    FROM recipe_labor rl
                    JOIN labor_operations lo ON rl.labor_id = lo.id
                    WHERE rl.recipe_id = $1
                `, [id]);
                
                const laborCost = Number(laborCostRes.rows[0]?.total_labor || 0) / Number(qty_produced || 1);
                
                await query(
                    `UPDATE inputs SET conversion_cost = $1, labor_cost = $1, updatedat = NOW() WHERE id = $2`,
                    [laborCost, input_id]
                );
                console.log(`>>> Updated input ${input_id} conversion cost to ${laborCost} (PUT)`);
            } catch (e) {
                console.error('>>> Error updating SE input cost in PUT:', e);
            }
        }

        res.json({ success: true });
    } catch (err: any) {
        await query('ROLLBACK');
        console.error('Error updating recipe:', err);
        res.status(500).json({ error: 'Error al actualizar receta: ' + err.message });
    }
});

router.delete('/recipes/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM recipes WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar receta' });
    }
});

/* ─────────────────────────────────────────────────────────────────────────────
   🏭 ÓRDENES DE PRODUCCIÓN (PRODUCTION ORDERS)
   ───────────────────────────────────────────────────────────────────────────── */

// Listar órdenes con info de reservas e ítems
router.get('/orders', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { q, status, page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    try {
        let whereClause = 'WHERE po.empresa_id = $1 AND po.parent_order_id IS NULL';
        const params: any[] = [empresaId];

        if (status && status !== 'Todas') {
            whereClause += ` AND po.status = $${params.length + 1}`;
            params.push(status);
        }

        if (q) {
            whereClause += ` AND (po.notes ILIKE $${params.length + 1} OR CAST(po.id AS TEXT) ILIKE $${params.length + 1})`;
            params.push(`%${q}%`);
        }

        const countRes = await query(`SELECT COUNT(*) FROM production_orders po ${whereClause}`, params);
        const total = parseInt(countRes.rows[0].count);

        const sql = `
            SELECT po.*, 
                   (SELECT COUNT(*) FROM stock_reservations sr 
                    WHERE sr.order_type = 'production_order' AND sr.order_id = po.id AND sr.status = 'active') as reservation_count,
                   (SELECT COUNT(*) FROM production_orders child WHERE child.parent_order_id = po.id) as sub_orders_count,
                   (SELECT COUNT(*) FROM production_orders child WHERE child.parent_order_id = po.id AND child.status != 'Completada') as pending_sub_orders,
                   (SELECT json_agg(poi.*) FROM (
                       SELECT i.*, r.name as recipe_name, 
                               COALESCE(a.name, ri.name) as product_name,
                               COALESCE(v.barcode, ri.sku, '') as product_sku
                       FROM production_order_items i
                       JOIN recipes r ON i.recipeid = r.id
                       LEFT JOIN variants v ON r.variantid = v.id
                       LEFT JOIN articles a ON v.articleid = a.id
                       LEFT JOIN inputs ri ON r.input_id = ri.id
                       WHERE i.order_id = po.id
                   ) poi) as items
            FROM production_orders po
            ${whereClause}
            ORDER BY po.createdat DESC
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `;
        const result = await query(sql, [...params, Number(limit), offset]);
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener órdenes' });
    }
});


// Obtener una orden especifica por ID
router.get('/orders/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    if (id === 'simulate' || id === 'stats') {
        return; // No atrapar rutas estaticas
    }
    
    // Check if id is numeric
    if (isNaN(Number(id))) {
       return res.status(400).json({error: 'ID invalido'});
    }

    try {
        const sql = `
            SELECT po.*, 
                   (SELECT COUNT(*) FROM stock_reservations sr 
                    WHERE sr.order_type = 'production_order' AND sr.order_id = po.id AND sr.status = 'active') as reservation_count,
                   (SELECT COUNT(*) FROM production_orders child WHERE child.parent_order_id = po.id) as sub_orders_count,
                   (SELECT COUNT(*) FROM production_orders child WHERE child.parent_order_id = po.id AND child.status != 'Completada') as pending_sub_orders,
                   (SELECT json_agg(poi.*) FROM (
                       SELECT i.*, r.name as recipe_name, 
                               COALESCE(a.name, ri.name) as product_name,
                               COALESCE(v.barcode, ri.sku, '') as product_sku
                       FROM production_order_items i
                       JOIN recipes r ON i.recipeid = r.id
                       LEFT JOIN variants v ON r.variantid = v.id
                       LEFT JOIN articles a ON v.articleid = a.id
                       LEFT JOIN inputs ri ON r.input_id = ri.id
                       WHERE i.order_id = po.id
                   ) poi) as items
            FROM production_orders po
            WHERE po.id = $1 AND po.empresa_id = $2
        `;
        const result = await query(sql, [id, empresaId]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Orden no encontrada' });
        res.json(result.rows[0]);
    } catch (err: any) {
        res.status(500).json({ error: 'Error al obtener la orden', details: err.message });
    }
});

// Obtener reservas de una orden específica
router.get('/orders/:id/reservations', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const orderData = await query('SELECT * FROM production_orders WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
        if (orderData.rows.length === 0) return res.status(404).json({ error: 'Orden no encontrada' });
        const order = orderData.rows[0];

        const orderItems = await query('SELECT * FROM production_order_items WHERE order_id = $1', [id]);
        const totalRequirements = new Map<number, any>();

        const childrenOrders = await query(`SELECT recipeid FROM production_orders WHERE parent_order_id = $1 AND status != 'Cancelada'`, [id]);
        const childrenRecipeIds = childrenOrders.rows.map(r => Number(r.recipeid));

        const parentHasChildren = childrenOrders.rows.length > 0;

        for (const item of orderItems.rows) {
            const reqs = await explodeMaterials(item.recipeid, item.qty_requested, empresaId, !parentHasChildren, [], Number(id));
            for (const req of reqs) {
                const existing = totalRequirements.get(req.inputId);
                if (existing) existing.qty += req.qty;
                else totalRequirements.set(req.inputId, { ...req });
            }
        }

        const alreadyRes = await query(`SELECT input_id, SUM(quantity) as quantity FROM stock_reservations WHERE order_type = 'production_order' AND order_id = $1 AND status = 'active' GROUP BY input_id`, [id]);
        const resMap = new Map<number, number>();
        alreadyRes.rows.forEach(r => resMap.set(Number(r.input_id), Number(r.quantity)));

        const results = Array.from(totalRequirements.values()).map(req => {
            const reserved = resMap.get(req.inputId) || 0;
            
            // Si la orden está en estado Reservada o En Proceso, asumimos que lo que no se pudo reservar se ignoró (Best Effort) 
            // y para la visualización mostramos 'active' si tiene al menos algo o si simplemente es requerimiento.
            // Para ser precisos, marcaremos 'active' si tiene reserva, o si no se permite parciales.
            const status = reserved >= req.qty ? 'active' : (reserved > 0 ? 'partial' : 'pending');

            return {
                id: req.inputId, // Fake ID para el frontend map key
                input_id: req.inputId,
                input_name: req.name,
                unit: req.unit,
                sku: req.sku,
                input_type: req.type,
                unit_cost: req.cost,
                quantity: req.qty,
                reserved_quantity: reserved,
                status: order.status === 'Planificada' ? 'pending' : (reserved > 0 ? 'active' : 'pending'), // Simplified for UI
                recipe_id: req.recipeId,
                sub_order_generated: req.recipeId ? childrenRecipeIds.includes(Number(req.recipeId)) : false
            };
        });

        res.json(results);
    } catch (err) {
        console.error('Error GET /reservations:', err);
        res.status(500).json({ error: 'Error al obtener reservas' });
    }
});

// Obtener mano de obra detallada de una orden
router.get('/orders/:id/labor', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const labor = await query(`
            SELECT rl.*, lo.name as labor_name, lo.type as labor_type, lo.cost as unit_cost, 
                   lo.unit as labor_unit, ps.name as sector_name,
                   poi.qty_requested, poi.qty_produced,
                   r.qty_produced as recipe_batch_size
            FROM production_order_items poi
            JOIN recipes r ON poi.recipeid = r.id
            JOIN recipe_labor rl ON r.id = rl.recipe_id
            JOIN labor_operations lo ON rl.labor_id = lo.id
            LEFT JOIN production_sectors ps ON lo.sector_id = ps.id
            WHERE poi.order_id = $1 AND poi.empresa_id = $2
            ORDER BY poi.id, rl.sequence_order
        `, [id, empresaId]);
        
        // Calcular costos escalados por ítem de la orden
        const result = labor.rows.map((row: any) => {
            const currentQty = row.qty_produced !== null ? Number(row.qty_produced) : Number(row.qty_requested);
            const scaleFactor = currentQty / Number(row.recipe_batch_size || 1);
            const totalQuantity = Number(row.quantity) * scaleFactor;
            const totalCost = totalQuantity * Number(row.unit_cost || 0);
            
            return {
                ...row,
                scaled_quantity: totalQuantity,
                scaled_cost: totalCost
            };
        });

        res.json(result);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener mano de obra de la orden' });
    }
});

// Simular stock necesario para un conjunto de recetas (con detalle por línea)
router.post('/orders/simulate', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { items } = req.body;

    if (!items || !items.length) {
        return res.json({ insufficientItems: [], itemsStatus: [] });
    }

    try {
        const globalInsufficient = new Map<number, any>();
        const itemsStatus: any[] = [];
        const stockPool = new Map<number, number>(); // inputId -> currentAvailable

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const recipeId = item.recipeid;
            const qtyReq = Number(item.qty_requested);
            // IMPORTANTE: Para la simulación visual, usamos recursive: false 
            // porque queremos validar si tenemos el SE ya fabricado para poder armar el PT.
            const itemRequirements = await explodeMaterials(recipeId, qtyReq, empresaId, false);
            
            let itemHasShortage = false;
            const itemShortages: any[] = [];
            const components: any[] = [];

            for (const req of itemRequirements) {
                if (!stockPool.has(req.inputId)) {
                    stockPool.set(req.inputId, req.stock - (req.stock_reserved || 0));
                }

                const currentAvailable = stockPool.get(req.inputId)!;
                const compInfo = {
                    name: req.name,
                    sku: req.sku,
                    required: req.qty,
                    available: Math.max(0, currentAvailable),
                    isMissing: currentAvailable < req.qty && !req.allowNeg,
                    unit: req.unit,
                    type: req.type,
                    recipeId: req.recipeId,
                    inputId: req.inputId
                };
                components.push(compInfo);

                if (compInfo.isMissing) {
                    itemHasShortage = true;
                    itemShortages.push(compInfo);

                    // Track for global overview
                    const existing = globalInsufficient.get(req.inputId);
                    if (existing) {
                        existing.required += req.qty;
                    } else {
                        globalInsufficient.set(req.inputId, { 
                            name: req.name, 
                            available: Math.max(0, req.stock - (req.stock_reserved || 0)), 
                            required: req.qty,
                            unit: req.unit 
                        });
                    }
                }
                
                // Deduct from pool for the next item in line
                stockPool.set(req.inputId, currentAvailable - req.qty);
            }

            itemsStatus.push({
                index: i,
                hasShortage: itemHasShortage,
                shortages: itemShortages,
                components
            });
        }

        const insufficientItems = Array.from(globalInsufficient.values()).filter(x => x.required > x.available);

        res.json({ insufficientItems, itemsStatus });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// Crear orden con reserva automática de insumos (Soporte Multi-Receta y Jerárquico)
router.post('/orders', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id;
    let { recipeid, qty_requested, notes, auto_reserve = true, items, parent_order_id } = req.body;
    
    if (!items || !items.length) {
        if (!recipeid || !qty_requested) return res.status(400).json({ error: 'Faltan datos de la orden/receta' });
        items = [{ recipeid, qty_requested }];
    }

    try {
        await query('BEGIN');
        
        const sqlRecipes = `SELECT r.* FROM recipes r WHERE r.empresa_id = $1`;
        const recipesResult = await query(sqlRecipes, [empresaId]);
        const allRecipes = recipesResult.rows;

        const sqlRecipeItems = `
            SELECT ri.*, i.cost as input_cost, 
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0) as stockquantity, 
                   i.stock_reserved, i.name, i.allow_negative_stock, i.type as input_type, i.conversion_cost, i.unit
            FROM recipe_items ri
            LEFT JOIN inputs i ON ri.inputid = i.id
            WHERE ri.recipeid IN (SELECT id FROM recipes WHERE empresa_id = $1)
        `;
        const itemsResult = await query(sqlRecipeItems, [empresaId]);
        const allRecipeComponents = itemsResult.rows;

        // Fetch labor costs for all recipes to include in estimated cost
        const laborCostsRes = await query(`
            SELECT rl.recipe_id, SUM(lo.cost * rl.quantity) as labor_total
            FROM recipe_labor rl
            JOIN labor_operations lo ON rl.labor_id = lo.id
            WHERE rl.empresa_id = $1
            GROUP BY rl.recipe_id
        `, [empresaId]);
        const laborCostsPool = new Map<number, number>();
        laborCostsRes.rows.forEach(r => laborCostsPool.set(Number(r.recipe_id), Number(r.labor_total || 0)));

        const getRecipeCost = (recId: number, visited = new Set<number>()): number => {
            if (visited.has(recId)) return 0;
            visited.add(recId);
            const r_items = allRecipeComponents.filter(item => item.recipeid === recId);
            
            // Start with the labor cost of this recipe itself
            let totalCost = laborCostsPool.get(recId) || 0;
            
            for (const item of r_items) {
                if (item.inputid) {
                    const isSE = item.input_type === 'SE';
                    const conversionCost = Number(item.conversion_cost || 0);
                    const unitCost = Number(item.input_cost || 0) + (isSE ? conversionCost : 0);
                    totalCost += Number(item.quantity) * unitCost;
                } else if (item.child_recipeid) {
                    const subCost = getRecipeCost(item.child_recipeid, visited);
                    const subRecipe = allRecipes.find(r => r.id === item.child_recipeid);
                    const subBatch = Number(subRecipe?.qty_produced || 1);
                    totalCost += (Number(item.quantity) / subBatch) * subCost;
                }
            }
            visited.delete(recId);
            return totalCost;
        };

        const createSingleOrder = async (orderItems: any[], isNestedChild: boolean = false, parentId: number | null = null) => {
            const producedInputIds = orderItems.map((it: any) => {
                const r = allRecipes.find(rec => rec.id === it.recipeid);
                return r?.input_id;
            }).filter(Boolean) as number[];

            const batchOutput = new Map<number, number>();
            for (const it of orderItems) {
                const r = allRecipes.find(rec => rec.id === it.recipeid);
                if (r?.input_id) {
                    batchOutput.set(r.input_id, (batchOutput.get(r.input_id) || 0) + Number(it.qty_requested));
                }
            }

            const totalRequirements = new Map<number, any>();
            let globalCostEstimated = 0;
            const processedLines: any[] = [];

            for (const item of orderItems) {
                const recipeId = item.recipeid;
                const qtyReq = Number(item.qty_requested);
                const unitCost = getRecipeCost(recipeId);
                const rHeader = allRecipes.find(r => r.id === recipeId);
                const batchSize = Number(rHeader?.qty_produced || 1);
                const itemCostEstimated = (unitCost / batchSize) * qtyReq;
                globalCostEstimated += itemCostEstimated;

                // Si hay hijos en el lote general, evitamos recursion interna para esos items SE en el padre
                const shouldExplodeRecursive = !(items.some((i: any) => i.is_child));
                const itemRequirements = await explodeMaterials(recipeId, qtyReq, empresaId, shouldExplodeRecursive, producedInputIds);
                
                for (const req of itemRequirements) {
                    const existing = totalRequirements.get(req.inputId);
                    if (existing) {
                        existing.qty += req.qty;
                    } else {
                        totalRequirements.set(req.inputId, { ...req });
                    }
                }

                const laborResult = await query(`
                    SELECT rl.recipe_id, lo.id as labor_id, lo.name, lo.type, lo.provider_id, lo.cost, rl.quantity 
                    FROM recipe_labor rl
                    JOIN labor_operations lo ON rl.labor_id = lo.id
                    WHERE rl.recipe_id = $1
                `, [recipeId]);
                
                processedLines.push({ 
                    recipeid: recipeId, 
                    qty_requested: qtyReq, 
                    cost_estimated: itemCostEstimated,
                    labor_snapshot: laborResult.rows
                });
            }

            const insufficientItems: any[] = [];
            for (const req of totalRequirements.values()) {
                const producedInBatch = batchOutput.get(req.inputId) || 0;
                const netReq = Math.max(0, req.qty - producedInBatch);
                req.qty = netReq;
                if (netReq > 0) {
                    const available = req.stock - (req.stock_reserved || 0);
                    if (available < netReq && !req.allowNeg) {
                        insufficientItems.push({ inputId: req.inputId, sku: req.sku, name: req.name, required: netReq, available: Math.max(0, available), unit: req.unit || 'unid.' });
                    }
                }
            }

            let finalStatus = auto_reserve ? 'Reservada' : 'Planificada';
            if (insufficientItems.length > 0) finalStatus = 'Planificada';

            const orderResult = await query(
                `INSERT INTO production_orders (empresa_id, cost_estimated, notes, created_by, status, parent_order_id)
                 VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
                [empresaId, globalCostEstimated, notes, userId, finalStatus, parentId]
            );
            const newOrderId = orderResult.rows[0].id;

            for (const line of processedLines) {
                await query(
                    `INSERT INTO production_order_items (empresa_id, order_id, recipeid, qty_requested, cost_estimated, labor_snapshot)
                     VALUES ($1, $2, $3, $4, $5, $6)`,
                    [empresaId, newOrderId, line.recipeid, line.qty_requested, line.cost_estimated, JSON.stringify(line.labor_snapshot)]
                );
            }

            if (auto_reserve && insufficientItems.length === 0) {
                for (const req of totalRequirements.values()) {
                    if (req.qty > 0) {
                        await query('UPDATE inputs SET stock_reserved = COALESCE(stock_reserved, 0) + $1 WHERE id = $2', [req.qty, req.inputId]);
                        await query(
                            `INSERT INTO stock_reservations (empresa_id, input_id, order_type, order_id, quantity, status)
                             VALUES ($1, $2, 'production_order', $3, $4, 'active')`,
                            [empresaId, req.inputId, newOrderId, req.qty]
                        );
                    }
                }
            }

            return { id: newOrderId, insufficientItems };
        };

        const parentItems = items.filter((it: any) => !it.is_child);
        const childItems = items.filter((it: any) => it.is_child);

        if (parentItems.length === 0 && childItems.length > 0) {
            parentItems.push(...childItems.splice(0, childItems.length));
        }

        const mainOrderRes = await createSingleOrder(parentItems, false, parent_order_id || null);
        const subOrders = [];
        for (const child of childItems) {
            const childRes = await createSingleOrder([child], true, mainOrderRes.id);
            subOrders.push(childRes);
        }

        await query('COMMIT');
        
        const allInsufficient = [
            ...mainOrderRes.insufficientItems,
            ...subOrders.flatMap(so => so.insufficientItems)
        ];

        res.json({ 
            id: mainOrderRes.id, 
            success: true, 
            child_orders: subOrders.length,
            warning: allInsufficient.length > 0 ? 'Orden creada con faltantes de stock. Se guardó como Planificada.' : null,
            insufficientItems: allInsufficient.length > 0 ? allInsufficient : undefined 
        });

    } catch (err: any) {
        await query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al crear orden de producción' });
    }
});

// Auxiliar para Explosión de Materiales (incluye stock_reserved y costo de conversión)
// skipIds: Lista de inputIds que se están produciendo en el lote actual, para evitar recursion/doble-conteo
const explodeMaterials = async (recipeId: number, qtyProduced: number, empresaId: number, recursive: boolean = true, skipIds: number[] = [], currentOrderId?: number) => {
    const sqlRecipes = `SELECT r.* FROM recipes r WHERE r.empresa_id = $1`;
    const recipesResult = await query(sqlRecipes, [empresaId]);
    const allRecipes = recipesResult.rows;

    const sqlItems = `
        SELECT ri.*, i.sku, i.cost as input_cost, 
               COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0) as stockquantity, 
               i.stock_reserved, i.name, i.allow_negative_stock, i.unit, i.type as input_type, i.conversion_cost
        FROM recipe_items ri
        LEFT JOIN inputs i ON ri.inputid = i.id
        WHERE ri.recipeid IN (SELECT id FROM recipes WHERE empresa_id = $1)
    `;
    const itemsResult = await query(sqlItems, [empresaId]);
    const allRecipeComponents = itemsResult.rows;

    const resAllInputs = await query(`SELECT * FROM inputs WHERE empresa_id = $1`, [empresaId]);
    const allInputs = resAllInputs.rows;

    // Pool de stock local para esta explosión (Stock Real - Reservado)
    const stockPool = new Map<number, number>();
    for (const i of allInputs) {
        const stockRes = await query('SELECT COALESCE(SUM(quantity), 0) as total_stock FROM stock_by_warehouse WHERE input_id = $1 AND empresa_id = $2', [i.id, empresaId]);
        let available = Number(stockRes.rows[0].total_stock || 0) - Number(i.stock_reserved || 0);
        stockPool.set(i.id, available);
    }

    // Si recibimos un orderId, sumamos sus reservas actuales al pool disponible para esa orden
    if (currentOrderId) {
        const resCurr = await query(
            `SELECT input_id, quantity FROM stock_reservations 
             WHERE order_type = 'production_order' AND order_id = $1 AND status = 'active'`,
            [currentOrderId]
        );
        for (const r of resCurr.rows) {
            const current = stockPool.get(r.input_id) || 0;
            stockPool.set(r.input_id, current + Number(r.quantity));
        }
    }

    const requirements = new Map<number, { inputId: number, name: string, sku: string, qty: number, cost: number, stock: number, stock_reserved: number, allowNeg: boolean, unit: string, isSemielaborado: boolean, conversionCost: number, level: number, type: string, recipeId?: number | null }>();

    const traverse = (recId: number, qtyReq: number, level: number = 0) => {
        const recipe = allRecipes.find(r => r.id === recId);
        if (!recipe) return;
        const batchSize = Number(recipe.qty_produced || 1);
        const factor = qtyReq / batchSize;

        const items = allRecipeComponents.filter(item => item.recipeid === recId);
        for (const item of items) {
            const reqQty = Number(item.quantity) * factor;
            if (item.inputid) {
                const isSE = item.input_type === 'SE';
                const conversionCost = Number(item.conversion_cost || 0);
                const unitCost = Number(item.input_cost || 0) + (isSE ? conversionCost : 0);
                
                const existing = requirements.get(item.inputid);
                if (existing) {
                    existing.qty += reqQty;
                    if (level < existing.level) existing.level = level;
                } else {
                    requirements.set(item.inputid, {
                        inputId: item.inputid,
                        name: item.name,
                        sku: item.sku,
                        qty: reqQty,
                        cost: unitCost,
                        stock: Number(item.stockquantity || 0), // Already calculated from subquery in SQL
                        stock_reserved: Number(item.stock_reserved || 0),
                        allowNeg: !!item.allow_negative_stock,
                        unit: item.unit || 'unid.',
                        isSemielaborado: isSE,
                        conversionCost: conversionCost,
                        level: level,
                        type: item.input_type || 'MP',
                        recipeId: allRecipes.find(r => r.input_id === item.inputid)?.id || null
                    });
                }
            } else if (item.child_recipeid && recursive) {
                const currentChildRecipeId = Number(item.child_recipeid);
                const childRecipe = allRecipes.find(r => Number(r.id) === currentChildRecipeId);
                if (!childRecipe) continue;

                // Si ya se fabrica en este lote (skipIds), no bajamos más, solo agregamos el SE como requisito directo
                if (childRecipe.input_id && skipIds.includes(Number(childRecipe.input_id))) {
                    const seInputId = Number(childRecipe.input_id);
                    const seInput = allInputs.find(i => Number(i.id) === seInputId);
                    if (seInput) {
                        const existing = requirements.get(seInputId);
                        if (existing) {
                            existing.qty += reqQty;
                        } else {
                            requirements.set(seInputId, {
                                inputId: seInputId, name: seInput.name, sku: seInput.sku, qty: reqQty, 
                                cost: Number(seInput.cost || 0) + Number(seInput.conversion_cost || 0),
                                stock: Number(seInput.stockquantity || 0), stock_reserved: Number(seInput.stock_reserved || 0),
                                allowNeg: !!seInput.allow_negative_stock, unit: seInput.unit || 'unid.',
                                isSemielaborado: true, conversionCost: Number(seInput.conversion_cost || 0),
                                level: level, type: 'SE', recipeId: currentChildRecipeId
                            });
                        }
                    }
                } else {
                    // EXPLOSIÓN NETO: Verificar si tenemos stock del SE antes de explotar MP
                    const seInputId = childRecipe.input_id ? Number(childRecipe.input_id) : null;
                    const availableSE = seInputId ? (stockPool.get(seInputId) || 0) : 0;

                    if (availableSE >= reqQty) {
                        // Stock total suficiente: solo pedimos el SE y consumimos del pool
                        if (seInputId) {
                            stockPool.set(seInputId, availableSE - reqQty);
                            const seInput = allInputs.find(i => Number(i.id) === seInputId);
                            if (seInput) {
                                const existing = requirements.get(seInputId);
                                if (existing) {
                                    existing.qty += reqQty;
                                } else {
                                    requirements.set(seInputId, {
                                        inputId: seInputId, name: seInput.name, sku: seInput.sku, qty: reqQty,
                                        cost: Number(seInput.cost || 0) + Number(seInput.conversion_cost || 0),
                                        stock: Number(seInput.stockquantity || 0), stock_reserved: Number(seInput.stock_reserved || 0),
                                        allowNeg: !!seInput.allow_negative_stock, unit: seInput.unit || 'unid.',
                                        isSemielaborado: true, conversionCost: Number(seInput.conversion_cost || 0),
                                        level: level, type: 'SE', recipeId: currentChildRecipeId
                                    });
                                }
                            }
                        }
                    } else {
                        // No alcanza el stock del SE: consumimos lo que hay y explotamos la diferencia
                        if (availableSE > 0 && seInputId) {
                            stockPool.set(seInputId, 0);
                            const seInput = allInputs.find(i => Number(i.id) === seInputId);
                            if (seInput) {
                                const existing = requirements.get(seInputId);
                                if (existing) existing.qty += availableSE;
                                else {
                                    requirements.set(seInputId, {
                                        inputId: seInputId, name: seInput.name, sku: seInput.sku, qty: availableSE,
                                        cost: Number(seInput.cost || 0) + Number(seInput.conversion_cost || 0),
                                        stock: Number(seInput.stockquantity || 0), stock_reserved: Number(seInput.stock_reserved || 0),
                                        allowNeg: !!seInput.allow_negative_stock, unit: seInput.unit || 'unid.',
                                        isSemielaborado: true, conversionCost: Number(seInput.conversion_cost || 0),
                                        level: level, type: 'SE', recipeId: currentChildRecipeId
                                    });
                                }
                            }
                        }
                        const toExplode = reqQty - (availableSE > 0 ? availableSE : 0);
                        if (recursive) {
                            traverse(currentChildRecipeId, toExplode, level + 1);
                        } else {
                            if (seInputId) {
                                const seInput = allInputs.find(i => Number(i.id) === seInputId);
                                if (seInput) {
                                    const existing = requirements.get(seInputId);
                                    if (existing) existing.qty += toExplode;
                                    else {
                                        requirements.set(seInputId, {
                                            inputId: seInputId, name: seInput.name, sku: seInput.sku, qty: toExplode,
                                            cost: Number(seInput.cost || 0) + Number(seInput.conversion_cost || 0),
                                            stock: Number(seInput.stockquantity || 0), stock_reserved: Number(seInput.stock_reserved || 0),
                                            allowNeg: !!seInput.allow_negative_stock, unit: seInput.unit || 'unid.',
                                            isSemielaborado: true, conversionCost: Number(seInput.conversion_cost || 0),
                                            level: level, type: 'SE', recipeId: currentChildRecipeId
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
            } else if (item.child_recipeid && !recursive) {
                const currentChildRecipeId = Number(item.child_recipeid);
                const childRecipe = allRecipes.find(r => Number(r.id) === currentChildRecipeId);
                if (childRecipe && childRecipe.input_id) {
                    const seInputId = Number(childRecipe.input_id);
                    const seInput = allInputs.find(i => Number(i.id) === seInputId);
                    if (seInput) {
                        const existing = requirements.get(seInputId);
                        if (existing) {
                            existing.qty += reqQty;
                        } else {
                            requirements.set(seInputId, {
                                inputId: seInputId, name: seInput.name, sku: seInput.sku, qty: reqQty,
                                cost: Number(seInput.cost || 0) + Number(seInput.conversion_cost || 0),
                                stock: Number(seInput.stockquantity || 0), stock_reserved: Number(seInput.stock_reserved || 0),
                                allowNeg: !!seInput.allow_negative_stock, unit: seInput.unit || 'unid.',
                                isSemielaborado: true, conversionCost: Number(seInput.conversion_cost || 0),
                                level: level, type: 'SE', recipeId: currentChildRecipeId
                            });
                        }
                    }
                }
            }
        }
    };

    traverse(recipeId, qtyProduced);
    return Array.from(requirements.values()).sort((a, b) => a.level - b.level);
};

// Función auxiliar para reservar materiales (Soporte para reserva parcial / Best-Effort)
async function performOrderReservation(id: number, empresaId: number) {
    const orderData = await query('SELECT * FROM production_orders WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
    if (orderData.rows.length === 0) throw new Error('Orden no encontrada');
    const order = orderData.rows[0];

    // Obtener todos los requerimientos actuales de la orden basándose en sus items
    const orderItems = await query('SELECT * FROM production_order_items WHERE order_id = $1', [id]);
    const totalRequirements = new Map<number, any>();

    for (const item of orderItems.rows) {
        const parentHasChildren = (await query('SELECT id FROM production_orders WHERE parent_order_id = $1', [id])).rows.length > 0;
        // explodeMaterials con Number(id) excluye las reservas ya existentes de esta misma orden para el calculo de stockPool
        const requirements = await explodeMaterials(item.recipeid, item.qty_requested, empresaId, !parentHasChildren, [], Number(id));
        for (const req of requirements) {
            const existing = totalRequirements.get(req.inputId);
            if (existing) existing.qty += req.qty;
            else totalRequirements.set(req.inputId, { ...req });
        }
    }

    // Obtener lo que ya está reservado ('active') para esta orden, agrupado por insumo
    const alreadyRes = await query('SELECT input_id, SUM(quantity) as quantity FROM stock_reservations WHERE order_id = $1 AND status = \'active\' GROUP BY input_id', [id]);
    const resMap = new Map<number, number>();
    alreadyRes.rows.forEach(r => resMap.set(Number(r.input_id), Number(r.quantity)));

    let allFulfilled = true;
    const itemsReserved: any[] = [];
    const shortages: any[] = [];

    // Validar y aplicar reservas faltantes insumo por insumo
    for (const req of totalRequirements.values()) {
        const currentlyRes = resMap.get(req.inputId) || 0;
        const missing = Math.max(0, req.qty - currentlyRes);
        
        if (missing > 0) {
            const available = req.stock - (req.stock_reserved || 0);
            
            if (available <= 0 && !req.allowNeg) {
                allFulfilled = false;
                shortages.push({ inputId: req.inputId, sku: req.sku, name: req.name, missing: missing, available: 0, required: req.qty, unit: req.unit || 'unid.' });
                continue;
            }
            
            // Reservamos lo que falte o lo que haya disponible
            const toRes = req.allowNeg ? missing : Math.min(missing, available);
            if (toRes < missing) {
                allFulfilled = false;
                shortages.push({ inputId: req.inputId, sku: req.sku, name: req.name, missing: missing - toRes, available: available, required: req.qty, unit: req.unit || 'unid.' });
            }

            if (toRes > 0) {
                await query('UPDATE inputs SET stock_reserved = COALESCE(stock_reserved, 0) + $1 WHERE id = $2', [toRes, req.inputId]);
                await query(
                    `INSERT INTO stock_reservations (empresa_id, input_id, order_type, order_id, quantity, status)
                     VALUES ($1, $2, 'production_order', $3, $4, 'active')`,
                    [empresaId, req.inputId, id, toRes]
                );
                itemsReserved.push({ name: req.name, quantity: toRes });
            }
        }
    }

    // Si TODO el requerimiento está cubierto, pasamos a 'Reservada'
    if (allFulfilled) {
        await query(`UPDATE production_orders SET status = 'Reservada' WHERE id = $1 AND status = 'Planificada'`, [id]);
    }

    return {
        allFulfilled,
        itemsReserved,
        shortages
    };
}

// Reservar materiales manualmente (soporte para reserva parcial)
// GET sub-orders for a parent order
router.get('/orders/:id/sub-orders', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const sql = `
              SELECT po.*, 
                     (SELECT COUNT(*) FROM stock_reservations sr 
                      WHERE sr.order_type = 'production_order' AND sr.order_id = po.id AND sr.status = 'active') as reservation_count,
                     (SELECT COUNT(*) FROM production_orders child WHERE child.parent_order_id = po.id) as sub_orders_count,
                     (SELECT COUNT(*) FROM production_orders child WHERE child.parent_order_id = po.id AND child.status != 'Completada') as pending_sub_orders,
                     (SELECT json_agg(poi.*) FROM (
                       SELECT i.*, r.name as recipe_name, 
                               COALESCE(a.name, ri.name) as product_name,
                               COALESCE(v.barcode, ri.sku, '') as product_sku
                       FROM production_order_items i
                       JOIN recipes r ON i.recipeid = r.id
                       LEFT JOIN variants v ON r.variantid = v.id
                       LEFT JOIN articles a ON v.articleid = a.id
                       LEFT JOIN inputs ri ON r.input_id = ri.id
                       WHERE i.order_id = po.id
                   ) poi) as items
            FROM production_orders po
            WHERE po.empresa_id = $1 AND po.parent_order_id = $2
            ORDER BY po.createdat DESC
        `;
        const result = await query(sql, [empresaId, id]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener sub-órdenes' });
    }
});

// GET order consumptions (Materials and Labor)
router.get('/orders/:id/consumptions', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const orderItemsRes = await query(`
            SELECT poi.*, r.variantid, r.id as recipe_id, r.recipe_type, r.input_id
            FROM production_order_items poi
            JOIN recipes r ON poi.recipeid = r.id
            WHERE poi.order_id = $1 AND poi.empresa_id = $2
        `, [id, empresaId]);
        const orderItems = orderItemsRes.rows;

        const totalMaterials = new Map<number, any>();
        const totalLabor = new Map<string, any>();

        for (const item of orderItems) {
            const qtyProducedItem = Number(item.qty_produced || item.qty_requested);
            const parentHasChildren = (await query('SELECT id FROM production_orders WHERE parent_order_id = $1', [id])).rows.length > 0;
            
            const requirements = await explodeMaterials(item.recipe_id, qtyProducedItem, empresaId, !parentHasChildren, [], Number(id));
            
            for (const req of requirements) {
                const existing = totalMaterials.get(req.inputId);
                if (existing) {
                    existing.qty += req.qty;
                } else {
                    totalMaterials.set(req.inputId, { ...req });
                }
            }

            // Get labor
            const laborResult = await query(`
                SELECT lo.name, lo.type, lo.cost_type, lo.cost as unit_cost, rl.quantity as recipe_qty,
                       p.name as provider_name
                FROM recipe_labor rl
                JOIN labor_operations lo ON rl.labor_id = lo.id
                LEFT JOIN providers p ON lo.provider_id = p.id
                WHERE rl.recipe_id = $1
            `, [item.recipe_id]);

            const recipeRes = await query('SELECT qty_produced FROM recipes WHERE id = $1', [item.recipe_id]);
            const baseBatch = Number(recipeRes.rows[0]?.qty_produced || 1);
            const scaleFactor = qtyProducedItem / baseBatch;

            for (const labor of laborResult.rows) {
                const totalQty = Number(labor.recipe_qty) * scaleFactor;
                const totalCost = Number(labor.unit_cost) * totalQty;
                
                const key = `${labor.name}-${labor.type}`;
                const existing = totalLabor.get(key);
                if (existing) {
                    existing.total_qty += totalQty;
                    existing.total_cost += totalCost;
                } else {
                    totalLabor.set(key, {
                        name: labor.name,
                        type: labor.type,
                        unit_cost: labor.unit_cost,
                        cost_type: labor.cost_type,
                        provider_name: labor.provider_name,
                        total_qty: totalQty,
                        total_cost: totalCost
                    });
                }
            }
        }

        res.json({
            materials: Array.from(totalMaterials.values()),
            labor: Array.from(totalLabor.values())
        });
    } catch (err: any) {
        console.error('Error fetching consumptions:', err.message);
        res.status(500).json({ error: 'Error al obtener consumos de la orden' });
    }
});

router.put('/orders/:id/reserve', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;

    try {
        await query('BEGIN');
        const orderData = await query('SELECT status FROM production_orders WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
        if (!orderData.rows[0]) throw new Error('Orden no encontrada');
        if (orderData.rows[0].status !== 'Planificada') throw new Error('La orden debe estar en estado Planificada');
        
        const result = await performOrderReservation(Number(id), empresaId);
        
        await query('COMMIT');
        res.json({ 
            success: true, 
            allFulfilled: result.allFulfilled,
            reservedItems: result.itemsReserved,
            shortages: result.shortages
        });
    } catch (err: any) {
        await query('ROLLBACK');
        res.status(400).json({ error: err.message || 'Error al reservar' });
    }
});

// Iniciar Producción (Reservada -> En Proceso)
router.put('/orders/:id/start', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;

    try {
        await query('BEGIN');
        const orderData = await query('SELECT * FROM production_orders WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
        if (orderData.rows.length === 0) throw new Error('Orden no encontrada');
        const order = orderData.rows[0];

        if (order.status !== 'Reservada' && order.status !== 'Planificada') throw new Error('Estado inválido para iniciar');

        const updatedOrder = await query(
            `UPDATE production_orders SET status = 'En Proceso' WHERE id = $1 RETURNING *`,
            [id]
        );

        await query('COMMIT');
        res.json(updatedOrder.rows[0]);
    } catch (err: any) {
        await query('ROLLBACK');
        res.status(400).json({ error: err.message || 'Error al iniciar' });
    }
});


// Cerrar/Completar orden (Reservada/En Proceso -> Completada)
router.put('/orders/:id/complete', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { items: itemsProduced } = req.body; // Array de {recipeid, qty_produced}

    try {
        await query('BEGIN');

        // BLOQUEO POR DEPENDENCIAS (SE)
        const pendingSub = await query(
            'SELECT id FROM production_orders WHERE parent_order_id = $1 AND status != \'Completada\'',
            [id]
        );
        if (pendingSub.rows.length > 0) {
            throw new Error('No se puede completar: Existen sub-ordenes de componentes (SE) pendientes de completar.');
        }

        // Obtener ítems de la orden
        const orderItemsRes = await query(`
            SELECT poi.*, r.variantid, r.id as recipe_id, r.recipe_type, r.input_id, v.articleid
            FROM production_order_items poi
            JOIN recipes r ON poi.recipeid = r.id
            LEFT JOIN variants v ON r.variantid = v.id
            WHERE poi.order_id = $1 AND poi.empresa_id = $2
        `, [id, empresaId]);
        const orderItems = orderItemsRes.rows;

        // 1. Obtener reservas actuales para restarlas del global correctamente al final
        const currentResv = await query(
            `SELECT input_id, SUM(quantity) as total 
             FROM stock_reservations 
             WHERE order_type = 'production_order' AND order_id = $1 AND status = 'active'
             GROUP BY input_id`,
            [id]
        );
        const reservationMap = new Map<number, number>();
        currentResv.rows.forEach(r => reservationMap.set(Number(r.input_id), Number(r.total)));

        const totalRequirements = new Map<number, any>();
        let globalRealCost = 0;

        for (const item of orderItems) {
            const producedEntry = itemsProduced?.find((ip: any) => ip.recipeid === item.recipeid);
            const qtyProducedItem = producedEntry ? Number(producedEntry.qty_produced) : Number(item.qty_requested);
            
            const parentHasChildren = (await query('SELECT id FROM production_orders WHERE parent_order_id = $1', [id])).rows.length > 0;
            const requirements = await explodeMaterials(item.recipe_id, qtyProducedItem, empresaId, !parentHasChildren, [], Number(id));
            
            // Calculate Labor Cost for this order item
            let laborCostTotal = 0;
            try {
                const recipeRes = await query('SELECT qty_produced FROM recipes WHERE id = $1', [item.recipe_id]);
                const baseBatch = Number(recipeRes.rows[0]?.qty_produced || 1);
                const scaleFactor = qtyProducedItem / baseBatch;

                let total_labor = 0;
                let total_externo = 0;
                let providerId = null;

                if (item.labor_snapshot && Array.isArray(item.labor_snapshot)) {
                    for (const l of item.labor_snapshot) {
                        const cost = Number(l.cost) * Number(l.quantity);
                        total_labor += cost;
                        if (l.type === 'Externo') {
                            total_externo += cost;
                            if (l.provider_id) providerId = l.provider_id;
                        }
                    }
                } else {
                    // Fallback a costo actual si no hay snapshot
                    const laborResult = await query(`
                        SELECT SUM(lo.cost * rl.quantity) as total_labor, 
                               SUM(CASE WHEN lo.type = 'Externo' THEN lo.cost * rl.quantity ELSE 0 END) as total_externo,
                               MAX(CASE WHEN lo.type = 'Externo' THEN lo.provider_id ELSE NULL END) as provider_id
                        FROM recipe_labor rl
                        JOIN labor_operations lo ON rl.labor_id = lo.id
                        WHERE rl.recipe_id = $1
                    `, [item.recipe_id]);
                    total_labor = Number(laborResult.rows[0]?.total_labor || 0);
                    total_externo = Number(laborResult.rows[0]?.total_externo || 0);
                    providerId = laborResult.rows[0]?.provider_id;
                }

                laborCostTotal = total_labor * scaleFactor;
                const laborExterno = total_externo * scaleFactor;

                // Generar DEUDA en Cuentas Corrientes para el Tallerista (Labor Externa)
                if (laborExterno > 0 && providerId) {
                    await query(`
                        INSERT INTO cuentas_corrientes (
                            empresa_id, entidad_tipo, entidad_id, tipo, monto, concepto, production_order_id
                        ) VALUES ($1, 'PROVEEDOR', $2, 'CARGO', $3, $4, $5)
                    `, [
                        empresaId, providerId, laborExterno, 
                        `Mano de obra externa para OP #${id} (${qtyProducedItem} uds de Receta #${item.recipe_id})`, 
                        id
                    ]);
                }
            } catch (e: any) {
                console.error('Error calculating real labor cost for order item:', e.message);
            }

            for (const req of requirements) {
                const existing = totalRequirements.get(req.inputId);
                if (existing) {
                    existing.qty += req.qty;
                } else {
                    totalRequirements.set(req.inputId, { ...req });
                }
            }

            // Actualizar el item individual (Materiales + Mano de Obra)
            const itemRealMaterialCost = requirements.reduce((sum, r) => sum + (r.qty * r.cost), 0);
            const itemRealCost = itemRealMaterialCost + laborCostTotal;
            globalRealCost += itemRealCost;

            await query(
                `UPDATE production_order_items SET qty_produced = $1, cost_real = $2 WHERE id = $3`,
                [qtyProducedItem, itemRealCost, item.id]
            );

            // Actualizar stock de variantes si aplica (PT)
            // Actualizar stock y COSTO de variantes si aplica (PT)
            if (item.variantid) {
                const unitCost = itemRealCost / Math.max(1, qtyProducedItem);
                
    // Actualizar costo de variante
    await query('UPDATE variants SET production_cost = $1, last_real_cost = $1 WHERE id = $2', [unitCost, item.variantid]);
    // Mover Producto Terminado a WIP (Aprobacion Pendiente de Calidad)
    const wh2 = await query("SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'WIP' LIMIT 1", [empresaId]);
    await query("SELECT move_stock($1, $2, NULL, $3, NULL, $4, $5, 'Finalización OP (Pendiente QA)', $6) AS done", 
        [empresaId, item.variantid, qtyProducedItem, wh2.rows[0]?.id, (req as any).user?.id || 1, `OP-${id}`]);
    
                
                // Actualizar costo del artículo padre para referencia rápida (para VTA)
                if (item.articleid) {
                    await query(
                        'UPDATE articles SET production_cost = $1, last_real_cost = $1 WHERE id = $2',
                        [unitCost, item.articleid]
                    );
                }
            }

            // Actualizar stock y costo de semielaborados (SE) para valorizarlos
            // El costo ya incluye: materiales + costo de conversión (inputs.conversion_cost) + mano de obra
            if (item.recipe_type === 'SE' && item.input_id) {
                const unitCost = itemRealCost / Math.max(1, qtyProducedItem);
                
                // Obtener el costo de mano de obra de esta receta para guardarlo por separado
                let laborCost = 0;
                try {
                    const laborResult = await query(`
                        SELECT SUM(lo.cost * rl.quantity) as labor_cost
                        FROM recipe_labor rl
                        JOIN labor_operations lo ON rl.labor_id = lo.id
                        WHERE rl.recipe_id = $1
                    `, [item.recipe_id]);
                    laborCost = Number(laborResult.rows[0]?.labor_cost || 0) / Math.max(1, qtyProducedItem);
                } catch (e: any) {
                    if (e.code !== '42P01') {
                        console.error('Error getting labor cost:', e.message);
                    }
                }
                
                
    // Actualizar costo de insumo
    await query('UPDATE inputs SET cost = $1, labor_cost = $2 WHERE id = $3', [unitCost, laborCost, item.input_id]);
    // Mover Semielaborado a WIP (Aprobacion Pendiente de Calidad)
    const wh2 = await query("SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'WIP' LIMIT 1", [empresaId]);
    await query("SELECT move_stock($1, NULL, $2, $3, NULL, $4, $5, 'Finalización OP (Pendiente QA)', $6) AS done", 
        [empresaId, item.input_id, qtyProducedItem, wh2.rows[0]?.id, (req as any).user?.id || 1, `OP-${id}`]);
    
            }
        }

        // Validar stock agregado antes de consumir
        const insufficientItems: any[] = [];
        for (const req of totalRequirements.values()) {
            if (req.stock < req.qty && !req.allowNeg) {
                insufficientItems.push({ inputId: req.inputId, sku: req.sku, name: req.name, required: req.qty, available: req.stock, unit: req.unit });
            }
        }

        if (insufficientItems.length > 0) {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'Stock insuficiente para completar la producción', insufficientItems });
        }

        // Consumir insumos y liberar reservas
        for (const req of totalRequirements.values()) {
            const reservedForThis = reservationMap.get(req.inputId) || 0;
            
    // Solo liberamos reservas, el stock fisico se consume directamente de MP (Deposito 1)
    await query("UPDATE inputs SET stock_reserved = GREATEST(0, stock_reserved - $1) WHERE id = $2", [reservedForThis, req.inputId]);
    const wh1 = await query("SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'MP' LIMIT 1", [empresaId]);
    await query("SELECT move_stock($1, NULL, $2, $3, $4, NULL, $5, 'Consumo en Producción', $6) AS done", 
        [empresaId, req.inputId, req.qty, wh1.rows[0]?.id, (req as any).user?.id || 1, `OP-${id}`]);
    
        }
        
        // Marcar todas las reservas de esta orden como consumidas
        await query(
            `UPDATE stock_reservations SET status = 'consumed' 
             WHERE order_type = 'production_order' AND order_id = $1 AND status = 'active'`,
            [id]
        );

        const updatedOrder = await query(
            `UPDATE production_orders SET status = 'Completada', cost_real = $1, completedat = NOW() WHERE id = $2 RETURNING *`,
            [globalRealCost, id]
        );

        // Si es una sub-orden, intentar actualizar o auto-reservar el padre
        const parentIdRes = await query('SELECT parent_order_id FROM production_orders WHERE id=$1', [id]);
        const parentId = parentIdRes.rows[0]?.parent_order_id;
        
        if (parentId) {
            // Intentamos RE-RESERVAR el padre para que capture el nuevo stock del SE producido
            const parentData = await query('SELECT status FROM production_orders WHERE id=$1 AND empresa_id=$2', [parentId, empresaId]);
            if (parentData.rows[0]?.status === 'Planificada' || parentData.rows[0]?.status === 'Reservada') {
                try {
                    await performOrderReservation(Number(parentId), empresaId);
                } catch (e) {
                    console.log('Fulfillment automático parcial para el padre falló o incompleto:', e);
                }
            }
        }

        await query('COMMIT');
        res.json(updatedOrder.rows[0]);

    } catch (err: any) {
        console.error(err);
        await query('ROLLBACK');
        res.status(400).json({ error: err.message || 'Error al completar la orden' });
    }
});

// Cancelar orden y liberar reservas
router.put('/orders/:id/cancel', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('BEGIN');
        
        const orderData = await query(
            'SELECT * FROM production_orders WHERE id = $1 AND empresa_id = $2',
            [id, empresaId]
        );
        
        if (orderData.rows.length === 0) {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'Orden no encontrada' });
        }
        
        const order = orderData.rows[0];
        if (order.status === 'Completada' || order.status === 'Cancelada') {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'No se puede cancelar la orden en estado: ' + order.status });
        }

        // Obtener las reservas activas de esta orden
        const reservations = await query(
            `SELECT * FROM stock_reservations 
             WHERE order_type = 'production_order' AND order_id = $1 AND status = 'active'`,
            [id]
        );

        // Liberar reservas de inputs
        for (const res of reservations.rows) {
            if (res.input_id) {
                await query(
                    'UPDATE inputs SET stock_reserved = GREATEST(0, stock_reserved - $1) WHERE id = $2',
                    [res.quantity, res.input_id]
                );
            }
        }

        // Marcar reservas como canceladas
        await query(
            `UPDATE stock_reservations SET status = 'cancelled' 
             WHERE order_type = 'production_order' AND order_id = $1`,
            [id]
        );

        const result = await query(
            `UPDATE production_orders SET status = 'Cancelada' 
             WHERE id = $1 AND empresa_id = $2 RETURNING *`,
            [id, empresaId]
        );
        
        await query('COMMIT');
        res.json(result.rows[0]);
    } catch (err: any) {
        await query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: err.message || 'Error al cancelar orden' });
    }
});

/* ─────────────────────────────────────────────────────────────────────────────
    🏷️ ETIQUETAS (LABELS)
    ───────────────────────────────────────────────────────────────────────────── */

// Get items available for labeling from a production order
router.get('/orders/:id/labels', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const order = await query(`
            SELECT po.*, 
                (SELECT json_agg(items.*) FROM (
                    SELECT r.id as recipe_id, r.name as recipe_name, 
                        COALESCE(a.name, i.name) as product_name,
                        COALESCE(v.barcode, i.sku, a.sku, CAST(r.id AS TEXT)) as sku,
                        COALESCE(v.barcode, i.sku, a.sku, CAST(r.id AS TEXT)) as barcode,
                        v.id as variant_id,
                        a.id as article_id,
                        a.comportamiento,
                        c.name as color_name, c.code as color_code,
                        sz.code as size_code,
                        poi.qty_produced as quantity
                    FROM production_order_items poi
                    JOIN recipes r ON poi.recipeid = r.id
                    LEFT JOIN variants v ON r.variantid = v.id
                    LEFT JOIN articles a ON v.articleid = a.id
                    LEFT JOIN colors c ON v.colorid = c.id
                    LEFT JOIN sizes sz ON v.sizeid = sz.id
                    LEFT JOIN inputs i ON r.input_id = i.id
                    WHERE poi.order_id = po.id AND poi.qty_produced > 0
                ) items) as items
            FROM production_orders po
            WHERE po.id = $1 AND po.empresa_id = $2
        `, [id, empresaId]);

        if (order.rows.length === 0) {
            return res.status(404).json({ error: 'Orden no encontrada' });
        }

        res.json(order.rows[0]);
    } catch (err: any) {
        console.error('Error getting labels data:', err);
        res.status(500).json({ error: 'Error al obtener datos para etiquetas' });
    }
});

// Get items available for labeling from a remito
router.get('/remitos/:id/labels', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const remito = await query(`
            SELECT mr.*, pr.name as provider_name,
                (SELECT json_agg(items.*) FROM (
                    SELECT 
                        COALESCE(a.id, i.id) as article_id, 
                        v.id as variant_id, 
                        mri.input_id,
                        COALESCE(a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')', i.name, mri.description) as product_name,
                        COALESCE(v.barcode, a.sku, i.sku, '') as sku,
                        COALESCE(v.barcode, a.sku, i.sku, '') as barcode,
                        a.comportamiento,
                        c.name as color_name, c.code as color_code,
                        sz.code as size_code,
                        mri.quantity
                    FROM manualremitoitems mri
                    LEFT JOIN variants v ON mri.variantid = v.id
                    LEFT JOIN articles a ON v.articleid = a.id
                    LEFT JOIN colors c ON v.colorid = c.id
                    LEFT JOIN sizes sz ON v.sizeid = sz.id
                    LEFT JOIN inputs i ON mri.input_id = i.id
                    WHERE mri.remitoid = mr.id
                ) items) as items
            FROM manualremitos mr
            LEFT JOIN providers pr ON mr.providerid = pr.id
            WHERE mr.id = $1 AND mr.empresa_id = $2
        `, [id, empresaId]);

        if (remito.rows.length === 0) {
            return res.status(404).json({ error: 'Remito no encontrado' });
        }

        res.json(remito.rows[0]);
    } catch (err: any) {
        console.error('Error getting remito labels data:', err);
        res.status(500).json({ error: 'Error al obtener datos para etiquetas' });
    }
});

// Mark labels as printed
router.put('/orders/:id/labels-printed', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query(
            `UPDATE production_orders SET labels_printed = true WHERE id = $1 AND empresa_id = $2`,
            [id, empresaId]
        );
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ error: 'Error al actualizar estado de etiquetas' });
    }
});

router.put('/remitos/:id/labels-printed', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query(
            `UPDATE manualremitos SET labels_printed = true WHERE id = $1 AND empresa_id = $2`,
            [id, empresaId]
        );
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ error: 'Error al actualizar estado de etiquetas' });
    }
});

/* ─────────────────────────────────────────────────────────────────────────────
    🏷️ IMPRESIÓN DE ETIQUETAS DESDE INVENTARIO
    ───────────────────────────────────────────────────────────────────────────── */

// Get variants with stock for label printing
router.get('/inventory/labels/stock', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { q, warehouseId } = req.query;
    try {
        let whereClause = 'WHERE v.empresa_id = $1 AND COALESCE(v.stockquantity, 0) > 0';
        const params: any[] = [empresaId];

        if (q) {
            whereClause += ` AND (a.name ILIKE $${params.length + 1} OR v.barcode ILIKE $${params.length + 1} OR a.sku ILIKE $${params.length + 1})`;
            params.push(`%${q}%`);
        }

        const result = await query(`
            SELECT v.id as variant_id, v.barcode, v.colorid, v.sizeid, v.stockquantity,
                   a.id as article_id, a.name as article_name, a.sku as article_sku,
                   a.comportamiento,
                   c.name as color_name, c.code as color_code, c.hexValue as color_hex,
                   sz.code as size_code, sz.sortorder as size_sort,
                   COALESCE(v.stockquantity, 0) as stock_quantity
            FROM variants v
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            ${whereClause}
            ORDER BY a.name, c.name, sz.sortorder
            LIMIT 100
        `, params);

        res.json(result.rows);
    } catch (err: any) {
        console.error('Error getting stock for labels:', err);
        res.status(500).json({ error: 'Error al obtener stock para etiquetas' });
    }
});

// Print labels with unique serial numbers
router.post('/inventory/labels/print', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id;
    const { items, template = 'producto' } = req.body;

    if (!items || items.length === 0) {
        return res.status(400).json({ error: 'No hay items para imprimir' });
    }

    try {
        // Get next serial number
        const serialRes = await query(
            `SELECT COALESCE(MAX(CAST(SUBSTRING(serial_number FROM LENGTH('E${empresaId}A')+1) AS INTEGER)), 0) + 1 as next_serial 
             FROM label_print_history 
             WHERE empresa_id = $1 AND serial_number LIKE $2`,
            [empresaId, `E${empresaId}A%`]
        );
        let nextSerial = serialRes.rows[0]?.next_serial || 1;

        // Build bulk insert values
        const values: string[] = [];
        const params: any[] = [];
        let paramIndex = 1;

        for (const item of items) {
            const { variant_id, input_id, article_id, product_name, sku, quantity = 1 } = item;
            
            for (let i = 0; i < quantity; i++) {
                const serialNumber = `E${empresaId}A${nextSerial}`;
                nextSerial++;
                
                values.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3}, $${paramIndex+4}, $${paramIndex+5}, $${paramIndex+6}, $${paramIndex+7}, $${paramIndex+8}, $${paramIndex+9}, $${paramIndex+10})`);
                params.push(empresaId, 'inventory', null, article_id || null, variant_id || null, input_id || null, serialNumber, sku || null, product_name || null, 1, userId);
                paramIndex += 11;
            }
        }

        // Bulk insert all labels
        const result = await query(`
            INSERT INTO label_print_history 
            (empresa_id, source_type, source_id, article_id, variant_id, input_id, serial_number, sku, product_name, quantity, printed_by)
            VALUES ${values.join(', ')}
            RETURNING *
        `, params);

        // Create serial_items for each printed label
        try {
            for (const label of result.rows) {
                await query(`
                    INSERT INTO serial_items (empresa_id, serial_number, variant_id, input_id, status, notes, created_at)
                    VALUES ($1, $2, $3, $4, 'in_stock', 'Creado desde impresión de etiqueta', CURRENT_TIMESTAMP)
                    ON CONFLICT (empresa_id, serial_number) DO UPDATE SET
                        variant_id = COALESCE(serial_items.variant_id, EXCLUDED.variant_id),
                        input_id = COALESCE(serial_items.input_id, EXCLUDED.input_id)
                `, [empresaId, label.serial_number, label.variant_id, label.input_id]);
            }
        } catch (e: any) {
            console.error('Error creating serial_items for labels:', e.message);
        }

        res.json({ 
            success: true, 
            labels: result.rows,
            total: result.rows.length
        });
    } catch (err: any) {
        console.error('[/inventory/labels/print] Error:', err);
        res.status(500).json({ error: 'Error al imprimir etiquetas', detail: err.message, code: err.code });
    }
});

// Print labels for production orders or remitos with unique serial numbers
router.post('/labels/print', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id;
    const { source, sourceId, items, template = 'producto' } = req.body;

    if (!items || items.length === 0) {
        return res.status(400).json({ error: 'No hay items para imprimir' });
    }

    try {
        const sourceType = source === 'production_order' ? 'production_order' : 'remito';

        // Get next serial number
        const serialRes = await query(
            `SELECT COALESCE(MAX(CAST(SUBSTRING(serial_number FROM LENGTH('E${empresaId}A')+1) AS INTEGER)), 0) + 1 as next_serial 
             FROM label_print_history 
             WHERE empresa_id = $1 AND serial_number LIKE $2`,
            [empresaId, `E${empresaId}A%`]
        );
        let nextSerial = serialRes.rows[0]?.next_serial || 1;

        // Build bulk insert values
        const values: string[] = [];
        const params: any[] = [];
        let paramIndex = 1;

        for (const item of items) {
            const { product_name, sku, quantity = 1, article_id, variant_id, input_id } = item;

            for (let i = 0; i < quantity; i++) {
                const serialNumber = `E${empresaId}A${nextSerial}`;
                nextSerial++;
                
                values.push(`($${paramIndex}, $${paramIndex+1}, $${paramIndex+2}, $${paramIndex+3}, $${paramIndex+4}, $${paramIndex+5}, $${paramIndex+6}, $${paramIndex+7}, $${paramIndex+8}, $${paramIndex+9}, $${paramIndex+10})`);
                params.push(empresaId, sourceType, sourceId, article_id || null, variant_id || null, input_id || null, serialNumber, sku || null, product_name || null, 1, userId);
                paramIndex += 11;
            }
        }

        // Bulk insert all labels
        const result = await query(`
            INSERT INTO label_print_history 
            (empresa_id, source_type, source_id, article_id, variant_id, input_id, serial_number, sku, product_name, quantity, printed_by)
            VALUES ${values.join(', ')}
            RETURNING *
        `, params);

        // Look up warehouse_id for remitos
        let remitoWarehouseId: number | null = null;
        if (sourceType === 'remito') {
            const whRes = await query(
                `SELECT ri.warehouse_id FROM manualremitoitems ri 
                 WHERE ri.remitoid = $1 AND ri.warehouse_id IS NOT NULL LIMIT 1`,
                [sourceId]
            );
            if (whRes.rows.length > 0) {
                remitoWarehouseId = whRes.rows[0].warehouse_id;
            }
        }

        // Create serial_items for each printed label
        try {
            for (const label of result.rows) {
                await query(`
                    INSERT INTO serial_items (empresa_id, serial_number, variant_id, input_id, production_order_id, remito_id, warehouse_id, status, notes, created_at)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, 'in_stock', 'Creado desde ' || $8, CURRENT_TIMESTAMP)
                    ON CONFLICT (empresa_id, serial_number) DO UPDATE SET
                        variant_id = COALESCE(serial_items.variant_id, EXCLUDED.variant_id),
                        input_id = COALESCE(serial_items.input_id, EXCLUDED.input_id),
                        production_order_id = COALESCE(serial_items.production_order_id, EXCLUDED.production_order_id),
                        remito_id = COALESCE(serial_items.remito_id, EXCLUDED.remito_id),
                        warehouse_id = COALESCE(serial_items.warehouse_id, EXCLUDED.warehouse_id)
                `, [
                    empresaId, label.serial_number, label.variant_id, label.input_id,
                    sourceType === 'production_order' ? sourceId : null,
                    sourceType === 'remito' ? sourceId : null,
                    remitoWarehouseId,
                    sourceType
                ]);
            }
        } catch (e: any) {
            console.error('Error creating serial_items for labels:', e.message);
        }

        // Mark labels as printed in the source
        if (source === 'production_order') {
            await query(`UPDATE production_orders SET labels_printed = true WHERE id = $1 AND empresa_id = $2`, [sourceId, empresaId]);
        } else if (source === 'remito') {
            await query(`UPDATE manualremitos SET labels_printed = true WHERE id = $1 AND empresa_id = $2`, [sourceId, empresaId]);
        }

        res.json({ 
            success: true, 
            labels: result.rows,
            total: result.rows.length
        });
    } catch (err: any) {
        console.error('Error printing labels:', err);
        res.status(500).json({ error: 'Error al imprimir etiquetas' });
    }
});

// Get label print history
router.get('/inventory/labels/history', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    try {
        const countRes = await query(
            `SELECT COUNT(*) FROM label_print_history WHERE empresa_id = $1`,
            [empresaId]
        );
        const total = parseInt(countRes.rows[0].count);

        const result = await query(`
            SELECT lph.id, lph.serial_number, lph.quantity, lph.printed_at,
                   COALESCE(lph.product_name, a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')', i.name, 'Sin Descripción') as product_name,
                   COALESCE(lph.sku, v.barcode, a.sku, i.sku, '') as sku,
                   u.realname as printed_by_name
            FROM label_print_history lph
            LEFT JOIN users u ON lph.printed_by = u.id
            LEFT JOIN articles a ON lph.article_id = a.id
            LEFT JOIN variants v ON lph.variant_id = v.id
            LEFT JOIN colors c ON v.colorid = c.id 
            LEFT JOIN sizes sz ON v.sizeid = sz.id 
            LEFT JOIN inputs i ON (lph.source_type = 'remito' AND lph.article_id IS NULL AND i.id = (SELECT input_id FROM manualremitoitems mri WHERE mri.remitoid = lph.source_id LIMIT 1))
            WHERE lph.empresa_id = $1
            ORDER BY lph.printed_at DESC
            LIMIT $2 OFFSET $3
        `, [empresaId, Number(limit), offset]);

        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (err: any) {
        console.error('Error getting label history:', err);
        res.status(500).json({ error: 'Error al obtener historial de etiquetas' });
    }
});

// Get warehouses for label printing
router.get('/inventory/labels/warehouses', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT id, name, type FROM warehouses 
            WHERE empresa_id = $1
            ORDER BY name
        `, [empresaId]);
        res.json(result.rows);
    } catch (err: any) {
        console.error('[/inventory/labels/warehouses] Error:', err);
        res.status(500).json({ error: 'Error al obtener depósitos', detail: err.message });
    }
});

// Lookup stock by serial number (public endpoint)
router.get('/labels/lookup', async (req: Request, res: Response) => {
    const { serial } = req.query;
    
    if (!serial) {
        return res.status(400).json({ error: 'Número de serie requerido' });
    }

    try {
        // First find the label by serial number
        const labelRes = await query(`
            SELECT lph.*, a.name as article_name, a.sku, v.barcode, c.name as color_name, sz.code as size_code
            FROM label_print_history lph
            LEFT JOIN articles a ON lph.article_id = a.id
            LEFT JOIN variants v ON lph.variant_id = v.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            WHERE lph.serial_number = $1
            LIMIT 1
        `, [serial]);

        if (labelRes.rows.length === 0) {
            return res.status(404).json({ error: 'Etiqueta no encontrada' });
        }

        const label = labelRes.rows[0];
        
        // Get current stock if we have a variant_id
        let currentStock = null;
        let warehouseName = null;
        
        if (label.variant_id) {
            const stockRes = await query(`
                SELECT COALESCE(SUM(quantity), 0) as total_stock
                FROM stock_by_warehouse
                WHERE variant_id = $1
            `, [label.variant_id]);
            
            currentStock = parseInt(stockRes.rows[0]?.total_stock) || 0;
            
            // Get warehouse with most stock
            const warehouseRes = await query(`
                SELECT w.name, SUM(s.quantity) as qty
                FROM stock_by_warehouse s
                JOIN warehouses w ON s.warehouse_id = w.id
                WHERE s.variant_id = $1 AND s.quantity > 0
                GROUP BY w.id, w.name
                ORDER BY qty DESC
                LIMIT 1
            `, [label.variant_id]);
            
            warehouseName = warehouseRes.rows[0]?.name || null;
        }

        res.json({
            serial_number: label.serial_number,
            sku: label.sku,
            barcode: label.barcode,
            product_name: label.product_name,
            article_id: label.article_id,
            variant_id: label.variant_id,
            color_name: label.color_name,
            size_code: label.size_code,
            current_stock: currentStock,
            warehouse_name: warehouseName,
            source_type: label.source_type,
            source_id: label.source_id,
            printed_at: label.printed_at
        });
    } catch (err: any) {
        console.error('Error looking up serial:', err);
        res.status(500).json({ error: 'Error al buscar etiqueta' });
    }
});

// Full serial traceability lookup
router.get('/trace/:serial', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { serial } = req.params;

    if (!serial) {
        return res.status(400).json({ error: 'Número de serie requerido' });
    }

    try {
        // Get serial item current status
        const itemRes = await query(`
            SELECT si.*, a.name as article_name, a.sku as article_sku,
                   c.name as color_name, sz.code as size_code,
                   v.barcode, i.name as input_name, i.sku as input_sku,
                   w.name as warehouse_name, wl.code as location_code
            FROM serial_items si
            LEFT JOIN variants v ON si.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN inputs i ON si.input_id = i.id
            LEFT JOIN warehouses w ON si.warehouse_id = w.id
            LEFT JOIN warehouse_locations wl ON si.location_id = wl.id
            WHERE si.serial_number = $1 AND si.empresa_id = $2
        `, [serial, empresaId]);

        if (itemRes.rows.length === 0) {
            return res.status(404).json({ error: 'Serial no encontrado en trazabilidad' });
        }

        const item = itemRes.rows[0];

        // Get movement history
        const movementsRes = await query(`
            SELECT sm.*, 
                   c.name as customer_name, 
                   po.id as production_order_id,
                   mr.internal_number as remito_code,
                   s.id as sale_number,
                   so.id as sale_order_number
            FROM serial_movements sm
            LEFT JOIN customers c ON (sm.reference_type = 'sale' AND sm.reference_id = c.id)
            LEFT JOIN production_orders po ON (sm.reference_type = 'production_order' AND sm.reference_id = po.id)
            LEFT JOIN manualremitos mr ON (sm.reference_type = 'remito' AND sm.reference_id = mr.id)
            LEFT JOIN sales s ON (sm.reference_type = 'sale' AND sm.reference_id = s.id)
            LEFT JOIN sale_orders so ON (sm.reference_type = 'sale_order' AND sm.reference_id = so.id)
            WHERE sm.serial_number = $1 AND sm.empresa_id = $2
            ORDER BY sm.created_at DESC
        `, [serial, empresaId]);

        // Get label print info
        const labelRes = await query(`
            SELECT * FROM label_print_history
            WHERE serial_number = $1 AND empresa_id = $2
            LIMIT 1
        `, [serial, empresaId]);

        res.json({
            item: {
                    id: item.id,
                serial_number: item.serial_number,
                variant_id: item.variant_id,
                article_name: item.article_name,
                article_sku: item.article_sku,
                sku: item.article_sku || item.input_sku,
                product_name: item.article_name || item.input_name || 'Producto',
                color_name: item.color_name,
                size_code: item.size_code,
                barcode: item.barcode,
                input_name: item.input_name,
                input_sku: item.input_sku,
                status: item.status,
                warehouse_name: item.warehouse_name,
                location_code: item.location_code,
                production_order_id: item.production_order_id,
                remito_id: item.remito_id,
                sale_id: item.sale_id,
                customer_id: item.customer_id,
                notes: item.notes,
                created_at: item.created_at,
                updated_at: item.updated_at
            },
            label: labelRes.rows[0] || null,
            movements: movementsRes.rows
        });
    } catch (err: any) {
        console.error('Error in trace lookup:', err);
        res.status(500).json({ error: 'Error al obtener trazabilidad', detail: err.message });
    }
});

// List serials with pagination
router.get('/serials', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(req.query.limit as string) || 25));
    const offset = (page - 1) * limit;
    const search = (req.query.search as string) || '';
    const status = (req.query.status as string) || '';

    try {
        const where = ['si.empresa_id = $1'];
        const params: any[] = [empresaId];
        let paramIdx = 2;

        if (search) {
            where.push(`(si.serial_number ILIKE $${paramIdx} OR COALESCE(a.name, '') ILIKE $${paramIdx} OR COALESCE(i.name, '') ILIKE $${paramIdx} OR COALESCE(a.sku, '') ILIKE $${paramIdx} OR COALESCE(i.sku, '') ILIKE $${paramIdx})`);
            params.push(`%${search}%`);
            paramIdx++;
        }

        if (status) {
            where.push(`si.status = $${paramIdx}`);
            params.push(status);
            paramIdx++;
        }

        const whereClause = where.join(' AND ');

        const countRes = await query(`
            SELECT COUNT(*) FROM serial_items si
            LEFT JOIN variants v ON si.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN inputs i ON si.input_id = i.id
            WHERE ${whereClause}
        `, params);

        const total = parseInt(countRes.rows[0].count);

        const result = await query(`
            SELECT si.id, si.serial_number, si.variant_id, si.status,
                   si.warehouse_id, si.location_id, si.sale_id, si.sale_order_id,
                   si.remito_id, si.production_order_id, si.customer_id, si.notes,
                   si.created_at, si.updated_at,
                   COALESCE(a.name, i.name) as product_name,
                   COALESCE(a.sku, i.sku) as sku,
                   COALESCE(v.barcode, '') as barcode,
                   c.name as color_name, sz.code as size_code,
                   w.name as warehouse_name, wl.code as location_code,
                   cust.name as customer_name
            FROM serial_items si
            LEFT JOIN variants v ON si.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN inputs i ON si.input_id = i.id
            LEFT JOIN warehouses w ON si.warehouse_id = w.id
            LEFT JOIN warehouse_locations wl ON si.location_id = wl.id
            LEFT JOIN customers cust ON si.customer_id = cust.id
            WHERE ${whereClause}
            ORDER BY si.created_at DESC
            LIMIT $${paramIdx} OFFSET $${paramIdx + 1}
        `, [...params, limit, offset]);

        res.json({
            items: result.rows,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err: any) {
        console.error('[GET /serials] Error:', err);
        res.status(500).json({ error: 'Error al listar seriales', detail: err.message });
    }
});

// Get current empresa info for labels
router.get('/empresa-info', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT id, name, razon_social, logo_url 
            FROM empresas 
            WHERE id = $1
        `, [empresaId]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Empresa no encontrada' });
        }
        
        res.json(result.rows[0]);
    } catch (err: any) {
        console.error('Error getting empresa info:', err);
        res.status(500).json({ error: 'Error al obtener info de empresa' });
    }
});


// APROBAR CALIDAD (WIP -> PT/MP)
router.put('/orders/:id/approve', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { rejectedItems } = req.body || {}; // Array of { recipeid, qty_rejected }

    try {
        await query('BEGIN');
        const op = await query('SELECT status, quality_approved FROM production_orders WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (!op.rows[0] || op.rows[0].status !== 'Completada') throw new Error('La orden debe estar Completada para ser aprobada.');
        if (op.rows[0].quality_approved) throw new Error('Esta orden ya fue aprobada.');

        const orderItems = await query('SELECT poi.*, r.variantid, r.input_id FROM production_order_items poi JOIN recipes r ON poi.recipeid = r.id WHERE poi.order_id = $1', [id]);
        const wh2 = await query("SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'WIP' LIMIT 1", [empresaId]);
        const wh1 = await query("SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'MP' LIMIT 1", [empresaId]);
        const wh3 = await query("SELECT id FROM warehouses WHERE empresa_id = $1 AND type = 'PT' LIMIT 1", [empresaId]);

        for (const item of orderItems.rows) {
            const qty = item.qty_produced || item.qty_requested;
            const rejectedObj = (rejectedItems || []).find((r: any) => r.recipeid === item.recipeid);
            const qty_rejected = rejectedObj ? Number(rejectedObj.qty_rejected) : 0;
            const qty_approved = Math.max(0, qty - qty_rejected);

            if (qty_rejected > 0) {
                await query('UPDATE production_order_items SET qty_rejected = $1 WHERE id = $2', [qty_rejected, item.id]);
                
                // Mover rechazos de WIP a la basura (Merma/Scrap) - destino NULL
                if (item.variantid) {
                    await query("SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Rechazo QA (Merma)', $6) AS done", 
                        [empresaId, item.variantid, qty_rejected, wh2.rows[0]?.id, (req as any).user?.id || 1, `QA-OP-${id}`]);
                } else if (item.input_id) {
                    await query("SELECT move_stock($1, NULL, $2, $3, $4, NULL, $5, 'Rechazo QA (Merma)', $6) AS done", 
                        [empresaId, item.input_id, qty_rejected, wh2.rows[0]?.id, (req as any).user?.id || 1, `QA-OP-${id}`]);
                }
            }

            if (qty_approved > 0) {
                if (item.variantid) {
                    // Mover aprobados de WIP a PT
                    await query("SELECT move_stock($1, $2, NULL, $3, $4, $5, $6, 'Aprobación de Calidad', $7) AS done", 
                        [empresaId, item.variantid, qty_approved, wh2.rows[0]?.id, wh3.rows[0]?.id, (req as any).user?.id || 1, `QA-OP-${id}`]);
                } else if (item.input_id) {
                    // Mover aprobados de WIP a MP
                    await query("SELECT move_stock($1, NULL, $2, $3, $4, $5, $6, 'Aprobación de Calidad', $7) AS done", 
                        [empresaId, item.input_id, qty_approved, wh2.rows[0]?.id, wh1.rows[0]?.id, (req as any).user?.id || 1, `QA-OP-${id}`]);
                }
            }
        }

        await query('UPDATE production_orders SET quality_approved = true WHERE id = $1', [id]);
        await query('COMMIT');
        res.json({ success: true, message: 'Calidad aprobada. Lote transferido a almacén de destino.' });
    } catch (e: any) {
        await query('ROLLBACK');
        res.status(400).json({ error: e.message });
    }
});

export default router;
