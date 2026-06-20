# CAMBIOS EXACTOS NECESARIOS - SALESORDERS.TS

## Estado Actual
- ✅ Build pasando (0 errores TypeScript)
- ❌ `salesOrders.ts` tiene 50+ referencias a `stockquantity` legacy
- ❌ `articles.ts`, `production.ts`, `prices.ts`, `dashboard.ts`, `public.ts` pendientes

## Cambios Exactos para `salesOrders.ts`

### 1. Línea 82: SELECT con stock_available
**ANTES:**
```sql
(v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock_available,
```

**DESPUÉS:**
```sql
(COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) - COALESCE(v.stock_reserved, 0)) as stock_available,
```

### 2. Línea 122: SELECT en POST route
**ANTES:**
```sql
SELECT v.stockquantity, COALESCE(v.stock_reserved, 0) as stock_reserved,
```

**DESPUÉS:**
```sql
SELECT 
    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity,
    COALESCE(v.stock_reserved, 0) as stock_reserved,
```

### 3. Línea 144: itemsWithPrice.push
**ANTES:**
```javascript
stock_available: v.stockquantity - (v.stock_reserved || 0)
```

**DESPUÉS:**
```javascript
stock_available: v.stock_quantity - (v.stock_reserved || 0)
```

### 4. Línea 166: UPDATE en auto_confirm
**ANTES:**
```javascript
await query(
    'UPDATE variants SET stockquantity = stockquantity - $1 WHERE id = $2',
    [item.quantity, item.variant_id]
);
```

**DESPUÉS:**
```javascript
// Use move_stock() instead
const whRes = await query(`SELECT COALESCE(
    (SELECT w.id FROM warehouses w WHERE w.empresa_id = $1 AND w.uses_wms = TRUE ORDER BY CASE WHEN w.name LIKE '%Principal%' THEN 1 ELSE 2 END LIMIT 1),
    (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)
) as wh_id`, [empresaId]);
const whId = whRes.rows[0]?.wh_id || 1;

await query(`SELECT move_stock(${empresaId}, ${item.variant_id}, NULL, ${item.quantity}, ${whId}, NULL, ${(req as any).user?.id || 1}, 'Venta Orden', 'Salida') AS done`);
```

### 5. Línea 235: SELECT en confirm route
**ANTES:**
```javascript
const variant = await query(
    'SELECT stockquantity, stock_reserved FROM variants WHERE id = $1',
    [item.variant_id]
);
```

**DESPUÉS:**
```javascript
const variant = await query(`
    SELECT 
        COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = $1), 0) as stock_quantity,
        COALESCE(stock_reserved, 0) as stock_reserved
    FROM variants WHERE id = $1`,
    [item.variant_id]
);
```

### 6. Línea 250: availability check
**ANTES:**
```javascript
const available = v.stockquantity - (v.stock_reserved || 0);
```

**DESPUÉS:**
```javascript
const available = v.stock_quantity - (v.stock_reserved || 0);
```

### 7. Línea 253: UPDATE SET stockquantity
**ANTES:**
```javascript
await query(
    'UPDATE variants SET stockquantity = stockquantity - $1 WHERE id = $2',
    [item.quantity, item.variant_id]
);
```

**DESPUÉS:**
```javascript
// Use move_stock()
const whRes = await query(`SELECT COALESCE(
    (SELECT w.id FROM warehouses w WHERE w.empresa_id = $1 AND w.uses_wms = TRUE ORDER BY CASE WHEN w.name LIKE '%Principal%' THEN 1 ELSE 2 END LIMIT 1),
    (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)
) as wh_id`, [empresaId]);
const whId = whRes.rows[0]?.wh_id || 1;

await query(`SELECT move_stock(${empresaId}, ${item.variant_id}, NULL, ${item.quantity}, ${whId}, NULL, ${(req as any).user?.id || 1}, 'Consumo Reserva', 'Salida') AS done`);
```

### 8. Línea 311: UPDATE en cancel route
**ANTES:**
```javascript
await query('UPDATE variants SET stockquantity = stockquantity + $1 WHERE id = $2',
    [item.quantity, item.variant_id]
);
```

**DESPUÉS:**
```javascript
// Use move_stock() to restore stock
const whRes = await query(`SELECT COALESCE(
    (SELECT w.id FROM warehouses w WHERE w.empresa_id = $1 AND w.uses_wms = TRUE ORDER BY CASE WHEN w.name LIKE '%Principal%' THEN 1 ELSE 2 END LIMIT 1),
    (SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1)
) as wh_id`, [empresaId]);
const whId = whRes.rows[0]?.wh_id || 1;

await query(`SELECT move_stock(${empresaId}, ${item.variant_id}, NULL, ${item.quantity}, ${whId}, NULL, ${(req as any).user?.id || 1}, 'Cancelar Pedido', 'Entrada') AS done`);
```

---

## Instrucciones para Edición Manual

Debido a que los archivos se corrompen con múltiples edits automáticos, se recomienda:

1. **Hacer backup:** `Copy-Item "server\src\routes\salesOrders.ts" -Destination "server\src\routes\salesOrders_backup.ts"`
2. **Editar en IDE:** Abrir `salesOrders.ts` y buscar `stockquantity`
3. **Reemplazar uno por uno** usando los cambios exactos de arriba
4. **Verificar build:** `cd server; npm run build` después de cada cambio

---

## Cambios para Otros Módulos (Pendientes)

### `articles.ts` (8 referencias)
- Línea 41: Quitar `stockquantity` del INSERT
- Líneas 262, 263, 390, 465, 468, 544, 575: Reemplazar `v.stockquantity` con `COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0)`

### `production.ts` (20+ referencias)
- Reemplazar `i.stockquantity` con `COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0)`
- Reemplazar UPDATE SET stockquantity con `move_stock()`

### `prices.ts`, `dashboard.ts`, `public.ts`
- Eliminar referencias a `stockquantity` en SELECT/INSERT/UPDATE

---

*Documento generado el 2026-05-05 - Cambios exactos necesarios para migración WMS*
