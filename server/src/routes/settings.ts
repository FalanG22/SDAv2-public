import { Router, Request, Response } from 'express';
import { query } from '../db';
import nodemailer from 'nodemailer';

const router = Router();
const getEmpresaId = (req: Request): number => (req as any).empresaId || (req as any).user?.empresa_id;

router.get('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    try {
        const result = await query('SELECT clave, valor FROM company_settings WHERE empresa_id = $1', [empresaId]);
        const settings: any = {};
        result.rows.forEach(row => { settings[row.clave] = row.valor; });
        res.json(settings);
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { clave, valor } = req.body;
    try {
        await query(`
            INSERT INTO company_settings (empresa_id, clave, valor, updated_at)
            VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
            ON CONFLICT (empresa_id, clave) DO UPDATE SET valor = $3, updated_at = CURRENT_TIMESTAMP
        `, [empresaId, clave, valor]);
        res.json({ message: 'Configuración guardada' });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/test-email', async (req: Request, res: Response) => {
    const empresaId = getEmpresaId(req);
    const { smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from } = req.body;
    
    if (!smtp_host || !smtp_user || !smtp_pass || !smtp_from) {
        return res.status(400).json({ success: false, message: 'Configuración SMTP incompleta' });
    }
    
    try {
        const transporter = nodemailer.createTransport({
            host: smtp_host,
            port: Number(smtp_port) || 587,
            secure: Number(smtp_port) === 465,
            auth: { user: smtp_user, pass: smtp_pass }
        });
        
        await transporter.sendMail({
            from: smtp_from,
            to: smtp_user,
            subject: 'Test de configuración SMTP - ERP',
            html: '<p>¡La configuración SMTP funciona correctamente!</p>'
        });
        
        res.json({ success: true, message: 'Email de prueba enviado correctamente' });
    } catch (err: any) {
        res.status(500).json({ success: false, message: 'Error al enviar email: ' + err.message });
    }
});

export default router;