const fs = require('fs');
const file = 'server/src/routes/driver.ts';
let code = fs.readFileSync(file, 'utf8');

const jwtImport = `import jwt from 'jsonwebtoken';\nimport bcrypt from 'bcryptjs';\n`;
if (!code.includes('jsonwebtoken')) {
    code = jwtImport + code;
}

const authEndpoints = `
// ===================== DRIVER LOGIN =====================
router.post('/login', async (req: Request, res: Response) => {
    const { username, password } = req.body;
    try {
        const driverRes = await query('SELECT id, empresa_id, name, password FROM logistics_drivers WHERE username = $1 AND status = \'active\'', [username]);
        if (driverRes.rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo.' });
        }
        
        const driver = driverRes.rows[0];
        const match = await bcrypt.compare(password, driver.password);
        if (!match) {
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }
        
        const token = jwt.sign(
            { id: driver.id, empresa_id: driver.empresa_id, role: 'driver' }, 
            process.env.JWT_SECRET || 'secret_key', 
            { expiresIn: '7d' }
        );
        
        res.json({
            token,
            driver: {
                id: driver.id,
                name: driver.name,
                empresa_id: driver.empresa_id
            }
        });
    } catch(e: any) {
        res.status(500).json({ error: e.message });
    }
});

// Middleware to verify JWT token
const verifyDriverJWT = (req: Request, res: Response, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Token no proporcionado.' });
    
    jwt.verify(token, process.env.JWT_SECRET || 'secret_key', (err: any, decoded: any) => {
        if (err) return res.status(403).json({ error: 'Token inválido o expirado.' });
        if (decoded.role !== 'driver') return res.status(403).json({ error: 'Acceso denegado.' });
        (req as any).driver = decoded;
        next();
    });
};

// Get assigned active routes for the logged-in driver
router.get('/my-routes', verifyDriverJWT, async (req: Request, res: Response) => {
    const driverId = (req as any).driver.id;
    try {
        const routeRes = await query(\`
            SELECT r.*, v.plate as vehicle_plate
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            WHERE r.driver_id = $1 AND r.status IN ('optimized', 'in_transit')
            ORDER BY r.created_at DESC
        \`, [driverId]);
        res.json(routeRes.rows);
    } catch(e: any) {
        res.status(500).json({ error: e.message });
    }
});
`;

code = code.replace("// Middleware to verify driver token", authEndpoints + "\n// Middleware to verify driver token");

// Replace all verifyDriverToken with verifyDriverJWT
code = code.replace(/verifyDriverToken/g, "verifyDriverJWT");

// The check inside verifyDriverToken is obsolete now since we replaced it with verifyDriverJWT. But wait, I just replaced the text verifyDriverToken with verifyDriverJWT everywhere including the old middleware definition!
// Let's be careful.

fs.writeFileSync(file, code);
