import nodemailer from 'nodemailer';
import { query } from '../db';

interface Attachment {
    filename: string;
    content: Buffer;
    contentType?: string;
}

export const sendEmail = async (empresaId: number, to: string, subject: string, html: string, attachments?: Attachment[]) => {
    const settingsRes = await query('SELECT clave, valor FROM company_settings WHERE empresa_id = $1', [empresaId]);
    const settings: any = {};
    settingsRes.rows.forEach(r => settings[r.clave] = r.valor);
    
    if (!settings.smtp_host || !settings.smtp_user || !settings.smtp_pass) {
        throw new Error('Configuración SMTP incompleta');
    }

    const transporter = nodemailer.createTransport({
        host: settings.smtp_host,
        port: Number(settings.smtp_port) || 587,
        secure: Number(settings.smtp_port) === 465,
        auth: { user: settings.smtp_user, pass: settings.smtp_pass }
    });
    
    return await transporter.sendMail({ 
        from: settings.smtp_from, 
        to, 
        subject, 
        html,
        attachments: attachments?.map(a => ({
            filename: a.filename,
            content: a.content,
            contentType: a.contentType || 'application/pdf'
        }))
    });
};
