import { query } from '../db';

/**
 * Script utilitario para conciliar (igualar) el stock comercial de ventas
 * con las cantidades físicas mapeadas dentro de los pasillos logísticos del WMS.
 */
async function conciliarWmsHaciaErp() {
    try {
        console.log('Iniciando conciliación WMS -> ERP...');

        // 1. Opcional: Actualizar el stock total en "Variants" sumando todas las ubicaciones
        await query(`
            WITH wms_stock AS (
                SELECT variant_id, SUM(quantity) as wms_total
                FROM stock_by_location
                GROUP BY variant_id
            )
            UPDATE variants v
            SET stockquantity = COALESCE(w.wms_total, 0)
            FROM wms_stock w
            WHERE v.id = w.variant_id;
        `);
        console.log('✅ Stock general en tabla "variants" ajustado de acuerdo a lo físico en WMS.');

        console.log('🎉 Conciliación finalizada exitosamente.');
        process.exit(0);
    } catch (error) {
        console.error('Error durante la conciliación:', error);
        process.exit(1);
    }
}

conciliarWmsHaciaErp();
