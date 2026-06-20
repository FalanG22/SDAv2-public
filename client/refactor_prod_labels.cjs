const fs = require('fs');
const path = require('path');
const prodPath = path.join(__dirname, 'src', 'components', 'Production.tsx');
let code = fs.readFileSync(prodPath, 'utf8');

// Add import
code = code.replace(
    "import LabelsModal from './Labels';",
    "import LabelsModal from './Labels';\nimport ThermalLabelModal from './ThermalLabelModal';"
);

// Add state
code = code.replace(
    "const [showLabelsModal, setShowLabelsModal] = useState(false);",
    "const [showLabelsModal, setShowLabelsModal] = useState(false);\n    const [showThermalLabels, setShowThermalLabels] = useState<{isOpen: boolean, items: any[]}>({isOpen: false, items: []});"
);

// In complete OP
code = code.replace(
    /setSuccessModalData\(\{\s*title: '¡Producción Finalizada!',\s*message: 'La orden se ha completado. El stock físico ha sido actualizado y los materiales reservados han sido consumidos.',\s*orderId: completeOrderId\s*\}\);/,
    `
        setSuccessModalData({
            title: '¡Producción Finalizada!',
            message: 'La orden se ha completado. El stock físico ha sido actualizado y los materiales reservados han sido consumidos.',
            orderId: completeOrderId
        });
        
        // Populate Thermal Labels
        const itemsToPrint = res.data.items?.map((it: any) => ({
            sku: it.sku || it.barcode || 'N/A',
            name: it.product_name || it.description || 'Producto',
            quantity: it.qty_produced || it.qty_requested || 1,
            batchId: 'OP-' + completeOrderId,
            targetWarehouse: it.variantid ? 'PT/VENTAS (DEP. 3)' : 'WIP/SE (DEP. 2)'
        })) || [];
        
        if (itemsToPrint.length > 0) {
            setShowThermalLabels({ isOpen: true, items: itemsToPrint });
        }
    `
);

// Add the modal to the render
code = code.replace(
    "{/* Modal de completado */}",
    `<ThermalLabelModal isOpen={showThermalLabels.isOpen} onClose={() => setShowThermalLabels({isOpen: false, items: []})} items={showThermalLabels.items} />\n            {/* Modal de completado */}`
);

fs.writeFileSync(prodPath, code);
console.log('Production updated with Thermal labels');
