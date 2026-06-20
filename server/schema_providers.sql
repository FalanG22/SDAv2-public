-- AltaProveedores - Esquema de Base de Datos
-- Compatible con PostgreSQL

-- Tabla principal de Proveedores
CREATE TABLE IF NOT EXISTS Providers (
    ID SERIAL PRIMARY KEY,
    TaxID VARCHAR(20) UNIQUE,                    -- CUIT
    Name VARCHAR(255) NOT NULL,                  -- Nombre o Razón Social
    LegalName VARCHAR(255),                       -- Nombre legal (opcional)
    IVACondition VARCHAR(50),                     -- Condición frente al IVA
    GrossIncome VARCHAR(50),                      -- Ingresos Brutos
    
    -- Dirección
    AddressStreet VARCHAR(255),                   -- Calle
    AddressNumber VARCHAR(20),                   -- Número
    AddressFloor VARCHAR(20),                    -- Piso
    AddressDept VARCHAR(20),                      -- Departamento
    AddressCity VARCHAR(100),                     -- Localidad
    AddressPostalCode VARCHAR(20),                -- Código Postal
    AddressProvince VARCHAR(100),                -- Provincia
    AddressCountry VARCHAR(100) DEFAULT 'Argentina', -- País
    
    -- Contacto principal
    Phone VARCHAR(50),                            -- Teléfono Fijo
    Mobile VARCHAR(50),                           -- Móvil
    Fax VARCHAR(50),                             -- Fax
    Email VARCHAR(255),                          -- Email
    Website VARCHAR(255),                         -- URL del Sitio Web
    
    -- Lógica de Negocio
    Classification VARCHAR(50),                  -- Clasificación del proveedor
    PaymentCondition VARCHAR(50),                 -- Condición de Pago
    PriceList VARCHAR(50),                        -- Lista de Precios
    
    -- Datos adicionales
    Logo VARCHAR(500),                            -- URL del logo/imagen
    AnniversaryDate DATE,                        -- Fecha de nacimiento/aniversario
    Observations TEXT,                            -- Observaciones
    
    -- Metadata
    Active BOOLEAN DEFAULT true,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Contactos adicionales del proveedor
CREATE TABLE IF NOT EXISTS ProviderContacts (
    ID SERIAL PRIMARY KEY,
    ProviderID INTEGER NOT NULL REFERENCES Providers(ID) ON DELETE CASCADE,
    Name VARCHAR(255) NOT NULL,                  -- Nombre del contacto
    Phone VARCHAR(50),                            -- Teléfono
    Email VARCHAR(255),                          -- Email
    Notes TEXT,                                   -- Notas
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabma de Clasificaciones (catálogo)
CREATE TABLE IF NOT EXISTS ProviderClassifications (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

-- Tabla de Condiciones de Pago (catálogo)
CREATE TABLE IF NOT EXISTS PaymentConditions (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Days INTEGER,                                -- Días de plazo
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

-- Tabla de Listas de Precios (catálogo)
CREATE TABLE IF NOT EXISTS PriceLists (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

-- Tabla de Condiciones IVA (catálogo)
CREATE TABLE IF NOT EXISTS IVAConditions (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

-- Índices para optimizar búsquedas
CREATE INDEX idx_providers_name ON Providers(Name);
CREATE INDEX idx_providers_taxid ON Providers(TaxID);
CREATE INDEX idx_providers_classification ON Providers(Classification);
CREATE INDEX idx_provider_contacts_providerid ON ProviderContacts(ProviderID);

-- Insertar catálogos iniciales
INSERT INTO ProviderClassifications (Name, Description) VALUES 
    ('Insumos', 'Proveedores de materia prima e insumos'),
    ('Servicios', 'Proveedores de servicios'),
    ('Manufactura', 'Proveedores de manufactura'),
    ('Logística', 'Proveedores de logística y transporte'),
    ('Tecnología', 'Proveedores de tecnología y software')
ON CONFLICT (Name) DO NOTHING;

INSERT INTO PaymentConditions (Name, Days, Description) VALUES 
    ('Contado', 0, 'Pago al momento de la entrega'),
    ('30 Días', 30, 'Pago a 30 días'),
    ('60 Días', 60, 'Pago a 60 días'),
    ('90 Días', 90, 'Pago a 90 días')
ON CONFLICT (Name) DO NOTHING;

INSERT INTO PriceLists (Name, Description) VALUES 
    ('Lista General', 'Lista de precios estándar'),
    ('Lista Premium', 'Lista de precios para clientes premium'),
    ('Lista Mayorista', 'Lista de precios mayoristas')
ON CONFLICT (Name) DO NOTHING;

INSERT INTO IVAConditions (Name, Description) VALUES 
    ('Responsable Inscripto', 'Responsable Inscripto ante IVA'),
    ('Monotributista', 'Monotributista'),
    ('Exento', 'Exento de IVA'),
    ('No Responsable', 'No responsable frente al IVA')
ON CONFLICT (Name) DO NOTHING;
