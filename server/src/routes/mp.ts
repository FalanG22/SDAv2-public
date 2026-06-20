import { Router, Request, Response } from 'express';
import { query } from '../db';
import axios from 'axios';

const router = Router();

const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// Helper to get active MP token
const getMpToken = async (empresaId: number) => {
    const result = await query(
        "SELECT clave, valor FROM company_settings WHERE empresa_id = $1 AND clave IN ('mp_mode', 'mp_access_token_test', 'mp_access_token_prod')",
        [empresaId]
    );
    
    const settings: any = {};
    result.rows.forEach(r => settings[r.clave] = r.valor);
    
    const mode = settings.mp_mode || 'TEST';
    const token = mode === 'PROD' ? settings.mp_access_token_prod : settings.mp_access_token_test;
    
    return { token, mode };
};

// Get MP Settings & Cajas
router.get('/config', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const settingsRes = await query(
            "SELECT clave, valor FROM company_settings WHERE empresa_id = $1 AND clave LIKE 'mp_%'",
            [empresaId]
        );
        const settings: any = {};
        settingsRes.rows.forEach(r => settings[r.clave] = r.valor);

        const cajasRes = await query("SELECT id, nombre, tipo, is_active, mp_store_id, mp_pos_id FROM cajas WHERE empresa_id = $1 ORDER BY id", [empresaId]);
        
        res.json({
            settings: {
                mp_mode: settings.mp_mode || 'TEST',
                mp_access_token_test: settings.mp_access_token_test || '',
                mp_access_token_prod: settings.mp_access_token_prod || '',
                mp_user_id: settings.mp_user_id || ''
            },
            cajas: cajasRes.rows
        });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

// Save Settings and Validate Token
router.post('/config', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { mp_mode, mp_access_token_test, mp_access_token_prod } = req.body;

    try {
        const updateSetting = async (clave: string, valor: string) => {
            await query(`
                INSERT INTO company_settings (empresa_id, clave, valor, updated_at)
                VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
                ON CONFLICT (empresa_id, clave) DO UPDATE SET valor = $3, updated_at = CURRENT_TIMESTAMP
            `, [empresaId, clave, valor]);
        };

        await updateSetting('mp_mode', mp_mode);
        await updateSetting('mp_access_token_test', mp_access_token_test || '');
        await updateSetting('mp_access_token_prod', mp_access_token_prod || '');

        // Validate the active token
        const token = mp_mode === 'PROD' ? mp_access_token_prod : mp_access_token_test;
        
        if (token) {
            try {
                const userRes = await axios.get('https://api.mercadopago.com/users/me', {
                    headers: { Authorization: `Bearer ${token}` }
                });
                await updateSetting('mp_user_id', String(userRes.data.id));
                res.json({ success: true, message: `Configuración guardada. Token validado (User ID: ${userRes.data.id})` });
            } catch (err: any) {
                console.error('Error MP validation:', err.response?.data || err.message);
                res.status(400).json({ success: false, message: 'El token ingresado no es válido en Mercado Pago.' });
            }
        } else {
            res.json({ success: true, message: 'Configuración guardada (Sin token)' });
        }
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// Link a Caja to MP
router.post('/link-caja', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { cajaId, storeName } = req.body;

    try {
        const { token } = await getMpToken(empresaId);
        if (!token) return res.status(400).json({ error: 'No hay token configurado en Mercado Pago.' });

        const cajaRes = await query("SELECT * FROM cajas WHERE id = $1 AND empresa_id = $2", [cajaId, empresaId]);
        if (cajaRes.rowCount === 0) return res.status(404).json({ error: 'Caja no encontrada' });
        const caja = cajaRes.rows[0];

        const userRes = await axios.get('https://api.mercadopago.com/users/me', { headers: { Authorization: `Bearer ${token}` }});
        const userId = userRes.data.id;

        const STORE_EXT_ID = `SUCE${empresaId}C${cajaId}`;
        const POS_EXT_ID = `POSE${empresaId}C${cajaId}`;

        // 1. Create or Find Store
        let storeId;
        try {
            const storeRes = await axios.post(`https://api.mercadopago.com/users/${userId}/stores`, {
                name: storeName || `Sucursal ${caja.nombre}`,
                location: {
                    street_number: "123",
                    street_name: "Calle Falsa",
                    city_name: "Belgrano",
                    state_name: "Capital Federal",
                    latitude: -34.6037,
                    longitude: -58.3816,
                    reference: "Local SendaSoft"
                },
                external_id: STORE_EXT_ID
            }, { headers: { Authorization: `Bearer ${token}` } });
            
            storeId = storeRes.data.id;
            console.log(`Store created successfully with ID: ${storeId}`);
        } catch (err: any) {
            console.error('Error creating MP Store:', JSON.stringify(err.response?.data, null, 2) || err.message);
            if (err.response?.status === 409 || err.response?.status === 400) {
                console.log(`Attempting to search store by external_id: ${STORE_EXT_ID}`);
                const searchRes = await axios.get(`https://api.mercadopago.com/users/${userId}/stores/search?external_id=${STORE_EXT_ID}`, { headers: { Authorization: `Bearer ${token}` }});
                if (searchRes.data.results?.length > 0) {
                    storeId = searchRes.data.results[0].id;
                    console.log(`Store found via search with ID: ${storeId}`);
                } else {
                    console.error('Store search returned no results.');
                }
            } else {
                throw err;
            }
        }

        if (!storeId) {
            throw new Error('No se pudo crear ni recuperar la Sucursal en Mercado Pago. Revisa los logs de creación.');
        }

        // Wait a bit to ensure MP replication (eventual consistency)
        await new Promise(resolve => setTimeout(resolve, 2500));

        // 2. Create POS with retry for store_not_found
        let posCreated = false;
        let retries = 3;
        while (retries > 0 && !posCreated) {
            try {
                await axios.post('https://api.mercadopago.com/pos', {
                    name: `Caja: ${caja.nombre}`,
                    fixed_amount: true,
                    store_id: Number(storeId),
                    external_id: POS_EXT_ID,
                    category: 621102
                }, { headers: { Authorization: `Bearer ${token}` } });
                console.log(`POS created successfully for store ID: ${storeId}`);
                posCreated = true;
            } catch (err: any) {
                if (err.response?.status === 404 && err.response?.data?.error === 'store_not_found') {
                    console.log(`Store not found yet by POS service. Retrying in 2 seconds... (${retries} attempts left)`);
                    retries--;
                    if (retries === 0) throw err;
                    await new Promise(resolve => setTimeout(resolve, 2000));
                } else if (err.response?.status === 409) {
                    console.log(`POS already exists (409). Continuing.`);
                    posCreated = true;
                } else {
                    console.error("Error creating POS:", JSON.stringify(err.response?.data, null, 2) || err.message);
                    // If it is 400, it might be due to valid but existing external_id.
                    if (err.response?.status !== 400) {
                        throw err;
                    } else {
                        console.log(`POS returned 400, possibly already exists. Continuing.`);
                        posCreated = true;
                    }
                }
            }
        }

        // Save mapping to database
        await query("UPDATE cajas SET mp_store_id = $1, mp_pos_id = $2 WHERE id = $3", [storeId, POS_EXT_ID, cajaId]);

        res.json({ success: true, message: `Caja '${caja.nombre}' vinculada exitosamente con Mercado Pago.` });
    } catch (err: any) {
        console.error('Error linking caja:', JSON.stringify(err.response?.data, null, 2) || err.message);
        res.status(500).json({ error: 'Error al vincular caja', details: err.response?.data || err.message });
    }
});

// Unlink a Caja
router.post('/unlink-caja', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { cajaId } = req.body;
    try {
        await query("UPDATE cajas SET mp_store_id = NULL, mp_pos_id = NULL WHERE id = $1 AND empresa_id = $2", [cajaId, empresaId]);
        res.json({ success: true, message: 'Caja desvinculada localmente.' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

// Create QR Order
router.post('/qr-order', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { total_amount, title, cajaId } = req.body;

    try {
        const { token } = await getMpToken(empresaId);
        if (!token) return res.status(400).json({ error: 'Token no configurado.' });

        const cajaRes = await query("SELECT mp_pos_id FROM cajas WHERE id = $1 AND empresa_id = $2", [cajaId, empresaId]);
        if (cajaRes.rowCount === 0 || !cajaRes.rows[0].mp_pos_id) {
            return res.status(400).json({ error: 'La caja seleccionada no está vinculada con Mercado Pago.' });
        }

        const mp_pos_id = cajaRes.rows[0].mp_pos_id;
        const userRes = await query("SELECT valor FROM company_settings WHERE empresa_id = $1 AND clave = 'mp_user_id'", [empresaId]);
        const mp_user_id = userRes.rows[0]?.valor;

        if (!mp_user_id) return res.status(400).json({ error: 'Falta validar el token (User ID no encontrado).' });

        const external_reference = `POS-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        
        const orderData = {
            external_reference,
            title: title || 'Venta POS',
            description: 'Venta en punto de venta',
            total_amount: Number(total_amount),
            items: [
                {
                    sku_number: "POS-ITEM",
                    category: "general",
                    title: title || "Venta POS",
                    description: "Total de la compra",
                    unit_price: Number(total_amount),
                    quantity: 1,
                    unit_measure: "unit",
                    total_amount: Number(total_amount)
                }
            ]
        };

        const mpRes = await axios.put(
            `https://api.mercadopago.com/instore/orders/qr/seller/collectors/${mp_user_id}/pos/${mp_pos_id}/qrs`,
            orderData,
            { headers: { Authorization: `Bearer ${token}` } }
        );

        res.json({ qr_data: mpRes.data.qr_data, external_reference });
    } catch (err: any) {
        console.error('Error QR MP:', err.response?.data || err.message);
        res.status(500).json({ error: 'Error al generar la orden en Mercado Pago.', details: err.response?.data });
    }
});

// Check Order Status
router.get('/order-status/:external_reference', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { external_reference } = req.params;

    try {
        const { token } = await getMpToken(empresaId);
        if (!token) return res.status(400).json({ error: 'Mercado Pago no configurado.' });

        const searchRes = await axios.get(`https://api.mercadopago.com/merchant_orders/search?external_reference=${external_reference}`, {
            headers: { Authorization: `Bearer ${token}` }
        });

        const elements = searchRes.data.elements;
        
        if (elements && elements.length > 0) {
            const order = elements[0];
            res.json({ status: order.order_status, order });
        } else {
            res.json({ status: 'pending' });
        }
    } catch (err: any) {
        console.error('Error status MP:', err.response?.data || err.message);
        res.status(500).json({ error: 'Error consultando estado en MP' });
    }
});

export default router;