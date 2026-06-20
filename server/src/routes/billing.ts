import { Router, Request, Response } from 'express';
import { query } from '../db';
import { verifyToken } from './auth';

const router = Router();

// Run daily billing check manually
// Only accessible to SUPERADMIN
router.post('/run-daily', verifyToken, async (req: Request | any, res: Response) => {
    if (req.userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Solo SuperAdmin puede ejecutar esta acción.' });
    }

    try {
        // Logic to run daily:
        // 1. Check empresas with 'per_user' licence_type that have passed their next_billing_date
        // 2. Generate MP Preference for those companies
        // 3. Block companies that passed the grace period without payment
        
        // Example logic block:
        await query(`
            UPDATE empresas
            SET is_blocked_by_licence = true
            WHERE licence_type = 'per_user'
            AND next_billing_date IS NOT NULL 
            AND next_billing_date + grace_period_days < CURRENT_DATE
            AND is_blocked_by_licence = false
        `);

        // Placeholder for MercadoPago integration (generate preference for seats * price)
        
        res.json({ message: 'Proceso de facturación ejecutado correctamente.' });
    } catch (err) {
        console.error('Error in daily billing run:', err);
        res.status(500).json({ error: 'Error al ejecutar el proceso de facturación.' });
    }
});

export default router;
