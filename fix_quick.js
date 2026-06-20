const fs = require('fs');
const path = require('path');

// Fix salesOrders.ts
const file1 = 'server/src/routes/salesOrders.ts';
let content1 = fs.readFileSync(file1, 'utf8');

// Replacement 1: Line 82 - stock_available in GET /:id
content1 = content1.replace(
  '(v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock_available,',
  '(COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) - COALESCE(v.stock_reserved, 0)) as stock_available,'
);

// Replacement 2: Lines 122-123 - SELECT in POST
content1 = content1.replace(
  "`SELECT v.stockquantity, COALESCE(v.stock_reserved, 0) as stock_reserved,",
  "`SELECT \n                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity,\n                    COALESCE(v.stock_reserved, 0) as stock_reserved,"
);

// Replacement 3: Line 144 - stock_available in POST
content1 = content1.replace(
  'stock_available: v.stockquantity - (v.stock_reserved || 0)',
  'stock_available: v.stock_quantity - (v.stock_reserved || 0)'
);

// Replacement 4: Line 166 - UPDATE in POST (auto_confirm)
content1 = content1.replace(
  "'UPDATE variants SET stockquantity = stockquantity - $1 WHERE id = $2',",
  "`SELECT move_stock(${empresaId}, ${item.variant_id}, NULL, ${item.quantity}, (SELECT get_warehouse_for_pos(${empresaId}, ${item.variant_id})), NULL, ${(req as any).user?.id || 1}, 'Venta Orden', 'Salida') AS done`"
);

// Replacement 5: Lines 232-233 - SELECT in PUT /:id/confirm
content1 = content1.replace(
  "'SELECT stockquantity, stock_reserved FROM variants WHERE id = $1',",
  "`SELECT \n                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = $1), 0) as stock_quantity,\n                    COALESCE(stock_reserved, 0) as stock_reserved \n                FROM variants WHERE id = $1`,"
);

// Replacement 6: Line 237 - available check
content1 = content1.replace(
  'const available = v.stockquantity - (v.stock_reserved || 0);',
  'const available = v.stock_quantity - (v.stock_reserved || 0);'
);

// Replacement 7: Lines 250-252 - UPDATE in PUT /:id/confirm
content1 = content1.replace(
  "'UPDATE variants SET \n                    stock_reserved = GREATEST(0, stock_reserved - $1),\n                    stockquantity = stockquantity - $1 \n                WHERE id = $2'",
  "'UPDATE variants SET \n                    stock_reserved = GREATEST(0, stock_reserved - $1)\n                WHERE id = $2'\n            \n            // Use move_stock() to deduct from warehouse\n            const whRes = await query(`SELECT COALESCE(\n                (SELECT w.id FROM warehouses w WHERE w.empresa_id = $1 AND w.uses_wms = TRUE ORDER BY CASE WHEN w.name LIKE '%Principal%' THEN 1 ELSE 2 END LIMIT 1),\n                (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)\n            ) as wh_id`, [empresaId]);\n            const whId = whRes.rows[0]?.wh_id || 1;\n            \n            await query(`SELECT move_stock(${empresaId}, ${item.variant_id}, NULL, ${item.quantity}, ${whId}, NULL, ${(req as any).user?.id || 1}, 'Consumo Reserva', 'Salida') AS done`);"
);

// Replacement 8: Line 311 - UPDATE in PUT /:id/cancel
content1 = content1.replace(
  "'UPDATE variants SET stockquantity = stockquantity + $1 WHERE id = $2',",
  "`SELECT move_stock(${empresaId}, ${item.variant_id}, NULL, ${item.quantity}, (SELECT get_warehouse_for_pos(${empresaId}, ${item.variant_id})), NULL, ${(req as any).user?.id || 1}, 'Cancelar Pedido', 'Entrada') AS done`"
);

fs.writeFileSync(file1, content1, 'utf8');
console.log('✓ salesOrders.ts fixed');

// Verify build
const { execSync } = require('child_process');
try {
  execSync('npm run build', { cwd: 'server', encoding: 'utf8' });
  console.log('✅ Build successful!');
} catch (err) {
  console.log('❌ Build failed:');
  if (err.stdout) console.log(err.stdout);
}
