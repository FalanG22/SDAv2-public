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
const db_1 = __importDefault(require("../db"));
const db_2 = require("../db");
const afipHelper_1 = require("../utils/afipHelper");
const node_forge_1 = __importDefault(require("node-forge"));
const pool = db_1.default;
const router = (0, express_1.Router)();
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
// Auto-migrate: ensure table structure supports multiple certs per environment
const migrateAfipConfig = () => __awaiter(void 0, void 0, void 0, function* () {
    try {
        // Add certificate_name column if not exists (for multiple certs per environment)
        yield pool.query(`ALTER TABLE afip_config ADD COLUMN IF NOT EXISTS certificate_name VARCHAR(50) DEFAULT 'default'`);
        // Drop old unique constraint on empresa_id
        yield pool.query(`ALTER TABLE afip_config DROP CONSTRAINT IF EXISTS afip_config_empresa_id_key`);
        // Add new unique constraint on empresa_id + environment + certificate_name
        yield pool.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'afip_config_env_cert_unique'
                ) THEN
                    ALTER TABLE afip_config ADD CONSTRAINT afip_config_env_cert_unique UNIQUE (empresa_id, environment, certificate_name);
                END IF;
            END $$
        `);
        console.log('[AFIP] Migration completed: multiple certificates per environment supported');
    }
    catch (err) {
        console.error('[AFIP] Migration warning:', err.message);
    }
});
migrateAfipConfig();
// GET current configuration (returns all environments)
router.get('/config', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_2.query)('SELECT id, empresa_id, cuit, cert, key, environment, pto_vta, is_active, certificate_name, created_at, updated_at FROM afip_config WHERE empresa_id = $1 ORDER BY environment, certificate_name', [empresaId]);
        res.json(result.rows);
    }
    catch (err) {
        res.status(500).json({ error: 'Error al obtener la configuración de AFIP', details: err.message });
    }
}));
// POST update configuration
router.post('/config', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id, certificate_name = 'default', CUIT, cert, key, environment, pto_vta, is_active } = req.body;
    if (!environment)
        return res.status(400).json({ error: 'El entorno es obligatorio' });
    // Validate environment values
    const validEnvironments = ['development', 'production'];
    if (!validEnvironments.includes(environment)) {
        return res.status(400).json({ error: 'Entorno inválido. Use "development" o "production"' });
    }
    try {
        // 1. Deactivate all other certificates for this company if this one is being set as active
        if (is_active) {
            yield (0, db_2.query)('UPDATE afip_config SET is_active = false WHERE empresa_id = $1 AND environment = $2', [empresaId, environment]);
        }
        // 2. Check if updating existing certificate
        if (id) {
            // Update specific certificate
            const updateCert = cert && cert.length > 50; // Only update if it's a real cert (not empty/placeholder)
            const updateKey = key && key.length > 50;
            let sql = `UPDATE afip_config SET 
                cuit = COALESCE($1, cuit), 
                pto_vta = $2, 
                is_active = $3,
                updated_at = CURRENT_TIMESTAMP
                ${updateCert ? ', cert = $4' : ''}
                ${updateKey ? `, key = ${updateCert ? '$5' : '$4'}` : ''}
                WHERE id = ${id} AND empresa_id = $${updateCert ? (updateKey ? '6' : '5') : '4'}`;
            const params = [CUIT, pto_vta, is_active];
            if (updateCert)
                params.push(cert);
            if (updateKey)
                params.push(key);
            params.push(empresaId);
            yield (0, db_2.query)(sql, params);
            res.json({ message: 'Certificado actualizado correctamente' });
        }
        else {
            // 3. Check if this certificate already exists for this environment + name
            const check = yield (0, db_2.query)('SELECT id FROM afip_config WHERE empresa_id = $1 AND environment = $2 AND certificate_name = $3 LIMIT 1', [empresaId, environment, certificate_name]);
            if (check.rows.length > 0) {
                // Update existing
                const updateCert = cert && cert.length > 50;
                const updateKey = key && key.length > 50;
                if (updateCert || updateKey) {
                    yield (0, db_2.query)(`UPDATE afip_config SET 
                         cuit = COALESCE($1, cuit), 
                         cert = COALESCE($2, cert), 
                         key = COALESCE($3, key), 
                         pto_vta = $4, 
                         is_active = $5, 
                         updated_at = CURRENT_TIMESTAMP 
                         WHERE id = $6 AND empresa_id = $7`, [CUIT, updateCert ? cert : null, updateKey ? key : null, pto_vta, is_active, check.rows[0].id, empresaId]);
                }
                else {
                    yield (0, db_2.query)(`UPDATE afip_config SET 
                         cuit = COALESCE($1, cuit), 
                         pto_vta = $2, 
                         is_active = $3, 
                         updated_at = CURRENT_TIMESTAMP 
                         WHERE id = $4 AND empresa_id = $5`, [CUIT, pto_vta, is_active, check.rows[0].id, empresaId]);
                }
                res.json({ message: 'Configuración de AFIP actualizada correctamente' });
            }
            else {
                // Insert new certificate
                yield (0, db_2.query)(`INSERT INTO afip_config (empresa_id, certificate_name, cuit, cert, key, environment, pto_vta, is_active) 
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [empresaId, certificate_name, CUIT, cert, key, environment, pto_vta, is_active]);
                res.json({ message: 'Certificado de AFIP guardado correctamente' });
            }
        }
    }
    catch (err) {
        console.error('[AFIP SAVE ERROR]:', err);
        res.status(500).json({ error: 'Error al guardar la configuración de AFIP', details: err.message });
    }
}));
// DELETE certificate
router.delete('/config/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        yield (0, db_2.query)('DELETE FROM afip_config WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Certificado eliminado correctamente' });
    }
    catch (err) {
        res.status(500).json({ error: 'Error al eliminar el certificado' });
    }
}));
// GET test connection
router.get('/test', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const empresaId = getEmpresaId(req);
    try {
        console.log('[AFIP] Iniciando prueba de conexión...');
        const { afip, config } = yield (0, afipHelper_1.getAfipInstance)(empresaId);
        console.log(`[AFIP] Usando CUIT: ${config.CUIT} en entorno: ${config.environment}`);
        console.log(`[AFIP] Punto de venta: ${config.pto_vta}`);
        console.log('[AFIP] Solicitando estado del servidor a AFIP (WSFE)...');
        const status = yield afip.electronicBillingService.getServerStatus();
        console.log('[AFIP] Estado del servidor:', status);
        // Prueba real: Intentar obtener el último comprobante para confirmar si el CUIT está autorizado en WSFE
        console.log('[AFIP] Verificando autorización del certificado...');
        try {
            yield afip.electronicBillingService.getLastVoucher(config.pto_vta || 1, 6);
            console.log('[AFIP] Certificado autorizado correctamente en WSFE.');
        }
        catch (e) {
            if (((_a = e.message) === null || _a === void 0 ? void 0 : _a.includes('Zero length BigInteger')) || ((_b = e.message) === null || _b === void 0 ? void 0 : _b.includes('wsaaext'))) {
                throw new Error('Certificado Válido, pero NO AUTORIZADO. Su CUIT aún no ha sido vinculado al servicio "wsfe" en la página de AFIP (Administración de Certificados Digitales), o los servidores de AFIP están temporalmente caídos.');
            }
            throw new Error(`Error de comunicación: ${e.message}`);
        }
        console.log('[AFIP] Respuesta exitosa de AFIP.');
        res.json({
            message: 'Conexión con AFIP exitosa',
            status,
            config_used: {
                cuit: config.CUIT,
                environment: config.environment,
                pto_vta: config.pto_vta,
                is_active: config.is_active
            }
        });
    }
    catch (err) {
        console.error('[AFIP TEST ERROR TECHNICAL]:', err.message);
        console.error('[AFIP TEST ERROR STACK]:', err.stack);
        let errorMessage = err.message || 'Error desconocido';
        let errorCode = err.code || 'UNKNOWN_ERROR';
        if (errorMessage.includes('alreadyAuthenticated') || errorMessage.includes('coe.alreadyAuthenticated')) {
            errorMessage = 'El certificado ya está en uso. Espere unos minutos e intente nuevamente.';
            errorCode = 'ALREADY_AUTHENTICATED';
        }
        else if (errorMessage.includes('CERTIFICADO')) {
            errorMessage = 'Error con el certificado. Verifique que el certificado esté autorizado para el servicio WSFE.';
            errorCode = 'CERTIFICATE_ERROR';
        }
        res.status(500).json({
            error: 'Error en la conexión con AFIP',
            details: errorMessage,
            code: errorCode,
            technical: err.stack
        });
    }
}));
// ==================== ARBA CONFIG ====================
router.get('/arba/config', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    try {
        const result = yield (0, db_2.query)('SELECT id, cuit, cit_password, environment, is_active FROM arba_config WHERE empresa_id = $1 LIMIT 1', [empresaId]);
        res.json(result.rows[0] || {});
    }
    catch (err) {
        res.status(500).json({ error: 'Error al obtener la configuración de ARBA' });
    }
}));
router.post('/arba/config', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { cuit, cit_password, environment, is_active } = req.body;
    try {
        const check = yield (0, db_2.query)('SELECT id FROM arba_config WHERE empresa_id = $1 LIMIT 1', [empresaId]);
        if (check.rows.length > 0) {
            yield (0, db_2.query)(`UPDATE arba_config 
                 SET cuit = $1, cit_password = $2, environment = $3, is_active = $4, updated_at = CURRENT_TIMESTAMP 
                 WHERE id = $5 AND empresa_id = $6`, [cuit, cit_password, environment, is_active, check.rows[0].id, empresaId]);
        }
        else {
            yield (0, db_2.query)(`INSERT INTO arba_config (empresa_id, cuit, cit_password, environment, is_active) 
                 VALUES ($1, $2, $3, $4, $5)`, [empresaId, cuit, cit_password, environment, is_active]);
        }
        res.json({ message: 'Configuración de ARBA guardada correctamente' });
    }
    catch (err) {
        res.status(500).json({ error: 'Error al guardar la configuración de ARBA' });
    }
}));
router.post('/generate-csr', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { cn, o, cuit } = req.body;
    if (!cn || !o || !cuit) {
        return res.status(400).json({ error: 'Faltan campos obligatorios (Nombre, Organización, CUIT)' });
    }
    try {
        console.log(`[AFIP] Generando Clave y CSR para: ${cn} (CUIT: ${cuit})...`);
        // Generar par de claves RSA
        const keys = node_forge_1.default.pki.rsa.generateKeyPair(2048);
        const privateKeyPem = node_forge_1.default.pki.privateKeyToPem(keys.privateKey);
        // Crear CSR
        const csr = node_forge_1.default.pki.createCertificationRequest();
        csr.publicKey = keys.publicKey;
        csr.setSubject([
            { name: 'commonName', value: cn },
            { name: 'organizationName', value: o },
            { name: 'serialNumber', value: `CUIT ${cuit}` },
            { name: 'countryName', value: 'AR' }
        ]);
        // Firmar CSR con la clave privada
        csr.sign(keys.privateKey);
        const csrPem = node_forge_1.default.pki.certificationRequestToPem(csr);
        res.json({
            privateKey: privateKeyPem,
            csr: csrPem
        });
    }
    catch (err) {
        console.error('[AFIP GEN CSR ERROR]:', err);
        res.status(500).json({ error: 'Error al generar la clave y el CSR', details: err.message });
    }
}));
exports.default = router;
