import { Client } from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const client = new Client({
    user: process.env.DB_USER || 'lsplacona',
    password: process.env.DB_PASSWORD || 'b1618Awj',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5433'),
    database: process.env.DB_NAME || 'tallecolor'
});

async function run() {
    await client.connect();
    try {
        await client.query(`UPDATE Sales SET DocNumber = 'NC-' || DocNumber WHERE afip_tipocpbt IN (3, 8, 13, 53) AND DocNumber NOT LIKE 'NC-%'`);
        await client.query(`UPDATE Sales SET DocNumber = 'ND-' || DocNumber WHERE afip_tipocpbt IN (2, 7, 12, 52) AND DocNumber NOT LIKE 'ND-%'`);
        console.log("Fixed old NC/ND records");
    } catch (e: any) {
        console.error(e.message);
    }
    await client.end();
}
run();
