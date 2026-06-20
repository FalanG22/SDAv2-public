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
const db_1 = require("../db");
/**
 * Script utilitario para conciliar (igualar) el stock comercial de ventas
 * con las cantidades físicas mapeadas dentro de los pasillos logísticos del WMS.
 */
function conciliarWmsHaciaErp() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            console.log('Iniciando conciliación WMS -> ERP...');
            // 1. Opcional: Actualizar el stock total en "Variants" sumando todas las ubicaciones
            yield (0, db_1.query)(`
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
        }
        catch (error) {
            console.error('Error durante la conciliación:', error);
            process.exit(1);
        }
    });
}
conciliarWmsHaciaErp();
