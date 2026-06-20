"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openOrderCommittedQtySubqueryExcluding = exports.openOrderCommittedQtySubquery = exports.openOrderItemMatchesWarehouseSql = exports.OPEN_SALE_ORDER_STATUSES_SQL = void 0;
/** Estados de pedido que comprometen stock hasta facturar/cancelar */
exports.OPEN_SALE_ORDER_STATUSES_SQL = `('pending', 'confirmed', 'picked', 'shipped')`;
/**
 * Relaciona ítems de pedidos abiertos con un depósito (w.id).
 * Incluye ítems sin warehouse_id cuando el variant solo tiene stock en ese depósito.
 */
const openOrderItemMatchesWarehouseSql = (variantIdExpr, empresaIdParam, warehouseIdExpr) => `
(
  COALESCE(soi.warehouse_id, so.dispatch_warehouse_id) = ${warehouseIdExpr}
  OR (
    COALESCE(soi.warehouse_id, so.dispatch_warehouse_id) IS NULL
    AND EXISTS (
      SELECT 1 FROM stock_by_warehouse sbw_only
      WHERE sbw_only.variant_id = ${variantIdExpr}
        AND sbw_only.empresa_id = ${empresaIdParam}
        AND sbw_only.warehouse_id = ${warehouseIdExpr}
        AND COALESCE(sbw_only.quantity, 0) > 0
    )
    AND NOT EXISTS (
      SELECT 1 FROM stock_by_warehouse sbw_other
      WHERE sbw_other.variant_id = ${variantIdExpr}
        AND sbw_other.empresa_id = ${empresaIdParam}
        AND sbw_other.warehouse_id <> ${warehouseIdExpr}
        AND COALESCE(sbw_other.quantity, 0) > 0
    )
  )
)`;
exports.openOrderItemMatchesWarehouseSql = openOrderItemMatchesWarehouseSql;
const openOrderCommittedQtySubquery = (variantIdExpr, empresaIdParam, warehouseIdExpr) => `
SELECT COALESCE(SUM(soi.quantity), 0)
FROM sale_order_items soi
INNER JOIN sale_orders so ON so.id = soi.order_id AND so.empresa_id = ${empresaIdParam}
WHERE soi.variant_id = ${variantIdExpr}
  AND so.status IN ${exports.OPEN_SALE_ORDER_STATUSES_SQL}
  AND ${(0, exports.openOrderItemMatchesWarehouseSql)(variantIdExpr, empresaIdParam, warehouseIdExpr)}
`;
exports.openOrderCommittedQtySubquery = openOrderCommittedQtySubquery;
/** Igual que openOrderCommittedQtySubquery pero excluye un pedido (útil al editar reservas) */
const openOrderCommittedQtySubqueryExcluding = (variantIdExpr, empresaIdParam, warehouseIdExpr, excludeOrderIdParam) => `
SELECT COALESCE(SUM(soi.quantity), 0)
FROM sale_order_items soi
INNER JOIN sale_orders so ON so.id = soi.order_id AND so.empresa_id = ${empresaIdParam}
WHERE soi.variant_id = ${variantIdExpr}
  AND so.id <> ${excludeOrderIdParam}
  AND so.status IN ${exports.OPEN_SALE_ORDER_STATUSES_SQL}
  AND ${(0, exports.openOrderItemMatchesWarehouseSql)(variantIdExpr, empresaIdParam, warehouseIdExpr)}
`;
exports.openOrderCommittedQtySubqueryExcluding = openOrderCommittedQtySubqueryExcluding;
