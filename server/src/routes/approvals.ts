import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();
const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;
const getUserId = (req: Request): number => (req as any).user?.id;

// GET: Obtener aprobaciones pendientes del usuario
router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = getUserId(req);
    
    try {
        // Get pending approvals where user is the approver
        const approvalsRes = await query(`
            SELECT ar.*, 
                qr.solicitud_nro,
                qr.fecha_creacion,
                qr.prioridad,
                qr.tipo_destino,
                qr.notes,
                qr.status as quote_status,
                ps.name as sector_name,
                u.realname as solicitante_name
            FROM approval_requests ar
            JOIN quote_requests qr ON ar.request_id = qr.id
            LEFT JOIN production_sectors ps ON qr.sector_id = ps.id
            LEFT JOIN users u ON qr.user_id_solicitante = u.id
            WHERE ar.empresa_id = $1 
            AND ar.approver_id = $2
            AND ar.status = 'pendiente'
            ORDER BY 
                CASE qr.prioridad 
                    WHEN 'Critica' THEN 1 
                    WHEN 'Media' THEN 2 
                    WHEN 'Baja' THEN 3 
                END,
                ar.created_at DESC
        `, [empresaId, userId]);
        
        // Get items and providers for each approval
        const approvals = [];
        for (const approval of approvalsRes.rows) {
            // Get items
            const itemsRes = await query(`
                SELECT qd.description, qd.quantity
                FROM quote_details qd
                WHERE qd.request_id = $1
            `, [approval.request_id]);
            
            // Get providers with prices (best price)
            const providersRes = await query(`
                SELECT 
                    p.id as provider_id,
                    p.name as provider_name,
                    SUM(qip.price_unit * qd.quantity) as total_price,
                    COUNT(qip.id) as items_quoted
                FROM quote_item_prices qip
                JOIN quote_details qd ON qip.detail_id = qd.id
                JOIN providers p ON qip.provider_id = p.id
                WHERE qd.request_id = $1 AND qip.status = 'recibido'
                GROUP BY p.id, p.name
                ORDER BY total_price ASC
            `, [approval.request_id]);
            
            approvals.push({
                ...approval,
                items: itemsRes.rows,
                providers: providersRes.rows
            });
        }
        
        res.json(approvals);
    } catch (err: any) {
        console.error('Error getting approvals:', err);
        res.status(500).json({ error: err.message });
    }
});

// GET: Obtener historial de aprobaciones
router.get('/history', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = getUserId(req);
    
    try {
        const result = await query(`
            SELECT ar.*, 
                qr.solicitud_nro,
                qr.fecha_creacion,
                qr.prioridad,
                qr.tipo_destino,
                qr.notes,
                qr.status as quote_status,
                qr.purchase_order_id,
                ps.name as sector_name,
                u.realname as solicitante_name
            FROM approval_requests ar
            JOIN quote_requests qr ON ar.request_id = qr.id
            LEFT JOIN production_sectors ps ON qr.sector_id = ps.id
            LEFT JOIN users u ON qr.user_id_solicitante = u.id
            WHERE ar.empresa_id = $1 
            AND ar.approver_id = $2
            AND ar.status != 'pendiente'
            ORDER BY ar.updated_at DESC
            LIMIT 50
        `, [empresaId, userId]);
        
        const approvals = [];
        for (const approval of result.rows) {
            const itemsRes = await query(`
                SELECT qd.description, qd.quantity
                FROM quote_details qd
                WHERE qd.request_id = $1
            `, [approval.request_id]);
            
            const providersRes = await query(`
                SELECT 
                    p.id as provider_id,
                    p.name as provider_name,
                    SUM(qip.price_unit * qd.quantity) as total_price,
                    COUNT(qip.id) as items_quoted
                FROM quote_item_prices qip
                JOIN quote_details qd ON qip.detail_id = qd.id
                JOIN providers p ON qip.provider_id = p.id
                WHERE qd.request_id = $1 AND qip.status = 'recibido'
                GROUP BY p.id, p.name
                ORDER BY total_price ASC
            `, [approval.request_id]);
            
            let ordernumber = null;
            let awarded_provider_name = null;
            if (approval.purchase_order_id) {
                const poRes = await query(`
                    SELECT po.ordernumber, pr.name as provider_name
                    FROM purchase_orders po
                    LEFT JOIN providers pr ON po.providerid = pr.id
                    WHERE po.id = $1 AND po.empresa_id = $2
                `, [approval.purchase_order_id, empresaId]);
                if (poRes.rows.length > 0) {
                    ordernumber = poRes.rows[0].ordernumber;
                    awarded_provider_name = poRes.rows[0].provider_name;
                }
            }
            
            approvals.push({
                ...approval,
                items: itemsRes.rows,
                providers: providersRes.rows,
                ordernumber,
                awarded_provider_name
            });
        }
        
        res.json(approvals);
    } catch (err: any) {
        console.error('Error getting approval history:', err);
        res.status(500).json({ error: err.message });
    }
});

// POST: Aprobar solicitud
router.post('/:id/approve', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = getUserId(req);
    const { id } = req.params;
    const { comments } = req.body;
    
    try {
        const result = await query(`
            UPDATE approval_requests 
            SET status = 'aprobado', 
                comments = $1,
                approver_id = $2,
                updated_at = NOW()
            WHERE id = $3 AND empresa_id = $4
            RETURNING *
        `, [comments || null, userId, id, empresaId]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Solicitud de aprobación no encontrada' });
        }
        
        res.json({ message: 'Solicitud aprobada', data: result.rows[0] });
    } catch (err: any) {
        console.error('Error approving:', err);
        res.status(500).json({ error: err.message });
    }
});

