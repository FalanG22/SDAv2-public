# ANÁLISIS DE MÓDULOS QUE MANEJAN STOCK
## Basado en guia.md - Arquitectura WMS

### PROBLEMA DETECTADO:
Se encontraron **50+ referencias** a `variants.stockquantity` e `inputs.stockquantity` en:
- sales.ts
- salesOrders.ts  
- articles.ts
- production.ts
- inventory.ts
- prices.ts
- dashboard.ts
- public.ts

### SOLUCIÓN REQUERIDA:
Todo módulo debe usar **EXCLUSIVAMENTE**:
1. `stock_by_warehouse` (para stock por almacén)
2. `stock_by_location` (para ubicación física WMS)
3. Funciones `get_warehouse_for_product()` y `move_stock()`

---

## MÓDULOS A CORREGIR:

### 1. sales.ts ✅ (YA CORREGIDO)
- Ya usa `stock_by_warehouse` en línea 106
- Verificar que no use `v.stockquantity` legacy

### 2. salesOrders.ts ❌ (PENDIENTE)
Referencias encontradas:
- Línea 91: `(v.stockquantity - COALESCE(v.stock_reserved, 0)) as stock_available`
- Línea 131: `SELECT v.stockquantity, COALESCE(v.stock_reserved, 0)`
- Línea 155: `stock_available: v.stockquantity - (v.stock_reserved || 0)`
- Línea 179: `UPDATE variants SET stockquantity = stockquantity - $1`
- Línea 251: `UPDATE variants SET stock_reserved = stock_reserved + $1`

**Cambios necesarios:**
- Cambiar consultas a usar `SELECT COALESCE(SUM(quantity), 0) FROM stock_by_warehouse WHERE variant_id = v.id`
- Cambiar descuentos a usar `move_stock()` function
- Mantener `stock_reserved` solo para reservas lógicas (no es stock real)

### 3. articles.ts ❌ (PENDIENTE)
Referencias:
- Línea 66, 321, 322, 449, 528, 531, 632, 668, 685

**Cambios necesarios:**
- Al crear variante: NO insertar `stockquantity` (dejar que sea 0 en DB)
- Al consultar stock: usar `stock_by_warehouse`
- Al actualizar stock: usar `move_stock()` o actualizar `stock_by_warehouse` directamente

### 4. production.ts ❌ (PENDIENTE)
Referencias con `inputs.stockquantity`:
- Línea 64, 90, 93, 107, 110, 643, 651, 1374, 1564, etc.

**Cambios necesarios:**
- Al crear input: NO insertar `stockquantity` legacy
- Al consultar stock: usar `stock_by_warehouse WHERE input_id = i.id`
- Al descontar stock: usar `move_stock()` o actualizar `stock_by_warehouse`

### 5. inventory.ts ✅ (YA CORREGIDO)
- Tiene endpoints `/item-locations` y `/locations` que usan WMS
- Usa `get_warehouse_for_product()` function

### 6. prices.ts ❌ (PENDIENTE)
- Línea 141: `UPDATE variants SET ... stockquantity = $3 ...`

### 7. dashboard.ts ❌ (PENDIENTE)
- Línea 35: `V.StockQuantity as stockquantity`
- Línea 44: `SUM(v.stockquantity)`

### 8. public.ts ❌ (PENDIENTE)
- Línea 36: `COALESCE(v.stockquantity, 0) as total_stock`

---

## FUNCIONES YA CREADAS:

1. **`get_warehouse_for_product(empresa_id, product_type)`** ✅
   - Devuelve warehouse_id según tipo (PT, MP, WIP, SE)
   - Creada en db.ts auto-patch

2. **`get_warehouse_for_pos(empresa_id, variant_id)`** ✅
   - Busca en `stock_by_warehouse` primero
   - Fallback a `get_warehouse_for_product()`
   - Actualizada para ignorar stock legacy

3. **`move_stock()`** ✅
   - Función PostgreSQL que maneja movimientos
   - Usar para entradas/salidas en WMS

---

## TAREAS PENDIENTES:

1. ❌ Corregir `salesOrders.ts` (usar stock_by_warehouse)
2. ❌ Corregir `articles.ts` (eliminar stockquantity legacy)
3. ❌ Corregir `production.ts` (usar stock_by_warehouse para inputs)
4. ❌ Corregir `prices.ts` (eliminar stockquantity)
5. ❌ Corregir `dashboard.ts` (usar stock_by_warehouse)
6. ❌ Corregir `public.ts` (usar stock_by_warehouse)
7. ❌ Actualizar `guia.md` con nueva arquitectura

---

## NOTAS IMPORTANTES:

- **Legacy fields son solo para migración**: `variants.stockquantity` e `inputs.stockquantity` deben quedar en 0
- **Fuente de verdad**: `stock_by_warehouse` es la única tabla válida para stock por almacén
- **WMS físico**: `stock_by_location` para ubicaciones exactas (coordenadas X,Y,Z)
- **Reservas**: `stock_reserved` en variants/inputs es válido para reservas lógicas, pero NO es stock real
- **Logística**: Seguir `guia.md` sección 4 para items sin ubicar ("SIN UBICACIÓN")

---

## SCRIPT PARA VERIFICAR CORRECCIONES:

```bash
# Buscar referencias legacy
grep -r "stockquantity" server/src/routes/*.ts

# Verificar que stock_by_warehouse tiene datos
node -e "const { query } = require('./server/dist/db'); query('SELECT COUNT(*) as total FROM stock_by_warehouse').then(r => console.log('Stock by warehouse records:', r.rows[0].total))"
```

Generado: 2026-05-05
