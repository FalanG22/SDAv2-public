SELECT pr.id, pr.name, pr.taxid,
    COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' THEN cc.monto ELSE 0 END), 0) as total_deuda,
    COALESCE(SUM(CASE WHEN cc.tipo = 'ABONO' THEN cc.monto ELSE 0 END), 0) as total_pagado,
    COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' THEN cc.monto ELSE 0 END) - SUM(CASE WHEN cc.tipo = 'ABONO' THEN cc.monto ELSE 0 END), 0) as saldo,
    GREATEST(0, COALESCE(SUM(CASE WHEN cc.tipo = 'ABONO' AND cc.purchase_id IS NULL THEN cc.monto ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' AND cc.purchase_id IS NULL THEN cc.monto ELSE 0 END), 0)) as saldo_a_favor,
    GREATEST(0, COALESCE(SUM(CASE WHEN cc.tipo = 'CARGO' AND cc.purchase_id IS NOT NULL THEN cc.monto ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN cc.tipo = 'ABONO' AND cc.purchase_id IS NOT NULL THEN cc.monto ELSE 0 END), 0)) as deuda_real
FROM providers pr
LEFT JOIN cuentas_corrientes cc ON pr.id = cc.entidad_id AND cc.entidad_tipo = 'PROVEEDOR' AND cc.empresa_id = 1
WHERE pr.empresa_id = 1
GROUP BY pr.id, pr.name, pr.taxid
ORDER BY saldo DESC, pr.name ASC
