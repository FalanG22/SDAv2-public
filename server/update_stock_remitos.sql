-- Update for Remitos (Inbound Shipments) and Advanced Price Management

-- 1. Modify Prices to include PriceListID
-- If we already have prices, assign them to 'Lista General' (assuming ID=1)
ALTER TABLE Prices ADD COLUMN IF NOT EXISTS PriceListID INT REFERENCES PriceLists(ID) DEFAULT 1;

-- 2. Tables for Remitos (Inbound Shipments)
CREATE TABLE IF NOT EXISTS InboundShipments (
    ID SERIAL PRIMARY KEY,
    DocNumber VARCHAR(50) NOT NULL, -- Numero de Remito
    ProviderID INT NOT NULL REFERENCES Providers(ID),
    Date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    Status VARCHAR(20) DEFAULT 'Draft' CHECK (Status IN ('Draft', 'Confirmed', 'Cancelled')),
    Observations TEXT,
    CreatedBy INT REFERENCES Users(ID),
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS InboundShipmentItems (
    ID SERIAL PRIMARY KEY,
    ShipmentID INT NOT NULL REFERENCES InboundShipments(ID) ON DELETE CASCADE,
    VariantID INT NOT NULL REFERENCES Variants(ID),
    Quantity DECIMAL(18,2) NOT NULL,
    CostPrice DECIMAL(18,2) DEFAULT 0
);

-- 3. Trigger to Update Stock on Shipment Confirmation
CREATE OR REPLACE FUNCTION fn_UpdateStock_OnShipment()
RETURNS TRIGGER AS $$
BEGIN
    -- Only update stock when status changes to 'Confirmed'
    IF NEW.Status = 'Confirmed' AND OLD.Status = 'Draft' THEN
        -- Increase stock for each item in the shipment
        UPDATE Variants V
        SET StockQuantity = V.StockQuantity + item.Quantity
        FROM InboundShipmentItems item
        WHERE item.ShipmentID = NEW.ID AND V.ID = item.VariantID;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_UpdateStock_OnShipment ON InboundShipments;
CREATE TRIGGER trg_UpdateStock_OnShipment
AFTER UPDATE OF Status ON InboundShipments
FOR EACH ROW EXECUTE FUNCTION fn_UpdateStock_OnShipment();
