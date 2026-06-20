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
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const axios_1 = __importDefault(require("axios"));
const router = (0, express_1.Router)();
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';
// Middleware to resolve store_slug -> empresa_id
const resolveStore = (req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const { store_slug } = req.params;
    if (!store_slug)
        return res.status(400).json({ error: 'Store slug required' });
    try {
        const storeRes = yield (0, db_1.query)(`SELECT e.*, emp.name as empresa_name 
             FROM ecommerce_settings e 
             JOIN empresas emp ON e.empresa_id = emp.id 
             WHERE e.store_slug = $1 AND e.is_active = true`, [store_slug]);
        if (storeRes.rowCount === 0) {
            return res.status(404).json({ error: 'Store not found or inactive' });
        }
        req.storeConfig = storeRes.rows[0];
        req.empresaId = storeRes.rows[0].empresa_id;
        next();
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// 1. Get Store Config
router.get('/:store_slug/config', resolveStore, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const config = req.storeConfig;
    const empresaId = req.empresaId;
    let pickup_locations = [];
    if (config.has_pickup) {
        try {
            const locRes = yield (0, db_1.query)(`SELECT id, name, address FROM pointsofsale WHERE empresa_id = $1 AND isactive = true`, [empresaId]);
            pickup_locations = locRes.rows;
        }
        catch (e) {
            console.error('Error fetching pickup locations', e);
        }
    }
    // Don't send tokens or sensitive data to frontend config
    const publicConfig = {
        store_slug: config.store_slug,
        primary_color: config.primary_color,
        logo_url: config.logo_url,
        has_shipping: config.has_shipping,
        shipping_cost: config.shipping_cost,
        has_pickup: config.has_pickup,
        pickup_locations: pickup_locations,
        empresa_name: config.empresa_name,
        theme: config.theme || 'default',
        landing_data: config.landing_data || {},
        contact_data: config.contact_data || {}
    };
    res.json(publicConfig);
}));
// 2. Get Products (Catalog)
router.get('/:store_slug/products', resolveStore, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = req.empresaId;
    try {
        const products = yield (0, db_1.query)(`
            SELECT a.id, a.name, a.description, a.sku, a.imageurl,
                   t.name as category,
                   (
                       SELECT p.price 
                       FROM prices p 
                       JOIN variants v ON p.variantid = v.id 
                       WHERE v.articleid = a.id AND v.empresa_id = $1 
                       ORDER BY p.validfrom DESC LIMIT 1
                   ) as price,
                   (
                       SELECT COALESCE(SUM(quantity), 0) 
                       FROM stock_by_warehouse sw 
                       JOIN variants v ON sw.variant_id = v.id 
                       WHERE v.articleid = a.id AND sw.empresa_id = $1
                   ) as stock
            FROM articles a
            LEFT JOIN taxonomies t ON a.familyid = t.id
            WHERE a.empresa_id = $1 AND a.is_ecommerce = true
            ORDER BY a.name ASC
        `, [empresaId]);
        res.json(products.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// 2b. Get Categories
router.get('/:store_slug/categories', resolveStore, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = req.empresaId;
    try {
        const categories = yield (0, db_1.query)(`
            SELECT DISTINCT t.name
            FROM articles a
            JOIN taxonomies t ON a.familyid = t.id
            WHERE a.empresa_id = $1 AND a.is_ecommerce = true AND t.name IS NOT NULL
            ORDER BY t.name ASC
        `, [empresaId]);
        res.json(categories.rows.map(row => row.name));
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// 3. Get Single Product with Variants
router.get('/:store_slug/products/:id', resolveStore, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = req.empresaId;
    const articleId = req.params.id;
    try {
        const articleRes = yield (0, db_1.query)(`
            SELECT id, name, description, sku, imageurl 
            FROM articles 
            WHERE id = $1 AND empresa_id = $2 AND is_ecommerce = true
        `, [articleId, empresaId]);
        if (articleRes.rowCount === 0)
            return res.status(404).json({ error: 'Product not found' });
        const product = articleRes.rows[0];
        const variantsRes = yield (0, db_1.query)(`
            SELECT v.id, v.barcode as sku, c.name as color, s.code as size,
                   (SELECT price FROM prices p WHERE p.variantid = v.id ORDER BY p.validfrom DESC LIMIT 1) as price,
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse sw WHERE sw.variant_id = v.id), 0) as stock
            FROM variants v
            LEFT JOIN colors c ON v.colorid = c.id
            LEFT JOIN sizes s ON v.sizeid = s.id
            WHERE v.articleid = $1 AND v.empresa_id = $2
        `, [articleId, empresaId]);
        product.variants = variantsRes.rows;
        // Find main price (min price of variants or first variant price)
        if (product.variants.length > 0) {
            product.price = product.variants[0].price;
            product.stock = product.variants.reduce((acc, v) => acc + Number(v.stock), 0);
        }
        res.json(product);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// 4. Web Auth - Login
router.post('/:store_slug/auth/login', resolveStore, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = req.empresaId;
    const { email, password } = req.body;
    if (!email || !password)
        return res.status(400).json({ error: 'Email and password required' });
    try {
        const userRes = yield (0, db_1.query)(`
            SELECT id, name, email, password_hash, is_web_user 
            FROM customers 
            WHERE email = $1 AND empresa_id = $2 LIMIT 1
        `, [email, empresaId]);
        if (userRes.rowCount === 0)
            return res.status(401).json({ error: 'Invalid credentials' });
        const user = userRes.rows[0];
        if (!user.is_web_user || !user.password_hash) {
            return res.status(401).json({ error: 'Please register first or link your account.' });
        }
        const valid = yield bcryptjs_1.default.compare(password, user.password_hash);
        if (!valid)
            return res.status(401).json({ error: 'Invalid credentials' });
        const token = jsonwebtoken_1.default.sign({ id: user.id, email: user.email, isWeb: true, empresaId }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// 5. Web Auth - Register
router.post('/:store_slug/auth/register', resolveStore, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = req.empresaId;
    const { name, email, password, phone, taxid } = req.body;
    if (!email || !password || !name)
        return res.status(400).json({ error: 'Missing required fields' });
    try {
        const existing = yield (0, db_1.query)('SELECT id FROM customers WHERE email = $1 AND empresa_id = $2', [email, empresaId]);
        if (existing.rowCount && existing.rowCount > 0) {
            // Already exists in ERP. Upgrade to Web User.
            const hash = yield bcryptjs_1.default.hash(password, 10);
            yield (0, db_1.query)(`UPDATE customers SET is_web_user = true, password_hash = $1 WHERE id = $2`, [hash, existing.rows[0].id]);
            const token = jsonwebtoken_1.default.sign({ id: existing.rows[0].id, email, isWeb: true, empresaId }, JWT_SECRET, { expiresIn: '7d' });
            return res.json({ token, user: { id: existing.rows[0].id, name, email } });
        }
        const hash = yield bcryptjs_1.default.hash(password, 10);
        const uniqueTaxid = taxid && taxid !== '0' ? taxid : `W${Date.now()}`;
        const newUser = yield (0, db_1.query)(`
            INSERT INTO customers (empresa_id, name, email, phone, taxid, ivacondition, is_web_user, password_hash)
            VALUES ($1, $2, $3, $4, $5, 'Consumidor Final', true, $6) RETURNING id
        `, [empresaId, name, email, phone || '00000000', uniqueTaxid, hash]);
        const token = jsonwebtoken_1.default.sign({ id: newUser.rows[0].id, email, isWeb: true, empresaId }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: { id: newUser.rows[0].id, name, email } });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// Web Auth Middleware for protected user routes (like checkout)
const authWebUser = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader)
        return res.status(401).json({ error: 'No token provided' });
    const token = authHeader.split(' ')[1];
    jsonwebtoken_1.default.verify(token, JWT_SECRET, (err, decoded) => {
        if (err || !decoded.isWeb)
            return res.status(403).json({ error: 'Invalid web token' });
        req.webUser = decoded;
        next();
    });
};
// 5b. Get My Account Info
router.get('/:store_slug/auth/me', resolveStore, authWebUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = req.empresaId;
    const user = req.webUser;
    try {
        const cRes = yield (0, db_1.query)("SELECT id, name, email, phone, address FROM customers WHERE id = $1 AND empresa_id = $2", [user.id, empresaId]);
        if (cRes.rowCount === 0)
            return res.status(404).json({ error: 'Usuario no encontrado' });
        const ordersRes = yield (0, db_1.query)("SELECT id, docnumber, total, created_at, status FROM sales WHERE customerid = $1 AND empresa_id = $2 AND origin = 'ECOMMERCE' ORDER BY created_at DESC", [user.id, empresaId]);
        res.json({
            user: cRes.rows[0],
            orders: ordersRes.rows
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// 5c. Update My Account Info
router.put('/:store_slug/auth/me', resolveStore, authWebUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = req.empresaId;
    const user = req.webUser;
    const { name, phone, address, taxid } = req.body;
    try {
        const updateRes = yield (0, db_1.query)("UPDATE customers SET name = $1, phone = $2, address = $3, taxid = COALESCE(NULLIF($4, ''), taxid) WHERE id = $5 AND empresa_id = $6 RETURNING id, name, email, phone, address, taxid", [name, phone, address, taxid, user.id, empresaId]);
        if (updateRes.rowCount === 0)
            return res.status(404).json({ error: 'Usuario no encontrado' });
        res.json({ success: true, user: updateRes.rows[0] });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// 6. Checkout (Create Preference)
router.post('/:store_slug/checkout', resolveStore, authWebUser, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e;
    const empresaId = req.empresaId;
    const config = req.storeConfig;
    const user = req.webUser;
    const { items, shippingMethod, shippingAddress } = req.body;
    if (!items || items.length === 0)
        return res.status(400).json({ error: 'Empty cart' });
    try {
        const mpConfigRes = yield (0, db_1.query)("SELECT clave, valor FROM company_settings WHERE empresa_id = $1 AND clave IN ('mp_mode', 'mp_access_token_prod', 'mp_access_token_test')", [empresaId]);
        const sMap = {};
        mpConfigRes.rows.forEach(r => sMap[r.clave] = r.valor);
        const token = sMap.mp_mode === 'PROD' ? sMap.mp_access_token_prod : sMap.mp_access_token_test;
        if (!token)
            return res.status(400).json({ error: 'El vendedor no tiene configurado Mercado Pago' });
        let total = 0;
        const mpItems = [];
        const variantIds = items.map((i) => i.variantId);
        const dbVariants = yield (0, db_1.query)(`
            SELECT v.id, a.name, 
                   (SELECT price FROM prices p WHERE p.variantid = v.id ORDER BY p.validfrom DESC LIMIT 1) as price,
                   COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse sw WHERE sw.variant_id = v.id), 0) as stock
            FROM variants v
            JOIN articles a ON v.articleid = a.id
            WHERE v.id = ANY($1) AND v.empresa_id = $2
        `, [variantIds, empresaId]);
        const vMap = new Map(dbVariants.rows.map(r => [r.id, r]));
        for (const it of items) {
            const dbV = vMap.get(it.variantId);
            if (!dbV)
                return res.status(400).json({ error: `Producto ${it.variantId} inválido` });
            if (Number(dbV.stock) < it.qty)
                return res.status(400).json({ error: `Sin stock para ${dbV.name}` });
            const price = Number(dbV.price);
            total += price * it.qty;
            mpItems.push({
                id: String(it.variantId),
                title: dbV.name,
                quantity: Number(it.qty),
                unit_price: price,
                currency_id: 'ARS'
            });
        }
        let shippingCost = 0;
        if (shippingMethod === 'shipping') {
            shippingCost = Number(config.shipping_cost);
            if (shippingCost > 0) {
                total += shippingCost;
                mpItems.push({
                    id: 'SHIPPING',
                    title: 'Costo de Envío',
                    quantity: 1,
                    unit_price: shippingCost,
                    currency_id: 'ARS'
                });
            }
        }
        if (shippingAddress) {
            yield (0, db_1.query)("UPDATE customers SET address = $1 WHERE id = $2 AND (address IS NULL OR address = '')", [shippingAddress, user.id]);
        }
        const saleInsert = yield (0, db_1.query)(`
            INSERT INTO sales (empresa_id, customerid, doctype, docnumber, total, subtotal, iva, status, origin, notes, dailycashid)
            VALUES ($1, $2, 'Invoice', $3, $4, $5, 0, 'Pending', 'ECOMMERCE', $6, 1) RETURNING id
        `, [empresaId, user.id, `WEB-${Date.now()}`, total, total, shippingAddress ? `Envío a: ${shippingAddress}` : 'Retiro en Sucursal']);
        const saleId = saleInsert.rows[0].id;
        for (const it of items) {
            const dbV = vMap.get(it.variantId);
            yield (0, db_1.query)(`
                INSERT INTO saleitems (empresa_id, saleid, variantid, quantity, unitprice, linetotal, description)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [empresaId, saleId, it.variantId, it.qty, Number(dbV.price), Number(dbV.price) * it.qty, dbV.name]);
        }
        const origin = req.headers.origin || 'https://midominio.com';
        const successUrl = `${origin}/checkout/success`;
        const preferenceData = {
            items: mpItems,
            payer: { email: user.email },
            external_reference: `SALE_${saleId}`,
            back_urls: {
                success: successUrl,
                failure: `${origin}/checkout/failure`,
                pending: `${origin}/checkout/pending`
            },
            notification_url: `${process.env.PUBLIC_API_URL || 'https://midominio.com'}/api/public/ecommerce/webhook`
        };
        if (successUrl.startsWith('https://')) {
            preferenceData.auto_return = 'approved';
        }
        const mpRes = yield axios_1.default.post('https://api.mercadopago.com/checkout/preferences', preferenceData, {
            headers: { Authorization: `Bearer ${token}` }
        });
        res.json({ init_point: mpRes.data.init_point, saleId });
    }
    catch (e) {
        console.error('Checkout MP Error', ((_a = e.response) === null || _a === void 0 ? void 0 : _a.data) || e.message);
        res.status(500).json({ error: ((_c = (_b = e.response) === null || _b === void 0 ? void 0 : _b.data) === null || _c === void 0 ? void 0 : _c.message) || ((_e = (_d = e.response) === null || _d === void 0 ? void 0 : _d.data) === null || _e === void 0 ? void 0 : _e.error) || e.message });
    }
}));
// 7. Webhook MP
router.post('/webhook', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { type, data } = req.body;
    res.sendStatus(200);
    if (type === 'payment') {
        try {
            console.log('Webhook received payment event', data === null || data === void 0 ? void 0 : data.id);
            // Wait for DB sync / trigger update logic here
        }
        catch (e) {
            console.error('Webhook error', e);
        }
    }
}));
exports.default = router;
