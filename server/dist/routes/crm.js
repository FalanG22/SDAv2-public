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
    const { customerId } = req.query;
    try {
        let sql = 'SELECT t.*, u.RealName as creator_name FROM CustomerTickets t LEFT JOIN Users u ON t.CreatedByID = u.ID WHERE t.empresa_id = $1';
        const params = [empresaId];
        if (customerId) {
            sql += ' AND t.CustomerID = $2';
            params.push(customerId);
        }
        sql += ' ORDER BY t.CreatedAt DESC';
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to fetch tickets' });
    }
}));
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const userId = (_a = req.user) === null || _a === void 0 ? void 0 : _a.id;
    const { customerId, title, description, type, priority, dueDate } = req.body;
    try {
        const result = yield (0, db_1.query)('INSERT INTO CustomerTickets (empresa_id, CustomerID, CreatedByID, Title, Description, Type, Priority, DueDate) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *', [empresaId, customerId, userId, title, description, type || 'Note', priority || 'Medium', dueDate || null]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to create ticket' });
    }
}));
router.put('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { status, title, description, type, priority, dueDate } = req.body;
    try {
        const result = yield (0, db_1.query)(`UPDATE CustomerTickets 
             SET Status = $1, Title = $2, Description = $3, Type = $4, Priority = $5, DueDate = $6, UpdatedAt = CURRENT_TIMESTAMP 
             WHERE ID = $7 AND empresa_id = $8 RETURNING *`, [status, title, description, type, priority, dueDate, id, empresaId]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to update ticket' });
    }
}));
router.delete('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        yield (0, db_1.query)('DELETE FROM CustomerTickets WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Ticket deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to delete ticket' });
    }
}));
exports.default = router;
