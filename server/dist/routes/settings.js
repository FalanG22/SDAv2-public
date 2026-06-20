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
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_1.query)('SELECT clave, valor FROM company_settings WHERE empresa_id = $1', [empresaId]);
        const settings = {};
        result.rows.forEach(row => { settings[row.clave] = row.valor; });
        res.json(settings);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
}));
router.post('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { clave, valor } = req.body;
    try {
        yield (0, db_1.query)(`
            INSERT INTO company_settings (empresa_id, clave, valor, updated_at)
            VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
            ON CONFLICT (empresa_id, clave) DO UPDATE SET valor = $3, updated_at = CURRENT_TIMESTAMP
        `, [empresaId, clave, valor]);
        res.json({ message: 'Configuración guardada' });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
}));
router.post('/test-email', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from } = req.body;
    if (!smtp_host || !smtp_user || !smtp_pass || !smtp_from) {
        return res.status(400).json({ success: false, message: 'Configuración SMTP incompleta' });
    }
    try {
        const transporter = nodemailer_1.default.createTransport({
            host: smtp_host,
            port: Number(smtp_port) || 587,
            secure: Number(smtp_port) === 465,
            auth: { user: smtp_user, pass: smtp_pass }
        });
        yield transporter.sendMail({
            from: smtp_from,
            to: smtp_user,
            subject: 'Test de configuración SMTP - ERP',
            html: '<p>¡La configuración SMTP funciona correctamente!</p>'
        });
        res.json({ success: true, message: 'Email de prueba enviado correctamente' });
    }
    catch (err) {
        res.status(500).json({ success: false, message: 'Error al enviar email: ' + err.message });
    }
}));
exports.default = router;
