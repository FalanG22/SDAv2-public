const fs = require('fs');
const filePath = 'c:\\APP\\TALLECOLOR\\client\\src\\components\\StockMovements.tsx';
let content = fs.readFileSync(filePath, 'utf8');

const oldSubmit = `    const submitAdjustment = async () => {
        if (!selectedAdjustItem) return alert('Seleccione un artículo');
        if (realStockInput === '') return alert('Ingrese el stock real');
        if (!adjustReason) return alert('Seleccione un motivo');
        if (!selectedWarehouseId) return alert('Seleccione el depósito donde se realizará el ajuste');

        const currentStock = selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.stock_available : selectedAdjustItem.stockquantity;
        if (Number(realStockInput) === Number(currentStock)) {
            return alert('El stock real ingresado es igual al sistema. No hay ajuste.');
        }

        try {
            await api.post('/inventory/adjust', {
                itemId: selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.variantid : selectedAdjustItem.id,
                itemType: selectedAdjustItem.itemType,
                currentStock: currentStock,
                realStock: Number(realStockInput),
                reason: adjustReason,
                notes: adjustNotes,
                warehouseId: Number(selectedWarehouseId),
                locationId: selectedLocationId ? Number(selectedLocationId) : null
            });
            setIsAdjustModalOpen(false);
            fetchMovements();
            alert('Ajuste de inventario completado exitosamente.');
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al ajustar inventario');
        }
    };`;

const newSubmit = `    const submitAdjustment = async () => {
        if (!selectedAdjustItem) return alert('Seleccione un artículo');
        
        if (isTransferMode) {
            if (!selectedWarehouseId) return alert('Seleccione el depósito de origen');
            if (!selectedTargetWarehouseId) return alert('Seleccione el depósito de destino');
            if (selectedWarehouseId === selectedTargetWarehouseId) return alert('El origen y destino no pueden ser el mismo');
            if (realStockInput === '' || Number(realStockInput) <= 0) return alert('Ingrese una cantidad válida a transferir');
            
            const sourceStock = itemLocations.find(l => l.warehouse_id.toString() === selectedWarehouseId)?.stock_quantity || 0;
            if (Number(realStockInput) > Number(sourceStock)) return alert(\`La cantidad no puede superar el stock en origen (\${sourceStock})\`);

            try {
                await api.post('/inventory/transfer', {
                    itemId: selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.variantid : selectedAdjustItem.id,
                    itemType: selectedAdjustItem.itemType,
                    sourceWarehouseId: Number(selectedWarehouseId),
                    targetWarehouseId: Number(selectedTargetWarehouseId),
                    quantity: Number(realStockInput),
                    notes: adjustNotes
                });
                setIsAdjustModalOpen(false);
                fetchMovements();
                alert('Transferencia completada exitosamente.');
            } catch (e: any) {
                alert(e.response?.data?.error || 'Error al realizar transferencia');
            }
            return;
        }

        if (realStockInput === '') return alert('Ingrese el stock real');
        if (!adjustReason) return alert('Seleccione un motivo');
        if (!selectedWarehouseId) return alert('Seleccione el depósito donde se realizará el ajuste');

        const currentStock = selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.stock_available : selectedAdjustItem.stockquantity;
        
        try {
            await api.post('/inventory/adjust', {
                itemId: selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.variantid : selectedAdjustItem.id,
                itemType: selectedAdjustItem.itemType,
                currentStock: currentStock,
                realStock: Number(realStockInput),
                reason: adjustReason,
                notes: adjustNotes,
                warehouseId: Number(selectedWarehouseId),
                locationId: selectedLocationId ? Number(selectedLocationId) : null
            });
            setIsAdjustModalOpen(false);
            fetchMovements();
            alert('Ajuste de inventario completado exitosamente.');
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al ajustar inventario');
        }
    };`;

content = content.replace(oldSubmit.replace(/\\r\\n/g, '\\n'), newSubmit);
content = content.replace(oldSubmit.replace(/\\n/g, '\\r\\n'), newSubmit);

fs.writeFileSync(filePath, content);
console.log('Successfully replaced submitAdjustment');
