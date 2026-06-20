import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Printer, Loader2, CheckCircle2, History, Search, Calendar, Filter, ChevronLeft, ChevronRight, ChevronDown, Eye, CreditCard, User, Tag, Clock, Package, List, RefreshCw, DollarSign, FileText } from 'lucide-react';
import PrintableInvoice from './PrintableInvoice';
import { extractRows } from '../services/api';

interface Sale {
  id: number;
  docType: string;
  docNumber: string;
  total: number;
  status: string;
  created_at: string;
  customer_name?: string;
  salesperson_name?: string;
  afip_cae?: string;
  afip_cae_vto?: string;
  afip_ptovta?: number;
  afip_tipocpbt?: number;
  parent_sale_id?: number | null;
  parentDocNumber?: string;
  childNotes?: any[];
}

interface SaleDetail extends Sale {
  items: any[];
  customer_taxid?: string;
  subtotal?: number;
  iva?: number;
  child_notes?: any[];
  childNotes?: any[];
  payment_method?: string;
}

export default function SalesHistory() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [selectedSale, setSelectedSale] = useState<SaleDetail | null>(null);
  const [filters, setFilters] = useState({ docType: '', startDate: '', endDate: '', afipTipo: '', search: '', docNumber: '' });
  const [loading, setLoading] = useState(true);
  const [expandedCardId, setExpandedCardId] = useState<number | null>(null);
  const [printSaleId, setPrintSaleId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [adjModal, setAdjModal] = useState<{ type: 'NC' | 'ND', sale: SaleDetail } | null>(null);
  const [adjLoading, setAdjLoading] = useState(false);
  const [adjRestock, setAdjRestock] = useState(true);
  const [successModal, setSuccessModal] = useState<{ saleId: number, docNumber: string, message: string } | null>(null);
  const [adjMode, setAdjMode] = useState<'total' | 'manual'>('total');
  const [manualAdj, setManualAdj] = useState({ desc: '', amount: '', ivaRate: 21, notes: '' });

  const fetchSales = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.docType) params.append('docType', filters.docType);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      if (filters.afipTipo) params.append('afipTipo', filters.afipTipo);
      if (filters.search) params.append('search', filters.search);
      if (filters.docNumber) params.append('docNumber', filters.docNumber);
      params.append('page', page.toString());
      params.append('limit', '50');

      const res = await api.get(`/sales?${params.toString()}`);
      const rowData = extractRows(res.data);
      setSales(rowData);
      
      // Backend returns pagination directly on res.data or inside res.data.pagination
      const pag = res.data.pagination || res.data;
      setTotalPages(pag.totalPages || 1);
      setTotalItems(pag.total || 0);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchSales();
  }, [page]);

  const handleFilter = () => {
    if (page === 1) {
      fetchSales();
    } else {
      setPage(1);
    }
  };

  const viewSale = async (id: number) => {
    try {
      const res = await api.get(`/sales/${id}`);
      setSelectedSale(res.data);
    } catch (e) {
      alert('Error al cargar venta');
    }
  };

  const getDocTypeLabel = (type: string) => {
    if (type === 'Electronic') return 'Factura Electrónica';
    if (type === 'Receipt') return 'Recibo (X)';
    return type;
  };

  const getDocTypeColor = (sale: Sale) => {
    const t = sale.afip_tipocpbt;
    if ([3, 8, 13, 53].includes(t!)) return 'bg-rose-100 text-rose-700 border-rose-300';
    if ([2, 7, 12, 52].includes(t!)) return 'bg-orange-100 text-orange-700 border-orange-300';
    if (!t) return 'bg-emerald-100 text-emerald-700 border-emerald-300';
    return 'bg-indigo-100 text-indigo-700 border-indigo-300';
  };

  const isTipoA = (tipo?: number) => tipo !== undefined && [1, 2, 3].includes(tipo);
const parseIvaRate = (ivaName?: string) => parseFloat((ivaName || '').match(/([\d.]+)/)?.[1] || '0') || 0;

