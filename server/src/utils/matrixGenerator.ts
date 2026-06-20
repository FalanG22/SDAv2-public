/**
 * Generador de Variantes Matricales (Producto Cartesiano)
 * Este script automatiza la creación de variantes basándose en la configuración del Padre.
 */

async function generarVariantes(skuPadre: string, idCurva: number, idPaleta: number, db: any) {
    try {
        console.log(`Generando variantes para ${skuPadre}...`);

        // 1. Obtener los talles de la curva
        const talles = await db.query(
            'SELECT ID, Nombre FROM Talles WHERE Curva_ID = $1 ORDER BY Orden',
            [idCurva]
        );

        // 2. Obtener los colores de la paleta
        const colores = await db.query(
            'SELECT ID, Nombre FROM Colores WHERE Paleta_ID = $1',
            [idPaleta]
        );

        if (talles.rows.length === 0 || colores.rows.length === 0) {
            console.log('Faltan talles o colores para generar matriz.');
            return;
        }

        // 3. Generar combinación (CROSS JOIN en lógica de aplicación)
        for (const talle of talles.rows) {
            for (const color of colores.rows) {
                const skuHijo = `${skuPadre}-${color.Nombre.toUpperCase()}-${talle.Nombre.toUpperCase()}`;

                await db.query(`
                    INSERT INTO Articulos_Variantes 
                    (SKU_Hijo, SKU_Padre, ID_Talle, ID_Color, Stock_Actual, Stock_Minimo)
                    VALUES ($1, $2, $3, $4, 0, 0)
                    ON CONFLICT (SKU_Hijo) DO NOTHING`,
                    [skuHijo, skuPadre, talle.ID, color.ID]
                );

                console.log(`Variante creada: ${skuHijo}`);
            }
        }

        console.log('Generación masiva completada exitosamente.');

    } catch (error) {
        console.error('Error en el generador de matriz:', error);
    }
}

module.exports = { generarVariantes };