// POST: Rechazar solicitud
router.post('/:id/reject', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = getUserId(req);
    const { id } = req.params;
    const { comments } = req.body;
    
    try {
        const result = await query(`
            UPDATE approval_requests 
            SET status = 'rechazado', 
                comments = $1,
                approver_id = $2,
                updated_at = NOW()
            WHERE id = $3 AND empresa_id = $4
            RETURNING *
        `, [comments || null, userId, id, empresaId]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Solicitud de aprobación no encontrada' });
        }
        
        res.json({ message: 'Solicitud rechazada', data: result.rows[0] });
    } catch (err: any) {
        console.error('Error rejecting:', err);
        res.status(500).json({ error: err.message });
    }
});

// POST: Re-enviar solicitud rechazada a aprobación
router.post('/:id/resubmit', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const userId = getUserId(req);
    const { id } = req.params;
    
    try {
        // Get the approval request
        const approvalRes = await query(`
            SELECT ar.*, qr.sector_id 
            FROM approval_requests ar
            JOIN quote_requests qr ON ar.request_id = qr.id
            WHERE ar.id = $1 AND ar.empresa_id = $2
        `, [id, empresaId]);
        
        if (approvalRes.rows.length === 0) {
            return res.status(404).json({ error: 'Solicitud de aprobación no encontrada' });
        }
        
        const approval = approvalRes.rows[0];
        
        // Check if it's actually rejected
        if (approval.status !== 'rechazado') {
            return res.status(400).json({ error: 'Solo se pueden re-enviar solicitudes rechazadas' });
        }
        
        // Update to pending
        const result = await query(`
            UPDATE approval_requests 
            SET status = 'pendiente', 
                comments = NULL,
                updated_at = NOW()
            WHERE id = $1 AND empresa_id = $2
            RETURNING *
        `, [id, empresaId]);
        
        res.json({ message: 'Solicitud re-enviada a aprobación', data: result.rows[0] });
    } catch (err: any) {
        console.error('Error resubmitting:', err);
        res.status(500).json({ error: err.message });
    }
});

// Helper: Crear solicitud de aprobación (usado desde quotes.ts)
export const createApprovalRequest = async (
    empresaId: number, 
    requestId: number, 
    sectorId: number | null
) => {
    try {
        // Get default approver role for sector
        let approverRoleId = null;
        if (sectorId) {
            const sectorRes = await query(
                'SELECT default_approver_role_id FROM production_sectors WHERE id = $1',
                [sectorId]
            );
            if (sectorRes.rows[0]?.default_approver_role_id) {
                approverRoleId = sectorRes.rows[0].default_approver_role_id;
            }
        }
        
        let usersRes: any = { rows: [] };
        
        if (approverRoleId) {
            // Get all users with this role
            usersRes = await query(
                'SELECT id FROM users WHERE empresa_id = $1 AND roleid = $2',
                [empresaId, approverRoleId]
            );
        }
        
        // Fallback: If no approver role is defined, or no users have it, route to Admins
        if (!approverRoleId || usersRes.rows.length === 0) {
            console.log('[approvals] Routing to Admins/SUPERADMINs as fallback for sector:', sectorId);
            usersRes = await query(
                "SELECT id FROM users WHERE empresa_id = $1 AND (role = 'Admin' OR role = 'SUPERADMIN')",
                [empresaId]
            );
        }
        
        if (usersRes.rows.length === 0) {
            console.log('[approvals] No users found with role:', approverRoleId);
            return null;
        }
        
        console.log('[approvals] Creating approval requests for users:', usersRes.rows.map((u: any) => u.id));
        
        // Create approval request for each user with this role
        const createdRequests = [];
        for (const user of usersRes.rows) {
            // Check if already exists for this user
            const existing = await query(
                'SELECT id FROM approval_requests WHERE request_id = $1 AND approver_id = $2 AND status = $3',
                [requestId, user.id, 'pendiente']
            );
            
            if (existing.rows.length > 0) {
                console.log('[approvals] Approval already exists for user:', user.id);
                continue;
            }
            
            const result = await query(`
                INSERT INTO approval_requests (empresa_id, request_id, approver_id, status)
                VALUES ($1, $2, $3, 'pendiente')
                RETURNING *
            `, [empresaId, requestId, user.id]);
            
            createdRequests.push(result.rows[0]);
        }
        
        console.log('[approvals] Created approval requests:', createdRequests.length);
        return createdRequests.length > 0 ? createdRequests : null;
    } catch (err) {
        console.error('[approvals] Error creating approval request:', err);
        return null;
    }
};

// Create table if not exists
const initApprovalsTable = async () => {
    try {
        await query(`
            CREATE TABLE IF NOT EXISTS approval_requests (
                id SERIAL PRIMARY KEY,
                empresa_id INTEGER REFERENCES empresas(id) ON DELETE CASCADE,
                request_id INTEGER REFERENCES quote_requests(id) ON DELETE CASCADE,
                approver_id INTEGER REFERENCES users(id),
                status VARCHAR(20) DEFAULT 'pendiente',
                comments TEXT,
                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
        console.log('[approvals] Table ready');
    } catch (err) {
        console.error('[approvals] Error creating table:', err);
    }
};

initApprovalsTable();

export default router;
