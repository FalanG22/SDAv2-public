"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateCobranzaPDF = void 0;
const pdfkit_1 = __importDefault(require("pdfkit"));
const generateCobranzaPDF = (data, empresaName) => __awaiter(void 0, void 0, void 0, function* () {
    return new Promise((resolve, reject) => {
        try {
            const doc = new pdfkit_1.default({ margin: 50 });
            const chunks = [];
            doc.on('data', chunk => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);
            const fmtMoney = (n) => '$' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2 });
            // Header
            doc.fontSize(20).fillColor('#1e40af').text('RECIBO DE COBRO', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(12).fillColor('#374151');
            doc.text(`N°: RC-${String(data.id).padStart(8, '0')}`, { align: 'center' });
            doc.text(`Fecha: ${new Date().toLocaleDateString('es-AR')}`, { align: 'center' });
            doc.moveDown(2);
            // Company Info
            doc.fontSize(10).fillColor('#6b7280').text('EMPRESA', 50, doc.y);
            doc.fontSize(12).fillColor('#111827').text(empresaName, 50, doc.y + 5);
            doc.moveDown(2);
            // Customer Info
            doc.fillColor('#f3f4f6').rect(50, doc.y, 495, 60).fill();
            doc.fillColor('#374151').fontSize(10).text('Recibimos de:', 60, doc.y + 10);
            doc.fontSize(12).fillColor('#111827').text(data.cliente.name, 60, doc.y + 25);
            doc.fontSize(10).fillColor('#6b7280').text(`CUIT: ${data.cliente.taxid}`, 60, doc.y + 42);
            // Total
            doc.fillColor('#374151').fontSize(10).text('La suma de pesos:', 350, doc.y + 10 - 47);
            doc.fontSize(16).fillColor('#111827').text(fmtMoney(data.total), 350, doc.y + 25 - 50);
            doc.moveDown(4);
            // Facturas
            if (data.facturas && data.facturas.length > 0) {
                doc.fontSize(11).fillColor('#1e40af').text('IMPUTADO A COMPROBANTES', 50, doc.y);
                doc.moveDown(0.5);
                let rowY = doc.y;
                doc.fillColor('#f3f4f6').rect(50, rowY, 495, 20).fill();
                doc.fillColor('#374151').fontSize(9).text('Comprobante', 60, rowY + 5);
                doc.text('Monto Aplicado', 300, rowY + 5, { width: 100, align: 'right' });
                doc.text('Saldo Restante', 400, rowY + 5, { width: 100, align: 'right' });
                rowY += 25;
                doc.fillColor('#111827');
                for (const f of data.facturas) {
                    doc.text(f.docnumber || 'Saldo Inicial / Varios', 60, rowY);
                    doc.text(fmtMoney(f.monto_aplicado), 300, rowY, { width: 100, align: 'right' });
                    doc.text(fmtMoney(f.saldo_pendiente_restante), 400, rowY, { width: 100, align: 'right' });
                    rowY += 20;
                }
                if (data.anticipo > 0) {
                    doc.fillColor('#059669').text('A cuenta / Genera Saldo a Favor', 60, rowY);
                    doc.text(fmtMoney(data.anticipo), 300, rowY, { width: 100, align: 'right' });
                    doc.text('-', 400, rowY, { width: 100, align: 'right' });
                    rowY += 20;
                }
                doc.y = rowY + 20;
            }
            // Pagos
            if (data.pagos && data.pagos.length > 0) {
                doc.fontSize(11).fillColor('#1e40af').text('VALORES RECIBIDOS', 50, doc.y);
                doc.moveDown(0.5);
                let rowY = doc.y;
                doc.fillColor('#f3f4f6').rect(50, rowY, 495, 20).fill();
                doc.fillColor('#374151').fontSize(9).text('Método', 60, rowY + 5);
                doc.text('Referencia', 200, rowY + 5);
                doc.text('Importe', 400, rowY + 5, { width: 100, align: 'right' });
                rowY += 25;
                doc.fillColor('#111827');
                for (const p of data.pagos) {
                    doc.text(p.metodo, 60, rowY);
                    doc.text(p.referencia || '-', 200, rowY);
                    doc.text(fmtMoney(p.monto), 400, rowY, { width: 100, align: 'right' });
                    rowY += 20;
                }
                doc.y = rowY + 20;
            }
            // Footer
            const pageHeight = doc.page.height;
            doc.fontSize(8).fillColor('#9ca3af');
            doc.text(`Documento generado el ${new Date().toLocaleString('es-AR')} - ${empresaName}`, 50, pageHeight - 50, { align: 'center' });
            doc.end();
        }
        catch (err) {
            reject(err);
        }
    });
});
exports.generateCobranzaPDF = generateCobranzaPDF;
