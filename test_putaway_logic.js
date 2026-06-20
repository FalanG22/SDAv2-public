const { Client } = require('pg');
const client = new Client({ user: 'lsplacona', host: 'localhost', database: 'tallecolor', password: 'b1618Awj', port: 5433 });

async function test() {
    await client.connect();
    
    // Simulate smart putaway plan
    const warehouse_id = 3;
    const capacity_per_level = 100;
    const items = [{ sku: 'BUZVERXL', qty: 60 }];
    const grid_config = { aisles: 4, sections: 10, levels: 5 };
    const fifoEnabled = true;

    // Fetch warehouse type
    const whRes = await client.query('SELECT type FROM warehouses WHERE id = $1', [warehouse_id]);
    const whType = whRes.rows[0].type;

    // Fetch all locs
    const allLocsRes = await client.query(`
        SELECT l.id, l.code, l.x_coord, l.y_coord, l.z_coord, 
               COALESCE((SELECT SUM(quantity) FROM stock_by_location WHERE location_id = l.id), 0) as used_capacity
        FROM warehouse_locations l
        WHERE l.warehouse_id = $1
    `, [warehouse_id]);
    
    let allLocs = allLocsRes.rows.map(l => ({ ...l, used_capacity: Number(l.used_capacity) }));
    const maxCapacity = Number(capacity_per_level);
    const combinedPlan = [];
    
    for (const inputItem of items) {
        let isInput = false;
        let itemRecord = null;
        let variantRes = await client.query('SELECT v.id, a.type, v.barcode FROM variants v JOIN articles a ON v.articleid = a.id WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = 1', [inputItem.sku]);
        itemRecord = variantRes.rows[0];

        let currentLocationsQuery = `SELECT location_id FROM stock_by_location WHERE variant_id = $1`;
        const currentStockRes = await client.query(currentLocationsQuery, [itemRecord.id]);
        const existingLocIds = new Set(currentStockRes.rows.map(r => r.location_id));

        let currentLocations = allLocs.filter(l => existingLocIds.has(l.id));
        currentLocations.sort((a, b) => {
            if (fifoEnabled && a.z_coord !== b.z_coord) return a.z_coord - b.z_coord;
            if (a.y_coord !== b.y_coord) return a.y_coord - b.y_coord;
            return a.x_coord - b.x_coord;
        });

        let remainingQty = Number(inputItem.qty);
        const usedAisles = new Set(currentLocations.map(l => l.y_coord));

        // A: Rellenar donde ya existe
        for (let loc of currentLocations) {
            if (remainingQty <= 0) break;
            const availableSpace = maxCapacity - loc.used_capacity;
            if (availableSpace > 0) {
                const qtyToStore = Math.min(remainingQty, availableSpace);
                combinedPlan.push({
                    action: 'UPDATE',
                    location_id: loc.id,
                    code: loc.code,
                    qty: qtyToStore,
                    reason: 'Completar estantería existente',
                    z_coord: loc.z_coord
                });
                remainingQty -= qtyToStore;
                loc.used_capacity += qtyToStore;
            }
        }

        // B: Crear nuevas ubicaciones respetando la capacidad y estructura
        if (remainingQty > 0 && grid_config) {
            const { aisles, sections, levels } = grid_config;
            const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
            
            const existingCoords = new Set(allLocs.map(l => `${l.x_coord}-${l.y_coord}-${l.z_coord}`));

            // Find all possible slots
            let allPossibleSlots = [];
            for (let z = 0; z < levels; z++) {
                for (let y = 0; y < aisles; y++) {
                    for (let x = 0; x < sections; x++) {
                        allPossibleSlots.push({ x, y, z });
                    }
                }
            }

            allPossibleSlots.sort((a, b) => {
                const aInSameAisle = usedAisles.has(a.y) ? 0 : 1;
                const bInSameAisle = usedAisles.has(b.y) ? 0 : 1;
                if (aInSameAisle !== bInSameAisle) return aInSameAisle - bInSameAisle;

                if (fifoEnabled && a.z !== b.z) return a.z - b.z;
                if (a.y !== b.y) return a.y - b.y;
                return a.x - b.x;
            });

            for (const slot of allPossibleSlots) {
                if (remainingQty <= 0) break;
                
                const coordKey = `${slot.x}-${slot.y}-${slot.z}`;
                // Check existing used capacity
                const existingLocInDb = allLocs.find(l => l.x_coord === slot.x && l.y_coord === slot.y && l.z_coord === slot.z);
                const usedCap = existingLocInDb ? existingLocInDb.used_capacity : 0;
                const availableSpace = maxCapacity - usedCap;

                if (availableSpace > 0) {
                    const qtyToStore = Math.min(remainingQty, availableSpace);
                    const codeName = `P${alphabet[slot.y]}-C${slot.x + 1}-L${slot.z}`;
                    
                    if (existingLocInDb) {
                         combinedPlan.push({
                            action: 'UPDATE',
                            location_id: existingLocInDb.id,
                            code: codeName,
                            qty: qtyToStore,
                            reason: 'Espacio disponible en estantería compartida'
                        });
                        existingLocInDb.used_capacity += qtyToStore;
                    } else {
                        combinedPlan.push({
                            action: 'CREATE',
                            location_id: null,
                            code: codeName,
                            qty: qtyToStore,
                            reason: 'Nueva estantería generada automáticamente'
                        });
                        allLocs.push({
                            id: Math.random() * -1000,
                            code: codeName,
                            x_coord: slot.x,
                            y_coord: slot.y,
                            z_coord: slot.z,
                            used_capacity: qtyToStore
                        });
                    }
                    existingCoords.add(coordKey);
                    remainingQty -= qtyToStore;
                }
            }
        }
        console.log('Final Plan:', combinedPlan);
    }
    await client.end();
}
test();
