-- ACTUALIZACIONES DE BASE DE DATOS PARA VPS - FECHA: ABRIL 2026

-- 1. Soporte de Auditoría de Depósitos Físicos en Ajustes Manuales
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS warehouse_id INTEGER;

-- 2. Integración de Remitos Oficiales AFIP y COT en el TMS
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS afip_remito_number VARCHAR(100);
ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS afip_cae VARCHAR(100);

-- 3. Omnicanalidad y Reglas Estrictas de Venta Múltiple en Locales/Mostrador
ALTER TABLE pointsofsale ADD COLUMN IF NOT EXISTS allow_all_warehouses BOOLEAN DEFAULT false;
ALTER TABLE pointsofsale ADD COLUMN IF NOT EXISTS allowed_warehouses INT[];

-- 4. Reemplazo/Desactivación de Triggers Obsoletos que duplicaban el descuento
DROP TRIGGER IF EXISTS trg_UpdateStock_OnSale ON SaleItems;

-- 5. Agregar warehouse_id a Purchases para trazabilidad de compras
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);
-- Actualizar compras existentes con el depósito por defecto (PT para Producto Terminado)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'purchases' AND column_name = 'warehouse_id') THEN
        UPDATE purchases p
        SET warehouse_id = w.id
        FROM warehouses w
        WHERE p.warehouse_id IS NULL AND p.empresa_id = w.empresa_id AND w.type = 'PT' AND w.is_default = true;
    END IF;
END $$;

-- 6. Corrección de alcance de variable en Notas de Crédito/Débito (sales.ts:753)
-- Se reemplazó referencia inexistente 'saleId' por 'id' (req.params) en la consulta
-- que busca el Punto de Venta original para el re-stock de Notas de Crédito.
-- Esta corrección es a nivel de código TypeScript, no requiere ALTER ni función SQL nueva.
-- Asegurar que el archivo src/routes/sales.ts esté actualizado en la línea 753:
--   ...WHERE s.id = $1', [id]);  -- ANTES: [saleId]

-- RESUMEN FINAL DE MIGRACIONES REQUERIDAS PARA VPS:
-- A) Ejecutar este script SQL completo en la base de datos PostgreSQL.
-- B) Sincronizar los archivos TypeScript actualizados del servidor:
--    - src/routes/sales.ts (fix variable scope en adj-note)
--    - src/routes/inventory.ts (soporte warehouse_id en movimientos)
--    - src/routes/pointOfSale.ts (lógica allow_all_warehouses + allowed_warehouses)
--    - src/routes/products.ts (autogeneración variantes únicas)
--    - src/routes/saleOrders.ts (puente facturación AFIP con bypassStock)
-- C) Sincronizar los componentes del frontend actualizados:
--    - src/components/WarehouseABM.tsx
--    - src/components/StockMovements.tsx
--    - src/components/PointOfSale.tsx
--    - src/components/TMSDashboard.tsx
--    - src/components/PickingApp.tsx
--    - src/components/DriverApp.tsx
--    - src/components/InvoiceImportModal.tsx
--    - src/components/SaleOrders.tsx
-- D) Reiniciar el servicio del servidor (npm run dev o pm2 restart) para aplicar cambios.
