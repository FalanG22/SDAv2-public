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
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = require("./db");
const seedCatalogs = () => __awaiter(void 0, void 0, void 0, function* () {
    console.log('Insertando catálogos...');
    yield (0, db_1.query)(`INSERT INTO ProviderClassifications (Name, Description) VALUES 
        ('Insumos', 'Proveedores de materia prima e insumos'),
        ('Servicios', 'Proveedores de servicios'),
        ('Manufactura', 'Proveedores de manufactura'),
        ('Logística', 'Proveedores de logística y transporte'),
        ('Tecnología', 'Proveedores de tecnología y software')
    ON CONFLICT (Name) DO NOTHING`);
    yield (0, db_1.query)(`INSERT INTO PaymentConditions (Name, Days, Description) VALUES 
        ('Contado', 0, 'Pago al momento de la entrega'),
        ('30 Días', 30, 'Pago a 30 días'),
        ('60 Días', 60, 'Pago a 60 días'),
        ('90 Días', 90, 'Pago a 90 días')
    ON CONFLICT (Name) DO NOTHING`);
    yield (0, db_1.query)(`INSERT INTO PriceLists (Name, Description) VALUES 
        ('Lista General', 'Lista de precios estándar'),
        ('Lista Premium', 'Lista de precios para clientes premium'),
        ('Lista Mayorista', 'Lista de precios mayoristas')
    ON CONFLICT (Name) DO NOTHING`);
    yield (0, db_1.query)(`INSERT INTO IVAConditions (Name, Description) VALUES 
        ('Responsable Inscripto', 'Responsable Inscripto ante IVA'),
        ('Monotributista', 'Monotributista'),
        ('Exento', 'Exento de IVA'),
        ('No Responsable', 'No responsable frente al IVA')
    ON CONFLICT (Name) DO NOTHING`);
    console.log('Catálogos insertados correctamente');
    process.exit(0);
});
seedCatalogs().catch(err => {
    console.error(err);
    process.exit(1);
});
