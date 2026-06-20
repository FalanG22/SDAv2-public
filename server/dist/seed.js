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
exports.seed = void 0;
const db_1 = require("./db");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const seed = () => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    try {
        console.log('Seeding Database (Unified Multitenant Schema)...');
        // 0. Empresa por defecto
        console.log('Seeding Default Empresa...');
        const empresaCheck = yield (0, db_1.query)('SELECT id FROM empresas WHERE id = 1');
        if (((_a = empresaCheck.rowCount) !== null && _a !== void 0 ? _a : 0) === 0) {
            yield (0, db_1.query)(`INSERT INTO empresas (id, name, razon_social, cuit, is_active) 
                 VALUES (1, 'TalleColor Demo', 'TalleColor S.A.', '30-12345678-9', true)`);
        }
        const empresaId = 1;
        // 0b. Usuarios (Admin por defecto)
        console.log('Seeding Users...');
        const adminCheck = yield (0, db_1.query)('SELECT ID FROM Users WHERE Username = $1', ['admin']);
        if (((_b = adminCheck.rowCount) !== null && _b !== void 0 ? _b : 0) === 0) {
            const hash = yield bcryptjs_1.default.hash('admin123', 10);
            yield (0, db_1.query)('INSERT INTO Users (Username, PasswordHash, Role, RealName, empresa_id) VALUES ($1, $2, $3, $4, $5)', ['admin', hash, 'SUPERADMIN', 'Administrador Global', empresaId]);
        }
        // 0c. Depósito Principal (requerido para crear artículos)
        console.log('Seeding Default Warehouse...');
        const whCheck = yield (0, db_1.query)(`SELECT id FROM warehouses WHERE empresa_id = $1 AND name = 'Depósito Principal' LIMIT 1`, [empresaId]);
        if (((_c = whCheck.rowCount) !== null && _c !== void 0 ? _c : 0) === 0) {
            yield (0, db_1.query)(`INSERT INTO warehouses (empresa_id, name, type, is_default, has_bins, pto_vta_remito, uses_wms) 
                 VALUES ($1, 'Depósito Principal', 'PT', true, false, 1, true)`, [empresaId]);
        }
        // 1. Taxonomias (IVA, Unidades de Medida y Categorías)
        console.log('Seeding Taxonomies...');
        const taxonomies = [
            { type: 'Brand', name: 'Standard' },
            { type: 'Family', name: 'General' },
            // ─── UNIDADES DE MEDIDA STANDARD ERP ───
            // Peso / Masa
            { type: 'Unit', name: 'Kilogramo' },
            { type: 'Unit', name: 'Gramo' },
            { type: 'Unit', name: 'Tonelada' },
            { type: 'Unit', name: 'Miligramo' },
            { type: 'Unit', name: 'Libra' },
            { type: 'Unit', name: 'Onza' },
            // Volumen / Capacidad
            { type: 'Unit', name: 'Litro' },
            { type: 'Unit', name: 'Mililitro' },
            { type: 'Unit', name: 'Centilitro' },
            { type: 'Unit', name: 'Metro Cúbico' },
            { type: 'Unit', name: 'Galón' },
            // Longitud
            { type: 'Unit', name: 'Metro' },
            { type: 'Unit', name: 'Centímetro' },
            { type: 'Unit', name: 'Milímetro' },
            { type: 'Unit', name: 'Kilómetro' },
            // Superficie / Área
            { type: 'Unit', name: 'Metro Cuadrado' },
            { type: 'Unit', name: 'Centímetro Cuadrado' },
            { type: 'Unit', name: 'Hectárea' },
            // Tiempo
            { type: 'Unit', name: 'Hora' },
            { type: 'Unit', name: 'Minuto' },
            { type: 'Unit', name: 'Día' },
            // Cantidad / Empaque
            { type: 'Unit', name: 'Unidad' },
            { type: 'Unit', name: 'Par' },
            { type: 'Unit', name: 'Docena' },
            { type: 'Unit', name: 'Ciento' },
            { type: 'Unit', name: 'Millar' },
            { type: 'Unit', name: 'Juego' },
            { type: 'Unit', name: 'Rollo' },
            { type: 'Unit', name: 'Envase' },
            { type: 'Unit', name: 'Bolsa' },
            { type: 'Unit', name: 'Caja' },
            { type: 'Unit', name: 'Paquete' },
            { type: 'Unit', name: 'Frasco' },
            { type: 'Unit', name: 'Lata' },
            { type: 'Unit', name: 'Bidón' },
            { type: 'Unit', name: 'Tambor' },
            { type: 'Unit', name: 'Pallet' },
            { type: 'Unit', name: 'Bulto' },
            { type: 'Unit', name: 'Sobre' },
            { type: 'Unit', name: 'Pliego' },
            { type: 'Unit', name: 'Resma' },
            // Servicios / Otros
            { type: 'Unit', name: 'Servicio' },
            { type: 'Unit', name: 'Global' },
            { type: 'Unit', name: 'Lote' },
            // IVA
            { type: 'IVA', name: 'Gravado 21.00 %' },
            { type: 'IVA', name: 'Gravado 10.50 %' },
            { type: 'IVA', name: 'Exento' }
        ];
        for (const t of taxonomies) {
            yield (0, db_1.query)('INSERT INTO Taxonomies (empresa_id, Type, Name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [empresaId, t.type, t.name]);
        }
        // 1b. Proveedores
        console.log('Seeding Providers...');
        yield (0, db_1.query)(`INSERT INTO Providers (empresa_id, TaxID, Name, LegalName, IVACondition, Address) 
                     VALUES ($1, '30-11223344-5', 'Proveedor Demo', 'DEMO SA', 'Responsable Inscripto', 'Calle Falsa 123') 
                     ON CONFLICT DO NOTHING`, [empresaId]);
        // 2. Paletas de Colores
        console.log('Seeding Paletas...');
        yield (0, db_1.query)(`INSERT INTO Paletas_Colores (ID, empresa_id, Nombre) VALUES 
            (1, $1, 'Primarios')
            ON CONFLICT DO NOTHING`, [empresaId]);
        // 3. Colores
        const colors = [
            { paletaId: 1, code: 'BLA', name: 'Blanco', hex: '#FFFFFF' },
            { paletaId: 1, code: 'NEG', name: 'Negro', hex: '#000000' },
            { paletaId: 1, code: 'ROJ', name: 'Rojo', hex: '#FF0000' }
        ];
        for (const c of colors) {
            yield (0, db_1.query)(`INSERT INTO Colors (empresa_id, PaletaID, Code, Name, HexValue) VALUES ($1, $2, $3, $4, $5) 
                 ON CONFLICT DO NOTHING`, [empresaId, c.paletaId, c.code, c.name, c.hex]);
        }
        // 4. Curvas de Talles
        console.log('Seeding Curvas...');
        yield (0, db_1.query)(`INSERT INTO Curvas_Talles (ID, empresa_id, Nombre) VALUES 
            (1, $1, 'Standard Adulto')
            ON CONFLICT DO NOTHING`, [empresaId]);
        // 5. Talles
        const sizes = [
            { gridId: 1, code: 'S', order: 1 },
            { gridId: 1, code: 'M', order: 2 },
            { gridId: 1, code: 'L', order: 3 },
            { gridId: 1, code: 'XL', order: 4 }
        ];
        for (const s of sizes) {
            yield (0, db_1.query)(`INSERT INTO Sizes (empresa_id, GridID, Code, SortOrder) VALUES ($1, $2, $3, $4)
                 ON CONFLICT DO NOTHING`, [empresaId, s.gridId, s.code, s.order]);
        }
        // 6. Clientes y POS
        console.log('Seeding POS data...');
        const customerCheck = yield (0, db_1.query)(`SELECT ID FROM Customers WHERE TaxID = '20-11111111-2' AND empresa_id = $1`, [empresaId]);
        if (((_d = customerCheck.rowCount) !== null && _d !== void 0 ? _d : 0) === 0) {
            yield (0, db_1.query)(`INSERT INTO Customers (empresa_id, TaxID, Name, LegalName, IVACondition) 
                         VALUES ($1, '20-11111111-2', 'Consumidor Final', 'CONSUMIDOR FINAL', 'Consumidor Final')`, [empresaId]);
        }
        // 7. Reset Sequences
        console.log('Resetting sequences...');
        const tables = [
            { table: 'empresas', seq: 'empresas_id_seq' },
            { table: 'Taxonomies', seq: 'taxonomies_id_seq' },
            { table: 'Providers', seq: 'providers_id_seq' },
            { table: 'Paletas_Colores', seq: 'paletas_colores_id_seq' },
            { table: 'Colors', seq: 'colors_id_seq' },
            { table: 'Curvas_Talles', seq: 'curvas_talles_id_seq' },
            { table: 'Sizes', seq: 'sizes_id_seq' },
            { table: 'Users', seq: 'users_id_seq' },
            { table: 'Customers', seq: 'customers_id_seq' },
            { table: 'Articles', seq: 'articles_id_seq' },
            { table: 'Variants', seq: 'variants_id_seq' }
        ];
        for (const t of tables) {
            try {
                yield (0, db_1.query)(`SELECT setval($1, COALESCE((SELECT MAX(id) FROM ${t.table}), 1), true)`, [t.seq]);
            }
            catch (seqErr) {
                // Ignore sequence errors
            }
        }
        console.log('Seeding Complete Successfully.');
    }
    catch (err) {
        console.error('Seeding Failed:', err);
        throw err;
    }
});
exports.seed = seed;
