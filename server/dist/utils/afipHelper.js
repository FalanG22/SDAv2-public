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
exports.createElectronicInvoice = exports.getAfipInstance = void 0;
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
// POLYFILL FOR ARCASDK BUG: fs.promises.constants is undefined in Node.js
if (!fs_1.default.promises.constants) {
    fs_1.default.promises.constants = fs_1.default.constants;
}
const db_1 = require("../db");
const core_1 = require("@arcasdk/core");
const getAfipInstance = (empresaId) => __awaiter(void 0, void 0, void 0, function* () {
    // Get empresa_id from parameter or query database
    let configResult;
    if (empresaId) {
        configResult = yield (0, db_1.query)('SELECT * FROM afip_config WHERE empresa_id = $1 AND is_active = true LIMIT 1', [empresaId]);
    }
    // Fallback? NO. Multi-tenant must be explicit.
    if (!configResult || configResult.rows.length === 0) {
        throw new Error('Configuración de AFIP no encontrada para esta empresa. Por favor, inicialice la configuración en el panel de administrador.');
    }
    if (configResult.rows.length === 0) {
        console.error('[AFIP HELPER] Error: No se encontró registro en afip_config.');
        throw new Error('Configuración de AFIP no encontrada. Por favor, inicialice la configuración.');
    }
    const config = configResult.rows[0];
    // Normalize field names (handle both 'cuit' and 'CUIT' column names)
    const cuitValue = config.cuit || config.CUIT || '';
    const certValue = config.cert || config.CERT || '';
    const keyValue = config.key || config.KEY || '';
    const ptoVtaValue = config.pto_vta || config.ptoVta || 1;
    const envValue = config.environment || 'development';
    console.log('[AFIP HELPER] Usando configuración:', {
        empresa_id: config.empresa_id,
        cuit: cuitValue ? '*** PRESENTE ***' : 'FALTANTE',
        pto_vta: ptoVtaValue,
        environment: envValue,
        is_active: config.is_active,
        has_cert: !!certValue,
        has_key: !!keyValue
    });
    if (!config.is_active) {
        console.error('[AFIP HELPER] Error: Configuración INACTIVA.');
        throw new Error('La facturación electrónica está desactivada.');
    }
    if (!cuitValue) {
        throw new Error('El CUIT no está configurado en este certificado.');
    }
    if (!certValue) {
        throw new Error('El certificado (.crt) no está cargado en este certificado.');
    }
    if (!keyValue) {
        throw new Error('La llave privada (.key) no está cargada en este certificado.');
    }
    const normalizeCuit = (cuit) => parseInt(cuit.replace(/-/g, ''));
    const cuitNumber = normalizeCuit(cuitValue);
    if (isNaN(cuitNumber)) {
        throw new Error(`CUIT inválido en configuración: ${cuitValue}`);
    }
    const normalizePem = (pem, type) => {
        if (!pem)
            return '';
        let content = pem.trim()
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '')
            .replace(/-----BEGIN.*?-----/g, '')
            .replace(/-----END.*?-----/g, '')
            .replace(/\s+/g, '');
        const lines = content.match(/.{1,64}/g) || [];
        return `-----BEGIN ${type}-----\n${lines.join('\n')}\n-----END ${type}-----`;
    };
    const cleanCert = normalizePem(certValue, 'CERTIFICATE');
    const cleanKey = normalizePem(keyValue, 'PRIVATE KEY');
    console.log('[AFIP HELPER] Cert length:', cleanCert.length);
    console.log('[AFIP HELPER] Key length:', cleanKey.length);
    if (cleanCert.length < 100) {
        throw new Error('El certificado cargado parece estar incompleto o corrupto.');
    }
    if (cleanKey.length < 100) {
        throw new Error('La llave privada cargada parece estar incompleta o corrupta.');
    }
    // Use stable cache path in project directory with empresa_id subfolder
    const ticketPath = path_1.default.join(process.cwd(), 'afip_tickets', `empresa_${config.empresa_id}`);
    console.log('[AFIP HELPER] Ticket path:', ticketPath);
    if (!fs_1.default.existsSync(ticketPath)) {
        fs_1.default.mkdirSync(ticketPath, { recursive: true });
        console.log('[AFIP HELPER] Created ticket directory');
    }
    console.log('[AFIP HELPER] Production:', envValue === 'production');
    return {
        afip: new core_1.Arca({
            cuit: cuitNumber,
            cert: cleanCert,
            key: cleanKey,
            production: envValue === 'production',
            ticketPath: ticketPath
        }),
        config: Object.assign(Object.assign({}, config), { CUIT: cuitValue, pto_vta: parseInt(String(ptoVtaValue)) || 1, environment: envValue })
    };
});
exports.getAfipInstance = getAfipInstance;
const createElectronicInvoice = (saleData) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
    const tipoComprobante = saleData.tipoComprobante || 6;
    console.log(`[AFIP] Getting fresh instance for empresa ${saleData.empresaId}...`);
    const { afip, config } = yield (0, exports.getAfipInstance)(saleData.empresaId);
    // Wait for SDK to handle ticket
    yield new Promise(resolve => setTimeout(resolve, 2000));
    console.log('[AFIP] getLastVoucher...');
    let lastVoucher;
    try {
        const lastVoucherRes = yield afip.electronicBillingService.getLastVoucher(config.pto_vta, tipoComprobante);
        lastVoucher = typeof lastVoucherRes === 'object' ? (lastVoucherRes.cbteNro || 0) : (lastVoucherRes || 0);
    }
    catch (e) {
        console.error('[AFIP] getLastVoucher error:', e.message);
        if (((_a = e.message) === null || _a === void 0 ? void 0 : _a.includes('Zero length BigInteger')) || ((_b = e.message) === null || _b === void 0 ? void 0 : _b.includes('wsaaext'))) {
            throw new Error('Su certificado de homologación (Testing) de AFIP aún no ha sido vinculado al servicio "wsfe" en la página de AFIP, o los servidores de pruebas de AFIP están temporalmente caídos. Por favor, DESACTIVE "Factura Electrónica" en el menú de Cobro y guarde la venta como Recibo Interno para continuar probando el sistema.');
        }
        throw new Error(`Error de comunicación con AFIP al obtener último comprobante: ${e.message}`);
    }
    console.log('[AFIP] Last Voucher:', lastVoucher);
    const nextVoucher = parseInt(lastVoucher) + 1;
    const date = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const docTipo = parseInt(saleData.docTipo) || 99;
    // AFIP Rule: If DocTipo is 99 (Consumidor Final), DocNro MUST be 0
    let docNro = parseInt(saleData.docNro) || 0;
    if (docTipo === 99) {
        docNro = 0;
    }
    const round = (num) => Math.round(num * 100) / 100;
    // Build IVA Array
    let afipIvaArray = [];
    if (saleData.ivaArray && Array.isArray(saleData.ivaArray)) {
        afipIvaArray = saleData.ivaArray.map((item) => ({
            Id: item.id || 5, // Default 21%
            BaseImp: round(item.baseImp),
            Importe: round(item.importe)
        }));
    }
    else {
        // Fallback to single 21% rate if no array provided
        afipIvaArray = [
            { Id: 5, BaseImp: round(saleData.subtotal || saleData.total), Importe: round(saleData.iva || 0) }
        ];
    }
    // Mapear CondicionIVAReceptorId según condición IVA del cliente
    const ivaCond = (saleData.ivacondition || '').trim().toLowerCase();
    let condicionIVAReceptorId = 5; // Default: Consumidor Final
    if (ivaCond.includes('responsable inscripto')) {
        condicionIVAReceptorId = 1;
    }
    else if (ivaCond.includes('monotributista') || ivaCond.includes('monotributo') || ivaCond.includes('no inscripto')) {
        condicionIVAReceptorId = 2;
    }
    else if (ivaCond.includes('exento')) {
        condicionIVAReceptorId = 3;
    }
    // Factura C (tipo 11) no admite discriminación de IVA
    const esFacturaC = tipoComprobante === 11;
    const impIVA = esFacturaC ? 0 : round(saleData.iva || 0);
    const impNeto = round(esFacturaC ? saleData.total : (saleData.subtotal || saleData.total));
    const data = {
        CantReg: 1,
        PtoVta: config.pto_vta,
        CbteTipo: tipoComprobante,
        Concepto: 1,
        DocTipo: docTipo,
        DocNro: docNro,
        CbteDesde: nextVoucher,
        CbteHasta: nextVoucher,
        CbteFch: date,
        ImpTotal: round(saleData.total),
        ImpTotConc: 0,
        ImpNeto: impNeto,
        ImpOpEx: 0,
        ImpIVA: impIVA,
        ImpTrib: 0,
        MonId: 'PES',
        MonCotiz: 1,
        CondicionIVAReceptorId: condicionIVAReceptorId
    };
    // Solo enviar IVA si no es Factura C
    if (!esFacturaC) {
        data.Iva = afipIvaArray;
    }
    // Agregar comprobante asociado (Requerido para NC y ND)
    if (saleData.cbtesAsoc && Array.isArray(saleData.cbtesAsoc) && saleData.cbtesAsoc.length > 0) {
        data.CbtesAsoc = saleData.cbtesAsoc;
    }
    console.log('[AFIP] createVoucher...', { PtoVta: config.pto_vta, CbteTipo: tipoComprobante, total: data.ImpTotal, DocNro: docNro, CbtesAsoc: data.CbtesAsoc });
    try {
        const res = yield afip.electronicBillingService.createVoucher(data);
        console.log('[AFIP] Respuesta completa:', JSON.stringify(res));
        if (!res)
            throw new Error('AFIP no devolvió respuesta');
        // Check if we have a CAE. If not, it's a rejection.
        const cae = res.cae || res.CAE;
        const vto = res.caeFchVto || res.CAEFchVto;
        if (!cae) {
            // Extract errors from the response object
            let errorMsg = 'La factura fue rechazada por AFIP por un error técnico.';
            // 1. Check main Errors
            const errors = ((_d = (_c = res.response) === null || _c === void 0 ? void 0 : _c.Errors) === null || _d === void 0 ? void 0 : _d.Err) || ((_e = res.Errors) === null || _e === void 0 ? void 0 : _e.Err);
            // 2. Check Detail Observations (Common for validation rejections)
            const obsDet = (_k = (_j = (_h = (_g = (_f = res.response) === null || _f === void 0 ? void 0 : _f.FeDetResp) === null || _g === void 0 ? void 0 : _g.FECAEDetResponse) === null || _h === void 0 ? void 0 : _h[0]) === null || _j === void 0 ? void 0 : _j.Observaciones) === null || _k === void 0 ? void 0 : _k.Obs;
            // 3. Check General Observations
            const obsGen = (_m = (_l = res.response) === null || _l === void 0 ? void 0 : _l.Observations) === null || _m === void 0 ? void 0 : _m.Obs;
            if (errors && Array.isArray(errors) && errors.length > 0) {
                errorMsg = errors.map((e) => `${e.Msg} (Código: ${e.Code})`).join(' | ');
            }
            else if (obsDet && Array.isArray(obsDet) && obsDet.length > 0) {
                errorMsg = obsDet.map((o) => `${o.Msg} (Código: ${o.Code})`).join(' | ');
            }
            else if (obsGen) {
                const obs = obsGen;
                errorMsg = Array.isArray(obs) ? obs.map((o) => o.Msg).join(' | ') : obs.Msg;
            }
            throw new Error(errorMsg);
        }
        return {
            cae: cae,
            vencimiento: vto,
            voucherNumber: nextVoucher,
            pto_vta: config.pto_vta || 1
        };
    }
    catch (err) {
        console.error('[AFIP] createVoucher error:', err.message);
        throw new Error(err.message || 'Error desconocido al crear comprobante en AFIP');
    }
});
exports.createElectronicInvoice = createElectronicInvoice;
