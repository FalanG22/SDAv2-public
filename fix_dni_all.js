const fs = require('fs');
const file = 'client/src/components/InvoiceImport.tsx';
let code = fs.readFileSync(file, 'utf8');

// Replace submitInvoice logic
code = code.replace(
    /const limit = inv\.payMethod === 'Cash' \? topeEfvo : topeElec;\s*const requiresId = inv\.data\.total > limit;\s*if \(requiresId && !inv\.noIdRequired && \(\!inv\.customerDni \|\| inv\.customerDni\.length < 7\)\) \{\s*updateInvoice\(inv\.id, \{ status: 'error', errorMsg: `Supera tope\. Ingrese DNI\.`, isExpanded: true \}\);\s*return;\s*\}/s,
    `const limit = inv.payMethod === 'Cash' ? topeEfvo : topeElec;
            const exceedsLimit = inv.data.total > limit;
            
            if (!inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7)) {
                updateInvoice(inv.id, { status: 'error', errorMsg: 'Ingrese DNI/CUIT o marque No lleva DNI', isExpanded: true });
                return;
            }`
);

// Replace submitAllReady logic
code = code.replace(
    /const limit = inv\.payMethod === 'Cash' \? topeEfvo : topeElec;\s*const requiresId = inv\.data\.total > limit;\s*\/\/ Check if DNI\/CUIT is required for high amounts\s*if \(requiresId && !inv\.noIdRequired && \(\!inv\.customerDni \|\| inv\.customerDni\.length < 7\)\) \{\s*updateInvoice\(inv\.id, \{ isExpanded: true, status: 'error', errorMsg: 'Ingrese DNI\/CUIT o marque Consumidor Final' \}\);\s*continue; \/\/ Skip this one\s*\}/s,
    `const limit = inv.payMethod === 'Cash' ? topeEfvo : topeElec;
            const exceedsLimit = inv.data.total > limit;
            
            if (!inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7)) {
                updateInvoice(inv.id, { isExpanded: true, status: 'error', errorMsg: 'Ingrese DNI/CUIT o marque No lleva DNI' });
                continue;
            }`
);

// Replace AFIP Payload logic
code = code.replace(
    /docTipo: requiresId \? 96 : 99,\s*docNro: requiresId \? inv\.customerDni : '0',/s,
    `docTipo: (!inv.noIdRequired && inv.customerDni) ? 96 : 99,
                    docNro: (!inv.noIdRequired && inv.customerDni) ? inv.customerDni : '0',`
);

// Update the button disabling logic in the UI
code = code.replace(
    /disabled=\{inv\.status === 'submitting' \|\| \(inv\.data\.total > \(inv\.payMethod === 'Cash' \? topeEfvo : topeElec\) && !inv\.noIdRequired && \(inv\.customerDni\?\.length \|\| 0\) < 7\)\}/s,
    `disabled={inv.status === 'submitting' || (!inv.noIdRequired && (inv.customerDni?.length || 0) < 7)}`
);

// Re-add "Requiere Identificacion" badge logic so it triggers even if amount is small (if it's enforcing DNI always)
// Actually if we enforce DNI always, every invoice without DNI is "Requiere identificacion" unless noId is checked.
code = code.replace(
    /inv\.data && inv\.data\.total > \(inv\.payMethod === 'Cash' \? topeEfvo : topeElec\) && !inv\.customerDni/g,
    `inv.data && !inv.noIdRequired && (!inv.customerDni || inv.customerDni.length < 7)`
);

fs.writeFileSync(file, code);
