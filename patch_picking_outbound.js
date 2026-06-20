const fs = require('fs');
const file = 'server/src/routes/logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const oldPickingLogic = `                    for (const soi of activeItems.rows) {
                        const needed = soi.quantity - soi.picked;
                        if (needed > 0 && remainingToAssign > 0) {
                            const assign = Math.min(needed, remainingToAssign);
                            await query(\`UPDATE sale_order_items SET picked_quantity = coalesce(picked_quantity, 0) + $1 WHERE id = $2\`, [assign, soi.id]);
                            remainingToAssign -= assign;
                        }
                    }
                }
            }
        } else if (sale_order_id) {
            // Original Single-Order Picking
            await query('UPDATE sale_orders SET status = $1 WHERE id = $2 AND empresa_id = $3', 
                ['picked', sale_order_id, empresaId]);

            for (const item of items) {
                 await query(
                    \`UPDATE sale_order_items SET picked_quantity = $1 WHERE id = $2\`,
                    [item.picked, item.id]
                 );
            }
        }`;

const newPickingLogic = `                    for (const soi of activeItems.rows) {
                        const needed = soi.quantity - soi.picked;
                        if (needed > 0 && remainingToAssign > 0) {
                            const assign = Math.min(needed, remainingToAssign);
                            await query(\`UPDATE sale_order_items SET picked_quantity = coalesce(picked_quantity, 0) + $1 WHERE id = $2\`, [assign, soi.id]);
                            remainingToAssign -= assign;
                        }
                    }

                    // --- EXTRACCIÓN WMS ---
                    let wmsRemainingToPick = item.picked;
                    if (wmsRemainingToPick > 0) {
                        const stockLocs = await query(\`
                            SELECT sl.id, sl.quantity, l.code
                            FROM stock_by_location sl
                            JOIN warehouse_locations l ON sl.location_id = l.id
                            WHERE sl.variant_id = $1 AND sl.quantity > 0 AND sl.empresa_id = $2
                            ORDER BY l.z_coord ASC, l.y_coord ASC, l.x_coord ASC
                        \`, [item.variant_id, empresaId]);

                        for (const loc of stockLocs.rows) {
                            if (wmsRemainingToPick <= 0) break;
                            const available = Number(loc.quantity);
                            const toRemove = Math.min(available, wmsRemainingToPick);
                            
                            if (available === toRemove) {
                                await query('DELETE FROM stock_by_location WHERE id = $1', [loc.id]);
                            } else {
                                await query('UPDATE stock_by_location SET quantity = quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [toRemove, loc.id]);
                            }

                            const userId = (req as any).user?.id || 1;
                            await query(
                                \`INSERT INTO inventory_movements (empresa_id, user_id, variant_id, type, direction, quantity, notes)
                                 VALUES ($1, $2, $3, 'sale', 'out', $4, $5)\`,
                                [empresaId, userId, item.variant_id, toRemove, \`Extracción WMS (\${loc.code}): Picking Hoja de Ruta #\${route_id}\`]
                            );

                            wmsRemainingToPick -= toRemove;
                        }
                    }
                }
            }
        } else if (sale_order_id) {
            // Original Single-Order Picking
            await query('UPDATE sale_orders SET status = $1 WHERE id = $2 AND empresa_id = $3', 
                ['picked', sale_order_id, empresaId]);

            for (const item of items) {
                 await query(
                    \`UPDATE sale_order_items SET picked_quantity = $1 WHERE id = $2\`,
                    [item.picked, item.id]
                 );
                 
                 // --- EXTRACCIÓN WMS ---
                 let wmsRemainingToPick = item.picked;
                 if (wmsRemainingToPick > 0) {
                     const stockLocs = await query(\`
                         SELECT sl.id, sl.quantity, l.code
                         FROM stock_by_location sl
                         JOIN warehouse_locations l ON sl.location_id = l.id
                         WHERE sl.variant_id = $1 AND sl.quantity > 0 AND sl.empresa_id = $2
                         ORDER BY l.z_coord ASC, l.y_coord ASC, l.x_coord ASC
                     \`, [item.variant_id, empresaId]);

                     for (const loc of stockLocs.rows) {
                         if (wmsRemainingToPick <= 0) break;
                         const available = Number(loc.quantity);
                         const toRemove = Math.min(available, wmsRemainingToPick);
                         
                         if (available === toRemove) {
                             await query('DELETE FROM stock_by_location WHERE id = $1', [loc.id]);
                         } else {
                             await query('UPDATE stock_by_location SET quantity = quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [toRemove, loc.id]);
                         }

                         const userId = (req as any).user?.id || 1;
                         await query(
                             \`INSERT INTO inventory_movements (empresa_id, user_id, variant_id, type, direction, quantity, notes)
                              VALUES ($1, $2, $3, 'sale', 'out', $4, $5)\`,
                             [empresaId, userId, item.variant_id, toRemove, \`Extracción WMS (\${loc.code}): Picking Pedido #\${sale_order_id}\`]
                         );

                         wmsRemainingToPick -= toRemove;
                     }
                 }
            }
        }`;

code = code.replace(oldPickingLogic, newPickingLogic);
fs.writeFileSync(file, code);
