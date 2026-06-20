-- Esquema SQL: Motor de Inventario Matrical Pro

-- 1. Definiciones de Talles (Curvas)
CREATE TABLE Curvas_Talles (
    ID SERIAL PRIMARY KEY,
    Nombre VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE Talles (
    ID SERIAL PRIMARY KEY,
    Curva_ID INT REFERENCES Curvas_Talles(ID) ON DELETE CASCADE,
    Nombre VARCHAR(20) NOT NULL,
    Orden INT DEFAULT 0
);

-- 2. Definiciones de Colores (Paletas)
CREATE TABLE Paletas_Colores (
    ID SERIAL PRIMARY KEY,
    Nombre VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE Colores (
    ID SERIAL PRIMARY KEY,
    Paleta_ID INT REFERENCES Paletas_Colores(ID) ON DELETE CASCADE,
    Nombre VARCHAR(50) NOT NULL,
    Codigo_Hex VARCHAR(7)
);

-- 3. Artículos Genéricos (Padres)
CREATE TABLE Articulos_Genericos (
    SKU_Padre VARCHAR(50) PRIMARY KEY,
    Descripcion TEXT NOT NULL,
    ID_Curva INT REFERENCES Curvas_Talles(ID),
    ID_Paleta INT REFERENCES Paletas_Colores(ID),
    Comportamiento VARCHAR(20) CHECK (Comportamiento IN ('Matrical', 'Unico', 'Servicio')),
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Artículos Variantes (Hijos)
CREATE TABLE Articulos_Variantes (
    SKU_Hijo VARCHAR(100) PRIMARY KEY,
    SKU_Padre VARCHAR(50) REFERENCES Articulos_Genericos(SKU_Padre) ON DELETE CASCADE,
    ID_Talle INT REFERENCES Talles(ID),
    ID_Color INT REFERENCES Colores(ID),
    Stock_Actual DECIMAL(18,2) DEFAULT 0,
    Stock_Minimo DECIMAL(18,2) DEFAULT 0,
    Barcode_Proveedor VARCHAR(100) UNIQUE,
    -- Restricción para evitar duplicados de combinación talle/color para un mismo padre
    CONSTRAINT UK_Variante_Unica UNIQUE (SKU_Padre, ID_Talle, ID_Color)
);

-- 5. Función de Generación Automática (Disparador opcional o ejecutado por Backend)
-- Esta función genera SKU_Hijo basándose en SKU_Padre + Talle + Color
CREATE OR REPLACE FUNCTION fn_GenerarVariantes()
RETURNS TRIGGER AS $$
BEGIN
    -- Solo si el comportamiento es Matrical
    IF NEW.Comportamiento = 'Matrical' THEN
        INSERT INTO Articulos_Variantes (SKU_Hijo, SKU_Padre, ID_Talle, ID_Color)
        SELECT 
            NEW.SKU_Padre || '-' || C.Nombre || '-' || T.Nombre, -- Ejemplo: POLO-ROJO-M
            NEW.SKU_Padre,
            T.ID,
            C.ID
        FROM Talles T
        CROSS JOIN Colores C
        WHERE T.Curva_ID = NEW.ID_Curva 
          AND C.Paleta_ID = NEW.ID_Paleta;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_CrearVariantes
AFTER INSERT ON Articulos_Genericos
FOR EACH ROW EXECUTE FUNCTION fn_GenerarVariantes();
