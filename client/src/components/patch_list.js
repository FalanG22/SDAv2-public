import fs from 'fs';
const path = 'c:/APP/TALLECOLOR/client/src/components/ArticleList.tsx';
let content = fs.readFileSync(path, 'utf8');

// Simplified search and replace using unique snippets
// We use regex to be less sensitive to whitespace
content = content.replace(
    /const landedMultiplier = Number\(a\.landed_cost_coefficient \|\| 1\.0\);/g,
    "" // Cleanup previous failed attempts if any
);

content = content.replace(
    /const markup = Number\(a\.markup \|\| 0\);\s*const base = a\.cost_base \|\| 'Reposicion';/g,
    "const markup = Number(a.markup || 0);\n                                 const base = a.cost_base || 'Reposicion';\n                                 const landedMultiplier = Number(a.landed_cost_coefficient || 1.0);"
);

content = content.replace(
    /const listPrice = effectiveCost \* \(1 \+ markup \/ 100\);/g,
    "const listPrice = effectiveCost * landedMultiplier * (1 + markup / 100);"
);

// Detail Modal
content = content.replace(
    /let vCost = Number\(v\.production_cost \|\| selectedArticleFull\.last_buy_cost \|\| 0\);/g,
    "const landedMult = Number(selectedArticleFull.landed_cost_coefficient || 1.0);\n                                                                 let vCost = Number(v.costo_reposicion || v.cost || 0) || Number(v.production_cost || 0) || Number(selectedArticleFull.last_buy_cost || 0);"
);

content = content.replace(
    /if \(base === 'CPP'\) vCost = Number\(v\.costo_promedio \|\| vCost\);/g,
    "if (base === 'CPP') vCost = Number(v.costo_promedio || 0) || vCost;"
);

content = content.replace(
    /if \(base === 'UltimaCompra'\) vCost = Number\(v\.costo_ultima_compra \|\| vCost\);/g,
    "if (base === 'UltimaCompra') vCost = Number(v.costo_ultima_compra || 0) || vCost;\n                                                                 return fmtCost(vCost * landedMult);"
);

// Modal Price section
content = content.replace(
    /let vCost = Number\(v\.production_cost \|\| 0\) \|\| Number\(selectedArticleFull\.last_buy_cost \|\| 0\);/g,
    "const landedMult = Number(selectedArticleFull.landed_cost_coefficient || 1.0);\n                                                                 let vCost = Number(v.costo_reposicion || v.cost || 0) || Number(v.production_cost || 0) || Number(selectedArticleFull.last_buy_cost || 0);"
);

content = content.replace(
    /if \(base === 'CPP'\) vCost = Number\(v\.costo_promedio \|\| 0\) \|\| Number\(vCost \|\| 0\);/g,
    "if (base === 'CPP') vCost = Number(v.costo_promedio || 0) || vCost;"
);

content = content.replace(
    /if \(base === 'UltimaCompra'\) vCost = Number\(v\.costo_ultima_compra \|\| 0\) \|\| Number\(vCost \|\| 0\);/g,
    "if (base === 'UltimaCompra') vCost = Number(v.costo_ultima_compra || 0) || vCost;"
);

content = content.replace(
    /const vMarkup = Number\(selectedArticleFull\.markup \|\| 0\);\s*return fmtCost\(vCost \* \(1 \+ vMarkup \/ 100\)\);/g,
    "const vMarkup = Number(selectedArticleFull.markup || 0);\n                                                                 return fmtCost(vCost * landedMult * (1 + vMarkup / 100));"
);

fs.writeFileSync(path, content, 'utf8');
console.log('SUCCESS');
