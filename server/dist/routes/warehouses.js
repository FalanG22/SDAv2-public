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
const express_1 = require("express");
const db_1 = require("../db");
const permissionMiddleware_1 = require("../middleware/permissionMiddleware");
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
// Listar todos los almacenes de la empresa
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM warehouses WHERE empresa_id = $1 ORDER BY id ASC', [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        res.status(500).json({ error: 'Error al obtener almacenes' });
    }
}));
// Crear un almacén
router.post('/', (0, permissionMiddleware_1.checkPermission)('inventory'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { name, type, is_default, pto_vta_remito, uses_wms, aisles_count, sections_count, levels_count, capacity_per_level } = req.body;
    try {
        if (is_default) {
            yield (0, db_1.query)('UPDATE warehouses SET is_default = false WHERE empresa_id = $1 AND type = $2', [empresaId, type]);
        }
        const result = yield (0, db_1.query)('INSERT INTO warehouses (empresa_id, name, type, is_default, pto_vta_remito, uses_wms, aisles_count, sections_count, levels_count, capacity_per_level) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *', [empresaId, name, type, is_default || false, pto_vta_remito || 1, uses_wms !== false, aisles_count || 2, sections_count || 5, levels_count || 2, capacity_per_level || 100]);
        // Si NO usa WMS, crear un layout 1x1x1 (un pasillo virtual, una columna, un nivel)
        if (uses_wms === false) {
            const warehouseId = result.rows[0].id;
            yield (0, db_1.query)(`
                INSERT INTO warehouse_locations (empresa_id, warehouse_id, code, name, x_coord, y_coord, z_coord)
                VALUES ($1, $2, 'V-001', 'Ubicación Virtual (Sin WMS)', 0, 0, 0)
            `, [empresaId, warehouseId]);
        }
        res.json(result.rows[0]);
    }
    catch (err) {
        res.status(500).json({ error: 'Error al crear almacén' });
    }
}));
// Editar almacén
router.put('/:id', (0, permissionMiddleware_1.checkPermission)('inventory'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, type, is_default, pto_vta_remito, uses_wms, aisles_count, sections_count, levels_count, capacity_per_level } = req.body;
    try {
        if (is_default) {
            yield (0, db_1.query)('UPDATE warehouses SET is_default = false WHERE empresa_id = $1 AND type = $2', [empresaId, type]);
        }
        const result = yield (0, db_1.query)('UPDATE warehouses SET name = $1, type = $2, is_default = $3, pto_vta_remito = $4, uses_wms = $5, aisles_count = $6, sections_count = $7, levels_count = $8, capacity_per_level = $9 WHERE id = $10 AND empresa_id = $11 RETURNING *', [name, type, is_default || false, pto_vta_remito || 1, uses_wms !== false, aisles_count || 2, sections_count || 5, levels_count || 2, capacity_per_level || 100, id, empresaId]);
        res.json(result.rows[0]);
    }
    catch (err) {
        res.status(500).json({ error: 'Error al editar almacén' });
    }
}));
// Eliminar almacén
router.delete('/:id', (0, permissionMiddleware_1.checkPermission)('inventory'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        yield (0, db_1.query)('DELETE FROM warehouses WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Almacén eliminado' });
    }
    catch (err) {
        res.status(500).json({ error: 'Error al eliminar almacén. Es posible que tenga existencias.' });
    }
}));
exports.default = router;
