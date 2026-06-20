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
        const { platform, account_type, page_id, access_token, account_name, account_image_url } = req.body;
        const result = await query(
            `INSERT INTO social_accounts (id, empresa_id, platform, account_type, page_id, access_token, account_name, account_image_url, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active') RETURNING *`,
            [id, empresaId, platform, account_type, page_id, access_token, account_name || null, account_image_url || null]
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
            (id, empresa_id, account_id, campaign_name, content_url, checkout_url, status, allow_shipping, allow_pickup, expires_at, visual_state, publish_instagram, publish_facebook)
            VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8, $9, $10, $11, $12) RETURNING *`,
            [id, empresaId, account_id, campaign_name, content_url, checkout_url, allow_shipping, allow_pickup, expires_at || null, req.body.visual_state || null, req.body.publish_instagram ?? true, req.body.publish_facebook ?? false]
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
        const result = await query(`
            SELECT p.*, 
                   COALESCE((
                       SELECT json_agg(json_build_object(
                           'id', i.id,
                           'article_type', i.article_type,
                           'article_id', i.article_id,
                           'allocated_quota', i.allocated_quota,
                           'sold_quantity', i.sold_quantity,
                           'price_override', i.price_override,
                           'name', a.name,
                           'sku', a.sku
                       ))
                       FROM social_publication_items i
                       LEFT JOIN articles a ON i.article_id::text = a.id::text
                       WHERE i.publication_id = p.id
                   ), '[]') as items
            FROM social_publications p 
            WHERE p.empresa_id = $1 
            ORDER BY p.scheduled_at DESC NULLS LAST`, [empresaId]);
        res.json(result.rows);
    } catch (e: any) {
        console.error('Campaign Fetch Error:', e);
        res.status(500).json({ error: 'Failed to fetch campaigns', details: e.message });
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

router.put('/campaign/:id', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { id } = req.params;
    const {
        account_id, campaign_name, content_url, checkout_url,
        allow_shipping, allow_pickup, items, expires_at, visual_state
    } = req.body;
    try {
        await query('BEGIN');
        
        await query(
            `UPDATE social_publications
             SET account_id = $1, campaign_name = $2, content_url = $3, checkout_url = $4, 
                 allow_shipping = $5, allow_pickup = $6, expires_at = $7, visual_state = $8,
                 publish_instagram = $9, publish_facebook = $10
             WHERE id = $11 AND empresa_id = $12`,
            [account_id, campaign_name, content_url, checkout_url, allow_shipping, allow_pickup, expires_at || null, visual_state || null, req.body.publish_instagram ?? true, req.body.publish_facebook ?? false, id, empresaId]
        );
        
        // Clean and re-insert items
        await query('DELETE FROM social_publication_items WHERE publication_id = $1', [id]);
        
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
        res.json({ success: true });
    } catch (e: any) {
        await query('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: 'Failed to update campaign', details: e.message });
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
