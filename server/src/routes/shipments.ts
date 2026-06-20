import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// GET all Remitos
router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT s.*, p.Name as ProviderName 
            FROM InboundShipments s
            JOIN Providers p ON s.ProviderID = p.ID
            WHERE s.empresa_id = $1
            ORDER BY s.Date DESC
        `, [empresaId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// CREATE Remito (Draft)
router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { docNumber, providerId, observations, items, userId } = req.body;
    try {
        const shipmentResult = await query(
            `INSERT INTO InboundShipments (empresa_id, DocNumber, ProviderID, Observations, CreatedBy) 
             VALUES ($1, $2, $3, $4, $5) RETURNING ID`,
            [empresaId, docNumber, providerId, observations, userId || 1]
        );
        const shipmentId = shipmentResult.rows[0].id;

        for (const item of items) {
            await query(
                `INSERT INTO InboundShipmentItems (empresa_id, ShipmentID, VariantID, Quantity, CostPrice)
                 VALUES ($1, $2, $3, $4, $5)`,
                [empresaId, shipmentId, item.variantId, item.quantity, item.costPrice || 0]
            );
        }

        res.status(201).json({ message: 'Remito created as Draft', shipmentId });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// CONFIRM Remito (This triggers stock increase via the DB trigger)
router.put('/:id/confirm', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query("UPDATE InboundShipments SET Status = 'Confirmed' WHERE ID = $1 AND empresa_id = $2 AND Status = 'Draft'", [id, empresaId]);
        res.json({ message: 'Remito confirmed and stock updated' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// BULK Price Update
router.post('/bulk-prices', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { updates, priceListId } = req.body;
    try {
        for (const up of updates) {
            try {
                await query(
                    `INSERT INTO Prices (empresa_id, VariantID, Price, PriceListID) VALUES ($1, $2, $3, $4)`,
                    [empresaId, up.variantId, up.price, priceListId || 1]
                );
            } catch (itemErr: any) {
                console.error(`[BULK PRICES ITEM ERROR] VariantID: ${up.variantId}, Price: ${up.price}:`, itemErr.message);
                throw itemErr;
            }
        }
        res.json({ message: 'Prices updated successfully' });
    } catch (err: any) {
        console.error('[BULK PRICES ERROR]:', err.message);
        if (err.detail) console.error('Detail:', err.detail);
        res.status(500).json({ error: 'Bulk update failed', details: err.message });
    }
});

// BULK Article/Stock Load (Simple implementation)
router.post('/bulk-load', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { articles } = req.body;
    try {
        console.log(`[BULK LOAD] Processing ${articles.length} items`);
        for (const art of articles) {
            if (art.variantId) {
                console.log(`[BULK LOAD] Updating VariantID ${art.variantId} with +${art.stock}`);
                // Use move_stock for WMS (find appropriate warehouse)
                const whId = await query(`SELECT COALESCE(
                    (SELECT warehouse_id FROM variants WHERE id = $1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 AND type = 'Ventas' LIMIT 1),
                    (SELECT id FROM warehouses WHERE empresa_id = $2 LIMIT 1)
                ) as wh_id`, [art.variantId, empresaId]);
                
                await query(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Carga Masiva', 'Carga') AS done`, 
                    [empresaId, art.variantId, Number(art.stock), whId.rows[0]?.wh_id || 1, 1]);
            }
            else if (art.sku) {
                const vMatch = await query('SELECT ID FROM Variants WHERE Barcode = $1 AND empresa_id = $2', [art.sku, empresaId]);
                if (vMatch && (vMatch.rowCount ?? 0) > 0) {
                    const vid = vMatch.rows[0].id;
                    console.log(`[BULK LOAD] Resolved SKU ${art.sku} to ID ${vid}. Updating with +${art.stock}`);
                    const whId = await query(`SELECT COALESCE(
                        (SELECT warehouse_id FROM variants WHERE id = $1),
                        (SELECT id FROM warehouses WHERE empresa_id = $2 AND type = 'Ventas' LIMIT 1),
                        (SELECT id FROM warehouses WHERE empresa_id = $2 LIMIT 1)
                    ) as wh_id`, [vid, empresaId]);
                    
                    await query(`SELECT move_stock($1, $2, NULL, $3, $4, NULL, $5, 'Carga Masiva', 'Carga') AS done`, 
                        [empresaId, vid, Number(art.stock), whId.rows[0]?.wh_id || 1, 1]);
                } else {
                    console.warn(`[BULK LOAD] SKU not found: ${art.sku}`);
                }
            }
        }
        res.json({ message: 'Bulk stock load processed' });
    } catch (err: any) {
        console.error('[BULK LOAD ERROR]:', err.message);
        res.status(500).json({ error: 'Bulk load failed', details: err.message });
    }
});

export default router;
