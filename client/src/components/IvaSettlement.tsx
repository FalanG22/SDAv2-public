import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../services/api';
import { Calculator, TrendingUp, TrendingDown, Calendar, FileText, ArrowRight, CheckCircle2, AlertCircle, Download, FileSpreadsheet, LayoutGrid, Receipt, CreditCard } from 'lucide-react';
import * as XLSX from 'xlsx';

const IvaSettlement = () => {
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [year, setYear] = useState(new Date().getFullYear());
    const [report, setReport] = useState<any>(null);
    const [salesData, setSalesData] = useState<any[]>([]);
    const [purchasesData, setPurchasesData] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState('posicion');

    useEffect(() => {
        fetchReport();
    }, [month, year]);

    const fetchReport = async () => {
        setLoading(true);
        try {
            const [resPosition, resSales, resPurchases] = await Promise.all([
                api.get(`/purchases/iva-settlement?month=${month}&year=${year}`),
                api.get(`/purchases/iva-sales?month=${month}&year=${year}`),
                api.get(`/purchases/iva-purchases?month=${month}&year=${year}`)
            ]);
            setReport(resPosition.data);
            setSalesData(resSales.data);
            setPurchasesData(resPurchases.data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const exportToExcel = (data: any[], type: 'Ventas' | 'Compras') => {
        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, `IVA ${type}`);
        XLSX.writeFile(workbook, `Libro_IVA_${type}_${month}_${year}.xlsx`);
    };

    const exportToTxt = (data: any[], type: 'Ventas' | 'Compras') => {
        // Implementación básica de exportación TXT separada por barras para AFIP (Libro IVA Digital)
        const lines = data.map(row => {
            const d = new Date(row.fecha);
            const fechaStr = `${d.getFullYear()}${(d.getMonth() + 1).toString().padStart(2, '0')}${d.getDate().toString().padStart(2, '0')}`;
            return `${fechaStr}|${row.tipo_comprobante}|${row.numero_comprobante}|${row.cliente_cuit || row.proveedor_cuit}|${row.cliente_nombre || row.proveedor_nombre}|${row.neto_gravado}|${row.no_gravado}|${row.iva_facturado || row.iva_credito}|${row.percepciones}|${row.total}`;
        });
        const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `AFIP_IVA_${type}_${month}_${year}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
    };

    const months = [
        "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
        "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];

    return (
        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-bold text-gray-800 flex items-center gap-3">
                        <Calculator size={20} className="text-emerald-600" /> Liquidación Mensual de IVA
                    </h1>
                    <p className="text-gray-400 text-xs font-medium mt-0.5">Determinación de débito vs crédito fiscal</p>
                </div>

                <div className="flex bg-white p-1.5 rounded-xl shadow-sm border border-slate-100 gap-2">
                    <select
                        className="bg-slate-50 border-none rounded-lg px-3 py-1.5 font-bold text-slate-700 outline-none"
                        value={month}
                        onChange={e => setMonth(Number(e.target.value))}
                    >
                        {months.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
                    </select>
                    <select
                        className="bg-slate-50 border-none rounded-lg px-3 py-1.5 font-bold text-slate-700 outline-none"
                        value={year}
                        onChange={e => setYear(Number(e.target.value))}
                    >
                        {[2023, 2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                </div>
            </header>

            {/* NAVEGACIÓN DE PESTAÑAS (CENTRO FISCAL) */}
            <div className="flex overflow-x-auto gap-4 border-b border-slate-200 pb-2 custom-scrollbar">
                {[
                    { id: 'posicion', label: 'Posición Mensual', icon: LayoutGrid },
                    { id: 'ventas', label: 'Libro IVA Ventas', icon: Receipt },
                    { id: 'compras', label: 'Libro IVA Compras', icon: CreditCard },
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all whitespace-nowrap ${
                            activeTab === tab.id 
                                ? 'bg-slate-900 text-white shadow-lg shadow-slate-200' 
                                : 'bg-white text-slate-500 hover:bg-slate-50 border border-slate-200'
                        }`}
                    >
                        <tab.icon size={16} /> {tab.label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="h-96 flex flex-col items-center justify-center gap-4 text-slate-300">
                    <div className="w-12 h-12 border-4 border-slate-100 border-t-emerald-500 rounded-full animate-spin"></div>
                    <span className="font-bold uppercase tracking-widest text-[10px]">Calculando Posición...</span>
                </div>
            ) : report ? (
                <>
                {/* 1. TAB: POSICION MENSUAL */}
                {activeTab === 'posicion' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 animate-in fade-in slide-in-from-bottom-2">
                        {/* VENTAS / DÉBITO */}
                    <div className="bg-white rounded-2xl p-5 shadow-xl shadow-slate-200/50 border border-slate-100 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 p-5 opacity-5 group-hover:opacity-10 transition-opacity">
                            <TrendingUp size={80} className="text-blue-600" />
                        </div>
                        <div className="flex items-center gap-3 mb-5">
                            <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
                                <TrendingUp size={16} />
                            </div>
                            <span className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Ventas (Débito)</span>
                        </div>
                        <div className="space-y-4 relative z-10">
                            <div>
                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Neto Gravado</span>
                                <span className="text-base font-bold text-slate-800 font-mono italic">${report.ventas.neto.toLocaleString()}</span>
                            </div>
                            <div className="pt-4 border-t border-slate-50">
                                <span className="text-[10px] font-bold text-blue-500 block mb-1">DÉBITO FISCAL</span>
                                <span className="text-xl font-bold text-blue-600 font-mono tracking-tighter">${report.ventas.debitoFiscal.toLocaleString()}</span>
                            </div>
                        </div>
                    </div>

                    {/* COMPRAS / CRÉDITO */}
                    <div className="bg-white rounded-2xl p-5 shadow-xl shadow-slate-200/50 border border-slate-100 relative overflow-hidden group">
                        <div className="absolute top-0 right-0 p-5 opacity-5 group-hover:opacity-10 transition-opacity">
                            <TrendingDown size={80} className="text-orange-600" />
                        </div>
                        <div className="flex items-center gap-3 mb-5">
                            <div className="w-9 h-9 bg-orange-50 text-orange-600 rounded-lg flex items-center justify-center">
                                <TrendingDown size={16} />
                            </div>
                            <span className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Compras (Crédito)</span>
                        </div>
                        <div className="space-y-4 relative z-10">
                            <div>
                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Neto Gravado</span>
                                <span className="text-base font-bold text-slate-800 font-mono italic">${report.compras.neto.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                                <div>
                                    <span className="text-[9px] font-bold text-slate-400 block mb-1 uppercase">Crédito IVA</span>
                                    <span className="text-sm font-bold text-slate-700 font-mono">${report.compras.creditoFiscal.toLocaleString()}</span>
                                </div>
                                <div>
                                    <span className="text-[9px] font-bold text-slate-400 block mb-1 uppercase">Percepciones</span>
                                    <span className="text-sm font-bold text-slate-700 font-mono">${report.compras.percepciones.toLocaleString()}</span>
                                </div>
                            </div>
                            <div className="pt-4 border-t border-slate-50">
                                <span className="text-[10px] font-bold text-orange-500 block mb-1 uppercase">TOTAL CRÉDITOS</span>
                                <span className="text-xl font-bold text-orange-600 font-mono tracking-tighter">
                                    ${(report.compras.creditoFiscal + report.compras.percepciones).toLocaleString()}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* RESULTADO FINAL */}
                    <div className={`rounded-2xl p-5 shadow-2xl relative overflow-hidden group border-4 ${report.resultado.tipo === 'A PAGAR'
                            ? 'bg-slate-900 border-red-500/20 text-white'
                            : 'bg-emerald-900 border-emerald-400/20 text-white'
                        }`}>
                        <div className="absolute -bottom-6 -right-6 opacity-10 group-hover:scale-110 transition-transform duration-1000">
                            {report.resultado.tipo === 'A PAGAR' ? <AlertCircle size={120} /> : <CheckCircle2 size={120} />}
                        </div>

                        <div className="flex items-center gap-3 mb-5">
                            <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${report.resultado.tipo === 'A PAGAR' ? 'bg-red-500/20 text-red-400' : 'bg-emerald-400/20 text-emerald-400'
                                }`}>
                                <FileText size={16} />
                            </div>
                            <span className="text-xs font-bold uppercase tracking-[0.2em] opacity-50">Posición Mensual</span>
                        </div>

                        <div className="space-y-5 relative z-10">
                            <div>
                                <h3 className={`text-xs font-bold uppercase tracking-widest mb-2 ${report.resultado.tipo === 'A PAGAR' ? 'text-red-400' : 'text-emerald-400'
                                    }`}>
                                    {report.resultado.tipo}
                                </h3>
                                <div className="text-3xl font-bold font-mono tracking-tighter">
                                    ${report.resultado.monto.toLocaleString()}
                                </div>
                            </div>

                            <p className="text-xs font-medium opacity-70 leading-relaxed">
                                {report.resultado.mensaje}
                            </p>

                            <button 
                                onClick={() => window.print()}
                                className={`w-full py-3 rounded-xl font-bold text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${report.resultado.tipo === 'A PAGAR'
                                    ? 'bg-red-500 hover:bg-red-600 shadow-lg shadow-red-900/50'
                                    : 'bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-900/50'
                                }`}>
                                DESCARGAR REPORTE (PDF) <ArrowRight size={14} />
                            </button>
                        </div>
                    </div>

                    {/* RESUMEN DE COMPROBANTES - Pie de reporte */}
                    <div className="lg:col-span-3 bg-white rounded-xl p-4 border border-slate-100 flex flex-wrap gap-5 items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-9 h-9 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400">
                                <Calendar size={18} />
                            </div>
                            <div>
                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Período Seleccionado</div>
                                <div className="text-sm font-bold text-slate-800 uppercase">{months[month - 1]} {year}</div>
                            </div>
                        </div>

                        <div className="flex gap-8">
                            <div className="text-center">
                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Alicuota Promedio</div>
                                <div className="text-sm font-bold text-slate-800">21.0%</div>
                            </div>
                            <div className="text-center border-l border-slate-100 pl-8 font-bold">
                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 text-slate-400">Estado de Cierre</div>
                                <div className="text-[10px] px-3 py-1 bg-amber-50 text-amber-600 rounded-full">BORRADOR</div>
                            </div>
                        </div>
                    </div>

                    {/* --- PRINTABLE VIEW (A4 PDF) --- */}
                    {createPortal(
                        <div id="printable-iva-report" className="hidden print:block w-full text-black bg-white font-sans absolute top-0 left-0 m-0 p-0 z-[9999]">
                            <style type="text/css" media="print">
                                {`
                                    @page { size: A4 portrait; margin: 1.5cm; }
                                    #root { display: none !important; }
                                    body { 
                                        background: white !important; 
                                        margin: 0 !important; 
                                        padding: 0 !important; 
                                        -webkit-print-color-adjust: exact; 
                                        print-color-adjust: exact; 
                                    }
                                    .print-page-content {
                                        width: 100%;
                                        box-sizing: border-box;
                                    }
                                `}
                            </style>

                            <div className="print-page-content">
                                {/* Header */}
                                <div className="border-b-[3px] border-black pb-4 mb-8 flex justify-between items-end">
                                    <div>
                                        <h1 className="text-3xl font-bold uppercase tracking-tighter">Liquidación de IVA</h1>
                                        <p className="text-sm font-bold mt-1 text-gray-600">Período: {months[month - 1]} {year}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">Fecha de Generación</p>
                                        <p className="text-sm font-bold leading-tight uppercase">{new Date().toLocaleDateString()}</p>
                                    </div>
                                </div>

                                {/* Body */}
                                <div className="grid grid-cols-2 gap-8 mb-8">
                                    {/* Débito */}
                                    <div className="border-2 border-gray-200 p-6 rounded-xl">
                                        <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500 mb-6 border-b border-gray-200 pb-2">Ventas (Débito Fiscal)</h2>
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-end">
                                                <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Neto Gravado</span>
                                                <span className="text-lg font-bold">${report.ventas.neto.toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between items-end pt-4 border-t border-gray-200">
                                                <span className="text-sm font-bold uppercase tracking-widest text-gray-800">Total Débito</span>
                                                <span className="text-2xl font-bold">${report.ventas.debitoFiscal.toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Crédito */}
                                    <div className="border-2 border-gray-200 p-6 rounded-xl">
                                        <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500 mb-6 border-b border-gray-200 pb-2">Compras (Crédito Fiscal)</h2>
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-end">
                                                <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Neto Gravado</span>
                                                <span className="text-lg font-bold">${report.compras.neto.toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between items-end">
                                                <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Percepciones</span>
                                                <span className="text-lg font-bold">${report.compras.percepciones.toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between items-end pt-4 border-t border-gray-200">
                                                <span className="text-sm font-bold uppercase tracking-widest text-gray-800">Total Crédito</span>
                                                <span className="text-2xl font-bold">${(report.compras.creditoFiscal + report.compras.percepciones).toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Posicion */}
                                <div className={`border-[3px] p-8 rounded-2xl ${report.resultado.tipo === 'A PAGAR' ? 'border-red-600 bg-red-50 text-red-900' : 'border-emerald-600 bg-emerald-50 text-emerald-900'}`}>
                                    <div className="text-center">
                                        <h3 className={`text-sm font-bold uppercase tracking-[0.3em] mb-4 ${report.resultado.tipo === 'A PAGAR' ? 'text-red-600' : 'text-emerald-600'}`}>
                                            Posición Mensual: {report.resultado.tipo}
                                        </h3>
                                        <div className={`text-5xl font-bold font-mono tracking-tighter ${report.resultado.tipo === 'A PAGAR' ? 'text-red-700' : 'text-emerald-700'}`}>
                                            ${report.resultado.monto.toLocaleString()}
                                        </div>
                                        <p className="text-sm font-medium opacity-70 mt-4 leading-relaxed max-w-lg mx-auto">
                                            {report.resultado.mensaje}
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-16 pt-8 border-t border-gray-200 text-center text-[9px] text-gray-400 font-bold uppercase tracking-widest">
                                    Documento Contable • SendaSoft ERP
                                </div>
                            </div>
                        </div>,
                        document.body
                    )}

                </div>
                )}

                {/* 2. TAB: LIBRO IVA VENTAS */}
                {activeTab === 'ventas' && (
                    <div className="bg-white rounded-2xl p-5 shadow-xl shadow-slate-200/50 border border-slate-100 animate-in fade-in slide-in-from-right-4">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Libro IVA Ventas - {months[month-1]} {year}</h2>
                            <div className="flex gap-2">
                                <button onClick={() => exportToTxt(salesData, 'Ventas')} className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all">
                                    <Download size={12} /> AFIP TXT
                                </button>
                                <button onClick={() => exportToExcel(salesData, 'Ventas')} className="px-3 py-1.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white rounded-lg text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all">
                                    <FileSpreadsheet size={12} /> EXCEL
                                </button>
                            </div>
                        </div>
                        <div className="overflow-x-auto rounded-xl border border-slate-100">
                            <table className="w-full text-left text-xs whitespace-nowrap">
                                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-widest text-[9px]">
                                    <tr>
                                        <th className="p-3">Fecha</th>
                                        <th className="p-3">Comprobante</th>
                                        <th className="p-3">Nro</th>
                                        <th className="p-3">Cliente / Razón Social</th>
                                        <th className="p-3">CUIT</th>
                                        <th className="p-3 text-right">Neto Gravado</th>
                                        <th className="p-3 text-right">IVA Facturado</th>
                                        <th className="p-3 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                    {salesData.length === 0 ? (
                                        <tr><td colSpan={8} className="p-5 text-center text-slate-400 italic">No hay comprobantes de venta en este período.</td></tr>
                                    ) : salesData.map((row, i) => (
                                        <tr key={i} className="hover:bg-slate-50/50">
                                            <td className="p-3 text-slate-600 font-bold text-[10px]">{new Date(row.fecha).toLocaleDateString('es-AR')}</td>
                                            <td className="p-3 font-bold">{row.tipo_comprobante}</td>
                                            <td className="p-3 text-slate-500 text-[10px]">{row.numero_comprobante}</td>
                                            <td className="p-3 font-bold truncate max-w-[200px] text-[10px]" title={row.cliente_nombre}>{row.cliente_nombre}</td>
                                            <td className="p-3 text-slate-500 text-[10px]">{row.cliente_cuit}</td>
                                            <td className="p-3 text-right font-mono font-bold text-[10px]">${Number(row.neto_gravado).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                            <td className="p-3 text-right font-mono font-bold text-blue-600 text-[10px]">${Number(row.iva_facturado).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                            <td className="p-3 text-right font-mono font-bold text-[10px]">${Number(row.total).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* 3. TAB: LIBRO IVA COMPRAS */}
                {activeTab === 'compras' && (
                    <div className="bg-white rounded-2xl p-5 shadow-xl shadow-slate-200/50 border border-slate-100 animate-in fade-in slide-in-from-right-4">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-widest">Libro IVA Compras - {months[month-1]} {year}</h2>
                            <div className="flex gap-2">
                                <button onClick={() => exportToTxt(purchasesData, 'Compras')} className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all">
                                    <Download size={12} /> AFIP TXT
                                </button>
                                <button onClick={() => exportToExcel(purchasesData, 'Compras')} className="px-3 py-1.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white rounded-lg text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all">
                                    <FileSpreadsheet size={12} /> EXCEL
                                </button>
                            </div>
                        </div>
                        <div className="overflow-x-auto rounded-xl border border-slate-100">
                            <table className="w-full text-left text-xs whitespace-nowrap">
                                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-widest text-[9px]">
                                    <tr>
                                        <th className="p-3">Fecha</th>
                                        <th className="p-3">Comprobante</th>
                                        <th className="p-3">Nro</th>
                                        <th className="p-3">Proveedor / Razón Social</th>
                                        <th className="p-3">CUIT</th>
                                        <th className="p-3 text-right">Neto Gravado</th>
                                        <th className="p-3 text-right">IVA Crédito</th>
                                        <th className="p-3 text-right">Percepciones</th>
                                        <th className="p-3 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                    {purchasesData.length === 0 ? (
                                        <tr><td colSpan={9} className="p-5 text-center text-slate-400 italic">No hay facturas de compra en este período.</td></tr>
                                    ) : purchasesData.map((row, i) => (
                                        <tr key={i} className="hover:bg-slate-50/50">
                                            <td className="p-3 text-slate-600 font-bold text-[10px]">{new Date(row.fecha).toLocaleDateString('es-AR')}</td>
                                            <td className="p-3 font-bold">{row.tipo_comprobante}</td>
                                            <td className="p-3 text-slate-500 text-[10px]">{row.numero_comprobante}</td>
                                            <td className="p-3 font-bold truncate max-w-[200px] text-[10px]" title={row.proveedor_nombre}>{row.proveedor_nombre}</td>
                                            <td className="p-3 text-slate-500 text-[10px]">{row.proveedor_cuit}</td>
                                            <td className="p-3 text-right font-mono font-bold text-[10px]">${Number(row.neto_gravado).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                            <td className="p-3 text-right font-mono font-bold text-orange-600 text-[10px]">${Number(row.iva_credito).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                            <td className="p-3 text-right font-mono font-bold text-slate-500 text-[10px]">${Number(row.percepciones).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                            <td className="p-3 text-right font-mono font-bold text-[10px]">${Number(row.total).toLocaleString('es-AR', {minimumFractionDigits:2})}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
                </>
            ) : (
                <div className="text-center p-12 text-slate-400 text-sm">No se pudo cargar el reporte. Verifique la conexión con el servidor.</div>
            )}
        </div>
    );
};

export default IvaSettlement;

