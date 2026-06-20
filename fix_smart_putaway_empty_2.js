const fs = require('fs');
const file = 'server/src/routes/logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const searchRegex = /\/\/ B: Llenar vacíos[\s\S]*?\} catch \(e: any\) \{/s;

const replacement = `// B: Crear nuevas ubicaciones respetando la capacidad y estructura del depósito
            if (remainingQty > 0 && grid_config) {
                const { aisles, sections, levels } = grid_config;
                const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
                
                // Track occupied slots. A slot is occupied if its used_capacity is > 0
                // Since we create on the fly, any location in allLocs has at least some capacity used (or it was just created in this loop)
                const existingCoordsMap = new Map();
                for (const loc of allLocs) {
                    existingCoordsMap.set(\`\${loc.x_coord}-\${loc.y_coord}-\${loc.z_coord}\`, loc.used_capacity);
                }

                // Generar lista de TODAS las coordenadas físicas posibles del galpón
                let allPossibleSlots = [];
                for (let z = 0; z < levels; z++) {
                    for (let y = 0; y < aisles; y++) {
                        for (let x = 0; x < sections; x++) {
                            allPossibleSlots.push({ x, y, z });
                        }
                    }
                }

                // Ordenar por FIFO si corresponde
                allPossibleSlots.sort((a, b) => {
                    // Si el producto ya está en un pasillo, dar prioridad a ese pasillo
                    const aInSameAisle = usedAisles.has(a.y) ? 0 : 1;
                    const bInSameAisle = usedAisles.has(b.y) ? 0 : 1;
                    if (aInSameAisle !== bInSameAisle) return aInSameAisle - bInSameAisle;

                    if (fifoEnabled && a.z !== b.z) return a.z - b.z;
                    if (a.y !== b.y) return a.y - b.y;
                    return a.x - b.x;
                });

                // Iterar sobre los slots posibles para llenarlos
                for (const slot of allPossibleSlots) {
                    if (remainingQty <= 0) break;
                    
                    const coordKey = \`\${slot.x}-\${slot.y}-\${slot.z}\`;
                    const usedCap = existingCoordsMap.get(coordKey) || 0;
                    const availableSpace = maxCapacity - usedCap;

                    if (availableSpace > 0) {
                        const qtyToStore = Math.min(remainingQty, availableSpace);
                        const codeName = \`P\${alphabet[slot.y]}-C\${slot.x + 1}-L\${slot.z}\`;
                        
                        // Verificar si el slot físico ya existía en DB con OTRO producto pero tenía espacio (usualmente no entra acá por restricción de índole, pero por las dudas)
                        const existingLocInDb = allLocs.find((l: any) => l.x_coord === slot.x && l.y_coord === slot.y && l.z_coord === slot.z);
                        
                        if (existingLocInDb) {
                             combinedPlan.push({
                                sku: inputItem.sku,
                                item_id: itemRecord.id,
                                is_input: isInput,
                                action: 'UPDATE',
                                location_id: existingLocInDb.id,
                                code: codeName,
                                qty: qtyToStore,
                                reason: 'Espacio disponible en estantería compartida',
                                x_coord: slot.x,
                                y_coord: slot.y,
                                z_coord: slot.z
                            });
                            existingLocInDb.used_capacity += qtyToStore;
                        } else {
                            combinedPlan.push({
                                sku: inputItem.sku,
                                item_id: itemRecord.id,
                                is_input: isInput,
                                action: 'CREATE',
                                location_id: null,
                                code: codeName,
                                qty: qtyToStore,
                                reason: 'Nueva estantería generada automáticamente',
                                x_coord: slot.x,
                                y_coord: slot.y,
                                z_coord: slot.z
                            });
                            // Add to virtual DB so next iteration knows it's occupied
                            allLocs.push({
                                id: Math.random() * -1000,
                                code: codeName,
                                x_coord: slot.x,
                                y_coord: slot.y,
                                z_coord: slot.z,
                                used_capacity: qtyToStore
                            });
                        }
                        existingCoordsMap.set(coordKey, usedCap + qtyToStore);
                        remainingQty -= qtyToStore;
                    }
                }
            }

            if (remainingQty > 0) {
                combinedPlan.push({
                    sku: inputItem.sku,
                    item_id: itemRecord.id,
                    is_input: isInput,
                    action: 'PENDING',
                    location_id: null,
                    code: 'DEPÓSITO LLENO',
                    qty: remainingQty,
                    reason: 'El depósito ha alcanzado su capacidad máxima',
                    x_coord: 9999, y_coord: 9999, z_coord: 9999
                });
            }
        }

        if (hasErrors) {
            return res.status(400).json({ error: errorMsg });
        }

        // Ordenar plan combinado para generar el recorrido óptimo del operario
        combinedPlan.sort((a, b) => {
            if (a.y_coord !== b.y_coord) return a.y_coord - b.y_coord;
            if (a.x_coord !== b.x_coord) return a.x_coord - b.x_coord;
            return a.z_coord - b.z_coord;
        });

        res.json({
            plan: combinedPlan
        });

    } catch (e: any) {`;

code = code.replace(searchRegex, replacement);
fs.writeFileSync(file, code);
