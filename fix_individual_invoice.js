const fs = require('fs');
const file = 'client/src/components/InvoiceImport.tsx';
let code = fs.readFileSync(file, 'utf8');

// Logic:
// 1. Check if total > limit (requiresId)
// 2. If requiresId is true:
//    - The field for DNI appears (line 448 in existing code, but it is currently hardcoded to only show if total > limit)
//    - Actually, the user wants to be able to mark "No lleva DNI/CUIT" even if total > limit.

// Current code at line 448:
/*
{inv.data.total > (inv.payMethod === 'Cash' ? topeEfvo : topeElec) && (
    <div>
        <label ...>DNI del Cliente</label>
        <input ... />
    </div>
)}
*/

// I need to change this block.

const oldBlock = `                                                {inv.data.total > (inv.payMethod === 'Cash' ? topeEfvo : topeElec) && (
                                                    <div>
                                                        <label className="block text-[10px] text-red-500 font-bold uppercase mb-1 flex items-center gap-1">DNI del Cliente</label>
                                                        <input 
                                                            placeholder="Ingrese DNI" 
                                                            value={inv.customerDni || ''} 
                                                            onChange={e => updateInvoice(inv.id, { customerDni: e.target.value })} 
                                                            className="w-32 bg-white text-red-700 border border-red-300 rounded p-1.5 text-sm font-bold" 
                                                        />
                                                    </div>
                                                )}`;

const newBlock = `
                                                <div className="flex items-center gap-2">
                                                    <input type="checkbox" checked={inv.noIdRequired} onChange={e => updateInvoice(inv.id, { noIdRequired: e.target.checked })} />
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">No lleva DNI</span>
                                                </div>
                                                {!inv.noIdRequired && (
                                                    <div>
                                                        <label className="block text-[10px] text-red-500 font-bold uppercase mb-1 flex items-center gap-1">DNI del Cliente</label>
                                                        <input 
                                                            placeholder="Ingrese DNI" 
                                                            value={inv.customerDni || ''} 
                                                            onChange={e => updateInvoice(inv.id, { customerDni: e.target.value })} 
                                                            className="w-32 bg-white text-red-700 border border-red-300 rounded p-1.5 text-sm font-bold" 
                                                        />
                                                    </div>
                                                )}`;

code = code.replace(oldBlock, newBlock);

// Also fix the button to check noIdRequired
code = code.replace(
    'disabled={inv.status === \'submitting\' || (inv.data.total > (inv.payMethod === \'Cash\' ? topeEfvo : topeElec) && (inv.customerDni?.length || 0) < 7)}',
    'disabled={inv.status === \'submitting\' || (inv.data.total > (inv.payMethod === \'Cash\' ? topeEfvo : topeElec) && !inv.noIdRequired && (inv.customerDni?.length || 0) < 7)}'
);

fs.writeFileSync(file, code);
