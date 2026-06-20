import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, X, Mail } from 'lucide-react';

interface PrintableInvoiceProps {
    saleId: number;
    onClose: () => void;
}

const PrintableInvoice = ({ saleId, onClose }: PrintableInvoiceProps) => {
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [emailing, setEmailing] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await api.get(`/sales/${saleId}`);
                setData(res.data);
            } catch (e) {
                console.error('Error fetching sale data for invoice:', e);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [saleId]);

    const handleSendEmail = async () => {
        if (!data.customer_email) return alert('El cliente no tiene un correo electrónico registrado.');
        setEmailing(true);
        try {
            await api.post(`/sales/${saleId}/email`);
            alert('Email enviado exitosamente.');
        } catch (e: any) {
            alert('Error al enviar el email.');
        } finally {
            setEmailing(false);
        }
    };

    if (loading) return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[5000] flex items-center justify-center">
            <div className="bg-white p-8 rounded-3xl flex flex-col items-center gap-4">
                <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                <p className="font-bold text-slate-800 uppercase tracking-widest text-xs">Preparando Documento...</p>
            </div>
        </div>
    );

    if (!data) return null;

    const qrData = data.afip_cae ? btoa(JSON.stringify({
        ver: 1,
        fecha: data.created_at.split('T')[0],
        cuit: parseInt((data.empresa_cuit || '').replace(/-/g, '') || '0'),
        ptoVta: data.afip_ptovta,
        tipoCmp: data.afip_tipocpbt,
        nroCmp: parseInt((data.docNumber || '').split('-')[2] || '0'),
        importe: data.total,
        moneda: "PES",
        ctz: 1,
        tipoDocRec: data.customer_taxid?.length === 11 ? 80 : 96,
        nroDocRec: parseInt(data.customer_taxid?.replace(/-/g, '') || '0'),
        tipoCodAut: "E",
        codAut: parseInt(data.afip_cae)
    })) : '';

    const qrUrl = `https://www.afip.gob.ar/fe/qr/?p=${qrData}`;

    const getTipoLabel = (tipo: number) => {
        switch (tipo) {
            case 1: return 'FACTURA A';
            case 6: return 'FACTURA B';
            case 11: return 'FACTURA C';
            case 2: return 'NOTA DE DÉBITO A';
            case 7: return 'NOTA DE DÉBITO B';
            case 12: return 'NOTA DE DÉBITO C';
            case 3: return 'NOTA DE CRÉDITO A';
            case 8: return 'NOTA DE CRÉDITO B';
            case 13: return 'NOTA DE CRÉDITO C';
            default: return data.docType === 'Electronic' ? 'FACTURA ELECTRÓNICA' : 'RECIBO INTERNO';
        }
    };

    const getLetra = (tipo: number) => {
        if ([1, 2, 3].includes(tipo)) return 'A';
        if ([6, 7, 8].includes(tipo)) return 'B';
        if ([11, 12, 13].includes(tipo)) return 'C';
        return 'X';
    };

    const getTipoCmpReferencia = (tipo: number) => {
        switch (tipo) {
            case 1: case 2: case 3: return 'Factura A';
            case 6: case 7: case 8: return 'Factura B';
            case 11: case 12: case 13: return 'Factura C';
            default: return 'Factura';
        }
    };

    const formatCUIT = (cuit: string) => {
        if (!cuit) return '';
        const cleaned = cuit.replace(/-/g, '');
        if (cleaned.length !== 11) return cuit;
        return `${cleaned.slice(0, 2)}-${cleaned.slice(2, 10)}-${cleaned.slice(10)}`;
    };

    const handlePrint = () => window.print();

    const isTypeA = [1, 2, 3].includes(data.afip_tipocpbt);
    const isNC = [3, 8, 13].includes(data.afip_tipocpbt);
    const isND = [2, 7, 12].includes(data.afip_tipocpbt);
    const badgeColor = isNC ? 'rose' : isND ? 'amber' : 'indigo';

    // Build IVA summary from items
    const ivaSummary: Record<number, { amount: number; desc: string }> = {};
    data.items?.forEach((item: any) => {
        let rate = 21;
        if (item.iva_name) {
            const match = item.iva_name.match(/(\d+\.?\d*)/);
            if (match) rate = parseFloat(match[1]);
        }
        const grossPrice = Number(item.price);
        const netPrice = grossPrice / (1 + rate / 100);
        const ivaPerUnit = grossPrice - netPrice;
        const totalIVA = ivaPerUnit * item.qty;
        if (!ivaSummary[rate]) ivaSummary[rate] = { amount: 0, desc: item.iva_name || `IVA ${rate}%` };
        ivaSummary[rate].amount += totalIVA;
    });

    return (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[5000] overflow-y-auto px-4 print:p-0 print:bg-white print:backdrop-blur-none">
            {/* Toolbar - Hidden on print */}
            <div className="max-w-[21cm] mx-auto mb-6 flex justify-between items-center print:hidden pt-4">
                <div className="flex gap-4 items-center">
                    <button onClick={onClose} className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-2xl transition">
                        <X size={20} />
                    </button>
                    <div className="text-white">
                        <h2 className="font-bold text-lg leading-tight uppercase tracking-tighter">Vista Previa</h2>
                        <p className="text-white/50 text-[10px] font-bold uppercase tracking-widest">{data.docNumber}</p>
                    </div>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={handleSendEmail}
                        disabled={emailing}
                        className="flex items-center gap-3 px-6 py-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase tracking-widest transition shadow-lg"
                    >
                        <Mail size={16} /> {emailing ? 'Enviando...' : 'Enviar Email'}
                    </button>
                    <button
                        onClick={handlePrint}
                        className="flex items-center gap-3 px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs uppercase tracking-widest transition shadow-lg"
                    >
                        <Printer size={16} /> Imprimir
                    </button>
                </div>
            </div>

            {/* A4 Paper */}
            <div id="printable-invoice" className="bg-white mx-auto shadow-2xl print:shadow-none w-[21cm] min-h-[29.7cm] flex flex-col text-slate-800 font-sans relative print:m-0">

                {/* ===== TOP STRIPE ===== */}
                <div className={`h-2 w-full ${isNC ? 'bg-rose-600' : isND ? 'bg-amber-500' : 'bg-indigo-600'}`} />

                {/* ===== HEADER ===== */}
                <div className="px-10 pt-8 pb-6 flex justify-between items-start border-b border-slate-200">
                    <div className="flex-1">
                        {data.empresa_logo_url ? (
                            <img src={data.empresa_logo_url} alt="Logo" className="h-14 object-contain mb-3" />
                        ) : (
                            <h1 className="text-xl font-bold text-slate-900 uppercase tracking-tight mb-1">{data.empresa_razon_social || data.empresa_name}</h1>
                        )}
                        <div className="text-[10px] text-slate-500 leading-relaxed space-y-0.5">
                            <p className="font-semibold text-slate-700">{data.empresa_razon_social || data.empresa_name}</p>
                            <p>{data.empresa_address || 'Sin dirección registrada'}</p>
                            <p className="font-medium text-slate-600">{data.empresa_condicion_iva || 'Responsable Inscripto'}</p>
                            <p>CUIT: {formatCUIT(data.empresa_cuit)}</p>
                            <p>IB: {data.empresa_iibb || 'Exento'} - Inicio: {data.empresa_inicio_actividades ? new Date(data.empresa_inicio_actividades).toLocaleDateString('es-AR') : '-'}</p>
                        </div>
                    </div>
                    <div className="text-right flex flex-col items-end">
                        <div className={`px-5 py-2 rounded-lg mb-3 ${isNC ? 'bg-rose-50 text-rose-700 border border-rose-200' : isND ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-indigo-50 text-indigo-700 border border-indigo-200'}`}>
                            <span className="text-xs font-bold uppercase tracking-widest">{getTipoLabel(data.afip_tipocpbt)}</span>
                        </div>
                        <div className="text-xs text-slate-500 space-y-1 text-right">
                            <p><span className="font-semibold text-slate-700">Punto de Venta:</span> {data.afip_ptovta?.toString().padStart(5, '0') || '00000'}</p>
                            <p><span className="font-semibold text-slate-700">Comp. Nro:</span> <span className="font-mono">{data.docNumber.split('-')[2] || '00000000'}</span></p>
                            <p><span className="font-semibold text-slate-700">Fecha Emisión:</span> {new Date(data.created_at).toLocaleDateString('es-AR')}</p>
                            <p><span className="font-semibold text-slate-700">CUIT:</span> {formatCUIT(data.empresa_cuit)}</p>
                        </div>
                    </div>
                </div>

                {/* ===== RECEIVER ===== */}
                <div className="px-10 py-5 bg-slate-50 border-b border-slate-200">
                    <div className="grid grid-cols-2 gap-8 text-xs">
                        <div className="space-y-1">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Datos del Cliente</span>
                            <p className="font-semibold text-slate-800">{data.customer_name || 'CONSUMIDOR FINAL'}</p>
                            <p className="text-slate-500">{data.customer_address || '-'}</p>
                        </div>
                        <div className="space-y-1">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400 block mb-1">Información Fiscal</span>
                            <p><span className="font-medium text-slate-600">CUIT/DNI:</span> <span className="font-semibold">{data.customer_taxid || '0'}</span></p>
                            <p><span className="font-medium text-slate-600">Cond. IVA:</span> <span className="font-semibold uppercase">{data.customer_ivacondition || 'Consumidor Final'}</span></p>
                        </div>
                    </div>
                </div>

                {/* ===== ITEMS TABLE ===== */}
                <div className="flex-1 px-10 pt-6">
                    <table className="w-full text-xs border-collapse">
                        <thead>
                            <tr className="border-b-2 border-slate-800">
                                <th className="pb-3 text-left text-[9px] font-bold uppercase tracking-widest text-slate-500">Descripción</th>
                                <th className="pb-3 text-center text-[9px] font-bold uppercase tracking-widest text-slate-500 w-16">Cant.</th>
                                {isTypeA ? (
                                    <>
                                        <th className="pb-3 text-right text-[9px] font-bold uppercase tracking-widest text-slate-500 w-28">Precio Neto</th>
                                        <th className="pb-3 text-center text-[9px] font-bold uppercase tracking-widest text-slate-500 w-14">IVA</th>
                                        <th className="pb-3 text-right text-[9px] font-bold uppercase tracking-widest text-slate-500 w-28">Subtotal Neto</th>
                                    </>
                                ) : (
                                    <>
                                        <th className="pb-3 text-right text-[9px] font-bold uppercase tracking-widest text-slate-500 w-28">P. Unitario</th>
                                        <th className="pb-3 text-right text-[9px] font-bold uppercase tracking-widest text-slate-500 w-28">Subtotal</th>
                                    </>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.items?.map((item: any, idx: number) => {
                                let ivaRate = 21;
                                if (item.iva_name) {
                                    const match = item.iva_name.match(/(\d+\.?\d*)/);
                                    if (match) ivaRate = parseFloat(match[1]);
                                }
                                const grossPrice = Number(item.price);
                                const netPrice = grossPrice / (1 + ivaRate / 100);
                                const netSubtotal = netPrice * item.qty;
                                const grossSubtotal = grossPrice * item.qty;
                                return (
                                    <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                                        <td className="py-3 pr-4">
                                            <p className="font-medium text-slate-800">{item.description || item.article_name}</p>
                                        </td>
                                        <td className="py-3 text-center font-medium text-slate-600">{item.qty}</td>
                                        <td className="py-3 text-right font-mono text-slate-700">${(isTypeA ? netPrice : grossPrice).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
                                        {isTypeA && (
                                            <td className="py-3 text-center text-[10px] font-semibold text-slate-400">{ivaRate}%</td>
                                        )}
                                        <td className="py-3 text-right font-semibold font-mono text-slate-900">${(isTypeA ? netSubtotal : grossSubtotal).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* ===== TOTALS + FOOTER ===== */}
                <div className="mt-8 border-t-2 border-slate-800">
                    <div className="flex">
                        {/* Left: Notas */}
                        <div className="flex-1 px-10 py-6 space-y-3">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Notas</span>
                            <div className="text-[10px] text-slate-600 leading-relaxed">
                                {data.parent_sale_docnumber && (
                                    <p className="mb-2 italic border-l-2 border-slate-300 pl-3">
                                        Ajuste sobre {getTipoCmpReferencia(data.afip_tipocpbt)} N° {data.parent_sale_docnumber} del {new Date(data.parent_sale_date).toLocaleDateString('es-AR')}.
                                    </p>
                                )}
                                {data.notes && <div className="whitespace-pre-line mb-2">{data.notes}</div>}
                            </div>
                            <div className="pt-2 border-t border-slate-100">
                                <span className="text-[9px] font-bold uppercase text-slate-400 block mb-0.5">Condiciones de Venta</span>
                                <span className="font-semibold text-slate-700 uppercase text-xs">{data.payment_method || 'CONTADO'}</span>
                            </div>
                            {data.pagos_aplicados && data.pagos_aplicados.length > 0 && (
                                <div className="pt-2">
                                    <span className="text-[9px] font-bold uppercase text-slate-400 block mb-1">Pagos Aplicados</span>
                                    <ul className="space-y-1">
                                        {data.pagos_aplicados.map((pago: any) => (
                                            <li key={pago.id} className="flex gap-3 text-[10px]">
                                                <span className="text-slate-400">{new Date(pago.created_at).toLocaleDateString('es-AR')}</span>
                                                <span className="text-slate-600">{pago.concepto || 'Abono'}</span>
                                                <span className="font-mono font-semibold ml-auto">${Number(pago.monto).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>

                        {/* Right: Totals */}
                        <div className="w-72 bg-slate-900 px-8 py-6 space-y-3">
                            {isTypeA ? (
                                <>
                                    <div className="flex justify-between text-[11px]">
                                        <span className="text-slate-400 font-medium uppercase tracking-wider text-[9px]">Importe Neto Gravado</span>
                                        <span className="font-mono font-bold text-white">${Number(data.subtotal || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                                    </div>
                                    {Object.values(ivaSummary).map((ivaRow, i) => (
                                        <div key={i} className="flex justify-between text-[11px]">
                                            <span className="text-blue-400 font-medium uppercase tracking-wider text-[9px]">{ivaRow.desc}</span>
                                            <span className="font-mono font-bold text-blue-300">${ivaRow.amount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                                        </div>
                                    ))}
                                </>
                            ) : (
                                <div className="flex justify-between text-[11px]">
                                    <span className="text-slate-400 font-medium uppercase tracking-wider text-[9px]">Subtotal (IVA Incl.)</span>
                                    <span className="font-mono font-bold text-white">${Number(data.total).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                                </div>
                            )}
                            <div className="border-t border-white/20 pt-4 mt-2">
                                <div className="flex justify-between items-center">
                                    <span className="text-indigo-400 font-bold uppercase tracking-wider text-[10px]">Importe Total</span>
                                    <span className="text-xl font-bold font-mono text-white">${Number(data.total).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                                </div>
                            </div>
                            {(Number(data.total) - Number(data.total_pagado)) > 0 && (
                                <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
                                    <div className="flex justify-between text-[11px]">
                                        <span className="text-emerald-400 font-medium text-[9px] uppercase tracking-wider">Pagado</span>
                                        <span className="font-mono font-bold text-emerald-300">${Number(data.total_pagado).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                                    </div>
                                    <div className="flex justify-between text-[11px]">
                                        <span className="text-amber-400 font-medium text-[9px] uppercase tracking-wider">Saldo Pendiente</span>
                                        <span className="font-mono font-bold text-amber-300">${(Number(data.total) - Number(data.total_pagado)).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* ===== CAE / QR FOOTER ===== */}
                <div className="px-10 py-6 flex justify-between items-center border-t border-slate-200 mt-auto">
                    <div className="flex items-center gap-6">
                        {data.afip_cae && (
                            <div className="bg-white p-1.5 border border-slate-200 rounded">
                                <QRCodeSVG value={qrUrl} size={70} />
                            </div>
                        )}
                        {data.afip_cae ? (
                            <div className="space-y-0.5">
                                <p className="text-[10px]"><span className="font-bold text-slate-500 uppercase tracking-wider">CAE N°:</span> <span className="font-mono font-bold text-slate-800">{data.afip_cae}</span></p>
                                <p className="text-[10px]"><span className="font-bold text-slate-500 uppercase tracking-wider">Vto. CAE:</span> <span className="font-semibold text-slate-600">{data.afip_cae_vto ? new Date(data.afip_cae_vto).toLocaleDateString('es-AR') : '-'}</span></p>
                                <p className="text-[9px] text-slate-400 italic mt-1">Comprobante Autorizado por AFIP</p>
                            </div>
                        ) : (
                            <p className="text-[10px] text-slate-400 font-semibold italic">Documento no fiscal - Solo para uso interno</p>
                        )}
                    </div>
                    <div className="text-right">
                        <img src="/logo-senda.png" alt="Senda POS" className="h-4 object-contain ml-auto mb-1 opacity-30" />
                        <p className="text-[7px] font-bold text-slate-300 uppercase tracking-widest">Generado por Senda POS</p>
                    </div>
                </div>

                {/* ===== BOTTOM STRIPE ===== */}
                <div className={`h-2 w-full ${isNC ? 'bg-rose-600' : isND ? 'bg-amber-500' : 'bg-indigo-600'}`} />
            </div>

            <style dangerouslySetInnerHTML={{
                __html: `
                @media print {
                    body { margin: 0; padding: 0; background: white; }
                    body * { visibility: hidden; }
                    #printable-invoice, #printable-invoice * { visibility: visible; }
                    #printable-invoice {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 21cm;
                        min-height: 29.7cm;
                        margin: 0;
                        padding: 0;
                    }
                    @page {
                        size: A4;
                        margin: 0;
                    }
                }
            ` }} />
        </div>
    );
};

export default PrintableInvoice;
