const fs = require('fs');
const content = fs.readFileSync('c:\\APP\\TALLECOLOR\\client\\src\\components\\StockMovements.tsx', 'utf8');
const lines = content.split('\n');
console.log('Line 179 chars:', JSON.stringify(lines[178]));
