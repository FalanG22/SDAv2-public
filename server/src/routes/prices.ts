import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// GET all price lists
router.get('/lists', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { type, providerId } = req.query;
    try {
        let sql = 'SELECT id, name, description, active, validfrom as "validFrom", validto as "validTo", isdefault as "isDefault", type, providerid as "providerId" FROM pricelists WHERE empresa_id = $1';
        const params: any[] = [empresaId];

        if (type) {
            params.push(type);
            sql += ` AND type = $${params.length}`;
        }
        if (providerId) {
            params.push(providerId);
            sql += ` AND (providerid = $${params.length} OR providerid IS NULL)`;
        }

        sql += ' ORDER BY id DESC';
        const result = await query(sql, params);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// CREATE price list
router.post('/lists', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { name, description, validFrom, validTo, isDefault, type, providerId } = req.body;
    try {
        const result = await query(
            'INSERT INTO pricelists (empresa_id, name, description, validfrom, validto, isdefault, type, providerid) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, name, description, validfrom as "validFrom", validto as "validTo", isdefault as "isDefault", type, providerid as "providerId"',
            [empresaId, name, description, validFrom || new Date(), validTo || null, isDefault || false, type || 'Sales', providerId || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// TOGGLE active status
router.patch('/lists/:id/status', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { active } = req.body;
    try {
        await query(
            'UPDATE pricelists SET active = $1 WHERE id = $2 AND empresa_id = $3',
            [active, id, empresaId]
        );
        res.json({ message: `Price list ${active ? 'activated' : 'deactivated'}` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// EXPORT articles for pricing
router.get('/export', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const sql = `
            SELECT 
                v.id as variant_id,
                a.sku as article_sku,
                v.barcode as variant_barcode,
                a.name as article_name,
                c.name as color_name,
                s.code as size_code,
                CASE WHEN a.is_manual_price THEN v.manual_price ELSE COALESCE(p.price, 0) END as current_price,
                COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $1), 0) as stock_global
            FROM variants v
            JOIN articles a ON v.articleid = a.id
            JOIN colors c ON v.colorid = c.id
            JOIN sizes s ON v.sizeid = s.id
            LEFT JOIN LATERAL (
                SELECT price FROM prices WHERE variantid = v.id ORDER BY validfrom DESC LIMIT 1
            ) p ON true
            WHERE a.empresa_id = $1
            ORDER BY a.sku, c.name, s.sortorder
        `;
        const result = await query(sql, [empresaId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// IMPORT prices
router.post('/import', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { priceListId, items } = req.body; // items: [{ variant_id, new_price }]

    if (!priceListId || !Array.isArray(items)) {
        return res.status(400).json({ error: 'Missing priceListId or items array' });
    }

    try {
        const timestamp = new Date();
        for (const item of items) {
            if (item.variant_id && item.new_price !== undefined) {
                await query(
                    'INSERT INTO prices (empresa_id, pricelistid, variantid, price, validfrom) VALUES ($1, $2, $3, $4, $5)',
                    [empresaId, priceListId, item.new_price, item.variant_id, timestamp]
                );
            }
        }
        res.json({ message: `Successfully imported ${items.length} prices.` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// BULK UPDATE VARIANTS (Stock levels & suggested prices)
router.put('/bulk-variants', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { variants } = req.body; // variants: [{ id, minStock, maxStock, stock, price }]

    if (!Array.isArray(variants)) {
        return res.status(400).json({ error: 'Expected variants array' });
    }

    try {
        const timestamp = new Date();
        const plRes = await query('SELECT id FROM pricelists WHERE empresa_id = $1 AND type = \'Sales\' ORDER BY isdefault DESC, id LIMIT 1', [empresaId]);
        const defaultPL = plRes.rows[0]?.id || 1;

        for (const v of variants) {
            // Update base details (NOT stockquantity - use move_stock for stock changes)
            await query(
                'UPDATE variants SET minstock = $1, maxstock = $2, margen_seguridad = $3, manual_price = $6 WHERE id = $4 AND empresa_id = $5',
                [v.minstock, v.maxstock, v.margen_seguridad || 30, v.id, empresaId, Number(v.manual_price || 0)]
            );

            // If stock provided, use move_stock to update WMS
            if (v.stock !== undefined && v.stock !== null) {
                const whId = await query(`SELECT COALESCE(
                    (SELECT warehouse_id FROM variants WHERE id = $1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 AND type = 'Ventas' LIMIT 1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 LIMIT 1)
                ) as wh_id`, [v.id, empresaId]);
                
                await query(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Ajuste Precios', 'Ajuste') AS done`, 
                    [empresaId, v.id, Number(v.stock), whId.rows[0]?.wh_id || 1, 1]);
            }

            // Record price change (Sales Price)
            if (v.price !== undefined && v.price !== null) {
                await query(
                    'INSERT INTO prices (empresa_id, variantid, price, pricelistid, validfrom) VALUES ($1, $2, $3, $4, $5)',
                    [empresaId, v.id, v.price, defaultPL, timestamp]
                );
            }
        }
        res.json({ message: 'Successfully updated variants' });
    } catch (err: any) {
        console.error('[BULK VARIANTS ERROR]:', err.message);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
