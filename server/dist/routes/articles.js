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
const permissionMiddleware_1 = require("../middleware/permissionMiddleware");
const saleOrderStockSql_1 = require("../utils/saleOrderStockSql");
const router = (0, express_1.Router)();
function ensureUnicoVariant(empresaId, articleId, sku) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        try {
            // 1. Ensure Color UNICO
            let colorRes = yield (0, db_1.query)("SELECT id FROM colors WHERE code = 'UNICO' AND empresa_id = $1", [empresaId]);
            let colorId = (_a = colorRes.rows[0]) === null || _a === void 0 ? void 0 : _a.id;
            if (!colorId) {
                let pid;
                const pRes = yield (0, db_1.query)("SELECT id FROM paletas_colores WHERE nombre = 'ÚNICO' AND empresa_id = $1", [empresaId]);
                if (pRes.rowCount && pRes.rowCount > 0) {
                    pid = pRes.rows[0].id;
                }
                else {
                    const insP = yield (0, db_1.query)("INSERT INTO paletas_colores (empresa_id, nombre) VALUES ($1, 'ÚNICO') RETURNING id", [empresaId]);
                    pid = insP.rows[0].id;
                }
                const cRes = yield (0, db_1.query)("INSERT INTO colors (empresa_id, paletaid, code, name, hexvalue) VALUES ($1, $2, 'UNICO', 'ÚNICO', '#ffffff') RETURNING id", [empresaId, pid]);
                colorId = cRes.rows[0].id;
            }
            // 2. Ensure Grid UNICO
            let gridRes = yield (0, db_1.query)("SELECT id FROM curvas_talles WHERE nombre = 'ÚNICO' AND empresa_id = $1", [empresaId]);
            let gridId = (_b = gridRes.rows[0]) === null || _b === void 0 ? void 0 : _b.id;
            if (!gridId) {
                const gRes = yield (0, db_1.query)("INSERT INTO curvas_talles (empresa_id, nombre) VALUES ($1, 'ÚNICO') RETURNING id", [empresaId]);
                gridId = gRes.rows[0].id;
            }
            // 3. Ensure Size UNICO
            let sizeRes = yield (0, db_1.query)("SELECT id FROM sizes WHERE code = 'UNICO' AND gridid = $1 AND empresa_id = $2", [gridId, empresaId]);
            let sizeId = (_c = sizeRes.rows[0]) === null || _c === void 0 ? void 0 : _c.id;
            if (!sizeId) {
                const sRes = yield (0, db_1.query)("INSERT INTO sizes (empresa_id, gridid, code, sortorder) VALUES ($1, $2, 'UNICO', 1) RETURNING id", [empresaId, gridId]);
                sizeId = sRes.rows[0].id;
            }
            // 4. Insert or Update variant
            const barcode = sku || `U-${articleId}`;
            yield (0, db_1.query)(`
            INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price)
            VALUES ($1, $2, $3, $4, $5, 0, 0, 0)
            ON CONFLICT (empresa_id, articleid, colorid, sizeid) 
            DO UPDATE SET barcode = COALESCE(variants.barcode, EXCLUDED.barcode)
            WHERE variants.barcode IS NULL OR variants.barcode = '' OR EXCLUDED.barcode = $5
        `, [empresaId, articleId, colorId, sizeId, barcode]);
        }
        catch (e) {
            console.error('Error en ensureUnicoVariant:', e);
            // No lanzamos el error para no romper la creación del artículo si solo falló la variante, 
            // aunque lo ideal es que todo funcione.
        }
    });
}
const getEmpresaId = (req) => { var _a; return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id); };
// GET all articles (PAGINATED)
router.get('/', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { page = 1, limit = 20, q = '' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const searchQuery = `%${q.trim()}%`;
    try {
        const countResult = yield (0, db_1.query)(`SELECT COUNT(*) FROM articles 
             WHERE empresa_id = $1 AND (sku ILIKE $2 OR name ILIKE $2 OR description ILIKE $2)`, [empresaId, searchQuery]);
        const total = parseInt(countResult.rows[0].count);
        const result = yield (0, db_1.query)(`SELECT a.*, 
                EXISTS(
                    SELECT 1 FROM recipes r 
                    JOIN variants v ON r.variantid = v.id 
                    WHERE v.articleid = a.id
                ) as has_recipe,
                (
                    SELECT COALESCE(SUM(poi.qty_requested - COALESCE(poi.qty_produced, 0)), 0)
                    FROM production_order_items poi
                    JOIN production_orders po ON poi.order_id = po.id
                    JOIN recipes r ON poi.recipeid = r.id
                    JOIN variants v ON r.variantid = v.id
                    WHERE v.articleid = a.id AND po.status IN ('Planificada', 'Reservada', 'En Proceso')
                ) as qty_in_production,
                (
                    SELECT AVG(p.price) 
                    FROM prices p 
                    JOIN variants v ON p.variantid = v.id 
                    WHERE v.articleid = a.id
                ) as avg_retail_price,
                (
                    SELECT AVG(COALESCE(v.costo_promedio, 0))
                    FROM variants v
                    WHERE v.articleid = a.id
                ) as avg_cpp,
                (
                    SELECT AVG(COALESCE(v.costo_ultima_compra, 0))
                    FROM variants v
                    WHERE v.articleid = a.id
                ) as avg_last_buy_variant,
                (
                    SELECT AVG(COALESCE(v.costo_reposicion, v.production_cost, 0))
                    FROM variants v
                    WHERE v.articleid = a.id
                ) as avg_repo_variant,
                (
                    SELECT MIN(p.price) FROM prices p JOIN variants v ON p.variantid = v.id WHERE v.articleid = a.id
                ) as min_variant_price,
                (
                    SELECT MAX(p.price) FROM prices p JOIN variants v ON p.variantid = v.id WHERE v.articleid = a.id
                ) as max_variant_price,
                (
                    SELECT AVG(COALESCE(v.manual_price, 0)) FROM variants v WHERE v.articleid = a.id
                ) as avg_manual_price,
                (
                    SELECT MIN(v.manual_price) FROM variants v WHERE v.articleid = a.id
                ) as min_manual_price,
                (
                    SELECT MAX(v.manual_price) FROM variants v WHERE v.articleid = a.id
                ) as max_manual_price
             FROM articles a 
             WHERE a.empresa_id = $1 AND (a.sku ILIKE $2 OR a.name ILIKE $2 OR a.description ILIKE $2)
             ORDER BY a.name ASC 
             LIMIT $3 OFFSET $4`, [empresaId, searchQuery, Number(limit), offset]);
        let articles = result.rows;
        const articleIds = articles.map(a => a.id);
        let allRecipes = [];
        let allItems = [];
        let allLabor = [];
        if (articleIds.length > 0) {
            allRecipes = (yield (0, db_1.query)(`
                SELECT r.*, v.articleid 
                FROM recipes r 
                JOIN variants v ON r.variantid = v.id 
                WHERE v.articleid = ANY($1)
            `, [articleIds])).rows;
            const recipeIds = allRecipes.map(r => r.id);
            if (recipeIds.length > 0) {
                allItems = (yield (0, db_1.query)(`
                    SELECT ri.*, i.type as input_type, i.cost as input_cost, i.conversion_cost
                    FROM recipe_items ri
                    LEFT JOIN inputs i ON ri.inputid = i.id
                    WHERE ri.recipeid = ANY($1)
                `, [recipeIds])).rows;
            }
            try {
                allLabor = (yield (0, db_1.query)(`
                    SELECT rl.recipe_id, rl.quantity, lo.cost as labor_unit_cost
                    FROM recipe_labor rl
                    JOIN labor_operations lo ON rl.labor_id = lo.id
                    WHERE rl.recipe_id = ANY($1)
                `, [recipeIds])).rows;
            }
            catch (e) { }
        }
        const getRecipeCost = (recipeId, visited = new Set()) => {
            if (visited.has(recipeId))
                return 0;
            visited.add(recipeId);
            const r = allRecipes.find(rec => rec.id === recipeId);
            if (!r)
                return 0;
            const items = allItems.filter(item => item.recipeid === recipeId);
            const labor = allLabor.filter(l => l.recipe_id === recipeId);
            let totalCost = 0;
            for (const item of items) {
                if (item.inputid) {
                    const isSE = item.input_type === 'SE';
                    const unitCost = Number(item.input_cost || 0) + (isSE ? Number(item.conversion_cost || 0) : 0);
                    totalCost += Number(item.quantity) * unitCost;
                }
                else if (item.child_recipeid) {
                    const subCost = getRecipeCost(item.child_recipeid, visited);
                    const subRecipe = allRecipes.find(rec => rec.id === item.child_recipeid);
                    totalCost += (Number(item.quantity) / Number((subRecipe === null || subRecipe === void 0 ? void 0 : subRecipe.qty_produced) || 1)) * subCost;
                }
            }
            for (const lab of labor) {
                totalCost += Number(lab.labor_unit_cost || 0) * Number(lab.quantity || 1);
            }
            visited.delete(recipeId);
            return totalCost;
        };
        const recipeCostCache = new Map();
        articles = articles.map(a => {
            let avg_production_cost = 0;
            if (a.has_recipe) {
                const articleRecipes = allRecipes.filter(r => r.articleid === a.id);
                if (articleRecipes.length > 0) {
                    const sumCostsPerUnit = articleRecipes.reduce((acc, r) => {
                        let cost = recipeCostCache.get(r.id);
                        if (cost === undefined) {
                            cost = getRecipeCost(r.id);
                            recipeCostCache.set(r.id, cost);
                        }
                        return acc + (cost / Number(r.qty_produced || 1));
                    }, 0);
                    avg_production_cost = Number(a.production_cost || 0) > 0 ? Number(a.production_cost) : (sumCostsPerUnit / articleRecipes.length);
                }
            }
            return Object.assign(Object.assign({}, a), { avg_production_cost, markup: Number(a.markup || 0), last_buy_cost: Number(a.last_buy_cost || 0), avg_cpp: Number(a.avg_cpp || 0), avg_last_buy_variant: Number(a.avg_last_buy_variant || 0), avg_repo_variant: Number(a.avg_repo_variant || 0), min_variant_price: Number(a.min_variant_price || 0), max_variant_price: Number(a.max_variant_price || 0), cost_base: a.cost_base || 'Reposicion' });
        });
        res.json({
            data: articles,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / Number(limit))
            }
        });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// SEARCH variants by Barcode or Parent SKU
router.get('/search', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const empresaId = getEmpresaId(req);
    const { q, limit, type } = req.query;
    if (!q) {
        return res.status(400).json({ error: 'Query parameter is required' });
    }
    try {
        const searchQuery = `%${q.trim()}%`;
        const limitNum = Number(limit) || 20;
        let params = [empresaId, searchQuery];
        let typeClause = '';
        let nextIdx = 3;
        if (type) {
            typeClause = ` AND a.type = $${nextIdx}`;
            params.push(type);
            nextIdx++;
        }
        const inputTypeClause = type ? ` AND i.type = $${nextIdx - 1}` : '';
        const limitIdx = nextIdx;
        const result = yield (0, db_1.query)(`(SELECT 
                'ART-' || v.id::text as id, 
                v.id as variant_id,
                null::integer as input_id,
                v.barcode, 
                a.name, 
                a.sku as sku,
                a.comportamiento,
                c.name as color_name, 
                c.code as color_code,
                s.code as size_code,
                a.imageurl as ImageURL,
                'Articulo' as origin,
                a.type as type,
                GREATEST(0,
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $1), 0)
                    - GREATEST(
                        COALESCE(v.stock_reserved, 0),
                        COALESCE((
                            SELECT SUM(soi.quantity) FROM sale_order_items soi
                            INNER JOIN sale_orders so ON so.id = soi.order_id AND so.empresa_id = $1
                            WHERE soi.variant_id = v.id
                              AND so.status IN ${saleOrderStockSql_1.OPEN_SALE_ORDER_STATUSES_SQL}
                        ), 0)
                    )
                ) as stock,
                COALESCE(NULLIF(v.manual_price, 0), (SELECT p.price FROM prices p WHERE p.variantid = v.id LIMIT 1), 0) as retailprice,
                COALESCE((
                    SELECT jsonb_agg(
                        jsonb_build_object(
                            'warehouse_id', w.id,
                            'warehouse_name', w.name,
                            'physical_quantity', COALESCE(sbw.quantity, 0),
                            'reserved_quantity', (${(0, saleOrderStockSql_1.openOrderCommittedQtySubquery)('v.id', '$1', 'w.id')}),
                            'quantity', GREATEST(0,
                                COALESCE(sbw.quantity, 0) - (${(0, saleOrderStockSql_1.openOrderCommittedQtySubquery)('v.id', '$1', 'w.id')})
                            )
                        )
                        ORDER BY w.name
                    )
                    FROM warehouses w
                    LEFT JOIN stock_by_warehouse sbw ON sbw.variant_id = v.id AND sbw.warehouse_id = w.id AND sbw.empresa_id = $1
                    WHERE w.empresa_id = $1
                ), '[]'::jsonb) as stock_by_warehouse
             FROM variants v
             JOIN articles a ON v.articleid = a.id
             JOIN colors c ON v.colorid = c.id
             JOIN sizes s ON v.sizeid = s.id
             WHERE a.empresa_id = $1 AND (a.name ILIKE $2 OR a.sku ILIKE $2 OR v.barcode ILIKE $2)${typeClause})
             UNION ALL
             (SELECT 
                 'INS-' || i.id::text as id, 
                 null::integer as variant_id,
                 i.id as input_id,
                 i.sku as barcode, 
                 i.name, 
                 i.sku as sku,
                 'Servicio' as comportamiento,
                 'N/A' as color_name, 
                 'N/A' as color_code,
                 'N/A' as size_code,
                 null as ImageURL,
                 'Insumo' as origin,
                 i.type as type,
                 COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE input_id = i.id AND empresa_id = $1), 0) as stock,
                 COALESCE(i.cost, 0) as retailprice,
                 COALESCE((
                     SELECT jsonb_agg(
                         jsonb_build_object(
                             'warehouse_id', w.id,
                             'warehouse_name', w.name,
                             'quantity', COALESCE(sbw.quantity, 0)
                         )
                         ORDER BY w.name
                     )
                     FROM warehouses w
                     LEFT JOIN stock_by_warehouse sbw ON sbw.input_id = i.id AND sbw.warehouse_id = w.id AND sbw.empresa_id = $1
                     WHERE w.empresa_id = $1
                 ), '[]'::jsonb) as stock_by_warehouse
              FROM inputs i
              WHERE i.empresa_id = $1 AND (i.name ILIKE $2 OR i.sku ILIKE $2)${inputTypeClause})
              LIMIT $${limitIdx}`, [...params, limitNum]);
        res.json(result.rows);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// GET single article with variants
router.get('/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const articleResult = yield (0, db_1.query)(`
            SELECT a.*, t1.name as brand_name, t2.name as family_name
            FROM articles a
            LEFT JOIN taxonomies t1 ON a.brandid = t1.id
            LEFT JOIN taxonomies t2 ON a.familyid = t2.id
            WHERE a.id = $1 AND a.empresa_id = $2
        `, [id, empresaId]);
        if (((_a = articleResult.rowCount) !== null && _a !== void 0 ? _a : 0) === 0)
            return res.status(404).json({ error: 'Article not found' });
        const variantsResult = yield (0, db_1.query)(`SELECT v.*, c.name as colorname, c.code as colorcode, s.code as sizecode, 
                    CASE WHEN a.is_manual_price THEN v.manual_price ELSE p.price END as price,
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $2), 0) - COALESCE(v.stock_reserved, 0) as stockquantity
             FROM variants v 
             JOIN articles a ON v.articleid = a.id
             JOIN colors c ON v.colorid = c.id 
             JOIN sizes s ON v.sizeid = s.id 
             LEFT JOIN LATERAL (
                 SELECT price FROM prices WHERE variantid = v.id ORDER BY validfrom DESC LIMIT 1
             ) p ON true
             WHERE v.articleid = $1`, [id, empresaId]);
        res.json(Object.assign(Object.assign({}, articleResult.rows[0]), { variants: variantsResult.rows }));
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
// CREATE article
router.post('/', (0, permissionMiddleware_1.checkPermission)('inventory'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const { sku, name, description, brandId, familyId, subFamilyId, providerId, unidadMedidaId, temporadaId, anio, materialId, lineaId, grupoId, categoryId, clasificacionId, tipoId, idCurva, idPaleta, comportamiento, restringirDevolucion, ivaVentasId, ivaComprasId, impuestoInterno, codigoARBA, noComercializableDesde, imprimeDespacho, observaciones, variants, imageUrl, markup, last_buy_cost, weight_kg, volume_m3, defaultWarehouseId, type } = req.body;
    // Default article type to PT (Producto Terminado)
    const articleType = type || 'PT';
    try {
        // Validation
        if (!name)
            return res.status(400).json({ error: 'El NOMBRE del artículo es obligatorio.' });
        if (!sku)
            return res.status(400).json({ error: 'El CÓDIGO (SKU) del artículo es obligatorio.' });
        if (comportamiento === 'Matrical') {
            if (!idCurva)
                return res.status(400).json({ error: 'Para artículos MATRICALES es obligatorio seleccionar una CURVA DE TALLES.' });
            if (!idPaleta)
                return res.status(400).json({ error: 'Para artículos MATRICALES es obligatorio seleccionar una PALETA DE COLORES.' });
        }
        // Resolve default warehouse — NEVER auto-create one
        let finalDefaultWarehouseId = defaultWarehouseId;
        if (!finalDefaultWarehouseId) {
            const wh = yield (0, db_1.query)(`
                SELECT id FROM warehouses 
                WHERE empresa_id = $1 AND type = $2 AND is_default = true 
                ORDER BY id LIMIT 1
            `, [empresaId, articleType === 'Servicio' ? 'PT' : articleType]);
            finalDefaultWarehouseId = ((_a = wh.rows[0]) === null || _a === void 0 ? void 0 : _a.id) || null;
        }
        const articleResult = yield (0, db_1.query)(`INSERT INTO articles (
                empresa_id, sku, name, description, brandid, familyid, subfamilyid, providerid, 
                unidadmedidaid, temporadaid, anio, materialid, lineaid, grupoid, 
                categoryid, clasificacionid, tipoid, sizegridid, paletaid, 
                comportamiento, restringirdevolucion, ivaventasid, ivacomprasid, 
                impuestointerno, codigoarba, nocomercializabledesde, imprimedespacho, 
                observaciones, isstockable, isservice, iscombo, imageurl, markup, last_buy_cost, is_internal, cost_base, landed_cost_coefficient, is_ecommerce, weight_kg, volume_m3, is_manual_price, default_warehouse_id, type
            ) VALUES (
                $1, $2, $3, $4, $5, $6, $7, $8, 
                $9, $10, $11, $12, $13, $14, 
                $15, $16, $17, $18, $19, 
                $20, $21, $22, $23, 
                $24, $25, $26, $27, 
                $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, $42, $43
            ) RETURNING *`, [
            empresaId, sku || null, name || null, description || null, brandId || null, familyId || null, subFamilyId || null, providerId || null,
            unidadMedidaId || null, temporadaId || null, anio || null, materialId || null, lineaId || null, grupoId || null,
            categoryId || null, clasificacionId || null, tipoId || null, idCurva || null, idPaleta || null,
            comportamiento || 'Matrical', restringirDevolucion || false, ivaVentasId || null, ivaComprasId || null,
            impuestoInterno || 0, codigoARBA || null, noComercializableDesde || null, imprimeDespacho || false,
            observaciones || null, true, false, false, imageUrl || null,
            req.body.markup || 0, req.body.last_buy_cost || 0, !!req.body.isInternal, req.body.costBase || 'Reposicion', Number(req.body.landed_multiplier || 1.0), !!req.body.isEcommerce, weight_kg || 0, volume_m3 || 0, !!req.body.is_manual_price, finalDefaultWarehouseId, articleType
        ]);
        const articleId = articleResult.rows[0].id;
        if (variants && variants.length > 0) {
            for (const v of variants) {
                let finalBarcode = v.barcode;
                if (!finalBarcode) {
                    const codeRes = yield (0, db_1.query)(`
                        SELECT c.code as color_code, s.code as size_code
                        FROM colors c, sizes s
                        WHERE c.id = $1 AND s.id = $2
                    `, [v.colorId, v.sizeId]);
                    if (codeRes.rows[0]) {
                        finalBarcode = `${sku}-${codeRes.rows[0].color_code}-${codeRes.rows[0].size_code}`;
                    }
                }
                yield (0, db_1.query)(`INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price, costo_reposicion, production_cost)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, [empresaId, articleId, v.colorId, v.sizeId, finalBarcode, v.minStock || 0, v.maxStock || 0, v.price || 0, v.costo_reposicion || 0, v.production_cost || 0]);
            }
        }
        else if (comportamiento === 'Unico') {
            yield ensureUnicoVariant(empresaId, articleId, sku);
        }
        res.json(articleResult.rows[0]);
    }
    catch (err) {
        console.error(err);
        if (err.code === '23505') {
            return res.status(400).json({ error: `Ya existe un artículo con el código (SKU): ${sku}` });
        }
        res.status(500).json({ error: 'Error interno al crear el artículo. Por favor, revise los datos ingresados.' });
    }
}));
// UPDATE article
router.put('/:id', (0, permissionMiddleware_1.checkPermission)('inventory'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const id = req.params.id;
    const { sku, name, description, brandId, familyId, subFamilyId, providerId, unidadMedidaId, temporadaId, anio, materialId, lineaId, grupoId, categoryId, clasificacionId, tipoId, idCurva, idPaleta, comportamiento, restringirDevolucion, ivaVentasId, ivaComprasId, impuestoInterno, codigoARBA, noComercializableDesde, imprimeDespacho, observaciones, imageUrl, markup, last_buy_cost, isInternal, costBase, isEcommerce, weight_kg, volume_m3, is_manual_price, defaultWarehouseId, type } = req.body;
    const articleType = type || 'PT';
    try {
        const result = yield (0, db_1.query)(`UPDATE articles SET 
                sku = $1, name = $2, description = $3, brandid = $4, familyid = $5, subfamilyid = $6, providerid = $7, 
                unidadmedidaid = $8, temporadaid = $9, anio = $10, materialid = $11, lineaid = $12, grupoid = $13, 
                categoryid = $14, clasificacionid = $15, tipoid = $16, sizegridid = $17, paletaid = $18, 
                comportamiento = $19, restringirdevolucion = $20, ivaventasid = $21, ivacomprasid = $22, 
                impuestointerno = $23, codigoarba = $24, nocomercializabledesde = $25, imprimedespacho = $26, 
                observaciones = $27, imageurl = $28, markup = $29, last_buy_cost = $30, is_internal = $31, 
                cost_base = $32, landed_cost_coefficient = $33, is_ecommerce = $34, weight_kg = $35, volume_m3 = $36, is_manual_price = $37,
                default_warehouse_id = $38, type = $39
            WHERE id = $40 AND empresa_id = $41 RETURNING *`, [
            sku || null, name || null, description || null, brandId || null, familyId || null, subFamilyId || null, providerId || null,
            unidadMedidaId || null, temporadaId || null, anio || null, materialId || null, lineaId || null, grupoId || null,
            categoryId || null, clasificacionId || null, tipoId || null, idCurva || null, idPaleta || null,
            comportamiento || 'Matrical', restringirDevolucion || false, ivaVentasId || null, ivaComprasId || null,
            impuestoInterno || 0, codigoARBA || null, noComercializableDesde || null, imprimeDespacho || false,
            observaciones || null, imageUrl || null, markup || 0, last_buy_cost || 0, !!isInternal, costBase || 'Reposicion', Number(req.body.landed_multiplier || 1.0), !!isEcommerce, weight_kg || 0, volume_m3 || 0, !!is_manual_price,
            defaultWarehouseId || null, articleType, id, empresaId
        ]);
        if (((_a = result.rowCount) !== null && _a !== void 0 ? _a : 0) === 0)
            return res.status(404).json({ error: 'Artículo no encontrado' });
        // Update variants
        const { variants } = req.body;
        if (variants && Array.isArray(variants)) {
            for (const v of variants) {
                if (!v.colorId || !v.sizeId || v.colorId === 99999 || v.sizeId === 99999)
                    continue;
                let finalBarcode = v.barcode;
                if (!finalBarcode) {
                    const codeRes = yield (0, db_1.query)(`
                        SELECT c.code as color_code, s.code as size_code
                        FROM colors c, sizes s
                        WHERE c.id = $1 AND s.id = $2
                    `, [v.colorId, v.sizeId]);
                    if (codeRes.rows[0]) {
                        finalBarcode = `${sku}-${codeRes.rows[0].color_code}-${codeRes.rows[0].size_code}`;
                    }
                }
                yield (0, db_1.query)(`INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price, costo_reposicion, production_cost)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                     ON CONFLICT (empresa_id, articleid, colorid, sizeid) DO UPDATE SET 
                        barcode = COALESCE(EXCLUDED.barcode, variants.barcode),
                        manual_price = EXCLUDED.manual_price,
                        costo_reposicion = EXCLUDED.costo_reposicion`, [empresaId, id, v.colorId, v.sizeId, finalBarcode, v.minStock || 0, v.maxStock || 0, v.manual_price || 0, v.costo_reposicion || 0, v.production_cost || 0]);
            }
        }
        else if (comportamiento === 'Unico') {
            yield ensureUnicoVariant(empresaId, parseInt(id), sku);
        }
        res.json(result.rows[0]);
    }
    catch (err) {
        console.error(err);
        if (err.code === '23505') {
            return res.status(400).json({ error: `Ya existe un artículo con el código (SKU): ${sku}` });
        }
        res.status(500).json({ error: 'Error interno al actualizar el artículo.' });
    }
}));
// DELETE article
router.delete('/:id', (0, permissionMiddleware_1.checkPermission)('inventory'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const result = yield (0, db_1.query)('DELETE FROM articles WHERE id = $1 AND empresa_id = $2 RETURNING *', [id, empresaId]);
        if (((_a = result.rowCount) !== null && _a !== void 0 ? _a : 0) === 0)
            return res.status(404).json({ error: 'Article not found' });
        res.json({ message: 'Article deleted successfully' });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}));
exports.default = router;
