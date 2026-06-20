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
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM Roles WHERE empresa_id = $1 ORDER BY Name', [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to fetch roles' });
    }
}));
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { name, permissions } = req.body;
    try {
        const result = yield (0, db_1.query)('INSERT INTO Roles (empresa_id, Name, Permissions) VALUES ($1, $2, $3) RETURNING *', [empresaId, name, permissions || {}]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        if (e.code === '23505')
            res.status(400).json({ error: 'El nombre del rol ya existe' });
        else
            res.status(500).json({ error: 'Failed to create role' });
    }
}));
router.put('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { name, permissions } = req.body;
    try {
        const result = yield (0, db_1.query)('UPDATE Roles SET Name = $1, Permissions = $2 WHERE ID = $3 AND empresa_id = $4 RETURNING *', [name, permissions, id, empresaId]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to update role' });
    }
}));
router.delete('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const check = yield (0, db_1.query)('SELECT 1 FROM Roles WHERE ID = $1 AND IsSystem = true', [id]);
        if (check.rowCount > 0)
            return res.status(400).json({ error: 'No se pueden eliminar roles del sistema' });
        yield (0, db_1.query)('DELETE FROM Roles WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Role deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to delete role' });
    }
}));
exports.default = router;
