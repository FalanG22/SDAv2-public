const fs = require('fs');
const path = require('path');
const prodPath = path.join(__dirname, 'src', 'components', 'Production.tsx');
let code = fs.readFileSync(prodPath, 'utf8');

// The approval handler
code = code.replace(
    "const viewOrderComposition = async (order: ProductionOrder) => {",
    `
    const approveOrder = async (id: number) => {
        if (!confirm('¿Aprobar calidad de este lote y liberarlo al depósito final?')) return;
        try {
            await api.put(\`/production/orders/\${id}/approve\`);
            setSuccessModalData({ title: 'Aprobado QA', message: 'Lote liberado al depósito destino.', orderId: null });
            setIsSuccessModalOpen(true);
            fetchData();
        } catch(e: any) {
            alert(e.response?.data?.error || 'Error al aprobar lote');
        }
    };
    
    const viewOrderComposition = async (order: ProductionOrder) => {`
);

// The button rendering in the rows
// Replace:
// {o.status === 'Completada' && (
//      <button onClick={(e) => { e.stopPropagation(); navigate(\`/stock-lookup?op=\${o.id}\`) }} className="px-6 py-3 bg-indigo-50 text-indigo-600 rounded-2xl font-black text-[10px] uppercase shadow-sm">TRAZABILIDAD</button>
//  )}
code = code.replace(
    /\{o\.status === 'Completada' && \(\s*<button onClick=\{\(e\) => \{ e\.stopPropagation\(\); setLastCompletedOrderId\(o\.id\); setShowLabelsModal\(true\); \}\}.*?<\/button>\s*\)\}/g,
    `
    {o.status === 'Completada' && !o.quality_approved && (
        <button onClick={(e) => { e.stopPropagation(); approveOrder(o.id); }} className="px-6 py-3 bg-amber-500 text-white rounded-2xl font-black text-[10px] uppercase shadow-md active:scale-95 animate-pulse flex gap-2"><CheckCircle2 size={14}/> APROBAR QA</button>
    )}
    {o.status === 'Completada' && (
        <button onClick={(e) => { e.stopPropagation(); setLastCompletedOrderId(o.id); setShowLabelsModal(true); }} className="px-6 py-3 bg-indigo-50 text-indigo-600 rounded-2xl font-black text-[10px] uppercase shadow-sm">ETIQUETAS</button>
    )}
    `
);

fs.writeFileSync(prodPath, code);
console.log('Frontend Production OP QA Approval added');
