export type WarehouseStockRow = {
    warehouse_id: number;
    warehouse_name: string;
    quantity: number;
    physical_quantity: number;
    reserved_quantity: number;
};

export const parseStockByWarehouse = (product: any): WarehouseStockRow[] => {
    const raw = product?.stock_by_warehouse;
    let list: any[] = [];
    if (Array.isArray(raw)) list = raw;
    else if (typeof raw === 'string') {
        try { list = JSON.parse(raw); } catch { list = []; }
    }
    return list
        .map((w) => ({
            warehouse_id: Number(w.warehouse_id),
            warehouse_name: w.warehouse_name || `Depósito #${w.warehouse_id}`,
            quantity: Number(w.quantity) || 0,
            physical_quantity: Number(w.physical_quantity ?? w.quantity) || 0,
            reserved_quantity: Number(w.reserved_quantity) || 0,
        }))
        .filter((w) => w.warehouse_id);
};

export const resolveWarehouseStock = (
    product: any,
    warehouseId?: number | '' | null
): WarehouseStockRow & { available: number } | null => {
    const whStocks = parseStockByWarehouse(product);
    if (whStocks.length === 0) {
        const globalAvailable = Number(product?.stock) || 0;
        if (globalAvailable <= 0 && !product?.variant_id) return null;
        return {
            warehouse_id: warehouseId ? Number(warehouseId) : 0,
            warehouse_name: warehouseId ? `Depósito #${warehouseId}` : 'Global',
            quantity: globalAvailable,
            physical_quantity: globalAvailable,
            reserved_quantity: 0,
            available: globalAvailable,
        };
    }
    let selected = warehouseId
        ? whStocks.find((w) => w.warehouse_id === Number(warehouseId))
        : undefined;
    if (!selected) selected = whStocks.find((w) => w.quantity > 0) || whStocks[0];
    return {
        ...selected,
        available: selected.quantity,
    };
};

export const formatStockTriple = (physical: number, reserved: number, available: number) =>
    `disp. ${available} (fís. ${physical}, res. ${reserved})`;
