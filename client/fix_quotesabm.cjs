const fs = require('fs');
const path = require('path');
const quotesABMPath = path.join(__dirname, 'src', 'components', 'QuotesABM.tsx');
let code = fs.readFileSync(quotesABMPath, 'utf8');

code = code.replace(
    /const res = await api\.post\('\/quotes', payload\);\n\s*console\.log\('Quote saved, id:', res\.data\);\n\s*}\n\s*onSuccess\(\);/g,
    `const res = await api.post('/quotes', payload);\n                  console.log('Quote saved, id:', res.data);\n                  showToast('¡Solicitud generada! En espera de autorización del sector.', 'success');\n              }\n              onSuccess();`
);

fs.writeFileSync(quotesABMPath, code);
console.log('Frontend QuotesABM updated');
