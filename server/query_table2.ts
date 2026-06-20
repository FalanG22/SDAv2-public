import { query } from './src/db';
import * as fs from 'fs';

async function listColumns() {
    try {
        const resV = await query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'variants'`);
        const resI = await query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'inputs'`);
        const resA = await query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'articles'`);
        
        fs.writeFileSync('cols.json', JSON.stringify({
            variants: resV.rows.map(x=>x.column_name),
            inputs: resI.rows.map(x=>x.column_name),
            articles: resA.rows.map(x=>x.column_name)
        }, null, 2));
    } catch(e) {
        console.error(e);
    }
}
listColumns();
