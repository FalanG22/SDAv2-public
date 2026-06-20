import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
   ðŸ§ª INSUMOS (INPUTS)
   â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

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
             (i.stockquantity - COALESCE(i.stock_reserved, 0)) as stock_available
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

// Crear insumo
router.post('/inputs', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, unit, stockquantity, minstock, cost, notes, allow_negative_stock, type, sku, warehouse_id, conversion_cost, provider_id } = req.body;
    try {
        const result = await query(
            `INSERT INTO inputs (empresa_id, name, unit, stockquantity, minstock, cost, notes, allow_negative_stock, type, sku, warehouse_id, conversion_cost, provider_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
            [empresaId, name, unit, stockquantity || 0, minstock || 0, cost || 0, notes, allow_negative_stock || false, type || 'MP', sku || null, warehouse_id || null, conversion_cost || 0, provider_id || null]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al crear insumo' });
    }
});

// Editar insumo
router.put('/inputs/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, unit, stockquantity, minstock, cost, notes, allow_negative_stock, type, sku, warehouse_id, conversion_cost, provider_id } = req.body;
    try {
        const result = await query(
            `UPDATE inputs SET name=$3, unit=$4, stockquantity=$5, minstock=$6, cost=$7, notes=$8, allow_negative_stock=$9, type=$10, sku=$11, warehouse_id=$12, conversion_cost=$13, provider_id=$14
             WHERE id=$1 AND empresa_id=$2 RETURNING *`,
            [id, empresaId, name, unit, stockquantity, minstock, cost, notes, allow_negative_stock, type, sku || null, warehouse_id || null, conversion_cost || 0, provider_id || null]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al actualizar insumo' });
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
        res.status(500).json({ error: 'Error al eliminar insumo. Verifique que no estÃ© en una receta.' });
    }
});

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ðŸ­ SECTORES DE PRODUCCIÃ“N
    â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

router.get('/sectors', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { q, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    try {
        let whereClause = 'WHERE empresa_id = $1';
        const params: any[] = [empresaId];

        if (q) {
            whereClause += ` AND (name ILIKE $${params.length + 1} OR code ILIKE $${params.length + 1})`;
            params.push(`%${q}%`);
        }

        const countRes = await query(`SELECT COUNT(*) FROM production_sectors ${whereClause}`, params);
        const total = parseInt(countRes.rows[0].count);

        const result = await query(
            `SELECT * FROM production_sectors ${whereClause} ORDER BY name ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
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
    const { name, code, description, active } = req.body;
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
        } catch (e) { /* tabla ya existe o se creÃ³ */ }

        const result = await query(
            `INSERT INTO production_sectors (empresa_id, name, code, description, active)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [empresaId, name, code || null, description || null, active !== false]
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
    const { name, code, description, active } = req.body;
    try {
        try {
            await query(`
                CREATE TABLE IF NOT EXISTS production_sectors (
                    id SERIAL PRIMARY KEY,
                    empresa_id INT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
                    name VARCHAR(100) NOT NULL,
                    code VARCHAR(20),
                    description TEXT,
