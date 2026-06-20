import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT * FROM Roles WHERE empresa_id = $1 ORDER BY Name', [empresaId]);
        res.json(result.rows);
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch roles' });
    }
});

router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, permissions } = req.body;
    try {
        const result = await query(
            'INSERT INTO Roles (empresa_id, Name, Permissions) VALUES ($1, $2, $3) RETURNING *',
            [empresaId, name, permissions || {}]
        );
        res.status(201).json(result.rows[0]);
    } catch (e: any) {
        if (e.code === '23505') res.status(400).json({ error: 'El nombre del rol ya existe' });
        else res.status(500).json({ error: 'Failed to create role' });
    }
});

router.put('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, permissions } = req.body;
    try {
        const result = await query(
            'UPDATE Roles SET Name = $1, Permissions = $2 WHERE ID = $3 AND empresa_id = $4 RETURNING *',
            [name, permissions, id, empresaId]
        );
        res.json(result.rows[0]);
    } catch (e) {
        res.status(500).json({ error: 'Failed to update role' });
    }
});

router.delete('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const check = await query('SELECT 1 FROM Roles WHERE ID = $1 AND IsSystem = true', [id]);
        if (check.rowCount! > 0) return res.status(400).json({ error: 'No se pueden eliminar roles del sistema' });

        await query('DELETE FROM Roles WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Role deleted' });
    } catch (e) {
        res.status(500).json({ error: 'Failed to delete role' });
    }
});

export default router;
