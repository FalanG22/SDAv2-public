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
exports.generateInvoicePDF = void 0;
const pdfkit_1 = __importDefault(require("pdfkit"));
const https_1 = __importDefault(require("https"));
const http_1 = __importDefault(require("http"));
const qrcode_1 = __importDefault(require("qrcode"));
const fetchImage = (url) => {
    return new Promise((resolve, reject) => {
        if (!url)
            return reject('No URL');
        if (url.startsWith('http')) {
            const client = url.startsWith('https') ? https_1.default : http_1.default;
            client.get(url, (res) => {
                if (res.statusCode !== 200)
                    return reject('Error fetching image');
                const chunks = [];
                res.on('data', (chunk) => chunks.push(chunk));
                res.on('end', () => resolve(Buffer.concat(chunks)));
            }).on('error', reject);
        }
        else if (url.startsWith('data:image')) {
            const base64 = url.split(',')[1];
            resolve(Buffer.from(base64, 'base64'));
        }
        else {
            reject('Unknown format');
        }
    });
};
const generateInvoicePDF = (data, _empresaName) => __awaiter(void 0, void 0, void 0, function* () {
    return new Promise((resolve, reject) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        try {
            const doc = new pdfkit_1.default({ size: 'A4', margin: 0 });
            const chunks = [];
            doc.on('data', chunk => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);
            const PW = 595.28; // A4 width in points
            const PH = 841.89; // A4 height in points
            const ML = 56; // left/right margin (≈ 2cm)
            const MR = ML;
            const CW = PW - ML - MR; // content width
            const fmtMoney = (n) => '$' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2 });
            const isTypeA = [1, 2, 3].includes(data.afip_tipocpbt);
            const isNC = [3, 8, 13].includes(data.afip_tipocpbt);
            const isND = [2, 7, 12].includes(data.afip_tipocpbt);
            const docTypeName = data.afip_tipocpbt === 1 ? 'FACTURA A' :
                data.afip_tipocpbt === 6 ? 'FACTURA B' :
                    data.afip_tipocpbt === 11 ? 'FACTURA C' :
                        data.afip_tipocpbt === 2 ? 'NOTA DE DÉBITO A' :
                            data.afip_tipocpbt === 3 ? 'NOTA DE CRÉDITO A' :
                                data.afip_tipocpbt === 7 ? 'NOTA DE DÉBITO B' :
                                    data.afip_tipocpbt === 8 ? 'NOTA DE CRÉDITO B' :
                                        data.docType === 'Electronic' ? 'FACTURA ELECTRÓNICA' : 'RECIBO';
            const formatCUIT = (cuit) => {
                if (!cuit)
                    return '-';
                const cleaned = cuit.replace(/-/g, '');
                if (cleaned.length !== 11)
                    return cuit;
                return `${cleaned.slice(0, 2)}-${cleaned.slice(2, 10)}-${cleaned.slice(10)}`;
            };
            // Colors
            const SLATE_800 = '#1e293b';
            const SLATE_500 = '#64748b';
            const SLATE_400 = '#94a3b8';
            const SLATE_300 = '#cbd5e1';
            const SLATE_100 = '#f1f5f9';
            const STRIPE = isNC ? '#e11d48' : isND ? '#d97706' : '#4f46e5';
            // ========== TOP STRIPE ==========
            doc.rect(0, 0, PW, 6).fill(STRIPE);
            // ========== HEADER ==========
            let y = 24;
            // Build IVA summary
            const ivaSummary = {};
            for (const item of (data.items || [])) {
                let rate = 21;
                if (item.iva_name) {
                    const match = item.iva_name.match(/(\d+\.?\d*)/);
                    if (match)
                        rate = parseFloat(match[1]);
                }
                const grossPrice = Number(item.price || item.unit_price || item.unitprice || 0);
                const netPrice = grossPrice / (1 + rate / 100);
                const ivaPerUnit = grossPrice - netPrice;
                const totalIVA = ivaPerUnit * (item.qty || item.quantity || 1);
                if (!ivaSummary[rate])
                    ivaSummary[rate] = { amount: 0, desc: item.iva_name || `IVA ${rate}%` };
                ivaSummary[rate].amount += totalIVA;
            }
            // Left: Company Info
            let logoY = y;
            let logoBuffer = null;
            if (data.empresa_logo_url) {
                try {
                    logoBuffer = yield fetchImage(data.empresa_logo_url);
                }
                catch (_) { /* ignore */ }
            }
            if (logoBuffer) {
                try {
                    doc.image(logoBuffer, ML, logoY, { height: 30 });
                    logoY += 38;
                }
                catch (_) {
                    logoY += 4;
                }
            }
            else {
                doc.fontSize(13).font('Helvetica-Bold').fillColor(SLATE_800).text((data.empresa_razon_social || data.empresa_name || 'Empresa').toUpperCase(), ML, logoY, { width: CW / 2 });
                logoY += 16;
            }
            doc.fontSize(8).font('Helvetica').fillColor(SLATE_800);
            doc.text((data.empresa_razon_social || data.empresa_name || ''), ML, logoY, { width: CW / 2 });
            logoY += 11;
            doc.fillColor(SLATE_500).text(data.empresa_address || 'Sin dirección', ML, logoY, { width: CW / 2 });
            logoY += 11;
            doc.fillColor(SLATE_500).font('Helvetica-Bold').text(data.empresa_condicion_iva || 'Responsable Inscripto', ML, logoY, { width: CW / 2 });
            logoY += 11;
            doc.font('Helvetica').fillColor(SLATE_500).text('CUIT: ' + formatCUIT(data.empresa_cuit), ML, logoY, { width: CW / 2 });
            logoY += 11;
            doc.text('IB: ' + (data.empresa_iibb || 'Exento') + ' - Inicio: ' + (data.empresa_inicio_actividades ? new Date(data.empresa_inicio_actividades).toLocaleDateString('es-AR') : '-'), ML, logoY, { width: CW / 2 });
            // Right: Voucher Info
            const rx = ML + CW / 2;
            const docTypeColor = isNC ? '#e11d48' : isND ? '#d97706' : '#4f46e5';
            doc.fontSize(8).font('Helvetica-Bold').fillColor(docTypeColor).text(docTypeName, rx, y, { width: CW / 2 - ML, align: 'right' });
            const rightInfo = [
                ['Punto de Venta:', String(data.afip_ptovta || 0).padStart(5, '0')],
                ['Comp. Nro:', ((_b = (_a = data.docNumber) === null || _a === void 0 ? void 0 : _a.split('-')) === null || _b === void 0 ? void 0 : _b[2]) || '00000000'],
                ['Fecha Emisión:', new Date(data.created_at).toLocaleDateString('es-AR')],
                ['CUIT:', formatCUIT(data.empresa_cuit)],
            ];
            let ry = y + 16;
            for (const [label, val] of rightInfo) {
                doc.font('Helvetica').fillColor(SLATE_500).fontSize(8).text(label, rx, ry, { width: 80, align: 'right' });
                doc.font('Helvetica-Bold').fillColor(SLATE_800).text(val, rx + 85, ry, { width: CW / 2 - ML - 85, align: 'right' });
                ry += 11;
            }
            // Divider line
            doc.lineWidth(1).strokeColor(SLATE_300).moveTo(ML, ry + 8).lineTo(PW - MR, ry + 8).stroke();
            y = ry + 16;
            // ========== RECEIVER ==========
            doc.fontSize(7).font('Helvetica-Bold').fillColor(SLATE_400).text('DATOS DEL CLIENTE', ML, y, { width: CW / 2 });
            y += 12;
            doc.font('Helvetica-Bold').fillColor(SLATE_800).fontSize(9).text((data.customer_name || 'CONSUMIDOR FINAL').toUpperCase(), ML, y, { width: CW / 2 });
            y += 12;
            doc.font('Helvetica').fillColor(SLATE_500).fontSize(8).text(data.customer_address || '-', ML, y, { width: CW / 2 });
            doc.font('Helvetica-Bold').fillColor(SLATE_400).fontSize(7).text('INFORMACIÓN FISCAL', rx, y, { width: CW / 2 - ML });
            y += 12;
            doc.font('Helvetica').fillColor(SLATE_500).fontSize(8).text('CUIT/DNI: ', rx, y, { width: 60 });
            doc.font('Helvetica-Bold').fillColor(SLATE_800).text(data.customer_taxid || '0', rx + 60, y, { width: CW / 2 - ML - 60 });
            y += 12;
            doc.font('Helvetica').fillColor(SLATE_500).fontSize(8).text('Cond. IVA: ', rx, y, { width: 60 });
            doc.font('Helvetica-Bold').fillColor(SLATE_800).text((data.customer_ivacondition || 'Consumidor Final').toUpperCase(), rx + 60, y, { width: CW / 2 - ML - 60 });
            y += 18;
            doc.lineWidth(1).strokeColor(SLATE_300).moveTo(ML, y).lineTo(PW - MR, y).stroke();
            y += 12;
            // ========== ITEMS TABLE ==========
            const thColor = SLATE_800;
            const colX = {
                desc: ML,
                qty: ML + 260,
                price: ML + 300,
                iva: ML + 370,
                total: ML + 410,
            };
            doc.fontSize(7).font('Helvetica-Bold').fillColor(SLATE_400);
            doc.text('DESCRIPCIÓN', colX.desc, y);
            doc.text('CANT.', colX.qty, y, { width: 35, align: 'center' });
            if (isTypeA) {
                doc.text('PRECIO NETO', colX.price, y, { width: 65, align: 'right' });
                doc.text('IVA', colX.iva, y, { width: 35, align: 'center' });
                doc.text('SUBTOTAL NETO', colX.total, y, { width: 75, align: 'right' });
            }
            else {
                doc.text('P. UNITARIO', colX.price, y, { width: 65, align: 'right' });
                doc.text('SUBTOTAL', colX.total, y, { width: 75, align: 'right' });
            }
            doc.lineWidth(1.5).strokeColor(SLATE_800).moveTo(ML, y + 16).lineTo(PW - MR, y + 16).stroke();
            y += 24;
            for (const [idx, item] of (data.items || []).entries()) {
                let ivaRate = 21;
                if (item.iva_name) {
                    const match = item.iva_name.match(/(\d+\.?\d*)/);
                    if (match)
                        ivaRate = parseFloat(match[1]);
                }
                const qty = Number(item.qty || item.quantity || 1);
                const grossPrice = Number(item.price || item.unit_price || item.unitprice || 0);
                const netPrice = grossPrice / (1 + ivaRate / 100);
                const netSubtotal = netPrice * qty;
                const grossSubtotal = grossPrice * qty;
                // Alternating background
                if (idx % 2 === 0) {
                    doc.rect(ML, y - 4, CW, 22).fillColor('#f8fafc').fill();
                }
                doc.fillColor(SLATE_800).fontSize(8).font('Helvetica-Bold');
                doc.text(item.description || item.article_name || item.name || 'Item', colX.desc, y, { width: colX.qty - colX.desc - 10 });
                doc.font('Helvetica').fillColor(SLATE_500).text(String(qty), colX.qty, y, { width: 35, align: 'center' });
                doc.fillColor(SLATE_800).font('Helvetica-Bold').fontSize(8);
                if (isTypeA) {
                    doc.text(fmtMoney(netPrice), colX.price, y, { width: 65, align: 'right' });
                    doc.fillColor(SLATE_400).fontSize(7).text(ivaRate + '%', colX.iva, y, { width: 35, align: 'center' });
                    doc.fillColor(SLATE_800).fontSize(8).text(fmtMoney(netSubtotal), colX.total, y, { width: 75, align: 'right' });
                }
                else {
                    doc.text(fmtMoney(grossPrice), colX.price, y, { width: 65, align: 'right' });
                    doc.text(fmtMoney(grossSubtotal), colX.total, y, { width: 75, align: 'right' });
                }
                y += 22;
                if (y > PH - 160) {
                    doc.addPage();
                    y = 40;
                }
            }
            // Subtle bottom line
            doc.lineWidth(0.5).strokeColor(SLATE_300).moveTo(ML, y).lineTo(PW - MR, y).stroke();
            y += 16;
            // ========== TOTALS + FOOTER ==========
            const footTop = Math.max(y, PH - 190);
            const totalsW = 200;
            const totalsX = PW - MR - totalsW;
            // Totals box (dark)
            doc.rect(totalsX, footTop, totalsW, 130).fill(SLATE_800);
            let ty = footTop + 16;
            const tl = totalsX + 18;
            const tr = totalsX + totalsW - 18;
            doc.fontSize(9).font('Helvetica-Bold');
            if (isTypeA) {
                doc.fillColor('#94a3b8').text('Importe Neto Gravado', tl, ty, { width: totalsW / 2 });
                doc.fillColor('white').text(fmtMoney(data.subtotal || 0), tl, ty, { width: totalsW - 36, align: 'right' });
                ty += 18;
                for (const [rateStr, values] of Object.entries(ivaSummary)) {
                    const rate = Number(rateStr);
                    if (Math.round(values.amount * 100) / 100 <= 0)
                        continue;
                    doc.fillColor('#93c5fd').fontSize(8).text('IVA ' + rate + '%:', tl, ty, { width: totalsW / 2 });
                    doc.text(fmtMoney(Math.round(values.amount * 100) / 100), tl, ty, { width: totalsW - 36, align: 'right' });
                    ty += 14;
                }
            }
            else {
                doc.fillColor('#94a3b8').text('Subtotal (IVA Incl.)', tl, ty, { width: totalsW / 2 });
                doc.fillColor('white').text(fmtMoney(data.total), tl, ty, { width: totalsW - 36, align: 'right' });
                ty += 18;
            }
            doc.lineWidth(0.5).strokeColor('#334155').moveTo(tl, ty).lineTo(tr, ty).stroke();
            ty += 12;
            doc.fillColor('#a5b4fc').fontSize(10).text('Importe Total', tl, ty, { width: totalsW / 2 });
            doc.fillColor('white').fontSize(16).text(fmtMoney(data.total), tl, ty - 2, { width: totalsW - 36, align: 'right' });
            ty += 28;
            if (Number(data.total) - Number(data.total_pagado) > 0) {
                doc.lineWidth(0.5).strokeColor('#334155').moveTo(tl, ty).lineTo(tr, ty).stroke();
                ty += 10;
                doc.fontSize(8).fillColor('#34d399').text('Pagado', tl, ty, { width: totalsW / 2 });
                doc.text(fmtMoney(Number(data.total_pagado)), tl, ty, { width: totalsW - 36, align: 'right' });
                ty += 13;
                doc.fillColor('#fbbf24').text('Saldo Pendiente', tl, ty, { width: totalsW / 2 });
                doc.text(fmtMoney(Number(data.total) - Number(data.total_pagado)), tl, ty, { width: totalsW - 36, align: 'right' });
            }
            // Left: Notes
            doc.fillColor(SLATE_400).fontSize(7).font('Helvetica-Bold').text('NOTAS', ML, footTop + 8);
            doc.font('Helvetica').fillColor(SLATE_500).fontSize(7);
            let ny = footTop + 22;
            if (data.parent_sale_docnumber) {
                doc.text('Ajuste sobre ' + (data.afip_tipocpbt ? getTipoName(data.afip_tipocpbt) : 'Factura') + ' N° ' + data.parent_sale_docnumber + ' del ' + new Date(data.parent_sale_date).toLocaleDateString('es-AR'), ML, ny, { width: CW - totalsW - 24 });
                ny += 14;
            }
            if (data.notes) {
                doc.text(data.notes, ML, ny, { width: CW - totalsW - 24 });
                ny += 14;
            }
            doc.font('Helvetica-Bold').fillColor(SLATE_500).fontSize(7).text('Condiciones de Venta:', ML, ny);
            doc.font('Helvetica').fillColor(SLATE_800).fontSize(8).text((data.payment_method || 'Contado').toUpperCase(), ML, ny + 10);
            // ========== CAE / QR FOOTER ==========
            const yCae = PH - 60;
            doc.lineWidth(0.5).strokeColor(SLATE_300).moveTo(ML, yCae - 6).lineTo(PW - MR, yCae - 6).stroke();
            if (data.afip_cae) {
                const qrDataObj = {
                    ver: 1,
                    fecha: new Date(data.created_at).toISOString().split('T')[0],
                    cuit: parseInt((data.empresa_cuit || '').replace(/-/g, '') || '0'),
                    ptoVta: data.afip_ptovta,
                    tipoCmp: data.afip_tipocpbt,
                    nroCmp: parseInt((data.docNumber || '').split('-')[2] || '0'),
                    importe: data.total,
                    moneda: "PES",
                    ctz: 1,
                    tipoDocRec: ((_c = data.customer_taxid) === null || _c === void 0 ? void 0 : _c.length) === 11 ? 80 : 96,
                    nroDocRec: parseInt(((_d = data.customer_taxid) === null || _d === void 0 ? void 0 : _d.replace(/-/g, '')) || '0'),
                    tipoCodAut: "E",
                    codAut: parseInt(data.afip_cae)
                };
                const qrDataBase64 = Buffer.from(JSON.stringify(qrDataObj)).toString('base64');
                const qrUrl = `https://www.afip.gob.ar/fe/qr/?p=${qrDataBase64}`;
                try {
                    const qrBuffer = yield qrcode_1.default.toBuffer(qrUrl, { margin: 0, width: 70 });
                    doc.image(qrBuffer, ML, yCae - 2, { width: 35 });
                }
                catch (_) { /* ignore */ }
                doc.fillColor(SLATE_800).fontSize(8).font('Helvetica-Bold').text('CAE N°: ' + data.afip_cae, ML + 48, yCae);
                doc.font('Helvetica').fillColor(SLATE_500).text('Vto. CAE: ' + (data.afip_cae_vto ? new Date(data.afip_cae_vto).toLocaleDateString('es-AR') : '-'), ML + 48, yCae + 12);
                doc.fontSize(7).fillColor(SLATE_400).text('Comprobante Autorizado por AFIP', ML + 48, yCae + 25);
            }
            else {
                doc.fontSize(8).font('Helvetica-Bold').fillColor(SLATE_400).text('Documento no fiscal - Solo para uso interno', ML, yCae + 5);
            }
            // Logo Senda
            doc.fontSize(6).fillColor(SLATE_300).font('Helvetica-Bold').text('Generado por Senda POS', PW - MR, yCae + 25, { width: 100, align: 'right' });
            // ========== BOTTOM STRIPE ==========
            doc.rect(0, PH - 4, PW, 4).fill(STRIPE);
            doc.end();
        }
        catch (err) {
            reject(err);
        }
    }));
});
exports.generateInvoicePDF = generateInvoicePDF;
function getTipoName(tipo) {
    const names = {
        1: 'Factura A', 2: 'Nota de Débito A', 3: 'Nota de Crédito A',
        6: 'Factura B', 7: 'Nota de Débito B', 8: 'Nota de Crédito B',
        11: 'Factura C', 12: 'Nota de Débito C', 13: 'Nota de Crédito C',
    };
    return names[tipo] || 'Factura';
}
