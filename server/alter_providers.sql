-- ALTER TABLE para agregar campos a la tabla Providers existente

-- Dirección
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressStreet VARCHAR(255);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressNumber VARCHAR(20);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressFloor VARCHAR(20);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressDept VARCHAR(20);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressCity VARCHAR(100);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressPostalCode VARCHAR(20);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressProvince VARCHAR(100);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AddressCountry VARCHAR(100) DEFAULT 'Argentina';

-- Contacto adicional
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS Mobile VARCHAR(50);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS Website VARCHAR(255);

-- Lógica de Negocio
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS Classification VARCHAR(50);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS PaymentCondition VARCHAR(50);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS PriceList VARCHAR(50);

-- Datos adicionales
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS Logo VARCHAR(500);
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS AnniversaryDate DATE;
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS Observations TEXT;
ALTER TABLE Providers ADD COLUMN IF NOT EXISTS GrossIncome VARCHAR(50);

-- Tabla de Contactos
CREATE TABLE IF NOT EXISTS ProviderContacts (
    ID SERIAL PRIMARY KEY,
    ProviderID INTEGER NOT NULL REFERENCES Providers(ID) ON DELETE CASCADE,
    Name VARCHAR(255) NOT NULL,
    Phone VARCHAR(50),
    Email VARCHAR(255),
    Notes TEXT,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tablas de catálogos
CREATE TABLE IF NOT EXISTS ProviderClassifications (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS PaymentConditions (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Days INTEGER,
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS PriceLists (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS IVAConditions (
    ID SERIAL PRIMARY KEY,
    Name VARCHAR(100) NOT NULL UNIQUE,
    Description VARCHAR(255),
    Active BOOLEAN DEFAULT true
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_providers_name ON Providers(Name);
CREATE INDEX IF NOT EXISTS idx_providers_classification ON Providers(Classification);
CREATE INDEX IF NOT EXISTS idx_provider_contacts_providerid ON ProviderContacts(ProviderID);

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
