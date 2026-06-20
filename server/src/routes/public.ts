import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

router.get('/stock-lookup', async (req: Request, res: Response) => {
    const { serial } = req.query;
    
    if (!serial) {
        return res.status(400).json({ error: 'Número de serie requerido' });
    }

    try {
        const labelRes = await query(`
            SELECT lph.*, a.name as article_name, a.sku as article_sku, c.name as color_name, sz.code as size_code
            FROM label_print_history lph
            LEFT JOIN variants v ON lph.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            WHERE lph.serial_number = $1
            LIMIT 1
        `, [serial]);

        if (labelRes.rows.length === 0) {
            return res.status(404).json({ error: 'Etiqueta no encontrada' });
        }

        const label = labelRes.rows[0];
        
        let currentStock = null;
        let warehouseName: string | null = null;
        let warehouseId: number | null = null;
        let locationCode: string | null = null;
        let locationId: number | null = null;

        // Look up serial_item for warehouse/location data
        const serialItemRes = await query(`
            SELECT si.warehouse_id, si.location_id, w.name as warehouse_name
            FROM serial_items si
            LEFT JOIN warehouses w ON si.warehouse_id = w.id
            WHERE si.serial_number = $1
            LIMIT 1
        `, [serial]);

        if (serialItemRes.rows.length > 0) {
            const si = serialItemRes.rows[0];
            warehouseId = si.warehouse_id;
            warehouseName = si.warehouse_name;
            
            if (si.location_id) {
                locationId = si.location_id;
                const locRes = await query(
                    'SELECT code FROM warehouse_locations WHERE id = $1',
                    [si.location_id]
                );
                if (locRes.rows.length > 0) {
                    locationCode = locRes.rows[0].code;
                }
            }
        }
        
        const variantId = label.variant_id;
        if (variantId) {
            const variantRes = await query(`
                SELECT COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = $1), 0) as total_stock
                FROM variants v
                WHERE v.id = $1
            `, [variantId]);
            
            currentStock = parseInt(variantRes.rows[0]?.total_stock) || 0;
        }

        // Use article SKU from variant join as canonical SKU
        const canonicalSku = label.article_sku || label.sku;

        res.json({
            serial_number: label.serial_number,
            sku: canonicalSku,
            product_name: label.product_name,
            article_id: label.article_id,
            variant_id: variantId,
            color_name: label.color_name,
            size_code: label.size_code,
            current_stock: currentStock,
            warehouse_name: warehouseName,
            warehouse_id: warehouseId,
            location_code: locationCode,
            location_id: locationId,
            source_type: label.source_type,
            source_id: label.source_id,
            printed_at: label.printed_at
        });
    } catch (err: any) {
        console.error('Error looking up serial:', err);
        res.status(500).json({ error: 'Error al buscar etiqueta' });
    }
});

export default router;
