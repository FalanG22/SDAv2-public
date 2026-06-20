const fs = require('fs');
const path = require('path');
const purchasesPath = path.join(__dirname, 'src', 'components', 'Purchases.tsx');
let code = fs.readFileSync(purchasesPath, 'utf8');

// Add import
code = code.replace(
    "import { api, extractRows } from '../services/api';",
    "import { api, extractRows } from '../services/api';\nimport ThermalLabelModal from './ThermalLabelModal';"
);

// Add state
code = code.replace(
    "const [paymentForm, setPaymentForm] = useState({ cajaId: '', amount: '', paymentMethod: 'EFECTIVO', notes: '' });",
    "const [paymentForm, setPaymentForm] = useState({ cajaId: '', amount: '', paymentMethod: 'EFECTIVO', notes: '' });\n    const [showThermalLabels, setShowThermalLabels] = useState<{isOpen: boolean, items: any[]}>({isOpen: false, items: []});"
);

// Trigger in saveRemito
code = code.replace(
    /setSuccessModal\(\{ show: true, title: 'Remito Recibido', message: 'El ingreso fue registrado.*' \}\);/,
    `setSuccessModal({ show: true, title: 'Remito Recibido', message: 'El ingreso fue registrado.' });
     const itemsToPrint = remitoForm.items.map(it => ({
         sku: it.sku || 'N/A',
         name: it.description || 'Producto',
         quantity: Number(it.qty) || 1,
         batchId: 'REM-' + res.data.remitoId,
         targetWarehouse: it.variantId ? 'REVENTA (DEP. 3)' : 'MP (DEP. 1)'
     }));
     setShowThermalLabels({ isOpen: true, items: itemsToPrint });
    `
);

// Add the modal
code = code.replace(
    "{/* Payment Modal */}",
    `<ThermalLabelModal isOpen={showThermalLabels.isOpen} onClose={() => setShowThermalLabels({isOpen: false, items: []})} items={showThermalLabels.items} />\n            {/* Payment Modal */}`
);

fs.writeFileSync(purchasesPath, code);
console.log('Purchases updated with Thermal labels');
