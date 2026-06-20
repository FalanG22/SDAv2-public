import { Router, Request, Response } from 'express';
import db from '../db';
import { query } from '../db';
import { getAfipInstance } from '../utils/afipHelper';
import forge from 'node-forge';

const pool = db;

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// Auto-migrate: ensure table structure supports multiple certs per environment
const migrateAfipConfig = async () => {
    try {
        // Add certificate_name column if not exists (for multiple certs per environment)
        await pool.query(`ALTER TABLE afip_config ADD COLUMN IF NOT EXISTS certificate_name VARCHAR(50) DEFAULT 'default'`);
        
        // Drop old unique constraint on empresa_id
        await pool.query(`ALTER TABLE afip_config DROP CONSTRAINT IF EXISTS afip_config_empresa_id_key`);
        
        // Add new unique constraint on empresa_id + environment + certificate_name
        await pool.query(`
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
    } catch (err: any) {
        console.error('[AFIP] Migration warning:', err.message);
    }
};
migrateAfipConfig();

// GET current configuration (returns all environments)
router.get('/config', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(
            'SELECT id, empresa_id, cuit, cert, key, environment, pto_vta, is_active, certificate_name, created_at, updated_at FROM afip_config WHERE empresa_id = $1 ORDER BY environment, certificate_name', 
            [empresaId]
        );
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: 'Error al obtener la configuración de AFIP', details: err.message });
    }
});

// POST update configuration
router.post('/config', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { 
        id, 
        certificate_name = 'default', 
       CUIT, 
        cert, 
        key, 
        environment, 
        pto_vta, 
        is_active 
    } = req.body;

    if (!environment) return res.status(400).json({ error: 'El entorno es obligatorio' });

    // Validate environment values
    const validEnvironments = ['development', 'production'];
    if (!validEnvironments.includes(environment)) {
        return res.status(400).json({ error: 'Entorno inválido. Use "development" o "production"' });
    }

    try {
        // 1. Deactivate all other certificates for this company if this one is being set as active
        if (is_active) {
            await query(
                'UPDATE afip_config SET is_active = false WHERE empresa_id = $1 AND environment = $2', 
                [empresaId, environment]
            );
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
            
            const params: any[] = [CUIT, pto_vta, is_active];
            if (updateCert) params.push(cert);
            if (updateKey) params.push(key);
            params.push(empresaId);
            
            await query(sql, params);
            res.json({ message: 'Certificado actualizado correctamente' });
        } else {
            // 3. Check if this certificate already exists for this environment + name
            const check = await query(
                'SELECT id FROM afip_config WHERE empresa_id = $1 AND environment = $2 AND certificate_name = $3 LIMIT 1', 
                [empresaId, environment, certificate_name]
            );
            
            if (check.rows.length > 0) {
                // Update existing
                const updateCert = cert && cert.length > 50;
                const updateKey = key && key.length > 50;
                
                if (updateCert || updateKey) {
                    await query(
                        `UPDATE afip_config SET 
                         cuit = COALESCE($1, cuit), 
                         cert = COALESCE($2, cert), 
                         key = COALESCE($3, key), 
                         pto_vta = $4, 
                         is_active = $5, 
                         updated_at = CURRENT_TIMESTAMP 
                         WHERE id = $6 AND empresa_id = $7`,
                        [CUIT, updateCert ? cert : null, updateKey ? key : null, pto_vta, is_active, check.rows[0].id, empresaId]
                    );
                } else {
                    await query(
                        `UPDATE afip_config SET 
                         cuit = COALESCE($1, cuit), 
                         pto_vta = $2, 
                         is_active = $3, 
                         updated_at = CURRENT_TIMESTAMP 
                         WHERE id = $4 AND empresa_id = $5`,
                        [CUIT, pto_vta, is_active, check.rows[0].id, empresaId]
                    );
                }
                res.json({ message: 'Configuración de AFIP actualizada correctamente' });
            } else {
                // Insert new certificate
                await query(
                    `INSERT INTO afip_config (empresa_id, certificate_name, cuit, cert, key, environment, pto_vta, is_active) 
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                    [empresaId, certificate_name, CUIT, cert, key, environment, pto_vta, is_active]
                );
                res.json({ message: 'Certificado de AFIP guardado correctamente' });
            }
        }
    } catch (err: any) {
        console.error('[AFIP SAVE ERROR]:', err);
        res.status(500).json({ error: 'Error al guardar la configuración de AFIP', details: err.message });
    }
});

// DELETE certificate
router.delete('/config/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('DELETE FROM afip_config WHERE id = $1 AND empresa_id = $2', [id, empresaId]);
        res.json({ message: 'Certificado eliminado correctamente' });
    } catch (err: any) {
        res.status(500).json({ error: 'Error al eliminar el certificado' });
    }
});

