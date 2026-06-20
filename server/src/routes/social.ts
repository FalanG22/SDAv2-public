import { Router, Request, Response } from 'express';
import { query } from '../db';
import crypto from 'crypto';

const router = Router();

// ==========================================
// Integraciones OAuth / Auth
// ==========================================
router.get('/auth/url', async (req: Request, res: Response) => {
    // Retorna la URL de meta auth
    res.json({ url: 'https://www.facebook.com/v20.0/dialog/oauth...' });
});

router.get('/auth/callback', async (req: Request, res: Response) => {
    // Procesa el callback
    res.json({ success: true });
});

// ==========================================
// Accounts
// ==========================================
router.post('/accounts', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const id = crypto.randomUUID();
    try {
        const { platform, account_type, page_id, access_token } = req.body;
        const result = await query(
            `INSERT INTO social_accounts (id, empresa_id, platform, account_type, page_id, access_token, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'active') RETURNING *`,
            [id, empresaId, platform, account_type, page_id, access_token]
        );
        res.json(result.rows[0]);
    } catch (e: any) {
        console.error(e);
        res.status(500).json({ error: 'Failed to create account', details: e.message });
    }
});

router.get('/accounts', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query('SELECT * FROM social_accounts WHERE empresa_id = $1', [empresaId]);
        res.json(result.rows);
    } catch (e: any) {
        res.status(500).json({ error: 'Failed to fetch accounts' });
    }
});

router.delete('/accounts/:id', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { id } = req.params;
    try {
        await query('DELETE FROM social_accounts WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ success: true });
    } catch (e: any) {
        res.status(500).json({ error: 'Failed to delete account' });
    }
});

// ==========================================
// Campaigns
// ==========================================
router.post('/campaign', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const {
        account_id, campaign_name, content_url, checkout_url,
        allow_shipping, allow_pickup, items, expires_at
    } = req.body;
    const id = crypto.randomUUID();
    try {
        await query('BEGIN');
        
        const result = await query(
            `INSERT INTO social_publications
            (id, empresa_id, account_id, campaign_name, content_url, checkout_url, status, allow_shipping, allow_pickup, expires_at)
            VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8, $9) RETURNING *`,
            [id, empresaId, account_id, campaign_name, content_url, checkout_url, allow_shipping, allow_pickup, expires_at || null]
        );
        
        if (items && Array.isArray(items)) {
            for (const item of items) {
                const itemId = crypto.randomUUID();
                await query(
                    `INSERT INTO social_publication_items
                    (id, publication_id, article_type, article_id, allocated_quota, price_override, sold_quantity)
                    VALUES ($1, $2, $3, $4, $5, $6, 0)`,
                    [itemId, id, item.article_type, item.article_id, item.allocated_quota, item.price_override]
                );
            }
        }
        await query('COMMIT');
        res.json(result.rows[0]);
    } catch (e: any) {
        await query('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: 'Failed to create campaign', details: e.message });
    }
});

router.get('/campaign', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query('SELECT * FROM social_publications WHERE empresa_id = $1 ORDER BY scheduled_at DESC NULLS LAST', [empresaId]);
        res.json(result.rows);
    } catch (e: any) {
        res.status(500).json({ error: 'Failed to fetch campaigns' });
    }
});

router.delete('/campaign/:id', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { id } = req.params;
    try {
        await query('BEGIN');
        await query('DELETE FROM social_publication_items WHERE publication_id = $1', [id]);
        await query('DELETE FROM social_publications WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        await query('COMMIT');
        res.json({ success: true });
    } catch (e: any) {
        await query('ROLLBACK');
        res.status(500).json({ error: 'Failed to delete campaign' });
    }
});

// ==========================================
// Checkout Proxy (Moced to test DB state)
// ==========================================
router.post('/checkout', async (req: Request, res: Response) => {
    // El checkout real validará stock y reenviará la compra a sales.ts
    // mock response por ahora
    res.json({ success: true, message: 'Checkout redirect' });
});

export default router;
