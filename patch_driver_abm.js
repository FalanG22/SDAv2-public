const fs = require('fs');
const file = 'server/src/routes/logistics.ts';
let code = fs.readFileSync(file, 'utf8');

const importBcrypt = `import bcrypt from 'bcryptjs';\nimport jwt from 'jsonwebtoken';\n`;
if (!code.includes('bcryptjs')) {
    code = importBcrypt + code;
}

const getDriversOld = `router.get('/drivers', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query('SELECT * FROM logistics_drivers WHERE empresa_id = $1', [empresaId]);
        res.json(result.rows);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});`;

const getDriversNew = `router.get('/drivers', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    try {
        const result = await query('SELECT id, empresa_id, name, license_number, phone, status, created_at, username FROM logistics_drivers WHERE empresa_id = $1', [empresaId]);
        res.json(result.rows);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});`;
code = code.replace(getDriversOld, getDriversNew);

const postDriversOld = `router.post('/drivers', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { name, license_number, phone } = req.body;
    try {
        const result = await query(
            \`INSERT INTO logistics_drivers (empresa_id, name, license_number, phone)
             VALUES ($1, $2, $3, $4) RETURNING *\`,
            [empresaId, name, license_number, phone]
        );
        res.json(result.rows[0]);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});`;

const postDriversNew = `router.post('/drivers', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { name, license_number, phone, username, password } = req.body;
    try {
        let hashedPwd = null;
        if (password) {
            hashedPwd = await bcrypt.hash(password, 10);
        }
        
        const result = await query(
            \`INSERT INTO logistics_drivers (empresa_id, name, license_number, phone, username, password)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, empresa_id, name, license_number, phone, username, status\`,
            [empresaId, name, license_number, phone, username || null, hashedPwd]
        );
        res.json(result.rows[0]);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});`;
code = code.replace(postDriversOld, postDriversNew);

const putDriversOld = `router.put('/drivers/:id', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { name, license_number, phone } = req.body;
    try {
        const result = await query(
            \`UPDATE logistics_drivers SET name = $1, license_number = $2, phone = $3 
             WHERE id = $4 AND empresa_id = $5 RETURNING *\`,
            [name, license_number, phone, req.params.id, empresaId]
        );
        res.json(result.rows[0]);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});`;

const putDriversNew = `router.put('/drivers/:id', async (req: Request, res: Response) => {
    const empresaId = (req as any).empresaId || (req as any).user?.empresa_id;
    const { name, license_number, phone, username, password } = req.body;
    try {
        if (password && password.trim() !== '') {
            const hashedPwd = await bcrypt.hash(password, 10);
            const result = await query(
                \`UPDATE logistics_drivers SET name = $1, license_number = $2, phone = $3, username = $4, password = $5
                 WHERE id = $6 AND empresa_id = $7 RETURNING id, empresa_id, name, license_number, phone, username, status\`,
                [name, license_number, phone, username || null, hashedPwd, req.params.id, empresaId]
            );
            res.json(result.rows[0]);
        } else {
            const result = await query(
                \`UPDATE logistics_drivers SET name = $1, license_number = $2, phone = $3, username = $4
                 WHERE id = $5 AND empresa_id = $6 RETURNING id, empresa_id, name, license_number, phone, username, status\`,
                [name, license_number, phone, username || null, req.params.id, empresaId]
            );
            res.json(result.rows[0]);
        }
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});`;
code = code.replace(putDriversOld, putDriversNew);

fs.writeFileSync(file, code);
