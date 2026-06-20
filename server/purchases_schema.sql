-- DB Schema for Purchases and IVA Settlements
-- Expert Implementation for TalleColor ERP

-- 1. Purchases Table
CREATE TABLE IF NOT EXISTS Purchases (
    ID SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL,
    ProviderID INTEGER NOT NULL REFERENCES Providers(id),
    DocType VARCHAR(50) NOT NULL, -- 'Factura A', 'Factura B', 'Factura C'
    DocNumber VARCHAR(50) NOT NULL,
    DocDate DATE NOT NULL,
    NetoValue DECIMAL(15,2) DEFAULT 0,
    IVAValue DECIMAL(15,2) DEFAULT 0,
    ImpInterno DECIMAL(15,2) DEFAULT 0,
    PercepcionIVA DECIMAL(15,2) DEFAULT 0,
    PercepcionIIBB DECIMAL(15,2) DEFAULT 0,
    Total DECIMAL(15,2) NOT NULL,
    Notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_empresa FOREIGN KEY (empresa_id) REFERENCES empresas(id),
    CONSTRAINT fk_parent_purchase FOREIGN KEY (parent_purchase_id) REFERENCES Purchases(ID) ON DELETE RESTRICT
);

-- 2. PurchaseItems Table (Optional but recommended for stock control/audit)
CREATE TABLE IF NOT EXISTS PurchaseItems (
    ID SERIAL PRIMARY KEY,
    PurchaseID INTEGER NOT NULL REFERENCES Purchases(ID) ON DELETE CASCADE,
    empresa_id INTEGER NOT NULL,
    Description TEXT NOT NULL,
    Quantity DECIMAL(15,2) NOT NULL,
    UnitPrice DECIMAL(15,2) NOT NULL, -- Net Price
    IVARate DECIMAL(5,2) NOT NULL,    -- 21, 10.5, etc
    IVAAmount DECIMAL(15,2) NOT NULL,
    LineTotal DECIMAL(15,2) NOT NULL,
    
    CONSTRAINT fk_empresa_items FOREIGN KEY (empresa_id) REFERENCES empresas(id)
);

-- 3. IVASettlements (To store history of monthly positions)
CREATE TABLE IF NOT EXISTS IVASettlements (
    ID SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL,
    Year INTEGER NOT NULL,
    Month INTEGER NOT NULL,
    TotalDebito DECIMAL(15,2) NOT NULL,  -- Sum of Sales IVA
    TotalCredito DECIMAL(15,2) NOT NULL, -- Sum of Purchase IVA
    SaldoAnterior DECIMAL(15,2) DEFAULT 0,
    SaldoResultado DECIMAL(15,2) NOT NULL, -- Positive (To pay), Negative (Saldo a favor)
    IsClosed BOOLEAN DEFAULT FALSE,
    closed_at TIMESTAMP,
    
    UNIQUE(empresa_id, Year, Month),
    CONSTRAINT fk_empresa_settle FOREIGN KEY (empresa_id) REFERENCES empresas(id)
);


-- 4. Company Settings for configuration
CREATE TABLE IF NOT EXISTS company_settings (
    id SERIAL PRIMARY KEY,
    empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    clave TEXT NOT NULL,
    valor TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(empresa_id, clave)
);

-- ADDED FOR NC/ND SUPPORT:
ALTER TABLE Purchases ADD COLUMN IF NOT EXISTS tipo_documento_id INTEGER;
ALTER TABLE Purchases ADD COLUMN IF NOT EXISTS parent_purchase_id INTEGER REFERENCES Purchases(ID) ON DELETE RESTRICT;
ALTER TABLE Purchases ADD COLUMN IF NOT EXISTS is_rectificativa BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_purchases_date ON Purchases(DocDate);
CREATE INDEX IF NOT EXISTS idx_purchases_empresa ON Purchases(empresa_id);
CREATE INDEX IF NOT EXISTS idx_purchases_provider_date ON Purchases(ProviderID, DocDate);
