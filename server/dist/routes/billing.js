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
const auth_1 = require("./auth");
const router = (0, express_1.Router)();
// Run daily billing check manually
// Only accessible to SUPERADMIN
router.post('/run-daily', auth_1.verifyToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (req.userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Solo SuperAdmin puede ejecutar esta acción.' });
    }
    try {
        // Logic to run daily:
        // 1. Check empresas with 'per_user' licence_type that have passed their next_billing_date
        // 2. Generate MP Preference for those companies
        // 3. Block companies that passed the grace period without payment
        // Example logic block:
        yield (0, db_1.query)(`
            UPDATE empresas
            SET is_blocked_by_licence = true
            WHERE licence_type = 'per_user'
            AND next_billing_date IS NOT NULL 
            AND next_billing_date + grace_period_days < CURRENT_DATE
            AND is_blocked_by_licence = false
        `);
        // Placeholder for MercadoPago integration (generate preference for seats * price)
        res.json({ message: 'Proceso de facturación ejecutado correctamente.' });
    }
    catch (err) {
        console.error('Error in daily billing run:', err);
        res.status(500).json({ error: 'Error al ejecutar el proceso de facturación.' });
    }
}));
exports.default = router;
