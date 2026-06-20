const fs = require('fs');
const path = require('path');

const routesDir = 'server/src/routes';

// Files to fix
const files = ['articles.ts', 'production.ts', 'prices.ts', 'dashboard.ts', 'public.ts'];

files.forEach(file => {
  const filePath = path.join(routesDir, file);
  console.log(`\n=== Processing ${file} ===`);
  
  let content = fs.readFileSync(filePath, 'utf8');
  let changes = 0;
  
  // 1. Replace v.stockquantity or i.stockquantity with stock_by_warehouse query
  const stockRegex = /(v|i)\.stockquantity/g;
  const matches = content.match(stockRegex);
  if (matches) {
    console.log(`  Found ${matches.length} references to ${matches[0].charAt(0)}.stockquantity`);
    
    // Replace with appropriate stock_by_warehouse query
    content = content.replace(
      /COALESCE\(\(v|i)\.stockquantity(.*?)\)/g,
      "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE $1ariant_id = $1.id), 0)"
    );
    
    content = content.replace(
      /\(v|i\)\.stockquantity\s*-\s*COALESCE\(\(v|i\)\.stock_reserved,\s*0\)\)/g,
      "(COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE $1ariant_id = $1.id), 0) - COALESCE($1.stock_reserved, 0))"
    );
    
    changes++;
  }
  
  // 2. Remove stockquantity from INSERT statements
  content = content.replace(
    /(INSERT INTO (variants|inputs) \([^)]*?)stockquantity,?\s*/g,
    '$1'
  );
  
  // 3. Fix UPDATE statements - use move_stock() for variants
  content = content.replace(
    /UPDATE variants SET stockquantity = stockquantity ([+-]) \$(\d+)/g,
    "SELECT move_stock(empresa_id, id, NULL, $$1, (SELECT get_warehouse_for_pos(empresa_id, id)), NULL, user_id, 'Ajuste', 'Ajuste')"
  );
  
  // 4. Fix UPDATE statements - use move_stock() for inputs
  content = content.replace(
    /UPDATE inputs SET stockquantity = stockquantity ([+-]) \$(\d+)/g,
    "SELECT move_stock(empresa_id, NULL, id, $$1, (SELECT get_warehouse_for_product(empresa_id, type)), NULL, user_id, 'Ajuste', 'Ajuste')"
  );
  
  if (changes > 0 || content !== fs.readFileSync(filePath, 'utf8')) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`  ✓ ${file} updated`);
  } else {
    console.log(`  ⚠️  No changes made to ${file}`);
  }
});

console.log('\n=== VERIFYING BUILD ===');
const { execSync } = require('child_process');
try {
  const output = execSync('npm run build', { cwd: 'server', encoding: 'utf8' });
  console.log('✅ Build successful!');
} catch (err) {
  console.log('❌ Build failed:');
  console.log(err.stdout || err.message);
}
