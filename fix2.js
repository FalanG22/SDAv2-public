const fs = require('fs');
let c = fs.readFileSync('server/src/routes/purchases.ts', 'utf8');
c = c.replace('/**\r\nrouter.get(\'/iva-settlement\',', 'router.get(\'/iva-settlement\',');
c = c.replace('/**\nrouter.get(\'/iva-settlement\',', 'router.get(\'/iva-settlement\',');
fs.writeFileSync('server/src/routes/purchases.ts', c, 'utf8');
console.log('Done');
