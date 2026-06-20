-- =====================================================
-- MULTI-TENANT SCHEMA PARA TALLECOLOR
-- =====================================================

-- 1. TABLA DE EMPRESAS
CREATE TABLE IF NOT EXISTS empresas (
    id SERIAL PRIMARY KEY,
    uuid UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    razon_social VARCHAR(255),
    cuit VARCHAR(20) UNIQUE,
    address VARCHAR(255),
    phone VARCHAR(50),
    email VARCHAR(255),
    logo_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. AGREGAR empresa_id A USUARIOS EXISTENTES
ALTER TABLE users ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'USER_EMPRESA';

-- 3. ACTUALIZAR ROLES EXISTENTES (SUPERADMIN)
UPDATE users SET role = 'SUPERADMIN', empresa_id = 1 WHERE username = 'admin';

-- 4. AGREGAR empresa_id A TABLAS EXISTENTES
ALTER TABLE sales ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE articles ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE variants ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE providers ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE afip_config ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE prices ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);

-- 5. TABLA DE CAJAS POR EMPRESA
CREATE TABLE IF NOT EXISTS cajas (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
    nombre VARCHAR(100) NOT NULL,
    tipo VARCHAR(50) DEFAULT 'EFECTIVO', -- EFECTIVO, BANCO, TARJETA
    saldo_actual DECIMAL(12,2) DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(empresa_id, nombre)
);

-- 6. TABLA DE CENTROS DE COSTO
CREATE TABLE IF NOT EXISTS centros_costo (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
    nombre VARCHAR(100) NOT NULL,
    tipo VARCHAR(50) NOT NULL, -- GASTO, INGRESO, TRANSFERENCIA
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(empresa_id, nombre)
);

-- 7. TABLA DE MOVIMIENTOS INTEGRAL
CREATE TABLE IF NOT EXISTS movimientos (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
    tipo VARCHAR(50) NOT NULL, -- VENTA, GASTO, TRANSFERENCIA, AJUSTE
    categoria_id INTEGER REFERENCES centros_costo(id),
    caja_id INTEGER REFERENCES cajas(id),
    caja_destino_id INTEGER REFERENCES cajas(id), -- para transferencias
    
    -- Datos del movimiento
    monto DECIMAL(12,2) NOT NULL,
    concepto TEXT,
    metodo_pago VARCHAR(50) DEFAULT 'EFECTIVO', -- EFECTIVO, TRANSFERENCIA, TARJETA, CHEQUE
    referencia VARCHAR(255), -- Nro de comprobante, nro de operación
    
    -- Datos fiscales (para ventas/gastos)
    afip_cae VARCHAR(50),
    afip_cae_vto DATE,
    afip_ptovta INTEGER,
    afip_cbte_tipo INTEGER, -- 1=Factura A, 6=Factura B, 11=Factura C
    doc_tipo INTEGER, -- 80=CUIT, 96=DNI
    doc_nro VARCHAR(20),
    
    -- Estado
    estado VARCHAR(50) DEFAULT 'PENDIENTE', -- PENDIENTE, CONFIRMADO, ANULADO
    
    -- Relaciones
    sale_id INTEGER REFERENCES sales(id),
    provider_id INTEGER REFERENCES providers(id),
    
    -- Metadata
    user_id INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 8. CREAR ÍNDICES PARA MEJOR RENDIMIENTO
CREATE INDEX IF NOT EXISTS idx_movimientos_empresa ON movimientos(empresa_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_fecha ON movimientos(created_at);
CREATE INDEX IF NOT EXISTS idx_movimientos_tipo ON movimientos(tipo);
CREATE INDEX IF NOT EXISTS idx_movimientos_estado ON movimientos(estado);
CREATE INDEX IF NOT EXISTS idx_sales_empresa ON sales(empresa_id);
CREATE INDEX IF NOT EXISTS idx_customers_empresa ON customers(empresa_id);
CREATE INDEX IF NOT EXISTS idx_articles_empresa ON articles(empresa_id);
CREATE INDEX IF NOT EXISTS idx_afip_config_empresa ON afip_config(empresa_id);
CREATE INDEX IF NOT EXISTS idx_cajas_empresa ON cajas(empresa_id);

-- 9. INSERTAR EMPRESA DEFAULT (si no existe)
INSERT INTO empresas (name, razon_social, cuit, is_active) 
SELECT 'TalleColor', 'TalleColor S.R.L.', '20309741936', true
WHERE NOT EXISTS (SELECT 1 FROM empresas WHERE cuit = '20309741936');

-- 10. ACTUALIZAR REGISTROS EXISTENTES CON empresa_id = 1
UPDATE users SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE sales SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE customers SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE articles SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE variants SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE providers SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE afip_config SET empresa_id = 1 WHERE empresa_id IS NULL;

-- 11. INSERTAR CAJA DEFAULT
INSERT INTO cajas (empresa_id, nombre, tipo, saldo_actual)
SELECT 1, 'Caja Principal', 'EFECTIVO', 0
WHERE NOT EXISTS (SELECT 1 FROM cajas WHERE empresa_id = 1 AND nombre = 'Caja Principal');

-- 12. INSERTAR CENTROS DE COSTO DEFAULT
INSERT INTO centros_costo (empresa_id, nombre, tipo) 
SELECT 1, nombre, tipo FROM (
    VALUES 
    ('Ventas', 'INGRESO'),
    ('Gastos Operativos', 'GASTO'),
    ('Gastos Administrativos', 'GASTO'),
    ('Impuestos', 'GASTO'),
    ('Transferencia', 'TRANSFERENCIA')
) AS t(nombre, tipo)
WHERE NOT EXISTS (SELECT 1 FROM centros_costo WHERE empresa_id = 1);

-- 13. AGREGAR empresa_id A PALETAS Y COLORES
ALTER TABLE Paletas_Colores ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE Colors ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);

-- 14. AGREGAR empresa_id A CURVAS Y SIZES
ALTER TABLE Curvas_Talles ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE Sizes ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);

