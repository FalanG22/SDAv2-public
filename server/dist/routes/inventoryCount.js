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
const router = (0, express_1.Router)();
// Auto-patch: add counting_mode column for existing deployments
(0, db_1.query)(`ALTER TABLE inventory_plans ADD COLUMN IF NOT EXISTS counting_mode VARCHAR(20) DEFAULT 'simple'`).catch(() => { });
function empresaId(req) {
    var _a;
    return req.empresaId || ((_a = req.user) === null || _a === void 0 ? void 0 : _a.empresa_id);
}
function userId(req) {
    var _a;
    return ((_a = req.user) === null || _a === void 0 ? void 0 : _a.id) || 1;
}
// ── Plans CRUD ──
router.get('/plans', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { status, warehouse_id } = req.query;
        const eid = empresaId(req);
        let sql = `SELECT ip.*, w.name as warehouse_name, u.realname,
      (SELECT COUNT(*) FROM inventory_count_sessions WHERE plan_id = ip.id) as session_count,
      (SELECT COUNT(*) FROM inventory_count_items WHERE plan_id = ip.id) as count_items_total,
      (SELECT COALESCE(SUM(counted_quantity),0) FROM inventory_count_items WHERE plan_id = ip.id) as total_counted
      FROM inventory_plans ip
      LEFT JOIN warehouses w ON w.id = ip.warehouse_id
      LEFT JOIN users u ON u.id = ip.created_by
      WHERE ip.empresa_id = $1`;
        const params = [eid];
        let idx = 2;
        if (status) {
            sql += ` AND ip.status = $${idx++}`;
            params.push(status);
        }
        if (warehouse_id) {
            sql += ` AND ip.warehouse_id = $${idx++}`;
            params.push(warehouse_id);
        }
        sql += ' ORDER BY ip.created_at DESC';
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/plans', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const uid = userId(req);
        const { name, description, plan_type, warehouse_id, blind_counting, double_count_required, tolerance_percent, planned_date, counting_mode, filters } = req.body;
        if (!name || !name.trim())
            return res.status(400).json({ error: 'Nombre del plan requerido' });
        const result = yield (0, db_1.query)(`INSERT INTO inventory_plans (empresa_id, name, description, plan_type, warehouse_id, blind_counting, double_count_required, tolerance_percent, planned_date, created_by, counting_mode)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [eid, name.trim(), description || null, plan_type || 'full', warehouse_id || null, blind_counting !== false, !!double_count_required, tolerance_percent || 5.00, planned_date || null, uid, counting_mode || 'simple']);
        const plan = result.rows[0];
        if (filters && Array.isArray(filters) && filters.length > 0) {
            const values = [];
            const placeholders = filters.map((f, i) => {
                const base = i * 3;
                values.push(plan.id, f.filter_type, f.filter_value);
                return `($${base + 1},$${base + 2},$${base + 3})`;
            }).join(',');
            yield (0, db_1.query)(`INSERT INTO inventory_plan_filters (plan_id, filter_type, filter_value) VALUES ${placeholders}`, values);
        }
        res.status(201).json(plan);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.get('/plans/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const plan = yield (0, db_1.query)(`SELECT ip.*, w.name as warehouse_name, u.realname
       FROM inventory_plans ip LEFT JOIN warehouses w ON w.id = ip.warehouse_id LEFT JOIN users u ON u.id = ip.created_by
       WHERE ip.id = $1 AND ip.empresa_id = $2`, [req.params.id, eid]);
        if (plan.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        const filters = yield (0, db_1.query)(`SELECT * FROM inventory_plan_filters WHERE plan_id = $1`, [req.params.id]);
        const sessions = yield (0, db_1.query)(`SELECT ics.*, u.realname as counted_by_name,
        (SELECT COUNT(*) FROM inventory_count_items WHERE session_id = ics.id) as items_count,
        (SELECT COALESCE(SUM(counted_quantity),0) FROM inventory_count_items WHERE session_id = ics.id) as total_counted
       FROM inventory_count_sessions ics LEFT JOIN users u ON u.id = ics.counted_by WHERE ics.plan_id = $1 ORDER BY ics.started_at`, [req.params.id]);
        res.json(Object.assign(Object.assign({}, plan.rows[0]), { filters: filters.rows, sessions: sessions.rows }));
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/plans/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const { name, description, plan_type, warehouse_id, blind_counting, double_count_required, tolerance_percent, planned_date, status, counting_mode } = req.body;
        const existing = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (existing.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        if (existing.rows[0].status !== 'planned')
            return res.status(400).json({ error: 'Solo se puede editar un plan en estado planned' });
        const result = yield (0, db_1.query)(`UPDATE inventory_plans SET name=COALESCE($1,name), description=COALESCE($2,description), plan_type=COALESCE($3,plan_type),
       warehouse_id=$4, blind_counting=COALESCE($5,blind_counting), double_count_required=COALESCE($6,double_count_required),
       tolerance_percent=COALESCE($7,tolerance_percent), planned_date=COALESCE($8,planned_date),
       status=COALESCE($9,status), counting_mode=COALESCE($12,counting_mode), updated_at=NOW()
       WHERE id=$10 AND empresa_id=$11 RETURNING *`, [name, description, plan_type, warehouse_id !== null && warehouse_id !== void 0 ? warehouse_id : null, blind_counting, double_count_required, tolerance_percent, planned_date || null, status, req.params.id, eid, counting_mode]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.delete('/plans/:id', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const existing = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (existing.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        if (existing.rows[0].status !== 'planned')
            return res.status(400).json({ error: 'Solo se puede eliminar un plan en estado planned' });
        yield (0, db_1.query)(`DELETE FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Plan Status Transitions ──
router.post('/plans/:id/start', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const uid = userId(req);
        const existing = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (existing.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        if (existing.rows[0].status !== 'planned')
            return res.status(400).json({ error: 'El plan ya fue iniciado o completado' });
        const result = yield (0, db_1.query)(`UPDATE inventory_plans SET status='in_progress', created_by=COALESCE(created_by,$1), updated_at=NOW() WHERE id=$2 AND empresa_id=$3 RETURNING *`, [uid, req.params.id, eid]);
        // Auto-create first session
        const session = yield (0, db_1.query)(`INSERT INTO inventory_count_sessions (plan_id, device_id, device_name, counted_by) VALUES ($1,'web','Web',$2) RETURNING *`, [req.params.id, uid]);
        res.json(Object.assign(Object.assign({}, result.rows[0]), { session: session.rows[0] }));
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/plans/:id/complete', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const existing = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (existing.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        if (existing.rows[0].status !== 'in_progress')
            return res.status(400).json({ error: 'El plan debe estar en progreso' });
        // Generate discrepancies
        yield (0, db_1.query)(`
      INSERT INTO inventory_discrepancies (plan_id, variant_id, input_id, location_id, expected_qty, counted_qty, difference)
      SELECT $1, ici.variant_id, ici.input_id, ici.location_id,
        COALESCE(ici.expected_quantity, 0),
        SUM(ici.counted_quantity),
        SUM(ici.counted_quantity) - COALESCE(ici.expected_quantity, 0)
      FROM inventory_count_items ici
      WHERE ici.plan_id = $1
      GROUP BY ici.variant_id, ici.input_id, ici.location_id, ici.expected_quantity
      HAVING SUM(ici.counted_quantity) != COALESCE(ici.expected_quantity, 0)
      ON CONFLICT DO NOTHING
    `, [req.params.id]);
        // Close active sessions
        yield (0, db_1.query)(`UPDATE inventory_count_sessions SET status='completed', completed_at=NOW() WHERE plan_id=$1 AND status='active'`, [req.params.id]);
        // Close paused sessions
        yield (0, db_1.query)(`UPDATE inventory_count_sessions SET status='completed', completed_at=NOW() WHERE plan_id=$1 AND status='paused'`, [req.params.id]);
        const result = yield (0, db_1.query)(`UPDATE inventory_plans SET status='completed', completed_date=NOW(), updated_at=NOW() WHERE id=$1 AND empresa_id=$2 RETURNING *`, [req.params.id, eid]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/plans/:id/cancel', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const existing = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (existing.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        yield (0, db_1.query)(`UPDATE inventory_plans SET status='cancelled', updated_at=NOW() WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        yield (0, db_1.query)(`UPDATE inventory_count_sessions SET status='completed', completed_at=NOW() WHERE plan_id=$1 AND status IN ('active','paused')`, [req.params.id]);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Items Preview (what will be counted) ──
router.get('/plans/:id/items-preview', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const plan = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (plan.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        const p = plan.rows[0];
        const filters = yield (0, db_1.query)(`SELECT * FROM inventory_plan_filters WHERE plan_id=$1`, [req.params.id]);
        let items = [];
        if (p.plan_type === 'full') {
            // All variants with stock in the empresa
            const result = yield (0, db_1.query)(`
        SELECT v.id as variant_id, v.barcode, v.stockquantity, a.name as article_name, a.sku as article_sku,
          c.code as color_code, s.code as size_code, wl.id as location_id, wl.code as location_code,
          sbw.quantity as warehouse_qty
        FROM variants v
        JOIN articles a ON a.id = v.articleid AND a.empresa_id = v.empresa_id
        LEFT JOIN colors c ON c.id = v.colorid
        LEFT JOIN sizes s ON s.id = v.sizeid
        LEFT JOIN stock_by_warehouse sbw ON sbw.variant_id = v.id AND sbw.empresa_id = v.empresa_id
        LEFT JOIN warehouse_locations wl ON wl.warehouse_id = sbw.warehouse_id
        WHERE v.empresa_id = $1 AND v.is_active = true
        ${p.warehouse_id ? 'AND sbw.warehouse_id = $2' : ''}
        ORDER BY a.name, v.barcode
      `, p.warehouse_id ? [eid, p.warehouse_id] : [eid]);
            items = result.rows;
        }
        else if (p.plan_type === 'partial') {
            // Filtered items based on plan_filters
            let conditions = [`v.empresa_id = $1`, `v.is_active = true`];
            const fParams = [eid];
            let idx = 2;
            for (const f of filters.rows) {
                if (f.filter_type === 'article_type') {
                    // assumed Comportamiento on articles
                    conditions.push(`a.comportamiento = $${idx++}`);
                    fParams.push(f.filter_value);
                }
                else if (f.filter_type === 'brand') {
                    conditions.push(`a.brandid = (SELECT id FROM taxonomies WHERE name = $${idx++} AND type='brand' LIMIT 1)`);
                    fParams.push(f.filter_value);
                }
                else if (f.filter_type === 'family') {
                    conditions.push(`a.familyid = (SELECT id FROM taxonomies WHERE name = $${idx++} AND type='family' LIMIT 1)`);
                    fParams.push(f.filter_value);
                }
                else if (f.filter_type === 'location_zone') {
                    conditions.push(`wl.zone = $${idx++}`);
                    fParams.push(f.filter_value);
                }
                else if (f.filter_type === 'warehouse_sector') {
                    conditions.push(`w.type = $${idx++}`);
                    fParams.push(f.filter_value);
                }
            }
            if (p.warehouse_id) {
                conditions.push(`sbw.warehouse_id = $${idx++}`);
                fParams.push(p.warehouse_id);
            }
            const result = yield (0, db_1.query)(`
        SELECT v.id as variant_id, v.barcode, v.stockquantity, a.name as article_name, a.sku as article_sku,
          c.code as color_code, s.code as size_code, wl.id as location_id, wl.code as location_code,
          sbw.quantity as warehouse_qty
        FROM variants v
        JOIN articles a ON a.id = v.articleid AND a.empresa_id = v.empresa_id
        LEFT JOIN colors c ON c.id = v.colorid
        LEFT JOIN sizes s ON s.id = v.sizeid
        LEFT JOIN stock_by_warehouse sbw ON sbw.variant_id = v.id AND sbw.empresa_id = v.empresa_id
        LEFT JOIN warehouse_locations wl ON wl.warehouse_id = sbw.warehouse_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY a.name, v.barcode
      `, fParams);
            items = result.rows;
        }
        else if (p.plan_type === 'rotating') {
            // Same as full but limited by warehouse or zone-based rotation
            const result = yield (0, db_1.query)(`
        SELECT v.id as variant_id, v.barcode, v.stockquantity, a.name as article_name, a.sku as article_sku,
          c.code as color_code, s.code as size_code, wl.id as location_id, wl.code as location_code,
          sbw.quantity as warehouse_qty
        FROM variants v
        JOIN articles a ON a.id = v.articleid AND a.empresa_id = v.empresa_id
        LEFT JOIN colors c ON c.id = v.colorid
        LEFT JOIN sizes s ON s.id = v.sizeid
        LEFT JOIN stock_by_warehouse sbw ON sbw.variant_id = v.id AND sbw.empresa_id = v.empresa_id
        LEFT JOIN warehouse_locations wl ON wl.warehouse_id = sbw.warehouse_id
        WHERE v.empresa_id = $1 AND v.is_active = true
        ${p.warehouse_id ? 'AND sbw.warehouse_id = $2' : ''}
        AND (v.updated_at IS NULL OR v.updated_at < NOW() - INTERVAL '30 days')
        ORDER BY v.updated_at NULLS FIRST, a.name
        LIMIT 500
      `, p.warehouse_id ? [eid, p.warehouse_id] : [eid]);
            items = result.rows;
        }
        res.json({
            total_items: items.length,
            total_locations: new Set(items.map((i) => i.location_id).filter(Boolean)).size,
            items: items.slice(0, 2000) // cap preview
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Sessions ──
router.post('/plans/:id/sessions', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const uid = userId(req);
        const existing = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2 AND status='in_progress'`, [req.params.id, eid]);
        if (existing.rows.length === 0)
            return res.status(400).json({ error: 'Plan no encontrado o no está en progreso' });
        const { device_id, device_name } = req.body;
        const result = yield (0, db_1.query)(`INSERT INTO inventory_count_sessions (plan_id, device_id, device_name, counted_by) VALUES ($1,$2,$3,$4) RETURNING *`, [req.params.id, device_id || 'web', device_name || 'Web', uid]);
        res.status(201).json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.put('/plans/:id/sessions/:sid', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { status } = req.body;
        if (status === 'completed') {
            yield (0, db_1.query)(`UPDATE inventory_count_sessions SET status='completed', completed_at=NOW() WHERE id=$1 AND plan_id=$2`, [req.params.sid, req.params.id]);
        }
        else if (status === 'paused') {
            yield (0, db_1.query)(`UPDATE inventory_count_sessions SET status='paused' WHERE id=$1 AND plan_id=$2`, [req.params.sid, req.params.id]);
        }
        else if (status === 'active') {
            yield (0, db_1.query)(`UPDATE inventory_count_sessions SET status='active' WHERE id=$1 AND plan_id=$2`, [req.params.sid, req.params.id]);
        }
        const result = yield (0, db_1.query)(`SELECT * FROM inventory_count_sessions WHERE id=$1`, [req.params.sid]);
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/plans/:id/sessions/:sid/count', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const eid = empresaId(req);
        const uid = userId(req);
        const session = yield (0, db_1.query)(`SELECT * FROM inventory_count_sessions WHERE id=$1 AND plan_id=$2 AND status='active'`, [req.params.sid, req.params.id]);
        if (session.rows.length === 0)
            return res.status(400).json({ error: 'Sesión no encontrada o no activa' });
        const plan = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (plan.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        const { variant_id, input_id, location_id, counted_quantity, expected_quantity, batch_number, notes } = req.body;
        if (!counted_quantity && counted_quantity !== 0)
            return res.status(400).json({ error: 'Cantidad contada requerida' });
        if (!variant_id && !input_id)
            return res.status(400).json({ error: 'Se requiere variant_id o input_id' });
        // Blind counting: if enabled, do NOT reveal expected_quantity in the response client-side
        // but we store it server-side for discrepancy calculation
        let expQty = expected_quantity;
        if (!expQty && expQty !== 0) {
            // Lookup from stock_by_warehouse or stock_by_location
            if (variant_id) {
                const sq = yield (0, db_1.query)(`SELECT COALESCE(SUM(quantity),0) as qty FROM stock_by_warehouse WHERE empresa_id=$1 AND variant_id=$2 ${location_id ? 'AND warehouse_id=(SELECT warehouse_id FROM warehouse_locations WHERE id=$3)' : ''}`, location_id ? [eid, variant_id, location_id] : [eid, variant_id]);
                expQty = parseFloat((_a = sq.rows[0]) === null || _a === void 0 ? void 0 : _a.qty) || 0;
            }
            else if (input_id) {
                const sq = yield (0, db_1.query)(`SELECT COALESCE(SUM(quantity),0) as qty FROM stock_by_warehouse WHERE empresa_id=$1 AND input_id=$2 ${location_id ? 'AND warehouse_id=(SELECT warehouse_id FROM warehouse_locations WHERE id=$3)' : ''}`, location_id ? [eid, input_id, location_id] : [eid, input_id]);
                expQty = parseFloat((_b = sq.rows[0]) === null || _b === void 0 ? void 0 : _b.qty) || 0;
            }
        }
        const result = yield (0, db_1.query)(`INSERT INTO inventory_count_items (session_id, plan_id, variant_id, input_id, location_id, counted_quantity, expected_quantity, batch_number, notes, counted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`, [req.params.sid, req.params.id, variant_id || null, input_id || null, location_id || null, counted_quantity, expQty || null, batch_number || null, notes || null, uid]);
        // If blind counting, hide expected from response
        const resp = result.rows[0];
        if (plan.rows[0].blind_counting) {
            delete resp.expected_quantity;
        }
        res.status(201).json(resp);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.delete('/plans/:id/sessions/:sid/count/:cid', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, db_1.query)(`DELETE FROM inventory_count_items WHERE id=$1 AND session_id=$2 AND plan_id=$3 RETURNING *`, [req.params.cid, req.params.sid, req.params.id]);
        if (result.rows.length === 0)
            return res.status(404).json({ error: 'Item de conteo no encontrado' });
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/plans/:id/sessions/:sid/finish', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        yield (0, db_1.query)(`UPDATE inventory_count_sessions SET status='completed', completed_at=NOW() WHERE id=$1 AND plan_id=$2`, [req.params.sid, req.params.id]);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Discrepancies ──
router.get('/plans/:id/discrepancies', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { status: dStatus } = req.query;
        let sql = `
      SELECT id.*, a.name as article_name, v.barcode, wl.code as location_code,
        u.realname as reviewed_by_name
      FROM inventory_discrepancies id
      LEFT JOIN variants v ON v.id = id.variant_id
      LEFT JOIN articles a ON a.id = v.articleid
      LEFT JOIN warehouse_locations wl ON wl.id = id.location_id
      LEFT JOIN users u ON u.id = id.reviewed_by
      WHERE id.plan_id = $1`;
        const params = [req.params.id];
        if (dStatus) {
            sql += ` AND id.status = $2`;
            params.push(dStatus);
        }
        sql += ' ORDER BY ABS(id.difference) DESC';
        const result = yield (0, db_1.query)(sql, params);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
router.post('/plans/:id/discrepancies/:did/resolve', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const uid = userId(req);
        const { resolution_notes } = req.body;
        const result = yield (0, db_1.query)(`UPDATE inventory_discrepancies SET status='resolved', reviewed_by=$1, resolved_at=NOW(), resolution_notes=$2 WHERE id=$3 AND plan_id=$4 RETURNING *`, [uid, resolution_notes || null, req.params.did, req.params.id]);
        if (result.rows.length === 0)
            return res.status(404).json({ error: 'Discrepancia no encontrada' });
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Apply Adjustments ──
router.post('/plans/:id/apply-adjustments', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const eid = empresaId(req);
        const uid = userId(req);
        const plan = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2 AND status='completed'`, [req.params.id, eid]);
        if (plan.rows.length === 0)
            return res.status(400).json({ error: 'Plan no encontrado o no completado' });
        const disc = yield (0, db_1.query)(`SELECT * FROM inventory_discrepancies WHERE plan_id=$1 AND status='resolved' AND difference != 0`, [req.params.id]);
        let applied = 0;
        for (const d of disc.rows) {
            // For each discrepancy, apply adjustment via stock adjustment logic
            // We use the inventory_movements pattern
            const itemId = d.variant_id || d.input_id;
            const itemType = d.variant_id ? 'variant' : 'input';
            const diff = d.difference;
            const direction = diff > 0 ? 'IN' : 'OUT';
            const absDiff = Math.abs(diff);
            // Get current stock
            let curQty = 0;
            const cur = yield (0, db_1.query)(`SELECT COALESCE(SUM(quantity),0) as qty FROM stock_by_warehouse WHERE empresa_id=$1 AND ${itemType}_id=$2`, [eid, itemId]);
            curQty = parseFloat((_a = cur.rows[0]) === null || _a === void 0 ? void 0 : _a.qty) || 0;
            const newQty = d.counted_qty;
            // Update stock_by_warehouse
            if (d.location_id) {
                const locWh = yield (0, db_1.query)(`SELECT warehouse_id FROM warehouse_locations WHERE id=$1`, [d.location_id]);
                const whId = (_b = locWh.rows[0]) === null || _b === void 0 ? void 0 : _b.warehouse_id;
                if (whId) {
                    yield (0, db_1.query)(`
            INSERT INTO stock_by_warehouse (empresa_id, warehouse_id, ${itemType}_id, quantity)
            VALUES ($1,$2,$3,$4)
            ON CONFLICT (empresa_id, warehouse_id, variant_id, input_id)
            DO UPDATE SET quantity = GREATEST(0, $4), updated_at = NOW()
          `, [eid, whId, itemId, newQty]);
                }
            }
            // Record movement
            const doc = `INV-${req.params.id}-${d.id}`;
            yield (0, db_1.query)(`INSERT INTO inventory_movements (empresa_id, user_id, type, direction, quantity, ${itemType}_id, document, notes)
         VALUES ($1,$2,'AJUSTE',$3,$4,$5,$6,$7)`, [eid, uid, direction, absDiff, itemId, doc, `Ajuste por conteo de inventario (plan #${req.params.id}). Esperado: ${d.expected_qty}, Contado: ${d.counted_qty}`]);
            // Mark discrepancy as applied
            yield (0, db_1.query)(`UPDATE inventory_discrepancies SET resolution_notes=COALESCE(resolution_notes||' | ','')||'Ajuste aplicado. Doc: '||$1 WHERE id=$2`, [doc, d.id]);
            applied++;
        }
        res.json({ applied, total: disc.rows.length, doc_prefix: `INV-${req.params.id}` });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Sessions list for a plan ──
router.get('/plans/:id/sessions', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield (0, db_1.query)(`SELECT ics.*, u.realname as counted_by_name,
        (SELECT COUNT(*) FROM inventory_count_items WHERE session_id = ics.id) as items_count,
        (SELECT COALESCE(SUM(counted_quantity),0) FROM inventory_count_items WHERE session_id = ics.id) as total_counted
       FROM inventory_count_sessions ics
       LEFT JOIN users u ON u.id = ics.counted_by
       WHERE ics.plan_id = $1 ORDER BY ics.started_at`, [req.params.id]);
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Count items for a session ──
router.get('/plans/:id/sessions/:sid/items', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const eid = empresaId(req);
        const plan = yield (0, db_1.query)(`SELECT blind_counting FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        const blind = (_a = plan.rows[0]) === null || _a === void 0 ? void 0 : _a.blind_counting;
        let sql = `
      SELECT ici.*, a.name as article_name, v.barcode, c.code as color_code, s.code as size_code,
        wl.code as location_code, u.realname as counted_by_name
      FROM inventory_count_items ici
      LEFT JOIN variants v ON v.id = ici.variant_id
      LEFT JOIN articles a ON a.id = v.articleid
      LEFT JOIN colors c ON c.id = v.colorid
      LEFT JOIN sizes s ON s.id = v.sizeid
      LEFT JOIN warehouse_locations wl ON wl.id = ici.location_id
      LEFT JOIN users u ON u.id = ici.counted_by
      WHERE ici.session_id = $1 AND ici.plan_id = $2
      ORDER BY ici.counted_at DESC
    `;
        const result = yield (0, db_1.query)(sql, [req.params.sid, req.params.id]);
        // If blind counting, strip expected_quantity from response
        if (blind) {
            result.rows.forEach((r) => { delete r.expected_quantity; });
        }
        res.json(result.rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Summary stats ──
router.get('/plans/:id/summary', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g;
    try {
        const eid = empresaId(req);
        const plan = yield (0, db_1.query)(`SELECT * FROM inventory_plans WHERE id=$1 AND empresa_id=$2`, [req.params.id, eid]);
        if (plan.rows.length === 0)
            return res.status(404).json({ error: 'Plan no encontrado' });
        const sessions = yield (0, db_1.query)(`SELECT COUNT(*) as total FROM inventory_count_sessions WHERE plan_id=$1`, [req.params.id]);
        const activeSessions = yield (0, db_1.query)(`SELECT COUNT(*) as total FROM inventory_count_sessions WHERE plan_id=$1 AND status='active'`, [req.params.id]);
        const countItems = yield (0, db_1.query)(`SELECT COUNT(*) as total, COALESCE(SUM(counted_quantity),0) as total_qty FROM inventory_count_items WHERE plan_id=$1`, [req.params.id]);
        const discrepancies = yield (0, db_1.query)(`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status='pending') as pending, COALESCE(SUM(difference),0) as total_diff FROM inventory_discrepancies WHERE plan_id=$1`, [req.params.id]);
        // Live session details with operator info
        const liveSessions = (yield (0, db_1.query)(`
      SELECT ics.*, u.realname as counted_by_name,
        (SELECT COUNT(*) FROM inventory_count_items WHERE session_id = ics.id) as items_count,
        (SELECT COALESCE(SUM(counted_quantity),0) FROM inventory_count_items WHERE session_id = ics.id) as total_counted
      FROM inventory_count_sessions ics
      LEFT JOIN users u ON u.id = ics.counted_by
      WHERE ics.plan_id = $1 AND ics.status = 'active'
      ORDER BY ics.started_at
    `, [req.params.id])).rows;
        // All items across all sessions (for detail view)
        const recentItems = (yield (0, db_1.query)(`
      SELECT ici.*, a.name as article_name, v.barcode, c.code as color_code, s.code as size_code,
        wl.code as location_code, u.realname as counted_by_name
      FROM inventory_count_items ici
      LEFT JOIN variants v ON v.id = ici.variant_id
      LEFT JOIN articles a ON a.id = v.articleid
      LEFT JOIN colors c ON c.id = v.colorid
      LEFT JOIN sizes s ON s.id = v.sizeid
      LEFT JOIN warehouse_locations wl ON wl.id = ici.location_id
      LEFT JOIN users u ON u.id = ici.counted_by
      WHERE ici.plan_id = $1
      ORDER BY ici.counted_at DESC
    `, [req.params.id])).rows;
        // Per-SKU aggregation for active sessions
        const skuAgg = (yield (0, db_1.query)(`
      SELECT COALESCE(v.barcode, '#' || ici.variant_id::text) as sku,
        a.name as article_name, COUNT(*) as qty_serials,
        COALESCE(SUM(ici.counted_quantity),0) as qty_total,
        COUNT(DISTINCT ici.location_id) as locations_used
      FROM inventory_count_items ici
      LEFT JOIN variants v ON v.id = ici.variant_id
      LEFT JOIN articles a ON a.id = v.articleid
      WHERE ici.plan_id = $1
      GROUP BY v.barcode, ici.variant_id, a.name
      ORDER BY qty_total DESC
    `, [req.params.id])).rows;
        // Per-location aggregation
        const locAgg = (yield (0, db_1.query)(`
      SELECT wl.id, wl.code, w.name as warehouse_name,
        COUNT(ici.id) as items_count,
        COALESCE(SUM(ici.counted_quantity),0) as qty_total
      FROM inventory_count_items ici
      JOIN warehouse_locations wl ON wl.id = ici.location_id
      JOIN warehouses w ON w.id = wl.warehouse_id
      WHERE ici.plan_id = $1 AND ici.location_id IS NOT NULL
      GROUP BY wl.id, wl.code, w.name
      ORDER BY w.name, wl.code
    `, [req.params.id])).rows;
        // Per-session detail with item count per user
        const allSessions = (yield (0, db_1.query)(`
      SELECT ics.*, u.realname as counted_by_name,
        (SELECT COUNT(*) FROM inventory_count_items WHERE session_id = ics.id) as items_count,
        (SELECT COALESCE(SUM(counted_quantity),0) FROM inventory_count_items WHERE session_id = ics.id) as total_counted
      FROM inventory_count_sessions ics
      LEFT JOIN users u ON u.id = ics.counted_by
      WHERE ics.plan_id = $1
      ORDER BY ics.started_at DESC
    `, [req.params.id])).rows;
        res.json({
            plan: plan.rows[0],
            sessions: { total: parseInt((_a = sessions.rows[0]) === null || _a === void 0 ? void 0 : _a.total) || 0, active: parseInt((_b = activeSessions.rows[0]) === null || _b === void 0 ? void 0 : _b.total) || 0 },
            count_items: parseInt((_c = countItems.rows[0]) === null || _c === void 0 ? void 0 : _c.total) || 0,
            total_counted: parseFloat((_d = countItems.rows[0]) === null || _d === void 0 ? void 0 : _d.total_qty) || 0,
            discrepancies: {
                total: parseInt((_e = discrepancies.rows[0]) === null || _e === void 0 ? void 0 : _e.total) || 0,
                pending: parseInt((_f = discrepancies.rows[0]) === null || _f === void 0 ? void 0 : _f.pending) || 0,
                total_diff: parseFloat((_g = discrepancies.rows[0]) === null || _g === void 0 ? void 0 : _g.total_diff) || 0
            },
            liveSessions,
            recentItems,
            skuAgg,
            locAgg,
            allSessions
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
// ── Location lookup by code ──
router.get('/location-by-code', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const eid = empresaId(req);
        const { code } = req.query;
        if (!code)
            return res.status(400).json({ error: 'Código requerido' });
        const result = yield (0, db_1.query)(`SELECT wl.id, wl.code, wl.name, w.id as warehouse_id, w.name as warehouse_name
       FROM warehouse_locations wl JOIN warehouses w ON w.id = wl.warehouse_id
       WHERE wl.empresa_id = $1 AND wl.code = $2 LIMIT 1`, [eid, code]);
        if (result.rows.length === 0)
            return res.status(404).json({ error: 'Ubicación no encontrada' });
        res.json(result.rows[0]);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
}));
exports.default = router;
