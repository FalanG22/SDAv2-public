import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { CheckCircle, XCircle, Clock, FileText, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { useToast } from './Toast';

interface ApprovalRequest {
    id: number;
    request_id: number;
    solicitud_nro: string;
    prioridad: string;
    tipo_destino: string;
    sector_name: string;
    solicitante_name: string;
    notes: string;
    fecha_creacion: string;
    status: string;
    comments?: string;
    quote_status?: string;
    purchase_order_id?: number;
    ordernumber?: string;
    awarded_provider_name?: string;
    items?: Array<{
        description: string;
        quantity: number;
    }>;
    providers?: Array<{
        provider_id: number;
        provider_name: string;
        total_price: number;
        items_quoted: number;
    }>;
}

const Approvals = () => {
    const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);
    const [historyApprovals, setHistoryApprovals] = useState<ApprovalRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');
    const [expandedId, setExpandedId] = useState<number | null>(null);
    const [actionModal, setActionModal] = useState<{ show: boolean; approval: ApprovalRequest | null; action: 'approve' | 'reject' }>({ show: false, approval: null, action: 'approve' });
    const [comments, setComments] = useState('');
    const [processingId, setProcessingId] = useState<number | null>(null);
    const { showToast } = useToast();

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [pendingRes, historyRes] = await Promise.all([
                api.get('/approvals'),
                api.get('/approvals/history')
            ]);
            setPendingApprovals(pendingRes.data);
            setHistoryApprovals(historyRes.data);
        } catch (e) {
            console.error('Error fetching approvals:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleAction = async () => {
        if (!actionModal.approval) return;
        
        setProcessingId(actionModal.approval.id);
        try {
            const endpoint = actionModal.action === 'approve' 
                ? `/approvals/${actionModal.approval.id}/approve`
                : `/approvals/${actionModal.approval.id}/reject`;
            
            await api.post(endpoint, { comments });
            
            showToast(
                actionModal.action === 'approve' 
                    ? 'Solicitud aprobada correctamente' 
                    : 'Solicitud rechazada',
                'success'
            );
            
            setActionModal({ show: false, approval: null, action: 'approve' });
            setComments('');
            fetchData();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al procesar', 'error');
        } finally {
            setProcessingId(null);
        }
    };

    const prioridadColor: Record<string, string> = {
        'Baja': 'bg-slate-100 text-slate-600',
        'Media': 'bg-amber-100 text-amber-700',
        'Critica': 'bg-red-100 text-red-700'
    };

    const statusBadge = (status: string) => {
        switch (status) {
            case 'pendiente':
                return <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 flex items-center gap-1"><Clock size={10} /> Pendiente</span>;
            case 'aprobado':
                return <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 flex items-center gap-1"><CheckCircle size={10} /> Aprobado</span>;
            case 'rechazado':
                return <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-red-100 text-red-700 flex items-center gap-1"><XCircle size={10} /> Rechazado</span>;
            default:
                return null;
        }
    };

    const approvals = activeTab === 'pending' ? pendingApprovals : historyApprovals;

    return (
        <div className="space-y-4 md:space-y-5 animate-in fade-in duration-500">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <FileText size={20} className="text-indigo-600" /> Aprobaciones
                    </h1>
                    <p className="text-gray-400 text-sm font-medium mt-1">Gestión de aprobaciones de solicitudes de compra</p>
                </div>
            </header>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-slate-200">
                <button
                    onClick={() => setActiveTab('pending')}
                    className={`px-4 py-2 font-bold text-sm border-b-2 transition-colors ${
                        activeTab === 'pending' 
                            ? 'border-indigo-600 text-indigo-600' 
                            : 'border-transparent text-slate-400 hover:text-slate-600'
                    }`}
                >
                    Pendientes ({pendingApprovals.length})
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    className={`px-4 py-2 font-bold text-sm border-b-2 transition-colors ${
                        activeTab === 'history' 
                            ? 'border-indigo-600 text-indigo-600' 
                            : 'border-transparent text-slate-400 hover:text-slate-600'
                    }`}
                >
                    Historial
                </button>
            </div>

            {/* List */}
            <div className="space-y-2">
                {loading ? (
<div className="text-center py-5 text-gray-400">Cargando...</div>
                ) : approvals.length === 0 ? (
                    <div className="text-center py-5 text-gray-400">
                        {activeTab === 'pending' ? 'No hay solicitudes pendientes de aprobación' : 'No hay historial de aprobaciones'}
                    </div>
                ) : (
                    approvals.map(approval => (
                        <div key={approval.id} className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
                            <div 
                                onClick={() => setExpandedId(expandedId === approval.id ? null : approval.id)}
                                className="flex items-center justify-between p-4 cursor-pointer hover:bg-slate-50"
                            >
                                <div className="flex items-center gap-4">
                                    <span className="text-sm font-bold text-slate-700 font-mono">#{approval.solicitud_nro}</span>
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${prioridadColor[approval.prioridad as keyof typeof prioridadColor] || 'bg-slate-100'}`}>
                                        {approval.prioridad}
                                    </span>
                                    <span className="text-xs text-slate-500">{approval.sector_name || 'Sin sector'}</span>
                                    {activeTab === 'history' && approval.quote_status === 'Adjudicado' && (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 hidden md:inline">
                                            OC: {approval.ordernumber || '—'}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3">
                                    {statusBadge(approval.status)}
                                    {expandedId === approval.id ? <ChevronUp size={18} className="text-slate-400" /> : <ChevronDown size={18} className="text-slate-400" />}
                                </div>
                            </div>
                            
                            {expandedId === approval.id && (
                                <div className="p-4 border-t border-slate-100 bg-slate-50/50">
                                    <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                                        <div>
                                            <p className="text-slate-400 font-bold uppercase text-xs">Solicitante</p>
                                            <p className="font-medium text-gray-700">{approval.solicitante_name || '-'}</p>
                                        </div>
                                        <div>
                                            <p className="text-slate-400 font-bold uppercase text-xs">Fecha</p>
                                            <p className="font-medium text-gray-700">{new Date(approval.fecha_creacion).toLocaleDateString('es-AR')}</p>
                                        </div>
                                        <div>
                                            <p className="text-slate-400 font-bold uppercase text-xs">Tipo Destino</p>
                                            <p className="font-medium text-gray-700">{approval.tipo_destino === 'Reposicion' ? 'Reposición Stock' : 'Consumo Interno'}</p>
                                        </div>
                                        {approval.comments && (
                                            <div className="col-span-2">
                                                <p className="text-slate-400 font-bold uppercase text-xs">Comentarios</p>
                                                <p className="font-medium text-gray-700">{approval.comments}</p>
                                            </div>
                                        )}
                                    </div>
                                    
                                    {approval.notes && (
                                        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                                            <p className="text-amber-800 text-sm"><strong>Nota:</strong> {approval.notes}</p>
                                        </div>
                                    )}
                                    
                                    {/* Items Table */}
                                    {approval.items && approval.items.length > 0 && (
                                        <div className="mb-4">
                                            <p className="text-slate-400 font-bold uppercase text-xs mb-2">Items Solicitados ({approval.items.length})</p>
                                            <div className="border rounded-lg overflow-hidden">
                                                <table className="w-full text-xs">
                                                    <thead className="bg-slate-100">
                                                        <tr>
                                                            <th className="p-2 text-left font-bold text-slate-600">Descripción</th>
                                                            <th className="p-2 text-center font-bold text-slate-600">Cantidad</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {approval.items.map((item, idx) => (
                                                            <tr key={idx} className="border-t border-slate-100">
                                                                <td className="p-2">{item.description || '-'}</td>
                                                                <td className="p-2 text-center font-bold">{item.quantity}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                    
                                    {/* Providers with Prices */}
                                    {approval.providers && approval.providers.length > 0 && (
                                        <div className="mb-4">
                                            <p className="text-slate-400 font-bold uppercase text-xs mb-2">Cotizaciones Recibidas</p>
                                            <div className="space-y-2">
                                                {approval.providers.map((prov, idx) => {
                                                    const isAwarded = approval.awarded_provider_name && prov.provider_name === approval.awarded_provider_name;
                                                    return (
                                                        <div key={idx} className={`p-3 rounded-lg border ${isAwarded ? 'bg-indigo-50 border-indigo-300 ring-1 ring-indigo-300' : idx === 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'}`}>
                                                            <div className="flex justify-between items-center">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="font-bold text-sm text-slate-700">{prov.provider_name}</span>
                                                                    {idx === 0 && !isAwarded && <span className="bg-emerald-500 text-white px-2 py-0.5 rounded text-[10px] font-bold">MEJOR PRECIO</span>}
                                                                    {isAwarded && <span className="bg-indigo-600 text-white px-2 py-0.5 rounded text-[10px] font-bold">ADJUDICADO</span>}
                                                                </div>
                                                                <span className="font-bold text-lg text-slate-800">${Number(prov.total_price).toLocaleString()}</span>
                                                            </div>
                                                            <p className="text-xs text-slate-500">{prov.items_quoted} items cotizados</p>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                    
                                    {/* Resulting Purchase Order (history only) */}
                                    {activeTab === 'history' && approval.quote_status === 'Adjudicado' && approval.ordernumber && (
                                        <div className="mb-4 p-4 bg-indigo-50 border border-indigo-200 rounded-xl">
                                            <p className="text-slate-400 font-bold uppercase text-xs mb-2">Comprobante Generado</p>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center">
                                                        <FileText size={18} className="text-white" />
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-indigo-700">
                                                            <a href={`/purchase-orders`} className="hover:underline">
                                                                OC {approval.ordernumber}
                                                            </a>
                                                        </p>
                                                        {approval.awarded_provider_name && (
                                                            <p className="text-xs text-indigo-500 font-medium">
                                                                Adjudicado a: {approval.awarded_provider_name}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                                <span className="px-3 py-1 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                                    ORDEN DE COMPRA
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                    
                                    {activeTab === 'history' && approval.quote_status === 'Adjudicado' && !approval.ordernumber && (
                                        <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                                            <p className="text-xs font-bold text-amber-700 flex items-center gap-2">
                                                <Clock size={14} /> Adjudicado pero la OC fue eliminada
                                            </p>
                                        </div>
                                    )}
                                    
                                    {activeTab === 'pending' && approval.status === 'pendiente' && (
                                        <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                                            <button 
                                                onClick={(e) => { e.stopPropagation(); setActionModal({ show: true, approval, action: 'reject' }); }}
                                                className="bg-red-500 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase flex items-center gap-1 hover:bg-red-600"
                                            >
                                                <XCircle size={14} /> Rechazar
                                            </button>
                                            <button 
                                                onClick={(e) => { e.stopPropagation(); setActionModal({ show: true, approval, action: 'approve' }); }}
                                                className="bg-emerald-500 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase flex items-center gap-1 hover:bg-emerald-600"
                                            >
                                                <CheckCircle size={14} /> Aprobar
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    ))
                )}
            </div>

            {/* Modal */}
            {actionModal.show && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
<div className="p-5 border-b border-slate-100">
                            <h2 className="text-base font-bold text-gray-800">
                                {actionModal.action === 'approve' ? 'Aprobar Solicitud' : 'Rechazar Solicitud'}
                            </h2>
                            <p className="text-gray-400 text-sm">#{actionModal.approval?.solicitud_nro}</p>
                        </div>
<div className="p-5 space-y-4">
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-slate-400 uppercase">Comentarios (opcional)</label>
                                <textarea 
                                    className="w-full p-2.5 border border-slate-200 rounded-xl text-sm font-medium"
                                    rows={3}
                                    placeholder={actionModal.action === 'approve' ? 'Agregar comentarios...' : 'Razón del rechazo...'}
                                    value={comments}
                                    onChange={e => setComments(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="p-5 pt-0 flex justify-end gap-3">
                            <button 
                                onClick={() => setActionModal({ show: false, approval: null, action: 'approve' })}
                                className="px-4 py-2 text-gray-600 font-bold text-sm"
                            >
                                Cancelar
                            </button>
                            <button 
                                onClick={handleAction}
                                disabled={processingId !== null}
className={`px-4 py-2 rounded-xl font-bold text-sm text-white flex items-center gap-2 ${
                                    actionModal.action === 'approve'
                                        ? 'bg-emerald-500 hover:bg-emerald-600' 
                                        : 'bg-red-500 hover:bg-red-600'
                                } disabled:opacity-50`}
                            >
                                {processingId !== null && <span className="animate-spin">⏳</span>}
                                {actionModal.action === 'approve' ? 'Aprobar' : 'Rechazar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Approvals;

