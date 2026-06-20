import { Router, Request, Response } from 'express';
import pool, { query } from '../db';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;
const getUserRole = (req: Request): string => (req as any).user?.role;

// GET all empresas (only SUPERADMIN) (PAGINATED)
router.get('/', async (req: Request, res: Response) => {
    const userRole = getUserRole(req);
    if (userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Acceso denegado. Solo SUPERADMIN puede ver empresas.' });
    }
    const { page = 1, limit = 20, q = '' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const searchQuery = `%${(q as string).trim()}%`;

    try {
        // COUNT TOTAL
        const countResult = await query(
            'SELECT COUNT(*) FROM empresas WHERE name ILIKE $1 OR razon_social ILIKE $1 OR cuit ILIKE $1',
            [searchQuery]
        );
        const total = parseInt(countResult.rows[0].count);

        // FETCH DATA
        const result = await query(`
            SELECT id, uuid, name, razon_social, cuit, address, phone, email, logo_url, is_active, 
                   condicion_iva, iibb, inicio_actividades, licence_type, licence_price, max_users,
                   next_billing_date, grace_period_days, is_blocked_by_licence, max_devices_per_user, created_at,
                   city, state, zip_code, house_number, latitud, longitud
            FROM empresas 
            WHERE name ILIKE $1 OR razon_social ILIKE $1 OR cuit ILIKE $1
            ORDER BY name ASC
            LIMIT $2 OFFSET $3
        `, [searchQuery, limit, offset]);

        res.json({
            data: result.rows,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener empresas' });
    }
});

// GET single empresa
router.get('/:id', async (req: Request, res: Response) => {
    const userRole = getUserRole(req);
    const { id } = req.params;
    if (userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Acceso denegado' });
    }
    try {
        const result = await query('SELECT * FROM empresas WHERE id = $1', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Empresa no encontrada' });
        }
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al obtener empresa' });
    }
});

// CREATE empresa (only SUPERADMIN)
router.post('/', async (req: Request, res: Response) => {
    const userRole = getUserRole(req);
    if (userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Acceso denegado' });
    }
    const { name, razon_social, cuit, address, phone, email, logo_url, condicion_iva, iibb, inicio_actividades, city, state, zip_code, house_number, latitud, longitud } = req.body;

    const inicioActividades = inicio_actividades || null;

    // Basic validation
    if (!name || !cuit) {
        return res.status(400).json({ error: 'El nombre y el CUIT son obligatorios.' });
    }

    const client = await pool.connect();

    try {
        // Check if CUIT already exists
        const checkCuit = await client.query('SELECT id FROM empresas WHERE cuit = $1', [cuit]);
        if (checkCuit.rowCount && checkCuit.rowCount > 0) {
            return res.status(400).json({ error: `Ya existe una empresa registrada con el CUIT ${cuit}.` });
        }

        await client.query('BEGIN');

        const result = await client.query(
            `INSERT INTO empresas (name, razon_social, cuit, address, phone, email, logo_url, condicion_iva, iibb, inicio_actividades, city, state, zip_code, house_number, latitud, longitud) 
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING *`,
            [name, razon_social, cuit, address, phone, email, logo_url, condicion_iva, iibb, inicioActividades, city || null, state || null, zip_code || null, house_number || null, latitud || null, longitud || null]
        );

        const empresaId = result.rows[0].id;

        // Create default caja
        await client.query(
            `INSERT INTO cajas (empresa_id, nombre, tipo, saldo_actual) VALUES ($1, 'Caja Principal', 'EFECTIVO', 0)`,
            [empresaId]
        );

        // Create default price lists (Ventas y Compras)
        await client.query(
            `INSERT INTO pricelists (empresa_id, name, description, type, isdefault) VALUES ($1, 'Lista General Ventas', 'Lista de precios estándar', 'Sales', true)`,
            [empresaId]
        );

        await client.query(
            `INSERT INTO pricelists (empresa_id, name, description, type, isdefault) VALUES ($1, 'Lista General Compra', 'Lista de precios estándar de compras', 'Purchase', true)`,
            [empresaId]
        );

        // Create default centros de costo
        await client.query(
            `INSERT INTO centros_costo (empresa_id, nombre, tipo) VALUES 
             ($1, 'Ventas', 'INGRESO'),
             ($1, 'Gastos Operativos', 'GASTO'),
             ($1, 'Gastos Administrativos', 'GASTO'),
             ($1, 'Impuestos', 'GASTO'),
             ($1, 'Transferencia', 'TRANSFERENCIA')`,
            [empresaId]
        );

        // Create default taxonomies (IVA + Unidades de Medida Standard ERP)
        await client.query(`
            INSERT INTO taxonomies (empresa_id, type, name) VALUES 
            -- IVA
            ($1, 'IVA', 'Gravado 21.00 %'),
            ($1, 'IVA', 'Gravado 10.50 %'),
            ($1, 'IVA', 'Exento'),
            -- Peso / Masa
            ($1, 'Unit', 'Kilogramo'),
            ($1, 'Unit', 'Gramo'),
            ($1, 'Unit', 'Tonelada'),
            ($1, 'Unit', 'Miligramo'),
            ($1, 'Unit', 'Libra'),
            ($1, 'Unit', 'Onza'),
            -- Volumen / Capacidad
            ($1, 'Unit', 'Litro'),
            ($1, 'Unit', 'Mililitro'),
            ($1, 'Unit', 'Centilitro'),
            ($1, 'Unit', 'Metro Cúbico'),
            ($1, 'Unit', 'Galón'),
            -- Longitud
            ($1, 'Unit', 'Metro'),
            ($1, 'Unit', 'Centímetro'),
            ($1, 'Unit', 'Milímetro'),
            ($1, 'Unit', 'Kilómetro'),
            -- Superficie / Área
            ($1, 'Unit', 'Metro Cuadrado'),
            ($1, 'Unit', 'Centímetro Cuadrado'),
            ($1, 'Unit', 'Hectárea'),
            -- Tiempo
            ($1, 'Unit', 'Hora'),
            ($1, 'Unit', 'Minuto'),
            ($1, 'Unit', 'Día'),
            -- Cantidad / Empaque
            ($1, 'Unit', 'Unidad'),
            ($1, 'Unit', 'Par'),
            ($1, 'Unit', 'Docena'),
            ($1, 'Unit', 'Ciento'),
            ($1, 'Unit', 'Millar'),
            ($1, 'Unit', 'Juego'),
            ($1, 'Unit', 'Rollo'),
            ($1, 'Unit', 'Envase'),
            ($1, 'Unit', 'Bolsa'),
            ($1, 'Unit', 'Caja'),
            ($1, 'Unit', 'Paquete'),
            ($1, 'Unit', 'Frasco'),
            ($1, 'Unit', 'Lata'),
            ($1, 'Unit', 'Bidón'),
            ($1, 'Unit', 'Tambor'),
            ($1, 'Unit', 'Pallet'),
            ($1, 'Unit', 'Bulto'),
            ($1, 'Unit', 'Sobre'),
            ($1, 'Unit', 'Pliego'),
            ($1, 'Unit', 'Resma'),
            -- Servicios / Otros
            ($1, 'Unit', 'Servicio'),
            ($1, 'Unit', 'Global'),
            ($1, 'Unit', 'Lote')`,
            [empresaId]
        );

        // Create default warehouse (Depósito Principal)
        await client.query(
            `INSERT INTO warehouses (empresa_id, name, type, is_default, has_bins, pto_vta_remito, uses_wms) 
             VALUES ($1, 'Depósito Principal', 'PT', true, false, 1, true)`,
            [empresaId]
        );

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ error: 'Error al crear empresa', details: err.message });
    } finally {
        client.release();
    }
});

// UPDATE empresa
router.put('/:id', async (req: Request, res: Response) => {
    const userRole = getUserRole(req);
    const { id } = req.params;
    if (userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Acceso denegado' });
    }
    const { 
        name, razon_social, cuit, address, phone, email, logo_url, is_active, 
        condicion_iva, iibb, inicio_actividades,
        licence_type, licence_price, max_users, next_billing_date, grace_period_days, 
        is_blocked_by_licence, max_devices_per_user,
        city, state, zip_code, house_number, latitud, longitud
    } = req.body;
    const inicioActividades = inicio_actividades || null;
    try {
        const result = await query(
            `UPDATE empresas SET 
                name = $1, razon_social = $2, cuit = $3, address = $4, 
                phone = $5, email = $6, logo_url = $7, is_active = $8, 
                condicion_iva = $9, iibb = $10, inicio_actividades = $11,
                licence_type = COALESCE($12, licence_type), 
                licence_price = COALESCE($13, licence_price), 
                max_users = COALESCE($14, max_users), 
                next_billing_date = COALESCE($15, next_billing_date), 
                grace_period_days = COALESCE($16, grace_period_days), 
                is_blocked_by_licence = COALESCE($17, is_blocked_by_licence), 
                max_devices_per_user = COALESCE($18, max_devices_per_user),
                city = $20, state = $21, zip_code = $22, house_number = $23, latitud = $24, longitud = $25,
                updated_at = CURRENT_TIMESTAMP
             WHERE id = $19 RETURNING *`,
            [
                name, razon_social, cuit, address, phone, email, logo_url, is_active, 
                condicion_iva, iibb, inicioActividades,
                licence_type, licence_price, max_users, next_billing_date || null, grace_period_days,
                is_blocked_by_licence, max_devices_per_user, id,
                city || null, state || null, zip_code || null, house_number || null, latitud || null, longitud || null
            ]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Empresa no encontrada' });
        }
        res.json(result.rows[0]);
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: 'Error al actualizar empresa', details: err.message });
    }
});

// DELETE empresa (soft delete)
router.delete('/:id', async (req: Request, res: Response) => {
    const userRole = getUserRole(req);
    const { id } = req.params;
    if (userRole !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Acceso denegado' });
    }
    try {
        await query('UPDATE empresas SET is_active = false, updated_at = CURRENT_TIMESTAMP WHERE id = $1', [id]);
        res.json({ message: 'Empresa desactivada' });
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: 'Error al eliminar empresa' });
    }
});

export default router;
