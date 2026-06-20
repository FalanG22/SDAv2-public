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
const pg_1 = require("pg");
const pool = new pg_1.Pool({
    user: 'lsplacona',
    host: 'localhost',
    database: 'tallecolor',
    password: 'b1618Awj',
    port: 5433
});
const alterProviders = () => __awaiter(void 0, void 0, void 0, function* () {
    console.log('Alterando tabla Providers...');
    const columns = [
        'ADD COLUMN IF NOT EXISTS AddressStreet VARCHAR(255)',
        'ADD COLUMN IF NOT EXISTS AddressNumber VARCHAR(20)',
        'ADD COLUMN IF NOT EXISTS AddressFloor VARCHAR(20)',
        'ADD COLUMN IF NOT EXISTS AddressDept VARCHAR(20)',
        'ADD COLUMN IF NOT EXISTS AddressCity VARCHAR(100)',
        'ADD COLUMN IF NOT EXISTS AddressPostalCode VARCHAR(20)',
        'ADD COLUMN IF NOT EXISTS AddressProvince VARCHAR(100)',
        'ADD COLUMN IF NOT EXISTS AddressCountry VARCHAR(100) DEFAULT \'Argentina\'',
        'ADD COLUMN IF NOT EXISTS Mobile VARCHAR(50)',
        'ADD COLUMN IF NOT EXISTS Website VARCHAR(255)',
        'ADD COLUMN IF NOT EXISTS Classification VARCHAR(50)',
        'ADD COLUMN IF NOT EXISTS PaymentCondition VARCHAR(50)',
        'ADD COLUMN IF NOT EXISTS PriceList VARCHAR(50)',
        'ADD COLUMN IF NOT EXISTS Logo VARCHAR(500)',
        'ADD COLUMN IF NOT EXISTS AnniversaryDate DATE',
        'ADD COLUMN IF NOT EXISTS Observations TEXT',
        'ADD COLUMN IF NOT EXISTS GrossIncome VARCHAR(50)',
        'ADD COLUMN IF NOT EXISTS Active BOOLEAN DEFAULT true',
        'ADD COLUMN IF NOT EXISTS Fax VARCHAR(50)',
        'ADD COLUMN IF NOT EXISTS UpdatedAt TIMESTAMP'
    ];
    for (const col of columns) {
        try {
            yield pool.query('ALTER TABLE Providers ' + col);
            console.log('OK:', col);
        }
        catch (e) {
            console.log('Error:', col, '-', e.message);
        }
    }
    // Create ProviderContacts table
    try {
        yield pool.query(`
            CREATE TABLE IF NOT EXISTS ProviderContacts (
                ID SERIAL PRIMARY KEY,
                ProviderID INTEGER NOT NULL REFERENCES Providers(ID) ON DELETE CASCADE,
                Name VARCHAR(255) NOT NULL,
                Phone VARCHAR(50),
                Email VARCHAR(255),
                Notes TEXT,
                CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('Tabla ProviderContacts creada');
    }
    catch (e) {
        console.log('Error ProviderContacts:', e.message);
    }
    // Create catalog tables
    const catalogs = [
        {
            name: 'ProviderClassifications',
            cols: 'ID SERIAL PRIMARY KEY, Name VARCHAR(100) NOT NULL UNIQUE, Description VARCHAR(255), Active BOOLEAN DEFAULT true'
        },
        {
            name: 'PaymentConditions',
            cols: 'ID SERIAL PRIMARY KEY, Name VARCHAR(100) NOT NULL UNIQUE, Days INTEGER, Description VARCHAR(255), Active BOOLEAN DEFAULT true'
        },
        {
            name: 'PriceLists',
            cols: 'ID SERIAL PRIMARY KEY, Name VARCHAR(100) NOT NULL UNIQUE, Description VARCHAR(255), Active BOOLEAN DEFAULT true'
        },
        {
            name: 'IVAConditions',
            cols: 'ID SERIAL PRIMARY KEY, Name VARCHAR(100) NOT NULL UNIQUE, Description VARCHAR(255), Active BOOLEAN DEFAULT true'
        }
    ];
    for (const cat of catalogs) {
        try {
            yield pool.query(`CREATE TABLE IF NOT EXISTS ${cat.name} (${cat.cols})`);
            console.log('Tabla', cat.name, 'creada');
        }
        catch (e) {
            console.log('Error', cat.name + ':', e.message);
        }
    }
    console.log('Proceso completado');
    pool.end();
});
alterProviders();
