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
exports.verifyToken = void 0;
const express_1 = __importDefault(require("express"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../db");
const router = express_1.default.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key';
// Login Endpoint
router.post('/login', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const { username, password, fingerprint_hash, device_info } = req.body;
    console.log(`[LOGIN] Attempt for username: "${username}"`);
    try {
        // Use ILIKE for case-insensitive login
        try {
            yield (0, db_1.query)(`ALTER TABLE users ADD COLUMN IF NOT EXISTS default_sector_id INTEGER REFERENCES production_sectors(id)`);
        }
        catch (e) { /* column may already exist */ }
        const result = yield (0, db_1.query)(`
            SELECT u.*, r.Permissions as role_permissions 
            FROM Users u 
            LEFT JOIN Roles r ON u.RoleID = r.ID 
            WHERE u.Username ILIKE $1
        `, [username]);
        if (!result || ((_a = result.rowCount) !== null && _a !== void 0 ? _a : 0) === 0) {
            console.warn(`[LOGIN] User not found: "${username}"`);
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }
        const user = result.rows[0];
        if (user.is_active === false) {
            console.warn(`[LOGIN] User inactive: "${username}"`);
            return res.status(403).json({ error: 'Usuario inactivo' });
        }
        // Postgres column names are lowercase in the result object
        const hash = user.passwordhash || user.PasswordHash;
        const validPassword = yield bcryptjs_1.default.compare(password, hash);
        if (!validPassword) {
            console.warn(`[LOGIN] Invalid password for: "${username}"`);
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }
        // Get empresa details
        let empresa = null;
        if (user.empresa_id) {
            const empResult = yield (0, db_1.query)('SELECT * FROM empresas WHERE id = $1', [user.empresa_id]);
            if (empResult.rows.length > 0) {
                empresa = empResult.rows[0];
            }
        }
        if (empresa && empresa.is_blocked_by_licence === true) {
            console.warn(`[LOGIN] Empresa blocked for: "${username}"`);
            return res.status(403).json({ error: 'Empresa bloqueada por falta de pago o licencia vencida' });
        }
        if (user.role !== 'SUPERADMIN' && fingerprint_hash) {
            // Device Binding Logic
            const devicesResult = yield (0, db_1.query)('SELECT * FROM user_devices WHERE user_id = $1', [user.id]);
            const existingDevice = devicesResult.rows.find(d => d.fingerprint_hash === fingerprint_hash);
            if (existingDevice) {
                yield (0, db_1.query)('UPDATE user_devices SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [existingDevice.id]);
            }
            else {
                const maxDevices = (_b = user.custom_max_devices) !== null && _b !== void 0 ? _b : (empresa ? empresa.max_devices_per_user : 1);
                if (devicesResult.rows.length < maxDevices) {
                    yield (0, db_1.query)('INSERT INTO user_devices (user_id, fingerprint_hash, device_info, last_login) VALUES ($1, $2, $3, CURRENT_TIMESTAMP)', [user.id, fingerprint_hash, device_info || 'Unknown Device']);
                }
                else {
                    console.warn(`[LOGIN] Device limit reached for: "${username}"`);
                    return res.status(403).json({ error: 'Límite de dispositivos alcanzado para este usuario. Contacte al administrador.' });
                }
            }
        }
        const token = jsonwebtoken_1.default.sign({ id: user.id, username: user.username, role: user.role, empresa_id: user.empresa_id, role_id: user.roleid || user.RoleID }, JWT_SECRET, { expiresIn: '8h' });
        console.log(`[LOGIN] Success for: "${username}"`);
        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                realName: user.realname,
                empresa_id: user.empresa_id,
                role_id: user.roleid || user.RoleID,
                salespersonid: user.salespersonid || user.SalespersonID,
                pointsofsale_id: user.pointsofsale_id,
                default_caja_id: user.default_caja_id,
                default_sector_id: user.default_sector_id,
                permissions: user.role_permissions || {}
            },
            empresa
        });
    }
    catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Error en el servidor' });
    }
}));
// Verify Token Middleware Export
const verifyToken = (req, res, next) => {
    var _a;
    const token = (_a = req.headers['authorization']) === null || _a === void 0 ? void 0 : _a.split(' ')[1];
    if (!token) {
        return res.status(403).json({ error: 'Token no proporcionado' });
    }
    try {
        const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
        req.user = decoded;
        req.empresaId = decoded.empresa_id;
        req.userRole = decoded.role;
        next();
    }
    catch (error) {
        return res.status(401).json({ error: 'Token inválido o expirado' });
    }
};
exports.verifyToken = verifyToken;
// Get empresas for current user
router.get('/empresas', exports.verifyToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userId = req.user.id;
        const role = req.user.role;
        let empresas;
        if (role === 'SUPERADMIN') {
            const result = yield (0, db_1.query)('SELECT id, uuid, name, razon_social, cuit, is_active FROM empresas WHERE is_active = true');
            empresas = result.rows;
        }
        else {
            const result = yield (0, db_1.query)('SELECT e.id, e.uuid, e.name, e.razon_social, e.cuit, e.is_active FROM empresas e WHERE e.id = $1 AND e.is_active = true', [req.user.empresa_id]);
            empresas = result.rows;
        }
        res.json(empresas);
    }
    catch (err) {
        console.error('Get empresas error:', err);
        res.status(500).json({ error: err.message });
    }
}));
// Switch empresa
router.post('/switch-empresa', exports.verifyToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { empresa_id } = req.body;
        const userId = req.user.id;
        const role = req.user.role;
        // Verify user has access to this empresa
        if (role !== 'SUPERADMIN') {
            if (req.user.empresa_id !== empresa_id) {
                return res.status(403).json({ error: 'No tienes acceso a esta empresa' });
            }
        }
        // Verify empresa exists
        const empResult = yield (0, db_1.query)('SELECT id, uuid, name, razon_social, cuit FROM empresas WHERE id = $1 AND is_active = true', [empresa_id]);
        if (empResult.rows.length === 0) {
            return res.status(404).json({ error: 'Empresa no encontrada' });
        }
        // Generate new token with new empresa_id
        const token = jsonwebtoken_1.default.sign({ id: req.user.id, username: req.user.username, role: req.user.role, empresa_id: empresa_id }, JWT_SECRET, { expiresIn: '8h' });
        res.json({
            token,
            empresa: empResult.rows[0]
        });
    }
    catch (err) {
        console.error('Switch empresa error:', err);
        res.status(500).json({ error: err.message });
    }
}));
exports.default = router;
