import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { customerId } = req.query;
    try {
        let sql = 'SELECT t.*, u.RealName as creator_name FROM CustomerTickets t LEFT JOIN Users u ON t.CreatedByID = u.ID WHERE t.empresa_id = $1';
        const params: any[] = [empresaId];

        if (customerId) {
            sql += ' AND t.CustomerID = $2';
            params.push(customerId);
        }

        sql += ' ORDER BY t.CreatedAt DESC';
        const result = await query(sql, params);
        res.json(result.rows);
    } catch (e) {
        res.status(500).json({ error: 'Failed to fetch tickets' });
    }
});

router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = (req as any).user?.id;
    const { customerId, title, description, type, priority, dueDate } = req.body;
    try {
        const result = await query(
            'INSERT INTO CustomerTickets (empresa_id, CustomerID, CreatedByID, Title, Description, Type, Priority, DueDate) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
            [empresaId, customerId, userId, title, description, type || 'Note', priority || 'Medium', dueDate || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (e) {
        res.status(500).json({ error: 'Failed to create ticket' });
    }
});

router.put('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { status, title, description, type, priority, dueDate } = req.body;
    try {
        const result = await query(
            `UPDATE CustomerTickets 
             SET Status = $1, Title = $2, Description = $3, Type = $4, Priority = $5, DueDate = $6, UpdatedAt = CURRENT_TIMESTAMP 
             WHERE ID = $7 AND empresa_id = $8 RETURNING *`,
            [status, title, description, type, priority, dueDate, id, empresaId]
        );
        res.json(result.rows[0]);
    } catch (e) {
        res.status(500).json({ error: 'Failed to update ticket' });
    }
});

router.delete('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM CustomerTickets WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Ticket deleted' });
    } catch (e) {
        res.status(500).json({ error: 'Failed to delete ticket' });
    }
});

export default router;
