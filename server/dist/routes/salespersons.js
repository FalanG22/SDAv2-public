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
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { page = 1, limit = 20, q = '' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const searchQuery = `%${q.trim()}%`;
    try {
        // COUNT TOTAL
        const countResult = yield (0, db_1.query)('SELECT COUNT(*) FROM Salespersons WHERE empresa_id = $1 AND Name ILIKE $2', [empresaId, searchQuery]);
        const total = parseInt(countResult.rows[0].count);
        // FETCH DATA
        const result = yield (0, db_1.query)(`
            SELECT s.*, ps.Name as ptovta_name, ps.Number as ptovta_number 
            FROM Salespersons s
            LEFT JOIN PointsOfSale ps ON s.DefaultPtoVtaID = ps.ID
            WHERE s.empresa_id = $1 AND s.Name ILIKE $2
            ORDER BY s.Name
            LIMIT $3 OFFSET $4
        `, [empresaId, searchQuery, limit, offset]);
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Failed to fetch salespersons' });
    }
}));
router.post('/', (0, permissionMiddleware_1.checkPermission)('users'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { name, commissionRate, defaultPtoVtaId, isActive } = req.body;
    try {
        const result = yield (0, db_1.query)('INSERT INTO Salespersons (empresa_id, Name, CommissionRate, DefaultPtoVtaID, IsActive) VALUES ($1, $2, $3, $4, $5) RETURNING *', [empresaId, name, commissionRate || 0, defaultPtoVtaId || null, isActive !== undefined ? isActive : true]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to create salesperson' });
    }
}));
router.put('/:id', (0, permissionMiddleware_1.checkPermission)('users'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, commissionRate, defaultPtoVtaId, isActive } = req.body;
    try {
        const result = yield (0, db_1.query)('UPDATE Salespersons SET Name = $1, CommissionRate = $2, DefaultPtoVtaID = $3, IsActive = $4 WHERE ID = $5 AND empresa_id = $6 RETURNING *', [name, commissionRate, defaultPtoVtaId, isActive, id, empresaId]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to update salesperson' });
    }
}));
router.delete('/:id', (0, permissionMiddleware_1.checkPermission)('users'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        // Check if has sales
        const check = yield (0, db_1.query)('SELECT 1 FROM Sales WHERE SalespersonID = $1 LIMIT 1', [id]);
        if (check.rowCount > 0) {
            return res.status(400).json({ error: 'No se puede eliminar un vendedor con ventas registradas. Desactívelo en su lugar.' });
        }
        yield (0, db_1.query)('DELETE FROM Salespersons WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Salesperson deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to delete salesperson' });
    }
}));
exports.default = router;
