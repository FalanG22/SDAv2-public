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
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const pdfreader_1 = require("pdfreader");
const db_1 = require("../db");
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage() });
const router = (0, express_1.Router)();
// Helper to convert localized amount strings like "$ 39.606,43" -> 39606.43
function parseAmount(amtStr) {
    if (!amtStr)
        return 0;
    // Remove everything EXCEPT digits, commas and dots
    const onlyNumerics = amtStr.replace(/[^\d.,-]/g, '');
    // Replace dots (thousands) with empty, then comma (decimal) with dot
    const cleanStr = onlyNumerics.replace(/\./g, '').replace(',', '.');
    return parseFloat(cleanStr) || 0;
}
router.post('/parse-pdf', upload.single('invoice'), (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        if (!req.file)
            return res.status(400).json({ error: 'No se subió archivo PDF' });
        const text = yield new Promise((resolve, reject) => {
            let lines = {};
            new pdfreader_1.PdfReader().parseBuffer(req.file.buffer, (err, item) => {
                if (err) {
                    reject(err);
                }
                else if (!item) {
                    // End of file
                    const sortedY = Object.keys(lines).sort((a, b) => Number(a) - Number(b));
                    const fullText = sortedY.map((y) => {
                        // Sort items by x position
                        lines[y].sort((a, b) => a.x - b.x);
                        return lines[y].map((t) => t.text).join(' ');
                    }).join('\n');
                    resolve(fullText);
                }
                else if (item.text) {
                    // Round Y coordinate to grouping tolerance (to handle slight misalignment of text rows)
                    const y = Math.round(item.y * 5).toString();
                    if (!lines[y])
                        lines[y] = [];
                    lines[y].push({ text: item.text, x: item.x });
                }
            });
        });
        // Extractors
        const clientNameMatch = text.match(/Nombre del Miembro\s*:\s*(.+)/i) || text.match(/Nombre\s*:\s*(.+)/i);
        const clientName = clientNameMatch ? clientNameMatch[1].trim() : 'Cliente Desconocido';
        const clientCodeMatch = text.match(/Número de Membres[ií!]a\s*:\s*(\d+)/i) || text.match(/Número del Miembro\s*:\s*(\d+)/i) || text.match(/Cód\.?\s*:\s*([A-Z0-9]+)/i);
        const clientCode = clientCodeMatch ? clientCodeMatch[1].trim() : '';
        const dateMatch = text.match(/Fecha de Emisi[oó]n\s*:\s*([\d-]+)/i) || text.match(/Fecha\s*:\s*([\d-]+)/i);
        const dateRaw = dateMatch ? dateMatch[1].trim() : '';
        const grandTotalMatch = text.match(/Gran Total\s*\(ARS\)\s*([\d.,]+)/i) || text.match(/Total\s*([\d.,]+)/i) || text.match(/ARS\s*([\d.,]+)/i);
        const grandTotal = grandTotalMatch ? parseAmount(grandTotalMatch[1]) : 0;
        const subtotalMatch = text.match(/Total de Compra\s*\(ARS\)\s*([\d.,]+)/i) || text.match(/Subtotal\s*([\d.,]+)/i);
        const subtotal = subtotalMatch ? parseAmount(subtotalMatch[1]) : 0;
        const ivaTotalMatch = text.match(/Total IVA\s*\(ARS\)\s*([\d.,]+)/i) || text.match(/IVA\s*([\d.,]+)/i);
        const ivaTotal = ivaTotalMatch ? parseAmount(ivaTotalMatch[1]) : 0;
        // Regex for items
        // Code [space] Description [space] Qty [space] Unit Price [space] IVA% [space] Subtotal
        const itemRegex = /^([A-Z0-9]+)\s+(.+?)\s+(\d+)\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)(?:\s+([\d.,]+)\s+([\d.,]+))?$/gm;
        let match;
        const items = [];
        while ((match = itemRegex.exec(text)) !== null) {
            items.push({
                article_code: match[1].trim(),
                article_name: match[2].trim(),
                quantity: parseInt(match[3]),
                unit_price: parseAmount(match[4]),
                iva_rate: parseAmount(match[5]),
                subtotal: parseAmount(match[6])
            });
        }
        // Fallback lax regex layout if the tabular layout spacing shifts
        if (items.length === 0) {
            const fallbackRegex = /^([A-Z0-9]{3,8})\s+(.+?)\s+(\d{1,4})\s+([\d.,]{3,15})/gm;
            let fbMatch;
            while ((fbMatch = fallbackRegex.exec(text)) !== null) {
                if (fbMatch[2].includes("Nombre del Producto") || fbMatch[2].includes("Gran Total"))
                    continue;
                items.push({
                    article_code: fbMatch[1].trim(),
                    article_name: fbMatch[2].trim(),
                    quantity: parseInt(fbMatch[3]),
                    unit_price: parseAmount(fbMatch[4]),
                    iva_rate: 21,
                    subtotal: parseInt(fbMatch[3]) * parseAmount(fbMatch[4])
                });
            }
        }
        const empresaId = req.headers['x-empresa-id'] ? parseInt(req.headers['x-empresa-id']) : null;
        let condicionIva = 'Responsable Inscripto';
        if (empresaId) {
            const emp = yield (0, db_1.query)('SELECT condicion_iva FROM empresas WHERE id = $1', [empresaId]);
            if (emp.rows.length > 0 && emp.rows[0].condicion_iva) {
                condicionIva = emp.rows[0].condicion_iva;
            }
        }
        const calculatedSubtotal = subtotal || items.reduce((acc, i) => acc + (i.unit_price * i.quantity), 0);
        const calculatedIva = ivaTotal || items.reduce((acc, i) => acc + ((i.unit_price * i.quantity) * (i.iva_rate / 100)), 0);
        const calculatedTotal = grandTotal || items.reduce((acc, i) => acc + i.subtotal, 0);
        // Identificador Único: Búsqueda del código alfanumérico AR017-SC seguido de 14 dígitos
        // Limpiamos absolutamente todo lo que no sea letra o número para evitar espacios, saltos de linea, o caracteres invisibles del PDF.
        const cleanTextForId = text.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        // Ahora buscamos AR017SC (o variaciones) seguido de entre 5 y 20 números, para que no falle si le falta un dígito o si el "0" se leyó como "O".
        // Primero intentamos la búsqueda directa.
        let uniqueRefMatch = cleanTextForId.match(/(AR[0O]17S?C?\d{5,20})/);
        // Si no lo encuentra por letras pegadas, buscamos el prefijo AR017 en cualquier lado del texto sucio
        if (!uniqueRefMatch) {
            uniqueRefMatch = text.replace(/\s+/g, '').toUpperCase().match(/(AR017.*?SC\d{5,20})/);
        }
        const uniqueRef = uniqueRefMatch ? uniqueRefMatch[1] : null;
        let receiptId = `IMP-${clientCode || 'UNK'}-${dateRaw || 'NODATE'}-${calculatedTotal}`;
        if (uniqueRef) {
            // Extraer solo los números finales que vienen después del 017
            const justNumbers = uniqueRef.replace(/[^0-9]/g, '');
            // Eliminar el posible "017" si quedó pegado al principio
            const cleanDigits = justNumbers.startsWith('017') ? justNumbers.substring(3) : justNumbers;
            receiptId = `AR017-SC${cleanDigits}`;
        }
        res.json({
            success: true,
            data: {
                clientName,
                clientCode,
                date: dateRaw,
                condicionIva,
                receiptId,
                rawTextPreview: cleanTextForId.substring(0, 500), // Enviaremos una muestra del texto al frontend para depurar si falla
                subtotal: calculatedSubtotal,
                iva: calculatedIva,
                total: calculatedTotal,
                items
            }
        });
    }
    catch (e) {
        require('fs').writeFileSync('debug_pdf_error.log', e.stack || e.message);
        console.error('PARSE PDF ERROR:', e);
        res.status(500).json({ error: 'Error procesando el archivo PDF. ' + (e.message || '') });
    }
}));
exports.default = router;
