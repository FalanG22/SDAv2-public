import fs from 'fs';
const path = 'c:/APP/TALLECOLOR/client/src/components/ArticleList.tsx';
let content = fs.readFileSync(path, 'utf8');

// Update main list row price logic to use avg/range and correct fallbacks- LSP 2026
content = content.replace(
    /let effectiveCost = costRepo;/g,
    "let effectiveCost = Number(a.avg_repo_variant || costRepo);"
);

content = content.replace(
    /const listPrice = effectiveCost \* landedMultiplier \* \(1 \+ markup \/ 100\);/g,
    "const listPrice = effectiveCost * landedMultiplier * (1 + markup / 100);\n                                 const hasPriceRange = a.min_variant_price > 0 && a.max_variant_price > 0 && a.min_variant_price !== a.max_variant_price;"
);

content = content.replace(
    /<span className="font-mono text-sm font-black text-blue-700">\{fmtCost\(listPrice\)\}<\/span>/g,
    `<span className="font-mono text-sm font-black text-blue-700">
                                                     {hasPriceRange ? \`\${fmtCost(a.min_variant_price)} - \${fmtCost(a.max_variant_price)}\` : fmtCost(listPrice)}
                                                 </span>`
);

fs.writeFileSync(path, content, 'utf8');
console.log('SUCCESS');
