import pool from './src/db';

async function checkIvaTaxonomies() {
    try {
        const res = await pool.query(`
            SELECT * FROM Taxonomies 
            WHERE Type = 'IVA'
        `);
        console.log('IVA Taxonomies:', res.rows);
    } catch (err) {
        console.error(err);
    } finally {
        pool.end();
    }
}

checkIvaTaxonomies();
