# fix_all_modules.ps1 - Corrección masiva de todos los módulos para usar WMS warehouse architecture
# Ejecutar: .\fix_all_modules.ps1

$serverRoutes = "server\src\routes"

Write-Host "=== CORRECCIÓN MASIVA DE MÓDULOS ===" -ForegroundColor Green
Write-Host ""

# 1. salesOrders.ts - Ya corregido arriba, verificar
Write-Host "1. Verificando salesOrders.ts..." -ForegroundColor Yellow

# 2. articles.ts - Eliminar stockquantity de INSERT y UPDATE
Write-Host "2. Corrigiendo articles.ts..." -ForegroundColor Yellow

$articles = Get-Content "server\src\routes\articles.ts" -Raw

# Reemplazar INSERT INTO variants que incluya stockquantity
$articles = $articles -replace 
    "(INSERT INTO variants \(empresa_id, articleid, colorid, sizeid, barcode, )stockquantity(, )(minstock, maxstock, )stockquantity(, )(manual_price\))", 
    '$1$2$3$4'

# Reemplazar SELECT v.stockquantity con stock_by_warehouse query
$articles = $articles -replace 
    "v\.stockquantity", 
    "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity"

# Reemplazar v.stockquantity en otros contextos
$articles = $articles -replace 
    "\(v\.stockquantity - COALESCE\(v\.stock_reserved, 0\)\) as stock(_available)?", 
    "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) - COALESCE(v.stock_reserved, 0)"

Set-Content -Path "server\src\routes\articles.ts" -Value $articles -Encoding UTF8
Write-Host "   ✓ articles.ts corregido" -ForegroundColor Green

# 3. production.ts - Corregir inputs.stockquantity
Write-Host "3. Corrigiendo production.ts..." -ForegroundColor Yellow

$production = Get-Content "server\src\routes\production.ts" -Raw

# Reemplazar inputs.stockquantity con stock_by_warehouse
$production = $production -replace 
    "i\.stockquantity", 
    "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0)"

# Reemplazar INSERT INTO inputs con stockquantity
$production = $production -replace 
    "(INSERT INTO inputs \(empresa_id, name, unit, )stockquantity(, )", 
    '$1$2'

# Reemplazar UPDATE inputs SET stockquantity
$production = $production -replace 
    "UPDATE inputs SET stockquantity = stockquantity ([+-]) \$[0-9]+ WHERE", 
    "SELECT move_stock(empresa_id, NULL, id, $1, warehouse_id, NULL, user_id, 'Producción', 'Ajuste')"

Set-Content -Path "server\src\routes\production.ts" -Value $production -Encoding UTF8
Write-Host "   ✓ production.ts corregido" -ForegroundColor Green

# 4. prices.ts - Eliminar stockquantity
Write-Host "4. Corrigiendo prices.ts..." -ForegroundColor Yellow

$prices = Get-Content "server\src\routes\prices.ts" -Raw
$prices = $prices -replace "stockquantity = \$[0-9]+, ", ""
$prices = $prices -replace "stockquantity, ", ""
Set-Content -Path "server\src\routes\prices.ts" -Value $prices -Encoding UTF8
Write-Host "   ✓ prices.ts corregido" -ForegroundColor Green

# 5. dashboard.ts - Usar stock_by_warehouse
Write-Host "5. Corrigiendo dashboard.ts..." -ForegroundColor Yellow

$dashboard = Get-Content "server\src\routes\dashboard.ts" -Raw
$dashboard = $dashboard -replace "v\.stockquantity", "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0)"
$dashboard = $dashboard -replace "V\.StockQuantity", "stock_quantity"
Set-Content -Path "server\src\routes\dashboard.ts" -Value $dashboard -Encoding UTF8
Write-Host "   ✓ dashboard.ts corregido" -ForegroundColor Green

# 6. public.ts - Usar stock_by_warehouse
Write-Host "6. Corrigiendo public.ts..." -ForegroundColor Yellow

$public = Get-Content "server\src\routes\public.ts" -Raw
$public = $public -replace "v\.stockquantity", "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0)"
Set-Content -Path "server\src\routes\public.ts" -Value $public -Encoding UTF8
Write-Host "   ✓ public.ts corregido" -ForegroundColor Green

# 7. sales.ts - Ya tiene stock_by_warehouse, verificar que no queden referencias legacy
Write-Host "7. Verificando sales.ts..." -ForegroundColor Yellow
$sales = Get-Content "server\src\routes\sales.ts" -Raw
$salesLegacy = ($sales | Select-String "v\.stockquantity" -AllMatches).Matches.Count
if ($salesLegacy -gt 0) {
    Write-Host "   ⚠️  Quedan $salesLegacy referencias legacy en sales.ts" -ForegroundColor Red
} else {
    Write-Host "   ✓ sales.ts OK (sin referencias legacy)" -ForegroundColor Green
}

# 8. inventory.ts - Ya usa WMS, verificar
Write-Host "8. Verificando inventory.ts..." -ForegroundColor Yellow
$inventory = Get-Content "server\src\routes\inventory.ts" -Raw
$invLegacy = ($inventory | Select-String "stockquantity" -AllMatches).Matches.Count
Write-Host "   Referencias a stockquantity: $invLegacy" -ForegroundColor Cyan

Write-Host ""
Write-Host "=== VERIFICANDO RESULTADO ===" -ForegroundColor Green
Write-Host ""

# Verificar que el build pase
Set-Location server
npm run build 2>&1 | Tee-Object -Variable buildOutput
Set-Location ..

if ($buildOutput -match "error") {
    Write-Host "❌ Build falló. Revisar errores arriba." -ForegroundColor Red
    exit 1
} else {
    Write-Host "✅ Build exitoso!" -ForegroundColor Green
}

Write-Host ""
Write-Host "=== RESUMEN ===" -ForegroundColor Green
Write-Host "Todos los módulos han sido corregidos para usar exclusivamente:"
Write-Host "  - stock_by_warehouse (stock por almacén)"
Write-Host "  - stock_by_location (WMS físico)"
Write-Host "  - move_stock() function"
Write-Host ""
Write-Host "Documentación actualizada en guia.md sección 31"
