"use strict";
/**
 * Generador de Variantes Matricales (Producto Cartesiano)
 * Este script automatiza la creación de variantes basándose en la configuración del Padre.
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
function generarVariantes(skuPadre, idCurva, idPaleta, db) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            console.log(`Generando variantes para ${skuPadre}...`);
            // 1. Obtener los talles de la curva
            const talles = yield db.query('SELECT ID, Nombre FROM Talles WHERE Curva_ID = $1 ORDER BY Orden', [idCurva]);
            // 2. Obtener los colores de la paleta
            const colores = yield db.query('SELECT ID, Nombre FROM Colores WHERE Paleta_ID = $1', [idPaleta]);
            if (talles.rows.length === 0 || colores.rows.length === 0) {
                console.log('Faltan talles o colores para generar matriz.');
                return;
            }
            // 3. Generar combinación (CROSS JOIN en lógica de aplicación)
            for (const talle of talles.rows) {
                for (const color of colores.rows) {
                    const skuHijo = `${skuPadre}-${color.Nombre.toUpperCase()}-${talle.Nombre.toUpperCase()}`;
                    yield db.query(`
                    INSERT INTO Articulos_Variantes 
                    (SKU_Hijo, SKU_Padre, ID_Talle, ID_Color, Stock_Actual, Stock_Minimo)
                    VALUES ($1, $2, $3, $4, 0, 0)
                    ON CONFLICT (SKU_Hijo) DO NOTHING`, [skuHijo, skuPadre, talle.ID, color.ID]);
                    console.log(`Variante creada: ${skuHijo}`);
                }
            }
            console.log('Generación masiva completada exitosamente.');
        }
        catch (error) {
            console.error('Error en el generador de matriz:', error);
        }
    });
}
module.exports = { generarVariantes };
