-- Retail ERP Database Schema (PostgreSQL) - UNIFICADO Y MULTITENANT
-- Cascada de Eliminación desactivada para evitar reseteos accidentales

-- 0. Tabla de Empresas (Tenants)
CREATE TABLE IF NOT EXISTS empresas (
    id SERIAL PRIMARY KEY,
    uuid UUID DEFAULT gen_random_uuid() UNIQUE,
    name VARCHAR(200) NOT NULL,
    razon_social VARCHAR(255),
    cuit VARCHAR(20),
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(100),
    logo_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 1. Tablas de Definición (Taxonomías y Atributos)

    CREATE TABLE IF NOT EXISTS PriceLists (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        Name VARCHAR(100) NOT NULL,
        Description VARCHAR(255),
        Active BOOLEAN DEFAULT true,
        ValidFrom TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        ValidTo TIMESTAMP NULL,
        IsDefault BOOLEAN DEFAULT false,
        CONSTRAINT UK_PriceList_Empresa UNIQUE (empresa_id, Name)
    );

    CREATE TABLE IF NOT EXISTS Users (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER REFERENCES empresas(id) ON DELETE SET NULL,
        Username VARCHAR(50) NOT NULL UNIQUE,
        PasswordHash TEXT NOT NULL,
        Role VARCHAR(20) DEFAULT 'Sales',
        RealName VARCHAR(100),
        CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS Providers (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        TaxID VARCHAR(20) NOT NULL, -- CUIT/CUIL
        Name VARCHAR(200) NOT NULL,
        LegalName VARCHAR(200),
        IVACondition VARCHAR(50),
        GrossIncome VARCHAR(50),
        Address VARCHAR(255),
        AddressStreet VARCHAR(255),
        AddressNumber VARCHAR(20),
        AddressFloor VARCHAR(20),
        AddressDept VARCHAR(20),
        AddressCity VARCHAR(100),
        AddressPostalCode VARCHAR(20),
        AddressProvince VARCHAR(100),
        AddressCountry VARCHAR(100) DEFAULT 'Argentina',
        Email VARCHAR(100),
        Phone VARCHAR(50),
        Mobile VARCHAR(50),
        Fax VARCHAR(50),
        Website VARCHAR(255),
        Classification VARCHAR(50),
        PaymentCondition VARCHAR(50),
        PriceList VARCHAR(50),
        Logo TEXT,
        AnniversaryDate DATE,
        Observations TEXT,
        AccountBalance DECIMAL(18,2) DEFAULT 0,
        Active BOOLEAN DEFAULT true,
        CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UpdatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT UK_Provider_TaxID_Empresa UNIQUE (empresa_id, TaxID)
    );

    CREATE TABLE IF NOT EXISTS Taxonomies (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        Type VARCHAR(50) NOT NULL, -- 'Brand', 'Family', 'SubFamily', 'IVA', etc.
        Name VARCHAR(100) NOT NULL,
        ParentID INT NULL REFERENCES Taxonomies(ID)
    );

    CREATE TABLE Paletas_Colores (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        Nombre VARCHAR(100) NOT NULL,
        CONSTRAINT UK_Paleta_Empresa UNIQUE (empresa_id, Nombre)
    );

    CREATE TABLE IF NOT EXISTS Colors (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        PaletaID INT NULL REFERENCES Paletas_Colores(ID) ON DELETE CASCADE,
        Code VARCHAR(10) NOT NULL,
        Name VARCHAR(50) NOT NULL,
        HexValue VARCHAR(7) NULL,
        CONSTRAINT UK_Color_Palette_Empresa UNIQUE (empresa_id, PaletaID, Code)
    );

    CREATE TABLE IF NOT EXISTS Curvas_Talles (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        Nombre VARCHAR(50) NOT NULL,
        CONSTRAINT UK_Curva_Empresa UNIQUE (empresa_id, Nombre)
    );

    CREATE TABLE IF NOT EXISTS Sizes (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        GridID INT NOT NULL REFERENCES Curvas_Talles(ID) ON DELETE CASCADE,
        Code VARCHAR(10) NOT NULL,
        SortOrder INT NOT NULL,
        CONSTRAINT UK_Size_Grid_Empresa UNIQUE (empresa_id, GridID, Code)
    );

-- 2. Artículos y Variantes (Lógica Padre-Hijo)

    CREATE TABLE IF NOT EXISTS Articles (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        SKU VARCHAR(50) NOT NULL, -- SKU Padre
        Name VARCHAR(200) NOT NULL,
        Description TEXT,
        BrandID INT NULL REFERENCES Taxonomies(ID),
        FamilyID INT NULL REFERENCES Taxonomies(ID),
        SubFamilyID INT NULL REFERENCES Taxonomies(ID),
        ProviderID INT NULL REFERENCES Providers(ID),
        UnidadMedidaID INT NULL REFERENCES Taxonomies(ID),
        TemporadaID INT NULL REFERENCES Taxonomies(ID),
        Anio INT NULL,
        MaterialID INT NULL REFERENCES Taxonomies(ID),
        LineaID INT NULL REFERENCES Taxonomies(ID),
        GrupoID INT NULL REFERENCES Taxonomies(ID),
        CategoryID INT NULL REFERENCES Taxonomies(ID),
        ClasificacionID INT NULL REFERENCES Taxonomies(ID),
        TipoID INT NULL REFERENCES Taxonomies(ID),
        SizeGridID INT NULL REFERENCES Curvas_Talles(ID),
        PaletaID INT NULL REFERENCES Paletas_Colores(ID),
        Comportamiento VARCHAR(20) DEFAULT 'Matrical' CHECK (Comportamiento IN ('Matrical', 'Unico', 'Servicio')),
        RestringirDevolucion BOOLEAN DEFAULT FALSE,
        IVAVentasID INT NULL REFERENCES Taxonomies(ID),
        IVAComprasID INT NULL REFERENCES Taxonomies(ID),
        ImpuestoInterno DECIMAL(18,2) DEFAULT 0,
        CodigoARBA VARCHAR(100) NULL,
        NoComercializableDesde DATE NULL,
        ImprimeDespacho BOOLEAN DEFAULT FALSE,
        Observaciones TEXT NULL,
        IsStockable BOOLEAN DEFAULT TRUE,
        IsService BOOLEAN DEFAULT FALSE,
        IsCombo BOOLEAN DEFAULT FALSE,
        ImageURL TEXT NULL,
        CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT UK_Article_SKU_Empresa UNIQUE (empresa_id, SKU)
    );

    CREATE TABLE IF NOT EXISTS Variants (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        ArticleID INT NOT NULL REFERENCES Articles(ID) ON DELETE CASCADE,
        ColorID INT NOT NULL REFERENCES Colors(ID),
        SizeID INT NOT NULL REFERENCES Sizes(ID),
        Barcode VARCHAR(50) NULL, -- SKU Hijo / Variante
        Barcode_Proveedor VARCHAR(100) NULL,
        StockQuantity DECIMAL(18,2) DEFAULT 0,
        MinStock DECIMAL(18,2) DEFAULT 0,
        MaxStock DECIMAL(18,2) DEFAULT 0,
        CONSTRAINT UK_Variant_Combination_Empresa UNIQUE (empresa_id, ArticleID, ColorID, SizeID)
    );

    CREATE TABLE IF NOT EXISTS Prices (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        VariantID INT NOT NULL REFERENCES Variants(ID) ON DELETE CASCADE,
        Price DECIMAL(18,2) NOT NULL,
        ValidFrom TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PriceListID INT REFERENCES PriceLists(ID) DEFAULT 1
    );

    CREATE TABLE PriceHistory (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        ArticleID INT NOT NULL REFERENCES Articles(ID),
        DateFrom TIMESTAMP NOT NULL,
        Cost DECIMAL(18,2) NOT NULL,
        TaxRate DECIMAL(5,2) DEFAULT 21.00,
        Margin DECIMAL(5,2) NOT NULL,
        RetailPrice DECIMAL(18,2) NOT NULL,
        Currency VARCHAR(3) DEFAULT 'ARS'
    );

-- 3. Ventas y POS

    CREATE TABLE IF NOT EXISTS Customers (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        TaxID VARCHAR(20) NOT NULL,
        Name VARCHAR(200) NOT NULL,
        Address VARCHAR(255),
        Email VARCHAR(100),
        Phone VARCHAR(50),
        LegalName VARCHAR(200),
        IVACondition VARCHAR(50),
        AccountBalance DECIMAL(18,2) DEFAULT 0,
        City VARCHAR(100),
        State VARCHAR(100),
        ZipCode VARCHAR(20),
        Notes TEXT,
        CONSTRAINT UK_Customer_TaxID_Empresa UNIQUE (empresa_id, TaxID)
    );

    CREATE TABLE IF NOT EXISTS Salespersons (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        Name VARCHAR(100) NOT NULL,
        CommissionRate DECIMAL(5,2) DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS DailyCash (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        OpenedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        ClosedAt TIMESTAMP NULL,
        UserID INT NOT NULL,
        OpeningBalance DECIMAL(18,2) NOT NULL,
        ClosingBalance DECIMAL(18,2) NULL
    );

    CREATE TABLE IF NOT EXISTS Sales (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        DocType VARCHAR(20) NOT NULL,
        DocNumber VARCHAR(50) NOT NULL,
        Date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CustomerID INT NULL REFERENCES Customers(ID),
        SalespersonID INT NULL REFERENCES Salespersons(ID),
        DailyCashID INT NOT NULL REFERENCES DailyCash(ID),
        SubTotal DECIMAL(18,2) NOT NULL,
        Discount DECIMAL(18,2) DEFAULT 0,
        Total DECIMAL(18,2) NOT NULL,
        Status VARCHAR(20) DEFAULT 'Completed',
        afip_cae VARCHAR(50),
        afip_cae_vto DATE,
        afip_ptovta INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS SaleItems (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        SaleID INT NOT NULL REFERENCES Sales(ID),
        VariantID INT NOT NULL REFERENCES Variants(ID),
        Quantity DECIMAL(18,2) NOT NULL,
        UnitPrice DECIMAL(18,2) NOT NULL,
        LineTotal DECIMAL(18,2) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Payments (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        SaleID INT NOT NULL REFERENCES Sales(ID),
        Method VARCHAR(50) NOT NULL,
        Amount DECIMAL(18,2) NOT NULL,
        ReferenceData VARCHAR(100) NULL
    );

-- 4. Otros Módulos Multitenant

    CREATE TABLE IF NOT EXISTS afip_config (
        id SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE UNIQUE,
        cuit VARCHAR(20) NOT NULL,
        cert TEXT NOT NULL,
        key TEXT NOT NULL,
        environment VARCHAR(20) DEFAULT 'development', 
        pto_vta INT DEFAULT 1,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS InboundShipments (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        DocNumber VARCHAR(50) NOT NULL,
        ProviderID INT NOT NULL REFERENCES Providers(ID),
        Date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        Status VARCHAR(20) DEFAULT 'Draft' CHECK (Status IN ('Draft', 'Confirmed', 'Cancelled')),
        Observations TEXT,
        CreatedBy INT REFERENCES Users(ID),
        CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS InboundShipmentItems (
        ID SERIAL PRIMARY KEY,
        empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
        ShipmentID INT NOT NULL REFERENCES InboundShipments(ID) ON DELETE CASCADE,
        VariantID INT NOT NULL REFERENCES Variants(ID),
        Quantity DECIMAL(18,2) NOT NULL,
        CostPrice DECIMAL(18,2) DEFAULT 0
    );

-- 5. Triggers y Funciones (Actualizados para Multitenant)

-- 5.1 Generador de Variantes
CREATE OR REPLACE FUNCTION fn_GenerarVariantes_Matrical()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.Comportamiento = 'Matrical' AND NEW.SizeGridID IS NOT NULL AND NEW.PaletaID IS NOT NULL THEN
        INSERT INTO Variants (empresa_id, ArticleID, ColorID, SizeID, Barcode)
        SELECT 
            NEW.empresa_id,
            NEW.ID,
            C.ID,
            S.ID,
            NEW.SKU || '-' || C.Code || '-' || S.Code 
        FROM Sizes S
        CROSS JOIN Colors C
        WHERE S.GridID = NEW.SizeGridID 
          AND C.PaletaID = NEW.PaletaID
          AND S.empresa_id = NEW.empresa_id
          AND C.empresa_id = NEW.empresa_id
        ON CONFLICT (empresa_id, ArticleID, ColorID, SizeID) DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_CrearVariantes
AFTER INSERT OR UPDATE OF SizeGridID, PaletaID, Comportamiento ON Articles
FOR EACH ROW EXECUTE FUNCTION fn_GenerarVariantes_Matrical();

-- 5.2 Actualización de Stock en Venta
CREATE OR REPLACE FUNCTION fn_UpdateStock_OnSale()
RETURNS TRIGGER AS $$
DECLARE
    v_DocType VARCHAR(20);
    v_Status VARCHAR(20);
BEGIN
    SELECT DocType, Status INTO v_DocType, v_Status FROM Sales WHERE ID = NEW.SaleID;
    IF v_Status = 'Completed' THEN
        IF v_DocType IN ('Invoice', 'Electronic', 'Receipt') THEN
            UPDATE Variants SET StockQuantity = StockQuantity - NEW.Quantity 
            WHERE ID = NEW.VariantID AND empresa_id = NEW.empresa_id;
        ELSIF v_DocType = 'CreditNote' THEN
            UPDATE Variants SET StockQuantity = StockQuantity + NEW.Quantity 
            WHERE ID = NEW.VariantID AND empresa_id = NEW.empresa_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_UpdateStock_OnSale
AFTER INSERT ON SaleItems
FOR EACH ROW EXECUTE FUNCTION fn_UpdateStock_OnSale();

-- 5.3 Actualización de Stock en Remito (InboundShipment)
CREATE OR REPLACE FUNCTION fn_UpdateStock_OnShipment()
RETURNS TRIGGER AS $$
BEGIN
    -- Solo si el remito pasa a CONFIRMADO (antes estaba en BORRADOR o es nuevo y confirmado)
    IF NEW.Status = 'Confirmed' AND (OLD.Status = 'Draft' OR OLD.Status IS NULL) THEN
        UPDATE Variants V
        SET StockQuantity = V.StockQuantity + item.Quantity
        FROM InboundShipmentItems item
        WHERE item.ShipmentID = NEW.ID 
          AND V.ID = item.VariantID 
          AND V.empresa_id = NEW.empresa_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_UpdateStock_OnShipment
AFTER UPDATE OF Status ON InboundShipments
FOR EACH ROW EXECUTE FUNCTION fn_UpdateStock_OnShipment();
