const fs = require('fs');
const filePath = 'c:\\APP\\TALLECOLOR\\client\\src\\components\\StockMovements.tsx';
let content = fs.readFileSync(filePath, 'utf8');

const startMarker = '<div className="p-8 space-y-8 overflow-visible max-h-[70vh]">';
const endMarker = 'export default StockMovements;';

const newModalContent = `<div className="p-8 space-y-8 overflow-y-auto max-h-[70vh] custom-scrollbar">
                            {!selectedAdjustItem ? (
                                <div className="space-y-2 relative z-[100]" style={{ minHeight: '300px' }}>
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest block">Buscar Artículo o Insumo</label>
                                    <div className="relative">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                        <input 
                                            type="text" 
                                            className="w-full pl-12 pr-4 py-4 bg-slate-50 border-2 border-slate-100 rounded-2xl outline-none focus:border-indigo-500 focus:bg-white transition-all text-sm font-bold shadow-inner"
                                            placeholder="Escriba SKU, nombre o código..."
                                            value={adjustSearch}
                                            onChange={e => handleAdjustSearch(e.target.value)}
                                        />
                                        {adjustResults.length > 0 && (
                                            <div className="absolute top-[110%] left-0 w-full bg-white border border-slate-100 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)] rounded-2xl overflow-hidden z-[200]" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                                {adjustResults.map(r => (
                                                    <button 
                                                        key={\`\${r.itemType}-\${r.id}\`}
                                                        onClick={() => { setSelectedAdjustItem(r); setAdjustResults([]); setAdjustSearch(''); }}
                                                        className="w-full text-left px-6 py-4 hover:bg-indigo-50 flex items-center justify-between border-b border-slate-50 last:border-none transition-colors"
                                                    >
                                                        <div>
                                                            <p className="text-sm font-black text-slate-700">{r.name}</p>
                                                            <div className="flex items-center gap-2 mt-1">
                                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{r.sku || 'S/N'}</span>
                                                                <span className={\`text-[8px] font-black uppercase px-1.5 py-0.5 rounded \${r.itemType === 'VARIANT' ? 'bg-indigo-100 text-indigo-600' : 'bg-emerald-100 text-emerald-600'}\`}>
                                                                    {r.itemType === 'VARIANT' ? 'PT/SE' : 'Insumo'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-[9px] uppercase font-bold text-slate-400 mb-0.5">Stock Sistémico</p>
                                                            <p className="text-sm font-black text-slate-800">{Number(r.itemType === 'VARIANT' ? r.stock_available : r.stockquantity).toLocaleString('es-AR')}</p>
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-6 animate-in slide-in-from-right-4 duration-500">
                                    {/* SELECCIONADO HEADER */}
                                    <div className="bg-slate-50 border-2 border-slate-100 rounded-[2rem] p-6 relative">
                                        <button onClick={() => setSelectedAdjustItem(null)} className="absolute top-4 right-4 text-xs font-black text-indigo-500 hover:text-indigo-700 uppercase tracking-widest">Cambiar</button>
                                        <p className={\`text-[10px] uppercase font-black tracking-widest text-slate-400 mb-1\`}>Ítem Seleccionado</p>
                                        <div className="flex items-center gap-3">
                                            <div className={\`p-3 rounded-2xl \${selectedAdjustItem.itemType === 'VARIANT' ? 'bg-indigo-100 text-indigo-600' : 'bg-emerald-100 text-emerald-600'}\`}>
                                                <Package size={24} />
                                            </div>
                                            <div>
                                                <p className="text-lg font-black text-slate-800 leading-tight">{selectedAdjustItem.name}</p>
                                                <p className="text-xs font-bold text-slate-500 mt-1">{selectedAdjustItem.sku || 'Sin SKU'}</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* STOCK OVERVIEW CARDS */}
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-slate-900 text-white rounded-[2rem] p-6 shadow-xl relative overflow-hidden group">
                                            <div className="absolute -right-4 -bottom-4 text-white/5 group-hover:scale-110 transition-transform duration-500">
                                                <Package size={80} />
                                            </div>
                                            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-indigo-300 mb-1">Stock Sistémico Global</p>
                                            <p className="text-3xl font-black font-mono">
                                                {Number(selectedAdjustItem.itemType === 'VARIANT' ? selectedAdjustItem.stock_available : selectedAdjustItem.stockquantity).toLocaleString('es-AR')}
                                            </p>
                                        </div>
                                        <div className="bg-white border-2 border-indigo-100 rounded-[2rem] p-6 shadow-sm flex flex-col justify-center">
                                            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400 mb-1">
                                                {isTransferMode ? 'Stock en Depósito Origen' : 'Stock en Depósito Selec.'}
                                            </p>
                                            <p className="text-3xl font-black font-mono text-indigo-600">
                                                {selectedWarehouseId ? 
                                                    Number(itemLocations.find(l => l.warehouse_id.toString() === selectedWarehouseId)?.stock_quantity || 0).toLocaleString('es-AR') : 
                                                    '0,00'
                                                }
                                            </p>
                                        </div>
                                    </div>

                                    {/* SELECCIÓN DE DEPÓSITO (ORIGEN O AJUSTE) */}
                                    <div className={\`\${isTransferMode ? 'bg-amber-50 border-amber-100' : 'bg-indigo-50 border-indigo-100'} border-2 rounded-[2.5rem] p-6 animate-in fade-in duration-300\`}>
                                        <p className={\`text-[10px] font-black \${isTransferMode ? 'text-amber-600' : 'text-indigo-600'} uppercase tracking-widest mb-4 flex items-center gap-2\`}>
                                            <LayoutGrid size={16} /> {isTransferMode ? '1. Seleccione Depósito de Origen' : 'Depósito de Ajuste *'}
                                        </p>
                                        <div className="grid grid-cols-1 gap-2 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                                            {itemLocations.length > 0 ? itemLocations.map((loc, idx) => (
                                                <button
                                                    key={idx}
                                                    onClick={() => setSelectedWarehouseId(loc.warehouse_id.toString())}
                                                    className={\`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-center justify-between \${
                                                        selectedWarehouseId === loc.warehouse_id.toString()
                                                            ? \`\${isTransferMode ? 'border-amber-400 bg-amber-100 shadow-md' : 'border-indigo-400 bg-indigo-100 shadow-md'} scale-[1.01]\`
                                                            : 'border-white bg-white hover:border-slate-100'
                                                    }\`}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div className={\`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black \${selectedWarehouseId === loc.warehouse_id.toString() ? 'bg-white text-slate-800' : 'bg-slate-50 text-slate-400'}\`}>
                                                            {loc.warehouse_type.substring(0, 2).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <p className="text-[11px] font-black text-slate-700">{loc.warehouse_name}</p>
                                                            <p className="text-[9px] font-bold text-slate-400">Stock Actual: {Number(loc.stock_quantity).toLocaleString('es-AR')}</p>
                                                        </div>
                                                    </div>
                                                    {selectedWarehouseId === loc.warehouse_id.toString() && (
                                                        <div className={\`w-2 h-2 rounded-full \${isTransferMode ? 'bg-amber-500' : 'bg-indigo-500'} animate-pulse\`} />
                                                    )}
                                                </button>
                                            )) : (
                                                <div className="py-4 text-center text-slate-400 text-xs font-bold italic">
                                                    No se encontró stock en ningún depósito. 
                                                    {!isTransferMode && (
                                                        <button onClick={() => setShowLocationSelector(true)} className="ml-2 text-indigo-500 underline">Seleccionar manual</button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* TRANSFER DESTINATION SELECTOR */}
                                    {isTransferMode && (
                                        <div className="bg-emerald-50 border-2 border-emerald-100 rounded-[2.5rem] p-6 animate-in slide-in-from-bottom-4 duration-500">
                                            <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <ArrowRightLeft size={16} /> 2. Seleccione Depósito de Destino
                                            </p>
                                            <select 
                                                className="w-full p-4 bg-white border-2 border-emerald-200 rounded-2xl text-sm font-bold focus:border-emerald-500 outline-none transition-all appearance-none cursor-pointer shadow-sm"
                                                value={selectedTargetWarehouseId}
                                                onChange={e => setSelectedTargetWarehouseId(e.target.value)}
                                            >
                                                <option value="">Destino del Stock...</option>
                                                {warehouses
                                                    .filter(w => w.id.toString() !== selectedWarehouseId)
                                                    .map((w: any) => (
                                                    <option key={w.id} value={w.id}>
                                                        {w.name} ({w.type})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {/* INPUT QUANTITY */}
                                    <div className="flex flex-col items-center gap-4">
                                        <div className="w-full max-w-xs space-y-2">
                                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] block text-center">
                                                {isTransferMode ? 'CANTIDAD A TRANSFERIR' : 'STOCK REAL FÍSICO'}
                                            </label>
                                            <input 
                                                type="number"
                                                placeholder="0"
                                                autoFocus
                                                className={\`w-full text-center text-5xl font-black font-mono py-6 bg-slate-50 border-2 border-slate-100 rounded-[2rem] outline-none focus:bg-white transition-all shadow-inner \${isTransferMode ? 'focus:border-emerald-500 text-emerald-600' : 'focus:border-indigo-500 text-indigo-600'}\`}
                                                value={realStockInput}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    if (isTransferMode && selectedWarehouseId) {
                                                        const sourceStock = itemLocations.find(l => l.warehouse_id.toString() === selectedWarehouseId)?.stock_quantity || 0;
                                                        if (Number(val) > Number(sourceStock)) return alert(\`No puede transferir más de \${sourceStock} unidades\`);
                                                    }
                                                    setRealStockInput(val);
                                                }}
                                            />
                                        </div>
                                    </div>

                                    {/* MOTIVOS Y NOTAS */}
                                    <div className="space-y-4 pt-4 border-t border-slate-100">
                                        {!isTransferMode && (
                                            <div>
                                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Motivo de Ajuste *</label>
                                                <select className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-bold text-sm outline-none focus:border-indigo-500" value={adjustReason} onChange={e => setAdjustReason(e.target.value)}>
                                                    <option value="Diferencia de Inventario">Diferencia de Inventario (Conteo)</option>
                                                    <option value="Merma no declarada">Merma / Scrap no declarado</option>
                                                    <option value="Rotura / Pérdida">Rotura / Pérdida</option>
                                                    <option value="Error de Despacho">Error de Remito/Despacho</option>
                                                    <option value="Otros">Otros</option>
                                                </select>
                                            </div>
                                        )}
                                        <div>
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">Notas {isTransferMode ? 'de Transferencia' : '(Opcional)'}</label>
                                            <input 
                                                type="text" 
                                                className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl p-4 font-bold text-sm outline-none focus:border-indigo-500"
                                                placeholder={isTransferMode ? "Ej: Movimiento para planta..." : "Ej: Encontrado en estantería B..."}
                                                value={adjustNotes}
                                                onChange={e => setAdjustNotes(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="px-8 py-6 border-t border-slate-50 flex items-center justify-between shrink-0">
                            <button onClick={() => setIsAdjustModalOpen(false)} className="px-6 py-3 text-sm font-black text-slate-400 hover:text-rose-500 uppercase tracking-widest transition-colors">Cancelar</button>
                            <button 
                                onClick={submitAdjustment}
                                disabled={!selectedAdjustItem || (isTransferMode && (!selectedWarehouseId || !selectedTargetWarehouseId || !realStockInput)) || (!isTransferMode && (!selectedWarehouseId || realStockInput === ''))}
                                className={\`px-10 py-4 \${isTransferMode ? 'bg-emerald-600 shadow-emerald-100' : 'bg-indigo-600 shadow-indigo-100'} text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:grayscale disabled:scale-100\`}
                            >
                                {isTransferMode ? 'PROCESAR TRANSFERENCIA' : 'APLICAR AJUSTE'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

`;

const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker);

if (startIndex === -1) {
    console.log('Start marker not found');
    process.exit(1);
}
if (endIndex === -1) {
    console.log('End marker not found');
    process.exit(1);
}

const newContent = content.substring(0, startIndex) + newModalContent + content.substring(endIndex);
fs.writeFileSync(filePath, newContent);
console.log('Successfully replaced modal content');
