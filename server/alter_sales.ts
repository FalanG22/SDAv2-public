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
        await client.query('ALTER TABLE sales ADD COLUMN parent_sale_id INTEGER REFERENCES sales(id)');
        console.log("Column parent_sale_id added successfully");
    } catch (e: any) {
        if (e.code === '42701') console.log("Column already exists");
        else console.error(e.message);
    }
    await client.end();
}
run();
