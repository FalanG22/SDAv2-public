const fs = require('fs');
const filePath = 'c:\\APP\\TALLECOLOR\\guia.md';
const contentToAppend = `
## 33. Gestión de Transferencias Logísticas entre Depósitos

A partir de mayo de 2026, el sistema de Ajustes de Inventario evolucionó hacia un ecosistema de **Gestión de Transferencias**, permitiendo el movimiento atómico de mercadería entre depósitos sin pasar por el circuito de ventas/compras.

### Lógica de Transferencia Atómica
El proceso se realiza en una única transacción de base de datos para garantizar la integridad:
1.  **Validación de Origen:** El sistema verifica que el depósito de origen tenga el stock disponible suficiente.
2.  **Doble Movimiento:** Se registra una **SALIDA** en el depósito de origen y una **ENTRADA** en el depósito de destino.
3.  **Registro en Auditoría:** Ambos movimientos quedan vinculados en la tabla \`inventory_movements\` bajo el tipo \`TRANSFERENCIA\`, permitiendo rastrear el origen y destino de cada unidad.

### Características del Frontend (\`StockMovements.tsx\`)
*   **Modo Transferencia:** Un selector permite alternar entre un "Ajuste Manual" (corrección de stock) y una "Transferencia" (movimiento entre depósitos).
*   **Validación en Tiempo Real:** El sistema impide ingresar una cantidad mayor al stock disponible en el depósito de origen seleccionado.
*   **Filtrado de Destino:** El selector de destino oculta automáticamente el depósito de origen para evitar auto-transferencias erróneas.
*   **Interfaz Premium:** Visualización clara del stock sistémico global vs. el stock físico en el depósito de origen, con colores diferenciados para PT (Indigo) e Insumos (Esmeralda).

### Endpoint de API (\`POST /inventory/transfer\`)
El backend utiliza la función optimizada \`move_stock\` de PostgreSQL, asegurando que:
*   Se actualicen correctamente las tablas \`stock_by_warehouse\` y \`stock_by_location\`.
*   Se mantenga el historial de movimientos con notas descriptivas.
*   Se bloqueen transferencias que resulten en saldos negativos en el origen.

---

*Documentación técnica actualizada tras la implementación del Módulo de Transferencias Logísticas (2026-05-07).*
`;

let content = fs.readFileSync(filePath, 'utf8');
// Remove the old footer if exists
content = content.replace(/\n---\s*\*Documentación técnica actualizada tras la implementación del Módulo de Análisis de Stock Premium \(2026-05-06\)\.\*/g, '');

fs.writeFileSync(filePath, content + contentToAppend);
console.log('Successfully updated guia.md');
