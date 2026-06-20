import { Router, Request, Response } from 'express';
import { query, pool } from '../db';
import { checkPermission } from '../middleware/permissionMiddleware';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// GET all providers
router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { page = '1', limit = '50', q } = req.query;
    const pageNum = parseInt(page as string, 10) || 1;
    const limitNum = parseInt(limit as string, 10) || 50;
    const offset = (pageNum - 1) * limitNum;

    try {
        let baseCondition = 'Active = true AND empresa_id = $1';
        let params: any[] = [empresaId];
        let paramIdx = 2;

        if (q && (q as string).trim()) {
            baseCondition += ` AND (Name ILIKE $${paramIdx} OR TaxID ILIKE $${paramIdx} OR Email ILIKE $${paramIdx})`;
            params.push(`%${(q as string).trim()}%`);
            paramIdx++;
        }

        const countRes = await query(`SELECT COUNT(*) as total FROM Providers WHERE ${baseCondition}`, params);
        const total = parseInt(countRes.rows[0].total, 10);

        const sql = `
            SELECT ID, TaxID, Name, LegalName, IVACondition, GrossIncome,
                   Address, AddressStreet, AddressNumber, AddressFloor, AddressDept,
                   AddressCity, AddressPostalCode, AddressProvince, AddressCountry,
                   Email, Phone, Mobile, Fax, Website,
                   Classification, PaymentCondition, PriceList,
                   Logo, AnniversaryDate, Observations, Active
            FROM Providers 
            WHERE ${baseCondition}
            ORDER BY Name ASC
            LIMIT $${paramIdx++} OFFSET $${paramIdx++}
        `;
        
        const result = await query(sql, [...params, limitNum, offset]);
        
        res.json({
            data: result.rows,
            pagination: {
                total,
                page: pageNum,
                limit: limitNum,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (err: any) {
        console.error('GET providers error:', err);
        res.status(500).json({ error: err.message });
    }
});

// GET single provider by ID with contacts
router.get('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const providerResult = await query(`
            SELECT p.*,
                   (
                       SELECT COALESCE(SUM(CASE WHEN tipo = 'CARGO' THEN monto ELSE -monto END), 0)
                       FROM cuentas_corrientes
                       WHERE entidad_tipo = 'PROVEEDOR' AND entidad_id = p.id AND empresa_id = $2
                   ) as saldo_adeudado
            FROM Providers p 
            WHERE p.ID = $1 AND p.empresa_id = $2
        `, [id, empresaId]);
        
        if (providerResult.rows.length === 0) {
            return res.status(404).json({ error: 'Proveedor no encontrado' });
        }
        
        const contactsResult = await query(
            'SELECT * FROM ProviderContacts WHERE ProviderID = $1 ORDER BY Name ASC',
            [id]
        );
        
        res.json({
            ...providerResult.rows[0],
            contacts: contactsResult.rows
        });
    } catch (err: any) {
        console.error('GET provider error:', err);
        res.status(500).json({ error: err.message });
    }
});

// GET Provider current account history
router.get('/:id/cuenta-corriente', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    
    try {
        const ccResult = await query(`
            SELECT id, tipo, monto, concepto, created_at, purchase_id, production_order_id, movimiento_id
            FROM cuentas_corrientes
            WHERE entidad_tipo = 'PROVEEDOR' AND entidad_id = $1 AND empresa_id = $2
            ORDER BY created_at DESC
        `, [id, empresaId]);
        
        const saldoResult = await query(`
            SELECT COALESCE(SUM(CASE WHEN tipo = 'CARGO' THEN monto ELSE -monto END), 0) as saldo
            FROM cuentas_corrientes
            WHERE entidad_tipo = 'PROVEEDOR' AND entidad_id = $1 AND empresa_id = $2
        `, [id, empresaId]);

        res.json({
            saldo: saldoResult.rows[0].saldo,
            movimientos: ccResult.rows
        });
    } catch (err: any) {
        console.error('GET provider CC error:', err);
        res.status(500).json({ error: err.message });
    }
});

// CREATE provider
router.post('/', checkPermission('providers'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const {
        taxid, name, legalname, ivacondition, grossincome,
        address, addressstreet, addressnumber, addressfloor, addressdept,
        addresscity, addresspostalcode, addressprovince, addresscountry,
        phone, mobile, fax, email, website,
        classification, paymentcondition, pricelist,
        logo, anniversarydate, observations,
        contacts
    } = req.body;

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        let fullAddress = address || '';
        if (addressstreet && !fullAddress) fullAddress = addressstreet;
        if (addressnumber) fullAddress += ' ' + addressnumber;
        if (addressfloor) fullAddress += ' ' + addressfloor;
        if (addressdept) fullAddress += ' ' + addressdept;

        const result = await client.query(`
            INSERT INTO Providers (
                empresa_id, TaxID, Name, LegalName, IVACondition, GrossIncome,
                Address, AddressStreet, AddressNumber, AddressFloor, AddressDept,
                AddressCity, AddressPostalCode, AddressProvince, AddressCountry,
                Phone, Mobile, Fax, Email, Website,
                Classification, PaymentCondition, PriceList,
                Logo, AnniversaryDate, Observations, Active
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
            RETURNING *
        `, [
            empresaId, taxid || null, name || null, legalname || null, ivacondition || null, grossincome || null,
            fullAddress || null, addressstreet || null, addressnumber || null, addressfloor || null, addressdept || null,
            addresscity || null, addresspostalcode || null, addressprovince || null, addresscountry || 'Argentina',
            phone || null, mobile || null, fax || null, email || null, website || null,
            classification || null, paymentcondition || null, pricelist || null,
            logo || null, anniversarydate || null, observations || null,
            true
        ]);
        
        const provider = result.rows[0];
        
        if (contacts && Array.isArray(contacts) && contacts.length > 0) {
            for (const contact of contacts) {
                if (contact.name) {
                    await client.query(
                        'INSERT INTO ProviderContacts (ProviderID, Name, Phone, Email, Notes) VALUES ($1, $2, $3, $4, $5)',
                        [provider.id, contact.name, contact.phone || null, contact.email || null, contact.notes || null]
                    );
                }
            }
        }
        
        await client.query('COMMIT');
        client.release();
        
        const contactsResult = await query('SELECT * FROM ProviderContacts WHERE ProviderID = $1', [provider.id]);
        
        res.status(201).json({ ...provider, contacts: contactsResult.rows });
    } catch (err: any) {
        await client.query('ROLLBACK');
        client.release();
        console.error('CREATE provider error:', err);
        res.status(500).json({ error: err.message });
    }
});

// UPDATE provider
router.put('/:id', checkPermission('providers'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    const {
        taxid, name, legalname, ivacondition, grossincome,
        address, addressstreet, addressnumber, addressfloor, addressdept,
        addresscity, addresspostalcode, addressprovince, addresscountry,
        phone, mobile, fax, email, website,
        classification, paymentcondition, pricelist,
        logo, anniversarydate, observations,
        contacts
    } = req.body;

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        let fullAddress = address || '';
        if (addressstreet && !fullAddress) fullAddress = addressstreet;
        if (addressnumber) fullAddress += ' ' + addressnumber;
        if (addressfloor) fullAddress += ' ' + addressfloor;
        if (addressdept) fullAddress += ' ' + addressdept;

        const result = await client.query(`
            UPDATE Providers SET 
                TaxID = $1, Name = $2, LegalName = $3, IVACondition = $4, GrossIncome = $5,
                Address = $6, AddressStreet = $7, AddressNumber = $8, AddressFloor = $9, AddressDept = $10,
                AddressCity = $11, AddressPostalCode = $12, AddressProvince = $13, AddressCountry = $14,
                Phone = $15, Mobile = $16, Fax = $17, Email = $18, Website = $19,
                Classification = $20, PaymentCondition = $21, PriceList = $22,
                Logo = $23, AnniversaryDate = $24, Observations = $25,
                UpdatedAt = CURRENT_TIMESTAMP
            WHERE ID = $26 AND empresa_id = $27
            RETURNING *
        `, [
            taxid || null, name || null, legalname || null, ivacondition || null, grossincome || null,
            fullAddress || null, addressstreet || null, addressnumber || null, addressfloor || null, addressdept || null,
            addresscity || null, addresspostalcode || null, addressprovince || null, addresscountry || 'Argentina',
            phone || null, mobile || null, fax || null, email || null, website || null,
            classification || null, paymentcondition || null, pricelist || null,
            logo || null, anniversarydate || null, observations || null,
            id, empresaId
        ]);
        
        if (result.rows.length === 0) {
            await client.query('ROLLBACK');
            client.release();
            return res.status(404).json({ error: 'Proveedor no encontrado' });
        }
        
        await client.query('DELETE FROM ProviderContacts WHERE ProviderID = $1', [id]);
        
        if (contacts && Array.isArray(contacts) && contacts.length > 0) {
            for (const contact of contacts) {
                if (contact.name) {
                    await client.query(
                        'INSERT INTO ProviderContacts (ProviderID, Name, Phone, Email, Notes) VALUES ($1, $2, $3, $4, $5)',
                        [id, contact.name, contact.phone || null, contact.email || null, contact.notes || null]
                    );
                }
            }
        }
        
        await client.query('COMMIT');
        client.release();
        
        const contactsResult = await query('SELECT * FROM ProviderContacts WHERE ProviderID = $1', [id]);
        
        res.json({ ...result.rows[0], contacts: contactsResult.rows });
    } catch (err: any) {
        await client.query('ROLLBACK');
        client.release();
        console.error('UPDATE provider error:', err);
        res.status(500).json({ error: err.message });
    }
});

// DELETE provider (soft delete)
router.delete('/:id', checkPermission('providers'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        await query('UPDATE Providers SET Active = false, UpdatedAt = CURRENT_TIMESTAMP WHERE ID = $1 AND empresa_id = $2', [id, empresaId]);
        res.status(204).send();
    } catch (err: any) {
        console.error('DELETE provider error:', err);
        res.status(500).json({ error: err.message });
    }
});

// GET catalogs
router.get('/catalogs/classifications', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT * FROM ProviderClassifications WHERE Active = true AND empresa_id = $1 ORDER BY Name', [empresaId]);
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/catalogs/payment-conditions', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT * FROM PaymentConditions WHERE Active = true AND empresa_id = $1 ORDER BY Days', [empresaId]);
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/catalogs/price-lists', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT * FROM PriceLists WHERE Active = true AND empresa_id = $1 ORDER BY Name', [empresaId]);
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/catalogs/iva-conditions', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT * FROM IVAConditions WHERE Active = true AND empresa_id = $1 ORDER BY Name', [empresaId]);
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
