const fs = require('fs');
const filePath = 'c:\\APP\\TALLECOLOR\\client\\src\\components\\StockMovements.tsx';
let content = fs.readFileSync(filePath, 'utf8');

content = content.replace(/{Number\(m.quantity\).toLocaleString\(\)}/g, "{Number(m.quantity).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}");

fs.writeFileSync(filePath, content);
console.log('Successfully updated number formatting');
