const fs = require('fs');
const file = 'server/src/routes/logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const oldHistoryLog = `        // Registrar en historial de movimientos
        const userId = (req as any).user?.id || 1;
        await query(
            \`INSERT INTO stock_movements (empresa_id, user_id, \${idField}, movement_type, quantity, origin_id, reference)
             VALUES ($1, $2, $3, 'out', $4, $5, $6)\`,
            [empresaId, userId, itemRecord.id, removeQty, location_id, \`Retiro WMS: \${reason}\`]
        );`;

const newHistoryLog = `        // Registrar en historial de movimientos
        const userId = (req as any).user?.id || 1;
        await query(
            \`INSERT INTO inventory_movements (empresa_id, user_id, \${idField}, type, direction, quantity, notes)
             VALUES ($1, $2, $3, 'adjustment', 'out', $4, $5)\`,
            [empresaId, userId, itemRecord.id, removeQty, \`Retiro WMS (\${location_id}): \${reason}\`]
        );`;

code = code.replace(oldHistoryLog, newHistoryLog);
fs.writeFileSync(file, code);
