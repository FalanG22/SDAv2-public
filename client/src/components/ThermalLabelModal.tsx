import React, { useEffect, useState } from 'react';
import { X, Printer } from 'lucide-react';
import Barcode from 'react-barcode';
import { QRCodeSVG } from 'qrcode.react';

interface LabelModalProps {
    isOpen: boolean;
    onClose: () => void;
    items: { sku: string; name: string; quantity: number; batchId?: string; targetWarehouse: string }[];
}

const ThermalLabelModal: React.FC<LabelModalProps> = ({ isOpen, onClose, items }) => {
    if (!isOpen || items.length === 0) return null;

    const printLabels = () => {
        window.print();
    };

    return (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm print:bg-white print:p-0">
            {/* VISTA PANTALLA */}
            <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col print:hidden">
                <div className="p-6 bg-slate-900 text-white flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <Printer size={24} />
                        <h2 className="text-xl font-bold uppercase tracking-tight">Impresión de Etiquetas</h2>
                    </div>
                    <button onClick={onClose} className="p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-all">
                        <X size={20} />
                    </button>
                </div>
                <div className="p-6 space-y-4">
                    <p className="text-sm font-bold text-slate-600 text-center">Se han detectado {items.length} artículos ingresados.</p>
                    
                    <div className="bg-slate-50 p-4 rounded-2xl flex flex-col gap-2 max-h-60 overflow-y-auto">
                        {items.map((it, idx) => (
                            <div key={idx} className="flex justify-between items-center text-xs font-bold p-2 bg-white rounded-xl shadow-sm border border-slate-100">
                                <span>{it.quantity}x {it.sku}</span>
                                <span className="px-2 py-1 bg-indigo-50 text-indigo-600 rounded uppercase text-[8px]">{it.targetWarehouse}</span>
                            </div>
                        ))}
                    </div>

                    <button onClick={printLabels} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 active:scale-95 transition-all text-sm tracking-widest uppercase flex items-center justify-center gap-2">
                        <Printer size={18} /> IMPRIMIR ZPL / PDF (50x30mm)
                    </button>
                </div>
            </div>

            {/* FORMATO DE ETIQUETA TERMICA 50x30mm (SOLO PRINT) */}
            {/* Unidades impresas por separado segun la cantidad */}
            <div className="hidden print:block w-[50mm] h-[30mm] overflow-hidden bg-white text-black p-1 m-0">
                {items.flatMap((item, itemIdx) => 
                    Array.from({ length: Math.min(item.quantity, 100) }).map((_, copyIdx) => (
                        <div key={`${itemIdx}-${copyIdx}`} className="w-[50mm] h-[30mm] flex flex-col justify-between" style={{ pageBreakAfter: 'always', margin: 0, padding: '2px' }}>
                            <div className="flex justify-between items-start w-full">
                                <div className="text-[6px] font-bold uppercase truncate max-w-[32mm] leading-none mb-0.5">{item.name}</div>
                                <div className="text-[5px] font-bold px-1 border border-black rounded uppercase leading-none">{item.targetWarehouse}</div>
                            </div>
                            
                            <div className="flex items-center justify-between w-full h-[15mm]">
                                <div className="flex-1 h-full flex flex-col justify-center items-center -ml-2">
                                    <Barcode 
                                        value={item.sku || '00000'} 
                                        width={1.2} 
                                        height={25} 
                                        fontSize={6}
                                        margin={0}
                                        background="transparent"
                                    />
                                </div>
                                <div className="w-[12mm] h-[12mm] shrink-0 border border-black p-0.5">
                                    <QRCodeSVG 
                                        value={`https://app.sendasoft.com/item/${item.sku}`} 
                                        size={40} 
                                    />
                                </div>
                            </div>

                            <div className="flex justify-between items-end w-full">
                                <span className="text-[5px] font-bold">Lote: {item.batchId || 'N/A'}</span>
                                <span className="text-[5px] font-bold">Q: 1 UND</span>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};

export default ThermalLabelModal;