-- 15. ACTUALIZAR REGISTROS EXISTENTES CON empresa_id = 1
UPDATE Paletas_Colores SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Colors SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Curvas_Talles SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE Sizes SET empresa_id = 1 WHERE empresa_id IS NULL;

-- 16. CREAR ÍNDICES
CREATE INDEX IF NOT EXISTS idx_paletas_empresa ON Paletas_Colores(empresa_id);
CREATE INDEX IF NOT EXISTS idx_colors_empresa ON Colors(empresa_id);
CREATE INDEX IF NOT EXISTS idx_curvas_empresa ON Curvas_Talles(empresa_id);
CREATE INDEX IF NOT EXISTS idx_sizes_empresa ON Sizes(empresa_id);

-- 17. AGREGAR empresa_id A OTRAS TABLAS (solo si existen)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'brands') THEN
        ALTER TABLE brands ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'families') THEN
        ALTER TABLE families ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'subfamilies') THEN
        ALTER TABLE subfamilies ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'lineas') THEN
        ALTER TABLE lineas ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'grupos') THEN
        ALTER TABLE grupos ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'categories') THEN
        ALTER TABLE categories ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'taxonomies') THEN
        ALTER TABLE taxonomies ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
    END IF;
END $$;

-- 18. ACTUALIZAR REGISTROS EXISTENTES (solo si existen las columnas)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'brands' AND column_name = 'empresa_id') THEN
        UPDATE brands SET empresa_id = 1 WHERE empresa_id IS NULL;
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'families' AND column_name = 'empresa_id') THEN
        UPDATE families SET empresa_id = 1 WHERE empresa_id IS NULL;
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'subfamilies' AND column_name = 'empresa_id') THEN
        UPDATE subfamilies SET empresa_id = 1 WHERE empresa_id IS NULL;
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'taxonomies' AND column_name = 'empresa_id') THEN
        UPDATE taxonomies SET empresa_id = 1 WHERE empresa_id IS NULL;
    END IF;
END $$;

