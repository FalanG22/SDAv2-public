"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWarehouseForIntake = getWarehouseForIntake;
exports.getWarehouseByType = getWarehouseByType;
const db_1 = require("../db");
/**
 * Determines the best warehouse for an inventory intake (Purchase, Receipt, etc.)
 * Logic:
 * 1. If the company has a warehouse marked as WMS-enabled, use the 'Principal' one or the first one.
 * 2. If no WMS warehouse exists, use the one marked as 'default'.
 * 3. Fallback to any available warehouse for that company.
 * 4. Absolute fallback to ID 1 (should be avoided by ensuring data integrity).
 */
function getWarehouseForIntake(empresaId) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const result = yield (0, db_1.query)(`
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
            const fallbackResult = yield (0, db_1.query)(`SELECT id FROM warehouses WHERE empresa_id = $1 LIMIT 1`, [empresaId]);
            if (fallbackResult.rows.length > 0) {
                return fallbackResult.rows[0].id;
            }
            return 1;
        }
        catch (error) {
            console.error('[WAREHOUSE HELPER ERROR]:', error);
            return 1;
        }
    });
}
/**
 * Returns the first warehouse of a given type for an empresa.
 * Falls back to getWarehouseForIntake if none found.
 */
function getWarehouseByType(empresaId, type) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const result = yield (0, db_1.query)(`
            SELECT id FROM warehouses 
            WHERE empresa_id = $1 AND type = $2
            ORDER BY is_default DESC, uses_wms DESC, id ASC
            LIMIT 1
        `, [empresaId, type]);
            if (result.rows.length > 0)
                return result.rows[0].id;
        }
        catch (e) {
            console.error('[WAREHOUSE HELPER] Error in getWarehouseByType:', e);
        }
        return getWarehouseForIntake(empresaId);
    });
}
