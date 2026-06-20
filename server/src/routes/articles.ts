import { Router, Request, Response } from 'express';
import { query } from '../db';
import { checkPermission } from '../middleware/permissionMiddleware';
import { OPEN_SALE_ORDER_STATUSES_SQL, openOrderCommittedQtySubquery } from '../utils/saleOrderStockSql';

const router = Router();

async function ensureUnicoVariant(empresaId: number, articleId: number, sku: string) {
    try {
        // 1. Ensure Color UNICO
        let colorRes = await query("SELECT id FROM colors WHERE code = 'UNICO' AND empresa_id = $1", [empresaId]);
        let colorId = colorRes.rows[0]?.id;
        if (!colorId) {
            let pid: number;
            const pRes = await query("SELECT id FROM paletas_colores WHERE nombre = 'ÚNICO' AND empresa_id = $1", [empresaId]);
            if (pRes.rowCount && pRes.rowCount > 0) {
                pid = pRes.rows[0].id;
            } else {
                const insP = await query("INSERT INTO paletas_colores (empresa_id, nombre) VALUES ($1, 'ÚNICO') RETURNING id", [empresaId]);
                pid = insP.rows[0].id;
            }

            const cRes = await query("INSERT INTO colors (empresa_id, paletaid, code, name, hexvalue) VALUES ($1, $2, 'UNICO', 'ÚNICO', '#ffffff') RETURNING id", [empresaId, pid]);
            colorId = cRes.rows[0].id;
        }

        // 2. Ensure Grid UNICO
        let gridRes = await query("SELECT id FROM curvas_talles WHERE nombre = 'ÚNICO' AND empresa_id = $1", [empresaId]);
        let gridId = gridRes.rows[0]?.id;
        if (!gridId) {
            const gRes = await query("INSERT INTO curvas_talles (empresa_id, nombre) VALUES ($1, 'ÚNICO') RETURNING id", [empresaId]);
            gridId = gRes.rows[0].id;
        }

        // 3. Ensure Size UNICO
        let sizeRes = await query("SELECT id FROM sizes WHERE code = 'UNICO' AND gridid = $1 AND empresa_id = $2", [gridId, empresaId]);
        let sizeId = sizeRes.rows[0]?.id;
        if (!sizeId) {
            const sRes = await query("INSERT INTO sizes (empresa_id, gridid, code, sortorder) VALUES ($1, $2, 'UNICO', 1) RETURNING id", [empresaId, gridId]);
            sizeId = sRes.rows[0].id;
        }

        // 4. Insert or Update variant
        const barcode = sku || `U-${articleId}`;
        await query(`
            INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price)
            VALUES ($1, $2, $3, $4, $5, 0, 0, 0)
            ON CONFLICT (empresa_id, articleid, colorid, sizeid) 
            DO UPDATE SET barcode = COALESCE(variants.barcode, EXCLUDED.barcode)
            WHERE variants.barcode IS NULL OR variants.barcode = '' OR EXCLUDED.barcode = $5
        `, [empresaId, articleId, colorId, sizeId, barcode]);
    } catch (e) {
        console.error('Error en ensureUnicoVariant:', e);
        // No lanzamos el error para no romper la creación del artículo si solo falló la variante, 
        // aunque lo ideal es que todo funcione.
    }
}


const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

