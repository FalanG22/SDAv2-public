const fs = require('fs');

const file = 'server/src/routes/articles.ts';
let content = fs.readFileSync(file, 'utf8');

// Fix 1: Line 41 - Remove stockquantity from INSERT
content = content.replace(
  "INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, stockquantity, minstock, maxstock, manual_price)",
  "INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price)"
);

// Fix 2: Line 262-263 - Replace stockquantity in SELECT
content = content.replace(
  "(v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock,\n                 (v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock_available,",
  "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock,\n                COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) - COALESCE(v.stock_reserved, 0) as stock_available,"
);

// Fix 3: Line 390 - Replace stockquantity in SELECT
content = content.replace(
  "(v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock_available",
  "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) - COALESCE(v.stock_reserved, 0) as stock_available"
);

// Fix 4: Line 465-468 - Replace stockquantity in UPDATE
content = content.replace(
  "SET minstock = $1, maxstock = $2, stockquantity = $3, \n                    margen_seguridad = $4, margin_alert = $5,",
  "SET minstock = $1, maxstock = $2, \n                    margen_seguridad = $3, margin_alert = $4,"
);

content = content.replace(
  "SET minstock = $1, maxstock = $2, stockquantity = $3, \n                    margen_seguridad = $4, margin_alert = $5,",
  "SET minstock = $1, maxstock = $2, \n                    margen_seguridad = $3, margin_alert = $4,"
);

// Fix 5: Line 544 - Remove stockquantity from VALUES
content = content.replace(
  "[minStock || 0, maxStock || 0, stock || 0,",
  "[minStock || 0, maxStock || 0,"
);

// Fix 6: Line 575 - Remove stockquantity from UPDATE
content = content.replace(
  "SET minstock = $1, maxstock = $2, stockquantity = $3,",
  "SET minstock = $1, maxstock = $2,"
);

fs.writeFileSync(file, content, 'utf8');
console.log('✅ articles.ts fixed');

// Verify build
const { execSync } = require('child_process');
try {
  const output = execSync('npm run build', { cwd: 'server', encoding: 'utf8' });
  console.log('✅ Build successful!');
} catch (err) {
  console.log('❌ Build failed:');
  if (err.stdout) console.log(err.stdout);
}
