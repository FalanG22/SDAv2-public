import { query } from './src/db';

async function listColumns() {
    try {
        console.log("Columns of variants:");
        const resV = await query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'variants'`);
        console.log(resV.rows.map(x=>x.column_name).join(', '));
        
        console.log("Columns of inputs:");
        const resI = await query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'inputs'`);
        console.log(resI.rows.map(x=>x.column_name).join(', '));
        
        console.log("Columns of articles:");
        const resA = await query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'articles'`);
        console.log(resA.rows.map(x=>x.column_name).join(', '));
    } catch(e) {
        console.error(e);
    }
}
listColumns();