const getAfipTipoLabel = (tipo?: number) => {
    if (!tipo) return 'Recibo Interno';
    const labels: { [key: number]: string } = {
      1: 'Factura A', 2: 'Nota de Débito A', 3: 'Nota de Crédito A',
      6: 'Factura B', 7: 'Nota de Débito B', 8: 'Nota de Crédito B',
      11: 'Factura C', 12: 'Nota de Débito C', 13: 'Nota de Crédito C',
      19: 'Factura de Exportación', 20: 'Nota de Débito de Exportación',
      21: 'Nota de Crédito de Exportación'
    };
    return labels[tipo] || `Tipo ${tipo}`;
  };

  const submitAdjNote = async () => {
    if (!adjModal) return;
    setAdjLoading(true);
    try {
      let payload: any = {
        type: adjModal.type,
        restock: adjModal.type === 'NC' ? adjRestock : false,
      };

      if (adjMode === 'total') {
        payload = {
          ...payload,
          items: adjModal.sale.items,
          total: Number(adjModal.sale.total),
          subtotal: Number(adjModal.sale.subtotal),
          iva: Number(adjModal.sale.iva),
          notes: manualAdj.notes || `El presente comprobante se emite en concepto de ajuste total sobre la operación documentada en la Factura N° ${adjModal.sale.docNumber} de fecha ${new Date(adjModal.sale.created_at).toLocaleDateString()}.`
        };
      } else {
        const totalAmount = Number(manualAdj.amount);
        const ivaPart = totalAmount - (totalAmount / (1 + (manualAdj.ivaRate / 100)));
        payload = {
          ...payload,
          items: [{
            description: manualAdj.desc,
            quantity: 1,
            unitprice: totalAmount,
            linetotal: totalAmount,
            ivaRate: manualAdj.ivaRate
          }],
          total: totalAmount,
          subtotal: totalAmount - ivaPart,
          iva: ivaPart,
          notes: manualAdj.notes || `Ajuste en concepto de ${manualAdj.desc} sobre la operación documentada en la Factura N° ${adjModal.sale.docNumber} de fecha ${new Date(adjModal.sale.created_at).toLocaleDateString()}.`
        };
      }
      
      const res = await api.post(`/sales/${adjModal.sale.id}/adj-note`, payload);
      setSuccessModal({
        saleId: res.data.saleId,
        docNumber: res.data.docNumber || `ID: ${res.data.saleId}`,
        message: 'El comprobante ha sido generado exitosamente ante AFIP.'
      });
      setAdjModal(null);
      setSelectedSale(null);
      setAdjMode('total');
      setManualAdj({ desc: '', amount: '', ivaRate: 21, notes: '' });
      fetchSales();
    } catch (e: any) {
      alert(`Error al generar comprobante: ${e.response?.data?.error || e.message}`);
    }
    setAdjLoading(false);
  };

  const fmtDate = (d: any) => d ? new Date(d).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
  const fmtTime = (d: any) => d ? new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';
  const fmtCurrency = (n: any) => Number(n || 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });


  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-gray-800 flex items-center gap-3">
            <History size={20} className="text-indigo-600" /> Historial de Ventas
          </h1>
          <p className="text-gray-400 text-xs font-medium mt-0.5">Consulta y gestión de comprobantes emitidos (FA, FB, FC, NC, ND)</p>
        </div>
        <button
          onClick={fetchSales}
          className="flex items-center gap-2 bg-white text-indigo-600 border border-indigo-50 px-3 py-2 rounded-lg font-bold shadow-sm hover:bg-slate-50 transition-all active:scale-95"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> ACTUALIZAR
        </button>
      </header>

      {/* Filters Bar Modernized */}
      <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-100 flex flex-wrap items-end gap-4 mb-4">
        <div className="flex-1 min-w-[200px] space-y-2">
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Tag size={12} className="text-indigo-500" /> Tipo Comprobante
          </label>
          <select
            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 transition-all shadow-sm"
            value={filters.docType}
            onChange={e => setFilters({ ...filters, docType: e.target.value })}
          >
            <option value="">Cualquier origen</option>
            <option value="Receipt">Recibo (X)</option>
            <option value="Electronic">Electrónico (A/B/C)</option>
          </select>
        </div>

        <div className="flex-1 min-w-[200px] space-y-2">
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Filter size={12} className="text-indigo-500" /> Naturaleza
          </label>
          <select
            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 transition-all shadow-sm"
            value={filters.afipTipo}
            onChange={e => setFilters({ ...filters, afipTipo: e.target.value })}
          >
            <option value="">Todos</option>
            <option value="FACTURA">Solo Facturas</option>
            <option value="NC">Notas de Crédito</option>
            <option value="ND">Notas de Débito</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Calendar size={12} className="text-indigo-500" /> Desde
          </label>
          <input
            type="date"
            className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 shadow-sm"
            value={filters.startDate}
            onChange={e => setFilters({ ...filters, startDate: e.target.value })}
          />
        </div>

        <div className="space-y-2">
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <Calendar size={12} className="text-indigo-500" /> Hasta
          </label>
          <input
            type="date"
            className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 shadow-sm"
            value={filters.endDate}
            onChange={e => setFilters({ ...filters, endDate: e.target.value })}
          />
        </div>

        <div className="flex-1 min-w-[180px] space-y-2">
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <User size={12} className="text-indigo-500" /> Cliente
          </label>
          <input
            type="text"
            placeholder="Buscar por cliente..."
            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 transition-all shadow-sm"
            value={filters.search}
            onChange={e => setFilters({ ...filters, search: e.target.value })}
          />
        </div>

        <div className="flex-1 min-w-[180px] space-y-2">
          <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <FileText size={12} className="text-indigo-500" /> Nro Comprobante
          </label>
          <input
            type="text"
            placeholder="Ej: FAC-0001-00000123"
            className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 transition-all shadow-sm"
            value={filters.docNumber}
            onChange={e => setFilters({ ...filters, docNumber: e.target.value })}
          />
        </div>

        <button
          onClick={handleFilter}
          className="bg-indigo-600 text-white px-4 py-2.5 rounded-lg font-bold text-[9px] uppercase tracking-[0.2em] shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95 flex items-center gap-2"
        >
          <Search size={16} /> Aplicar Filtros
        </button>
      </div>

      {printSaleId && (
        <PrintableInvoice
          saleId={printSaleId}
          onClose={() => setPrintSaleId(null)}
        />
      )}

      {/* MOBILE FEED */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="py-16 text-center animate-pulse font-bold text-slate-300 uppercase tracking-widest">Cargando ventas...</div>
        ) : sales.length === 0 ? (
          <div className="py-20 text-center text-slate-300 font-bold italic">No se encontraron ventas</div>
        ) : (
          sales.map((sale) => {
            const isExpanded = expandedCardId === sale.id;
            return (
              <div key={sale.id} className="bg-white rounded-xl border shadow-sm overflow-hidden transition-all duration-300">
                <div 
                  onClick={() => setExpandedCardId(isExpanded ? null : sale.id)}
                  className="p-4 flex items-center justify-between cursor-pointer active:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold transition-transform ${isExpanded ? 'scale-110 shadow-lg' : ''} ${getDocTypeColor(sale)}`}>
                        <CreditCard size={16} />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-bold text-xs uppercase tracking-tighter text-slate-800">
                        {sale.customer_name || 'Consumidor Final'}
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-bold text-slate-400 font-mono tracking-tighter">{sale.docNumber}</span>
                        <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-widest border ${getDocTypeColor(sale)}`}>
                          {getAfipTipoLabel(sale.afip_tipocpbt).split(' ')[0]}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-sm font-bold text-slate-900">${Number(sale.total).toLocaleString()}</span>
                    <div className={`transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                      <ChevronDown size={16} className="text-slate-300" />
                    </div>
                  </div>
                </div>

                <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                  <div className="overflow-hidden">
                    <div className="p-4 pt-0 space-y-4 border-t border-slate-50">
                      <div className="grid grid-cols-2 gap-4 mt-4">
                        <div className="space-y-1">
                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Fecha</p>
                          <p className="text-[11px] font-bold text-slate-700">{new Date(sale.created_at).toLocaleDateString()}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Vendedor</p>
                          <p className="text-[11px] font-bold text-slate-500 uppercase">{sale.salesperson_name || 'Admin'}</p>
                        </div>
                      </div>

                      {sale.afip_cae && (
                        <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center justify-between">
                            <div className="flex flex-col">
                                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">CAE AFIP</span>
                                <span className="text-[10px] font-mono font-bold text-indigo-600">{sale.afip_cae}</span>
                            </div>
                            <span className={`text-[8px] font-bold px-2 py-1 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 uppercase tracking-widest`}>Fiscal</span>
                        </div>
                      )}

                      {/* Actions Footer */}
                      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-50">
                        <button 
                          onClick={(e) => { e.stopPropagation(); setPrintSaleId(sale.id); }}
                          className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shadow-sm active:scale-90 transition-transform"
                        >
                          <Printer size={16} />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); viewSale(sale.id); }}
                          className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-sm active:scale-90 transition-transform"
                        >
                          <Eye size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="hidden md:block bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[8px] font-bold text-slate-400 uppercase tracking-widest">
              <th className="px-4 py-2">Fecha / Hora</th>
              <th className="px-4 py-2">Documento</th>
              <th className="px-4 py-2">Origen / Nro</th>
              <th className="px-4 py-2">Cliente</th>
              <th className="px-4 py-2 text-right">Total</th>
              <th className="px-4 py-2 text-center">Estado</th>
              <th className="px-4 py-2 text-center">Relacionado</th>
              <th className="px-4 py-2 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-16">
                  <div className="flex flex-col items-center justify-center gap-3">
                    <div className="w-10 h-10 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin" />
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.3em]">Sincronizando Historial...</p>
                  </div>
                </td>
              </tr>
            ) : sales.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-16 text-center">
                  <div className="flex flex-col items-center gap-2 opacity-20">
                    <History size={24} />
                    <p className="text-xs font-bold uppercase tracking-widest">No se registran operaciones</p>
                  </div>
                </td>
              </tr>
            ) : (
              sales.map(sale => (
                <tr
                  key={sale.id}
                  className="hover:bg-slate-50/80 transition-all group cursor-pointer border-b border-slate-50 last:border-0"
                  onClick={() => viewSale(sale.id)}
                >
                  <td className="px-4 py-3">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-bold text-slate-700">
                        {fmtDate(sale.created_at)}
                      </span>
                      <span className="text-[9px] font-bold text-slate-400 mt-0.5">
                        {fmtTime(sale.created_at)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[9px] font-bold text-slate-800 uppercase tracking-tight leading-none bg-slate-100 px-2 py-1 rounded-md w-fit">
                        {getAfipTipoLabel(sale.afip_tipocpbt)}
                      </span>
                      <span className={`text-[9px] w-fit font-bold px-2 py-0.5 rounded-md leading-none border uppercase tracking-tighter ${getDocTypeColor(sale)}`}>
                        {getDocTypeLabel(sale.docType)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-[11px] font-bold text-slate-900 tracking-tighter">
                      {sale.docNumber}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col">
                      <span className="text-[11px] font-bold text-slate-700 truncate max-w-[200px]">{sale.customer_name || 'Consumidor Final'}</span>
                      <span className="text-[10px] font-bold text-slate-400 mt-0.5 uppercase tracking-tighter">{sale.salesperson_name ? `Vendedor: ${sale.salesperson_name}` : 'S/V'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="text-[13px] font-bold text-slate-900 font-mono tracking-tighter">
                      {fmtCurrency(sale.total)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <span className={`text-[9px] font-bold px-3 py-1 rounded-lg border uppercase tracking-widest shadow-sm ${
                        sale.status === 'Completed' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
                        sale.status === 'Cancelled' ? 'bg-rose-50 text-rose-600 border-rose-100' :
                        'bg-amber-50 text-amber-600 border-amber-100'
                      }`}>
                        {sale.status === 'Completed' ? 'Válido' : sale.status === 'Cancelled' ? 'Anulado' : sale.status}
                      </span>
                      {sale.parent_sale_id && (
                        <span className="text-[8px] font-bold text-orange-500">← {sale.parentDocNumber || 'Factura'}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {sale.childNotes && sale.childNotes.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {sale.childNotes.map((child: any, idx: number) => (
                          <span key={idx} className={`text-[8px] font-bold px-2 py-0.5 rounded border ${
                            [3, 8, 13, 53].includes(child.afip_tipocpbt)
                              ? 'bg-rose-50 text-rose-600 border-rose-100'
                              : 'bg-amber-50 text-amber-600 border-amber-100'
                          }`}>
                            {child.docNumber}
                          </span>
                        ))}
                      </div>
                    ) : sale.parent_sale_id ? (
                      <span className="text-[9px] font-bold text-slate-400">Ver origen ↑</span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end items-center gap-2">
                      <div className="w-9 h-9 bg-slate-50 text-slate-400 group-hover:bg-indigo-600 group-hover:text-white rounded-lg flex items-center justify-center transition-all shadow-sm border border-slate-100 group-hover:border-indigo-400 group-hover:shadow-indigo-100">
                        <Eye size={16} />
                      </div>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>


        {/* Improved Pagination Footer */}
        {!loading && (sales.length > 0 || page > 1) && (
          <div className="bg-slate-50 p-4 border-t border-slate-100 flex items-center justify-between">
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
              Mostrando página {page} de {totalPages} ({totalItems} registros)
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-400 transition-all shadow-sm"
              >
                <ChevronLeft size={16} />
              </button>
              
              <div className="flex gap-1">
                {[...Array(Math.min(5, totalPages))].map((_, i) => {
                  let pageNum = page <= 3 ? i + 1 : page + (i - 2);
                  if (pageNum > totalPages) return null;
                  if (pageNum <= 0) return null;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => setPage(pageNum)}
                      className={`w-8 h-8 rounded-lg font-bold text-xs transition-all ${
                        page === pageNum
                          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100'
                          : 'bg-white text-slate-400 hover:bg-slate-50 border border-slate-200'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-400 transition-all shadow-sm"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedSale && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[500] p-4" onClick={() => setSelectedSale(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-300" onClick={e => e.stopPropagation()}>
            <div className="bg-slate-900 p-5 text-white flex justify-between items-center relative overflow-hidden shrink-0">
               <div className="absolute top-0 right-0 p-4 opacity-10">
                  <CreditCard size={60} />
              </div>
              <div className="relative">
                <h2 className="text-base font-bold uppercase tracking-tight">{getDocTypeLabel(selectedSale.docType)}</h2>
                <p className="font-mono text-sm font-bold text-indigo-400 tracking-tighter">{selectedSale.docNumber}</p>
              </div>
              <div className="flex gap-2 items-center relative z-10">
                {selectedSale.docType === 'Electronic' && 
                 [1, 6, 11, 51].includes(selectedSale.afip_tipocpbt || 0) && 
                 (!selectedSale.childNotes || selectedSale.childNotes.length === 0) && (
                  <>
                    <button onClick={() => setAdjModal({ type: 'NC', sale: selectedSale })} className="px-2 py-1.5 bg-rose-600 text-white text-[10px] font-bold rounded-lg hover:bg-rose-700 transition uppercase tracking-widest shadow-lg shadow-rose-900/20">Nota Crédito</button>
                    <button onClick={() => setAdjModal({ type: 'ND', sale: selectedSale })} className="px-2 py-1.5 bg-amber-600 text-white text-[10px] font-bold rounded-lg hover:bg-amber-700 transition uppercase tracking-widest shadow-lg shadow-amber-900/20">Nota Débito</button>
                  </>
                )}
                {selectedSale.docType === 'Electronic' && 
                 [1, 6, 11, 51].includes(selectedSale.afip_tipocpbt || 0) && 
                 selectedSale.childNotes && selectedSale.childNotes.length > 0 && (
                  <div className="flex flex-col gap-1 bg-white/10 rounded-xl px-3 py-1.5">
                    <span className="text-[9px] font-bold text-rose-300">Ya tiene NC/ND generada</span>
                    {selectedSale.childNotes.map((n: any, idx: number) => (
                      <span key={idx} className="text-[8px] font-bold text-rose-200">{n.docNumber}</span>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => setPrintSaleId(selectedSale.id)}
                  className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition"
                  title="Imprimir"
                >
                  <Printer size={16} />
                </button>
                <button onClick={() => setSelectedSale(null)} className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition text-[9px] font-bold">CERRAR</button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <section className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Fecha Emisión</span>
                  <div className="flex items-center gap-2 text-slate-700 font-bold">
                    <Calendar size={12} className="text-indigo-500" /> {new Date(selectedSale.created_at).toLocaleString('es-AR')}
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Cliente</span>
                  <div className="flex items-center gap-2 text-slate-700 font-bold">
                    <User size={12} className="text-indigo-500" /> {selectedSale.customer_name || 'Consumidor Final'}
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Vendedor</span>
                  <div className="flex items-center gap-2 text-slate-700 font-bold">
                    <Tag size={12} className="text-indigo-500" /> {selectedSale.salesperson_name || '-'}
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Forma de Pago</span>
                  <div className="flex items-center gap-2 text-slate-700 font-bold">
                    {selectedSale.payment_method?.toLowerCase() === 'cuentacorriente' ? (
                      <><CreditCard size={12} className="text-amber-500" /><span className="text-amber-600">Cuenta Corriente</span></>
                    ) : selectedSale.payment_method ? (
                      <><CreditCard size={12} className="text-indigo-500" />{selectedSale.payment_method}</>
                    ) : (
                      <><CreditCard size={12} className="text-slate-300" /><span className="text-slate-400">—</span></>
                    )}
                  </div>
                </div>
              </section>

              {selectedSale.afip_cae && (
                <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 flex items-center justify-between">
                   <div className="space-y-1">
<span className="text-[9px] font-bold text-indigo-400 uppercase tracking-[0.2em] block">CAE / AFIP</span>
                       <span className="text-sm font-mono font-bold text-indigo-900">{selectedSale.afip_cae}</span>
                   </div>
                   <div className="text-right space-y-1">
                      <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-[0.2em] block">Vencimiento</span>
                      <span className="text-xs font-bold text-slate-600">{new Date(selectedSale.afip_cae_vto!).toLocaleDateString()}</span>
                   </div>
                </div>
              )}

              {selectedSale.child_notes && selectedSale.child_notes.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <History size={12} className="text-orange-500" /> Comprobantes Asociados
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {selectedSale.child_notes.map((note: any) => (
                      <div key={note.id} className="bg-orange-50/50 border border-orange-100 p-3 rounded-xl flex justify-between items-center group hover:bg-orange-100/50 transition-all">
                        <div className="space-y-1">
                          <span className="text-[9px] font-bold text-orange-900 block leading-tight">{getAfipTipoLabel(note.afip_tipocpbt)}</span>
                          <span className="font-mono text-[10px] text-orange-700 font-bold">{note.docNumber}</span>
                        </div>
                        <div className="text-right">
                           <span className="font-bold text-orange-900 font-mono text-xs">${note.total.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
                           <button onClick={() => viewSale(note.id)} className="block text-[8px] font-bold text-orange-500 hover:text-orange-700 uppercase tracking-widest mt-1">VER DETALLE</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <h3 className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                  <Package size={12} className="text-indigo-500" /> Detalle de Venta
                </h3>
                <div className="bg-slate-50/50 rounded-xl p-2 border border-slate-100 overflow-hidden">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-[8px] font-bold text-slate-400 uppercase tracking-widest border-b border-indigo-50">
                        <th className="px-3 py-2">Artículo</th>
                        <th className="px-3 py-2 text-center">Cant.</th>
                        <th className="px-3 py-2 text-right">{isTipoA(selectedSale?.afip_tipocpbt) ? 'Precio Neto' : 'Unitario'}</th>
                        <th className="px-3 py-2 text-right">{isTipoA(selectedSale?.afip_tipocpbt) ? 'Subtotal Neto' : 'Total'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-indigo-50/30">
                      {(() => {
                        const tipoA = isTipoA(selectedSale?.afip_tipocpbt);
                        return (selectedSale.items?.map((it: any, idx: number) => {
                          const grossPrice = Number(it.unit_price || it.unitprice || it.price || 0);
                          const grossTotal = Number(it.linetotal || (Number(it.quantity || it.qty) * grossPrice));
                          const rate = parseIvaRate(it.iva_name);
                          const netPrice = tipoA && rate > 0 ? grossPrice / (1 + rate / 100) : grossPrice;
                          const netTotal = tipoA && rate > 0 ? grossTotal / (1 + rate / 100) : grossTotal;
                          return (
                            <tr key={idx}>
                              <td className="px-3 py-2 text-xs font-bold text-slate-700 leading-tight">
                                {it.description || it.article_name || it.name}
                                <div className="text-[9px] font-mono text-slate-400 mt-0.5">{it.barcode}</div>
                              </td>
                              <td className="px-3 py-2 text-center text-xs font-bold text-slate-500">{it.quantity || it.qty}</td>
                              <td className="px-3 py-2 text-right text-xs font-bold text-slate-400">${netPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                              <td className="px-3 py-2 text-right text-xs font-bold text-indigo-900 font-mono">${netTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            </tr>
                          );
                        }));
                      })()}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="flex justify-end pt-2">
                 <div className="bg-slate-900 rounded-xl p-5 text-white min-w-[240px] shadow-2xl flex flex-col gap-3">
                    <div className="flex justify-between items-center opacity-60">
                        <span className="text-[9px] font-bold uppercase tracking-widest">Subtotal</span>
                        <span className="text-sm font-mono">${Number(selectedSale.subtotal || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center opacity-60">
                        <span className="text-[9px] font-bold uppercase tracking-widest">IVA</span>
                        <span className="text-sm font-mono">${Number(selectedSale.iva || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center border-t border-white/20 pt-4 mt-1">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">TOTAL FINAL</span>
                        <span className="text-lg font-bold font-mono tracking-tighter">${Number(selectedSale.total).toLocaleString()}</span>
                    </div>
                 </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {adjModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[600] p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-5 animate-in zoom-in-95 duration-300">
            <h2 className="text-base font-bold text-slate-800 mb-1">Generar {adjModal.type === 'NC' ? 'Nota de Crédito' : 'Nota de Débito'}</h2>
            <p className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-5">Sobre {adjModal.sale.docNumber}</p>
            
            <div className="space-y-4">
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button 
                  onClick={() => setAdjMode('total')}
                  className={`flex-1 py-2.5 rounded-lg font-bold text-[9px] uppercase tracking-widest transition-all ${adjMode === 'total' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}
                >
                  Anulación Total
                </button>
                <button 
                  onClick={() => setAdjMode('manual')}
                  className={`flex-1 py-2.5 rounded-lg font-bold text-[9px] uppercase tracking-widest transition-all ${adjMode === 'manual' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}
                >
                  Ajuste Parcial / Otros
                </button>
              </div>

              {adjMode === 'total' ? (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                  <div className="flex items-center gap-3">
                    <input 
                      type="checkbox" 
                      id="restock"
                      checked={adjRestock} 
                      onChange={e => setAdjRestock(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <label htmlFor="restock" className="text-xs font-bold text-slate-700">Reingresar stock automáticamente</label>
                  </div>
                  <p className="text-[9px] font-bold text-slate-400 leading-relaxed italic">
                    Se generará un comprobante por el monto total de ${adjModal.sale.total.toLocaleString()}. Los artículos volverán al inventario si marcas la opción de reingreso.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">Concepto / Motivo</label>
                    <input 
                      type="text" 
                      placeholder="Ej: Diferencia de precio, Devolución parcial..."
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 transition-all"
                      value={manualAdj.desc}
                      onChange={e => setManualAdj({...manualAdj, desc: e.target.value})}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">Monto Neto</label>
                      <input 
                        type="number" 
                        placeholder="0.00"
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 transition-all"
                        value={manualAdj.amount}
                        onChange={e => setManualAdj({...manualAdj, amount: e.target.value})}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest ml-1">IVA (%)</label>
                      <select 
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 transition-all"
                        value={manualAdj.ivaRate}
                        onChange={e => setManualAdj({...manualAdj, ivaRate: parseInt(e.target.value)})}
                      >
                        <option value={21}>21%</option>
                        <option value={10.5}>10.5%</option>
                        <option value={0}>Exento/0%</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-3">
                <button 
                  onClick={() => setAdjModal(null)}
                  className="flex-1 py-3 bg-slate-100 text-slate-400 rounded-xl font-bold text-[9px] uppercase tracking-widest hover:bg-slate-200 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  disabled={adjLoading}
                  onClick={submitAdjNote}
                  className="flex-[2] py-3 bg-slate-900 text-white rounded-xl font-bold text-[9px] uppercase tracking-widest hover:bg-slate-800 transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {adjLoading ? <Loader2 className="animate-spin" size={14} /> : 'Generar Comprobante'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {successModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center z-[700] p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-5 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
            <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mb-5">
              <CheckCircle2 size={32} className="text-indigo-600" />
            </div>
            <h2 className="text-base font-bold text-slate-800 mb-1">¡Emisión Exitosa!</h2>
            <p className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-4">{successModal.docNumber}</p>
            <p className="text-slate-500 font-bold text-xs leading-relaxed mb-5">{successModal.message}</p>
            <div className="grid grid-cols-2 gap-3 w-full">
               <button 
                onClick={() => setPrintSaleId(successModal.saleId)}
                className="py-3 bg-indigo-600 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-indigo-700 transition"
              >
                Imprimir
              </button>
              <button 
                onClick={() => setSuccessModal(null)}
                className="py-3 bg-slate-900 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-slate-800 transition"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