-- 19. CREAR ÍNDICES ADICIONALES (solo si existen las tablas)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'brands') THEN
        CREATE INDEX IF NOT EXISTS idx_brands_empresa ON brands(empresa_id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'families') THEN
        CREATE INDEX IF NOT EXISTS idx_families_empresa ON families(empresa_id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'subfamilies') THEN
        CREATE INDEX IF NOT EXISTS idx_subfamilies_empresa ON subfamilies(empresa_id);
    END IF;
END $$;

DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'taxonomies') THEN
        CREATE INDEX IF NOT EXISTS idx_taxonomies_empresa ON taxonomies(empresa_id);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_variants_empresa ON variants(empresa_id);
CREATE INDEX IF NOT EXISTS idx_prices_empresa ON prices(empresa_id);

-- 20. AGREGAR empresa_id A TABLAS FALTANTES
ALTER TABLE sizegrids ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE providerclassifications ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE providercontacts ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE salespersons ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE paymentconditions ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE ivaconditions ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE dailycash ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE saleitems ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE inboundshipments ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE inboundshipmentitems ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE pricelists ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);
ALTER TABLE pricehistory ADD COLUMN IF NOT EXISTS empresa_id INTEGER REFERENCES empresas(id);

-- 21. ACTUALIZAR REGISTROS EXISTENTES A empresa_id = 1
UPDATE sizegrids SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE providerclassifications SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE providercontacts SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE salespersons SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE paymentconditions SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE ivaconditions SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE dailycash SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE saleitems SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE payments SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE inboundshipments SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE inboundshipmentitems SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE pricelists SET empresa_id = 1 WHERE empresa_id IS NULL;
UPDATE pricehistory SET empresa_id = 1 WHERE empresa_id IS NULL;

-- 22. CREAR ÍNDICES PARA TABLAS FALTANTES
CREATE INDEX IF NOT EXISTS idx_sizegrids_empresa ON sizegrids(empresa_id);
CREATE INDEX IF NOT EXISTS idx_providerclassifications_empresa ON providerclassifications(empresa_id);
CREATE INDEX IF NOT EXISTS idx_salespersons_empresa ON salespersons(empresa_id);
CREATE INDEX IF NOT EXISTS idx_paymentconditions_empresa ON paymentconditions(empresa_id);
CREATE INDEX IF NOT EXISTS idx_ivaconditions_empresa ON ivaconditions(empresa_id);
CREATE INDEX IF NOT EXISTS idx_dailycash_empresa ON dailycash(empresa_id);
CREATE INDEX IF NOT EXISTS idx_saleitems_empresa ON saleitems(empresa_id);
CREATE INDEX IF NOT EXISTS idx_payments_empresa ON payments(empresa_id);
CREATE INDEX IF NOT EXISTS idx_inboundshipments_empresa ON inboundshipments(empresa_id);
CREATE INDEX IF NOT EXISTS idx_pricelists_empresa ON pricelists(empresa_id);

-- 23. ACTUALIZAR CONSTRAINT DE ROLES DE USUARIO
-- Primero eliminar constraint y actualizar el rol
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE users SET role = 'SUPERADMIN', empresa_id = 1 WHERE username = 'admin';
-- Luego crear el nuevo constraint
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (
    role IN ('Admin', 'Manager', 'Sales', 'SUPERADMIN', 'USER_EMPRESA')
);

-- 24. PERMITIR NULL EN TAXID DE CUSTOMERS
ALTER TABLE customers ALTER COLUMN taxid DROP NOT NULL;

-- 25. AMPLIAR INFORMACIÓN DE CLIENTES
ALTER TABLE customers ADD COLUMN IF NOT EXISTS city VARCHAR(100);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS state VARCHAR(100);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS zip_code VARCHAR(20);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS notes TEXT;

-- 26. AMPLIAR CAPACIDAD DE LOGO DE PROVEEDORES
ALTER TABLE providers ALTER COLUMN logo TYPE TEXT;

-- 27. AMPLIAR LISTAS DE PRECIOS CON VIGENCIA
ALTER TABLE pricelists ADD COLUMN IF NOT EXISTS ValidFrom TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE pricelists ADD COLUMN IF NOT EXISTS ValidTo TIMESTAMP NULL;
ALTER TABLE pricelists ADD COLUMN IF NOT EXISTS IsDefault BOOLEAN DEFAULT false;
