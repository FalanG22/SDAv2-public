import { Router, Request, Response } from 'express';
import { query } from '../db';
import { checkPermission } from '../middleware/permissionMiddleware';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { page = 1, limit = 20, q = '' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const searchQuery = `%${(q as string).trim()}%`;

    try {
        // COUNT TOTAL
        const countResult = await query(
            'SELECT COUNT(*) FROM Salespersons WHERE empresa_id = $1 AND Name ILIKE $2',
            [empresaId, searchQuery]
        );
        const total = parseInt(countResult.rows[0].count);

        // FETCH DATA
        const result = await query(`
            SELECT s.*, ps.Name as ptovta_name, ps.Number as ptovta_number 
            FROM Salespersons s
            LEFT JOIN PointsOfSale ps ON s.DefaultPtoVtaID = ps.ID
            WHERE s.empresa_id = $1 AND s.Name ILIKE $2
            ORDER BY s.Name
            LIMIT $3 OFFSET $4
        `, [empresaId, searchQuery, limit, offset]);

        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch salespersons' });
    }
});

router.post('/', checkPermission('users'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, commissionRate, defaultPtoVtaId, isActive } = req.body;
    try {
        const result = await query(
            'INSERT INTO Salespersons (empresa_id, Name, CommissionRate, DefaultPtoVtaID, IsActive) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [empresaId, name, commissionRate || 0, defaultPtoVtaId || null, isActive !== undefined ? isActive : true]
        );
        res.status(201).json(result.rows[0]);
    } catch (e) {
        res.status(500).json({ error: 'Failed to create salesperson' });
    }
});

router.put('/:id', checkPermission('users'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, commissionRate, defaultPtoVtaId, isActive } = req.body;
    try {
        const result = await query(
            'UPDATE Salespersons SET Name = $1, CommissionRate = $2, DefaultPtoVtaID = $3, IsActive = $4 WHERE ID = $5 AND empresa_id = $6 RETURNING *',
            [name, commissionRate, defaultPtoVtaId, isActive, id, empresaId]
        );
        res.json(result.rows[0]);
    } catch (e) {
        res.status(500).json({ error: 'Failed to update salesperson' });
    }
});

router.delete('/:id', checkPermission('users'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        // Check if has sales
        const check = await query('SELECT 1 FROM Sales WHERE SalespersonID = $1 LIMIT 1', [id]);
        if (check.rowCount! > 0) {
            return res.status(400).json({ error: 'No se puede eliminar un vendedor con ventas registradas. Desactívelo en su lugar.' });
        }
        await query('DELETE FROM Salespersons WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Salesperson deleted' });
    } catch (e) {
        res.status(500).json({ error: 'Failed to delete salesperson' });
    }
});

export default router;
