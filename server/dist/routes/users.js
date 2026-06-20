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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
const getUserRole = (req) => { var _a; return (_a = req.user) === null || _a === void 0 ? void 0 : _a.role; };
// Middleware to allow /list without 'users' permission
const allowListWithoutPermission = (req, res, next) => {
    var _a;
    console.log('[users] Path:', req.path);
    if (req.path === '/list') {
        console.log('[users] Allowing /list without permission check');
        return next();
    }
    // For other routes, require 'users' permission
    const permissions = ((_a = req.user) === null || _a === void 0 ? void 0 : _a.permissions) || {};
    if (!permissions.users && getUserRole(req) !== 'SUPERADMIN' && getUserRole(req) !== 'Admin') {
        return res.status(403).json({ error: 'Sin permiso' });
    }
    next();
};
router.use(allowListWithoutPermission);
// GET all users (PAGINATED)
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const userRole = getUserRole(req);
    const { page = 1, limit = 20, q = '' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const searchQuery = `%${q.trim()}%`;
    try {
        let countQuery = '';
        let dataQuery = '';
        let params = [];
        if (userRole === 'SUPERADMIN') {
            countQuery = `
                SELECT COUNT(*) FROM Users u 
                WHERE u.Username ILIKE $1 OR u.RealName ILIKE $1
            `;
            dataQuery = `
                SELECT u.ID, u.Username, u.Role, u.RealName, u.empresa_id, u.SalespersonID, u.RoleID, u.is_active, u.custom_max_devices,
                       u.pointsofsale_id, u.default_caja_id, u.default_sector_id,
                       e.name as empresa_name, s.Name as salesperson_name, r.Name as role_name 
                FROM Users u 
                LEFT JOIN empresas e ON u.empresa_id = e.id 
                LEFT JOIN Salespersons s ON u.SalespersonID = s.ID 
                LEFT JOIN Roles r ON u.RoleID = r.ID 
                WHERE u.Username ILIKE $1 OR u.RealName ILIKE $1
                ORDER BY u.Username ASC 
                LIMIT $2 OFFSET $3
            `;
            params = [searchQuery];
        }
        else {
            countQuery = `
                SELECT COUNT(*) FROM Users u 
                WHERE u.empresa_id = $1 AND (u.Username ILIKE $2 OR u.RealName ILIKE $2)
            `;
            dataQuery = `
                SELECT u.ID, u.Username, u.Role, u.RealName, u.empresa_id, u.SalespersonID, u.RoleID, u.is_active, u.custom_max_devices,
                       u.pointsofsale_id, u.default_caja_id, u.default_sector_id,
                       s.Name as salesperson_name, r.Name as role_name 
                FROM Users u 
                LEFT JOIN Salespersons s ON u.SalespersonID = s.ID 
                LEFT JOIN Roles r ON u.RoleID = r.ID 
                WHERE u.empresa_id = $1 AND (u.Username ILIKE $2 OR u.RealName ILIKE $2)
                ORDER BY u.Username ASC 
                LIMIT $3 OFFSET $4
            `;
            params = [empresaId, searchQuery];
        }
        const countResult = yield (0, db_1.query)(countQuery, params);
        const total = parseInt(countResult.rows[0].count);
        const result = yield (0, db_1.query)(dataQuery, [...params, limit, offset]);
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
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// GET all users (for dropdowns)
router.get('/list', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        yield (0, db_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS default_sector_id INTEGER`);
    }
    catch (e) { /* column may already exist */ }
    try {
        console.log('[users/list] Querying users for empresaId:', empresaId);
        const result = yield (0, db_1.query)(`SELECT id, username, realname, default_sector_id 
             FROM users 
             WHERE empresa_id = $1 AND username != 'root'
             ORDER BY realname ASC`, [empresaId]);
        console.log('[users/list] Found users:', result.rows.length);
        res.json(result.rows);
    }
    catch (err) {
        console.error('[users/list] Error:', err);
        res.status(500).json({ error: 'Error al obtener usuarios' });
    }
}));
// CREATE user
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const userRole = getUserRole(req);
    const { username, password, role, realName, empresa_id, salespersonid, roleid, pointsofsale_id, default_caja_id, default_sector_id, is_active } = req.body;
    if (!password || password.length < 1) {
        return res.status(400).json({ error: 'La contraseña es obligatoria' });
    }
    if (!username || username.trim().length < 1) {
        return res.status(400).json({ error: 'El nombre de usuario es obligatorio' });
    }
    try {
        // Verify table structure exists
        try {
            yield (0, db_1.query)(`SELECT 1 FROM users LIMIT 1`);
        }
        catch (tableErr) {
            console.error('Users table does not exist:', tableErr);
            return res.status(500).json({ error: 'Tabla de usuarios no encontrada' });
        }
        const hash = yield bcryptjs_1.default.hash(password, 10);
        const targetEmpresaId = (userRole === 'SUPERADMIN' && empresa_id) ? empresa_id : empresaId;
        if (!targetEmpresaId) {
            return res.status(400).json({ error: 'No se pudo determinar la empresa' });
        }
        // Check for duplicate username
        const existingUser = yield (0, db_1.query)('SELECT id FROM users WHERE username = $1', [username.trim()]);
        if (existingUser.rows.length > 0) {
            return res.status(400).json({ error: 'El nombre de usuario ya existe' });
        }
        if (targetEmpresaId && userRole !== 'SUPERADMIN') {
            const empResult = yield (0, db_1.query)('SELECT max_users FROM empresas WHERE id = $1', [targetEmpresaId]);
            if (empResult.rows.length > 0) {
                const maxUsers = empResult.rows[0].max_users;
                const usersCountResult = yield (0, db_1.query)('SELECT COUNT(*) FROM users WHERE empresa_id = $1 AND is_active = true', [targetEmpresaId]);
                const currentUsers = parseInt(usersCountResult.rows[0].count);
                if (currentUsers >= maxUsers) {
                    return res.status(400).json({ error: 'Límite de usuarios activos alcanzado para su plan.' });
                }
            }
        }
        // Security check: only SUPERADMIN can create another SUPERADMIN
        let finalRole = role || 'USER_EMPRESA';
        if (finalRole === 'SUPERADMIN' && userRole !== 'SUPERADMIN') {
            finalRole = 'Admin'; // Downgrade to Admin if suspicious
        }
        const isActiveVal = is_active !== undefined ? is_active : true;
        // First try to detect column names dynamically
        let insertColumns = 'empresa_id, Username, PasswordHash, Role, RealName';
        let insertValues = '$1, $2, $3, $4, $5';
        let params = [targetEmpresaId, username.trim(), hash, finalRole, realName || ''];
        let paramIndex = 6;
        // Add optional columns if they exist
        if (salespersonid) {
            insertColumns += ', SalespersonID';
            insertValues += `, $${paramIndex++}`;
            params.push(salespersonid);
        }
        if (roleid) {
            insertColumns += ', RoleID';
            insertValues += `, $${paramIndex++}`;
            params.push(roleid);
        }
        if (pointsofsale_id) {
            insertColumns += ', pointsofsale_id';
            insertValues += `, $${paramIndex++}`;
            params.push(pointsofsale_id);
        }
        if (default_caja_id) {
            insertColumns += ', default_caja_id';
            insertValues += `, $${paramIndex++}`;
            params.push(default_caja_id);
        }
        if (default_sector_id) {
            insertColumns += ', default_sector_id';
            insertValues += `, $${paramIndex++}`;
            params.push(default_sector_id);
        }
        insertColumns += ', is_active';
        insertValues += `, $${paramIndex}`;
        params.push(isActiveVal);
        const result = yield (0, db_1.query)(`INSERT INTO Users (${insertColumns}) VALUES (${insertValues}) RETURNING ID, Username, Role, RealName, SalespersonID, RoleID, pointsofsale_id, default_caja_id, default_sector_id, is_active`, params);
        res.status(201).json(result.rows[0]);
    }
    catch (err) {
        console.error('[users] CREATE ERROR:', err.message || err);
        res.status(500).json({ error: err.message || 'Error al crear usuario' });
    }
}));
// UPDATE user
router.put('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const userRole = getUserRole(req);
    const { id } = req.params;
    const { username, password, role, realName, empresa_id, salespersonid, roleid, pointsofsale_id, default_caja_id, default_sector_id, is_active, custom_max_devices } = req.body;
    try {
        yield (0, db_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS default_sector_id INTEGER REFERENCES production_sectors(id)`);
    }
    catch (e) { /* column may already exist */ }
    try {
        // Enforce max_users check if activating a previously inactive user
        if (is_active === true && userRole !== 'SUPERADMIN') {
            const userRes = yield (0, db_1.query)('SELECT is_active, empresa_id FROM users WHERE id = $1', [id]);
            if (userRes.rows.length > 0 && !userRes.rows[0].is_active) {
                const targetEmp = userRes.rows[0].empresa_id;
                const empResult = yield (0, db_1.query)('SELECT max_users FROM empresas WHERE id = $1', [targetEmp]);
                if (empResult.rows.length > 0) {
                    const maxUsers = empResult.rows[0].max_users;
                    const usersCountResult = yield (0, db_1.query)('SELECT COUNT(*) FROM users WHERE empresa_id = $1 AND is_active = true', [targetEmp]);
                    const currentUsers = parseInt(usersCountResult.rows[0].count);
                    if (currentUsers >= maxUsers) {
                        return res.status(400).json({ error: 'Límite de usuarios activos alcanzado para su plan.' });
                    }
                }
            }
        }
        let result;
        if (userRole === 'SUPERADMIN') {
            const isActiveVal = is_active !== undefined ? is_active : true;
            if (password) {
                const hash = yield bcryptjs_1.default.hash(password, 10);
                result = yield (0, db_1.query)('UPDATE Users SET Username=$1, PasswordHash=$2, Role=$3, RealName=$4, empresa_id=$5, SalespersonID=$6, RoleID=$7, pointsofsale_id=$8, default_caja_id=$9, default_sector_id=$10, is_active=$11, custom_max_devices=$12 WHERE ID=$13 RETURNING ID, Username, Role, RealName, SalespersonID, RoleID, pointsofsale_id, default_caja_id, default_sector_id, is_active, custom_max_devices', [username, hash, role, realName, empresa_id || empresaId, salespersonid || null, roleid || null, pointsofsale_id || null, default_caja_id || null, default_sector_id || null, isActiveVal, custom_max_devices || null, id]);
            }
            else {
                result = yield (0, db_1.query)('UPDATE Users SET Username=$1, Role=$2, RealName=$3, empresa_id=$4, SalespersonID=$5, RoleID=$6, pointsofsale_id=$7, default_caja_id=$8, default_sector_id=$9, is_active=$10, custom_max_devices=$11 WHERE ID=$12 RETURNING ID, Username, Role, RealName, SalespersonID, RoleID, pointsofsale_id, default_caja_id, default_sector_id, is_active, custom_max_devices', [username, role, realName, empresa_id || empresaId, salespersonid || null, roleid || null, pointsofsale_id || null, default_caja_id || null, default_sector_id || null, isActiveVal, custom_max_devices || null, id]);
            }
        }
        else {
            // Security check: only SUPERADMIN can promote to SUPERADMIN
            let finalRole = role;
            if (finalRole === 'SUPERADMIN' && userRole !== 'SUPERADMIN') {
                finalRole = 'Admin';
            }
            const isActiveVal = is_active !== undefined ? is_active : true;
            if (password) {
                const hash = yield bcryptjs_1.default.hash(password, 10);
                result = yield (0, db_1.query)('UPDATE Users SET Username=$1, PasswordHash=$2, Role=$3, RealName=$4, SalespersonID=$5, RoleID=$6, pointsofsale_id=$7, default_caja_id=$8, default_sector_id=$9, is_active=$10 WHERE ID=$11 AND empresa_id=$12 RETURNING ID, Username, Role, RealName, SalespersonID, RoleID, pointsofsale_id, default_caja_id, default_sector_id, is_active', [username, hash, finalRole, realName, salespersonid || null, roleid || null, pointsofsale_id || null, default_caja_id || null, default_sector_id || null, isActiveVal, id, empresaId]);
            }
            else {
                result = yield (0, db_1.query)('UPDATE Users SET Username=$1, Role=$2, RealName=$3, SalespersonID=$4, RoleID=$5, pointsofsale_id=$6, default_caja_id=$7, default_sector_id=$8, is_active=$9 WHERE ID=$10 AND empresa_id=$11 RETURNING ID, Username, Role, RealName, SalespersonID, RoleID, pointsofsale_id, default_caja_id, default_sector_id, is_active', [username, finalRole, realName, salespersonid || null, roleid || null, pointsofsale_id || null, default_caja_id || null, default_sector_id || null, isActiveVal, id, empresaId]);
            }
        }
        if (((_a = result.rowCount) !== null && _a !== void 0 ? _a : 0) === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }
        res.json(result.rows[0]);
    }
    catch (err) {
        console.error('USER UPDATE ERROR:', err.message || err);
        res.status(500).json({ error: err.message || 'Error al actualizar usuario' });
    }
}));
// DELETE user
router.delete('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const userRole = getUserRole(req);
    const { id } = req.params;
    try {
        if (userRole === 'SUPERADMIN') {
            yield (0, db_1.query)('DELETE FROM Users WHERE ID = $1', [id]);
        }
        else {
            yield (0, db_1.query)('DELETE FROM Users WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        }
        res.status(204).send();
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al eliminar usuario' });
    }
}));
// RELEASE DEVICES (SuperAdmin only)
router.post('/:id/release-devices', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const userRole = getUserRole(req);
    const { id } = req.params;
    if (userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Sólo SuperAdmin puede liberar dispositivos.' });
    }
    try {
        yield (0, db_1.query)('DELETE FROM user_devices WHERE user_id = $1', [id]);
        res.json({ message: 'Dispositivos liberados correctamente.' });
    }
    catch (err) {
        console.error('Error releasing devices:', err);
        res.status(500).json({ error: 'Error al liberar dispositivos' });
    }
}));
exports.default = router;
