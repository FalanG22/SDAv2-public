import { query } from './src/db';

async function testQuery() {
    try {
        const empresaId = 1;
        const search = '';
        const limit = 50;
        const offset = 0;

        let params: any[] = [empresaId];
        let pCount = 1;

        let outerWhere = 'WHERE m.empresa_id = $1';

        const cte = `
                SELECT s.id::text as ref_id, si.variantid as variant_id, NULL::integer as input_id,
                    a.name || ' (' || COALESCE(c.name, '') || ' ' || COALESCE(sz.code, '') || ')' as item_name,
                    'PT/SE' as item_category, s.created_at as date, 'SALIDA' as direction, 'VENTA' as type,
                    s.docnumber as document, si.quantity as quantity, cu.name as entity_name, s.empresa_id, u.realname as user_name,
                    a.sku as sku, v.barcode as barcode
                FROM saleitems si JOIN sales s ON si.saleid = s.id JOIN variants v ON si.variantid = v.id JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id LEFT JOIN customers cu ON s.customerid = cu.id LEFT JOIN users u ON s.salespersonid = u.id WHERE s.status = 'Completed' AND s.empresa_id = $1
                UNION ALL
                SELECT po.id::text as ref_id, pi.variantid as variant_id, pi.input_id as input_id,
                    COALESCE((SELECT a.name || ' (' || COALESCE(c.name, '') || ' ' || COALESCE(sz.code, '') || ')' FROM variants v JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE v.id = pi.variantid),
                    (SELECT i.name FROM inputs i WHERE i.id = pi.input_id), pi.description) as item_name,
                    CASE WHEN pi.input_id IS NOT NULL THEN 'MP/Insumo' ELSE 'PT/SE/MP' END as item_category,
                    po.docdate::timestamp as date, 'ENTRADA' as direction, 'COMPRA' as type, po.docnumber as document, pi.quantity as quantity, pr.name as entity_name, po.empresa_id, u.realname as user_name,
                    COALESCE((SELECT a.sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = pi.variantid), (SELECT i.sku FROM inputs i WHERE i.id = pi.input_id), '') as sku, 
                    COALESCE((SELECT v.barcode FROM variants v WHERE v.id = pi.variantid), '') as barcode
                FROM purchaseitems pi JOIN purchases po ON pi.purchaseid = po.id LEFT JOIN providers pr ON po.providerid = pr.id LEFT JOIN users u ON po.user_id = u.id WHERE po.deliverytype = 'Inmediata' AND po.linkedremitoid IS NULL AND po.empresa_id = $1
                UNION ALL
                SELECT mr.id::text as ref_id, mri.variantid as variant_id, NULL::integer as input_id,
                    COALESCE((SELECT a.name || ' (' || COALESCE(c.name, '') || ' ' || COALESCE(sz.code, '') || ')' FROM variants v JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE v.id = mri.variantid), mri.description) as item_name,
                    'PT/SE/MP' as item_category, mr.docdate::timestamp as date, 'ENTRADA' as direction, 'REMITO' as type, mr.remitonumber as document, mri.quantity as quantity, pr.name as entity_name, mr.empresa_id, 'Sistema' as user_name,
                    COALESCE((SELECT a.sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE v.id = mri.variantid), '') as sku,
                    COALESCE((SELECT v.barcode FROM variants v WHERE v.id = mri.variantid), '') as barcode
                FROM manualremitoitems mri JOIN manualremitos mr ON mri.remitoid = mr.id LEFT JOIN providers pr ON mr.providerid = pr.id WHERE mr.empresa_id = $1
                UNION ALL
                SELECT po.id::text as ref_id, (SELECT variantid FROM recipes WHERE id = poi.recipeid) as variant_id, (SELECT input_id FROM recipes WHERE id = poi.recipeid) as input_id,
                    (SELECT a.name || ' (' || COALESCE(c.name,'') || ' ' || COALESCE(sz.code,'') || ')' FROM recipes r LEFT JOIN variants v ON r.variantid = v.id LEFT JOIN articles a ON v.articleid = a.id LEFT JOIN colors c ON v.colorid = c.id LEFT JOIN sizes sz ON v.sizeid = sz.id WHERE r.id = poi.recipeid) as item_name,
                    'PT/SE' as item_category, po.createdat as date, 'ENTRADA' as direction, 'PRODUCCION' as type, 'OP-' || po.id::text as document, poi.qty_produced as quantity, 'Planta' as entity_name, po.empresa_id, 'Producción' as user_name,
                    COALESCE((SELECT a.sku FROM recipes r LEFT JOIN variants v ON r.variantid = v.id LEFT JOIN articles a ON v.articleid = a.id WHERE r.id = poi.recipeid), (SELECT i.sku FROM recipes r LEFT JOIN inputs i ON r.input_id = i.id WHERE r.id = poi.recipeid), '') as sku,
                    COALESCE((SELECT v.barcode FROM recipes r LEFT JOIN variants v ON r.variantid = v.id WHERE r.id = poi.recipeid), '') as barcode
                FROM production_order_items poi JOIN production_orders po ON poi.order_id = po.id WHERE po.status = 'Completada' AND poi.qty_produced > 0 AND po.empresa_id = $1
        `;

        const finalQuery = `WITH movements AS (${cte}) SELECT * FROM movements m ${outerWhere} ORDER BY m.date DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`;

        console.log("Running Final Query...");
        const dataRes = await query(finalQuery, params);
        console.log("Rows count:", dataRes.rows.length);
        console.log("Success!");
    } catch (err: any) {
        console.error('SQL ERROR:', err.message);
    }
}
testQuery();
