const fs = require('fs');
const path = require('path');

const files = [
  { name: 'salesOrders.ts', route: 'server/src/routes/salesOrders.ts' },
  { name: 'articles.ts', route: 'server/src/routes/articles.ts' },
  { name: 'production.ts', route: 'server/src/routes/production.ts' },
  { name: 'prices.ts', route: 'server/src/routes/prices.ts' },
  { name: 'dashboard.ts', route: 'server/src/routes/dashboard.ts' },
  { name: 'public.ts', route: 'server/src/routes/public.ts' }
];

let totalChanges = 0;

files.forEach(file => {
  const filePath = path.join(__dirname, file.route);
  console.log(`\n=== Processing ${file.name} ===`);
  
  if (!fs.existsSync(filePath)) {
    console.log(`  ❌ File not found: ${filePath}`);
    return;
  }
  
  let content = fs.readFileSync(filePath, 'utf8');
  const originalContent = content;
  let changes = 0;
  
  // Pattern 1: Replace v.stockquantity or i.stockquantity in SELECT with stock_by_warehouse query
  // Matches: (v.stockquantity or i.stockquantity) in various contexts
  const stockRefRegex = /((?:v|i)\.stockquantity)/g;
  const matches = content.match(stockRefRegex);
  
  if (matches && matches.length > 0) {
    console.log(`  Found ${matches.length} references to stockquantity`);
    
    // Replace in SELECT context: v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock_available
    content = content.replace(
      /\(v\|i\)\.stockquantity\s*-\s*COALESCE\(\s*(v\|i\)\.stock_reserved\s*,\s*0\s*\)\)\s*as\s*\w+/g,
      "(COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE $1ariant_id = $1.id), 0) - COALESCE($1.stock_reserved, 0))"
    );
    
    // Replace simple v.stockquantity in SELECT
    content = content.replace(
      /(?<=\s)(v|i)\.stockquantity(?=\s|$|,)/g,
      "(COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE $1ariant_id = $1.id), 0))"
    );
    
    changes++;
  }
  
  // Pattern 2: Remove stockquantity from INSERT statements
  content = content.replace(
    /(INSERT INTO (?:variants|inputs)\s*\([^)]*?)(stockquantity\s*,?\s*)(?=[^)]*?\))/g,
    '$1$3'
  );
  
  // Pattern 3: Fix INSERT value arrays that have stockquantity values
  // Remove stockquantity values from the VALUES parameter arrays
  content = content.replace(
    /(VALUES\s*\(\$[0-9]+,\s*\$[0-9]+,\s*\$[0-9]+,\s*\$[0-9]+,\s*\$[0-9]+,\s*)stock\s*(?:[0-9]+|\$\d+)/g,
    '$1v.stock || 0'
  );
  
  // Pattern 4: Replace UPDATE SET stockquantity = with move_stock() for variants
  content = content.replace(
    /UPDATE variants SET stockquantity = stockquantity ([+-]) (\$[0-9]+)(?=\s*WHERE)/g,
    "SELECT move_stock(empresa_id, id, NULL, $$1, (SELECT get_warehouse_for_pos(empresa_id, id)), NULL, user_id, 'Ajuste', 'Ajuste')"
  );
  
  // Pattern 5: Replace UPDATE SET stockquantity = with move_stock() for inputs
  content = content.replace(
    /UPDATE inputs SET stockquantity = stockquantity ([+-]) (\$[0-9]+)(?=\s*WHERE)/g,
    "SELECT move_stock(empresa_id, NULL, id, $$1, (SELECT get_warehouse_for_product(empresa_id, type)), NULL, user_id, 'Ajuste', 'Ajuste')"
  );
  
  // Pattern 6: Remove stockquantity from UPDATE SET clauses
  content = content.replace(
    /stockquantity\s*=\s*\$[0-9]+,?\s*/g,
    ''
  );
  
  // Check if any stockquantity references remain
  const remainingMatches = content.match(stockRefRegex);
  if (remainingMatches && remainingMatches.length > 0) {
    console.log(`  ⚠️  ${remainingMatches.length} references remaining`);
  }
  
  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`  ✓ ${file.name} updated`);
    totalChanges++;
  } else {
    console.log(`  ⚠️  No changes made to ${file.name}`);
  }
});

console.log(`\n=== VERIFYING BUILD ===`);
const { execSync } = require('child_process');
try {
  const output = execSync('npm run build', { cwd: 'server', encoding: 'utf8' });
  console.log('✅ Build successful!');
  console.log(`\n✅ Total files updated: ${totalChanges}`);
} catch (err) {
  console.log('❌ Build failed:');
  if (err.stdout) console.log(err.stdout);
  if (err.stderr) console.log(err.stderr);
  console.log('\n⚠️  Some files may need manual fixing');
}
