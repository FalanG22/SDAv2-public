import { query } from '../db';

/**
 * Determines the best warehouse for an inventory intake (Purchase, Receipt, etc.)
 * Logic:
 * 1. If the company has a warehouse marked as WMS-enabled, use the 'Principal' one or the first one.
 * 2. If no WMS warehouse exists, use the one marked as 'default'.
 * 3. Fallback to any available warehouse for that company.
 * 4. Absolute fallback to ID 1 (should be avoided by ensuring data integrity).
 */
export async function getWarehouseForIntake(empresaId: number): Promise<number> {
    try {
        const result = await query(`
            SELECT id FROM warehouses 
            WHERE empresa_id = $1 
            ORDER BY 
                is_default DESC,
                uses_wms DESC,
                CASE WHEN name ILIKE '%Principal%' OR name ILIKE '%Principal%' THEN 1 ELSE 2 END,
                id ASC
            LIMIT 1
        `, [empresaId]);

        if (result.rows.length > 0) {
            return result.rows[0].id;
        }

        const fallbackResult = await query(`SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1`, [empresaId]);
        if (fallbackResult.rows.length > 0) {
            return fallbackResult.rows[0].id;
        }

        return 1;
    } catch (error) {
        console.error('[WAREHOUSE HELPER ERROR]:', error);
        return 1;
    }
}

/**
 * Returns the first warehouse of a given type for an empresa.
 * Falls back to getWarehouseForIntake if none found.
 */
export async function getWarehouseByType(empresaId: number, type: string): Promise<number> {
    try {
        const result = await query(`
            SELECT id FROM warehouses 
            WHERE empresa_id = $1 AND type = $2
            ORDER BY is_default DESC, uses_wms DESC, id ASC
            LIMIT 1
        `, [empresaId, type]);
        if (result.rows.length > 0) return result.rows[0].id;
    } catch (e) {
        console.error('[WAREHOUSE HELPER] Error in getWarehouseByType:', e);
    }
    return getWarehouseForIntake(empresaId);
}
