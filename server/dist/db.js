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
exports.initDB = exports.query = exports.pool = void 0;
const pg_1 = require("pg");
const dotenv_1 = __importDefault(require("dotenv"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config();
exports.pool = new pg_1.Pool({
    user: process.env.DB_USER || 'lsplacona',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'tallecolor',
    password: process.env.DB_PASSWORD || 'b1618Awj',
    port: parseInt(process.env.DB_PORT || '5433'),
});
const query = (text, params) => exports.pool.query(text, params);
exports.query = query;
const initDB = () => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    // Delay initialization to ensure Docker Postgres finishes importing large backups
    console.log('Waiting 10 seconds for potential DB backup restoration...');
    yield new Promise(resolve => setTimeout(resolve, 10000));
    try {
        const schemaPath = path_1.default.join(__dirname, '../../schema.sql');
        // Check if database is already initialized (check if empresas table exists)
        const tableCheck = yield exports.pool.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'empresas' LIMIT 1");
        if (((_a = tableCheck.rowCount) !== null && _a !== void 0 ? _a : 0) === 0 && fs_1.default.existsSync(schemaPath)) {
            const schema = fs_1.default.readFileSync(schemaPath, 'utf8');
            console.log('Initializing Database (First time)...');
            yield exports.pool.query(schema);
            console.log('Database initialized successfully.');
        }
        else {
            console.log('Database already initialized, skipping schema creation.');
        }
        console.log('Running catalogs check...');
        // Execute multi_tenant migration if exists
        const migrationPath = path_1.default.join(__dirname, '../migrations/multi_tenant.sql');
        if (fs_1.default.existsSync(migrationPath)) {
            console.log('Running multi_tenant migration...');
            const migrationStr = fs_1.default.readFileSync(migrationPath, 'utf8');
            yield exports.pool.query(migrationStr);
            console.log('Multi-tenant migration applied.');
        }
        const prodMigrationPath = path_1.default.join(__dirname, '../migrations/production_improvements.sql');
        if (fs_1.default.existsSync(prodMigrationPath)) {
            console.log('Running production improvements migration...');
            const prodMigrationStr = fs_1.default.readFileSync(prodMigrationPath, 'utf8');
            yield exports.pool.query(prodMigrationStr);
            console.log('Production improvements applied.');
        }
        // Auto-patch for Manual Adjustments
        try {
            yield exports.pool.query('CREATE TABLE IF NOT EXISTS inventory_movements (id SERIAL PRIMARY KEY, empresa_id INT, user_id INT, type VARCHAR(50), direction VARCHAR(10), quantity NUMERIC(18,4), variant_id INT, input_id INT, document VARCHAR(100), notes VARCHAR(255), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
            yield exports.pool.query('ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS warehouse_id INTEGER;');
            yield exports.pool.query('ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS location_id INTEGER;');
            console.log('Inventory movements table verified/added.');
        }
        catch (e) {
            console.log('Error verifying inventory movements table:', e.message);
        }
        // Auto-patch for Warehouses
        try {
            yield exports.pool.query('ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS uses_wms BOOLEAN DEFAULT true;');
            console.log('Warehouses uses_wms column verified/added.');
        }
        catch (e) {
            console.log('Error verifying warehouses uses_wms:', e.message);
        }
        // Auto-patch: Create get_warehouse_for_product function
        try {
            yield exports.pool.query(`
                CREATE OR REPLACE FUNCTION get_warehouse_for_product(p_empresa_id INTEGER, p_product_type TEXT)
                RETURNS INTEGER AS $$
                DECLARE
                    v_warehouse_id INTEGER;
                    v_normalized TEXT;
                BEGIN
                    -- Normalize product type to PT/MP/SE codes
                    v_normalized := CASE
                        WHEN p_product_type IN ('PT', 'Producto Terminado', 'REVENTA', 'Ventas', 'Terminado') THEN 'PT'
                        WHEN p_product_type IN ('MP', 'Materia Prima', 'Insumo', 'Insumos', 'MATERIA_PRIMA') THEN 'MP'
                        WHEN p_product_type IN ('SE', 'Semielaborado', 'SEMIELABORADO', 'WIP') THEN 'SE'
                        ELSE p_product_type
                    END;

                    -- Try to find warehouse matching normalized type
                    SELECT id INTO v_warehouse_id
                    FROM warehouses
                    WHERE empresa_id = p_empresa_id 
                      AND (type = v_normalized OR (v_normalized = 'PT' AND type = 'Ventas'))
                      AND is_default = true
                    ORDER BY id LIMIT 1;

                    -- If no default, try any warehouse of matching type
                    IF v_warehouse_id IS NULL THEN
                        SELECT id INTO v_warehouse_id
                        FROM warehouses
                        WHERE empresa_id = p_empresa_id 
                          AND (type = v_normalized OR (v_normalized = 'PT' AND type = 'Ventas'))
                        ORDER BY uses_wms DESC, is_default DESC, id ASC
                        LIMIT 1;
                    END IF;

                    -- Absolute fallback: any warehouse for the empresa
                    IF v_warehouse_id IS NULL THEN
                        SELECT id INTO v_warehouse_id
                        FROM warehouses
                        WHERE empresa_id = p_empresa_id
                        ORDER BY is_default DESC, uses_wms DESC, id ASC
                        LIMIT 1;
                    END IF;

                    RETURN v_warehouse_id;
                END;
                $$ LANGUAGE plpgsql;
            `);
            console.log('Function get_warehouse_for_product created/updated.');
        }
        catch (e) {
            console.log('Error creating get_warehouse_for_product:', e.message);
        }
        // Auto-patch: Create get_warehouse_for_pos function
        try {
            yield exports.pool.query(`
                CREATE OR REPLACE FUNCTION get_warehouse_for_pos(
                    p_empresa_id INT,
                    p_pos_id INT,
                    p_product_type VARCHAR
                ) RETURNS INT AS $$
                DECLARE
                    v_warehouse_id INT;
                BEGIN
                    -- Try to get warehouse from POS configuration
                    SELECT w.id INTO v_warehouse_id
                    FROM warehouses w
                    WHERE w.id = ANY(
                        SELECT unnest(p.allowed_warehouses)
                        FROM pointsofsale p
                        WHERE p.id = p_pos_id AND p.empresa_id = p_empresa_id
                    )
                    AND w.type = p_product_type
                    AND w.empresa_id = p_empresa_id
                    LIMIT 1;
                    
                    -- If POS doesn't have allowed warehouses, get default by type
                    IF v_warehouse_id IS NULL THEN
                        SELECT w.id INTO v_warehouse_id
                        FROM warehouses w
                        WHERE w.empresa_id = p_empresa_id
                            AND w.type = p_product_type
                            AND w.is_default = true
                        LIMIT 1;
                    END IF;
                    
                    -- Fallback: any warehouse of that type
                    IF v_warehouse_id IS NULL THEN
                        SELECT w.id INTO v_warehouse_id
                        FROM warehouses w
                        WHERE w.empresa_id = p_empresa_id
                            AND w.type = p_product_type
                        LIMIT 1;
                    END IF;
                    
                    RETURN v_warehouse_id;
                END;
                $$ LANGUAGE plpgsql;
            `);
            console.log('Function get_warehouse_for_pos created/updated.');
        }
        catch (e) {
            console.log('Error creating get_warehouse_for_pos:', e.message);
        }
        // Auto-patch for Purchases warehouse_id
        try {
            yield exports.pool.query('ALTER TABLE purchases ADD COLUMN IF NOT EXISTS warehouse_id INTEGER;');
            console.log('Purchases warehouse_id column verified/added.');
        }
        catch (e) {
            console.log('Error verifying purchases warehouse_id:', e.message);
        }
        // Auto-patch for Purchases afip_ptovta (point of sale for full invoice number)
        try {
            yield exports.pool.query('ALTER TABLE purchases ADD COLUMN IF NOT EXISTS afip_ptovta INTEGER DEFAULT 1;');
            console.log('Purchases afip_ptovta column verified/added.');
        }
        catch (e) {
            console.log('Error verifying purchases afip_ptovta:', e.message);
        }
        // Auto-patch for ManualRemitoItems warehouse_id
        try {
            yield exports.pool.query('ALTER TABLE manualremitoitems ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id);');
            console.log('ManualRemitoItems warehouse_id column verified/added.');
        }
        catch (e) {
            console.log('Error verifying manualremitoitems warehouse_id:', e.message);
        }
        // Auto-patch for Manual Pricing
        try {
            yield exports.pool.query('ALTER TABLE articles ADD COLUMN IF NOT EXISTS is_manual_price boolean DEFAULT false');
            yield exports.pool.query('ALTER TABLE variants ADD COLUMN IF NOT EXISTS manual_price numeric(15,2) DEFAULT 0');
            console.log('Manual Price columns verified/added.');
        }
        catch (e) {
            console.log('Error verifying manual price columns:', e.message);
        }
        // Auto-patch for Sale Orders payment_method
        try {
            yield exports.pool.query('ALTER TABLE sale_orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50)');
            yield exports.pool.query('ALTER TABLE sale_orders ADD COLUMN IF NOT EXISTS dispatch_warehouse_id INTEGER REFERENCES warehouses(id)');
            console.log('Sale orders payment_method column verified/added.');
        }
        catch (e) {
            console.log('Error verifying sale_orders payment_method:', e.message);
        }
        try {
            yield exports.pool.query('ALTER TABLE sale_order_items ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id)');
            console.log('sale_order_items.warehouse_id column verified/added.');
        }
        catch (e) {
            console.log('Error verifying sale_order_items.warehouse_id:', e.message);
        }
        try {
            yield exports.pool.query('ALTER TABLE stock_reservations ADD COLUMN IF NOT EXISTS warehouse_id INTEGER REFERENCES warehouses(id)');
            console.log('stock_reservations.warehouse_id column verified/added.');
        }
        catch (e) {
            console.log('Error verifying stock_reservations.warehouse_id:', e.message);
        }
        try {
            yield exports.pool.query(`
                UPDATE sale_order_items soi SET warehouse_id = so.dispatch_warehouse_id
                FROM sale_orders so
                WHERE soi.order_id = so.id
                  AND soi.warehouse_id IS NULL
                  AND so.dispatch_warehouse_id IS NOT NULL
            `);
        }
        catch (e) {
            console.log('Error backfilling sale_order_items.warehouse_id:', e.message);
        }
        // Auto-patch DailyCash Strict Mode
        try {
            yield exports.pool.query('ALTER TABLE dailycash ADD COLUMN IF NOT EXISTS real_balance NUMERIC(15,2)');
            yield exports.pool.query('ALTER TABLE dailycash ADD COLUMN IF NOT EXISTS digital_expected NUMERIC(15,2)');
            yield exports.pool.query('ALTER TABLE dailycash ADD COLUMN IF NOT EXISTS digital_real NUMERIC(15,2)');
            yield exports.pool.query('ALTER TABLE dailycash ADD COLUMN IF NOT EXISTS difference NUMERIC(15,2)');
            yield exports.pool.query('ALTER TABLE dailycash ADD COLUMN IF NOT EXISTS justification TEXT');
            console.log('DailyCash strict columns verified/added.');
        }
        catch (e) {
            console.log('Error verifying dailycash strict columns:', e.message);
        }
        // Auto-patch PriceLists for all existing empresas
        yield exports.pool.query(`
            INSERT INTO pricelists (empresa_id, name, description)
            SELECT id, 'Lista General', 'Lista de precios base'
            FROM empresas e
            WHERE NOT EXISTS (SELECT 1 FROM pricelists pl WHERE pl.empresa_id = e.id)
        `);
        // Auto-patch Taxonomies for all existing empresas (IVA required for products)
        yield exports.pool.query(`
            INSERT INTO taxonomies (empresa_id, type, name)
            SELECT e.id, t.type, t.name
            FROM empresas e
            CROSS JOIN (
                VALUES ('IVA', 'Gravado 21.00 %'), ('IVA', 'Gravado 10.50 %'), ('IVA', 'Exento')
            ) AS t(type, name)
            WHERE NOT EXISTS (SELECT 1 FROM taxonomies tx WHERE tx.empresa_id = e.id AND tx.type = 'IVA')
        `);
        // Auto-patch AFIP Config if missing for main empresa
        yield exports.pool.query(`
            INSERT INTO afip_config (empresa_id, cuit, cert, key, environment, pto_vta, is_active)
            SELECT id, '20309741936', 'PENDIENTE', 'PENDIENTE', 'development', 1, false
            FROM empresas
            WHERE id = 1 AND NOT EXISTS (SELECT 1 FROM afip_config WHERE empresa_id = 1)
        `);
        // Auto-patch Salespersons for all existing empresas
        yield exports.pool.query(`
            INSERT INTO salespersons (empresa_id, name, commissionrate)
            SELECT id, 'Vendedor General', 0
            FROM empresas e
            WHERE NOT EXISTS (SELECT 1 FROM salespersons s WHERE s.empresa_id = e.id)
        `);
        // Auto-patch DailyCash for all existing empresas (required for Sales)
        // Note: As an emergency, we create an entry for each company if they have none
        yield exports.pool.query(`
            INSERT INTO dailycash (empresa_id, userid, openingbalance, openedat)
            SELECT id, 1, 0, CURRENT_TIMESTAMP
            FROM empresas e
            WHERE NOT EXISTS (SELECT 1 FROM dailycash dc WHERE dc.empresa_id = e.id)
        `);
        // Auto-patch: Add empresa_id to provider catalog tables (multi-tenant support)
        try {
            yield exports.pool.query('ALTER TABLE ProviderClassifications ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id)');
        }
        catch (e) { /* ignore */ }
        try {
            yield exports.pool.query('ALTER TABLE PaymentConditions ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id)');
        }
        catch (e) { /* ignore */ }
        try {
            yield exports.pool.query('ALTER TABLE PriceLists ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id)');
        }
        catch (e) { /* ignore */ }
        try {
            yield exports.pool.query('ALTER TABLE IVAConditions ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id)');
        }
        catch (e) { /* ignore */ }
        // Auto-patch: Add unique constraint on (empresa_id, Name) for catalog tables
        try {
            yield exports.pool.query('ALTER TABLE ProviderClassifications DROP CONSTRAINT IF EXISTS providerclassifications_empresa_id_name_key, ADD CONSTRAINT providerclassifications_empresa_id_name_key UNIQUE (empresa_id, Name)');
        }
        catch (e) { /* ignore */ }
        try {
            yield exports.pool.query('ALTER TABLE PaymentConditions DROP CONSTRAINT IF EXISTS paymentconditions_empresa_id_name_key, ADD CONSTRAINT paymentconditions_empresa_id_name_key UNIQUE (empresa_id, Name)');
        }
        catch (e) { /* ignore */ }
        try {
            yield exports.pool.query('ALTER TABLE PriceLists DROP CONSTRAINT IF EXISTS pricelists_empresa_id_name_key, ADD CONSTRAINT pricelists_empresa_id_name_key UNIQUE (empresa_id, Name)');
        }
        catch (e) { /* ignore */ }
        try {
            yield exports.pool.query('ALTER TABLE IVAConditions DROP CONSTRAINT IF EXISTS ivaconditions_empresa_id_name_key, ADD CONSTRAINT ivaconditions_empresa_id_name_key UNIQUE (empresa_id, Name)');
        }
        catch (e) { /* ignore */ }
        // Seed provider catalogs for all empresas
        try {
            yield exports.pool.query(`
                INSERT INTO ProviderClassifications (empresa_id, Name, Description)
                SELECT e.id, x.name, x.desc
                FROM empresas e
                CROSS JOIN (VALUES ('Insumos', 'Proveedores de materia prima e insumos'), ('Servicios', 'Proveedores de servicios'), ('Manufactura', 'Proveedores de manufactura'), ('Logística', 'Proveedores de logística y transporte'), ('Tecnología', 'Proveedores de tecnología y software')) AS x(name, desc)
                WHERE NOT EXISTS (SELECT 1 FROM ProviderClassifications pc WHERE pc.empresa_id = e.id)
            `);
            yield exports.pool.query(`
                INSERT INTO PaymentConditions (empresa_id, Name, Days, Description)
                SELECT e.id, x.name, x.days, x.desc
                FROM empresas e
                CROSS JOIN (VALUES ('Contado', 0, 'Pago al contado'), ('30 Días', 30, 'Pago a 30 días'), ('60 Días', 60, 'Pago a 60 días'), ('90 Días', 90, 'Pago a 90 días')) AS x(name, days, desc)
                WHERE NOT EXISTS (SELECT 1 FROM PaymentConditions pc WHERE pc.empresa_id = e.id)
            `);
            yield exports.pool.query(`
                INSERT INTO PriceLists (empresa_id, Name, Description)
                SELECT e.id, x.name, x.desc
                FROM empresas e
                CROSS JOIN (VALUES ('Lista General', 'Lista de precios estándar'), ('Lista Premium', 'Lista de precios premium'), ('Lista Mayorista', 'Lista de precios mayoristas')) AS x(name, desc)
                WHERE NOT EXISTS (SELECT 1 FROM PriceLists pl WHERE pl.empresa_id = e.id)
            `);
            yield exports.pool.query(`
                INSERT INTO IVAConditions (empresa_id, Name, Description)
                SELECT e.id, x.name, x.desc
                FROM empresas e
                CROSS JOIN (VALUES ('Responsable Inscripto', 'Responsable Inscripto ante IVA'), ('Monotributista', 'Monotributista'), ('Exento', 'Exento de IVA'), ('No Responsable', 'No responsable frente al IVA')) AS x(name, desc)
                WHERE NOT EXISTS (SELECT 1 FROM IVAConditions iv WHERE iv.empresa_id = e.id)
            `);
        }
        catch (e) { /* ignore */ }
        // Run Purchases schema migration
        const purchasesPath = path_1.default.join(__dirname, '../../server/purchases_schema.sql');
        if (fs_1.default.existsSync(purchasesPath)) {
            console.log('Running Purchases schema migration...');
            const purchasesSchema = fs_1.default.readFileSync(purchasesPath, 'utf8');
            try {
                yield exports.pool.query(purchasesSchema);
                console.log('Purchases schema applied.');
            }
            catch (err) {
                console.log('Skipped Purchases schema (might already exist):', err.message);
            }
        }
        // Sync articles schema
        const articleCols = [
            ['default_warehouse_id', 'INTEGER REFERENCES warehouses(id)'],
            ['is_active', 'BOOLEAN DEFAULT true'],
            ['is_ecommerce', 'BOOLEAN DEFAULT false'],
            ['is_internal', 'BOOLEAN DEFAULT false'],
            ['landed_cost_coefficient', 'DECIMAL(6,2) DEFAULT 1.0'],
            ['weight_kg', 'DECIMAL(8,3) DEFAULT 0'],
            ['volume_m3', 'DECIMAL(10,4) DEFAULT 0'],
        ];
        for (const [col, type] of articleCols) {
            try {
                yield exports.pool.query(`ALTER TABLE articles ADD COLUMN IF NOT EXISTS ${col} ${type}`);
            }
            catch (e) { }
        }
        // Sync variants schema
        const variantCols = [
            ['empresa_id', 'INTEGER REFERENCES empresas(id)'],
            ['stock_reserved', 'DECIMAL(12,2) DEFAULT 0'],
            ['costo_reposicion', 'DECIMAL(12,2) DEFAULT 0'],
            ['production_cost', 'DECIMAL(12,2) DEFAULT 0'],
            ['manual_price', 'DECIMAL(15,2) DEFAULT 0'],
        ];
        for (const [col, type] of variantCols) {
            try {
                yield exports.pool.query(`ALTER TABLE variants ADD COLUMN IF NOT EXISTS ${col} ${type}`);
            }
            catch (e) { }
        }
        // Sync colors/sizes
        try {
            yield exports.pool.query(`ALTER TABLE colors ADD COLUMN IF NOT EXISTS code VARCHAR(20)`);
        }
        catch (e) { }
        try {
            yield exports.pool.query(`ALTER TABLE sizes ADD COLUMN IF NOT EXISTS sortorder INTEGER DEFAULT 0`);
        }
        catch (e) { }
        // Logistics zones + historial columns
        try {
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS logistics_zones (
                    id SERIAL PRIMARY KEY,
                    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
                    name VARCHAR(100) NOT NULL,
                    color VARCHAR(7) DEFAULT '#3b82f6',
                    polygon_geojson TEXT,
                    vehicle_id INTEGER REFERENCES logistics_vehicles(id) ON DELETE SET NULL,
                    driver_id INTEGER REFERENCES logistics_drivers(id) ON DELETE SET NULL,
                    is_active BOOLEAN DEFAULT true,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            yield exports.pool.query(`ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES logistics_zones(id) ON DELETE SET NULL`);
            yield exports.pool.query(`ALTER TABLE logistics_route_items ADD COLUMN IF NOT EXISTS zone_id INTEGER REFERENCES logistics_zones(id) ON DELETE SET NULL`);
            yield exports.pool.query(`ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS planned_distance_km NUMERIC DEFAULT 0`);
            yield exports.pool.query(`ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS planned_duration_min NUMERIC DEFAULT 0`);
            yield exports.pool.query(`ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS actual_distance_km NUMERIC`);
            yield exports.pool.query(`ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS actual_duration_min NUMERIC`);
            yield exports.pool.query(`ALTER TABLE logistics_routes ADD COLUMN IF NOT EXISTS require_fiscal_docs BOOLEAN DEFAULT false`);
        }
        catch (e) { /* ignore */ }
        // Auto-patch: Add UNIQUE constraint on warehouses(empresa_id, name)
        // and deduplicate existing duplicates safely
        try {
            yield exports.pool.query(`
                DO $$ DECLARE
                    v_constraint_count INTEGER;
                    v_rec RECORD;
                    v_keep_id INTEGER;
                    v_dup_ids INTEGER[];
                BEGIN
                    -- Check if constraint already exists
                    SELECT COUNT(*) INTO v_constraint_count
                    FROM information_schema.table_constraints
                    WHERE table_name = 'warehouses'
                      AND constraint_type = 'UNIQUE'
                      AND constraint_name = 'warehouses_empresa_id_name_key';

                    IF v_constraint_count = 0 THEN
                        -- For each duplicate group, keep the lowest id
                        FOR v_rec IN (
                            SELECT empresa_id, name, array_agg(id ORDER BY id) as ids
                            FROM warehouses
                            GROUP BY empresa_id, name
                            HAVING COUNT(*) > 1
                        ) LOOP
                            v_keep_id := v_rec.ids[1];
                            v_dup_ids := v_rec.ids[2:];

                            -- Update all FK references from duplicate IDs to the kept ID
                            -- stock_by_warehouse (has ON DELETE CASCADE)
                            UPDATE stock_by_warehouse SET warehouse_id = v_keep_id
                            WHERE warehouse_id = ANY(v_dup_ids) AND warehouse_id != v_keep_id;

                            -- warehouse_locations
                            UPDATE warehouse_locations SET warehouse_id = v_keep_id
                            WHERE warehouse_id = ANY(v_dup_ids) AND warehouse_id != v_keep_id;

                            -- articles
                            UPDATE articles SET default_warehouse_id = v_keep_id
                            WHERE default_warehouse_id = ANY(v_dup_ids) AND default_warehouse_id != v_keep_id;

                            -- variants
                            UPDATE variants SET default_warehouse_id = v_keep_id
                            WHERE default_warehouse_id = ANY(v_dup_ids) AND default_warehouse_id != v_keep_id;

                            -- inputs
                            UPDATE inputs SET warehouse_id = v_keep_id
                            WHERE warehouse_id = ANY(v_dup_ids) AND warehouse_id != v_keep_id;

                            -- purchases
                            UPDATE purchases SET warehouse_id = v_keep_id
                            WHERE warehouse_id = ANY(v_dup_ids) AND warehouse_id != v_keep_id;

                            -- purchase_order_items
                            UPDATE purchase_order_items SET warehouse_id = v_keep_id
                            WHERE warehouse_id = ANY(v_dup_ids) AND warehouse_id != v_keep_id;

                            -- manualremitoitems
                            UPDATE manualremitoitems SET warehouse_id = v_keep_id
                            WHERE warehouse_id = ANY(v_dup_ids) AND warehouse_id != v_keep_id;

                            -- production_orders
                            UPDATE production_orders SET warehouse_dest_id = v_keep_id
                            WHERE warehouse_dest_id = ANY(v_dup_ids) AND warehouse_dest_id != v_keep_id;

                            UPDATE production_orders SET warehouse_origin_id = v_keep_id
                            WHERE warehouse_origin_id = ANY(v_dup_ids) AND warehouse_origin_id != v_keep_id;

                            UPDATE production_orders SET warehouse_wip_id = v_keep_id
                            WHERE warehouse_wip_id = ANY(v_dup_ids) AND warehouse_wip_id != v_keep_id;

                            -- sale_orders
                            UPDATE sale_orders SET dispatch_warehouse_id = v_keep_id
                            WHERE dispatch_warehouse_id = ANY(v_dup_ids) AND dispatch_warehouse_id != v_keep_id;

                            -- Delete the duplicate warehouses
                            DELETE FROM warehouses WHERE id = ANY(v_dup_ids);
                        END LOOP;

                        -- Add the unique constraint now that duplicates are gone
                        EXECUTE 'ALTER TABLE warehouses ADD CONSTRAINT warehouses_empresa_id_name_key UNIQUE (empresa_id, name)';
                        RAISE NOTICE 'Added UNIQUE constraint warehouses(empresa_id, name)';
                    END IF;
                END $$;
            `);
            console.log('Warehouses unique constraint verified/added.');
        }
        catch (e) {
            console.log('Error adding warehouses unique constraint:', e.message);
        }
        // Auto-patch Putaway Tasks tables
        try {
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS putaway_tasks (
                    id SERIAL PRIMARY KEY,
                    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
                    warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
                    remito_id INTEGER REFERENCES manualremitos(id),
                    reference VARCHAR(200),
                    status VARCHAR(20) DEFAULT 'pending',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    completed_at TIMESTAMP,
                    assigned_to INTEGER REFERENCES users(id)
                )
            `);
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS putaway_task_steps (
                    id SERIAL PRIMARY KEY,
                    task_id INTEGER NOT NULL REFERENCES putaway_tasks(id) ON DELETE CASCADE,
                    step_order INTEGER NOT NULL,
                    variant_id INTEGER REFERENCES variants(id),
                    input_id INTEGER REFERENCES inputs(id),
                    sku VARCHAR(100),
                    description VARCHAR(255),
                    quantity NUMERIC(15,2) NOT NULL,
                    location_id INTEGER REFERENCES warehouse_locations(id),
                    location_code VARCHAR(50),
                    action VARCHAR(20) DEFAULT 'UPDATE',
                    status VARCHAR(20) DEFAULT 'pending',
                    completed_at TIMESTAMP,
                    x_coord INTEGER,
                    y_coord INTEGER,
                    z_coord INTEGER
                )
            `);
            console.log('Putaway tasks tables verified/created.');
        }
        catch (e) {
            console.log('Error creating putaway tasks tables:', e.message);
        }
        // Auto-patch warehouse capacity_per_level
        try {
            yield exports.pool.query('ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS capacity_per_level INTEGER DEFAULT 100');
            console.log('warehouses.capacity_per_level column verified/added.');
        }
        catch (e) {
            console.log('Error verifying capacity_per_level:', e.message);
        }
        // Auto-patch Serial Traceability tables
        try {
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS serial_items (
                    id SERIAL PRIMARY KEY,
                    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
                    serial_number VARCHAR(100) NOT NULL,
                    variant_id INTEGER REFERENCES variants(id),
                    input_id INTEGER REFERENCES inputs(id),
                    status VARCHAR(30) DEFAULT 'in_stock',
                    warehouse_id INTEGER REFERENCES warehouses(id),
                    location_id INTEGER REFERENCES warehouse_locations(id),
                    sale_id INTEGER REFERENCES sales(id),
                    sale_order_id INTEGER REFERENCES sale_orders(id),
                    purchase_id INTEGER REFERENCES purchases(id),
                    remito_id INTEGER REFERENCES manualremitos(id),
                    production_order_id INTEGER REFERENCES production_orders(id),
                    customer_id INTEGER REFERENCES customers(id),
                    notes TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(empresa_id, serial_number)
                )
            `);
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS serial_movements (
                    id SERIAL PRIMARY KEY,
                    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
                    serial_id INTEGER REFERENCES serial_items(id),
                    serial_number VARCHAR(100) NOT NULL,
                    from_status VARCHAR(30),
                    to_status VARCHAR(30),
                    from_warehouse_id INTEGER REFERENCES warehouses(id),
                    to_warehouse_id INTEGER REFERENCES warehouses(id),
                    from_location_id INTEGER REFERENCES warehouse_locations(id),
                    to_location_id INTEGER REFERENCES warehouse_locations(id),
                    movement_type VARCHAR(50),
                    reference_type VARCHAR(50),
                    reference_id INTEGER,
                    notes TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            console.log('Serial traceability tables verified/created.');
        }
        catch (e) {
            console.log('Error creating serial traceability tables:', e.message);
        }
        // Auto-patch Picking Serial Assignments table
        try {
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS picking_serial_assignments (
                    id SERIAL PRIMARY KEY,
                    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
                    sale_order_item_id INTEGER REFERENCES sale_order_items(id) ON DELETE CASCADE,
                    sale_id INTEGER REFERENCES sales(id),
                    serial_number VARCHAR(100) NOT NULL,
                    variant_id INTEGER REFERENCES variants(id),
                    status VARCHAR(20) DEFAULT 'assigned',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            console.log('picking_serial_assignments table verified/created.');
        }
        catch (e) {
            console.log('Error creating picking_serial_assignments:', e.message);
        }
        // Widen picking_serial_assignments.status for new statuses
        try {
            yield exports.pool.query(`
                ALTER TABLE picking_serial_assignments ALTER COLUMN status TYPE VARCHAR(30)
            `);
            console.log('picking_serial_assignments.status widened to VARCHAR(30).');
        }
        catch (e) {
            console.log('Note: picking_serial_assignments.status widening:', e.message);
        }
        // Auto-patch articles.trazable column — default true (opt-out)
        try {
            yield exports.pool.query(`
                ALTER TABLE articles ADD COLUMN IF NOT EXISTS trazable BOOLEAN DEFAULT true
            `);
            yield exports.pool.query(`UPDATE articles SET trazable = true WHERE trazable IS NULL OR trazable = false`);
        }
        catch (e) {
            console.log('Error adding/updating articles.trazable:', e.message);
        }
        // Auto-patch empresas.serial_tracking column
        try {
            yield exports.pool.query(`
                ALTER TABLE empresas ADD COLUMN IF NOT EXISTS serial_tracking BOOLEAN DEFAULT false
            `);
        }
        catch (e) {
            console.log('Error adding serial_tracking column:', e.message);
        }
        // Auto-patch inputs.trazable column — default true (opt-out)
        try {
            yield exports.pool.query(`
                ALTER TABLE inputs ADD COLUMN IF NOT EXISTS trazable BOOLEAN DEFAULT true
            `);
            yield exports.pool.query(`UPDATE inputs SET trazable = true WHERE trazable IS NULL OR trazable = false`);
        }
        catch (e) {
            console.log('Error adding/updating inputs.trazable:', e.message);
        }
        // Auto-patch label_print_history.input_id column
        try {
            yield exports.pool.query(`
                ALTER TABLE label_print_history ADD COLUMN IF NOT EXISTS input_id INTEGER REFERENCES inputs(id)
            `);
        }
        catch (e) {
            console.log('Error adding label_print_history.input_id column:', e.message);
        }
        // Migrate existing serials from label_print_history to serial_items
        try {
            yield exports.pool.query(`
                INSERT INTO serial_items (empresa_id, serial_number, variant_id, input_id, status, notes, created_at)
                SELECT lph.empresa_id, lph.serial_number, lph.variant_id, lph.input_id, 'in_stock', 
                       'Importado de etiqueta existente (' || lph.source_type || ')', lph.printed_at
                FROM label_print_history lph
                WHERE NOT EXISTS (
                    SELECT 1 FROM serial_items si WHERE si.serial_number = lph.serial_number AND si.empresa_id = lph.empresa_id
                )
            `);
            const migrated = yield exports.pool.query('SELECT COUNT(*) as cnt FROM serial_items WHERE notes LIKE \'Importado de etiqueta%\'');
            console.log('Serial migration: ' + ((_b = migrated.rows[0]) === null || _b === void 0 ? void 0 : _b.cnt) + ' serials imported from label_print_history.');
            // Retroactive fix: resolve null variant_id/input_id from remito items
            const fixedSerials = yield exports.pool.query(`
                UPDATE serial_items si
                SET input_id = mri.input_id,
                    variant_id = COALESCE(si.variant_id, mri.variantid)
                FROM manualremitoitems mri
                WHERE si.remito_id = mri.remitoid
                  AND si.empresa_id = (SELECT empresa_id FROM manualremitos WHERE id = mri.remitoid)
                  AND (
                      (si.input_id IS NULL AND mri.input_id IS NOT NULL)
                      OR
                      (si.variant_id IS NULL AND mri.variantid IS NOT NULL)
                  )
            `);
            console.log('Retroactive serial fix: ' + fixedSerials.rowCount + ' serials updated from remito items.');
            // Retroactive fix: assign locations to serials from completed putaway steps
            try {
                // Step 1: match by remito_id + input_id/variant_id from completed steps
                const locFix1 = yield exports.pool.query(`
                    UPDATE serial_items si
                    SET location_id = sub.location_id,
                        warehouse_id = sub.warehouse_id,
                        updated_at = NOW()
                    FROM (
                        SELECT DISTINCT ON (si2.id)
                            si2.id as serial_id,
                            pts.location_id,
                            pt.warehouse_id
                        FROM serial_items si2
                        JOIN putaway_tasks pt ON pt.remito_id = si2.remito_id
                        JOIN putaway_task_steps pts ON pts.task_id = pt.id
                        WHERE pts.status = 'completed'
                          AND pts.location_id IS NOT NULL
                          AND si2.location_id IS NULL
                          AND si2.empresa_id = pt.empresa_id
                          AND (
                              (pts.input_id IS NOT NULL AND si2.input_id = pts.input_id)
                              OR
                              (pts.variant_id IS NOT NULL AND si2.variant_id = pts.variant_id)
                          )
                    ) sub
                    WHERE si.id = sub.serial_id
                `);
                console.log('Retro fix by remito+item: ' + (locFix1.rowCount || 0) + ' serials');
                // Step 2: fallback by remito_id for orphan input_id/variant_id
                const locFix2 = yield exports.pool.query(`
                    UPDATE serial_items si
                    SET location_id = sub.location_id,
                        warehouse_id = sub.warehouse_id,
                        updated_at = NOW()
                    FROM (
                        SELECT DISTINCT ON (si2.id)
                            si2.id as serial_id,
                            pts.location_id,
                            pt.warehouse_id
                        FROM serial_items si2
                        JOIN putaway_tasks pt ON pt.remito_id = si2.remito_id
                        JOIN putaway_task_steps pts ON pts.task_id = pt.id
                        WHERE pts.status = 'completed'
                          AND pts.location_id IS NOT NULL
                          AND si2.location_id IS NULL
                          AND si2.empresa_id = pt.empresa_id
                          AND si2.input_id IS NULL
                          AND si2.variant_id IS NULL
                    ) sub
                    WHERE si.id = sub.serial_id
                `);
                console.log('Retro fix by remito only: ' + (locFix2.rowCount || 0) + ' serials');
                // Step 3: orphan serials (remitos with NO putaway task) - use stock_by_location
                const locFix3 = yield exports.pool.query(`
                    UPDATE serial_items si
                    SET location_id = sub.location_id,
                        warehouse_id = sub.warehouse_id,
                        updated_at = NOW()
                    FROM (
                        SELECT DISTINCT ON (si2.id)
                            si2.id as serial_id,
                            sbl.location_id,
                            wl.warehouse_id
                        FROM serial_items si2
                        JOIN LATERAL (
                            SELECT sbl2.location_id
                            FROM stock_by_location sbl2
                            WHERE (sbl2.input_id = si2.input_id OR sbl2.variant_id = si2.variant_id)
                              AND sbl2.quantity > 0
                            ORDER BY sbl2.updated_at DESC NULLS LAST
                            LIMIT 1
                        ) sbl ON true
                        JOIN warehouse_locations wl ON sbl.location_id = wl.id
                        WHERE si2.location_id IS NULL
                          AND si2.status = 'in_stock'
                          AND (si2.input_id IS NOT NULL OR si2.variant_id IS NOT NULL)
                    ) sub
                    WHERE si.id = sub.serial_id
                `);
                console.log('Retro fix by stock_by_location: ' + (locFix3.rowCount || 0) + ' serials');
                const totalFixed = (locFix1.rowCount || 0) + (locFix2.rowCount || 0) + (locFix3.rowCount || 0);
                // Step 4: create movements for all newly located serials
                if (totalFixed > 0) {
                    yield exports.pool.query(`
                        INSERT INTO serial_movements (empresa_id, serial_id, serial_number, movement_type, reference_type, reference_id, to_location_id, notes)
                        SELECT si.empresa_id, si.id, si.serial_number, 'receipt', 'putaway_task', COALESCE(pt.id, 0), si.location_id, 'Retroactivo: almacenado en ubicación'
                        FROM serial_items si
                        LEFT JOIN putaway_tasks pt ON pt.remito_id = si.remito_id
                        WHERE si.location_id IS NOT NULL
                          AND NOT EXISTS (
                              SELECT 1 FROM serial_movements sm WHERE sm.serial_id = si.id AND sm.reference_type = 'putaway_task'
                          )
                    `);
                }
                console.log('Retroactive location fix total: ' + totalFixed + ' serials updated.');
            }
            catch (e) {
                console.log('Error in retroactive location fix:', e.message);
            }
        }
        catch (e) {
            console.log('Error migrating existing serials:', e.message);
        }
        // Auto-patch Inventory Count Module tables
        try {
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS inventory_plans (
                    id SERIAL PRIMARY KEY,
                    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
                    name VARCHAR(200) NOT NULL,
                    description TEXT,
                    plan_type VARCHAR(20) NOT NULL DEFAULT 'full'
                        CHECK (plan_type IN ('full','partial','rotating')),
                    status VARCHAR(20) NOT NULL DEFAULT 'planned'
                        CHECK (status IN ('planned','in_progress','completed','cancelled')),
                    warehouse_id INTEGER REFERENCES warehouses(id),
                    blind_counting BOOLEAN DEFAULT true,
                    double_count_required BOOLEAN DEFAULT false,
                    tolerance_percent NUMERIC(5,2) DEFAULT 5.00,
                    counting_mode VARCHAR(20) DEFAULT 'simple'
                        CHECK (counting_mode IN ('simple','by_location')),
                    planned_date DATE,
                    completed_date TIMESTAMP,
                    created_by INTEGER REFERENCES users(id),
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS inventory_plan_filters (
                    id SERIAL PRIMARY KEY,
                    plan_id INTEGER NOT NULL REFERENCES inventory_plans(id) ON DELETE CASCADE,
                    filter_type VARCHAR(30) NOT NULL
                        CHECK (filter_type IN ('article_type','brand','family','location_zone','warehouse_sector')),
                    filter_value VARCHAR(200) NOT NULL
                )
            `);
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS inventory_count_sessions (
                    id SERIAL PRIMARY KEY,
                    plan_id INTEGER NOT NULL REFERENCES inventory_plans(id) ON DELETE CASCADE,
                    device_id VARCHAR(100) DEFAULT 'web',
                    device_name VARCHAR(200),
                    counted_by INTEGER REFERENCES users(id),
                    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    completed_at TIMESTAMP,
                    status VARCHAR(20) NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active','paused','completed'))
                )
            `);
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS inventory_count_items (
                    id SERIAL PRIMARY KEY,
                    session_id INTEGER NOT NULL REFERENCES inventory_count_sessions(id) ON DELETE CASCADE,
                    plan_id INTEGER NOT NULL REFERENCES inventory_plans(id) ON DELETE CASCADE,
                    variant_id INTEGER REFERENCES variants(id),
                    input_id INTEGER REFERENCES inputs(id),
                    location_id INTEGER REFERENCES warehouse_locations(id),
                    counted_quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
                    expected_quantity NUMERIC(12,2),
                    batch_number VARCHAR(50),
                    notes TEXT,
                    counted_by INTEGER REFERENCES users(id),
                    counted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            yield exports.pool.query(`
                CREATE TABLE IF NOT EXISTS inventory_discrepancies (
                    id SERIAL PRIMARY KEY,
                    plan_id INTEGER NOT NULL REFERENCES inventory_plans(id) ON DELETE CASCADE,
                    variant_id INTEGER REFERENCES variants(id),
                    input_id INTEGER REFERENCES inputs(id),
                    location_id INTEGER REFERENCES warehouse_locations(id),
                    expected_qty NUMERIC(12,2) NOT NULL DEFAULT 0,
                    counted_qty NUMERIC(12,2) NOT NULL DEFAULT 0,
                    difference NUMERIC(12,2) NOT NULL DEFAULT 0,
                    status VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','reviewed','resolved')),
                    reviewed_by INTEGER REFERENCES users(id),
                    resolved_at TIMESTAMP,
                    resolution_notes TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            `);
            console.log('Inventory count module tables verified/created.');
        }
        catch (e) {
            console.log('Error creating inventory count tables:', e.message);
        }
        console.log('Migrations completed.');
    }
    catch (err) {
        // If "empresas" does not exist yet, we catch it gracefully and wait for the next restart.
        console.error('Error initializing database (Table might not exist yet):', err.message);
    }
});
exports.initDB = initDB;
exports.default = exports.pool;
