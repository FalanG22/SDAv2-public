const fs = require('fs');

const file = 'server/src/routes/production.ts';
let content = fs.readFileSync(file, 'utf8');

// Fix 1: Line 64 - Replace i.stockquantity in SELECT
content = content.replace(
  /(i\.stockquantity - COALESCE\(i\.stock_reserved, 0\)\) as stock_available/g,
  'COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0) - COALESCE(i.stock_reserved, 0) as stock_available'
);

// Fix 2: Lines 90-93 - Remove stockquantity from INSERT
content = content.replace(
  /(INSERT INTO inputs \(empresa_id, name, unit, )stockquantity(, )(minstock, cost, )stockquantity(, )(notes, allow_negative_stock, type, )stockquantity(, )sku(, )(warehouse_id, conversion_cost, provider_id\)/g,
  '$1$2$3$4$5$6$7'
);

// Fix 3: Lines 107-112 - Remove stockquantity from UPDATE
content = content.replace(
  /(UPDATE inputs SET name=\$3, unit=\$4, )stockquantity=\$5(, minstock=\$6, cost=\$7, notes=\$8, allow_negative_stock=\$9, type=\$10, )stockquantity=\$11(, )(sku=\$12, )(warehouse_id=\$13, )(conversion_cost=\$14, provider_id=\$15\)/g,
  '$1$2$3$4$5$6$7$8$9$10$11$12$13$14'
);

// Fix 4: Line 643 - Replace i.stockquantity in SELECT
content = content.replace(
  /(i\.stockquantity, i\.stock_reserved, )i\.unit/g,
  '(COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0) as stock_quantity, i.stock_reserved, i.unit'
);

// Fix 5: Line 651 - Replace i.stockquantity
content = content.replace(
  /const stockPool = new Map\(\);\s*\/\/ inputs\.forEach.*?\);/s,
  'const stockPool = new Map();\n            // Use stock_by_warehouse for stock pool\n            const stockPoolRes = await query(\`SELECT input_id, COALESCE(SUM(quantity), 0) as total_stock FROM stock_by_warehouse WHERE empresa_id = $\'1 GROUP BY input_id\', [empresaId]);\n            stockPoolRes.rows.forEach(row => stockPool.set(row.input_id, Number(row.total_stock)));'
);

// Fix 6: Lines 1578, 1695, 1716, 1741 - Replace i.stockquantity in objects
content = content.replace(
  /stock: Number\(i\.stockquantity \|\| 0\),/g,
  'stock: stockPool.get(i.id) || 0,'
);

// Fix 7: Line 1622 - Replace UPDATE with move_stock()
content = content.replace(
  /(stock: Number\(item\.stockquantity \|\| 0\),\s*stock_reserved: Number\(i\.stock_reserved \|\| 0\))/g,
  'stock: stockPool.get(i.id) || 0, stock_reserved: Number(i.stock_reserved || 0)'
);

// Fix 8: Line 2414 - Replace in WHERE clause
content = content.replace(
  /WHERE v\.empresa_id = \$1 AND COALESCE\(v\.stockquantity, 0\) > 0/g,
  'WHERE v.empresa_id = $1 AND COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) > 0'
);

// Fix 9: Lines 2423, 2427 - Replace v.stockquantity in SELECT
content = content.replace(
  /(v\.barcode, v\.colorid, v\.sizeid, )v\.stockquantity(,)/g,
  '$1COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity,'
);

fs.writeFileSync(file, content, 'utf8');
console.log('✅ production.ts fixed');

// Verify build
const { execSync } = require('child_process');
try {
  const output = execSync('npm run build', { cwd: 'server', encoding: 'utf8' });
  console.log('✅ Build successful!');
} catch (err) {
  console.log('❌ Build failed:');
  if (err.stdout) console.log(err.stdout);
}
