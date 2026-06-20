"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const express_1 = require("express");
const db_1 = __importStar(require("../db"));
const logisticsHelper_1 = require("../utils/logisticsHelper");
const axios_1 = __importDefault(require("axios"));
const router = (0, express_1.Router)();
// Ensure logistics route schema (VPS may lag behind migrations)
db_1.default.query(`
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS afip_remito_number VARCHAR(100);
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS afip_cae VARCHAR(100);
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS total_value NUMERIC DEFAULT 0;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS total_weight_kg NUMERIC DEFAULT 0;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS total_volume_m3 NUMERIC DEFAULT 0;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS require_fiscal_docs BOOLEAN DEFAULT false;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS planned_distance_km NUMERIC DEFAULT 0;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS planned_duration_min NUMERIC DEFAULT 0;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS actual_distance_km NUMERIC;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS actual_duration_min NUMERIC;
    ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS stop_count INTEGER DEFAULT 0;
    ALTER TABLE logistics_route_items ADD COLUMN IF NOT EXISTS zone_id INTEGER;
`).catch(console.error);
function extractPathPoints(optimized_path) {
    var _a;
    if (optimized_path == null)
        return [];
    let raw = optimized_path;
    if (typeof raw === 'string') {
        if (!raw.trim())
            return [];
        try {
            raw = JSON.parse(raw);
        }
        catch (_b) {
            return [];
        }
    }
    const normalize = (p) => {
        var _a, _b, _c;
        if (Array.isArray(p) && p.length >= 2) {
            const lng = Number(p[0]);
            const lat = Number(p[1]);
            return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
        }
        const lat = Number((_a = p === null || p === void 0 ? void 0 : p.lat) !== null && _a !== void 0 ? _a : p === null || p === void 0 ? void 0 : p.latitude);
        const lng = Number((_c = (_b = p === null || p === void 0 ? void 0 : p.lng) !== null && _b !== void 0 ? _b : p === null || p === void 0 ? void 0 : p.longitude) !== null && _c !== void 0 ? _c : p === null || p === void 0 ? void 0 : p.lon);
        return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    };
    if (Array.isArray(raw)) {
        return raw.map(normalize).filter(Boolean);
    }
    if (Array.isArray(raw === null || raw === void 0 ? void 0 : raw.coordinates)) {
        return raw.coordinates.map(normalize).filter(Boolean);
    }
    if (Array.isArray((_a = raw === null || raw === void 0 ? void 0 : raw.geometry) === null || _a === void 0 ? void 0 : _a.coordinates)) {
        return raw.geometry.coordinates.map(normalize).filter(Boolean);
    }
    return [];
}
function haversineKm(a, b) {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180;
    const lat1 = (a.lat * Math.PI) / 180;
    const lat2 = (b.lat * Math.PI) / 180;
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function getSaleOrdersRouteTotals(empresaId, orderIds) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        if (!orderIds.length) {
            return { total_value: 0, total_weight: 0, total_volume: 0 };
        }
        const totals = yield (0, db_1.query)(`SELECT
            COALESCE(SUM(so.total), 0) AS total_value,
            COALESCE(SUM(wv.weight_kg), 0) AS total_weight,
            COALESCE(SUM(wv.volume_m3), 0) AS total_volume
         FROM sale_orders so
         LEFT JOIN LATERAL (
            SELECT
                SUM(soi.quantity * COALESCE(a.weight_kg, 0)) AS weight_kg,
                SUM(soi.quantity * COALESCE(a.volume_m3, 0)) AS volume_m3
            FROM sale_order_items soi
            LEFT JOIN variants v ON v.id = soi.variant_id
            LEFT JOIN articles a ON a.id = v.articleid
            WHERE soi.order_id = so.id
         ) wv ON TRUE
         WHERE so.empresa_id = $1 AND so.id = ANY($2::int[])`, [empresaId, orderIds]);
        return {
            total_value: Number(((_a = totals.rows[0]) === null || _a === void 0 ? void 0 : _a.total_value) || 0),
            total_weight: Number(((_b = totals.rows[0]) === null || _b === void 0 ? void 0 : _b.total_weight) || 0),
            total_volume: Number(((_c = totals.rows[0]) === null || _c === void 0 ? void 0 : _c.total_volume) || 0),
        };
    });
}
// ==========================================
// 0. Zonas (Geographic Zones)
// ==========================================
router.get('/zones', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)(`
            SELECT z.*, v.plate as vehicle_plate, d.name as driver_name
            FROM logistics_zones z
            LEFT JOIN logistics_vehicles v ON v.id = z.vehicle_id
            LEFT JOIN logistics_drivers d ON d.id = z.driver_id
            WHERE z.empresa_id = $1 ORDER BY z.name
        `, [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/zones', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { name, color, polygon_geojson, vehicle_id, driver_id } = req.body;
    if (!name)
        return res.status(400).json({ error: 'Nombre de zona requerido.' });
    try {
        const result = yield (0, db_1.query)(`
            INSERT INTO logistics_zones (empresa_id, name, color, polygon_geojson, vehicle_id, driver_id)
            VALUES ($1, $2, $3, $4, $5, $6) RETURNING *
        `, [empresaId, name, color || '#3b82f6', polygon_geojson || null, vehicle_id || null, driver_id || null]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/zones/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { name, color, polygon_geojson, vehicle_id, driver_id, is_active } = req.body;
    try {
        const result = yield (0, db_1.query)(`
            UPDATE logistics_zones SET name = COALESCE($1, name), color = COALESCE($2, color),
                polygon_geojson = COALESCE($3, polygon_geojson),
                vehicle_id = COALESCE($4, vehicle_id), driver_id = COALESCE($5, driver_id),
                is_active = COALESCE($6, is_active)
            WHERE id = $7 AND empresa_id = $8 RETURNING *
        `, [name, color, polygon_geojson, vehicle_id, driver_id, is_active, req.params.id, empresaId]);
        if (result.rows.length === 0)
            return res.status(404).json({ error: 'Zona no encontrada.' });
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.delete('/zones/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        yield (0, db_1.query)(`DELETE FROM logistics_zones WHERE id = $1 AND empresa_id = $2`, [req.params.id, empresaId]);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/zones/:id/orders', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        // Get pending orders that fall within the zone's polygon
        const zone = yield (0, db_1.query)(`SELECT polygon_geojson FROM logistics_zones WHERE id = $1 AND empresa_id = $2`, [req.params.id, empresaId]);
        if (!((_b = zone.rows[0]) === null || _b === void 0 ? void 0 : _b.polygon_geojson))
            return res.json([]);
        const polygon = JSON.parse(zone.rows[0].polygon_geojson);
        if (!((_c = polygon === null || polygon === void 0 ? void 0 : polygon.coordinates) === null || _c === void 0 ? void 0 : _c[0]))
            return res.json([]);
        // Use PostGIS if available, otherwise return all unassigned orders with coords
        try {
            const coordsText = polygon.coordinates[0].map((c) => `${c[0]} ${c[1]}`).join(',');
            const result = yield (0, db_1.query)(`
                SELECT so.id, so.customer_name, so.customer_address, so.latitud, so.longitud
                FROM sale_orders so
                WHERE so.empresa_id = $1 AND so.status IN ('confirmed','picked','invoiced')
                AND so.latitud IS NOT NULL AND so.longitud IS NOT NULL
                AND ST_Contains(ST_GeomFromText('POLYGON((${coordsText}))', 4326), ST_SetSRID(ST_MakePoint(so.longitud, so.latitud), 4326))
            `, [empresaId]);
            return res.json(result.rows);
        }
        catch (_d) {
            // PostGIS not available — return all unassigned orders with coords
            const result = yield (0, db_1.query)(`
                SELECT so.id, so.customer_name, so.customer_address, so.latitud, so.longitud
                FROM sale_orders so WHERE so.empresa_id = $1
                AND so.status IN ('confirmed','picked','invoiced')
                AND so.latitud IS NOT NULL AND so.longitud IS NOT NULL
            `, [empresaId]);
            return res.json(result.rows);
        }
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/locations', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { warehouse_id } = req.query;
    try {
        let sql = `
            SELECT 
                l.*, 
                l.z_coord as level, 
                w.name as warehouse_name, 
                COALESCE((SELECT SUM(quantity) FROM stock_by_location WHERE location_id = l.id), 0) as current_stock,
                (
                    SELECT json_agg(json_build_object('sku', sub.code, 'qty', sub.total_qty))
                    FROM (
                        SELECT v.barcode as code, SUM(s.quantity) as total_qty
                        FROM stock_by_location s 
                        JOIN variants v ON s.variant_id = v.id 
                        WHERE s.location_id = l.id AND s.quantity > 0
                        GROUP BY v.barcode
                        UNION ALL
                        SELECT i.sku as code, SUM(s.quantity) as total_qty
                        FROM stock_by_location s 
                        JOIN inputs i ON s.input_id = i.id 
                        WHERE s.location_id = l.id AND s.quantity > 0
                        GROUP BY i.sku
                    ) sub
                ) as stored_skus_details
            FROM warehouse_locations l 
            JOIN warehouses w ON l.warehouse_id = w.id 
            WHERE l.empresa_id = $1
        `;
        let params = [empresaId];
        if (warehouse_id) {
            sql += ' AND l.warehouse_id = $2';
            params.push(warehouse_id);
        }
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/locations', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { warehouse_id, code, name, x_coord, y_coord, z_coord, level } = req.body;
    const final_z = level !== undefined ? level : (z_coord || 0);
    try {
        const result = yield (0, db_1.query)(`INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`, [empresaId, warehouse_id, code, name, x_coord || 0, y_coord || 0, final_z]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 2. TMS: Vehículos y Choferes
// ==========================================
router.get('/vehicles', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM logistics_vehicles WHERE empresa_id = $1', [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/vehicles', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { plate, model, brand, max_weight_kg, max_volume_m3, trailer, trailer_plate } = req.body;
    try {
        const result = yield (0, db_1.query)(`INSERT INTO logistics_vehicles (empresa_id, plate, model, brand, max_weight_kg, max_volume_m3, trailer, trailer_plate)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`, [empresaId, plate, model, brand, max_weight_kg, max_volume_m3, trailer, trailer_plate]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/vehicles/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { plate, model, brand, max_weight_kg, max_volume_m3, trailer, trailer_plate } = req.body;
    try {
        const result = yield (0, db_1.query)(`UPDATE logistics_vehicles SET plate = $1, model = $2, brand = $3, max_weight_kg = $4, max_volume_m3 = $5, trailer = $6, trailer_plate = $7 
             WHERE id = $8 AND empresa_id = $9 RETURNING *`, [plate, model, brand, max_weight_kg, max_volume_m3, trailer, trailer_plate, req.params.id, empresaId]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/drivers', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('SELECT id, empresa_id, name, license_number, phone, status, created_at, username FROM logistics_drivers WHERE empresa_id = $1', [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/drivers', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { name, license_number, phone, username, password } = req.body;
    try {
        let hashedPwd = null;
        if (password) {
            hashedPwd = yield bcryptjs_1.default.hash(password, 10);
        }
        const result = yield (0, db_1.query)(`INSERT INTO logistics_drivers (empresa_id, name, license_number, phone, username, password)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, empresa_id, name, license_number, phone, username, status`, [empresaId, name, license_number, phone, username || null, hashedPwd]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/drivers/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { name, license_number, phone, username, password } = req.body;
    try {
        if (password && password.trim() !== '') {
            const hashedPwd = yield bcryptjs_1.default.hash(password, 10);
            const result = yield (0, db_1.query)(`UPDATE logistics_drivers SET name = $1, license_number = $2, phone = $3, username = $4, password = $5
                 WHERE id = $6 AND empresa_id = $7 RETURNING id, empresa_id, name, license_number, phone, username, status`, [name, license_number, phone, username || null, hashedPwd, req.params.id, empresaId]);
            res.json(result.rows[0]);
        }
        else {
            const result = yield (0, db_1.query)(`UPDATE logistics_drivers SET name = $1, license_number = $2, phone = $3, username = $4
                 WHERE id = $5 AND empresa_id = $6 RETURNING id, empresa_id, name, license_number, phone, username, status`, [name, license_number, phone, username || null, req.params.id, empresaId]);
            res.json(result.rows[0]);
        }
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 3. TMS: Gestión de Rutas
// ==========================================
router.get('/routes', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)(`
            SELECT r.*, v.plate as vehicle_plate, v.max_weight_kg, v.max_volume_m3, d.name as driver_name 
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            LEFT JOIN logistics_drivers d ON r.driver_id = d.id 
            WHERE r.empresa_id = $1 
            ORDER BY r.created_at DESC`, [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/routes', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { vehicle_id, driver_id, departure_date, items, optimized_path, require_fiscal_docs, zone_id } = req.body;
    const client = yield db_1.default.connect();
    try {
        yield client.query('BEGIN');
        const db = { query: (text, params) => client.query(text, params) };
        let totalValue = 0;
        let totalWeight = 0;
        let totalVolume = 0;
        if (items && items.length > 0) {
            const orderIds = items.map((i) => i.sale_order_id).filter(Boolean);
            if (orderIds.length > 0) {
                const totals = yield getSaleOrdersRouteTotals(empresaId, orderIds);
                totalValue = totals.total_value;
                totalWeight = totals.total_weight;
                totalVolume = totals.total_volume;
                const dupRes = yield db.query(`SELECT so.id
                     FROM sale_orders so
                     WHERE so.empresa_id = $1 AND so.id = ANY($2::int[])
                       AND EXISTS (
                         SELECT 1 FROM logistics_route_items lri
                         JOIN logistics_routes lr ON lr.id = lri.route_id
                         WHERE lri.sale_order_id = so.id AND lr.status NOT IN ('cancelled', 'completed')
                       )`, [empresaId, orderIds]);
                if (dupRes.rows.length > 0) {
                    yield client.query('ROLLBACK');
                    return res.status(400).json({
                        error: `El pedido #${dupRes.rows[0].id} ya está asignado a otra hoja de ruta activa.`,
                    });
                }
            }
        }
        const pathPoints = extractPathPoints(optimized_path);
        let plannedDistanceKm = 0;
        for (let i = 1; i < pathPoints.length; i++) {
            plannedDistanceKm += haversineKm(pathPoints[i - 1], pathPoints[i]);
        }
        const stopCount = (items === null || items === void 0 ? void 0 : items.length) || 0;
        const plannedDurationMin = Math.round((plannedDistanceKm / 40) * 60 + stopCount * 10);
        const pathToStore = optimized_path == null
            ? null
            : typeof optimized_path === 'string'
                ? optimized_path
                : JSON.stringify(optimized_path);
        const routeResult = yield db.query(`INSERT INTO logistics_routes (empresa_id, vehicle_id, driver_id, departure_date, optimized_path,
                total_value, total_weight_kg, total_volume_m3, require_fiscal_docs,
                planned_distance_km, planned_duration_min, stop_count, zone_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`, [
            empresaId,
            vehicle_id,
            driver_id,
            departure_date,
            pathToStore,
            totalValue,
            totalWeight,
            totalVolume,
            require_fiscal_docs || false,
            Math.round(plannedDistanceKm),
            plannedDurationMin,
            stopCount,
            zone_id || null,
        ]);
        const routeId = routeResult.rows[0].id;
        if (items && items.length > 0) {
            for (const item of items) {
                if (!item.sale_order_id)
                    continue;
                yield db.query(`INSERT INTO logistics_route_items (route_id, sale_order_id, sequence_order, zone_id)
                     VALUES ($1, $2, $3, $4)`, [routeId, item.sale_order_id, item.sequence_order, zone_id || null]);
            }
        }
        yield client.query('COMMIT');
        // Auto-asignar seriales por FIFO para los pedidos de la ruta
        try {
            const { assignSerialsForOrder } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
            const orderIds = (items || []).map((i) => i.sale_order_id).filter(Boolean);
            for (const oid of orderIds) {
                yield assignSerialsForOrder(empresaId, oid);
            }
        }
        catch (e) {
            console.warn('[routes/create] Error auto-asignando seriales:', e.message);
        }
        res.json(routeResult.rows[0]);
    }
    catch (e) {
        yield client.query('ROLLBACK');
        console.error('[LOGISTICS ROUTE CREATE ERROR]:', e);
        res.status(500).json({ error: e.message || 'Error al crear hoja de ruta' });
    }
    finally {
        client.release();
    }
}));
// ==========================================
// 4. STORAGE: Almacenamiento Validado
// ==========================================
router.get('/routes/:id/picking', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)(`
            SELECT v.id as variant_id, v.barcode, a.sku, a.name as article_name,
                   a.trazable,
                   col.name as color_name, sz.code as size_code,
                   SUM(soi.quantity) as quantity,
                   COALESCE(SUM(soi.picked_quantity), 0) as picked_quantity,
                   loc.aisle, loc.bay, loc.level, loc.code as location_code,
                   CASE WHEN a.trazable = true THEN (
                       SELECT json_agg(json_build_object(
                           'serial_number', psa.serial_number,
                           'location_code', wl.code,
                           'status', psa.status
                       ) ORDER BY psa.created_at)
                       FROM picking_serial_assignments psa
                       LEFT JOIN serial_items si ON si.serial_number = psa.serial_number AND si.empresa_id = so.empresa_id
                       LEFT JOIN warehouse_locations wl ON si.location_id = wl.id
                       WHERE psa.sale_order_item_id = soi.id AND psa.empresa_id = so.empresa_id
                   ) ELSE NULL END as assigned_serials
            FROM logistics_route_items ri
            JOIN sale_orders so ON ri.sale_order_id = so.id
            JOIN sale_order_items soi ON so.id = soi.order_id
            LEFT JOIN variants v ON soi.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors col ON v.colorid = col.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN LATERAL (
                SELECT CHR(65 + wl.y_coord) as aisle, (wl.x_coord + 1) as bay, wl.z_coord as level, wl.code 
                FROM stock_by_location sl
                JOIN warehouse_locations wl ON sl.location_id = wl.id
                WHERE sl.variant_id = v.id AND sl.quantity > 0 AND sl.empresa_id = $2
                ORDER BY sl.quantity DESC 
                LIMIT 1
            ) loc ON true
            WHERE ri.route_id = $1 AND so.empresa_id = $2
            GROUP BY v.id, v.barcode, a.sku, a.name, col.name, sz.code, loc.aisle, loc.bay, loc.level, loc.code, a.trazable, soi.id, so.empresa_id
        `, [req.params.id, empresaId]);
        res.json({ items: result.rows });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/routes/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const routeRes = yield (0, db_1.query)(`
            SELECT r.*, v.plate as vehicle_plate, v.max_weight_kg, v.max_volume_m3, d.name as driver_name 
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            LEFT JOIN logistics_drivers d ON r.driver_id = d.id 
            WHERE r.id = $1 AND r.empresa_id = $2
        `, [req.params.id, empresaId]);
        if (routeRes.rows.length === 0)
            return res.status(404).json({ error: 'Ruta no encontrada' });
        const itemsRes = yield (0, db_1.query)(`
            SELECT ri.*, 
                   so.customer_id, so.status as order_status, 
                   c.latitud as order_lat, c.longitud as order_lng,
                   c.name as customer_name, c.address as customer_address, c.city as customer_city 
            FROM logistics_route_items ri
            LEFT JOIN sale_orders so ON ri.sale_order_id = so.id
            LEFT JOIN customers c ON so.customer_id = c.id
            WHERE ri.route_id = $1
            ORDER BY ri.sequence_order ASC
        `, [req.params.id]);
        res.json(Object.assign(Object.assign({}, routeRes.rows[0]), { items: itemsRes.rows }));
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.delete('/routes/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        // Only allow deleting draft or optimized routes
        const check = yield (0, db_1.query)('SELECT status FROM logistics_routes WHERE id = $1 AND empresa_id = $2', [req.params.id, empresaId]);
        if (check.rows.length === 0)
            return res.status(404).json({ error: 'Ruta no encontrada' });
        if (['in_transit', 'completed'].includes(check.rows[0].status)) {
            return res.status(400).json({ error: 'No se puede eliminar una ruta que ya está en tránsito o completada.' });
        }
        yield (0, db_1.query)('DELETE FROM logistics_routes WHERE id = $1 AND empresa_id = $2', [req.params.id, empresaId]);
        res.json({ message: 'Ruta eliminada correctamente' });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// ALMACENAMIENTO INTELIGENTE (SMART PUTAWAY)
// ==========================================
router.get('/validate-sku', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const sku = req.query.sku;
    console.log('[VALIDATE SKU] Request for SKU:', sku, 'EmpresaID:', empresaId);
    if (!sku)
        return res.status(400).json({ error: 'Falta SKU' });
    try {
        // Buscar en variantes
        const varRes = yield (0, db_1.query)('SELECT v.id, a.type, v.barcode as sku FROM variants v JOIN articles a ON v.articleid = a.id WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = $2', [sku, empresaId]);
        console.log('[VALIDATE SKU] VarRes:', varRes.rows);
        if (varRes.rows.length > 0)
            return res.json(varRes.rows[0]);
        // Buscar en insumos
        const inpRes = yield (0, db_1.query)('SELECT id, type, sku FROM inputs WHERE sku = $1 AND empresa_id = $2', [sku, empresaId]);
        console.log('[VALIDATE SKU] InpRes:', inpRes.rows);
        if (inpRes.rows.length > 0)
            return res.json(inpRes.rows[0]);
        return res.status(404).json({ error: 'SKU no encontrado' });
    }
    catch (e) {
        console.error('[VALIDATE SKU] Error:', e.message);
        return res.status(500).json({ error: e.message });
    }
}));
router.post('/smart-putaway/plan', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { warehouse_id, items, capacity_per_level, grid_config } = req.body;
    if (!warehouse_id || !items || !Array.isArray(items) || items.length === 0 || !capacity_per_level) {
        return res.status(400).json({ error: 'Faltan parámetros.' });
    }
    try {
        const whRes = yield (0, db_1.query)('SELECT type FROM warehouses WHERE id = $1', [warehouse_id]);
        const whType = (_b = whRes.rows[0]) === null || _b === void 0 ? void 0 : _b.type;
        const settingsRes = yield (0, db_1.query)('SELECT fifo_enabled FROM company_settings WHERE empresa_id = $1', [empresaId]);
        const fifoEnabled = ((_c = settingsRes.rows[0]) === null || _c === void 0 ? void 0 : _c.fifo_enabled) !== false;
        const allLocsRes = yield (0, db_1.query)(`
            SELECT l.id, l.code, l.x_coord, l.y_coord, l.z_coord, 
                   COALESCE((SELECT SUM(quantity) FROM stock_by_location WHERE location_id = l.id), 0) as used_capacity
            FROM warehouse_locations l
            WHERE l.warehouse_id = $1
        `, [warehouse_id]);
        let allLocs = allLocsRes.rows.map(l => (Object.assign(Object.assign({}, l), { used_capacity: Number(l.used_capacity) })));
        const maxCapacity = Number(capacity_per_level);
        const combinedPlan = [];
        let hasErrors = false;
        let errorMsg = '';
        for (const inputItem of items) {
            let isInput = false;
            let itemRecord = null;
            let variantRes = yield (0, db_1.query)('SELECT v.id, a.type, v.barcode FROM variants v JOIN articles a ON v.articleid = a.id WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = $2', [inputItem.sku, empresaId]);
            if (variantRes.rows.length === 0) {
                const inputRes = yield (0, db_1.query)('SELECT id, type, sku as barcode FROM inputs WHERE sku = $1 AND empresa_id = $2', [inputItem.sku, empresaId]);
                if (inputRes.rows.length === 0) {
                    hasErrors = true;
                    errorMsg = `Artículo (${inputItem.sku}) no encontrado en el catálogo.`;
                    break;
                }
                itemRecord = inputRes.rows[0];
                isInput = true;
            }
            else {
                itemRecord = variantRes.rows[0];
            }
            if (whType !== itemRecord.type) {
                hasErrors = true;
                errorMsg = `RESTRICCIÓN: No se puede guardar un ${itemRecord.type} (${inputItem.sku}) en un depósito de ${whType}.`;
                break;
            }
            let currentLocationsQuery = '';
            if (isInput) {
                currentLocationsQuery = `SELECT location_id FROM stock_by_location WHERE input_id = $1`;
            }
            else {
                currentLocationsQuery = `SELECT location_id FROM stock_by_location WHERE variant_id = $1`;
            }
            const currentStockRes = yield (0, db_1.query)(currentLocationsQuery, [itemRecord.id]);
            const existingLocIds = new Set(currentStockRes.rows.map(r => r.location_id));
            let currentLocations = allLocs.filter(l => existingLocIds.has(l.id));
            currentLocations.sort((a, b) => {
                if (fifoEnabled && a.z_coord !== b.z_coord)
                    return a.z_coord - b.z_coord;
                if (a.y_coord !== b.y_coord)
                    return a.y_coord - b.y_coord;
                return a.x_coord - b.x_coord;
            });
            let remainingQty = Number(inputItem.qty);
            const usedAisles = new Set(currentLocations.map(l => l.y_coord));
            // A: Rellenar donde ya existe
            for (let loc of currentLocations) {
                if (remainingQty <= 0)
                    break;
                const availableSpace = maxCapacity - loc.used_capacity;
                if (availableSpace > 0) {
                    const qtyToStore = Math.min(remainingQty, availableSpace);
                    combinedPlan.push({
                        sku: inputItem.sku,
                        item_id: itemRecord.id,
                        is_input: isInput,
                        action: 'UPDATE',
                        location_id: loc.id,
                        code: loc.code,
                        qty: qtyToStore,
                        reason: 'Completar estantería existente',
                        x_coord: loc.x_coord,
                        y_coord: loc.y_coord,
                        z_coord: loc.z_coord
                    });
                    remainingQty -= qtyToStore;
                    loc.used_capacity += qtyToStore;
                }
            }
            // B: Crear nuevas ubicaciones respetando la capacidad y estructura del depósito
            if (remainingQty > 0 && grid_config) {
                const { aisles, sections, levels } = grid_config;
                const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
                // Track occupied slots. A slot is occupied if its used_capacity is > 0
                // Since we create on the fly, any location in allLocs has at least some capacity used (or it was just created in this loop)
                const existingCoordsMap = new Map();
                for (const loc of allLocs) {
                    existingCoordsMap.set(`${loc.x_coord}-${loc.y_coord}-${loc.z_coord}`, loc.used_capacity);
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
                    if (aInSameAisle !== bInSameAisle)
                        return aInSameAisle - bInSameAisle;
                    if (fifoEnabled && a.z !== b.z)
                        return a.z - b.z;
                    if (a.y !== b.y)
                        return a.y - b.y;
                    return a.x - b.x;
                });
                // Iterar sobre los slots posibles para llenarlos
                for (const slot of allPossibleSlots) {
                    if (remainingQty <= 0)
                        break;
                    const coordKey = `${slot.x}-${slot.y}-${slot.z}`;
                    const usedCap = existingCoordsMap.get(coordKey) || 0;
                    const availableSpace = maxCapacity - usedCap;
                    if (availableSpace > 0) {
                        const qtyToStore = Math.min(remainingQty, availableSpace);
                        const codeName = `P${alphabet[slot.y]}-C${slot.x + 1}-L${slot.z}`;
                        // Verificar si el slot físico ya existía en DB con OTRO producto pero tenía espacio (usualmente no entra acá por restricción de índole, pero por las dudas)
                        const existingLocInDb = allLocs.find((l) => l.x_coord === slot.x && l.y_coord === slot.y && l.z_coord === slot.z);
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
                        }
                        else {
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
            if (a.y_coord !== b.y_coord)
                return a.y_coord - b.y_coord;
            if (a.x_coord !== b.x_coord)
                return a.x_coord - b.x_coord;
            return a.z_coord - b.z_coord;
        });
        res.json({
            plan: combinedPlan
        });
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
router.post('/smart-putaway/execute', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { plan, warehouse_id } = req.body;
    if (!plan || !Array.isArray(plan) || !warehouse_id) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos.' });
    }
    try {
        yield (0, db_1.query)('BEGIN');
        for (const step of plan) {
            if (step.action === 'UPDATE' && step.location_id) {
                const idField = step.is_input ? 'input_id' : 'variant_id';
                const existing = yield (0, db_1.query)(`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND ${idField} = $2`, [step.location_id, step.item_id]);
                if (existing.rows.length > 0) {
                    yield (0, db_1.query)(`UPDATE stock_by_location SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`, [step.qty, existing.rows[0].id]);
                }
                else {
                    yield (0, db_1.query)(`INSERT INTO stock_by_location (empresa_id, location_id, ${idField}, quantity) VALUES ($1, $2, $3, $4)`, [empresaId, step.location_id, step.item_id, step.qty]);
                }
            }
            else if (step.action === 'CREATE') {
                const idField = step.is_input ? 'input_id' : 'variant_id';
                const locRes = yield (0, db_1.query)(`INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord)
                     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, [empresaId, warehouse_id, step.code, step.code, step.x_coord, step.y_coord, step.z_coord]);
                const newLocId = locRes.rows[0].id;
                yield (0, db_1.query)(`INSERT INTO stock_by_location (empresa_id, location_id, ${idField}, quantity) VALUES ($1, $2, $3, $4)`, [empresaId, newLocId, step.item_id, step.qty]);
            }
        }
        yield (0, db_1.query)('COMMIT');
        res.json({ message: 'Almacenamiento Inteligente ejecutado con éxito.' });
    }
    catch (e) {
        yield (0, db_1.query)('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
router.post('/remove-stock', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { location_id, sku, quantity, reason } = req.body;
    if (!location_id || !sku || !quantity || !reason) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos: Ubicación, SKU, Cantidad y Motivo.' });
    }
    try {
        yield (0, db_1.query)('BEGIN');
        // 1. Encontrar itemRecord (variant o input)
        let isInput = false;
        let itemRecord = null;
        let variantRes = yield (0, db_1.query)('SELECT v.id, a.type, v.barcode FROM variants v JOIN articles a ON v.articleid = a.id WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = $2', [sku, empresaId]);
        if (variantRes.rows.length === 0) {
            const inputRes = yield (0, db_1.query)('SELECT id, type, sku as barcode FROM inputs WHERE sku = $1 AND empresa_id = $2', [sku, empresaId]);
            if (inputRes.rows.length === 0) {
                yield (0, db_1.query)('ROLLBACK');
                return res.status(400).json({ error: `Artículo (${sku}) no encontrado en el catálogo.` });
            }
            itemRecord = inputRes.rows[0];
            isInput = true;
        }
        else {
            itemRecord = variantRes.rows[0];
        }
        const idField = isInput ? 'input_id' : 'variant_id';
        const existing = yield (0, db_1.query)(`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND ${idField} = $2 AND empresa_id = $3 LIMIT 1`, [location_id, itemRecord.id, empresaId]);
        if (existing.rows.length === 0) {
            yield (0, db_1.query)('ROLLBACK');
            return res.status(400).json({ error: 'No hay stock registrado de este artículo en esta ubicación.' });
        }
        const currentQty = Number(existing.rows[0].quantity);
        const removeQty = Number(quantity);
        if (removeQty > currentQty) {
            yield (0, db_1.query)('ROLLBACK');
            return res.status(400).json({ error: `No puedes retirar ${removeQty} unidades. Solo hay ${currentQty} unidades disponibles.` });
        }
        if (currentQty === removeQty) {
            yield (0, db_1.query)('DELETE FROM stock_by_location WHERE id = $1', [existing.rows[0].id]);
            // Si la ubicación quedó completamente vacía de todos sus artículos, la eliminamos para liberar el espacio visual
            const remainingStock = yield (0, db_1.query)('SELECT COUNT(*) FROM stock_by_location WHERE location_id = $1', [location_id]);
            if (Number(remainingStock.rows[0].count) === 0) {
                yield (0, db_1.query)('DELETE FROM warehouse_locations WHERE id = $1', [location_id]);
            }
        }
        else {
            yield (0, db_1.query)('UPDATE stock_by_location SET quantity = quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [removeQty, existing.rows[0].id]);
        }
        // Registrar en historial de movimientos
        const userId = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.id) || 1;
        yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, ${idField}, type, direction, quantity, notes)
             VALUES ($1, $2, $3, 'adjustment', 'out', $4, $5)`, [empresaId, userId, itemRecord.id, removeQty, `Retiro WMS (${location_id}): ${reason}`]);
        yield (0, db_1.query)('COMMIT');
        res.json({ success: true, message: 'Stock retirado correctamente.' });
    }
    catch (e) {
        yield (0, db_1.query)('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
router.post('/storage', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { location_id, sku, variant_id, input_id, quantity } = req.body;
    if ((!sku && !variant_id && !input_id) || !location_id) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos: SKU/VariantID/InputID y Ubicación.' });
    }
    try {
        yield (0, db_1.query)('BEGIN');
        // 1. Validar ubicación y obtener tipo de depósito
        const locRes = yield (0, db_1.query)(`SELECT l.id, w.type FROM warehouse_locations l 
             JOIN warehouses w ON l.warehouse_id = w.id 
             WHERE l.id = $1 AND l.empresa_id = $2`, [location_id, empresaId]);
        if (locRes.rows.length === 0)
            throw new Error('Ubicación no encontrada o inválida.');
        const whType = locRes.rows[0].type;
        // 2. Buscar variante/input y su tipo de producto
        let isInput = false;
        let foundId;
        let articleType;
        if (variant_id) {
            const variantRes = yield (0, db_1.query)(`SELECT v.id, a.type FROM variants v 
                 JOIN articles a ON v.articleid = a.id 
                 WHERE v.id = $1 AND a.empresa_id = $2`, [variant_id, empresaId]);
            if (variantRes.rows.length === 0)
                throw new Error(`Variante (${variant_id}) no encontrada.`);
            foundId = variantRes.rows[0].id;
            articleType = variantRes.rows[0].type;
        }
        else if (input_id) {
            const inpRes = yield (0, db_1.query)('SELECT id, type FROM inputs WHERE id = $1 AND empresa_id = $2', [input_id, empresaId]);
            if (inpRes.rows.length === 0)
                throw new Error(`Insumo (${input_id}) no encontrado.`);
            foundId = inpRes.rows[0].id;
            articleType = inpRes.rows[0].type;
            isInput = true;
        }
        else {
            // Buscar por SKU
            const variantRes = yield (0, db_1.query)(`SELECT v.id, a.type FROM variants v 
                 JOIN articles a ON v.articleid = a.id 
                 WHERE (v.barcode = $1 OR a.sku = $1) AND a.empresa_id = $2`, [sku, empresaId]);
            if (variantRes.rows.length > 0) {
                foundId = variantRes.rows[0].id;
                articleType = variantRes.rows[0].type;
            }
            else {
                // Check if it's an input
                const inpRes = yield (0, db_1.query)('SELECT id, type FROM inputs WHERE sku = $1 AND empresa_id = $2', [sku, empresaId]);
                if (inpRes.rows.length === 0)
                    throw new Error(`Artículo (${sku}) no encontrado.`);
                foundId = inpRes.rows[0].id;
                articleType = inpRes.rows[0].type;
                isInput = true;
            }
        }
        // 3. Validación de Restricción de Almacén (MP -> MP, PT -> PT, etc.)
        if (articleType !== whType) {
            yield (0, db_1.query)('ROLLBACK');
            return res.status(400).json({
                error: `Restricción de Almacén: Un artículo tipo [${articleType}] no puede ingresarse en un almacén de tipo [${whType}].`
            });
        }
        // 4. Registrar en stock_by_location (UPSERT/Unificación)
        const idField = isInput ? 'input_id' : 'variant_id';
        const existing = yield (0, db_1.query)(`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND ${idField} = $2 AND empresa_id = $3 LIMIT 1`, [location_id, foundId, empresaId]);
        if (existing.rows.length > 0) {
            yield (0, db_1.query)('UPDATE stock_by_location SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [quantity || 0, existing.rows[0].id]);
        }
        else {
            yield (0, db_1.query)(`INSERT INTO stock_by_location (empresa_id, location_id, ${idField}, quantity)
                 VALUES ($1, $2, $3, $4)`, [empresaId, location_id, foundId, quantity || 0]);
        }
        yield (0, db_1.query)('COMMIT');
        res.json({ success: true, message: 'Stock actualizado y unificado correctamente.' });
    }
    catch (e) {
        yield (0, db_1.query)('ROLLBACK');
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 4b. AUTO-LOCATE: Ejecutar todas las tareas de putaway de un remito
// ==========================================
router.post('/remitos/:remitoId/auto-locate', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { remitoId } = req.params;
    try {
        const tasksRes = yield (0, db_1.query)(`SELECT id, warehouse_id FROM putaway_tasks 
             WHERE remito_id = $1 AND empresa_id = $2 AND status IN ('pending', 'in_progress')`, [remitoId, empresaId]);
        if (tasksRes.rows.length === 0) {
            return res.json({ success: true, message: 'No hay tareas de ubicación pendientes.', items_located: 0 });
        }
        yield (0, db_1.query)('BEGIN');
        let totalSteps = 0;
        for (const task of tasksRes.rows) {
            const stepsRes = yield (0, db_1.query)('SELECT * FROM putaway_task_steps WHERE task_id = $1 AND status = $2 ORDER BY step_order', [task.id, 'pending']);
            if (stepsRes.rows.length === 0)
                continue;
            yield (0, db_1.query)('UPDATE putaway_tasks SET status = $1 WHERE id = $2', ['in_progress', task.id]);
            for (const step of stepsRes.rows) {
                if (step.action === 'UPDATE' && step.location_id) {
                    const idField = step.variant_id ? 'variant_id' : 'input_id';
                    const itemId = step.variant_id || step.input_id;
                    const existing = yield (0, db_1.query)(`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND ${idField} = $2`, [step.location_id, itemId]);
                    if (existing.rows.length > 0) {
                        yield (0, db_1.query)('UPDATE stock_by_location SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [step.quantity, existing.rows[0].id]);
                    }
                    else {
                        yield (0, db_1.query)(`INSERT INTO stock_by_location (empresa_id, location_id, ${idField}, quantity) VALUES ($1, $2, $3, $4)`, [empresaId, step.location_id, itemId, step.quantity]);
                    }
                }
                else if (step.action === 'CREATE') {
                    const idField = step.variant_id ? 'variant_id' : 'input_id';
                    const itemId = step.variant_id || step.input_id;
                    const locRes = yield (0, db_1.query)(`INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord)
                         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, [empresaId, task.warehouse_id, step.location_code, step.location_code,
                        step.x_coord, step.y_coord, step.z_coord]);
                    const newLocId = locRes.rows[0].id;
                    yield (0, db_1.query)(`INSERT INTO stock_by_location (empresa_id, location_id, ${idField}, quantity) VALUES ($1, $2, $3, $4)`, [empresaId, newLocId, itemId, step.quantity]);
                    yield (0, db_1.query)('UPDATE putaway_task_steps SET location_id = $1 WHERE id = $2', [newLocId, step.id]);
                }
                yield (0, db_1.query)('UPDATE putaway_task_steps SET status = $1, completed_at = CURRENT_TIMESTAMP WHERE id = $2', ['completed', step.id]);
                totalSteps++;
            }
            yield (0, db_1.query)('UPDATE putaway_tasks SET status = $1, completed_at = CURRENT_TIMESTAMP WHERE id = $2', ['completed', task.id]);
        }
        yield (0, db_1.query)('COMMIT');
        res.json({ success: true, message: `Ubicación automática completada: ${totalSteps} paso(s).`, items_located: totalSteps });
    }
    catch (e) {
        yield (0, db_1.query)('ROLLBACK');
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 5. PICKING: Confirmación de Picking
// ==========================================
router.post('/picking/confirm', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { sale_order_id, route_id, items } = req.body;
    if ((!sale_order_id && !route_id) || !items || !Array.isArray(items)) {
        return res.status(400).json({ error: 'Faltan parámetros requeridos: ID de pedido o ruta, y lista de items.' });
    }
    try {
        // --- VALIDACIÓN: todos los seriales asignados deben ser escaneados para artículos trazables ---
        if (route_id) {
            const routeItemsRes = yield (0, db_1.query)('SELECT sale_order_id FROM logistics_route_items WHERE route_id = $1', [route_id]);
            const orderIds = routeItemsRes.rows.map(r => r.sale_order_id);
            if (orderIds.length > 0) {
                // Check if any item in the route is trazable and has assigned serials
                const trazableCheck = yield (0, db_1.query)(`
                    SELECT soi.variant_id, si.article_name, count(psa.id) as assigned_count,
                           coalesce((SELECT count(*) FROM unnest($2::int[]) AS i(v) WHERE i.v = soi.variant_id), 0) as scanned_count
                    FROM sale_order_items soi
                    JOIN variants v ON v.id = soi.variant_id
                    JOIN articles si ON si.id = v.article_id
                    LEFT JOIN picking_serial_assignments psa ON psa.sale_order_item_id = soi.id AND psa.status = 'assigned'
                    WHERE soi.order_id = ANY($1::int[])
                    GROUP BY soi.variant_id, si.article_name
                    HAVING count(psa.id) > 0
                `, [orderIds]);
                for (const tz of trazableCheck.rows) {
                    const itemFromReq = items.find((i) => i.variant_id === tz.variant_id);
                    const scannedSerials = ((itemFromReq === null || itemFromReq === void 0 ? void 0 : itemFromReq.serials) || []).filter((s) => s);
                    if (scannedSerials.length < Number(tz.assigned_count)) {
                        return res.status(400).json({
                            error: `Faltan escanear seriales para ${tz.article_name}: se requieren ${tz.assigned_count}, se escanearon ${scannedSerials.length}`
                        });
                    }
                }
            }
        }
        yield (0, db_1.query)('BEGIN');
        if (route_id) {
            // Picking by Route (Wave Picking)
            // Update all orders in this route
            const routeItemsRes = yield (0, db_1.query)('SELECT sale_order_id FROM logistics_route_items WHERE route_id = $1', [route_id]);
            const orderIds = routeItemsRes.rows.map(r => r.sale_order_id);
            if (orderIds.length > 0) {
                yield (0, db_1.query)('UPDATE sale_orders SET status = $1 WHERE id = ANY($2::int[]) AND empresa_id = $3', ['picked', orderIds, empresaId]);
                // Distribute picked quantities to individual sale_order_items by variant_id
                // Since this groups by variant, we update all items of a variant until the picked amount runs out.
                for (const item of items) {
                    let remainingToAssign = item.picked;
                    if (remainingToAssign <= 0)
                        continue;
                    const activeItems = yield (0, db_1.query)(`
                        SELECT soi.id, soi.quantity, coalesce(soi.picked_quantity, 0) as picked
                        FROM sale_order_items soi
                        WHERE soi.order_id = ANY($1::int[]) AND soi.variant_id = $2
                        ORDER BY soi.id ASC
                    `, [orderIds, item.variant_id]);
                    for (const soi of activeItems.rows) {
                        const needed = soi.quantity - soi.picked;
                        if (needed > 0 && remainingToAssign > 0) {
                            const assign = Math.min(needed, remainingToAssign);
                            yield (0, db_1.query)(`UPDATE sale_order_items SET picked_quantity = coalesce(picked_quantity, 0) + $1 WHERE id = $2`, [assign, soi.id]);
                            remainingToAssign -= assign;
                        }
                    }
                    // --- EXTRACCIÓN WMS ---
                    let wmsRemainingToPick = item.picked;
                    if (wmsRemainingToPick > 0) {
                        const stockLocs = yield (0, db_1.query)(`
                            SELECT sl.id, sl.quantity, l.code
                            FROM stock_by_location sl
                            JOIN warehouse_locations l ON sl.location_id = l.id
                            WHERE sl.variant_id = $1 AND sl.quantity > 0 AND sl.empresa_id = $2
                            ORDER BY l.z_coord ASC, l.y_coord ASC, l.x_coord ASC
                        `, [item.variant_id, empresaId]);
                        for (const loc of stockLocs.rows) {
                            if (wmsRemainingToPick <= 0)
                                break;
                            const available = Number(loc.quantity);
                            const toRemove = Math.min(available, wmsRemainingToPick);
                            if (available === toRemove) {
                                yield (0, db_1.query)('DELETE FROM stock_by_location WHERE id = $1', [loc.id]);
                            }
                            else {
                                yield (0, db_1.query)('UPDATE stock_by_location SET quantity = quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [toRemove, loc.id]);
                            }
                            const userId = ((_b = req.user) === null || _b === void 0 ? void 0 : _b.id) || 1;
                            yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, variant_id, type, direction, quantity, notes)
                                 VALUES ($1, $2, $3, 'sale', 'out', $4, $5)`, [empresaId, userId, item.variant_id, toRemove, `Extracción WMS (${loc.code}): Picking Hoja de Ruta #${route_id}`]);
                            wmsRemainingToPick -= toRemove;
                        }
                    }
                }
            }
        }
        else if (sale_order_id) {
            // Original Single-Order Picking
            yield (0, db_1.query)('UPDATE sale_orders SET status = $1 WHERE id = $2 AND empresa_id = $3', ['picked', sale_order_id, empresaId]);
            for (const item of items) {
                yield (0, db_1.query)(`UPDATE sale_order_items SET picked_quantity = $1 WHERE id = $2`, [item.picked, item.id]);
                // --- EXTRACCIÓN WMS ---
                let wmsRemainingToPick = item.picked;
                if (wmsRemainingToPick > 0) {
                    const stockLocs = yield (0, db_1.query)(`
                         SELECT sl.id, sl.quantity, l.code
                         FROM stock_by_location sl
                         JOIN warehouse_locations l ON sl.location_id = l.id
                         WHERE sl.variant_id = $1 AND sl.quantity > 0 AND sl.empresa_id = $2
                         ORDER BY l.z_coord ASC, l.y_coord ASC, l.x_coord ASC
                     `, [item.variant_id, empresaId]);
                    for (const loc of stockLocs.rows) {
                        if (wmsRemainingToPick <= 0)
                            break;
                        const available = Number(loc.quantity);
                        const toRemove = Math.min(available, wmsRemainingToPick);
                        if (available === toRemove) {
                            yield (0, db_1.query)('DELETE FROM stock_by_location WHERE id = $1', [loc.id]);
                        }
                        else {
                            yield (0, db_1.query)('UPDATE stock_by_location SET quantity = quantity - $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [toRemove, loc.id]);
                        }
                        const userId = ((_c = req.user) === null || _c === void 0 ? void 0 : _c.id) || 1;
                        yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, variant_id, type, direction, quantity, notes)
                              VALUES ($1, $2, $3, 'sale', 'out', $4, $5)`, [empresaId, userId, item.variant_id, toRemove, `Extracción WMS (${loc.code}): Picking Pedido #${sale_order_id}`]);
                        wmsRemainingToPick -= toRemove;
                    }
                }
            }
        }
        // Handle serial assignments for trazable items → set to in_transit
        if (route_id) {
            for (const item of items) {
                if (item.serials && Array.isArray(item.serials) && item.serials.length > 0) {
                    const { confirmPickedSerials } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
                    yield confirmPickedSerials(empresaId, item.serials, null, null, 'in_transit', route_id);
                }
            }
            // Liberar seriales asignados que NO fueron escaneados (no encontrados por el picker)
            if (true) {
                yield (0, db_1.query)(`
                    UPDATE picking_serial_assignments psa SET status = 'released', updated_at = CURRENT_TIMESTAMP
                    WHERE psa.status = 'assigned'
                      AND EXISTS (
                        SELECT 1 FROM logistics_route_items ri
                        WHERE ri.route_id = $1 AND ri.sale_order_id = (
                            SELECT order_id FROM sale_order_items WHERE id = psa.sale_order_item_id
                        )
                      )
                `, [route_id]);
                yield (0, db_1.query)(`
                    UPDATE serial_items si SET status = 'in_stock', sale_order_id = NULL, updated_at = CURRENT_TIMESTAMP
                    WHERE si.serial_number IN (
                        SELECT psa.serial_number FROM picking_serial_assignments psa
                        WHERE psa.status = 'released'
                    )
                `);
            }
        }
        else if (sale_order_id) {
            for (const item of items) {
                if (item.serials && Array.isArray(item.serials) && item.serials.length > 0) {
                    const { confirmPickedSerials } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
                    yield confirmPickedSerials(empresaId, item.serials, sale_order_id, null, 'in_transit');
                }
            }
        }
        yield (0, db_1.query)('COMMIT');
        res.json({ message: 'Picking confirmado correctamente' });
    }
    catch (e) {
        yield (0, db_1.query)('ROLLBACK');
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 5. SERIAL SCAN & TMS ENDPOINTS
// ==========================================
/**
 * Escaneo único de serie durante picking.
 * Valida que la serie exista, pertenezca al SKU correcto de la ruta,
 * y esté en la ubicación esperada.
 */
router.post('/picking/scan-serial', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { route_id, serial } = req.body;
    if (!route_id || !serial) {
        return res.status(400).json({ valid: false, error: 'Faltan route_id o serial' });
    }
    try {
        // 1. Resolver la serie: a qué variant_id/input_id pertenece
        const serialRes = yield (0, db_1.query)(`
            SELECT si.id, si.serial_number, si.variant_id, si.input_id, si.location_id, si.status,
                   si.warehouse_id, wl.code as location_code, w.name as warehouse_name,
                   a.name as article_name, a.sku, v.barcode,
                   col.name as color_name, sz.code as size_code
            FROM serial_items si
            LEFT JOIN variants v ON si.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN colors col ON v.colorid = col.id
            LEFT JOIN sizes sz ON v.sizeid = sz.id
            LEFT JOIN warehouse_locations wl ON si.location_id = wl.id
            LEFT JOIN warehouses w ON si.warehouse_id = w.id
            WHERE si.serial_number = $1 AND si.empresa_id = $2
        `, [serial, empresaId]);
        if (serialRes.rows.length === 0) {
            return res.json({ valid: false, error: 'Número de Serie no encontrado en el sistema' });
        }
        const s = serialRes.rows[0];
        // 2. Verificar que la serie esté asignada a este pedido/ruta
        if (s.status === 'in_stock') {
            // Serie disponible pero no asignada → intentar reemplazo automático
            const neededRes = yield (0, db_1.query)(`
                SELECT soi.id as sale_order_item_id
                FROM logistics_route_items ri
                JOIN sale_orders so ON ri.sale_order_id = so.id
                JOIN sale_order_items soi ON so.id = soi.order_id
                WHERE ri.route_id = $1 AND soi.variant_id = $2 AND so.empresa_id = $3
                  AND soi.quantity > (
                      SELECT COUNT(*) FROM picking_serial_assignments psa
                      WHERE psa.sale_order_item_id = soi.id AND psa.status = 'assigned'
                  )
                LIMIT 1
            `, [route_id, s.variant_id, empresaId]);
            if (neededRes.rows.length > 0) {
                yield (0, db_1.query)(`
                    INSERT INTO picking_serial_assignments (empresa_id, sale_order_item_id, serial_number, variant_id, status)
                    VALUES ($1, $2, $3, $4, 'assigned')
                `, [empresaId, neededRes.rows[0].sale_order_item_id, serial, s.variant_id]);
                yield (0, db_1.query)(`
                    UPDATE serial_items SET status = 'assigned', sale_order_id = (
                        SELECT order_id FROM sale_order_items WHERE id = $1
                    ), updated_at = CURRENT_TIMESTAMP WHERE id = $2
                `, [neededRes.rows[0].sale_order_item_id, s.id]);
                s.status = 'assigned';
            }
            else {
                // No hay cupo → intercambiar con un serial ya asignado del mismo variant
                const swapRes = yield (0, db_1.query)(`
                    SELECT psa.id as assign_id, psa.sale_order_item_id
                    FROM picking_serial_assignments psa
                    JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
                    JOIN logistics_route_items ri ON ri.sale_order_id = soi.order_id
                    WHERE ri.route_id = $1 AND psa.variant_id = $2 AND psa.status = 'assigned'
                    LIMIT 1
                `, [route_id, s.variant_id]);
                if (swapRes.rows.length > 0) {
                    const oldSerialRes = yield (0, db_1.query)(`
                        UPDATE picking_serial_assignments SET serial_number = $1, updated_at = CURRENT_TIMESTAMP
                        WHERE id = $2 AND status = 'assigned'
                        RETURNING serial_number
                    `, [serial, swapRes.rows[0].assign_id]);
                    if (oldSerialRes.rows.length > 0) {
                        const oldSerial = oldSerialRes.rows[0].serial_number;
                        yield (0, db_1.query)(`UPDATE serial_items SET status = 'in_stock', sale_order_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE serial_number = $1 AND empresa_id = $2`, [oldSerial, empresaId]);
                        yield (0, db_1.query)(`UPDATE serial_items SET status = 'assigned', updated_at = CURRENT_TIMESTAMP WHERE id = $1`, [s.id]);
                        s.status = 'assigned';
                    }
                }
            }
        }
        if (s.status !== 'assigned') {
            return res.json({
                valid: false,
                error: `Serie en estado "${s.status}" — debe estar "Asignada" para poder pickearla`,
                serial: s.serial_number,
                current_status: s.status
            });
        }
        // 3. Verificar que la serie pertenece a un item de la ruta
        const routeItemRes = yield (0, db_1.query)(`
            SELECT ri.id, soi.id as sale_order_item_id
            FROM logistics_route_items ri
            JOIN sale_orders so ON ri.sale_order_id = so.id
            JOIN sale_order_items soi ON so.id = soi.order_id
            JOIN picking_serial_assignments psa ON psa.sale_order_item_id = soi.id
            WHERE ri.route_id = $1 AND psa.serial_number = $2 AND psa.empresa_id = $3
            LIMIT 1
        `, [route_id, serial, empresaId]);
        if (routeItemRes.rows.length === 0) {
            return res.json({ valid: false, error: 'Esta serie no está asignada a ningún artículo de la Hoja de Ruta actual' });
        }
        // 4. Obtener ubicación esperada para este variant_id en la ruta
        const locRes = yield (0, db_1.query)(`
            SELECT loc.aisle, loc.bay, loc.level, loc.code as location_code,
                   a.trazable, v.id as variant_id
            FROM logistics_route_items ri
            JOIN sale_orders so ON ri.sale_order_id = so.id
            JOIN sale_order_items soi ON so.id = soi.order_id
            JOIN variants v ON soi.variant_id = v.id
            JOIN articles a ON v.articleid = a.id
            LEFT JOIN LATERAL (
                SELECT CHR(65 + wl.y_coord) as aisle, (wl.x_coord + 1) as bay, wl.z_coord as level, wl.code
                FROM stock_by_location sl
                JOIN warehouse_locations wl ON sl.location_id = wl.id
                WHERE sl.variant_id = v.id AND sl.quantity > 0 AND sl.empresa_id = $2
                ORDER BY sl.quantity DESC
                LIMIT 1
            ) loc ON true
            WHERE ri.route_id = $1 AND soi.variant_id = $3 AND so.empresa_id = $2
            LIMIT 1
        `, [route_id, empresaId, s.variant_id]);
        const expectedLocation = locRes.rows[0] || {};
        // 5. Validar que la ubicación de la serie coincida con la esperada
        const serialLocationCode = s.location_code || '';
        const expectedLocationCode = expectedLocation.location_code || '';
        if (serialLocationCode && expectedLocationCode && serialLocationCode !== expectedLocationCode) {
            return res.json({
                valid: false,
                error: `Serie incorrecta para esta ubicación. La serie está en "${serialLocationCode}", se esperaba "${expectedLocationCode}"`,
                serial: s.serial_number,
                serial_location: serialLocationCode,
                expected_location: expectedLocationCode
            });
        }
        // 6. Todo válido — devolver información del item
        res.json({
            valid: true,
            serial: {
                serial_number: s.serial_number,
                variant_id: s.variant_id,
                article_name: s.article_name,
                sku: s.sku,
                barcode: s.barcode,
                color_name: s.color_name,
                size_code: s.size_code,
                location_code: serialLocationCode,
                warehouse_name: s.warehouse_name
            },
            location: {
                aisle: expectedLocation.aisle,
                bay: expectedLocation.bay,
                level: expectedLocation.level,
                code: expectedLocationCode
            }
        });
    }
    catch (e) {
        res.status(500).json({ valid: false, error: e.message });
    }
}));
/**
 * TMS: Asignar seriales (FIFO) a todos los items trazables de las órdenes en una ruta
 */
router.post('/routes/:id/assign-serials', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    try {
        const { assignSerialsForOrder } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
        // Obtener todos los sale_order_ids de la ruta
        const orderRes = yield (0, db_1.query)(`
            SELECT DISTINCT ri.sale_order_id
            FROM logistics_route_items ri
            WHERE ri.route_id = $1
        `, [id]);
        const results = [];
        for (const row of orderRes.rows) {
            const result = yield assignSerialsForOrder(empresaId, row.sale_order_id);
            results.push({ sale_order_id: row.sale_order_id, items: result });
        }
        res.json({ success: true, route_id: Number(id), assignments: results });
    }
    catch (e) {
        res.status(500).json({ error: 'Error al asignar seriales en ruta', detail: e.message });
    }
}));
/**
 * TMS: Confirmar entrega exitosa — seriales pasan a sold/consumed
 */
router.put('/routes/:id/delivery/confirm', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    const { serials, sale_id } = req.body;
    if (!serials || !Array.isArray(serials) || serials.length === 0) {
        return res.status(400).json({ error: 'Faltan seriales a confirmar' });
    }
    try {
        const { confirmDeliveryComplete } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
        const result = yield confirmDeliveryComplete(empresaId, serials, sale_id || null, Number(id));
        if (result.updated === 0) {
            return res.status(404).json({ error: 'Ningún serial estaba en estado En Tránsito' });
        }
        res.json({ message: `Entrega confirmada: ${result.updated} serial(es) marcados como vendido(s)` });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
/**
 * TMS: Reportar entrega fallida — seriales pasan a return_rejected
 */
router.put('/routes/:id/delivery/fail', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    const { serials, failure_reason } = req.body;
    if (!serials || !Array.isArray(serials) || serials.length === 0) {
        return res.status(400).json({ error: 'Faltan seriales' });
    }
    try {
        const { confirmFailedDelivery } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
        const result = yield confirmFailedDelivery(empresaId, serials, Number(id), failure_reason || 'Sin especificar');
        if (result.updated === 0) {
            return res.status(404).json({ error: 'Ningún serial estaba en estado En Tránsito' });
        }
        res.json({ message: `Entrega fallida registrada: ${result.updated} serial(es) en estado Rechazado en Retorno` });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
/**
 * WMS: Reingreso físico de serial rechazado (devolución/putaway)
 * Escanea serial + nueva ubicación → disponible o bloqueado por calidad
 */
router.post('/returns/receive-serial', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { serial, location_id, warehouse_id, status_after_return, notes } = req.body;
    if (!serial || !location_id || !warehouse_id) {
        return res.status(400).json({ error: 'Faltan datos: serial, location_id, warehouse_id' });
    }
    try {
        const { confirmReturnReceipt } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
        const result = yield confirmReturnReceipt(empresaId, serial, location_id, warehouse_id, status_after_return || 'in_stock', notes || '');
        if (result.updated === 0) {
            return res.status(400).json({
                error: result.error || 'No se pudo procesar el reingreso. Verifique que el serial esté en estado "Rechazado en Retorno"'
            });
        }
        const statusLabel = status_after_return === 'blocked_qc' ? 'Bloqueado por Control de Calidad' : 'Disponible';
        res.json({ message: `Serial reingresado como "${statusLabel}" correctamente` });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 6. DIRECTIONS API PROXY (server-side to avoid CORS & key exposure)
// ==========================================
router.get('/directions', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { origin, destination } = req.query;
        if (!origin || !destination) {
            return res.status(400).json({ error: 'Faltan origin o destination' });
        }
        const apiKey = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'GOOGLE_MAPS_API_KEY no configurada en el servidor' });
        }
        const response = yield axios_1.default.get('https://maps.googleapis.com/maps/api/directions/json', {
            params: { origin, destination, key: apiKey },
            timeout: 10000
        });
        res.json(response.data);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 7. RUTA: Optimización Inteligente
// ==========================================
router.post('/optimize-preview', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { points } = req.body;
    try {
        const optimized = yield logisticsHelper_1.logisticsHelper.optimizeRoute(points);
        res.json(optimized);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/routes/:id/optimize', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    try {
        // Obtener puntos de la ruta (coordenadas de clientes)
        const pointsRes = yield (0, db_1.query)(`
            SELECT c.latitud, c.longitud 
            FROM logistics_route_items ri
            LEFT JOIN sales s ON ri.sale_id = s.id
            LEFT JOIN customers c ON s.customer_id = c.id
            WHERE ri.route_id = $1`, [id]);
        const points = pointsRes.rows.map(r => ({ lat: Number(r.latitud), lng: Number(r.longitud) }));
        const optimized = yield logisticsHelper_1.logisticsHelper.optimizeRoute(points);
        if (optimized) {
            yield (0, db_1.query)('UPDATE logistics_routes SET optimized_path = $1, status = \'optimized\' WHERE id = $2', [JSON.stringify(optimized.geometry), id]);
        }
        res.json({ success: true, optimized });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/optimize-zone/:zoneId', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { zoneId } = req.params;
    try {
        const zone = yield (0, db_1.query)(`SELECT * FROM logistics_zones WHERE id = $1 AND empresa_id = $2`, [zoneId, empresaId]);
        if (!zone.rows[0])
            return res.status(404).json({ error: 'Zona no encontrada.' });
        // Get company location as origin
        const company = yield (0, db_1.query)(`SELECT latitud, longitud FROM empresas WHERE id = $1`, [empresaId]);
        const origin = ((_b = company.rows[0]) === null || _b === void 0 ? void 0 : _b.latitud)
            ? { lat: Number(company.rows[0].latitud), lng: Number(company.rows[0].longitud) }
            : { lat: -34.6037, lng: -58.3816 };
        // Get pending sale_orders with coords for this zone
        let zoneOrders;
        if (zone.rows[0].polygon_geojson) {
            try {
                const polygon = JSON.parse(zone.rows[0].polygon_geojson);
                const coordsText = polygon.coordinates[0].map((c) => `${c[0]} ${c[1]}`).join(',');
                zoneOrders = yield (0, db_1.query)(`
                    SELECT id, customer_name, latitud, longitud, total, total_weight_kg, total_volume_m3
                    FROM sale_orders WHERE empresa_id = $1
                    AND status IN ('confirmed','picked','invoiced') AND latitud IS NOT NULL AND longitud IS NOT NULL
                    AND ST_Contains(ST_GeomFromText('POLYGON((${coordsText}))', 4326), ST_SetSRID(ST_MakePoint(longitud, latitud), 4326))
                `, [empresaId]);
            }
            catch (_c) {
                zoneOrders = yield (0, db_1.query)(`
                    SELECT id, customer_name, latitud, longitud, total, total_weight_kg, total_volume_m3
                    FROM sale_orders WHERE empresa_id = $1
                    AND status IN ('confirmed','picked','invoiced') AND latitud IS NOT NULL AND longitud IS NOT NULL
                `, [empresaId]);
            }
        }
        else {
            zoneOrders = yield (0, db_1.query)(`
                SELECT id, customer_name, latitud, longitud, total, total_weight_kg, total_volume_m3
                FROM sale_orders WHERE empresa_id = $1
                AND status IN ('confirmed','picked','invoiced') AND latitud IS NOT NULL AND longitud IS NOT NULL
            `, [empresaId]);
        }
        if (zoneOrders.rows.length < 2) {
            return res.status(400).json({ error: 'Se necesitan al menos 2 órdenes con coordenadas en esta zona.' });
        }
        const points = [origin, ...zoneOrders.rows.map(r => ({ lat: Number(r.latitud), lng: Number(r.longitud) }))];
        const optimized = yield logisticsHelper_1.logisticsHelper.optimizeRoute(points);
        res.json({
            zone_id: Number(zoneId),
            zone_name: zone.rows[0].name,
            order_ids: zoneOrders.rows.map(r => r.id),
            geometry: (optimized === null || optimized === void 0 ? void 0 : optimized.geometry) || [],
            waypoints: (optimized === null || optimized === void 0 ? void 0 : optimized.waypoints) || [],
            total_orders: zoneOrders.rows.length,
            total_value: zoneOrders.rows.reduce((s, r) => s + Number(r.total || 0), 0),
            total_weight_kg: zoneOrders.rows.reduce((s, r) => s + Number(r.total_weight_kg || 0), 0),
            total_volume_m3: zoneOrders.rows.reduce((s, r) => s + Number(r.total_volume_m3 || 0), 0),
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/company-location', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const result = yield (0, db_1.query)('SELECT latitud, longitud, address, house_number FROM empresas WHERE id = $1', [empresaId]);
        res.json(result.rows[0] || { latitud: null, longitud: null });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/routes/:id/pdf', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const routeId = Number(req.params.id);
        // Simular que pedimos a ARBA y AFIP si no están guardados
        // Aquí conectamos con la lógica real de logisticsHelper
        const cotData = { cot: 'COT-SIMULADO-' + routeId };
        const remitoData = { remito_number: 'R 0003-' + String(routeId).padStart(8, '0'), cae: '73123456789012' };
        const pdfBuffer = yield logisticsHelper_1.logisticsHelper.generatePdfBuffer(routeId, empresaId, cotData, remitoData);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=COT_RUTA_${routeId}.pdf`);
        res.send(pdfBuffer);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/routes/:id/afip-remito', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const routeId = req.params.id;
        // Simular conexión a AFIP WSREM / Generación de CAE para Remito Electrónico
        // En un entorno de producción, esto requeriría certificados digitales para WSREM y WSFE
        const simulatedCAE = '8' + Math.floor(Math.random() * 9000000000000).toString().padStart(13, '0');
        const simulatedRemitoNumber = 'R0001-' + String(routeId).padStart(8, '0');
        const result = yield (0, db_1.query)('UPDATE logistics_routes SET afip_remito_number = $1, afip_cae = $2 WHERE id = $3 AND empresa_id = $4 RETURNING *', [simulatedRemitoNumber, simulatedCAE, routeId, empresaId]);
        if (result.rows.length === 0)
            return res.status(404).json({ error: 'Ruta no encontrada' });
        res.json({
            message: 'Remito Electrónico generado en AFIP correctamente',
            route: result.rows[0]
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/routes/:id/status', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    try {
        const { status } = req.body;
        const result = yield (0, db_1.query)('UPDATE logistics_routes SET status = $1 WHERE id = $2 AND empresa_id = $3 RETURNING *', [status, req.params.id, empresaId]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/routes/:id/stops/:stopId', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const { status } = req.body;
        // Un remito puede tener "completed" o "failed".
        // Si el stop marca completado, se completan los sale_orders asociados
        const riRes = yield (0, db_1.query)('UPDATE logistics_route_items SET status = $1 WHERE id = $2 RETURNING sale_order_id', [status, req.params.stopId]);
        if (status === 'completed' && ((_a = riRes.rows[0]) === null || _a === void 0 ? void 0 : _a.sale_order_id)) {
            yield (0, db_1.query)("UPDATE sale_orders SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = $1", [riRes.rows[0].sale_order_id]);
        }
        else if (status === 'failed' && ((_b = riRes.rows[0]) === null || _b === void 0 ? void 0 : _b.sale_order_id)) {
            // El pedido falló, se cancela o vuelve a cola (volverá al TMS si lo ponemos pending)
            // Mejor dejarlo "failed" para que el operador logístico decida.
            yield (0, db_1.query)("UPDATE sale_orders SET status = 'failed' WHERE id = $1", [riRes.rows[0].sale_order_id]);
        }
        res.json({ message: 'Stop updated' });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/routes/:id/location', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { lat, lng } = req.body;
        yield (0, db_1.query)('UPDATE logistics_routes SET current_lat = $1, current_lng = $2, last_location_update = CURRENT_TIMESTAMP WHERE id = $3', [lat, lng, req.params.id]);
        res.json({ message: 'Location updated' });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ==========================================
// 6. PLAYA DE RECEPCIÓN (INBOUND QUEUE)
// ==========================================
router.get('/inbound-queue', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const warehouseId = req.query.warehouse_id;
    if (!warehouseId) {
        return res.status(400).json({ error: 'Falta warehouse_id' });
    }
    try {
        // Obtenemos el stock contable de este depósito
        // y le restamos lo que ya está asignado a estanterías físicas (WMS)
        const sql = `
            SELECT sw.variant_id, sw.input_id, 
                   COALESCE(v.barcode, i.sku) as sku, 
                   COALESCE(a.name, i.name) as product_name,
                   COALESCE(a.type, i.type) as type,
                   sw.quantity as global_qty,
                   COALESCE((
                       SELECT SUM(sl.quantity) 
                       FROM stock_by_location sl 
                       JOIN warehouse_locations wl ON sl.location_id = wl.id
                       WHERE sl.variant_id = sw.variant_id AND wl.warehouse_id = sw.warehouse_id
                   ), 0) as wms_variant_qty,
                   COALESCE((
                       SELECT SUM(sl.quantity) 
                       FROM stock_by_location sl 
                       JOIN warehouse_locations wl ON sl.location_id = wl.id
                       WHERE sl.input_id = sw.input_id AND wl.warehouse_id = sw.warehouse_id
                   ), 0) as wms_input_qty
            FROM stock_by_warehouse sw
            LEFT JOIN variants v ON sw.variant_id = v.id
            LEFT JOIN articles a ON v.articleid = a.id
            LEFT JOIN inputs i ON sw.input_id = i.id
            WHERE sw.empresa_id = $1 AND sw.warehouse_id = $2
        `;
        const result = yield (0, db_1.query)(sql, [empresaId, warehouseId]);
        // Calcular la diferencia (Playa de Recepción)
        const inboundQueue = result.rows.map(r => {
            const wmsQty = r.variant_id ? Number(r.wms_variant_qty) : Number(r.wms_input_qty);
            const diff = Number(r.global_qty) - wmsQty;
            return Object.assign(Object.assign({}, r), { pending_putaway: diff });
        }).filter(r => r.pending_putaway > 0); // Solo mostramos los que faltan guardar en estantes
        res.json(inboundQueue);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
// ============================================================
// PUTAWAY TASKS (Tareas de ingreso generadas automáticamente)
// ============================================================
/**
 * Listar tareas de putaway
 */
router.get('/putaway-tasks', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { status, warehouse_id } = req.query;
    try {
        let sql = `
            SELECT pt.*, w.name as warehouse_name,
                (SELECT COUNT(*) FROM putaway_task_steps WHERE task_id = pt.id) as total_steps,
                (SELECT COUNT(*) FROM putaway_task_steps WHERE task_id = pt.id AND status = 'completed') as completed_steps
            FROM putaway_tasks pt
            JOIN warehouses w ON pt.warehouse_id = w.id
            WHERE pt.empresa_id = $1
        `;
        const params = [empresaId];
        if (status) {
            sql += ` AND pt.status = $${params.length + 1}`;
            params.push(status);
        }
        if (warehouse_id) {
            sql += ` AND pt.warehouse_id = $${params.length + 1}`;
            params.push(warehouse_id);
        }
        sql += ' ORDER BY pt.created_at DESC';
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
/**
 * Obtener detalle de una tarea con sus pasos
 */
router.get('/putaway-tasks/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    try {
        const taskRes = yield (0, db_1.query)('SELECT pt.*, w.name as warehouse_name FROM putaway_tasks pt JOIN warehouses w ON pt.warehouse_id = w.id WHERE pt.id = $1 AND pt.empresa_id = $2', [id, empresaId]);
        if (taskRes.rows.length === 0) {
            return res.status(404).json({ error: 'Tarea no encontrada' });
        }
        const stepsRes = yield (0, db_1.query)('SELECT * FROM putaway_task_steps WHERE task_id = $1 ORDER BY step_order', [id]);
        res.json(Object.assign(Object.assign({}, taskRes.rows[0]), { steps: stepsRes.rows }));
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
/**
 * Iniciar tarea (marcar como en progreso)
 */
router.post('/putaway-tasks/:id/start', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    const userId = (_b = req.user) === null || _b === void 0 ? void 0 : _b.id;
    try {
        const result = yield (0, db_1.query)(`UPDATE putaway_tasks SET status = 'in_progress', assigned_to = COALESCE($1, assigned_to) WHERE id = $2 AND empresa_id = $3 RETURNING *`, [userId || null, id, empresaId]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Tarea no encontrada' });
        }
        res.json(result.rows[0]);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
/**
 * Confirmar un paso de putaway (ejecuta el almacenamiento en ubicación)
 */
router.post('/putaway-tasks/:id/confirm-step/:stepId', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id, stepId } = req.params;
    try {
        // Verificar tarea
        const taskRes = yield (0, db_1.query)('SELECT * FROM putaway_tasks WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        if (taskRes.rows.length === 0) {
            return res.status(404).json({ error: 'Tarea no encontrada' });
        }
        // Verificar paso
        const stepRes = yield (0, db_1.query)('SELECT * FROM putaway_task_steps WHERE id = $1 AND task_id = $2 AND status = $3', [stepId, id, 'pending']);
        if (stepRes.rows.length === 0) {
            return res.status(400).json({ error: 'Paso no encontrado o ya completado' });
        }
        const step = stepRes.rows[0];
        // Si la tarea está pending, pasarla a in_progress automáticamente
        if (taskRes.rows[0].status === 'pending') {
            yield (0, db_1.query)('UPDATE putaway_tasks SET status = $1, assigned_to = COALESCE($2, assigned_to) WHERE id = $3', ['in_progress', ((_b = req.user) === null || _b === void 0 ? void 0 : _b.id) || null, id]);
        }
        // Ejecutar el almacenamiento (misma lógica que smart-putaway/execute para 1 paso)
        if (step.action === 'UPDATE' && step.location_id) {
            const idField = step.variant_id ? 'variant_id' : 'input_id';
            const itemId = step.variant_id || step.input_id;
            const existing = yield (0, db_1.query)(`SELECT id, quantity FROM stock_by_location WHERE location_id = $1 AND ${idField} = $2`, [step.location_id, itemId]);
            if (existing.rows.length > 0) {
                yield (0, db_1.query)(`UPDATE stock_by_location SET quantity = quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`, [step.quantity, existing.rows[0].id]);
            }
            else {
                yield (0, db_1.query)(`INSERT INTO stock_by_location (empresa_id, location_id, ${idField}, quantity) VALUES ($1, $2, $3, $4)`, [empresaId, step.location_id, itemId, step.quantity]);
            }
        }
        else if (step.action === 'CREATE') {
            const idField = step.variant_id ? 'variant_id' : 'input_id';
            const itemId = step.variant_id || step.input_id;
            const locRes = yield (0, db_1.query)(`INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord)
                 VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, [empresaId, taskRes.rows[0].warehouse_id, step.location_code, step.location_code,
                step.x_coord, step.y_coord, step.z_coord]);
            const newLocId = locRes.rows[0].id;
            yield (0, db_1.query)(`INSERT INTO stock_by_location (empresa_id, location_id, ${idField}, quantity) VALUES ($1, $2, $3, $4)`, [empresaId, newLocId, itemId, step.quantity]);
            // Actualizar el step con el nuevo location_id
            yield (0, db_1.query)('UPDATE putaway_task_steps SET location_id = $1 WHERE id = $2', [newLocId, stepId]);
            step.location_id = newLocId;
        }
        // Marcar paso como completado
        yield (0, db_1.query)('UPDATE putaway_task_steps SET status = $1, completed_at = CURRENT_TIMESTAMP WHERE id = $2', ['completed', stepId]);
        // Actualizar location_id en serial_items para este paso
        if (step.location_id && (step.variant_id || step.input_id)) {
            try {
                const serialsToUpdate = Math.max(1, Number(step.quantity) || 1);
                const idField = step.variant_id ? 'variant_id' : 'input_id';
                const itemId = step.variant_id || step.input_id;
                const remitoId = (_c = taskRes.rows[0]) === null || _c === void 0 ? void 0 : _c.remito_id;
                let updatedSerials = yield (0, db_1.query)(`UPDATE serial_items SET location_id = $1, warehouse_id = $2, updated_at = NOW()
                     WHERE id IN (
                         SELECT id FROM serial_items
                         WHERE ${idField} = $3 AND empresa_id = $4
                         AND status = 'in_stock' AND location_id IS NULL
                         AND remito_id = $6
                         ORDER BY created_at ASC
                         LIMIT $5
                     )
                     RETURNING id, serial_number`, [step.location_id, taskRes.rows[0].warehouse_id, itemId, empresaId, serialsToUpdate, remitoId]);
                // Fallback: if no serials found with variant_id/input_id (e.g. no remito_id on task), try by remito_id
                if (updatedSerials.rows.length === 0 && remitoId) {
                    updatedSerials = yield (0, db_1.query)(`UPDATE serial_items SET location_id = $1, warehouse_id = $2, updated_at = NOW()
                         WHERE id IN (
                             SELECT id FROM serial_items
                             WHERE remito_id = $3 AND empresa_id = $4
                             AND status = 'in_stock' AND location_id IS NULL
                             ORDER BY created_at ASC
                             LIMIT $5
                         )
                         RETURNING id, serial_number`, [step.location_id, taskRes.rows[0].warehouse_id, remitoId, empresaId, serialsToUpdate]);
                }
                for (const s of updatedSerials.rows) {
                    yield (0, db_1.query)(`INSERT INTO serial_movements (empresa_id, serial_id, serial_number, movement_type, reference_type, reference_id, to_location_id, notes)
                         VALUES ($1, $2, $3, 'receipt', 'putaway_task', $4, $5, 'Almacenado en ubicación')`, [empresaId, s.id, s.serial_number, id, step.location_id]);
                }
            }
            catch (e) {
                console.error('[confirm-step] Error updating serial locations:', e.message);
            }
        }
        // Verificar si todos los pasos están completos
        const pendingCount = yield (0, db_1.query)('SELECT COUNT(*) as count FROM putaway_task_steps WHERE task_id = $1 AND status = $2', [id, 'pending']);
        if (Number(pendingCount.rows[0].count) === 0) {
            yield (0, db_1.query)('UPDATE putaway_tasks SET status = $1, completed_at = CURRENT_TIMESTAMP WHERE id = $2', ['completed', id]);
        }
        // Devolver la tarea actualizada
        const updatedTask = yield (0, db_1.query)('SELECT pt.*, w.name as warehouse_name FROM putaway_tasks pt JOIN warehouses w ON pt.warehouse_id = w.id WHERE pt.id = $1', [id]);
        const updatedSteps = yield (0, db_1.query)('SELECT * FROM putaway_task_steps WHERE task_id = $1 ORDER BY step_order', [id]);
        res.json(Object.assign(Object.assign({}, updatedTask.rows[0]), { steps: updatedSteps.rows }));
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
/**
 * Cancelar tarea
 */
router.post('/putaway-tasks/:id/cancel', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
    const { id } = req.params;
    try {
        const result = yield (0, db_1.query)(`UPDATE putaway_tasks SET status = 'cancelled' WHERE id = $1 AND empresa_id = $2 AND status IN ('pending', 'in_progress') RETURNING *`, [id, empresaId]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Tarea no encontrada o ya finalizada' });
        }
        res.json(result.rows[0]);
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: e.message });
    }
}));
exports.default = router;
