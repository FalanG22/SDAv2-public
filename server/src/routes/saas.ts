import { Router, Request, Response } from 'express';
import { query } from '../db';
import nodemailer from 'nodemailer';

const router = Router();

const requireSuperAdmin = (req: Request, res: Response, next: Function) => {
    const role = (req as any).user?.role;
    if (role !== 'SUPERADMIN') {
        return res.status(403).json({ error: 'Acceso denegado: Se requiere rol SUPERADMIN' });
    }
    next();
};

router.use(requireSuperAdmin);

router.get('/settings', async (req: Request, res: Response) => {
    try {
        const result = await query("SELECT clave, valor FROM saas_settings");
        const settings: any = {};
        result.rows.forEach((r: any) => settings[r.clave] = r.valor);
        res.json(settings);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/settings', async (req: Request, res: Response) => {
    const updates = req.body; // Expecting { clave1: valor1, clave2: valor2 }
    try {
        for (const [clave, valor] of Object.entries(updates)) {
            await query(
                `INSERT INTO saas_settings (clave, valor) VALUES ($1, $2)
                 ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = CURRENT_TIMESTAMP`,
                [clave, String(valor)]
            );
        }
        res.json({ success: true, message: 'Configuración guardada exitosamente' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/test-email', async (req: Request, res: Response) => {
    const { host, port, user, pass, from } = req.body;

    if (!host || !user || !pass || !from) {
        return res.status(400).json({ success: false, message: 'Faltan credenciales SMTP' });
    }

    try {
        const transporter = nodemailer.createTransport({
            host: host,
            port: Number(port) || 587,
            secure: Number(port) === 465,
            auth: {
                user: user,
                pass: pass
            }
        });

        await transporter.verify();

        await transporter.sendMail({
            from: `SendaSoft SaaS <${from}>`,
            to: user,
            subject: 'Test de Configuración SaaS (SendaSoft)',
            text: '¡El servidor de correo del SaaS está configurado correctamente!',
            html: '<b>¡El servidor de correo del SaaS está configurado correctamente!</b>'
        });

        res.json({ success: true, message: 'Correo de prueba enviado con éxito' });
    } catch (err: any) {
        console.error('Test Email SaaS Error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
});

export default router;
