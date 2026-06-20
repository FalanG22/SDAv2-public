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
exports.getEmpresasByUser = exports.getEmpresaId = exports.addEmpresaFilter = exports.requireEmpresa = exports.empresaMiddleware = void 0;
const db_1 = require("../db");
const empresaMiddleware = (req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        // Get empresa_id from query, body, or header
        const empresaIdFromQuery = req.query.empresa_id ? parseInt(req.query.empresa_id) : null;
        const empresaIdFromHeader = req.headers['x-empresa-id'] ? parseInt(req.headers['x-empresa-id']) : null;
        const requestedEmpresaId = empresaIdFromQuery || empresaIdFromHeader;
        // Si se solicita una específica, verificar permisos (SuperAdmin puede todo, el resto solo la propia)
        if (requestedEmpresaId) {
            if (req.userRole === 'SUPERADMIN' || requestedEmpresaId === req.empresaId) {
                req.empresaId = requestedEmpresaId;
            }
            else {
                return res.status(403).json({ error: 'No tiene permisos para acceder a esta empresa' });
            }
        }
        if (!req.empresaId) {
            return res.status(400).json({ error: 'Empresa no especificada' });
        }
        console.log(`[EMPRESA] Accessing empresa_id: ${req.empresaId}`);
        next();
    }
    catch (err) {
        console.error('[EMPRESA MIDDLEWARE ERROR]:', err);
        res.status(500).json({ error: 'Error de autenticación de empresa' });
    }
});
exports.empresaMiddleware = empresaMiddleware;
const requireEmpresa = (req, res, next) => {
    if (!req.empresaId) {
        return res.status(403).json({ error: 'Empresa no seleccionada' });
    }
    next();
};
exports.requireEmpresa = requireEmpresa;
const addEmpresaFilter = (tableName) => {
    return ` AND ${tableName}.empresa_id = $empresaId `;
};
exports.addEmpresaFilter = addEmpresaFilter;
const getEmpresaId = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, db_1.query)('SELECT empresa_id, role FROM users WHERE id = $1', [userId]);
        if (result.rows.length === 0)
            return null;
        const { empresa_id, role } = result.rows[0];
        // Superadmin can access any empresa
        if (role === 'SUPERADMIN') {
            return empresa_id; // Return user's default empresa
        }
        return empresa_id;
    }
    catch (err) {
        console.error('Error getting empresa_id:', err);
        return null;
    }
});
exports.getEmpresaId = getEmpresaId;
const getEmpresasByUser = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const result = yield (0, db_1.query)('SELECT e.*, u.role as user_role FROM empresas e JOIN users u ON u.empresa_id = e.id WHERE u.id = $1 AND e.is_active = true', [userId]);
        // If SUPERADMIN, get all empresas
        if (((_a = result.rows[0]) === null || _a === void 0 ? void 0 : _a.user_role) === 'SUPERADMIN') {
            const allEmpresas = yield (0, db_1.query)('SELECT * FROM empresas WHERE is_active = true');
            return allEmpresas.rows;
        }
        return result.rows;
    }
    catch (err) {
        console.error('Error getting empresas:', err);
        return [];
    }
});
exports.getEmpresasByUser = getEmpresasByUser;