// GET test connection
router.get('/test', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        console.log('[AFIP] Iniciando prueba de conexión...');

        const { afip, config } = await getAfipInstance(empresaId);

        console.log(`[AFIP] Usando CUIT: ${config.CUIT} en entorno: ${config.environment}`);
        console.log(`[AFIP] Punto de venta: ${config.pto_vta}`);

        console.log('[AFIP] Solicitando estado del servidor a AFIP (WSFE)...');
        
        const status = await afip.electronicBillingService.getServerStatus();
        console.log('[AFIP] Estado del servidor:', status);

        // Prueba real: Intentar obtener el último comprobante para confirmar si el CUIT está autorizado en WSFE
        console.log('[AFIP] Verificando autorización del certificado...');
        try {
            await afip.electronicBillingService.getLastVoucher(config.pto_vta || 1, 6);
            console.log('[AFIP] Certificado autorizado correctamente en WSFE.');
        } catch (e: any) {
            if (e.message?.includes('Zero length BigInteger') || e.message?.includes('wsaaext')) {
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
    } catch (err: any) {
        console.error('[AFIP TEST ERROR TECHNICAL]:', err.message);
        console.error('[AFIP TEST ERROR STACK]:', err.stack);
        
        let errorMessage = err.message || 'Error desconocido';
        let errorCode = err.code || 'UNKNOWN_ERROR';
        
        if (errorMessage.includes('alreadyAuthenticated') || errorMessage.includes('coe.alreadyAuthenticated')) {
            errorMessage = 'El certificado ya está en uso. Espere unos minutos e intente nuevamente.';
            errorCode = 'ALREADY_AUTHENTICATED';
        } else if (errorMessage.includes('CERTIFICADO')) {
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
});


// ==================== ARBA CONFIG ====================

router.get('/arba/config', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT id, cuit, cit_password, environment, is_active FROM arba_config WHERE empresa_id = $1 LIMIT 1', [empresaId]);
        res.json(result.rows[0] || {});
    } catch (err: any) {
        res.status(500).json({ error: 'Error al obtener la configuración de ARBA' });
    }
});

router.post('/arba/config', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { cuit, cit_password, environment, is_active } = req.body;
    try {
        const check = await query('SELECT id FROM arba_config WHERE empresa_id = $1 LIMIT 1', [empresaId]);
        if (check.rows.length > 0) {
            await query(
                `UPDATE arba_config 
                 SET cuit = $1, cit_password = $2, environment = $3, is_active = $4, updated_at = CURRENT_TIMESTAMP 
                 WHERE id = $5 AND empresa_id = $6`,
                [cuit, cit_password, environment, is_active, check.rows[0].id, empresaId]
            );
        } else {
            await query(
                `INSERT INTO arba_config (empresa_id, cuit, cit_password, environment, is_active) 
                 VALUES ($1, $2, $3, $4, $5)`,
                [empresaId, cuit, cit_password, environment, is_active]
            );
        }
        res.json({ message: 'Configuración de ARBA guardada correctamente' });
    } catch (err: any) {
        res.status(500).json({ error: 'Error al guardar la configuración de ARBA' });
    }
});

router.post('/generate-csr', async (req: Request, res: Response) => {
    const { cn, o, cuit } = req.body;
    
    if (!cn || !o || !cuit) {
        return res.status(400).json({ error: 'Faltan campos obligatorios (Nombre, Organización, CUIT)' });
    }

    try {
        console.log(`[AFIP] Generando Clave y CSR para: ${cn} (CUIT: ${cuit})...`);
        
        // Generar par de claves RSA
        const keys = forge.pki.rsa.generateKeyPair(2048);
        const privateKeyPem = forge.pki.privateKeyToPem(keys.privateKey);

        // Crear CSR
        const csr = forge.pki.createCertificationRequest();
        csr.publicKey = keys.publicKey;
        csr.setSubject([
            { name: 'commonName', value: cn },
            { name: 'organizationName', value: o },
            { name: 'serialNumber', value: `CUIT ${cuit}` },
            { name: 'countryName', value: 'AR' }
        ]);

        // Firmar CSR con la clave privada
        csr.sign(keys.privateKey);

        const csrPem = forge.pki.certificationRequestToPem(csr);

        res.json({
            privateKey: privateKeyPem,
            csr: csrPem
        });
    } catch (err: any) {
        console.error('[AFIP GEN CSR ERROR]:', err);
        res.status(500).json({ error: 'Error al generar la clave y el CSR', details: err.message });
    }
});

export default router;
