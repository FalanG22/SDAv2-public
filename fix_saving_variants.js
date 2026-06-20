const fs = require('fs');
const file = 'server/src/routes/articles.ts';
let code = fs.readFileSync(file, 'utf8');

// I will modify PUT /articles/:id to make sure it handles Unico/Servicio variants correctly even if they are not passed in the req.body!
// If comp === 'Unico' or 'Servicio', we might need to update its manual price directly from req.body or variants array.
// But the frontend DOES pass variants array because matrix is populated.

// Let's add logging to PUT /articles/:id to see what is received
code = code.replace(
    "const comp = req.body.comportamiento || 'Matrical';",
    "console.log('Received PUT article body:', JSON.stringify(req.body, null, 2));\n        const comp = req.body.comportamiento || 'Matrical';"
);
fs.writeFileSync(file, code);
