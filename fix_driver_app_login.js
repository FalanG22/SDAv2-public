const fs = require('fs');
const file = 'client/src/components/Logistics/DriverApp.tsx';
let code = fs.readFileSync(file, 'utf8');

// I am adding a small hint in the UI so the user remembers the password they just set
code = code.replace(
    "<Typography variant=\"caption\" sx={{ color: '#64748b', display: 'block', textAlign: 'center', mt: 4 }}>",
    "<Typography variant=\"caption\" sx={{ color: '#94a3b8', display: 'block', textAlign: 'center', mt: 2 }}>Si olvidaste tu clave, pídela al Administrador del TMS.</Typography>\n                  <Typography variant=\"caption\" sx={{ color: '#64748b', display: 'block', textAlign: 'center', mt: 2 }}>"
);

fs.writeFileSync(file, code);
