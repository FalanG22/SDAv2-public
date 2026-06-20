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
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const express_1 = require("express");
const db_1 = require("../db");
const router = (0, express_1.Router)();
// ===================== DRIVER LOGIN =====================
router.post('/login', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { username, password } = req.body;
    try {
        const driverRes = yield (0, db_1.query)('SELECT id, empresa_id, name, password FROM logistics_drivers WHERE username = $1 AND status IN (\'active\', \'available\', \'on_duty\')', [username]);
        if (driverRes.rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo.' });
        }
        const driver = driverRes.rows[0];
        const match = yield bcryptjs_1.default.compare(password, driver.password);
        if (!match) {
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }
        const token = jsonwebtoken_1.default.sign({ id: driver.id, empresa_id: driver.empresa_id, role: 'driver' }, process.env.JWT_SECRET || 'secret_key', { expiresIn: '7d' });
        res.json({
            token,
            driver: {
                id: driver.id,
                name: driver.name,
                empresa_id: driver.empresa_id
            }
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// Middleware to verify JWT token
const verifyDriverJWT = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token)
        return res.status(401).json({ error: 'Token no proporcionado.' });
    jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || 'secret_key', (err, decoded) => {
        if (err)
            return res.status(403).json({ error: 'Token inválido o expirado.' });
        if (decoded.role !== 'driver')
            return res.status(403).json({ error: 'Acceso denegado.' });
        req.driver = decoded;
        next();
    });
};
// Get assigned active routes for the logged-in driver
router.get('/my-routes', verifyDriverJWT, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const driverId = req.driver.id;
    try {
        const routeRes = yield (0, db_1.query)(`
            SELECT r.*, v.plate as vehicle_plate
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            WHERE r.driver_id = $1 AND r.status IN ('optimized', 'in_transit')
            ORDER BY r.created_at DESC
        `, [driverId]);
        res.json(routeRes.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/routes/:id', verifyDriverJWT, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        // Only return route if it belongs to the driver
        const driverId = req.driver.id;
        const routeRes = yield (0, db_1.query)(`
            SELECT r.*, v.plate as vehicle_plate, v.max_weight_kg, v.max_volume_m3, d.name as driver_name 
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            LEFT JOIN logistics_drivers d ON r.driver_id = d.id 
            WHERE r.id = $1 AND r.driver_id = $2
        `, [req.params.id, driverId]);
        if (routeRes.rows.length === 0)
            return res.status(404).json({ error: 'Ruta no encontrada o no asignada.' });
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
router.put('/routes/:id/status', verifyDriverJWT, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { status } = req.body;
        const driverId = req.driver.id;
        const empresaId = req.driver.empresa_id;
        const result = yield (0, db_1.query)('UPDATE logistics_routes SET status = $1 WHERE id = $2 AND driver_id = $3 RETURNING *', [status, req.params.id, driverId]);
        if (status === 'completed') {
            // Update any remaining in_transit serials for this route's completed stops
            const { confirmDeliveryComplete } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
            const serialRes = yield (0, db_1.query)(`
                SELECT psa.serial_number FROM picking_serial_assignments psa
                JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
                JOIN logistics_route_items ri ON ri.sale_order_id = soi.order_id
                WHERE ri.route_id = $1 AND ri.status = 'completed' AND psa.status = 'in_transit'
            `, [req.params.id]);
            const serials = serialRes.rows.map((r) => r.serial_number);
            if (serials.length > 0) {
                yield confirmDeliveryComplete(empresaId, serials, null, Number(req.params.id));
            }
        }
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/routes/:id/location', verifyDriverJWT, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { lat, lng } = req.body;
        const driverId = req.driver.id;
        yield (0, db_1.query)('UPDATE logistics_routes SET current_lat = $1, current_lng = $2, last_location_update = CURRENT_TIMESTAMP WHERE id = $3 AND driver_id = $4', [lat, lng, req.params.id, driverId]);
        res.json({ message: 'Location updated' });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/routes/:id/stops/:stopId', verifyDriverJWT, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const { status } = req.body;
        const driverId = req.driver.id;
        const empresaId = req.driver.empresa_id;
        const riRes = yield (0, db_1.query)('UPDATE logistics_route_items SET status = $1 WHERE id = $2 RETURNING sale_order_id', [status, req.params.stopId]);
        const saleOrderId = (_a = riRes.rows[0]) === null || _a === void 0 ? void 0 : _a.sale_order_id;
        if (status === 'completed' && saleOrderId) {
            yield (0, db_1.query)("UPDATE sale_orders SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = $1", [saleOrderId]);
            // Update serials: in_transit → sold
            const { confirmDeliveryComplete } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
            const serialRes = yield (0, db_1.query)(`
                SELECT psa.serial_number FROM picking_serial_assignments psa
                JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
                WHERE soi.order_id = $1 AND psa.status = 'in_transit'
            `, [saleOrderId]);
            const serials = serialRes.rows.map((r) => r.serial_number);
            if (serials.length > 0) {
                yield confirmDeliveryComplete(empresaId, serials, null, Number(req.params.id));
            }
        }
        else if (status === 'failed' && saleOrderId) {
            yield (0, db_1.query)("UPDATE sale_orders SET status = 'failed' WHERE id = $1", [saleOrderId]);
            const { confirmFailedDelivery } = yield Promise.resolve().then(() => __importStar(require('../utils/serialAssignmentHelper')));
            const serialRes = yield (0, db_1.query)(`
                SELECT psa.serial_number FROM picking_serial_assignments psa
                JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
                WHERE soi.order_id = $1 AND psa.status = 'in_transit'
            `, [saleOrderId]);
            const serials = serialRes.rows.map((r) => r.serial_number);
            if (serials.length > 0) {
                yield confirmFailedDelivery(empresaId, serials, Number(req.params.id), 'Marcado como fallida por el chofer');
            }
        }
        res.json({ message: 'Stop updated' });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
exports.default = router;
