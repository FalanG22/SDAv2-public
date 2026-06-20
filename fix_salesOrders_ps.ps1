# fix_salesOrders_ps.ps1 - Fix exact strings in salesOrders.ts
# Run: .\fix_salesOrders_ps.ps1

$filePath = "server\src\routes\salesOrders.ts"
$content = Get-Content $filePath -Raw

Write-Host "=== Fixing salesOrders.ts ===" -ForegroundColor Green

# Fix 1: Line 82 - stock_available in GET /:id
$old1 = "(v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock_available,"
$new1 = "COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) - COALESCE(v.stock_reserved, 0)) as stock_available,"
if ($content.Contains($old1)) {
    $content = $content.Replace($old1, $new1)
    Write-Host "  ✓ Fix 1 applied (line 82)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 1 not found" -ForegroundColor Yellow
}

# Fix 2: Lines 122-123 - SELECT in POST route
$old2 = "`SELECT v.stockquantity, COALESCE(v.stock_reserved, 0) as stock_reserved,"
$new2 = "`SELECT 
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity,
                    COALESCE(v.stock_reserved, 0) as stock_reserved,"
if ($content.Contains($old2)) {
    $content = $content.Replace($old2, $new2)
    Write-Host "  ✓ Fix 2 applied (lines 122-123)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 2 not found" -ForegroundColor Yellow
}

# Fix 3: Line 144 - stock_available in POST route
$old3 = "stock_available: v.stockquantity - (v.stock_reserved || 0)"
$new3 = "stock_available: v.stock_quantity - (v.stock_reserved || 0)"
if ($content.Contains($old3)) {
    $content = $content.Replace($old3, $new3)
    Write-Host "  ✓ Fix 3 applied (line 144)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 3 not found" -ForegroundColor Yellow
}

# Fix 4: Line 166 - UPDATE in POST route (auto_confirm)
$old4 = "'UPDATE variants SET stockquantity = stockquantity - `$1' WHERE id = `$2',"
$new4 = "`SELECT move_stock(` + [char]36 + '{empresaId}, ' + [char]36 + '{item.variant_id}, NULL, ' + [char]36 + '{item.quantity}, (SELECT get_warehouse_for_pos(' + [char]36 + '{empresaId}, ' + [char]36 + '{item.variant_id})), NULL, ' + [char]36 + '{(req as any).user?.id || 1}, ''Venta Orden'', ''Salida'') AS done`"
if ($content.Contains($old4)) {
    $content = $content.Replace($old4, $new4)
    Write-Host "  ✓ Fix 4 applied (line 166)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 4 not found" -ForegroundColor Yellow
}

# Fix 5: Lines 232-233 - SELECT in confirm route
$old5 = "'SELECT stockquantity, stock_reserved FROM variants WHERE id = `$1',"
$new5 = "'SELECT 
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = `$1), 0) as stock_quantity,
                    COALESCE(stock_reserved, 0) as stock_reserved 
                FROM variants WHERE id = `$1',"
if ($content.Contains($old5)) {
    $content = $content.Replace($old5, $new5)
    Write-Host "  ✓ Fix 5 applied (lines 232-233)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 5 not found" -ForegroundColor Yellow
}

# Fix 6: Line 237 - available check
$old6 = "const available = v.stockquantity - (v.stock_reserved || 0);"
$new6 = "const available = v.stock_quantity - (v.stock_reserved || 0);"
if ($content.Contains($old6)) {
    $content = $content.Replace($old6, $new6)
    Write-Host "  ✓ Fix 6 applied (line 237)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 6 not found" -ForegroundColor Yellow
}

# Fix 7: Lines 248-250 - UPDATE in confirm route
$old7 = "'UPDATE variants SET 
                    stock_reserved = GREATEST(0, stock_reserved - `$1),
                    stockquantity = stockquantity - `$1 
                WHERE id = `$2'"
$new7 = "'UPDATE variants SET 
                    stock_reserved = GREATEST(0, stock_reserved - `$1)
                WHERE id = `$2';
            
            // Use move_stock() to deduct from warehouse
            const whRes = await query(`SELECT COALESCE(
                (SELECT w.id FROM warehouses w WHERE w.empresa_id = `$1 AND w.uses_wms = TRUE ORDER BY CASE WHEN w.name LIKE ''%Principal%'' THEN 1 ELSE 2 END LIMIT 1),
                (SELECT id FROM warehouses WHERE empresa_id = `$1 LIMIT 1)
            ) as wh_id`, [empresaId]);
            const whId = whRes.rows[0]?.wh_id || 1;
            
            await query(`SELECT move_stock(` + [char]36 + '{empresaId}, ' + [char]36 + '{item.variant_id}, NULL, ' + [char]36 + '{item.quantity}, ' + [char]36 + '{whId}, NULL, ' + [char]36 + '{(req as any).user?.id || 1}, ''Consumo Reserva'', ''Salida'') AS done`);"
if ($content.Contains($old7)) {
    $content = $content.Replace($old7, $new7)
    Write-Host "  ✓ Fix 7 applied (lines 248-250)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 7 not found" -ForegroundColor Yellow
}

# Fix 8: Line 311 - UPDATE in cancel route
$old8 = "'UPDATE variants SET stockquantity = stockquantity + `$1' WHERE id = `$2',"
$new8 = "`SELECT move_stock(` + [char]36 + '{empresaId}, ' + [char]36 + '{item.variant_id}, NULL, ' + [char]36 + '{item.quantity}, (SELECT get_warehouse_for_pos(' + [char]36 + '{empresaId}, ' + [char]36 + '{item.variant_id})), NULL, ' + [char]36 + '{(req as any).user?.id || 1}, ''Cancelar Pedido'', ''Entrada'') AS done`"
if ($content.Contains($old8)) {
    $content = $content.Replace($old8, $new8)
    Write-Host "  ✓ Fix 8 applied (line 311)" -ForegroundColor Green
} else {
    Write-Host "  ⚠️  Fix 8 not found" -ForegroundColor Yellow
}

# Save the file
Set-Content -Path $filePath -Value $content -Encoding UTF8
Write-Host "`n✅ File saved: $filePath" -ForegroundColor Green

# Verify build
Write-Host "`n=== Verifying Build ===" -ForegroundColor Green
Set-Location server
$buildOutput = npm run build 2>&1 | Tee-Object
Set-Location ..

if ($buildOutput -match "error") {
    Write-Host "❌ Build failed!" -ForegroundColor Red
    Write-Host $buildOutput -ForegroundColor Red
} else {
    Write-Host "✅ Build successful!" -ForegroundColor Green
}
