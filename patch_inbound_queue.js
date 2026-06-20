const fs = require('fs');
const file = 'server/src/routes/logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const newEndpoint = `
// ==========================================
// 6. PLAYA DE RECEPCIÓN (INBOUND QUEUE)
// ==========================================
router.get('/inbound-queue', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const warehouseId = req.query.warehouse_id;

    if (!warehouseId) {
        return res.status(400).json({ error: 'Falta warehouse_id' });
    }

    try {
        // Obtenemos el stock contable de este depósito
        // y le restamos lo que ya está asignado a estanterías físicas (WMS)
        const sql = \`
            SELECT sw.variant_id, sw.input_id, 
                   COALESCE(v.barcode, i.sku) as sku, 
                   COALESCE(a.name, i.name) as product_name,
                   COALESCE(a.type, i.type) as type,
                   sw.quantity as global_qty,
                   COALESCE((
                       SELECT SUM(sl.quantity) 
                       FROM stock_by_location sl 
                       JOIN warehouse_locations wl ON sl.location_id = wl.id
                       WHERE sl.variant_id = sw.variant_id AND wl.warehouse_id = sw.warehouse_id
                   ), 0) as wms_variant_qty,
                   COALESCE((
                       SELECT SUM(sl.quantity) 
                       FROM stock_by_location sl 
                       JOIN warehouse_locations wl ON sl.location_id = wl.id
                       WHERE sl.input_id = sw.input_id AND wl.warehouse_id = sw.warehouse_id
                   ), 0) as wms_input_qty
            FROM stock_by_warehouse sw
            LEFT JOIN variants v ON sw.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN inputs i ON sw.input_id = i.id
            WHERE sw.empresa_id = $1 AND sw.warehouse_id = $2
        \`;

        const result = await query(sql, [empresaId, warehouseId]);
        
        // Calcular la diferencia (Playa de Recepción)
        const inboundQueue = result.rows.map(r => {
            const wmsQty = r.variant_id ? Number(r.wms_variant_qty) : Number(r.wms_input_qty);
            const diff = Number(r.global_qty) - wmsQty;
            return {
                ...r,
                pending_putaway: diff
            };
        }).filter(r => r.pending_putaway > 0); // Solo mostramos los que faltan guardar en estantes

        res.json(inboundQueue);
    } catch (e: any) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
});
`;

if (!code.includes('/inbound-queue')) {
    code = code.replace("export default router;", newEndpoint + "\nexport default router;");
    fs.writeFileSync(file, code);
    console.log("Inbound Queue endpoint added.");
}