// GET all articles (PAGINATED)
router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { page = 1, limit = 20, q = '' } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const searchQuery = `%${(q as string).trim()}%`;

    try {
        const countResult = await query(
            `SELECT COUNT(*) FROM articles 
             WHERE empresa_id = $1 AND (sku ILIKE $2 OR name ILIKE $2 OR description ILIKE $2)`,
            [empresaId, searchQuery]
        );
        const total = parseInt(countResult.rows[0].count);

        const result = await query(
            `SELECT a.*, 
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
             LIMIT $3 OFFSET $4`,
            [empresaId, searchQuery, Number(limit), offset]
        );

        let articles = result.rows;
        const articleIds = articles.map(a => a.id);
        
        let allRecipes: any[] = [];
        let allItems: any[] = [];
        let allLabor: any[] = [];

        if (articleIds.length > 0) {
            allRecipes = (await query(`
                SELECT r.*, v.articleid 
                FROM recipes r 
                JOIN variants v ON r.variantid = v.id 
                WHERE v.articleid = ANY($1)
            `, [articleIds])).rows;
            const recipeIds = allRecipes.map(r => r.id);
            if (recipeIds.length > 0) {
                allItems = (await query(`
                    SELECT ri.*, i.type as input_type, i.cost as input_cost, i.conversion_cost
                    FROM recipe_items ri
                    LEFT JOIN inputs i ON ri.inputid = i.id
                    WHERE ri.recipeid = ANY($1)
                `, [recipeIds])).rows;
            }
            try {
                allLabor = (await query(`
                    SELECT rl.recipe_id, rl.quantity, lo.cost as labor_unit_cost
                    FROM recipe_labor rl
                    JOIN labor_operations lo ON rl.labor_id = lo.id
                    WHERE rl.recipe_id = ANY($1)
                `, [recipeIds])).rows;
            } catch (e) {}
        }

        const getRecipeCost = (recipeId: number, visited = new Set<number>()): number => {
            if (visited.has(recipeId)) return 0;
            visited.add(recipeId);
            const r = allRecipes.find(rec => rec.id === recipeId);
            if (!r) return 0;
            const items = allItems.filter(item => item.recipeid === recipeId);
            const labor = allLabor.filter(l => l.recipe_id === recipeId);
            let totalCost = 0;
            for (const item of items) {
                if (item.inputid) {
                    const isSE = item.input_type === 'SE';
                    const unitCost = Number(item.input_cost || 0) + (isSE ? Number(item.conversion_cost || 0) : 0);
                    totalCost += Number(item.quantity) * unitCost;
                } else if (item.child_recipeid) {
                    const subCost = getRecipeCost(item.child_recipeid, visited);
                    const subRecipe = allRecipes.find(rec => rec.id === item.child_recipeid);
                    totalCost += (Number(item.quantity) / Number(subRecipe?.qty_produced || 1)) * subCost;
                }
            }
            for (const lab of labor) {
                totalCost += Number(lab.labor_unit_cost || 0) * Number(lab.quantity || 1);
            }
            visited.delete(recipeId);
            return totalCost;
        };

        const recipeCostCache = new Map<number, number>();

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

            return {
                ...a,
                avg_production_cost,
                markup: Number(a.markup || 0),
                last_buy_cost: Number(a.last_buy_cost || 0),
                avg_cpp: Number(a.avg_cpp || 0),
                avg_last_buy_variant: Number(a.avg_last_buy_variant || 0),
                avg_repo_variant: Number(a.avg_repo_variant || 0),
                min_variant_price: Number(a.min_variant_price || 0),
                max_variant_price: Number(a.max_variant_price || 0),
                cost_base: a.cost_base || 'Reposicion'
            };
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
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// SEARCH variants by Barcode or Parent SKU
router.get('/search', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { q, limit, type } = req.query;

    if (!q) {
        return res.status(400).json({ error: 'Query parameter is required' });
    }

    try {
        const searchQuery = `%${(q as string).trim()}%`;
        const limitNum = Number(limit) || 20;

        let params: any[] = [empresaId, searchQuery];
        let typeClause = '';
        let nextIdx = 3;

        if (type) {
            typeClause = ` AND a.type = $${nextIdx}`;
            params.push(type);
            nextIdx++;
        }

        const inputTypeClause = type ? ` AND i.type = $${nextIdx - 1}` : '';
        const limitIdx = nextIdx;

        const result = await query(
            `(SELECT 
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
                              AND so.status IN ${OPEN_SALE_ORDER_STATUSES_SQL}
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
                            'reserved_quantity', (${openOrderCommittedQtySubquery('v.id', '$1', 'w.id')}),
                            'quantity', GREATEST(0,
                                COALESCE(sbw.quantity, 0) - (${openOrderCommittedQtySubquery('v.id', '$1', 'w.id')})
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
              LIMIT $${limitIdx}`,
            [...params, limitNum]
        );
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// EXPORT all articles with variant data for Excel
router.get('/export-all', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query(`
            SELECT 
                a.id as article_id,
                a.sku,
                a.name,
                a.description,
                a.type,
                a.comportamiento,
                a.markup,
                a.last_buy_cost,
                a.cost_base,
                a.landed_cost_coefficient,
                a.is_manual_price,
                a.weight_kg,
                a.volume_m3,
                a.is_ecommerce,
                a.is_internal,
                a.production_cost,
                a.imageurl,
                a.observaciones,
                t_brand.name as brand_name,
                t_family.name as family_name,
                t_subfamily.name as subfamily_name,
                t_provider.name as provider_name,
                v.id as variant_id,
                v.barcode,
                v.minstock,
                v.maxstock,
                COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $1), 0) as stock_quantity,
                v.manual_price,
                v.costo_reposicion,
                v.costo_promedio,
                v.costo_ultima_compra,
                v.stock_reserved,
                c.name as color_name,
                c.code as color_code,
                s.code as size_code
            FROM articles a
            LEFT JOIN taxonomies t_brand ON a.brandid = t_brand.id
            LEFT JOIN taxonomies t_family ON a.familyid = t_family.id
            LEFT JOIN taxonomies t_subfamily ON a.subfamilyid = t_subfamily.id
            LEFT JOIN providers t_provider ON a.providerid = t_provider.id
            JOIN variants v ON v.articleid = a.id
            JOIN colors c ON v.colorid = c.id
            JOIN sizes s ON v.sizeid = s.id
            WHERE a.empresa_id = $1
            ORDER BY a.sku, c.name, s.sortorder
        `, [empresaId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// IMPORT articles from Excel data
router.post('/import', checkPermission('inventory'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { items, config = {} } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Se requiere un array de artículos (items)' });
    }

    const results: any[] = [];
    const errors: any[] = [];

    const cfg = {
        type: config.type || 'PT',
        comportamiento: config.comportamiento || 'Unico',
        brandId: config.brandId || null,
        familyId: config.familyId || null,
        subfamilyId: config.subfamilyId || null,
        providerId: config.providerId || null,
        curvaId: config.curvaId || null,
        paletaId: config.paletaId || null,
        unidadMedidaId: config.unidadMedidaId || null,
        ivaVentasId: config.ivaVentasId || null,
        ivaComprasId: config.ivaComprasId || null,
        temporadaId: config.temporadaId || null,
        materialId: config.materialId || null,
        lineaId: config.lineaId || null,
        grupoId: config.grupoId || null,
        warehouseId: config.warehouseId || null,
        costBase: config.costBase || 'Reposicion',
        landedCost: config.landedCost || 1.0,
        isEcommerce: config.isEcommerce || false,
    };

    // Helper: resolve default warehouse
    const getDefaultWarehouse = async (type: string): Promise<number | null> => {
        if (cfg.warehouseId) return cfg.warehouseId;
        const wh = await query(
            'SELECT id FROM warehouses WHERE empresa_id = $1 AND type = $2 AND is_default = true ORDER BY id LIMIT 1',
            [empresaId, type === 'Servicio' ? 'PT' : type]
        );
        if (wh.rows.length > 0) return wh.rows[0].id;
        const anyWh = await query(
            'SELECT id FROM warehouses WHERE empresa_id = $1 ORDER BY id LIMIT 1',
            [empresaId]
        );
        return anyWh.rows.length > 0 ? anyWh.rows[0].id : null;
    };

    // Helper: ensure color exists in the configured palette
    const ensureColor = async (colorName: string, colorCode: string): Promise<number | null> => {
        if (!colorName || !colorName.trim()) return null;
        const trimmed = colorName.trim();
        const code = (colorCode || colorName).trim().toUpperCase().replace(/\s+/g, '_').substring(0, 10);
        const existing = await query(
            'SELECT id FROM colors WHERE empresa_id = $1 AND (name = $2 OR code = $3) LIMIT 1',
            [empresaId, trimmed, code]
        );
        if (existing.rows.length > 0) return existing.rows[0].id;

        let pid = cfg.paletaId;
        if (!pid) {
            const defPal = await query(
                "SELECT id FROM paletas_colores WHERE empresa_id = $1 ORDER BY id LIMIT 1",
                [empresaId]
            );
            if (defPal.rows.length > 0) {
                pid = defPal.rows[0].id;
            } else {
                const newPal = await query(
                    "INSERT INTO paletas_colores (empresa_id, nombre) VALUES ($1, 'General') RETURNING id",
                    [empresaId]
                );
                pid = newPal.rows[0].id;
            }
        }

        const inserted = await query(
            'INSERT INTO colors (empresa_id, paletaid, code, name) VALUES ($1, $2, $3, $4) RETURNING id',
            [empresaId, pid, code, trimmed]
        );
        return inserted.rows[0].id;
    };

    // Helper: ensure size exists in the configured grid
    const ensureSize = async (sizeCode: string): Promise<number | null> => {
        if (!sizeCode || !sizeCode.trim()) return null;
        const code = sizeCode.trim().toUpperCase();
        const existing = await query(
            'SELECT id FROM sizes WHERE empresa_id = $1 AND code = $2',
            [empresaId, code]
        );
        if (existing.rows.length > 0) return existing.rows[0].id;

        let gid = cfg.curvaId;
        if (!gid) {
            const defGrid = await query(
                "SELECT id FROM curvas_talles WHERE empresa_id = $1 ORDER BY id LIMIT 1",
                [empresaId]
            );
            if (defGrid.rows.length > 0) {
                gid = defGrid.rows[0].id;
            } else {
                const newGrid = await query(
                    "INSERT INTO curvas_talles (empresa_id, nombre) VALUES ($1, 'General') RETURNING id",
                    [empresaId]
                );
                gid = newGrid.rows[0].id;
            }
        }

        const maxOrder = await query(
            'SELECT COALESCE(MAX(sortorder), 0) + 1 as next FROM sizes WHERE gridid = $1 AND empresa_id = $2',
            [gid, empresaId]
        );
        const sortOrder = maxOrder.rows[0]?.next || 1;

        const inserted = await query(
            'INSERT INTO sizes (empresa_id, gridid, code, sortorder) VALUES ($1, $2, $3, $4) RETURNING id',
            [empresaId, gid, code, sortOrder]
        );
        return inserted.rows[0].id;
    };

    // Group items by SKU for Matrical support
    const grouped: Record<string, any[]> = {};
    for (const item of items) {
        const sku = (item.sku || '').toString().trim();
        if (!sku) {
            errors.push({ row: item, error: 'SKU es obligatorio' });
            continue;
        }
        if (!grouped[sku]) grouped[sku] = [];
        grouped[sku].push(item);
    }

    for (const [sku, skuItems] of Object.entries(grouped)) {
        try {
            const first = skuItems[0];
            const name = (first.name || '').toString().trim();
            if (!name) {
                errors.push({ sku, error: 'Nombre es obligatorio' });
                continue;
            }

            const description = (first.description || first.Descripción || '').toString().trim() || null;
            const markup = parseFloat(first.markup) || 0;
            const isManualPrice = first.is_manual_price === true || first.is_manual_price === 'SI' || first.is_manual_price === 'true';
            const weightKg = parseFloat(first.weight_kg) || 0;
            const volumeM3 = parseFloat(first.volume_m3) || 0;

            const hasColorsOrSizes = skuItems.some((i: any) => (i.color_name || i.Color || '').toString().trim() || (i.size_code || i['Talle'] || '').toString().trim());
            const actualComportamiento = (hasColorsOrSizes && cfg.comportamiento === 'Matrical') ? 'Matrical' : 
                                          (cfg.comportamiento === 'Servicio' ? 'Servicio' : 'Unico');

            const isService = actualComportamiento === 'Servicio';
            const isStockable = !isService;
            const defaultWarehouseId = await getDefaultWarehouse(cfg.type);

            const existingArticle = await query(
                'SELECT id FROM articles WHERE empresa_id = $1 AND sku = $2',
                [empresaId, sku]
            );

            let articleId: number;

            if (existingArticle.rows.length > 0) {
                articleId = existingArticle.rows[0].id;
            } else {
                const artResult = await query(
                    `INSERT INTO articles (
                        empresa_id, sku, name, description, brandid, familyid, subfamilyid, providerid,
                        comportamiento, type, markup, is_manual_price, cost_base, landed_cost_coefficient,
                        weight_kg, volume_m3, is_ecommerce, is_internal, isstockable, isservice,
                        default_warehouse_id, last_buy_cost, production_cost, unidadmedidaid,
                        ivaventasid, ivacomprasid, temporadaid, materialid, lineaid, grupoid,
                        sizegridid, paletaid
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32) RETURNING id`,
                    [
                        empresaId, sku, name, description,
                        cfg.brandId, cfg.familyId, cfg.subfamilyId, cfg.providerId,
                        actualComportamiento, cfg.type, markup, isManualPrice, cfg.costBase, cfg.landedCost,
                        weightKg || 0, volumeM3 || 0, cfg.isEcommerce, false, isStockable, isService,
                        defaultWarehouseId, parseFloat(first.last_buy_cost) || 0, parseFloat(first.production_cost) || 0,
                        cfg.unidadMedidaId, cfg.ivaVentasId, cfg.ivaComprasId,
                        cfg.temporadaId, cfg.materialId, cfg.lineaId, cfg.grupoId,
                        cfg.curvaId, cfg.paletaId
                    ]
                );
                articleId = artResult.rows[0].id;
                results.push({ sku, action: 'created', articleId });
            }

            for (const item of skuItems) {
                const colorName = (item.color_name || item.Color || '').toString().trim();
                const sizeCode = (item.size_code || item['Talle'] || '').toString().trim();
                const colorCode = (item.color_code || '').toString().trim().toUpperCase().replace(/\s+/g, '_').substring(0, 10);
                const barcode = (item.barcode || item['Código Barras'] || '').toString().trim() || null;
                const manualPrice = parseFloat(item.manual_price || item['Precio Venta'] || 0);
                const costoReposicion = parseFloat(item.costo_reposicion || 0);

                let colorId: number | null = null;
                let sizeId: number | null = null;

                if (actualComportamiento === 'Unico' || actualComportamiento === 'Servicio') {
                    const unicoColor = await query(
                        "SELECT id FROM colors WHERE empresa_id = $1 AND code = 'UNICO'",
                        [empresaId]
                    );
                    if (unicoColor.rows.length > 0) colorId = unicoColor.rows[0].id;
                    const unicoSize = await query(
                        "SELECT id FROM sizes WHERE empresa_id = $1 AND code = 'UNICO'",
                        [empresaId]
                    );
                    if (unicoSize.rows.length > 0) sizeId = unicoSize.rows[0].id;

                    if (!colorId || !sizeId) {
                        await ensureUnicoVariant(empresaId, articleId, sku);
                        const vRes = await query(
                            'SELECT id, colorid, sizeid FROM variants WHERE articleid = $1 AND empresa_id = $2 LIMIT 1',
                            [articleId, empresaId]
                        );
                        if (vRes.rows.length > 0) {
                            colorId = vRes.rows[0].colorid;
                            sizeId = vRes.rows[0].sizeid;
                        }
                    }
                } else {
                    colorId = await ensureColor(colorName, colorCode);
                    sizeId = await ensureSize(sizeCode);
                }

                if (!colorId || !sizeId) {
                    errors.push({ sku, color: colorName, size: sizeCode, error: 'No se pudo resolver color/talle' });
                    continue;
                }

                await query(
                    `INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price, costo_reposicion)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                     ON CONFLICT (empresa_id, articleid, colorid, sizeid) DO UPDATE SET
                        barcode = COALESCE(EXCLUDED.barcode, variants.barcode),
                        manual_price = COALESCE(NULLIF(EXCLUDED.manual_price, 0), variants.manual_price),
                        costo_reposicion = COALESCE(NULLIF(EXCLUDED.costo_reposicion, 0), variants.costo_reposicion)`,
                    [empresaId, articleId, colorId, sizeId, barcode, 0, 0, manualPrice, costoReposicion]
                );

                results.push({ sku, variant: `${colorName || 'N/A'}/${sizeCode || 'N/A'}`, action: 'variant_created' });
            }
        } catch (err: any) {
            console.error(`Error importing SKU ${sku}:`, err);
            errors.push({ sku, error: err.message || 'Error interno' });
        }
    }

    res.json({
        success: true,
        imported: results.length,
        errors: errors.length,
        details: results,
        errorDetails: errors
    });
});

// GET single article with variants
router.get('/:id', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const articleResult = await query(`
            SELECT a.*, t1.name as brand_name, t2.name as family_name
            FROM articles a
            LEFT JOIN taxonomies t1 ON a.brandid = t1.id
            LEFT JOIN taxonomies t2 ON a.familyid = t2.id
            WHERE a.id = $1 AND a.empresa_id = $2
        `, [id, empresaId]);
        if ((articleResult.rowCount ?? 0) === 0) return res.status(404).json({ error: 'Article not found' });

        const variantsResult = await query(
            `SELECT v.*, c.name as colorname, c.code as colorcode, s.code as sizecode, 
                    CASE WHEN a.is_manual_price THEN v.manual_price ELSE p.price END as price,
                    COALESCE((SELECT SUM(quantity) FROM stock_by_warehouse WHERE variant_id = v.id AND empresa_id = $2), 0) - COALESCE(v.stock_reserved, 0) as stockquantity
             FROM variants v 
             JOIN articles a ON v.articleid = a.id
             JOIN colors c ON v.colorid = c.id 
             JOIN sizes s ON v.sizeid = s.id 
             LEFT JOIN LATERAL (
                 SELECT price FROM prices WHERE variantid = v.id ORDER BY validfrom DESC LIMIT 1
             ) p ON true
             WHERE v.articleid = $1`,
            [id, empresaId]
        );

        res.json({
            ...articleResult.rows[0],
            variants: variantsResult.rows
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// CREATE article
router.post('/', checkPermission('inventory'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const {
        sku, name, description, brandId, familyId, subFamilyId, providerId,
        unidadMedidaId, temporadaId, anio, materialId, lineaId, grupoId,
        categoryId, clasificacionId, tipoId, idCurva, idPaleta,
        comportamiento, restringirDevolucion, ivaVentasId, ivaComprasId,
        impuestoInterno, codigoARBA, noComercializableDesde, imprimeDespacho,
        observaciones, variants, imageUrl, markup, last_buy_cost, weight_kg, volume_m3,
        defaultWarehouseId, type
    } = req.body;

    // Default article type to PT (Producto Terminado)
    const articleType = type || 'PT';

    try {
        // Validation
        if (!name) return res.status(400).json({ error: 'El NOMBRE del artículo es obligatorio.' });
        if (!sku) return res.status(400).json({ error: 'El CÓDIGO (SKU) del artículo es obligatorio.' });
        
        if (comportamiento === 'Matrical') {
            if (!idCurva) return res.status(400).json({ error: 'Para artículos MATRICALES es obligatorio seleccionar una CURVA DE TALLES.' });
            if (!idPaleta) return res.status(400).json({ error: 'Para artículos MATRICALES es obligatorio seleccionar una PALETA DE COLORES.' });
        }

        // Resolve default warehouse — NEVER auto-create one
        let finalDefaultWarehouseId = defaultWarehouseId;
        if (!finalDefaultWarehouseId) {
            const wh = await query(`
                SELECT id FROM warehouses 
                WHERE empresa_id = $1 AND type = $2 AND is_default = true 
                ORDER BY id LIMIT 1
            `, [empresaId, articleType === 'Servicio' ? 'PT' : articleType]);
            finalDefaultWarehouseId = wh.rows[0]?.id || null;
        }

        const articleResult = await query(
            `INSERT INTO articles (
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
            ) RETURNING *`,
            [
                empresaId, sku || null, name || null, description || null, brandId || null, familyId || null, subFamilyId || null, providerId || null,
                unidadMedidaId || null, temporadaId || null, anio || null, materialId || null, lineaId || null, grupoId || null,
                categoryId || null, clasificacionId || null, tipoId || null, idCurva || null, idPaleta || null,
                comportamiento || 'Matrical', restringirDevolucion || false, ivaVentasId || null, ivaComprasId || null,
                impuestoInterno || 0, codigoARBA || null, noComercializableDesde || null, imprimeDespacho || false,
                observaciones || null, true, false, false, imageUrl || null,
                req.body.markup || 0, req.body.last_buy_cost || 0, !!req.body.isInternal, req.body.costBase || 'Reposicion', Number(req.body.landed_multiplier || 1.0), !!req.body.isEcommerce, weight_kg || 0, volume_m3 || 0, !!req.body.is_manual_price, finalDefaultWarehouseId, articleType
            ]
        );
        const articleId = articleResult.rows[0].id;

        if (variants && variants.length > 0) {
            for (const v of variants) {
                let finalBarcode = v.barcode;
                if (!finalBarcode) {
                    const codeRes = await query(`
                        SELECT c.code as color_code, s.code as size_code
                        FROM colors c, sizes s
                        WHERE c.id = $1 AND s.id = $2
                    `, [v.colorId, v.sizeId]);
                    if (codeRes.rows[0]) {
                        finalBarcode = `${sku}-${codeRes.rows[0].color_code}-${codeRes.rows[0].size_code}`;
                    }
                }
                await query(
                    `INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price, costo_reposicion, production_cost)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                    [empresaId, articleId, v.colorId, v.sizeId, finalBarcode, v.minStock || 0, v.maxStock || 0, v.price || 0, v.costo_reposicion || 0, v.production_cost || 0]
                );
            }
        } else if (comportamiento === 'Unico') {
            await ensureUnicoVariant(empresaId, articleId, sku);
        }

        res.json(articleResult.rows[0]);
    } catch (err: any) {
        console.error(err);
        if (err.code === '23505') {
            return res.status(400).json({ error: `Ya existe un artículo con el código (SKU): ${sku}` });
        }
        res.status(500).json({ error: 'Error interno al crear el artículo. Por favor, revise los datos ingresados.' });
    }
});

// UPDATE article
router.put('/:id', checkPermission('inventory'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const id = req.params.id as string;
    const {
        sku, name, description, brandId, familyId, subFamilyId, providerId,
        unidadMedidaId, temporadaId, anio, materialId, lineaId, grupoId,
        categoryId, clasificacionId, tipoId, idCurva, idPaleta,
        comportamiento, restringirDevolucion, ivaVentasId, ivaComprasId,
        impuestoInterno, codigoARBA, noComercializableDesde, imprimeDespacho,
        observaciones, imageUrl, markup, last_buy_cost, isInternal, costBase, isEcommerce, weight_kg, volume_m3, is_manual_price,
        defaultWarehouseId, type
    } = req.body as any;

    const articleType = type || 'PT';

    try {
        const result = await query(
            `UPDATE articles SET 
                sku = $1, name = $2, description = $3, brandid = $4, familyid = $5, subfamilyid = $6, providerid = $7, 
                unidadmedidaid = $8, temporadaid = $9, anio = $10, materialid = $11, lineaid = $12, grupoid = $13, 
                categoryid = $14, clasificacionid = $15, tipoid = $16, sizegridid = $17, paletaid = $18, 
                comportamiento = $19, restringirdevolucion = $20, ivaventasid = $21, ivacomprasid = $22, 
                impuestointerno = $23, codigoarba = $24, nocomercializabledesde = $25, imprimedespacho = $26, 
                observaciones = $27, imageurl = $28, markup = $29, last_buy_cost = $30, is_internal = $31, 
                cost_base = $32, landed_cost_coefficient = $33, is_ecommerce = $34, weight_kg = $35, volume_m3 = $36, is_manual_price = $37,
                default_warehouse_id = $38, type = $39
            WHERE id = $40 AND empresa_id = $41 RETURNING *`,
            [
                sku || null, name || null, description || null, brandId || null, familyId || null, subFamilyId || null, providerId || null,
                unidadMedidaId || null, temporadaId || null, anio || null, materialId || null, lineaId || null, grupoId || null,
                categoryId || null, clasificacionId || null, tipoId || null, idCurva || null, idPaleta || null,
                comportamiento || 'Matrical', restringirDevolucion || false, ivaVentasId || null, ivaComprasId || null,
                impuestoInterno || 0, codigoARBA || null, noComercializableDesde || null, imprimeDespacho || false,
                observaciones || null, imageUrl || null, markup || 0, last_buy_cost || 0, !!isInternal, costBase || 'Reposicion', Number(req.body.landed_multiplier || 1.0), !!isEcommerce, weight_kg || 0, volume_m3 || 0, !!is_manual_price,
                defaultWarehouseId || null, articleType, id, empresaId
            ]
        );
        if ((result.rowCount ?? 0) === 0) return res.status(404).json({ error: 'Artículo no encontrado' });

        // Update variants
        const { variants } = req.body;
        if (variants && Array.isArray(variants)) {
            for (const v of variants) {
                if (!v.colorId || !v.sizeId || v.colorId === 99999 || v.sizeId === 99999) continue;

                let finalBarcode = v.barcode;
                if (!finalBarcode) {
                    const codeRes = await query(`
                        SELECT c.code as color_code, s.code as size_code
                        FROM colors c, sizes s
                        WHERE c.id = $1 AND s.id = $2
                    `, [v.colorId, v.sizeId]);
                    if (codeRes.rows[0]) {
                        finalBarcode = `${sku}-${codeRes.rows[0].color_code}-${codeRes.rows[0].size_code}`;
                    }
                }

                await query(
                    `INSERT INTO variants (empresa_id, articleid, colorid, sizeid, barcode, minstock, maxstock, manual_price, costo_reposicion, production_cost)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                     ON CONFLICT (empresa_id, articleid, colorid, sizeid) DO UPDATE SET 
                        barcode = COALESCE(EXCLUDED.barcode, variants.barcode),
                        manual_price = EXCLUDED.manual_price,
                        costo_reposicion = EXCLUDED.costo_reposicion`,
                    [empresaId, id, v.colorId, v.sizeId, finalBarcode, v.minStock || 0, v.maxStock || 0, v.manual_price || 0, v.costo_reposicion || 0, v.production_cost || 0]
                );
            }
        } else if (comportamiento === 'Unico') {
             await ensureUnicoVariant(empresaId, parseInt(id), sku);
        }

        res.json(result.rows[0]);
    } catch (err: any) {
        console.error(err);
        if (err.code === '23505') {
            return res.status(400).json({ error: `Ya existe un artículo con el código (SKU): ${sku}` });
        }
        res.status(500).json({ error: 'Error interno al actualizar el artículo.' });
    }
});

// DELETE article
router.delete('/:id', checkPermission('inventory'), async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { id } = req.params;
    try {
        const result = await query('DELETE FROM articles WHERE id = $1 AND empresa_id = $2 RETURNING *', [id, empresaId]);
        if ((result.rowCount ?? 0) === 0) return res.status(404).json({ error: 'Article not found' });
        res.json({ message: 'Article deleted successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

export default router;
