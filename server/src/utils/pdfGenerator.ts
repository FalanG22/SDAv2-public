import PDFDocument from 'pdfkit';
import { query } from '../db';

interface QuoteRequestData {
    id: number;
    solicitud_nro: string;
    fecha_creacion: Date;
    fecha_validez: Date | null;
    notes: string;
    sector_name: string;
    tipo_destino: string;
    prioridad: string;
    user_name: string;
    empresa_name: string;
    items: Array<{
        id: number;
        description: string;
        quantity: number;
        variant_code?: string;
        variant_name?: string;
    }>;
}

export const generateQuoteRequestPDF = async (requestId: number, empresaId: number): Promise<Buffer> => {
    return new Promise(async (resolve, reject) => {
        try {
            // Ensure columns exist
            try {
                await query(`ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS sector_id INTEGER`);
            } catch (e) { /* ignore */ }
            
            try {
                await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS realname VARCHAR(100)`);
            } catch (e) { /* ignore */ }
            // Get request data (basic query without joins first)
            const requestRes = await query(`
                SELECT qr.*, 
                    e.name as empresa_name
                FROM quote_requests qr
                LEFT JOIN empresas e ON qr.empresa_id = e.id
                WHERE qr.id = $1 AND qr.empresa_id = $2
            `, [requestId, empresaId]);

            const request = requestRes.rows[0];
            if (!request) {
                throw new Error('Solicitud no encontrada');
            }

            // Get items (simple query without joins)
            const itemsRes = await query(`
                SELECT qd.*
                FROM quote_details qd
                WHERE qd.request_id = $1
            `, [requestId]);

            // Try to get sector name
            let sectorName = 'No especificado';
            try {
                if (request.sector_id) {
                    const sectorRes = await query('SELECT name FROM production_sectors WHERE id = $1', [request.sector_id]);
                    if (sectorRes.rows[0]) sectorName = sectorRes.rows[0].name;
                }
            } catch (e) { sectorName = 'No especificado'; }

            // Try to get user name
            let userName = 'No especificado';
            try {
                if (request.user_id_solicitante) {
                    const userRes = await query('SELECT realname FROM users WHERE id = $1', [request.user_id_solicitante]);
                    if (userRes.rows[0]) userName = userRes.rows[0].realname;
                }
            } catch (e) { userName = 'No especificado'; }

            const data: QuoteRequestData = {
                id: request.id,
                solicitud_nro: request.solicitud_nro || String(request.id),
                fecha_creacion: request.fecha_creacion,
                fecha_validez: request.fecha_validez,
                notes: request.notes || '',
                sector_name: sectorName,
                tipo_destino: request.tipo_destino || 'Reposicion',
                prioridad: request.prioridad || 'Media',
                user_name: userName,
                empresa_name: request.empresa_name || 'Empresa',
                items: itemsRes.rows
            };

            const doc = new PDFDocument({ margin: 50 });
            const chunks: Buffer[] = [];

            doc.on('data', chunk => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            // Header
            doc.fontSize(20).fillColor('#1e40af').text('SOLICITUD DE COTIZACIÓN', { align: 'center' });
            doc.moveDown(0.5);
            
            doc.fontSize(12).fillColor('#374151');
            doc.text(`N°: ${data.solicitud_nro}`, { align: 'center' });
            doc.moveDown(2);

            // Company and Request Info
            const leftCol = 50;
            const rightCol = 300;
            
            doc.fontSize(10).fillColor('#6b7280').text('INFORMACIÓN DE LA SOLICITUD', leftCol, doc.y);
            doc.moveDown(0.5);
            
            doc.fontSize(10).fillColor('#111827');
            doc.text(`Fecha de solicitud: ${new Date(data.fecha_creacion).toLocaleDateString('es-AR')}`, leftCol, doc.y + 5);
            if (data.fecha_validez) {
                doc.text(`Fecha de validez: ${new Date(data.fecha_validez).toLocaleDateString('es-AR')}`, leftCol, doc.y + 5);
            }
            doc.text(`Sector: ${data.sector_name || 'No especificado'}`, leftCol, doc.y + 5);
            doc.text(`Tipo: ${data.tipo_destino === 'Reposicion' ? 'Reposición de Stock' : 'Consumo Interno'}`, leftCol, doc.y + 5);
            doc.text(`Prioridad: ${data.prioridad}`, leftCol, doc.y + 5);
            doc.text(`Solicitante: ${data.user_name || 'No especificado'}`, leftCol, doc.y + 5);

            doc.moveDown(2);

            // Provider Info Box
            doc.fillColor('#f3f4f6').rect(50, doc.y, 495, 60).fill();
            doc.fillColor('#374151').fontSize(10).text('Datos de la Empresa:', 60, doc.y + 10);
            doc.fontSize(9).fillColor('#6b7280');
            doc.text(`${data.empresa_name || 'Empresa'}`, 60, doc.y + 22);
            doc.moveDown(3);

            // Notes
            if (data.notes) {
                doc.fontSize(10).fillColor('#6b7280').text('OBSERVACIONES', leftCol, doc.y);
                doc.moveDown(0.5);
                doc.fontSize(10).fillColor('#374151').text(data.notes, { align: 'justify' });
                doc.moveDown(2);
            }

            // Items Table Header
            const tableTop = doc.y + 10;
            const itemCodeX = 50;
            const itemDescX = 100;
            const itemQtyX = 350;
            
            doc.fillColor('#1e40af').fontSize(11).text('DETALLE DE PRODUCTOS SOLICITADOS', 50, tableTop);
            doc.moveDown();

            // Table header
            const headerY = tableTop + 20;
            doc.fillColor('#f3f4f6').rect(50, headerY, 495, 20).fill();
            doc.fillColor('#374151').fontSize(9);
            doc.text('Código', itemCodeX + 5, headerY + 5);
            doc.text('Descripción', itemDescX + 5, headerY + 5);
            doc.text('Cantidad', itemQtyX + 5, headerY + 5);

            // Table rows
            let rowY = headerY + 25;
            doc.fillColor('#111827');
            
            for (const item of data.items) {
                if (rowY > 700) {
                    doc.addPage();
                    rowY = 50;
                }

                const variantCode = item.variant_code || '-';
                const description = item.description || item.variant_name || 'Sin descripción';
                const quantity = String(item.quantity);

                doc.fontSize(9).text(variantCode, itemCodeX, rowY);
                doc.text(description, itemDescX, rowY, { width: 230 });
                doc.text(quantity, itemQtyX, rowY);
                
                rowY += 20;
            }

            // Footer
            const pageHeight = doc.page.height;
            doc.fontSize(8).fillColor('#9ca3af');
            doc.text(
                `Documento generado el ${new Date().toLocaleString('es-AR')} - ${data.empresa_name || 'Sistema ERP'}`,
                50,
                pageHeight - 50,
                { align: 'center' }
            );

            doc.end();
        } catch (err) {
            reject(err);
        }
    });
};
