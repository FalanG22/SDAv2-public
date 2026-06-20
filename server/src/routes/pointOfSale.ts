import { Router, Request, Response } from 'express';
import pool, { query } from '../db';

const router = Router();

// Ensure DB columns exist
pool.query(`
    ALTER TABLE pointsofsale ADD COLUMN IF NOT EXISTS allow_all_warehouses BOOLEAN DEFAULT false;
    ALTER TABLE pointsofsale ADD COLUMN IF NOT EXISTS allowed_warehouses INT[];
`).catch(console.error);

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT * FROM PointsOfSale WHERE empresa_id = $1 ORDER BY Number', [empresaId]);
        res.json(result.rows);
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch points of sale' });
    }
});

router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { number, name, address, type, isActive, allow_all_warehouses, allowed_warehouses } = req.body;
    try {
        const result = await query(
            'INSERT INTO PointsOfSale (empresa_id, Number, Name, Address, Type, IsActive, allow_all_warehouses, allowed_warehouses) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
            [empresaId, number, name, address, type || 'Electronic', isActive !== undefined ? isActive : true, allow_all_warehouses || false, allowed_warehouses || []]
        );
        res.status(201).json(result.rows[0]);
    } catch (e: any) {
        if (e.code === '23505') res.status(400).json({ error: 'El número de punto de venta ya existe' });
        else res.status(500).json({ error: 'Failed to create POS' });
    }
});

router.put('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { number, name, address, type, isActive, allow_all_warehouses, allowed_warehouses } = req.body;
    try {
        const result = await query(
            'UPDATE PointsOfSale SET Number = $1, Name = $2, Address = $3, Type = $4, IsActive = $5, allow_all_warehouses = $8, allowed_warehouses = $9 WHERE ID = $6 AND empresa_id = $7 RETURNING *',
            [number, name, address, type, isActive, id, empresaId, allow_all_warehouses || false, allowed_warehouses || []]
        );
        res.json(result.rows[0]);
    } catch (e) {
        res.status(500).json({ error: 'Failed to update POS' });
    }
});

router.delete('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM PointsOfSale WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'POS deleted' });
    } catch (e) {
        res.status(500).json({ error: 'Failed to delete POS' });
    }
});

export default router;
