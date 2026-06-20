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
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = __importStar(require("../db"));
const router = (0, express_1.Router)();
// Ensure DB columns exist
db_1.default.query(`
    ALTER TABLE pointsofsale ADD COLUMN IF NOT EXISTS allow_all_warehouses BOOLEAN DEFAULT false;
    ALTER TABLE pointsofsale ADD COLUMN IF NOT EXISTS allowed_warehouses INT[];
`).catch(console.error);
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)('SELECT * FROM PointsOfSale WHERE empresa_id = $1 ORDER BY Number', [empresaId]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to fetch points of sale' });
    }
}));
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { number, name, address, type, isActive, allow_all_warehouses, allowed_warehouses } = req.body;
    try {
        const result = yield (0, db_1.query)('INSERT INTO PointsOfSale (empresa_id, Number, Name, Address, Type, IsActive, allow_all_warehouses, allowed_warehouses) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *', [empresaId, number, name, address, type || 'Electronic', isActive !== undefined ? isActive : true, allow_all_warehouses || false, allowed_warehouses || []]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        if (e.code === '23505')
            res.status(400).json({ error: 'El número de punto de venta ya existe' });
        else
            res.status(500).json({ error: 'Failed to create POS' });
    }
}));
router.put('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const { number, name, address, type, isActive, allow_all_warehouses, allowed_warehouses } = req.body;
    try {
        const result = yield (0, db_1.query)('UPDATE PointsOfSale SET Number = $1, Name = $2, Address = $3, Type = $4, IsActive = $5, allow_all_warehouses = $8, allowed_warehouses = $9 WHERE ID = $6 AND empresa_id = $7 RETURNING *', [number, name, address, type, isActive, id, empresaId, allow_all_warehouses || false, allowed_warehouses || []]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to update POS' });
    }
}));
router.delete('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        yield (0, db_1.query)('DELETE FROM PointsOfSale WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'POS deleted' });
    }
    catch (e) {
        res.status(500).json({ error: 'Failed to delete POS' });
    }
}));
exports.default = router;
