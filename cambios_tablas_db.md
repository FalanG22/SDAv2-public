# Cambios en Tablas de Base de Datos - 2026-05-05

## Tablas Afectadas

### 1. `variants`
**Cambios realizados:**
- Campo `stockquantity` puesto en **0** para todas las variantes (170 variantes)
- Eliminada toda referencia a `v.stockquantity` en consultas SQL
- Reemplazado por: `COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0)`

**Consultas actualizadas:**
```sql
-- ANTES (legacy):
SELECT v.stockquantity, COALESCE(v.stock_reserved, 0) as stock_reserved
FROM variants v WHERE v.id = $1

-- AHORA (WMS):
SELECT 
    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id), 0) as stock_quantity,
    COALESCE(v.stock_reserved, 0) as stock_reserved
FROM variants v WHERE v.id = $1
```

### 2. `inputs`
**Cambios realizados:**
- Campo `stockquantity` puesto en **0** para todos los insumos (8 insumos)
- Eliminadas referencias a `i.stockquantity` en consultas
- Reemplazado por: `COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id), 0)`

### 3. `stock_by_warehouse` (Tabla Central WMS)
**Estado actual:**
- **5 almacenes** con stock registrado
- **27 registros** totales
- **3067 unidades** totales distribuidas

**Almacenes con stock:**
1. Almacén Central (Prod. Terminados) - 5389 u.
2. Almacén Externo (Sin WMS) - 100 u.
3. Almacén Principal (Materia Prima) - -2389 u. (¡Stock negativo!)
4. Depósito Principal (Auto-Creado) - 170 u.
5. Depósito Producción (WIP) - -203 u. (¡Stock negativo!)

### 4. `warehouse_locations` (Ubicaciones Físicas WMS)
**Cambios realizados:**
- Creadas **90 nuevas ubicaciones** (10 por almacén WMS)
- Código: `PA-C1-L1` (Pasillo A, Col 1, Nivel 1)

**Coordenadas:**
- `x_coord`: Columna (0-based, mostrar +1)
- `y_coord`: Pasillo (0=A, 1=B, 2=C...)
- `z_coord`: Nivel (0, 1, 2...)

### 5. `stock_by_location` (Stock Físico)
**Estado actual:**
- **13 ubicaciones** con stock asignado
- **383 unidades** ubicadas físicamente

---

## Funciones PostgreSQL Creadas/Actualizadas

### `get_warehouse_for_product(empresa_id, product_type)`
**Propósito:** Devuelve el warehouse_id según el tipo de producto.
```sql
SELECT get_warehouse_for_product(1, 'PT'); -- Devuelve ID de Almacén Central (PT)
SELECT get_warehouse_for_product(1, 'MP'); -- Devuelve ID de Almacén Principal (MP)
```

### `get_warehouse_for_pos(empresa_id, variant_id)`
**Propósito:** Busca el almacén donde está ubicado un SKU para el POS.
- Busca primero en `stock_by_location` (WMS físico)
- Si no encuentra, usa `get_warehouse_for_product()` por tipo
- **NO** usa `variants.stockquantity` (ya está en 0)

### `move_stock()`
**Propósito:** Maneja entradas/salidas de stock en WMS.
```sql
SELECT move_stock(empresa_id, variant_id, input_id, quantity, warehouse_id, location_id, user_id, reason, type) AS done;
```

---

## Scripts de Migración Ejecutados

| Script | Propósito | Estado |
|--------|-----------|--------|
| `eliminate_legacy_stock.js` | Poner stock legacy en 0 | ✅ Ejecutado |
| `migrate_external_warehouse.js` | Crear Almacén Externo (Sin WMS) | ✅ Ejecutado |
| `sync_stock.sql` | Sincronizar stock a `stock_by_warehouse` | ✅ Ejecutado |
| `generar_ubicaciones.js` | Crear ubicaciones físicas WMS | ✅ Ejecutado |
| `asignar_stock_simple.js` | Asignar stock a ubicaciones | ✅ Ejecutado |
| `buscar_sin_ubicacion.js` | Encontrar items sin ubicar | ✅ Ejecutado |

---

## Módulos Corregidos

| Módulo | Estado | Cambios Realizados |
|--------|--------|-------------------|
| **purchases.ts** | ✅ | `move_stock()` implementado, sin casts de tipo |
| **sales.ts** | ✅ | Usa `stock_by_warehouse` en línea 106 |
| **salesOrders.ts** | ❌ Pendiente | 50+ refs a `stockquantity` legacy |
| **articles.ts** | ❌ Pendiente | INSERT/UPDATE con `stockquantity` |
| **production.ts** | ❌ Pendiente | Manejo de `inputs.stockquantity` |
| **inventory.ts** | ✅ | Endpoints WMS funcionando |
| **prices.ts** | ❌ Pendiente | UPDATE con `stockquantity` |
| **dashboard.ts** | ❌ Pendiente | Consultas legacy |
| **public.ts** | ❌ Pendiente | Consultas legacy |

---

## Notas Importantes

1. **Stock negativo detectado:**
   - Almacén Principal (Materia Prima): -2389 u.
   - Depósito Producción (WIP): -203 u.
   - **Acción requerida:** Investigar por qué hay stock negativo y corregir.

2. **Stock sin ubicar:**
   - Aunque se asignaron 13 items, hay más en el sistema
   - Usar `buscar_sin_ubicacion.js` periódicamente
   - Seguir flujo de rescate de `guia.md` sección 4

3. **Reservas lógicas:**
   - `stock_reserved` en `variants`/``inputs` es VÁLIDO
   - NO es stock real, es una reserva lógica para ventas
   - El stock real está en `stock_by_warehouse`

---

*Documento generado el 2026-05-05 tras migración a arquitectura WMS exclusiva.*
