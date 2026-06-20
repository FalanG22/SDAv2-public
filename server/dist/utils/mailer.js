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
exports.sendEmail = void 0;
const nodemailer_1 = __importDefault(require("nodemailer"));
const db_1 = require("../db");
const sendEmail = (empresaId, to, subject, html, attachments) => __awaiter(void 0, void 0, void 0, function* () {
    const settingsRes = yield (0, db_1.query)('SELECT clave, valor FROM company_settings WHERE empresa_id = $1', [empresaId]);
    const settings = {};
    settingsRes.rows.forEach(r => settings[r.clave] = r.valor);
    if (!settings.smtp_host || !settings.smtp_user || !settings.smtp_pass) {
        throw new Error('Configuración SMTP incompleta');
    }
    const transporter = nodemailer_1.default.createTransport({
        host: settings.smtp_host,
        port: Number(settings.smtp_port) || 587,
        secure: Number(settings.smtp_port) === 465,
        auth: { user: settings.smtp_user, pass: settings.smtp_pass }
    });
    return yield transporter.sendMail({
        from: settings.smtp_from,
        to,
        subject,
        html,
        attachments: attachments === null || attachments === void 0 ? void 0 : attachments.map(a => ({
            filename: a.filename,
            content: a.content,
            contentType: a.contentType || 'application/pdf'
        }))
    });
});
exports.sendEmail = sendEmail;
