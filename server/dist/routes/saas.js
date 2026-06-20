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
const nodemailer_1 = __importDefault(require("nodemailer"));
const router = (0, express_1.Router)();
const requireSuperAdmin = (req, res, next) => {
    var _a;
    const role = (_a = req.user) === null || _a === void 0 ? void 0 : _a.role;
    if (role !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Acceso denegado: Se requiere rol SUPERADMIN' });
    }
    next();
};
router.use(requireSuperAdmin);
router.get('/settings', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, db_1.query)("SELECT clave, valor FROM saas_settings");
        const settings = {};
        result.rows.forEach((r) => settings[r.clave] = r.valor);
        res.json(settings);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/settings', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const updates = req.body; // Expecting { clave1: valor1, clave2: valor2 }
    try {
        for (const [clave, valor] of Object.entries(updates)) {
            yield (0, db_1.query)(`INSERT INTO saas_settings (clave, valor) VALUES ($1, $2)
                 ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = CURRENT_TIMESTAMP`, [clave, String(valor)]);
        }
        res.json({ success: true, message: 'Configuración guardada exitosamente' });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/test-email', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { host, port, user, pass, from } = req.body;
    if (!host || !user || !pass || !from) {
        return res.status(400).json({ success: false, message: 'Faltan credenciales SMTP' });
    }
    try {
        const transporter = nodemailer_1.default.createTransport({
            host: host,
            port: Number(port) || 587,
            secure: Number(port) === 465,
            auth: {
                user: user,
                pass: pass
            }
        });
        yield transporter.verify();
        yield transporter.sendMail({
            from: `SendaSoft SaaS <${from}>`,
            to: user,
            subject: 'Test de Configuración SaaS (SendaSoft)',
            text: '¡El servidor de correo del SaaS está configurado correctamente!',
            html: '<b>¡El servidor de correo del SaaS está configurado correctamente!</b>'
        });
        res.json({ success: true, message: 'Correo de prueba enviado con éxito' });
    }
    catch (err) {
        console.error('Test Email SaaS Error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
}));
exports.default = router;
